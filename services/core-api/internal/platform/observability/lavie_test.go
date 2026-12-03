package observability

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestLavieMetricsBoundLabelsAndHistogram(t *testing.T) {
	m := NewMetrics()
	m.LavieRun("complete", "deep", "deep", 1200*time.Millisecond)
	m.LavieUsage("deep", 40, 5, 12, 2, 23)
	m.LavieProviderError("openai", "lavie_provider_error")
	m.LavieVoice("live", "completed", "tutor", 12)
	m.LavieVoice("transcription", "blocked", "", 1)
	m.LavieVoice("speech", "completed", "", 0)
	for _, invalid := range []string{"private title", "user@example.test"} {
		m.LavieRun(invalid, "deep", "deep", time.Second)
		m.LavieUsage(invalid, 1, 1, 1, 0, 1)
		m.LavieProviderError("openai", invalid)
		m.LavieVoice("live", "completed", invalid, 1)
		m.LavieVoice("transcription", invalid, "", 1)
		m.LavieVoice(invalid, "completed", "", 1)
	}
	w := httptest.NewRecorder()
	m.Handler().ServeHTTP(w, httptest.NewRequest("GET", "/metrics", nil))
	data := w.Body.String()
	for _, want := range []string{`lavie_voice_sessions_total{outcome="completed",mode="tutor"} 1`, `lavie_voice_seconds_total{kind="live"} 12`, `lavie_transcriptions_total{outcome="blocked"} 1`, `lavie_speech_total{outcome="completed"} 1`} {
		if !strings.Contains(data, want) {
			t.Error("missing", want)
		}
	}
	for _, want := range []string{`lavie_runs_total{outcome="complete",mode="deep",model_alias="deep"} 1`, `lavie_tokens_total{kind="input",model_alias="deep"} 40`, `lavie_cost_micros_total{model_alias="deep"} 23`, `lavie_ttft_seconds_bucket{le="1.2"} 1`, `lavie_provider_errors_total{provider="openai",code="lavie_provider_error"} 1`} {
		if !strings.Contains(data, want) {
			t.Error("missing", want)
		}
	}
	if strings.Contains(data, "private title") || strings.Contains(data, "user@example.test") {
		t.Fatal("unexpected metric label")
	}
}
