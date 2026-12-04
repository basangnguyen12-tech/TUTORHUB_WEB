package lavie

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/gorilla/websocket"
)

func testVoiceSDP() string {
	return strings.Join([]string{"v=0", "s=unit", "m=audio 9 RTP/AVP 0", ""}, "\r\n")
}
func TestVoiceProviderBoundaries(t *testing.T) {
	c := providerTestConfig()
	c.ModelVoice = "gpt-live-1.1"
	c.ModelTranscribe = "gpt-transcribe"
	c.TTSProvider = "disabled"
	tr, tts, live, err := NewVoiceProviders("production", c)
	if err != nil || tr == nil || live == nil {
		t.Fatal("production factory with official configuration")
	}
	if _, err = tts.Synthesize(t.Context(), SpeechRequest{}); !errors.Is(err, ErrTTSUnavailable) {
		t.Fatal("disabled TTS")
	}
	c.BaseURL = "https://owner.example/v1"
	c.CustomOwnerTest = true
	_, _, live, err = NewVoiceProviders("development", c)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = live.CreateVoiceSession(t.Context(), VoiceSessionIssueRequest{}); !errors.Is(err, ErrProviderUnavailable) {
		t.Fatal("custom issuer")
	}
	if err = live.CloseVoiceSession(t.Context(), "live_123"); !errors.Is(err, ErrProviderUnavailable) {
		t.Fatal("custom closer")
	}
	c.CustomMediaFakeDemo = true
	if _, _, _, err = NewVoiceProviders("production", c); err == nil {
		t.Fatal("production custom media demo fake")
	}
	tr, _, live, err = NewVoiceProviders("staging", c)
	if err != nil {
		t.Fatal(err)
	}
	if opened, err := live.CreateVoiceSession(t.Context(), VoiceSessionIssueRequest{OfferSDP: testVoiceSDP(), Voice: "sage"}); err != nil || opened.Transport != "fake" {
		t.Fatal("staging custom media demo fake live", err)
	}
	c.CustomMediaFakeDemo = false
	c.Provider = "fake"
	c.TTSProvider = "fake"
	if _, _, _, err = NewVoiceProviders("production", c); err == nil {
		t.Fatal("production fake")
	}
	tr, _, live, err = NewVoiceProviders("test", c)
	if err != nil {
		t.Fatal(err)
	}
	for _, v := range []struct {
		marker, text string
		fail         bool
	}{
		{"#en", "Please", false}, {"#empty", "", false}, {"#self-harm", "#blocked self-harm", false}, {"#unsafe", "#blocked unsafe", false}, {"#error", "", true},
	} {
		wav := testVoiceWAV(t)
		copy(wav[44:], v.marker)
		format, err := InspectAudio(wav)
		if err != nil {
			t.Fatal(err)
		}
		got, err := tr.Transcribe(t.Context(), TranscribeRequest{Audio: wav, Format: format})
		if (err != nil) != v.fail || !strings.HasPrefix(got.Text, v.text) || (v.marker == "#empty" && got.Text != "") {
			t.Fatal("fake transcription case failed")
		}
	}
	opened, err := live.CreateVoiceSession(t.Context(), VoiceSessionIssueRequest{OfferSDP: testVoiceSDP(), Voice: "sage"})
	if err != nil || opened.Transport != "fake" || !ValidVoiceSDP(opened.AnswerSDP) {
		t.Fatal("fake open")
	}
	if live.CloseVoiceSession(t.Context(), opened.ProviderSessionID) != nil || live.CloseVoiceSession(t.Context(), opened.ProviderSessionID) != nil {
		t.Fatal("fake idempotent close")
	}
	if strings.Contains(fmt.Sprintf("%v %#v", opened, opened), opened.ProviderSessionID) {
		t.Fatal("upstream metadata exposed to formatter")
	}
}
func TestLiveProviderOfferAndLockedPolicy(t *testing.T) {
	cfg := providerTestConfig()
	cfg.ModelVoice = "gpt-live-1.1"
	p := &openAIProvider{base: cfg.BaseURL, official: true, cfg: cfg}
	p.client = &http.Client{Transport: fixtureTransport{handler: func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/live/sessions" || r.Header.Get("Authorization") != "Bearer "+cfg.APIKey || r.Header.Get("OpenAI-Safety-Identifier") == "" {
			t.Fatal("live route/auth")
		}
		var req struct {
			Session struct {
				Model        string
				Instructions string
				Store        *bool
				Idle         int                   `json:"idle_timeout_s"`
				Safety       string                `json:"safety_identifier"`
				Wake         struct{ Type string } `json:"wake_policy"`
				Delegation   struct{ Type string }
				Triggers     []json.RawMessage
				Audio        struct{ Output struct{ Voice string } }
				Client       struct {
					Channel struct {
						Commands []string            `json:"allowed_client_events"`
						Events   []map[string]string `json:"allowed_server_events"`
					} `json:"data_channel"`
				}
			}
			Transport struct{ Type, SDP string }
		}
		dec := json.NewDecoder(r.Body)
		// Fail on any new hosted backend, tool list, or writable frontend
		// setting added to the provider request.
		dec.DisallowUnknownFields()
		if dec.Decode(&req) != nil {
			t.Fatal("request")
		}
		s := req.Session
		if s.Triggers == nil || len(s.Triggers) != 0 || s.Safety != r.Header.Get("OpenAI-Safety-Identifier") || len(s.Client.Channel.Events) != 2 ||
			s.Client.Channel.Events[0]["type"] != "session.input_transcript.delta" ||
			s.Client.Channel.Events[1]["type"] != "session.output_transcript.delta" {
			t.Fatal("exposed configuration events or missing safety identifier")
		}
		if s.Model != cfg.ModelVoice || s.Store == nil || *s.Store || s.Idle != 15 || s.Wake.Type != "speech" || s.Delegation.Type != "client" || s.Audio.Output.Voice != "sage" || s.Client.Channel.Commands == nil || len(s.Client.Channel.Commands) != 0 || len(s.Client.Channel.Events) == 0 || !strings.Contains(s.Instructions, "minor") || strings.Contains(s.Instructions, "private.example") || req.Transport.Type != "webrtc" || req.Transport.SDP != testVoiceSDP() {
			t.Fatal("unsafe or incomplete Live configuration")
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_ = json.NewEncoder(w).Encode(map[string]any{"session": map[string]string{"id": "live_synthetic"}, "transport": map[string]string{"type": "webrtc", "sdp": testVoiceSDP()}})
	}}}
	policy := testChat("")
	policy.classGuidance = "Contact student@private.example"
	out, err := p.CreateVoiceSession(t.Context(), VoiceSessionIssueRequest{OfferSDP: testVoiceSDP(), Policy: policy, Voice: "sage"})
	if err != nil || out.ProviderSessionID != "live_synthetic" || out.Transport != "webrtc" || out.AnswerSDP != testVoiceSDP() {
		t.Fatal("session exchange")
	}
	for _, s := range []string{"", strings.Repeat("x", 65537), "v=0\nm=video 9 RTP/AVP 0", "v=0\nm=audio ", testVoiceSDP() + "\x00"} {
		if ValidVoiceSDP(s) {
			t.Fatal("invalid offer accepted")
		}
	}
}
func TestTranscribeProviderMultipart(t *testing.T) {
	const tenant = "internal-tenant"
	const user = "private-member"
	cfg := providerTestConfig()
	cfg.ModelTranscribe = "gpt-transcribe"
	p := &openAIProvider{base: cfg.BaseURL, official: true, cfg: cfg}
	p.client = &http.Client{Transport: fixtureTransport{handler: func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/audio/transcriptions" {
			t.Fatal("transcription route")
		}
		if r.Header.Get("OpenAI-Safety-Identifier") != safetyID(cfg.SafetyIDKey, tenant, user) {
			t.Fatal("missing pseudonymous identifier on official STT")
		}
		media, attrs, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if media != "multipart/form-data" || err != nil {
			t.Fatal("multipart header")
		}
		reader := multipart.NewReader(r.Body, attrs["boundary"])
		parts := make(map[string]string)
		for {
			part, err := reader.NextPart()
			if err == io.EOF {
				break
			}
			if err != nil {
				t.Fatal(err)
			}
			if part.FormName() == "file" {
				if part.FileName() != "clip.wav" || part.Header.Get("Content-Type") != "audio/wav" {
					t.Fatal("untrusted file metadata")
				}
				n, err := io.Copy(io.Discard, part)
				if err != nil || n <= 44 {
					t.Fatal("missing audio data")
				}
				continue
			}
			b, err := io.ReadAll(part)
			if err != nil {
				t.Fatal(err)
			}
			parts[part.FormName()] = string(b)
		}
		if len(parts) != 3 || parts["model"] != "gpt-transcribe" || parts["response_format"] != "json" || parts["languages[]"] != "vi" {
			t.Fatal("transcription fields")
		}
		w.Header().Set("Content-Type", "application/json")
		io.WriteString(w, `{"text":" Demo ","usage":{"type":"duration","seconds":0.12}}`)
	}}}
	clip := testVoiceWAV(t)
	if _, err := p.Transcribe(t.Context(), TranscribeRequest{Audio: clip}); !errors.Is(err, ErrProviderUnavailable) {
		t.Fatal("official STT accepted missing safety identity")
	}
	out, err := p.Transcribe(t.Context(), TranscribeRequest{Audio: clip, Locale: "vi", TenantID: tenant, UserID: user})
	if err != nil || out.Text != "Demo" || out.DurationSeconds != 1 {
		t.Fatal("transcription response")
	}
}

