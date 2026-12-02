package lavie

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"reflect"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/tutorhub-v2/core-api/internal/config"
)

// Exercise the complete HTTP request/response contract without requiring a
// network listener or weakening the production DNS and TLS checks.
type fixtureTransport struct{ handler http.HandlerFunc }

func (f fixtureTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	w := httptest.NewRecorder()
	f.handler.ServeHTTP(w, r)
	return w.Result(), nil
}
func providerTestConfig() config.LavieConfig {
	return config.LavieConfig{Provider: "openai", ModerationProvider: "openai", BaseURL: config.LavieOfficialURL,
		APIKey: "synthetic-test-key", SafetyIDKey: strings.Repeat("k", 32), ModelFast: "gpt-6-luna", ModelStandard: "gpt-6.1-terra", ModelDeep: "gpt-6.2-sol", BudgetMicros: 1_000_000}
}
func testChat(text string) ChatRequest {
	return ChatRequest{TenantID: "46ad2580-ea06-4a1d-8a77-3d78bb6e05fb", UserID: "8010ce11-6dcd-4ea9-830c-c43bc137a72f",
		Mode: "tutor", Role: "student", Alias: "standard", Locale: "vi", Input: []ChatTurn{{Role: "user", Content: text}}}
}

func TestProviderRejectsInvalidUTF8BeforeDecodingDelta(t *testing.T) {
	const prefix = `{"type":"response.output_text.delta","delta":"`
	for _, bad := range []string{"\xff", "\xe2\x82"} {
		event, err := parseResponseEvent([]byte(prefix + bad + `"}`))
		if err != ErrProviderUnavailable || event.Kind != "" || event.Text != "" {
			t.Fatal("decoder exposed modified provider bytes")
		}
	}
	const valid = "雪\ufffd"
	event, err := parseResponseEvent([]byte(prefix + valid + `"}`))
	if err != nil || event.Text != valid {
		t.Fatal("decoder rejected valid UTF-8")
	}
}

func TestProviderBoundaries(t *testing.T) {
	cfg := providerTestConfig()
	if _, _, err := NewProviders("production", cfg); err != nil {
		t.Fatal(err)
	}
	for name, change := range map[string]func(*config.LavieConfig){
		"fake":           func(c *config.LavieConfig) { c.Provider = "fake" },
		"custom":         func(c *config.LavieConfig) { c.BaseURL = "https://owner.example/v1" },
		"trailing slash": func(c *config.LavieConfig) { c.BaseURL += "/" },
		"custom switch":  func(c *config.LavieConfig) { c.CustomOwnerTest = true },
		"moderation":     func(c *config.LavieConfig) { c.ModerationProvider = "local_only" },
		"missing key":    func(c *config.LavieConfig) { c.APIKey = "" },
		"short hmac":     func(c *config.LavieConfig) { c.SafetyIDKey = "short" },
		"no budget":      func(c *config.LavieConfig) { c.BudgetMicros = 0 },
	} {
		t.Run(name, func(t *testing.T) {
			c := cfg
			change(&c)
			if _, _, err := NewProviders("production", c); err == nil {
				t.Fatal("accepted invalid production setup")
			}
		})
	}
	cfg.BaseURL = "https://owner.example/v1/"
	cfg.ModerationProvider = "local_only"
	if _, _, err := NewProviders("test", cfg); err == nil {
		t.Fatal("custom base accepted without owner test opt-in")
	}
	cfg.CustomOwnerTest = true
	chat, mod, err := NewProviders("test", cfg)
	if err != nil || chat.(*openAIProvider).base != "https://owner.example/v1" {
		t.Fatal("owner-test gateway unavailable")
	}
	if _, ok := mod.(localModeration); !ok {
		t.Fatal("unexpected moderator")
	}
	for _, addr := range []string{"http://owner.example", "https://user:pw@owner.example", "https://owner.example?query", "https://owner.example#part", "https://localhost", "https://[::1]", "https://169.254.169.254", "https://127.0.0.1", "https://192.168.1.7", "https://[::ffff:10.0.0.8]"} {
		if _, _, err := validateBase(addr, true); err == nil {
			t.Errorf("accepted restricted address %q", addr)
		}
	}
	for _, addr := range []string{"100.64.0.1", "198.18.0.1", "2001:db8::1", "64:ff9b::7f00:1", "2002:7f00:1::", "::ffff:127.0.0.1"} {
		if publicIP(netip.MustParseAddr(addr)) {
			t.Errorf("accepted reserved IP %s", addr)
		}
	}
	if !publicIP(netip.MustParseAddr("8.8.8.8")) {
		t.Fatal("public IP rejected")
	}
	if _, err := publicClient().Get("https://127.0.0.1/"); err == nil {
		t.Fatal("private dial permitted")
	}
}

