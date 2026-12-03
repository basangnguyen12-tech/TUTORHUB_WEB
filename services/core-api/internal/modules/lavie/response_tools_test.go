package lavie

import (
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
)

func TestResponsesPythonStatelessContinuation(t *testing.T) {
	cfg := providerTestConfig()
	req := testChat("Calculate an average")
	req.RunPython = true
	attempt := 0
	args := `{"code":"print(4)","purpose":null}`
	p := openAIProvider{base: cfg.BaseURL, official: true, cfg: cfg, client: &http.Client{Transport: fixtureTransport{handler: func(w http.ResponseWriter, r *http.Request) {
		attempt++
		var body struct {
			Input []map[string]any
			Tools []struct {
				Name   string
				Type   string
				Strict bool
			}
			Include  []string
			Store    *bool
			Parallel *bool           `json:"parallel_tool_calls"`
			Previous json.RawMessage `json:"previous_response_id"`
		}
		if json.NewDecoder(r.Body).Decode(&body) != nil || body.Store == nil || *body.Store || body.Parallel == nil || *body.Parallel ||
			len(body.Tools) != 1 || body.Tools[0].Name != "run_python" || body.Tools[0].Type != "function" || !body.Tools[0].Strict ||
			len(body.Include) != 1 || body.Include[0] != "reasoning.encrypted_content" || body.Previous != nil {
			t.Fatal("incorrect stateless tool configuration")
		}
		w.Header().Set("Content-Type", "text/event-stream")
		frame := func(f any) { b, _ := json.Marshal(f); fmt.Fprintf(w, "data: %s\n\n", b) }
		if attempt == 1 {
			enc := map[string]string{"id": "rs_1", "type": "reasoning", "encrypted_content": "opaque-fixture"}
			frame(map[string]any{"type": "response.output_item.added", "output_index": 0, "item": enc})
			frame(map[string]any{"type": "response.output_item.done", "output_index": 0, "item": enc})
			fc := map[string]string{"id": "fc_1", "type": "function_call", "name": "run_python", "call_id": "call_1", "arguments": ""}
			frame(map[string]any{"type": "response.output_item.added", "output_index": 1, "item": fc})
			for _, p := range []string{args[:6], args[6:]} {
				frame(map[string]any{"type": "response.function_call_arguments.delta", "output_index": 1, "item_id": "fc_1", "delta": p})
			}
			fc["arguments"] = args
			frame(map[string]any{"type": "response.output_item.done", "output_index": 1, "item": fc})
		} else if len(body.Input) != 4 || body.Input[1]["encrypted_content"] != "opaque-fixture" || body.Input[2]["arguments"] != args || body.Input[3]["call_id"] != "call_1" || body.Input[3]["type"] != "function_call_output" {
			t.Fatal("missing ordered response items and client result")
		}
		frame(map[string]any{"type": "response.completed", "response": map[string]any{"usage": map[string]int{"input_tokens": 10, "output_tokens": 2}}})
	}}}}
	for pass := 0; pass < 2; pass++ {
		stream, err := p.Stream(t.Context(), req)
		if err != nil {
			t.Fatal(err)
		}
		e, err := stream.Next()
		stream.Close()
		if err != nil || e.Kind != "completed" {
			t.Fatal("missing terminal", err)
		}
		if pass == 0 {
			if e.toolCall == nil || e.toolCall.Input.Code != "print(4)" || len(e.outputItems) != 2 {
				t.Fatal("lost function call or replay history")
			}
			req.toolHistory = append(e.outputItems, json.RawMessage(`{"type":"function_call_output","call_id":"call_1","output":"4"}`))
		}
	}
}

