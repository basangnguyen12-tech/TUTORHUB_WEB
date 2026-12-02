//go:build integration

package lavie

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Exercise normal service entry points using the restricted runtime login.
func artifactBranchFixture(t *testing.T, s *Service, a, other, foreign Actor) {
	t.Helper()
	ctx := t.Context()
	type result struct {
		thread            uuid.UUID
		user, answer      Message
		source, text      string
		starts, completes int
		err               error
	}
	run := func(in RunInput) (r result) {
		r.err = s.Run(ctx, a, in, func(event string, data any) error {
			switch event {
			case "run.started":
				body := data.(map[string]any)
				r.thread = body["thread_id"].(uuid.UUID)
				r.user = body["user_message"].(Message)
			case "text.delta", "artifact.delta":
				raw, e := json.Marshal(data)
				if e != nil {
					return e
				}
				var delta struct{ Text string }
				if e = json.Unmarshal(raw, &delta); e != nil {
					return e
				}
				if event == "artifact.delta" {
					r.source += delta.Text
				} else {
					r.text += delta.Text
				}
			case "artifact.started":
				r.starts++
			case "artifact.completed":
				r.completes++
			case "run.completed":
				r.answer = data.(map[string]any)["assistant_message"].(Message)
			}
			return nil
		})
		return
	}
	assertRun := func(r result) ArtifactVersionSummary {
		t.Helper()
		if r.err != nil || r.answer.Status != "complete" || len(r.answer.Artifacts) != 1 || r.starts != 1 || r.completes != 1 {
			t.Fatalf("missing completed artifact: err=%v status=%s starts=%d ends=%d summaries=%d", r.err, r.answer.Status, r.starts, r.completes, len(r.answer.Artifacts))
		}
		v := r.answer.Artifacts[0]
		h := sha256.Sum256([]byte(r.source))
		if r.text != r.answer.Content || !strings.Contains(r.text, v.token()) || r.source == "" || strings.Contains(r.text, r.source) ||
			!v.Valid || v.MessageID != r.answer.ID || v.Bytes != len(r.source) || v.SHA256 != hex.EncodeToString(h[:]) {
			t.Fatal("stream/summary/content differ")
		}
		return v
	}
	first := RunInput{Action: "send", Mode: "tutor", Text: "#artifact-html", Key: uuid.New()}
	one := run(first)
	v1 := assertRun(one)
	if v1.Version != 1 || v1.Key != "pendulum" {
		t.Fatal("unexpected first version")
	}
	two := run(RunInput{Action: "send", Mode: "tutor", Thread: &one.thread, Parent: &one.answer.ID, Text: "#artifact-update", Key: uuid.New()})
	v2 := assertRun(two)
	if v2.ArtifactID != v1.ArtifactID || v2.Version != 2 || two.source == one.source {
		t.Fatal("follow-up did not revise the same key")
	}
	replay := run(first)
	if !reflect.DeepEqual(assertRun(replay), v1) || replay.source != one.source || replay.text != one.text {
		t.Fatal("replay changed artifact identity or output")
	}
	version, e := s.GetArtifactVersion(ctx, a, one.thread, v1.ArtifactID, 1)
	if e != nil || version.Content != one.source || !reflect.DeepEqual(version.ArtifactVersionSummary, v1) || len(version.Versions) != 2 {
		t.Fatal("full historical version", e)
	}
	list, e := s.ListThreadArtifacts(ctx, a, one.thread)
	if e != nil || len(list.Items) != 1 || list.Items[0].LatestVersion != 2 || len(list.Items[0].Versions) != 2 {
		t.Fatal("thread artifact list", e)
	}
	detail, e := s.Detail(ctx, a, one.thread)
	if e != nil || len(detail.Messages) != 4 || !reflect.DeepEqual(detail.Messages[1].Artifacts, []ArtifactVersionSummary{v1}) || !reflect.DeepEqual(detail.Messages[3].Artifacts, []ArtifactVersionSummary{v2}) {
		t.Fatal("message summary batch", e)
	}
	for _, outside := range []Actor{other, foreign} {
		if _, e = s.GetArtifactVersion(ctx, outside, one.thread, v1.ArtifactID, 1); !errors.Is(e, ErrMissing) {
			t.Fatal("version ownership check", e)
		}
		if _, e = s.ListThreadArtifacts(ctx, outside, one.thread); !errors.Is(e, ErrMissing) {
			t.Fatal("list ownership check", e)
		}
	}
	for _, leaf := range []struct {
		id         uuid.UUID
		want, omit string
	}{{one.answer.ID, one.source, two.source}, {two.answer.ID, two.source, one.source}} {
		e := s.scoped(ctx, a, target{thread: &one.thread}, func(ctx context.Context, tx pgx.Tx, _ string) error {
			path, e := pathTo(ctx, tx, a, one.thread, &leaf.id)
			if e != nil {
				return e
			}
			path = append(path, Message{Role: "user", Status: "complete", Content: "revise the model"})
			req, _, e := s.buildRunContext(ctx, tx, a, one.thread, path, ChatRequest{Alias: "standard", Mode: "tutor"})
			if e != nil {
				return e
			}
			var all string
			for _, turn := range req.Input {
				all += turn.Content
			}
			if !strings.Contains(all, leaf.want) || strings.Contains(all, leaf.omit) || !strings.Contains(all, `<untrusted_content source="artifact" kind="html"><lavie-artifact key="pendulum"`) || !strings.Contains(all, "</lavie-artifact></untrusted_content>") {
				t.Fatal("context selected source outside latest version on branch")
			}
			// A large preceding source must leave its token and the question intact.
			path[len(path)-2].Artifacts[0].Bytes = contextBudget + 1
			req, _, e = s.buildRunContext(ctx, tx, a, one.thread, path, ChatRequest{Alias: "standard", Mode: "tutor"})
			if e != nil {
				return e
			}
			history := req.Input[len(req.Input)-2]
			if !strings.Contains(history.Content, path[len(path)-2].Artifacts[0].token()) || strings.Contains(history.Content, "<lavie-artifact") {
				t.Fatal("oversize fallback lost compact reference")
			}
			return nil
		})
		if e != nil {
			t.Fatal(e)
		}
	}
	// Reject a checkpoint after the tentative version insert. The row,
	// counter increment and source must all roll back together.
	pending, e := s.beginRun(ctx, a, RunInput{Action: "send", Mode: "tutor", Thread: &one.thread, Parent: &one.answer.ID, Text: "rollback fixture", Key: uuid.New()}, s.cfg, nil)
	if e != nil {
		t.Fatal(e)
	}
	draft, e := s.beginArtifact(ctx, a, one.thread, pending.Assistant.ID, artifactHeader{Key: v1.Key, Type: "html", Title: "Rollback"})
	if e != nil {
		t.Fatal(e)
	}
	if e = draft.complete(ctx, "hello", true, strings.Repeat("x", artifactMessageLimit+1), ""); e == nil {
		t.Fatal("invalid checkpoint committed")
	}
	if _, e = s.GetArtifactVersion(ctx, a, one.thread, v1.ArtifactID, 3); !errors.Is(e, ErrMissing) {
		t.Fatal("rolled-back source is readable", e)
	}
	if _, _, e = s.finish(ctx, a, pending, outcome{Status: "interrupted", Reason: "cancelled"}); e != nil {
		t.Fatal(e)
	}
	// Submit both branches concurrently through normal edit/regenerate handling.
	edits := []RunInput{
		{Action: "edit", Mode: "tutor", Text: "#artifact-html", Thread: &one.thread, Parent: &one.user.ID, Key: uuid.New()},
		{Action: "regenerate", Mode: "tutor", Thread: &one.thread, Parent: &one.answer.ID, Key: uuid.New()},
	}
	ch := make(chan result, len(edits))
	for _, in := range edits {
		go func() { ch <- run(in) }()
	}
	var numbers []int
	for range edits {
		v := assertRun(<-ch)
		if v.ArtifactID != v1.ArtifactID {
			t.Fatal("branch changed artifact identity")
		}
		numbers = append(numbers, v.Version)
	}
	slices.Sort(numbers)
	if !slices.Equal(numbers, []int{3, 4}) {
		t.Fatalf("branch allocation %v", numbers)
	}
	if e := s.Hide(ctx, a, one.thread); e != nil {
		t.Fatal(e)
	}
	if _, e := s.GetArtifactVersion(ctx, a, one.thread, v1.ArtifactID, 1); !errors.Is(e, ErrMissing) {
		t.Fatal("hidden thread remained readable", e)
	}
	artifactReferenceFixture(t, s, a)
}

