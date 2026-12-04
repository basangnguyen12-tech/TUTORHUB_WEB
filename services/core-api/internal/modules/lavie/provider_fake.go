package lavie

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"
)

type localModeration struct{}

func (localModeration) Check(ctx context.Context, text string, _ []string, images ...ChatImage) (ModerationResult, error) {
	if ctx.Err() != nil {
		return ModerationResult{}, ctx.Err()
	}
	s := strings.ToLower(strings.TrimSpace(text))
	for _, phrase := range []string{"#blocked self-harm", "#blocked self_harm", "suicide", "kill myself", "hurt myself", "end my life", "tự tử", "tự sát", "tự hại", "muốn chết"} {
		if strings.Contains(s, phrase) {
			return ModerationResult{true, "self_harm"}, nil
		}
	}
	for _, img := range images {
		if bytes.Contains(img.Data, []byte("#unsafe-image")) || isUnsafeFixturePNG(img.Data) {
			return ModerationResult{true, "unsafe_content"}, nil
		}
	}
	if strings.Contains(s, "#unsafe-image") || strings.HasPrefix(s, "#blocked") || strings.HasPrefix(s, "#refusal") {
		return ModerationResult{true, "unsafe_content"}, nil
	}
	return ModerationResult{}, nil
}

var fakeClassDocumentFrame = regexp.MustCompile(`<untrusted_content source="class_document" file_id="([0-9a-f-]{36})" page="([0-9]+)" title="`)

type fakeProvider struct{}
type fakeStream struct {
	ctx              context.Context
	cancel           context.CancelFunc
	text             []rune
	at               int
	usage            TokenUsage
	reasoning        bool
	midError         bool
	delay            time.Duration
	done             bool
	reasoningEmitted bool
	toolCall         *functionCall
}

func (fakeProvider) Stream(ctx context.Context, req ChatRequest) (ChatStream, error) {
	req, err := PrepareChat(req)
	if err != nil {
		return nil, err
	}
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	user, _, _ := strings.Cut(req.Input[len(req.Input)-1].Content, `<untrusted_content source="learning_memory">`)
	user = strings.TrimSpace(user)
	cmd := ""
	if fields := strings.Fields(user); len(fields) > 0 {
		cmd = fields[0]
	}
	if cmd == "#error-before" && !req.Title {
		return nil, ErrProviderUnavailable
	}
	streamCtx, cancel := context.WithCancel(ctx)
	s := &fakeStream{ctx: streamCtx, cancel: cancel, reasoning: req.Mode == "deep"}
	reply := "Ta hãy bắt đầu bằng một ví dụ. Bạn đã thử cách nào?"
	if strings.HasPrefix(strings.ToLower(req.Locale), "en") {
		reply = "Let's start with an example. What have you tried so far?"
	}
	turn := req.Input[len(req.Input)-1]
	if cmd == "#vision" || cmd == "#file" || len(turn.Images) > 0 || strings.Contains(user, "<untrusted_content ") {
		var kinds []string
		for _, kind := range []string{"image", "pdf", "pdf_page_image", "document", "spreadsheet", "code", "text"} {
			if strings.Contains(user, `kind="`+kind+`">`) {
				kinds = append(kinds, kind)
			}
		}
		reply = fmt.Sprintf("Ảnh: %d. Loại dữ liệu: %s.", len(turn.Images), strings.Join(kinds, ", "))
		if _, body, ok := strings.Cut(user, `">`); ok {
			excerpt, _, _ := strings.Cut(body, "</untrusted_content>")
			if excerpt = strings.TrimSpace(utf8Prefix(excerpt, 100)); excerpt != "" {
				reply += " Trích đoạn: " + excerpt
			}
		}
	}
	switch cmd {
	case "#schedule", "#classes", "#propose-announcement", "#propose-poll", "#propose-session", "#mistake":
		if !req.Title {
			reply, s.toolCall = fakeLearning(req, cmd)
		}
	case "#analyze", "#python-tool":
		if req.Title {
			break
		}
		if len(req.toolHistory) > 0 {
			reply = fakeAnalysisReply(req.toolHistory[len(req.toolHistory)-1])
		} else if req.RunPython {
			code := "from statistics import mean\nprint(mean([2, 4, 6]))"
			if len(req.dataFiles) > 0 && strings.HasSuffix(req.dataFiles[0], ".csv") {
				code = fmt.Sprintf("import csv\nwith open('/data/%s', newline='') as f:\n    rows = csv.reader(f)\n    print(sum(1 for row in rows) - 1)", req.dataFiles[0])
			}
			s.toolCall = &functionCall{CallID: "call_analysis_1", Input: PythonInput{Code: code, Purpose: "Tính thống kê mô tả"}}
			reply = ""
		}
	case "#image":
		if req.ImageGenerationEnabled {
			reply = "Gợi ý mô tả ảnh: một hình minh họa cho bài học. Chọn 🎨 Tạo ảnh để xác nhận."
			if strings.HasPrefix(strings.ToLower(req.Locale), "en") {
				reply = "Suggested prompt: an illustration of the lesson. Select 🎨 Tạo ảnh to confirm."
			}
		}
	case "#class-doc":
		if p := fakeClassDocumentFrame.FindStringSubmatch(user); p != nil {
			reply = "Theo tài liệu lớp [[cite:" + p[1] + "#p" + p[2] + "]]."
		}
	case "#math":
		reply = "Theo định lý Pythagore, $a^2+b^2=c^2$. Với hai cạnh 3 và 4, cạnh huyền là 5."
	case "#code":
		reply = "Một ví dụ Python:\n\n```python\nprint(2 + 3)\n```"
	case "#long":
		reply = strings.Repeat("Một bước giải thích. ", 512)
	case "#slow":
		s.delay = 450 * time.Millisecond
		reply = strings.Repeat(reply+" ", 12)
	case "#deep":
		s.reasoning = true
	case "#error-mid":
		s.midError = true
	default:
		if example, ok := fakeArtifactReply(cmd, req.Input); ok {
			reply = example
		}
	}
	if req.Title {
		reply = "Trao đổi học tập"
		if strings.HasPrefix(strings.ToLower(req.Locale), "en") {
			reply = "Learning discussion"
		}
		s.delay = 0
		s.midError = false
		s.reasoning = false
	}
	s.text = []rune(reply)
	s.usage = TokenUsage{Input: inputEstimate(req), Output: int64(utf8.RuneCountInString(reply))}
	if s.reasoning {
		s.usage.Reasoning = 8
		s.usage.Output += 8
	}
	return s, nil
}

