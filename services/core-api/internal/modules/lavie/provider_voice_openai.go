package lavie

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"math"
	"mime"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gorilla/websocket"
	"github.com/tutorhub-v2/core-api/internal/config"
)

func (p *openAIProvider) voiceJSON(ctx context.Context, path, media string, body io.Reader, length int, safety string, limit int, decode func([]byte) error) error {
	req, err := http.NewRequestWithContext(ctx, "POST", p.base+path, body)
	if err != nil {
		return ErrProviderUnavailable
	}
	req.ContentLength = int64(length)
	req.Header.Set("Content-Type", media)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Authorization", "Bearer "+p.cfg.APIKey)
	if safety != "" {
		req.Header.Set("OpenAI-Safety-Identifier", safety)
	}
	resp, err := p.client.Do(req)
	if err != nil {
		return ErrProviderUnavailable
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return &providerHTTPError{status: resp.StatusCode}
	}
	contentType, _, err := mime.ParseMediaType(resp.Header.Get("Content-Type"))
	if err != nil || contentType != "application/json" {
		return ErrProviderUnavailable
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, int64(limit)+1))
	decodeErr := decode(data)
	if err != nil || len(data) > limit || !utf8.Valid(data) || decodeErr != nil {
		return ErrProviderUnavailable
	}
	return nil
}

func (p *openAIProvider) Transcribe(ctx context.Context, req TranscribeRequest) (TranscribeResult, error) {
	if req.Locale != "" && req.Locale != "vi" && req.Locale != "en" {
		return TranscribeResult{}, ErrInvalid
	}
	safety := ""
	if p.official {
		if len(p.cfg.SafetyIDKey) < 32 || req.TenantID == "" || req.UserID == "" {
			return TranscribeResult{}, ErrProviderUnavailable
		}
		safety = safetyID(p.cfg.SafetyIDKey, req.TenantID, req.UserID)
	}
	format, err := InspectAudio(req.Audio)
	if err != nil {
		return TranscribeResult{}, err
	}
	// Keep the file out of the envelope buffer; the HTTP transport reads the
	// verified bytes directly from the original immutable clip.
	var envelope bytes.Buffer
	w := multipart.NewWriter(&envelope)
	_ = w.WriteField("model", p.cfg.ModelTranscribe)
	_ = w.WriteField("response_format", "json")
	if req.Locale != "" {
		_ = w.WriteField("languages[]", req.Locale)
	}
	_, err = w.CreatePart(textproto.MIMEHeader{
		"Content-Disposition": {`form-data; name="file"; filename="clip.` + format.Extension + `"`},
		"Content-Type":        {format.MediaType},
	})
	if err != nil {
		return TranscribeResult{}, ErrProviderUnavailable
	}
	start := envelope.Len()
	if err = w.Close(); err != nil {
		return TranscribeResult{}, ErrProviderUnavailable
	}
	fields := envelope.Bytes()
	body := io.MultiReader(bytes.NewReader(fields[:start]), bytes.NewReader(req.Audio), bytes.NewReader(fields[start:]))
	var out struct {
		Text  *string
		Usage struct {
			Type    string
			Seconds *float64
		}
	}
	ctx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	if err = p.voiceJSON(ctx, "/audio/transcriptions", w.FormDataContentType(), body, len(fields)+len(req.Audio), safety, 96<<10, func(data []byte) error { return json.Unmarshal(data, &out) }); err != nil {
		return TranscribeResult{}, err
	}
	if out.Text == nil || len(*out.Text) > 64<<10 {
		return TranscribeResult{}, ErrProviderUnavailable
	}
	seconds := format.DurationSeconds
	if out.Usage.Seconds != nil || out.Usage.Type == "duration" {
		if out.Usage.Seconds == nil || *out.Usage.Seconds < 0 || *out.Usage.Seconds > 120 {
			return TranscribeResult{}, ErrProviderUnavailable
		}
		seconds = max(1, int(math.Ceil(*out.Usage.Seconds)))
	}
	return TranscribeResult{Text: strings.TrimSpace(*out.Text), DurationSeconds: seconds}, nil
}

func (p *openAIProvider) liveReady() bool {
	return p.official && !p.cfg.CustomOwnerTest && p.base == config.LavieOfficialURL && p.cfg.APIKey != "" && len(p.cfg.SafetyIDKey) >= 32
}

type liveResponse struct {
	Session   struct{ ID string }
	Transport struct{ Type, SDP string }
}

