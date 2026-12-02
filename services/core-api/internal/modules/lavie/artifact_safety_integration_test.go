//go:build integration

package lavie

import (
	"context"
	"crypto/sha256"
	"fmt"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// This fixture shares only the restricted runtime pool with the parent test.
// Each case gets its own thread, provider stream, and idempotency receipt.
func artifactSafetyFixture(t *testing.T, service *Service, actor Actor) {
	const start = "<lavie-artifact key='demo' type='html' title='Demo'>"
	const end = "</lavie-artifact>"
	type sample struct {
		name         string
		chunks       []string
		status       string
		count, valid int
		cancel, fail bool
	}
	for _, tc := range []sample{
		{name: "open at EOF", chunks: []string{start + "partial"}, status: "complete", count: 1},
		{name: "invalid quiz", chunks: []string{"<lavie-artifact key='q' type='quiz' title='Quiz'>{}</lavie-artifact>"}, status: "complete", count: 1},
		{name: "byte overflow", chunks: []string{start + strings.Repeat("é", artifactContentLimit/2+1) + end}, status: "complete", count: 1},
		{name: "limit of four", chunks: []string{strings.Repeat(start+"answer"+end, 5)}, status: "complete", count: 4, valid: 4},
		{name: "invalid header", chunks: []string{"<lavie-artifact key='invalid!' title='T'>" + strings.Repeat("x", artifactMessageLimit+1024) + end}, status: "complete"},
		{name: "provider disconnect", chunks: []string{start + "prefix"}, status: "failed", count: 1, fail: true},
		{name: "cancel", chunks: []string{start + strings.Repeat("x", 1100), "unread"}, status: "interrupted", count: 1, cancel: true},
		{name: "blocked across approved batches", chunks: []string{start + strings.Repeat("x", 1100) + "boundary-", "signal" + end}, status: "blocked", count: 1},
		{name: "body classification", chunks: []string{start + "body-only" + end}, status: "blocked", count: 1},
		{name: "decoded title classification", chunks: []string{"<lavie-artifact key='demo' type='html' title='body&#45;only'>hidden" + end}, status: "blocked"},
		{name: "literal reference", chunks: []string{"Example:\n[[artifact:demo@1]]\nActual:\n" + start + "demo" + end}, status: "complete", count: 1, valid: 1},
		{name: "full prose budget", chunks: []string{strings.Repeat("p", artifactMessageLimit)}, status: "complete"},
		{name: "ordinary prose overflow", chunks: []string{strings.Repeat("p", artifactMessageLimit+1)}, status: "failed"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			chat := testProvider(func(ctx context.Context, req ChatRequest) (ChatStream, error) {
				if req.Title {
					return (fakeProvider{}).Stream(ctx, req)
				}
				events := make([]ChatEvent, 0, len(tc.chunks)+1)
				for _, chunk := range tc.chunks {
					events = append(events, ChatEvent{Kind: "text", Text: chunk})
				}
				if !tc.fail {
					events = append(events, ChatEvent{Kind: "completed", FinishReason: "stop", Usage: TokenUsage{Input: 10, Output: 10}})
				}
				return &eventList{events: events}, nil
			})
			mod := testModerator(func(_ context.Context, text string, _ []string) (ModerationResult, error) {
				return ModerationResult{Blocked: text == "body-only" || strings.Contains(text, "boundary-signal"), Category: "unsafe_content"}, nil
			})
			s := NewService(service.Store, service.cfg, chat, mod, nil)
			in := RunInput{Action: "send", Mode: "tutor", Text: "make a teaching resource", Key: uuid.New()}
			type capture struct {
				thread              uuid.UUID
				starts, ends, valid int
				terminal            string
				beforeArtifact      string
				body, text          strings.Builder
			}
			run := func(cancelLive bool) *capture {
				got := new(capture)
				ctx, cancel := context.WithCancel(t.Context())
				defer cancel()
				err := s.Run(ctx, actor, in, func(event string, data any) error {
					frame := data.(map[string]any)
					switch event {
					case "run.started":
						got.thread = frame["thread_id"].(uuid.UUID)
					case "artifact.started":
						got.starts++
						got.beforeArtifact = got.text.String()
					case "artifact.delta":
						got.body.WriteString(frame["text"].(string))
						if cancelLive {
							cancel()
						}
					case "artifact.completed":
						got.ends++
						if frame["valid"].(bool) {
							got.valid++
						}
					case "text.delta":
						got.text.WriteString(frame["text"].(string))
					case "run.error", "run.completed":
						got.terminal = event
					}
					return nil
				})
				if err != nil {
					t.Fatal(err)
				}
				return got
			}
			live := run(tc.cancel)
			if live.starts != tc.count || live.ends != tc.count || live.valid != tc.valid {
				t.Fatalf("unexpected live counts %d/%d/%d", live.starts, live.ends, live.valid)
			}
			d, err := s.Detail(t.Context(), actor, live.thread)
			if err != nil || len(d.Messages) != 2 {
				t.Fatal("thread detail", err)
			}
			m := d.Messages[1]
			if m.Status != tc.status || len(m.Content) > artifactMessageLimit {
				t.Fatalf("unexpected message status %s, length %d", m.Status, len(m.Content))
			}
			replay := run(false)
			if tc.status == "blocked" {
				list, err := s.ListThreadArtifacts(t.Context(), actor, live.thread)
				if err != nil || len(list.Items) != 0 || len(m.Artifacts) != 0 || replay.starts != 0 || replay.body.Len() != 0 || strings.Contains(live.body.String(), "signal") || strings.Contains(live.body.String(), "body-only") || replay.text.String() != m.Content {
					t.Fatal("blocked content visible", err)
				}
				return
			}
			if replay.terminal != live.terminal || replay.text.String() != m.Content || live.text.String() != m.Content || replay.body.String() != live.body.String() || replay.starts != live.starts || replay.ends != live.ends || replay.valid != live.valid {
				t.Fatal("replay differs from durable or live output")
			}
			if len(m.Artifacts) != tc.count {
				t.Fatalf("got %d summaries", len(m.Artifacts))
			}
			if tc.name == "full prose budget" && m.Content != tc.chunks[0] {
				t.Fatal("lost the end of a bounded prose response")
			}
			if tc.name == "literal reference" && (live.beforeArtifact != replay.beforeArtifact || !strings.Contains(replay.beforeArtifact, "Actual:")) {
				t.Fatal("replayed the literal instead of the server-created reference")
			}
			for _, summary := range m.Artifacts {
				v, err := s.GetArtifactVersion(t.Context(), actor, live.thread, summary.ArtifactID, summary.Version)
				if err != nil || len(v.Content) > artifactContentLimit || len(v.Content) != summary.Bytes || fmt.Sprintf("%x", sha256.Sum256([]byte(v.Content))) != summary.SHA256 {
					t.Fatal("invalid version storage", err)
				}
			}
			if (tc.name == "limit of four" || tc.name == "invalid header") && !strings.Contains(m.Content, "```") && !strings.Contains(m.Content, "~~~") {
				t.Fatal("degraded block has no Markdown fence")
			}
		})
	}
}