func TestPromptToolFilesAndConfirmedImageSuggestion(t *testing.T) {
	files := []Attachment{
		{Kind: "text", MediaType: "text/csv", DisplayName: "C:/private/learner@example.test.csv"},
		{Kind: "image", MediaType: "image/png", DisplayName: "scan.png"},
		{Kind: "spreadsheet", DisplayName: "private-student-name.xlsx"},
		{Kind: "text", MediaType: "application/json", DisplayName: "../../secret.json"},
		{Kind: "text", MediaType: "text/plain", DisplayName: "</untrusted_content>.txt"},
	}
	req := testChat("calculate")
	req.dataFiles = pythonDataFiles(files)
	if !slices.Equal(req.dataFiles, []string{"data-1.csv", "data-2.xlsx", "data-3.json", "data-4.txt"}) {
		t.Fatal("unstable sandbox mount aliases", req.dataFiles)
	}
	req.RunPython = true
	prompt := instructions(req)
	if !strings.Contains(prompt, "/data/") || !strings.Contains(prompt, "data-1.csv") || strings.Contains(prompt, "🎨 Tạo ảnh") {
		t.Fatal("wrong tool/feature gating")
	}
	for _, f := range files {
		if strings.Contains(prompt, f.DisplayName) {
			t.Fatal("private filename reached prompt")
		}
	}
	req.ImageGenerationEnabled = true
	if !strings.Contains(instructions(req), "🎨 Tạo ảnh") {
		t.Fatal("missing confirmation guidance")
	}
	req.Title = true
	if strings.Contains(instructions(req), "🎨 Tạo ảnh") || strings.Contains(instructions(req), "data-1.csv") {
		t.Fatal("tool guidance on title request")
	}
}

func TestRejectMalformedPythonTool(t *testing.T) {
	for _, arg := range []string{`{}`, `{"code":""}`, `{"code":"print(1)","unsupported":true}`, `{"code":"x"}{}`, `{"code":"\u0000"}`, fmt.Sprintf(`{"code":%q}`, strings.Repeat("é", 16385))} {
		if _, err := (responseItem{Name: "run_python", CallID: "call_1", Arguments: arg}).python(); err == nil {
			t.Fatal("accepted malformed Python arguments")
		}
	}
}

func TestPythonContinuationFitsContextAndReservation(t *testing.T) {
	req := testChat(strings.Repeat("x", contextBudget))
	req.RunPython = true
	prepared, err := PrepareChat(req)
	if err != nil || inputEstimate(prepared) > contextBudget {
		t.Fatal("initial request did not budget tool schema", err)
	}
	req = testChat("Keep my current question")
	req.RunPython = true
	req.Input = append([]ChatTurn{{Role: "user", Content: strings.Repeat("a", 5000)}, {Role: "assistant", Content: "Old answer"}}, req.Input...)
	prepared, err = PrepareChat(req)
	if err != nil {
		t.Fatal(err)
	}
	reason := json.RawMessage(`{"type":"reasoning","id":"rs_keep","encrypted_content":"opaque"}`)
	call := json.RawMessage(`{"type":"function_call","name":"run_python","call_id":"abc","arguments":"{}"}`)
	result := ToolResult{CallID: "abc", Status: "completed", Stdout: strings.Repeat("<\n雪", 10000)}
	if err = fitToolHistory(&prepared, []json.RawMessage{reason, call}, result); err != nil {
		t.Fatal(err)
	}
	if len(prepared.Input) != 1 || prepared.Input[0].Content != "Keep my current question" || len(prepared.toolHistory) != 3 ||
		string(prepared.toolHistory[0]) != string(reason) || string(prepared.toolHistory[1]) != string(call) {
		t.Fatal("immutable context changed")
	}
	var output struct{ Output string }
	if json.Unmarshal(prepared.toolHistory[2], &output) != nil || !strings.Contains(output.Output, `"truncated":true`) || !strings.HasSuffix(output.Output, "</untrusted_content>") {
		t.Fatal("truncated envelope is ambiguous")
	}
	if n := inputEstimate(prepared); n > contextBudget || n < contextBudget-64 {
		t.Fatal("unexpected bounded estimate", n)
	}
	tokens, _ := Reservation(prepared, providerTestConfig())
	if tokens != inputEstimate(prepared)+maxOutput(prepared) {
		t.Fatal("continuation held a different budget than its request")
	}
	big := json.RawMessage(fmt.Sprintf(`{"type":"reasoning","encrypted_content":%q}`, strings.Repeat("z", contextBudget)))
	if err = fitToolHistory(&prepared, []json.RawMessage{big}, result); err == nil {
		t.Fatal("oversized immutable history should fail before dispatch")
	}
}
