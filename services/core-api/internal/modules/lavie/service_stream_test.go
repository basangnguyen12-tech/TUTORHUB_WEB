package lavie

import (
	"context"
	"errors"
	"io"
	"strings"
	"testing"
	"time"

	"github.com/tutorhub-v2/core-api/internal/config"
)

type testModerator func(context.Context, string, []string) (ModerationResult, error)

func (m testModerator) Check(ctx context.Context, text string, values []string, images ...ChatImage) (ModerationResult, error) {
	return m(ctx, text, values)
}

type testProvider func(context.Context, ChatRequest) (ChatStream, error)

func (p testProvider) Stream(ctx context.Context, r ChatRequest) (ChatStream, error) {
	return p(ctx, r)
}

type eventList struct{ events []ChatEvent }

func (s *eventList) Close() error { return nil }
func (s *eventList) Next() (ChatEvent, error) {
	if len(s.events) == 0 {
		return ChatEvent{}, io.EOF
	}
	v := s.events[0]
	s.events = s.events[1:]
	return v, nil
}
func fakeRun(s string) *pendingRun {
	return &pendingRun{Request: testChat(s), User: Message{Role: "user", Content: s}, Assistant: Message{Role: "assistant", Mode: "tutor", Alias: "standard"}}
}

func TestGenerateClassifiesPreStreamAndMidStreamFailure(t *testing.T) {
	s := NewService(nil, config.LavieConfig{Provider: "fake"}, fakeProvider{}, localModeration{}, nil)
	for _, cmd := range []string{"#error-before", "#error-mid"} {
		var opened bool
		o := outcome{Status: "failed"}
		var events []string
		err := s.generate(context.Background(), Actor{}, fakeRun(cmd), &o, time.Now(), func(e string, _ any) error { events = append(events, e); return nil }, &opened)
		if !errors.Is(err, ErrUnavailable) || o.UnknownTokens != 0 || o.UnknownCost != 0 {
			t.Fatal("failed fake run must settle")
		}
		if cmd == "#error-before" {
			if opened || len(events) > 0 || o.Tokens.Input != 0 {
				t.Fatal("pre-stream failure opened a stream")
			}
		} else if !opened || len(events) != 2 || events[0] != "run.started" || events[1] != "text.delta" || o.Tokens.Input == 0 || o.Tokens.Output == 0 {
			t.Fatal("mid-stream failure dropped partial text or usage")
		}
	}
}

func TestGenerateHonorsModerationGateAndCancellation(t *testing.T) {
	allow := make(chan struct{})
	waiting := make(chan struct{})
	m := testModerator(func(ctx context.Context, text string, _ []string) (ModerationResult, error) {
		if text == "#slow" {
			close(waiting)
			select {
			case <-allow:
			case <-ctx.Done():
				return ModerationResult{}, ctx.Err()
			}
		}
		return ModerationResult{}, nil
	})
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	s := NewService(nil, config.LavieConfig{Provider: "fake"}, fakeProvider{}, m, nil)
	events := make(chan string, 8)
	done := make(chan error, 1)
	var opened bool
	o := outcome{}
	go func() {
		done <- s.generate(ctx, Actor{}, fakeRun("#slow"), &o, time.Now(), func(e string, _ any) error { events <- e; return nil }, &opened)
	}()
	select {
	case <-waiting:
	case <-time.After(time.Second):
		t.Fatal("moderator did not start")
	}
	select {
	case <-events:
		t.Fatal("unmoderated run emitted data")
	default:
	}
	close(allow)
	select {
	case e := <-events:
		if e != "run.started" {
			t.Fatal("missing opening event")
		}
	case <-time.After(time.Second):
		t.Fatal("timed out")
	}
	select {
	case e := <-events:
		if e != "text.delta" {
			t.Fatal("missing delta")
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out")
	}
	cancel()
	if err := <-done; !errors.Is(err, context.Canceled) || o.Tokens.Output <= 0 || o.Cost == 0 || o.UnknownCost != 0 {
		t.Fatal("cancellation lost exact fake usage")
	}
}

func TestGenerateBlocksUnsafeReasoningAndTextBeforeRelease(t *testing.T) {
	for _, kind := range []string{"reasoning", "text"} {
		called := false
		provider := testProvider(func(context.Context, ChatRequest) (ChatStream, error) {
			return &eventList{events: []ChatEvent{{Kind: kind, Text: "private "}, {Kind: kind, Text: "unsafe"}, {Kind: "completed", Usage: TokenUsage{Input: 5, Output: 4}}}}, nil
		})
		mod := testModerator(func(_ context.Context, text string, _ []string) (ModerationResult, error) {
			if strings.Contains(text, "private unsafe") {
				called = true
				return ModerationResult{true, "unsafe_content"}, nil
			}
			return ModerationResult{}, nil
		})
		s := NewService(nil, config.LavieConfig{Provider: "openai"}, provider, mod, nil)
		o := outcome{Status: "failed"}
		opened := false
		err := s.generate(context.Background(), Actor{Locale: "vi"}, fakeRun("hello"), &o, time.Now(), func(e string, _ any) error {
			if e == "text.delta" || e == "reasoning.status" {
				t.Error("unsafe output emitted before moderation")
			}
			return nil
		}, &opened)
		if err != nil || !opened || !called || o.Status != "blocked" || o.Summary != "" || strings.Contains(o.Text, "private") || o.Tokens.Output != 4 {
			t.Fatal("unsafe run or accounting")
		}
	}
}

func TestHTTP429PreStreamReleasesReservation(t *testing.T) {
	s := NewService(nil, config.LavieConfig{Provider: "openai"}, testProvider(func(context.Context, ChatRequest) (ChatStream, error) {
		return nil, &providerHTTPError{status: 429, retryAfter: 45 * time.Second}
	}), localModeration{}, nil)
	var o outcome
	opened := false
	err := s.generate(context.Background(), Actor{}, fakeRun("hello"), &o, time.Now(), func(string, any) error { t.Fatal("unexpected SSE"); return nil }, &opened)
	if d, ok := RetryAfter(err); !ok || d < 44*time.Second || d > 45*time.Second || opened || o.UnknownCost != 0 || o.UnknownTokens != 0 {
		t.Fatal("429 backoff and reservation")
	}
}
