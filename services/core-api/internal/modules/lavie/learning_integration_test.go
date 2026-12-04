//go:build integration

package lavie

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type learningRecorder struct {
	ChatProvider
	prompts chan string
}

func (p learningRecorder) Stream(ctx context.Context, r ChatRequest) (ChatStream, error) {
	if !r.Title {
		p.prompts <- r.Input[len(r.Input)-1].Content
	}
	return p.ChatProvider.Stream(ctx, r)
}

func testLearning(t *testing.T, svc *Service, a, other, foreign Actor) {
	ctx := t.Context()
	recorder := learningRecorder{svc.chat, make(chan string, 8)}
	s := NewService(svc.Store, svc.cfg, recorder, svc.moderation, nil)
	run := func(text, mode string) (Message, string) {
		t.Helper()
		var answer Message
		e := s.Run(ctx, a, RunInput{Action: "send", Mode: mode, Key: uuid.New(), Text: text}, func(event string, data any) error {
			if event == "run.completed" {
				answer = data.(map[string]any)["assistant_message"].(Message)
			}
			return nil
		})
		if e != nil || answer.Status != "complete" {
			t.Fatalf("learning run: %s %v", answer.Status, e)
		}
		select {
		case prompt := <-recorder.prompts:
			return answer, prompt
		default:
			t.Fatal("missing provider prompt")
			return Message{}, ""
		}
	}
	create := func(content string) Memory {
		t.Helper()
		v, e := s.CreateMemory(ctx, a, MemoryInput{Subject: "math", Content: content})
		if e != nil {
			t.Fatal(e)
		}
		return v
	}
	mem := create("explain-fractions learner@example.test")
	if strings.Contains(mem.Content, "@") {
		t.Fatal("email persisted")
	}
	disabled := create("disabled-note")
	hidden := create("hidden-note")
	off := false
	if _, e := s.UpdateMemory(ctx, a, disabled.ID, disabled.Version, MemoryPatch{Enabled: &off}); e != nil {
		t.Fatal(e)
	}
	if e := s.DeleteMemory(ctx, a, hidden.ID); e != nil {
		t.Fatal(e)
	}
	if _, e := s.CreateMemory(ctx, a, MemoryInput{Subject: "math", Content: "#blocked"}); !errors.Is(e, ErrLearningBlocked) {
		t.Fatal("moderation", e)
	}
	if _, prompt := run("#math", "tutor"); strings.Contains(prompt, "learning_memory") || strings.Contains(prompt, "explain-fractions") {
		t.Fatal("memory injected before opt-in")
	}
	if _, e := s.SetMemoryPreferences(ctx, a, 1, true); e != nil {
		t.Fatal(e)
	}
	answer, prompt := run("#mistake", "tutor")
	if !strings.Contains(prompt, `<untrusted_content source="learning_memory">`) || !strings.Contains(prompt, "explain-fractions") || strings.Contains(prompt, "disabled-note") || strings.Contains(prompt, "hidden-note") {
		t.Fatal("incorrect memory injection")
	}
	if len(answer.CapturedMistakes) != 1 || strings.Contains(answer.Content, "<lavie-") || len(answer.FollowUpSuggestions) == 0 {
		t.Fatal("missing moderated tutor projection")
	}
	m := answer.CapturedMistakes[0]
	if m.SourceMessageID == nil || *m.SourceMessageID != answer.ID || m.SourceThreadID == nil {
		t.Fatal("wrong source")
	}
	if otherMode, _ := run("#mistake", "deep"); len(otherMode.CapturedMistakes) != 0 {
		t.Fatal("captured outside tutor")
	}
	for _, outsider := range []Actor{other, foreign} {
		if e := s.DeleteMemory(ctx, outsider, mem.ID); !errors.Is(e, ErrMissing) {
			t.Fatal("memory isolation", e)
		}
		if _, e := s.ReviewMistake(ctx, outsider, m.ID, "good"); !errors.Is(e, ErrMissing) {
			t.Fatal("mistake isolation", e)
		}
	}
	for i, tc := range []struct {
		outcome     string
		level, days int
	}{{"again", 0, 1}, {"good", 1, 1}, {"good", 2, 3}, {"good", 3, 7}, {"mastered", 3, 21}, {"again", 2, 1}} {
		v, e := s.ReviewMistake(ctx, a, m.ID, tc.outcome)
		if e != nil || v.MasteryLevel != tc.level || v.ReviewCount != i+1 || v.LastReviewedAt == nil || v.NextReviewAt.Sub(*v.LastReviewedAt) != time.Duration(tc.days)*24*time.Hour {
			t.Fatalf("review %d: %v", i, e)
		}
	}
	in := m.MistakeInput
	in.Topic = "manual-topic"
	in.SourceThreadID = nil
	manual, e := s.CreateMistake(ctx, a, in)
	if e != nil || manual.SourceThreadID == nil {
		t.Fatal("manual save", e)
	}
	if _, e = s.CreateMistake(ctx, a, in); !errors.Is(e, ErrConflict) {
		t.Fatal("duplicate", e)
	}
	detail, e := s.Detail(ctx, a, *m.SourceThreadID)
	if e != nil || len(detail.Messages) != 2 || len(detail.Messages[1].CapturedMistakes) != 1 {
		t.Fatal("manual save changed captured projection", e)
	}
	page, e := s.ListMistakes(ctx, a, MistakeFilter{Limit: 1})
	if e != nil || len(page.Items) != 1 || page.NextCursor == "" {
		t.Fatal("first page", e)
	}
	next, e := s.ListMistakes(ctx, a, MistakeFilter{Limit: 1, Cursor: page.NextCursor})
	if e != nil || len(next.Items) != 1 || next.Items[0].ID == page.Items[0].ID {
		t.Fatal("second page", e)
	}
	e = s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, "UPDATE tutorhub.lavie_mistakes SET next_review_at=now() WHERE "+owner+" AND id=$3", a.Tenant, a.User, manual.ID); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_memories(tenant_id,owner_user_id,subject,content) SELECT $1,$2,'math',repeat('ệ',280) FROM generate_series(1,47)`, a.Tenant, a.User); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_mistakes(tenant_id,owner_user_id,subject,topic,prompt_summary,mistake_summary,correction_hint)
 SELECT $1,$2,'math',i::text,'a','b','c' FROM generate_series(1,197) i`, a.Tenant, a.User); err != nil {
			return err
		}
		text, err := loadLearningMemory(ctx, tx, a)
		if len(text) > 2000 || !strings.Contains(text, "ệ") {
			t.Fatal("invalid memory byte limit")
		}
		return err
	})
	if e != nil {
		t.Fatal(e)
	}
	due, e := s.ListMistakes(ctx, a, MistakeFilter{DueOnly: true})
	if e != nil || due.DueCount != 1 || len(due.Items) != 1 || due.Items[0].ID != manual.ID {
		t.Fatal("due filtering", e)
	}
	if _, e = s.ArchiveMistake(ctx, a, manual.ID, manual.Version, true); e != nil {
		t.Fatal(e)
	}
	due, e = s.ListMistakes(ctx, a, MistakeFilter{DueOnly: true})
	if e != nil || due.DueCount != 0 || len(due.Items) != 0 {
		t.Fatal("archived counted", e)
	}
	// Two independent requests race for the last free slot in each collection.
	lastSlot := func(create func() error) {
		t.Helper()
		start := make(chan struct{})
		results := make(chan error, 2)
		for range 2 {
			go func() { <-start; results <- create() }()
		}
		close(start)
		first, second := <-results, <-results
		if first == nil {
			first, second = second, first
		}
		if !errors.Is(first, ErrLearningLimit) || second != nil {
			t.Fatalf("last slot: %v, %v", first, second)
		}
	}
	lastSlot(func() error {
		_, err := s.CreateMemory(ctx, a, MemoryInput{Subject: "math", Content: "last memory"})
		return err
	})
	lastSlot(func() error {
		entry := in
		entry.Topic = uuid.NewString()
		_, err := s.CreateMistake(ctx, a, entry)
		return err
	})
	if full, _ := run("#mistake", "tutor"); len(full.CapturedMistakes) != 0 {
		t.Fatal("captured past notebook cap")
	}
	if _, e = s.CreateMemory(ctx, a, MemoryInput{Subject: "math", Content: "over capacity"}); !errors.Is(e, ErrLearningLimit) {
		t.Fatal("memory cap", e)
	}
	in.Topic = "over capacity"
	if _, e = s.CreateMistake(ctx, a, in); !errors.Is(e, ErrLearningLimit) {
		t.Fatal("mistake cap", e)
	}
	if e = s.DeleteMistake(ctx, a, manual.ID); e != nil {
		t.Fatal(e)
	}
	if _, e = s.CreateMistake(ctx, a, in); e != nil {
		t.Fatal("hidden item still counted", e)
	}
	if n, e := s.ClearMemories(ctx, a); e != nil || n != 50 {
		t.Fatal("clear count", n, e)
	}
	if e := s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		var short bool
		err := tx.QueryRow(ctx, `SELECT
 EXISTS(SELECT FROM tutorhub.lavie_memories WHERE tenant_id=$1 AND owner_user_id=$2 AND id=$3 AND retention_until<=hidden_at+interval '30 days') AND
 EXISTS(SELECT FROM tutorhub.lavie_mistakes WHERE tenant_id=$1 AND owner_user_id=$2 AND id=$4 AND retention_until<=hidden_at+interval '30 days')`, a.Tenant, a.User, mem.ID, manual.ID).Scan(&short)
		if err == nil && !short {
			return errors.New("hidden rows retained too long")
		}
		return err
	}); e != nil {
		t.Fatal(e)
	}
}