func TestLiveRecoveryKeepsKnownUpstreamID(t *testing.T) {
	c := providerTestConfig()
	p := &openAIProvider{base: c.BaseURL, official: true, cfg: c}
	for _, tail := range []string{`"truncated`, `"transport":{"sdp":22}}`, `"transport":{"type":"webrtc","sdp":"invalid"}}`} {
		p.client = &http.Client{Transport: fixtureTransport{handler: func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			io.WriteString(w, `{"session":{"id":"live_orphan"},`+tail)
		}}}
		out, err := p.CreateVoiceSession(t.Context(), VoiceSessionIssueRequest{Voice: "sage", OfferSDP: testVoiceSDP(), Policy: testChat("")})
		if !errors.Is(err, ErrProviderUnavailable) || out.ProviderSessionID != "live_orphan" || out.AnswerSDP != "" {
			t.Fatal("lost known billable call upon malformed answer")
		}
	}
}

func TestTranscribeDurationWithoutDiscriminator(t *testing.T) {
	cfg := providerTestConfig()
	cfg.ModelTranscribe = "gpt-transcribe"
	p := &openAIProvider{base: cfg.BaseURL, official: true, cfg: cfg}
	req := TranscribeRequest{Audio: testVoiceWAV(t), TenantID: "tenant", UserID: "member"}
	for _, tc := range []struct {
		usage   string
		want    int
		invalid bool
	}{
		{`{"seconds":2.25}`, 3, false},
		{`{"seconds":121}`, 0, true},
		{`{"seconds":-1}`, 0, true},
		{`{"type":"duration"}`, 0, true},
		{`{"type":"tokens"}`, 1, false},
	} {
		p.client = &http.Client{Transport: fixtureTransport{handler: func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			io.WriteString(w, `{"text":"example","usage":`+tc.usage+`}`)
		}}}
		got, err := p.Transcribe(t.Context(), req)
		if (err != nil) != tc.invalid || got.DurationSeconds != tc.want {
			t.Fatalf("incorrect duration settlement for %s", tc.usage)
		}
	}
}