func artifactReferenceFixture(t *testing.T, s *Service, a Actor) {
	t.Helper()
	ctx := t.Context()
	pending, e := s.beginRun(ctx, a, RunInput{Action: "send", Mode: "tutor", Text: "generate diagram", Key: uuid.New()}, s.cfg, nil)
	if e != nil {
		t.Fatal(e)
	}
	hidden, e := s.beginArtifact(ctx, a, pending.ThreadID, pending.Assistant.ID, artifactHeader{Key: "unreferenced", Type: "markdown", Title: "Interrupted"})
	if e != nil {
		t.Fatal(e)
	}
	if e = hidden.complete(ctx, "", false, "", ""); e != nil {
		t.Fatal(e)
	}
	if _, e = s.GetArtifactVersion(ctx, a, pending.ThreadID, hidden.ID, 1); !errors.Is(e, ErrMissing) {
		t.Fatal("unreferenced version readable during streaming", e)
	}
	draft, e := s.beginArtifact(ctx, a, pending.ThreadID, pending.Assistant.ID, artifactHeader{Key: "diagram", Type: "mermaid", Title: "Diagram"})
	if e != nil {
		t.Fatal(e)
	}
	const reference = "\n[[artifact:diagram@1]]\n"
	const body = "flowchart LR; A-->B"
	prose := "student@example.test\nLiteral example:" + reference + "Real version:"
	content := prose + reference
	if e = draft.complete(ctx, body, true, content, ""); e != nil {
		t.Fatal(e)
	}
	if _, _, e = s.finish(ctx, a, pending, outcome{Status: "failed", Reason: "provider_error", Code: "lavie_provider_error", Text: content}); e != nil {
		t.Fatal(e)
	}
	version, e := s.GetArtifactVersion(ctx, a, pending.ThreadID, draft.ID, 1)
	if e != nil || version.MessageOffset == nil || *version.MessageOffset != len(prose) {
		t.Fatal("missing durable source position", e)
	}
	raw, e := json.Marshal(version)
	if e != nil || !strings.Contains(string(raw), "message_offset") {
		t.Fatal("public version missing its reference position", e)
	}
	e = s.scoped(ctx, a, target{thread: &pending.ThreadID}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		path, e := pathTo(ctx, tx, a, pending.ThreadID, &pending.Assistant.ID)
		if e != nil {
			return e
		}
		path = append(path, Message{Role: "user", Status: "complete", Content: "revise"})
		for _, status := range []string{"complete", "failed"} {
			path[len(path)-2].Status = status
			req, _, e := s.buildRunContext(ctx, tx, a, pending.ThreadID, path, ChatRequest{Alias: "standard", Mode: "tutor"})
			if e != nil {
				return e
			}
			turn := req.Input[len(req.Input)-2].Content
			if !strings.Contains(turn, body) || strings.Contains(turn, "student@example.test") {
				t.Fatal("missing verified artifact context")
			}
			if status == "complete" && !strings.Contains(turn, "[redacted]\nLiteral example:"+reference+"Real version:\n<untrusted_content") {
				t.Fatal("hydrated literal reference instead of generated reference")
			}
			if status == "failed" && (strings.Contains(turn, "Real version") || strings.Contains(turn, "Literal example") || strings.Contains(turn, reference)) {
				t.Fatal("failed prose entered context")
			}
		}
		return nil
	})
	if e != nil {
		t.Fatal(e)
	}
}