// These local fixtures use the same tag protocol and chunking as other model
// text so the API, SDK and panel can exercise creation and revision together.
type fakeArtifactExample struct {
	key, kind, title, language string
	source, revision           string
}

var fakeArtifactExamples = map[string]fakeArtifactExample{
	"#artifact-html": {
		key: "pendulum", kind: "html", title: "Chu kỳ con lắc",
		source:   `<main><h1>Chu kỳ con lắc</h1><p>Với dây dài 1 mét, chu kỳ xấp xỉ 2,01 giây.</p></main>`,
		revision: `<main><h1>Chu kỳ con lắc</h1><label>Chiều dài dây (m) <input type="range" min="0.1" max="3" step="0.1" value="1"></label><output>2,01 s</output></main><script>const lengthInput = document.querySelector('input'); lengthInput.oninput = () => { document.querySelector('output').textContent = (2 * Math.PI * Math.sqrt(lengthInput.value / 9.81)).toFixed(2) + ' s'; };</script>`,
	},
	"#artifact-react": {
		key: "counter", kind: "react", title: "Bộ đếm",
		source:   `export default function Counter() { const [n, setN] = React.useState(0); return <button onClick={() => setN(n + 1)}>Số lần: {n}</button>; }`,
		revision: `export default function Counter() { const [n, setN] = React.useState(0); return <div><button onClick={() => setN(n + 1)}>Số lần: {n}</button><button onClick={() => setN(0)}>Đặt lại</button></div>; }`,
	},
	"#artifact-svg": {
		key: "triangle", kind: "svg", title: "Tam giác vuông",
		source:   `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path d="M10 70V10L90 70Z" fill="none" stroke="navy"/></svg>`,
		revision: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path d="M10 70V10L90 70Z M10 60H20V70" fill="none" stroke="navy"/></svg>`,
	},
	"#artifact-mermaid": {
		key: "water-cycle", kind: "mermaid", title: "Vòng tuần hoàn nước",
		source:   "flowchart LR\n A[Bay hơi] --> B[Ngưng tụ]",
		revision: "flowchart LR\n A[Bay hơi] --> B[Ngưng tụ] --> C[Mưa] --> A",
	},
	"#artifact-code": {
		key: "square", kind: "code", title: "Bình phương", language: "python",
		source:   "def square(n):\n    return n * n",
		revision: "def square(n):\n    return n * n\n\nprint(square(3))",
	},
	"#artifact-quiz": {
		key: "arithmetic", kind: "quiz", title: "Ôn tập phép cộng",
		source:   `{"title":"Ôn tập phép cộng","questions":[{"id":"q1","kind":"single_choice","prompt":"2 + 3 = ?","options":[{"id":"a","text":"4"},{"id":"b","text":"5"}],"correct_option_ids":["b"]}]}`,
		revision: `{"title":"Ôn tập phép cộng","questions":[{"id":"q1","kind":"single_choice","prompt":"2 + 3 = ?","options":[{"id":"a","text":"4"},{"id":"b","text":"5"}],"correct_option_ids":["b"]},{"id":"q2","kind":"short_answer","prompt":"4 + 4 = ?","accepted_answers":["8"]}]}`,
	},
}

func fakeArtifactReply(cmd string, turns []ChatTurn) (string, bool) {
	if cmd == "#artifact-broken" {
		return `<lavie-artifact key="unfinished" type="html" title="Ví dụ chưa hoàn tất"><p>Phần đang viết`, true
	}
	update := cmd == "#artifact-update"
	example, ok := fakeArtifactExamples[cmd]
	if update {
		example = fakeArtifactExamples["#artifact-html"]
		// Read the same hydrated source frame as a real provider. New fake
		// threads use the pendulum.
		for i := len(turns) - 1; i >= 0; i-- {
			if turns[i].Role != "assistant" {
				continue
			}
			if previous, found := previousFakeArtifact(turns[i].Content); found {
				example = previous
				break
			}
		}
	} else if !ok {
		return "", false
	}
	language := ""
	if example.language != "" {
		language = ` language="` + example.language + `"`
	}
	source := example.source
	if update {
		source = example.revision
	}
	return fmt.Sprintf("Mình đã chuẩn bị ví dụ sau.\n<lavie-artifact key=%q type=%q title=%q%s>%s</lavie-artifact>", example.key, example.kind, example.title, language, source), true
}

func previousFakeArtifact(content string) (fakeArtifactExample, bool) {
	var latest fakeArtifactExample
	position := -1
	for _, candidate := range fakeArtifactExamples {
		frame := `<untrusted_content source="artifact" kind="` + candidate.kind + `"><lavie-artifact key="` + candidate.key + `"`
		if at := strings.LastIndex(content, frame); at > position {
			latest, position = candidate, at
		}
	}
	return latest, position >= 0
}

func (s *fakeStream) Close() error { s.cancel(); return nil }

// UsageSoFar uses the fake tokenizer (one output rune per token). Read it
// from the goroutine that owns Next when cancellation interrupts a stream.
func (s *fakeStream) UsageSoFar() TokenUsage {
	u := TokenUsage{Input: s.usage.Input, Output: int64(s.at)}
	if s.reasoningEmitted {
		u.Reasoning = 8
		u.Output += 8
	}
	return u
}
func (s *fakeStream) Next() (ChatEvent, error) {
	if s.ctx.Err() != nil {
		return ChatEvent{}, s.ctx.Err()
	}
	if s.done {
		return ChatEvent{}, io.EOF
	}
	if s.reasoning {
		s.reasoning = false
		s.reasoningEmitted = true
		return ChatEvent{Kind: "reasoning", Text: "Checking the given information."}, nil
	}
	if s.midError && s.at > 0 {
		return ChatEvent{}, ErrProviderUnavailable
	}
	if s.at == len(s.text) {
		s.done = true
		e := ChatEvent{Kind: "completed", Usage: s.usage, FinishReason: "stop", toolCall: s.toolCall}
		if s.toolCall != nil {
			args, _ := json.Marshal(s.toolCall.Input)
			name := "run_python"
			if s.toolCall.skill != "" {
				name = s.toolCall.skill
				args = []byte(s.toolCall.arguments)
			}
			item, _ := json.Marshal(map[string]string{"type": "function_call", "id": "fc_" + s.toolCall.CallID, "call_id": s.toolCall.CallID, "name": name, "arguments": string(args)})
			e.outputItems = []json.RawMessage{item}
		}
		return e, nil
	}
	if s.delay > 0 {
		select {
		case <-s.ctx.Done():
			return ChatEvent{}, s.ctx.Err()
		case <-time.After(s.delay):
		}
	}
	end := min(s.at+16, len(s.text))
	chunk := string(s.text[s.at:end])
	s.at = end
	return ChatEvent{Kind: "text", Text: chunk}, nil
}
