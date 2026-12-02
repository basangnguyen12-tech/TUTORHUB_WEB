package lavie

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"sync"
	"testing"
	"unicode/utf8"

	"github.com/google/uuid"
)

type parserCapture struct {
	text      string
	headers   []artifactHeader
	bodies    []string
	closed    []bool
	fallbacks []string
}

func (s *parserCapture) Text(text string) error {
	if !utf8.ValidString(text) {
		return errors.New("invalid text delta")
	}
	s.text += text
	return nil
}

func (s *parserCapture) Start(h artifactHeader) error {
	s.headers = append(s.headers, h)
	s.bodies = append(s.bodies, "")
	return nil
}

func (s *parserCapture) Body(text string) error {
	if !utf8.ValidString(text) {
		return errors.New("invalid body delta")
	}
	s.bodies[len(s.bodies)-1] += text
	return nil
}

func (s *parserCapture) End(closed bool) error {
	s.closed = append(s.closed, closed)
	return nil
}

func (s *parserCapture) Fallback(language, body string) error {
	s.fallbacks = append(s.fallbacks, body)
	return s.Text(artifactFallback(language, body, artifactMessageLimit-len(s.text)))
}

func captureArtifactChunks(t *testing.T, chunks ...string) parserCapture {
	t.Helper()
	var result parserCapture
	p := artifactParser{sink: &result}
	for _, chunk := range chunks {
		if err := p.Feed(chunk); err != nil {
			t.Fatal(err)
		}
	}
	if err := p.Finish(); err != nil {
		t.Fatal(err)
	}
	return result
}

func TestArtifactParserEveryByteBoundary(t *testing.T) {
	h := artifactHeader{Key: "a-1", Type: "code", Title: `Đổi "A" & <B>`, Language: "c++"}
	input := "a < b.<div>🎨" + `<lavie-artifact language='c++' title="Đổi &quot;A&quot; &amp; &lt;B&gt;" key='a-1' type='code'>` +
		"mô phỏng <div /> <b>🌟</b></lavie-artifact-x>" + artifactClose + "x < 5"
	want := parserCapture{
		text: "a < b.<div>🎨x < 5", headers: []artifactHeader{h},
		bodies: []string{"mô phỏng <div /> <b>🌟</b></lavie-artifact-x>"}, closed: []bool{true},
	}
	bytes := make([]string, len(input))
	for i := range bytes {
		if got := captureArtifactChunks(t, input[:i], input[i:]); !reflect.DeepEqual(got, want) {
			t.Fatalf("split %d: %#v", i, got)
		}
		bytes[i] = input[i : i+1]
	}
	if got := captureArtifactChunks(t, bytes...); !reflect.DeepEqual(got, want) {
		t.Fatalf("single-byte chunks: %#v", got)
	}
}

func TestArtifactParserReleasesOrdinaryLessThanImmediately(t *testing.T) {
	var result parserCapture
	p := artifactParser{sink: &result}
	for _, s := range []string{"a <", " b", "<di", "v>", "<lavie-artifact-edit>", "🎨"} {
		if err := p.Feed(s); err != nil {
			t.Fatal(err)
		}
		if s == " b" && result.text != "a < b" {
			t.Fatal("comparison still pending")
		}
	}
	if result.text != "a < b<div><lavie-artifact-edit>🎨" {
		t.Fatal(result.text)
	}
}

func TestArtifactParserDegradesMalformedAndFifth(t *testing.T) {
	const start = `<lavie-artifact key="k" type="html" title="T">`
	const bad = `<lavie-artifact type="html" key="has spaces" title='no'>`
	lines := "mã\n```\n~~~~~\n<example>\n"
	result := captureArtifactChunks(t, strings.Repeat(start+"<b>ok</b>"+artifactClose, 4), start, lines, artifactClose, bad, "broken", artifactClose, "!")
	if len(result.headers) != 4 || len(result.closed) != 4 || !reflect.DeepEqual(result.fallbacks, []string{lines, "broken"}) {
		t.Fatalf("unexpected state %#v", result)
	}
	if !strings.HasPrefix(result.text, "\n````html\n"+lines+"\n````\n") || !strings.HasSuffix(result.text, "broken\n```\n!") {
		t.Fatal(result.text)
	}
	unclosed := captureArtifactChunks(t, start+"<svg></lavie-art")
	if len(unclosed.closed) != 1 || unclosed.closed[0] || unclosed.bodies[0] != "<svg></lavie-art" {
		t.Fatal(unclosed)
	}
}

