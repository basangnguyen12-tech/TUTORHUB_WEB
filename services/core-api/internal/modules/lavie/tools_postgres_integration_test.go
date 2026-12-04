//go:build integration

package lavie

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func pythonToolFixture(t *testing.T, db *pgxpool.Pool, base *Service, actor, other Actor) {
	for _, kind := range []string{"complete", "unsafe output", "unsafe code", "timeout", "cancel", "three rounds"} {
		t.Run(kind, func(t *testing.T) {
			ctx := t.Context()
			legs := 0
			chat := testProvider(func(ctx context.Context, req ChatRequest) (ChatStream, error) {
				if req.Title {
					return (fakeProvider{}).Stream(ctx, req)
				}
				legs++
				if kind == "unsafe code" || kind == "three rounds" {
					text := ""
					final := ChatEvent{Kind: "completed", Usage: TokenUsage{Input: 100, Output: 20}, FinishReason: "stop"}
					if req.RunPython {
						code := "print(2)"
						if kind == "unsafe code" {
							code = "#blocked code"
						}
						final.toolCall = &functionCall{CallID: fmt.Sprintf("call_%d", legs), Input: PythonInput{Code: code}}
					} else {
						text = "Three calculations complete."
					}
					return &eventList{events: []ChatEvent{{Kind: "text", Text: text}, final}}, nil
				}
				if legs == 2 {
					var function struct{ Output string }
					if len(req.toolHistory) != 2 || json.Unmarshal(req.toolHistory[1], &function) != nil ||
						!strings.HasPrefix(function.Output, `<untrusted_content source="tool_result">`) ||
						strings.Contains(function.Output, "student@example.test") {
						t.Error("incorrect wrapped or redacted result")
					}
				}
				return (fakeProvider{}).Stream(ctx, req)
			})
			s := NewService(base.Store, base.cfg, chat, localModeration{}, nil)
			if kind == "timeout" {
				s.toolWait = 25 * time.Millisecond
			}
			in := RunInput{Action: "send", Mode: "tutor", Text: "#analyze", Key: uuid.New(), ClientTools: []string{"run_python"}}
			start, err := s.Usage(ctx, actor)
			if err != nil {
				t.Fatal(err)
			}
			var id, thread uuid.UUID
			var completed Message
			calls := 0
			last := ToolResult{}
			err = s.Run(ctx, actor, in, func(event string, data any) error {
				frame := data.(map[string]any)
				switch event {
				case "run.started":
					id = frame["assistant_message_id"].(uuid.UUID)
					thread = frame["thread_id"].(uuid.UUID)
				case "tool.call":
					calls++
					if acquired := s.Store.db.(*pgxpool.Pool).Stat().AcquiredConns(); acquired != 0 {
						t.Errorf("holding %d DB connections during client handoff", acquired)
					}
					if frame["name"] != "run_python" || frame["round"] != calls {
						t.Error("wrong tool or round")
					}
					last = ToolResult{CallID: frame["call_id"].(string), Status: "completed", Stdout: "4", Stderr: "student@example.test", DurationMS: 10}
					if e := s.SubmitToolResult(ctx, other, id, last); !errors.Is(e, ErrMissing) && !errors.Is(e, pgx.ErrNoRows) {
						t.Errorf("cross-owner submission: %v", e)
					}
					wrong := last
					wrong.CallID = "wrong"
					if e := s.SubmitToolResult(ctx, actor, id, wrong); !errors.Is(e, ErrConflict) {
						t.Errorf("unmatched submission: %v", e)
					}
					switch kind {
					case "timeout":
						return nil
					case "cancel":
						return s.Cancel(ctx, actor, id)
					case "unsafe output":
						last.Stdout = "#blocked self-harm"
					}
					if e := s.SubmitToolResult(ctx, actor, id, last); e != nil {
						return e
					}
					return s.SubmitToolResult(ctx, actor, id, last)
				case "run.completed":
					completed = frame["assistant_message"].(Message)
				}
				return nil
			})
			if err != nil {
				t.Fatal(err)
			}
			wantCalls, wantLegs, status := 1, 1, "complete"
			switch kind {
			case "complete":
				wantLegs = 2
			case "unsafe code":
				wantCalls, status = 0, "blocked"
			case "unsafe output":
				status = "blocked"
			case "timeout", "cancel":
				status = "interrupted"
			case "three rounds":
				wantCalls, wantLegs = 3, 4
			}
			if calls != wantCalls || legs != wantLegs || completed.Status != status {
				t.Fatalf("calls=%d legs=%d status=%q", calls, legs, completed.Status)
			}
			var count, rows, unsafe int
			var tokens int64
			if err = db.QueryRow(ctx, `SELECT tool_calls_count,input_tokens,(SELECT count(*) FROM tutorhub.lavie_tool_executions WHERE message_id=m.id),
				(SELECT count(*) FROM tutorhub.lavie_tool_executions WHERE message_id=m.id AND (stdout_excerpt LIKE '%#blocked%' OR stderr_excerpt LIKE '%@%')) FROM tutorhub.lavie_messages m WHERE id=$1`, id).Scan(&count, &tokens, &rows, &unsafe); err != nil || count != wantCalls || rows != wantCalls || unsafe != 0 {
				t.Fatal("tool history/PII", err, count, rows, unsafe)
			}
			if kind == "three rounds" && tokens < 400 {
				t.Fatal("continuation usage lost", tokens)
			}
			end, err := s.Usage(ctx, actor)
			if err != nil || end.Runs.Used != start.Runs.Used+1 {
				t.Fatal("charged extra runs", err)
			}
			if kind == "complete" {
				if !strings.Contains(completed.Content, "| 4 |") || len(completed.Artifacts) != 1 || len(completed.ToolExecutions) != 1 {
					t.Fatal("incomplete analysis projection", completed.Status)
				}
				if err = s.SubmitToolResult(ctx, actor, id, last); err != nil {
					t.Fatal("durable receipt", err)
				}
				d, err := s.Detail(ctx, actor, thread)
				if err != nil || len(d.Messages[len(d.Messages)-1].ToolExecutions) != 1 {
					t.Fatal("reload lost execution", err)
				}
				if err = s.Run(ctx, actor, in, func(event string, data any) error {
					if event == "tool.call" {
						t.Error("replay reissued tool")
					}
					return nil
				}); err != nil || legs != wantLegs {
					t.Fatal("replay reissued provider", err)
				}
			}
			if status == "blocked" {
				var events int
				if err = db.QueryRow(ctx, "SELECT count(*) FROM tutorhub.lavie_safety_events WHERE message_id=$1", id).Scan(&events); err != nil || events != 1 || len(completed.ToolExecutions) != 0 {
					t.Fatal("missing or unsafe blocked projection", err, events)
				}
			}
			if status == "interrupted" {
				if e := s.SubmitToolResult(ctx, actor, id, last); !errors.Is(e, ErrConflict) {
					t.Fatalf("late result: %v", e)
				}
			}
		})
	}
}