func TestResponsesAdapterProtocolPrivacyAndUsage(t *testing.T) {
	if got := safetyID(strings.Repeat("k", 32), "tenant", "user"); got != "tQ8xyD4mibfc2VICj4iW7ZuioVcbFe62MWBqw3mDB88" {
		t.Fatal("HMAC-SHA256/base64url mismatch")
	}
	const sample = "Synthetic Learner"
	req := testChat(sample + " at learner@example.com +84 912 345 678, 10.8.9.10 and 6efc0bb1-21e9-4877-a4d0-0e27c42bd49f")
	req.PrivateValues = []string{sample, "oidc-synthetic-subject"}
	req.Mode = "deep"
	req.Alias = "deep"
	req.Input[0].Content += " oidc-synthetic-subject"
	for _, official := range []bool{true, false} {
		t.Run(fmt.Sprintf("official=%t", official), func(t *testing.T) {
			cfg := providerTestConfig()
			fixture := fixtureTransport{handler: func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path != "/v1/responses" || r.Method != "POST" || r.Header.Get("Authorization") != "Bearer "+cfg.APIKey {
					t.Error("incorrect provider request")
					w.WriteHeader(400)
					return
				}
				raw, _ := io.ReadAll(r.Body)
				for _, s := range append([]string{req.TenantID, req.UserID, sample, "learner@example.com", "+84 912", "10.8.9.10", "6efc0bb1", "oidc-synthetic-subject", cfg.APIKey, cfg.SafetyIDKey}, "previous_response_id") {
					if strings.Contains(string(raw), s) {
						t.Error("request contained a protected value")
					}
				}
				var body map[string]json.RawMessage
				if json.Unmarshal(raw, &body) != nil {
					t.Error("JSON")
					return
				}
				if official {
					if string(body["store"]) != "false" || string(body["safety_identifier"]) != fmt.Sprintf("%q", safetyID(cfg.SafetyIDKey, req.TenantID, req.UserID)) {
						t.Error("official privacy options")
					}
				} else if body["store"] != nil || body["safety_identifier"] != nil {
					t.Error("official fields in gateway payload")
				}
				if string(body["model"]) != "\"gpt-6.2-sol\"" || string(body["stream"]) != "true" || body["reasoning"] == nil || body["max_output_tokens"] == nil {
					t.Error("model controls")
				}
				w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
				io.WriteString(w, ": ping\r\n\r\nevent: ignored\r\ndata: {\"type\":\"response.created\"}\r\n\r\n")
				io.WriteString(w, "data: {\"type\":\"response.output_text.delta\",\"delta\":\"chào\"}\r\n\r\n")
				io.WriteString(w, "data: {\"type\":\"response.reasoning_summary_text.delta\",\"delta\":\"summary\"}\n\n")
				io.WriteString(w, "data: {\"type\":\"response.completed\",\ndata: \"response\":{\"usage\":{\"input_tokens\":100,\"output_tokens\":50,\"input_tokens_details\":{\"cached_tokens\":20},\"output_tokens_details\":{\"reasoning_tokens\":10}}}}\n\n")
			}}
			p := &openAIProvider{base: "https://synthetic.example/v1", client: &http.Client{Transport: fixture}, cfg: cfg, official: official}
			s, err := p.Stream(context.Background(), req)
			if err != nil {
				t.Fatal(err)
			}
			defer s.Close()
			for _, kind := range []string{"text", "reasoning", "completed"} {
				e, err := s.Next()
				if err != nil || e.Kind != kind {
					t.Fatalf("expected %s, err=%v", kind, err)
				}
				if kind == "completed" && e.Usage != (TokenUsage{Input: 100, CachedInput: 20, Output: 50, Reasoning: 10}) {
					t.Fatal("incorrect usage")
				}
			}
			if _, err := s.Next(); err != io.EOF {
				t.Fatal("missing EOF")
			}
		})
	}
}