// Route the real TLS/WebSocket handshake over memory-backed connections.
// Tests can exercise confirmation and abrupt disconnects without networking.
type voicePipeListener struct {
	pending chan net.Conn
	done    chan struct{}
	once    sync.Once
}

func (l *voicePipeListener) Accept() (net.Conn, error) {
	select {
	case c := <-l.pending:
		return c, nil
	case <-l.done:
		return nil, net.ErrClosed
	}
}
func (l *voicePipeListener) Addr() net.Addr {
	return &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: 8080}
}
func (l *voicePipeListener) Close() error { l.once.Do(func() { close(l.done) }); return nil }
func (l *voicePipeListener) dial(ctx context.Context, _ string, _ string) (net.Conn, error) {
	c, s := net.Pipe()
	select {
	case l.pending <- s:
		return c, nil
	case <-ctx.Done():
		s.Close()
		c.Close()
		return nil, ctx.Err()
	case <-l.done:
		s.Close()
		c.Close()
		return nil, net.ErrClosed
	}
}
func TestLiveSidebandClosure(t *testing.T) {
	cfg := providerTestConfig()
	var wsu websocket.Upgrader
	ts := httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" || r.Header.Get("Authorization") != "Bearer "+cfg.APIKey {
			t.Error("sideband authorization")
			return
		}
		switch r.URL.Path {
		case "/v1/live/sessions/live_gone/attach":
			w.WriteHeader(http.StatusNotFound)
			return
		case "/v1/live/sessions/live_fixture/attach", "/v1/live/sessions/live_unconfirmed/attach":
		default:
			t.Error("sideband path")
			return
		}
		conn, err := wsu.Upgrade(w, r, nil)
		if err != nil {
			t.Error("test upgrade")
			return
		}
		defer conn.Close()
		var msg struct{ Type string }
		if conn.ReadJSON(&msg) != nil || msg.Type != "session.close" {
			t.Error("missing trusted close")
			return
		}
		if strings.Contains(r.URL.Path, "live_unconfirmed") {
			return
		}
		_ = conn.WriteJSON(map[string]string{"type": "session.closed"})
	}))
	ts.Listener.Close()
	l := &voicePipeListener{pending: make(chan net.Conn), done: make(chan struct{})}
	ts.Listener = l
	ts.StartTLS()
	defer ts.Close()
	transport := ts.Client().Transport.(*http.Transport).Clone()
	transport.TLSClientConfig.ServerName = "127.0.0.1" // httptest certificate IP SAN
	transport.DialContext = l.dial
	p := &openAIProvider{base: cfg.BaseURL, official: true, cfg: cfg, client: &http.Client{Transport: transport}}
	for _, id := range []string{"live_fixture", "live_gone"} {
		if err := p.CloseVoiceSession(t.Context(), id); err != nil {
			t.Fatalf("expected closed sideband in %s: %v", id, err)
		}
	}
	if err := p.CloseVoiceSession(t.Context(), "../invalid/path"); err == nil {
		t.Fatal("unsafe session ID accepted")
	}
	if err := p.CloseVoiceSession(t.Context(), "live_unconfirmed"); err == nil {
		t.Fatal("socket disconnect does not confirm provider closure")
	}
}