// An upstream call may already be billable when the answer is malformed or
// truncated. Capture a complete session object as soon as it is received.
func (out *liveResponse) decode(data []byte) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	start, err := dec.Token()
	if err != nil || start != json.Delim('{') {
		return ErrProviderUnavailable
	}
	var malformed bool
	for dec.More() {
		key, err := dec.Token()
		if err != nil {
			return ErrProviderUnavailable
		}
		var value json.RawMessage
		if err := dec.Decode(&value); err != nil {
			return ErrProviderUnavailable
		}
		switch key {
		case "session":
			malformed = json.Unmarshal(value, &out.Session) != nil || malformed
		case "transport":
			malformed = json.Unmarshal(value, &out.Transport) != nil || malformed
		}
	}
	end, err := dec.Token()
	if malformed || err != nil || end != json.Delim('}') || dec.Decode(new(json.RawMessage)) != io.EOF {
		return ErrProviderUnavailable
	}
	return nil
}
func (p *openAIProvider) CreateVoiceSession(ctx context.Context, r VoiceSessionIssueRequest) (CreatedVoiceSession, error) {
	if !p.liveReady() {
		return CreatedVoiceSession{}, ErrProviderUnavailable
	}
	if !ValidVoiceSDP(r.OfferSDP) || !ValidVoice(r.Voice) || r.Policy.UserID == "" || r.Policy.TenantID == "" {
		return CreatedVoiceSession{}, ErrInvalid
	}
	safety := safetyID(p.cfg.SafetyIDKey, r.Policy.TenantID, r.Policy.UserID)
	session := map[string]any{
		"model": p.cfg.ModelVoice, "store": false, "instructions": instructions(r.Policy), "safety_identifier": safety,
		"audio":       map[string]any{"output": map[string]string{"voice": r.Voice}},
		"wake_policy": map[string]string{"type": "speech"}, "idle_timeout_s": 15,
		// Live defines a tools array only for delegation.responses, which
		// requires a hosted backend model. Client delegation puts execution
		// in our application. Lavie installs no executor, disables automatic
		// Decisions triggers, and accepts no frontend data-channel commands.
		// https://developers.openai.com/api/reference/resources/live/methods/create
		"delegation": map[string]string{"type": "client"},
		"triggers":   []any{},
		"client": map[string]any{"data_channel": map[string]any{
			"allowed_client_events": []string{},
			"allowed_server_events": []map[string]string{
				{"type": "session.input_transcript.delta"}, {"type": "session.output_transcript.delta"},
			},
		}},
	}
	body, err := json.Marshal(map[string]any{"session": session, "transport": map[string]string{"type": "webrtc", "sdp": r.OfferSDP}})
	if err != nil {
		return CreatedVoiceSession{}, ErrProviderUnavailable
	}
	var out liveResponse
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	err = p.voiceJSON(ctx, "/live/sessions", "application/json", bytes.NewReader(body), len(body), safety, 144<<10, out.decode)
	if err != nil && !upstreamSessionID.MatchString(out.Session.ID) {
		return CreatedVoiceSession{}, err
	}
	if !upstreamSessionID.MatchString(out.Session.ID) {
		return CreatedVoiceSession{}, ErrProviderUnavailable
	}
	if err != nil || out.Transport.Type != "webrtc" || !ValidVoiceSDP(out.Transport.SDP) {
		// Preserve a known upstream ID for retryable cleanup even when the
		// answer is malformed. Never surface the response body to callers.
		_ = p.CloseVoiceSession(context.WithoutCancel(ctx), out.Session.ID)
		return CreatedVoiceSession{ProviderSessionID: out.Session.ID}, ErrProviderUnavailable
	}
	return CreatedVoiceSession{ProviderSessionID: out.Session.ID, AnswerSDP: out.Transport.SDP, Transport: "webrtc"}, nil
}

func (p *openAIProvider) CloseVoiceSession(ctx context.Context, id string) error {
	if !p.liveReady() || !upstreamSessionID.MatchString(id) {
		return ErrProviderUnavailable
	}
	t, ok := p.client.Transport.(*http.Transport)
	if !ok || t.DialContext == nil || t.TLSClientConfig == nil {
		return ErrProviderUnavailable
	}
	tlsConfig := t.TLSClientConfig.Clone()
	tlsConfig.NextProtos = []string{"http/1.1"}
	dialer := websocket.Dialer{NetDialContext: t.DialContext, TLSClientConfig: tlsConfig, HandshakeTimeout: 3 * time.Second}
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	addr := "wss://api.openai.com/v1/live/sessions/" + id + "/attach"
	conn, resp, err := dialer.DialContext(ctx, addr, http.Header{"Authorization": {"Bearer " + p.cfg.APIKey}})
	if err != nil {
		if resp != nil {
			resp.Body.Close()
			if resp.StatusCode == http.StatusNotFound || resp.StatusCode == http.StatusGone {
				return nil
			}
		}
		return ErrProviderUnavailable
	}
	defer conn.Close()
	deadline, _ := ctx.Deadline()
	_ = conn.SetWriteDeadline(deadline)
	_ = conn.SetReadDeadline(deadline)
	conn.SetReadLimit(128 << 10)
	if err = conn.WriteJSON(map[string]string{"type": "session.close"}); err != nil {
		return ErrProviderUnavailable
	}
	for {
		var event struct{ Type string }
		if err = conn.ReadJSON(&event); err != nil {
			return ErrProviderUnavailable
		}
		switch event.Type {
		case "session.closed":
			return nil
		case "error":
			return ErrProviderUnavailable
		}
	}
}