func TestArtifactHeaderValidation(t *testing.T) {
	for _, attrs := range []string{
		` key="x" type='code' title="T"`,
		` key='x' type='code' title='T' language=''`,
		` key='x' type='html' title='&#10;'`,
		` key='x' type='html' title='T' title='again'`,
		` key='x' type='html' title='T' other='a'`,
		` key='x' type='html' title=''`,
		` key='x' type='xyz' title='T'`,
		` key='x-' type='html' title='T'`,
		` key='-x' type='html' title='T'`,
		` key='X' type='html' title='T'`,
		` key='x'type='html' title='T'`,
		` key='x' type='html' title='T' language='x y'`,
		` key='x' type='html' title='` + strings.Repeat("雪", 121) + `'`,
		` key='` + strings.Repeat("x", 65) + `' type='html' title='T'`,
	} {
		if _, ok := parseArtifactHeader(attrs); ok {
			t.Error(attrs)
		}
	}
	attrs := strings.Repeat(" ", 9000) + "key \t=  'x'\n type='markdown'\r title='X > Y'"
	result := captureArtifactChunks(t, artifactOpen+attrs+">abc"+artifactClose)
	if len(result.headers) != 1 || result.headers[0].Title != "X > Y" {
		t.Fatal(result)
	}
}

func TestArtifactParserMalformedUnclosedAndBoundedFallback(t *testing.T) {
	for _, suffix := range []string{" key='x'", " title='" + strings.Repeat("🌟", 40000), " type=oops>source"} {
		result := captureArtifactChunks(t, artifactOpen+suffix)
		if len(result.headers) != 0 || len(result.fallbacks) != 1 ||
			len(result.text) > artifactMessageLimit || !utf8.ValidString(result.text) {
			t.Fatal("unclosed malformed tag escaped fallback")
		}
	}
	head := artifactOpen + " bad>x"
	part := strings.Repeat("q", artifactMessageLimit-2)
	all := captureArtifactChunks(t, head+part+"雪z"+artifactClose)
	split := captureArtifactChunks(t, head+part, "雪", "z"+artifactClose)
	if !reflect.DeepEqual(all, split) || len(all.fallbacks[0]) != artifactMessageLimit-1 || strings.HasSuffix(all.fallbacks[0], "z") {
		t.Fatal("truncated UTF-8 prefix depends on boundaries")
	}
}

func TestArtifactFallbackKeepsFenceWithinBudget(t *testing.T) {
	body := "🌟\n```\n~~~\n````\n~~~~~\n!\n"
	for budget := 0; budget <= 120; budget++ {
		got := artifactFallback("go", body, budget)
		if len(got) > budget || !utf8.ValidString(got) {
			t.Fatalf("budget %d, length %d", budget, len(got))
		}
		if got == "" {
			continue
		}
		lines := strings.Split(got, "\n")
		fence := strings.TrimSuffix(lines[1], "go")
		source := strings.Join(lines[2:len(lines)-2], "\n")
		if !strings.HasPrefix(body, source) || lines[len(lines)-2] != fence || strings.Contains(source, fence) {
			t.Fatalf("escaped fallback at %d: %q", budget, got)
		}
	}
	if got := artifactFallback("bad\nlang", "text", 100); got != "\n```\ntext\n```\n" {
		t.Fatal(got)
	}
}

func TestArtifactParserRejectsInvalidProviderBytes(t *testing.T) {
	for _, s := range []string{"bad\xff", "nul\x00", "\xf0\x9f"} {
		p := artifactParser{sink: &parserCapture{}}
		if err := p.Feed(s); err == nil && p.Finish() == nil {
			t.Fatal("accepted invalid bytes")
		}
	}
}

func TestArtifactKeyLockSerializesAndCleansUp(t *testing.T) {
	var s Store
	tenant, thread := uuid.New(), uuid.New()
	releaseFirst, err := s.acquireArtifactKey(t.Context(), tenant, thread, "pendulum")
	if err != nil {
		t.Fatal(err)
	}
	cancelled, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err := s.acquireArtifactKey(cancelled, tenant, thread, "pendulum"); !errors.Is(err, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", err)
	}

	var wg sync.WaitGroup
	var active, maxActive int
	var mu sync.Mutex
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			rel, acquireErr := s.acquireArtifactKey(t.Context(), tenant, thread, "pendulum")
			if acquireErr != nil {
				t.Error(acquireErr)
				return
			}
			mu.Lock()
			active++
			if active > maxActive {
				maxActive = active
			}
			mu.Unlock()
			mu.Lock()
			active--
			mu.Unlock()
			rel()
			rel() // idempotent
		}()
	}
	releaseFirst()
	releaseFirst() // idempotent
	wg.Wait()

	if maxActive != 1 {
		t.Fatalf("expected mutual exclusion (maxActive=1), got %d", maxActive)
	}
	s.artifactMu.Lock()
	remaining := len(s.artifactKeys)
	s.artifactMu.Unlock()
	if remaining != 0 {
		t.Fatalf("expected key lock map to drain to 0, got %d", remaining)
	}
}
