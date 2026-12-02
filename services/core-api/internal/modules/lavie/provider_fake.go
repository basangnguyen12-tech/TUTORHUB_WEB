package lavie

import (
	"bytes"
	"context"
	"fmt"
	"io"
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
		if bytes.Contains(img.Data, []byte("#unsafe-image")) {
			return ModerationResult{true, "unsafe_content"}, nil
		}
	}
	if strings.Contains(s, "#unsafe-image") || strings.HasPrefix(s, "#blocked") || strings.HasPrefix(s, "#refusal") {
		return ModerationResult{true, "unsafe_content"}, nil
	}
	return ModerationResult{}, nil
}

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
}

func (fakeProvider) Stream(ctx context.Context, req ChatRequest) (ChatStream, error) {
	req, err := PrepareChat(req)
	if err != nil {
		return nil, err
	}
	if ctx.Err() != nil {
		return nil, ctx.Err()
	}
	user := strings.TrimSpace(req.Input[len(req.Input)-1].Content)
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
		return ChatEvent{Kind: "completed", Usage: s.usage, FinishReason: "stop"}, nil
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
