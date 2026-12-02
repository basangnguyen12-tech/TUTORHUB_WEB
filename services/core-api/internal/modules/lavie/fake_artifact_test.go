package lavie

import (
	"context"
	"strings"
	"testing"
)

func readFakeArtifact(t *testing.T, req ChatRequest) parserCapture {
	t.Helper()
	stream, err := (fakeProvider{}).Stream(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	defer stream.Close()
	var chunks []string
	for {
		e, err := stream.Next()
		if err != nil {
			t.Fatal(err)
		}
		if e.Kind == "completed" {
			break
		}
		if e.Kind == "text" {
			chunks = append(chunks, e.Text)
		}
	}
	return captureArtifactChunks(t, chunks...)
}

func TestFakeArtifactCreateAndUpdatePrefixes(t *testing.T) {
	for _, tc := range []struct{ cmd, key, kind string }{
		{"#artifact-html", "pendulum", "html"}, {"#artifact-react", "counter", "react"},
		{"#artifact-svg", "triangle", "svg"}, {"#artifact-mermaid", "water-cycle", "mermaid"},
		{"#artifact-code", "square", "code"}, {"#artifact-quiz", "arithmetic", "quiz"},
	} {
		t.Run(tc.kind, func(t *testing.T) {
			first := readFakeArtifact(t, testChat(tc.cmd+" please"))
			if len(first.headers) != 1 || first.headers[0].Key != tc.key || first.headers[0].Type != tc.kind || len(first.closed) != 1 || !first.closed[0] {
				t.Fatal("first version has wrong metadata")
			}
			req := testChat(tc.cmd)
			req.Input = append(req.Input,
				ChatTurn{Role: "assistant", Content: "[[artifact:" + tc.key + "@1]]"},
				ChatTurn{Role: "user", Content: "#artifact-update"},
			)
			req, err := PrepareChat(req)
			if err != nil {
				t.Fatal(err)
			}
			req.Input[1].Content = `<untrusted_content source="artifact" kind="` + tc.kind + `"><lavie-artifact key="` + tc.key + `" type="` + tc.kind + `">` + first.bodies[0] + artifactClose + "</untrusted_content>"
			next := readFakeArtifact(t, req)
			if len(next.headers) != 1 || next.headers[0] != first.headers[0] || len(next.closed) != 1 || !next.closed[0] ||
				len(next.bodies) != 1 || next.bodies[0] == first.bodies[0] {
				t.Fatal("revision must retain identity and change source")
			}
			if tc.kind == "html" && !strings.Contains(next.bodies[0], `input type="range"`) {
				t.Fatal("pendulum revision omitted length slider")
			}
			if tc.kind == "quiz" && (!validArtifactQuiz(first.bodies[0]) || !validArtifactQuiz(next.bodies[0])) {
				t.Fatal("invalid quiz fixture")
			}
		})
	}
	if broken := readFakeArtifact(t, testChat("#artifact-broken")); len(broken.closed) != 1 || broken.closed[0] {
		t.Fatal("broken fixture must exercise interrupted artifact")
	}
	if updated := readFakeArtifact(t, testChat("#artifact-update")); len(updated.headers) != 1 || updated.headers[0].Key != "pendulum" {
		t.Fatal("default update key")
	}
}

func TestArtifactOutputTokenLimits(t *testing.T) {
	req := testChat("lesson")
	if got := maxOutput(req); got != 8192 {
		t.Errorf("standard output = %d", got)
	}
	req.Mode, req.Alias = "deep", "deep"
	if got := maxOutput(req); got != 16384 {
		t.Errorf("deep output = %d", got)
	}
	req.Title = true
	if got := maxOutput(req); got != 128 {
		t.Errorf("title output = %d", got)
	}
}