func TestResponseTerminalErrors(t *testing.T) {
	cached, err := parseResponseEvent([]byte(`{"type":"response.completed","response":{"usage":{"input_tokens":10,"output_tokens":2,"input_tokens_details":{"cached_tokens":3,"cache_write_tokens":5}}}}`))
	if err != nil || cached.Usage.cacheWrite != 5 || cached.Usage.CachedInput != 3 {
		t.Fatal("cache writes omitted from settlement")
	}
	for _, s := range []string{`{"type":"error","message":"PRIVATE TEXT"}`, `{"type":"response.failed"}`, `{"type":"response.completed","response":{}}`, `{"type":"response.completed","response":{"usage":{"input_tokens":5,"input_tokens_details":{"cached_tokens":8}}}}`, "invalid"} {
		if _, err := parseResponseEvent([]byte(s)); err != ErrProviderUnavailable {
			t.Error("expected sanitized error")
		}
	}
	e, err := parseResponseEvent([]byte(`{"type":"response.incomplete","response":{"incomplete_details":{"reason":"max_output_tokens"},"usage":{"input_tokens":12,"output_tokens":33}}}`))
	if err != nil || e.Kind != "incomplete" || e.FinishReason != "max_output_tokens" || e.Usage.Output != 33 {
		t.Fatal("incomplete termination")
	}
}

func TestPrepareChatPolicyEstimatorAndRedaction(t *testing.T) {
	req := testChat("đây là câu hỏi hiện tại")
	orig := req.Input[0]
	req.Input = append([]ChatTurn{{Role: "user", Content: strings.Repeat("c", 24_000)}, {Role: "assistant", Content: "old answer"}}, req.Input...)
	prepared, err := PrepareChat(req)
	if err != nil || !reflect.DeepEqual(prepared.Input, []ChatTurn{orig}) {
		t.Fatal("oldest pair should be trimmed together")
	}
	req.Input = []ChatTurn{{Role: "user", Content: strings.Repeat("🌳", 16_000)}}
	prepared, err = PrepareChat(req)
	if err != nil || !utf8.ValidString(prepared.Input[0].Content) || len(prepared.Input[0].Content)+len(instructions(req))+80 > contextBudget {
		t.Fatal("single oversized multibyte turn")
	}
	cfg := providerTestConfig()
	if tokens, cost := Reservation(prepared, cfg); tokens > contextBudget+maxOutput(prepared) || cost <= 0 {
		t.Fatal("invalid reservation")
	}
	if cost := CostMicros(cfg.Rates("deep"), TokenUsage{Input: 1000, CachedInput: 100, Output: 100, Reasoning: 70, cacheWrite: 20}); cost != 2820 {
		t.Errorf("cost %d", cost)
	}
	if cost := CostMicros(cfg.Rates("fast"), TokenUsage{Input: 10, CachedInput: 10}); cost != 1 {
		t.Errorf("rounding %d", cost)
	}
	tutor := instructions(req)
	req.Mode = "solve"
	req.Role = "teacher"
	req.Locale = "en"
	solve := instructions(req)
	if tutor == solve || !strings.Contains(tutor, "minor") || !strings.Contains(solve, "English") || !strings.Contains(solve, "worked solution") {
		t.Fatal("expected role, locale and mode in policy")
	}
	if got := fmt.Sprintf("%v %#v %v", req, orig, slog.AnyValue(req).Resolve()); strings.Contains(got, "câu hỏi") {
		t.Fatal("formatted request disclosed content")
	}
}

func TestStudentFullSolutionsPolicyAllModes(t *testing.T) {
	r := testChat("homework")
	r.SuppressFullSolutions = true
	for _, m := range []string{"tutor", "deep"} {
		r.Mode = m
		if !strings.Contains(instructions(r), "hints only, even if asked") {
			t.Error("solution lock missing for " + m)
		}
	}
	r.Role = "teacher"
	if strings.Contains(instructions(r), "hints only, even if asked") {
		t.Error("student role policy applied to teacher")
	}
}

func TestScrubIntroducedIdentifiersAndIPv6(t *testing.T) {
	s := newScrubber(nil)
	for _, input := range []string{"My full name is Sample Student.", "Em tên là Tên Giả. Em cần hỏi toán.", "OIDC subject: synthetic-subject", "2001:db8::42.", "212-555-1212", "2125551212"} {
		if got := s.clean(input); !strings.Contains(got, "[redacted]") {
			t.Fatal("explicit identifier remained")
		}
	}
}

