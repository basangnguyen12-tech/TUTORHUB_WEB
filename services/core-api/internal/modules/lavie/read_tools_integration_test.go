//go:build integration

package lavie

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type mixedDomains struct{ LearningDomains }

func (mixedDomains) Classes(context.Context, Actor) ([]SkillClass, error) {
	return []SkillClass{{ID: uuid.New(), Title: "Toán a@example.org", Role: "student"}}, nil
}

func mixedToolFixture(t *testing.T, base *Service, a Actor) {
	ctx := t.Context()
	legs := 0
	chat := testProvider(func(ctx context.Context, r ChatRequest) (ChatStream, error) {
		if r.Title {
			return (fakeProvider{}).Stream(ctx, r)
		}
		legs++
		if inputEstimate(r) > contextBudget {
			t.Error("context exceeded")
		}
		terminal := ChatEvent{Kind: "completed", FinishReason: "stop", Usage: TokenUsage{Input: 50, Output: 10}}
		switch legs {
		case 1:
			terminal.toolCall = &functionCall{CallID: "classes", skill: "list_my_classes", arguments: "{}"}
		case 2, 3, 4:
			if !r.RunPython || !r.skills || strings.Contains(string(r.toolHistory[0]), "example.org") {
				t.Error("mixed continuation or redaction")
			}
			terminal.toolCall = &functionCall{CallID: fmt.Sprintf("py%d", legs), Input: PythonInput{Code: "print(1)"}}
		case 5:
			if len(r.functionTools()) != 0 {
				t.Error("tools enabled after four rounds")
			}
			return &eventList{events: []ChatEvent{{Kind: "text", Text: `Xong.<lavie-suggestions>["Ôn thêm?"]</lavie-suggestions>`}, terminal}}, nil
		default:
			t.Error("extra round")
		}
		return &eventList{events: []ChatEvent{terminal}}, nil
	})
	svc := NewService(base.Store, base.cfg, chat, localModeration{}, nil).WithLearningDomains(mixedDomains{})
	in := RunInput{Action: "send", Mode: "tutor", Text: "mixed", Key: uuid.New(), ClientTools: []string{"run_python"}}
	var id uuid.UUID
	calls, completed := 0, 0
	emit := func(event string, v any) error {
		data := v.(map[string]any)
		switch event {
		case "run.started":
			id = data["assistant_message_id"].(uuid.UUID)
		case "tool.call":
			calls++
			if data["round"] != calls {
				t.Error("Python round includes server calls")
			}
			return svc.SubmitToolResult(ctx, a, id, ToolResult{CallID: data["call_id"].(string), Status: "completed", Stdout: "1"})
		case "run.completed":
			completed++
			m := data["assistant_message"].(Message)
			if m.Content != "Xong." || len(m.SkillExecutions) != 1 || m.SkillExecutions[0].ItemCount != 1 || len(m.ToolExecutions) != 3 || len(m.FollowUpSuggestions) != 1 {
				t.Error("incomplete projection")
			}
		}
		return nil
	}
	for range 2 {
		if err := svc.Run(ctx, a, in, emit); err != nil {
			t.Fatal(err)
		}
	}
	if legs != 5 || calls != 3 || completed != 2 {
		t.Fatal("mixed tool replay", legs, calls, completed)
	}
}

// Force the same model output in every mode, including after a late safety
// signal. This checks the server rule independently of fake prompt behavior.
func metadataSettlementFixture(t *testing.T, base *Service, a Actor) {
	const mistake = `<lavie-mistake>{"subject":"math","topic":"Fractions","prompt_summary":"Compare","mistake_summary":"Denominator","correction_hint":"Draw equal parts"}</lavie-mistake>`
	for _, tc := range []struct {
		name, mode, tail, status string
		want                     int
	}{
		{"late block", "tutor", "suicide", "blocked", 0},
		{"outside tutor", "deep", "Done", "complete", 0},
		{"duplicate topic", "tutor", "Done", "complete", 1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			chat := testProvider(func(ctx context.Context, r ChatRequest) (ChatStream, error) {
				if r.Title {
					return (fakeProvider{}).Stream(ctx, r)
				}
				return &eventList{events: []ChatEvent{{Kind: "text", Text: mistake + mistake + `<lavie-suggestions>["Try again?"]</lavie-suggestions>` + tc.tail}, {Kind: "completed", FinishReason: "stop"}}}, nil
			})
			s := NewService(base.Store, base.cfg, chat, localModeration{}, nil)
			var answer Message
			err := s.Run(t.Context(), a, RunInput{Action: "send", Mode: tc.mode, Text: "Review", Key: uuid.New()}, func(event string, v any) error {
				if event == "run.completed" {
					answer = v.(map[string]any)["assistant_message"].(Message)
				}
				return nil
			})
			if err != nil || answer.Status != tc.status || len(answer.CapturedMistakes) != tc.want || strings.Contains(answer.Content, "lavie-") || tc.status == "blocked" && len(answer.FollowUpSuggestions) > 0 {
				t.Fatal("unexpected settlement", err, answer.Status)
			}
			var n int
			if err = s.transaction(t.Context(), func(ctx context.Context, tx pgx.Tx) error {
				return tx.QueryRow(ctx, "SELECT count(*) FROM tutorhub.lavie_mistakes WHERE "+owner+" AND source_message_id=$3", a.Tenant, a.User, answer.ID).Scan(&n)
			}); err != nil || n != tc.want {
				t.Fatal("unexpected notebook writes", err, n)
			}
		})
	}
}