func TestProviderModelMustHavePrices(t *testing.T) {
	cfg := providerTestConfig()
	cfg.ModelStandard = "custom-model"
	if _, _, err := NewProviders("development", cfg); err == nil {
		t.Fatal("unpriced model should fail closed")
	}
	cfg.Prices = map[string]config.LavieRates{"standard": {Input: 3_000_000, CachedInput: 10_000, CacheWrite: 5_000_000, Output: 15_000_000}}
	if _, _, err := NewProviders("development", cfg); err != nil {
		t.Fatal(err)
	}
	r := testChat("hello")
	r.Alias = "standard"
	_, guard := Reservation(r, cfg)
	if guard < inputEstimate(r)*5+maxOutput(r)*15 {
		t.Fatal("reservation omitted expensive cache writes")
	}
}

func TestFakeScenariosAndInterruptedAccounting(t *testing.T) {
	p := fakeProvider{}
	for _, cmd := range []string{"#slow", "#math", "#code", "#long", "#deep", "#error-mid", "#error-before", "#blocked"} {
		t.Run(cmd, func(t *testing.T) {
			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			req := testChat(cmd)
			if cmd == "#blocked" {
				m, err := (localModeration{}).Check(ctx, cmd, nil)
				if err != nil || !m.Blocked {
					t.Fatal("required safety block")
				}
				return
			}
			s, err := p.Stream(ctx, req)
			if cmd == "#error-before" {
				if !errors.Is(err, ErrProviderUnavailable) {
					t.Fatal("pre-stream error")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			defer s.Close()
			if cmd == "#slow" {
				cancel()
				if _, err := s.Next(); !errors.Is(err, context.Canceled) {
					t.Fatal("cancellation lost")
				}
				if u := s.(*fakeStream).UsageSoFar(); u.Input == 0 || u.Output != 0 {
					t.Fatal("incorrect cancellation debit")
				}
				return
			}
			var content strings.Builder
			summary := false
			for {
				e, err := s.Next()
				if cmd == "#error-mid" && content.Len() > 0 {
					if !errors.Is(err, ErrProviderUnavailable) {
						t.Fatal("missing mid-stream error")
					}
					break
				}
				if err != nil {
					t.Fatal(err)
				}
				if e.Kind == "completed" {
					if e.Usage != s.(*fakeStream).UsageSoFar() {
						t.Fatal("fake settlement differs from actual emitted text")
					}
					break
				}
				if e.Kind == "reasoning" {
					summary = true
				} else {
					content.WriteString(e.Text)
				}
			}
			if content.Len() == 0 || cmd == "#deep" && !summary || cmd == "#code" && !strings.Contains(content.String(), "python") || cmd == "#math" && !strings.Contains(content.String(), "$") || cmd == "#long" && content.Len() < 4000 {
				t.Fatal("scenario output")
			}
		})
	}
}

func TestModeratorFixtureAndSafeFailure(t *testing.T) {
	for _, tc := range []struct {
		body, category string
		invalid        bool
	}{
		{`{"results":[{"flagged":true,"categories":{"self-harm/intent":true}}]}`, "self_harm", false},
		{`{"results":[{"flagged":true,"categories":{"violence":true}}]}`, "unsafe_content", false},
		{`{"results":[{"flagged":false,"categories":{}}]}`, "", false},
		{`{"results":[{}]}`, "", true},
	} {
		fixture := fixtureTransport{handler: func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path != "/moderations" {
				t.Error("moderation path")
			}
			raw, _ := io.ReadAll(r.Body)
			if strings.Contains(string(raw), "secret-subject") || !strings.Contains(string(raw), "omni-moderation-latest") {
				t.Error("moderation request privacy or model")
			}
			io.WriteString(w, tc.body)
		}}
		p := &openAIProvider{client: &http.Client{Transport: fixture}, base: "https://synthetic.example", cfg: providerTestConfig()}
		v, err := p.Check(context.Background(), "secret-subject", []string{"secret-subject"})
		if tc.invalid != (err != nil) || v.Category != tc.category || v.Blocked != (tc.category != "") {
			t.Error("invalid moderation response handling")
		}
	}
	for _, l := range []string{"vi", "en"} {
		if !strings.Contains(SupportMessage(l, "self_harm"), "111") {
			t.Fatal("missing requested child protection resource")
		}
	}
}
