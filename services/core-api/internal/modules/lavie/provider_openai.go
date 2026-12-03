package lavie

import (
	"bufio"
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/tutorhub-v2/core-api/internal/config"
)

type openAIProvider struct {
	base     string
	official bool
	cfg      config.LavieConfig
	client   *http.Client
}

func safetyID(key, tenant, user string) string {
	h := hmac.New(sha256.New, []byte(key))
	h.Write([]byte(tenant + ":" + user))
	return base64.RawURLEncoding.EncodeToString(h.Sum(nil))
}

func (p *openAIProvider) post(ctx context.Context, path string, options map[string]any, encodeInput func(*providerBody)) (*http.Response, error) {
	fields, err := json.Marshal(options)
	if err != nil || len(options) == 0 {
		return nil, ErrProviderUnavailable
	}
	var body providerBody
	body.append(string(fields[:len(fields)-1]))
	body.append(`,"input":`)
	encodeInput(&body)
	body.append("}")
	if body.err != nil {
		return nil, ErrProviderUnavailable
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, p.base+path, io.MultiReader(body.parts...))
	if err != nil {
		return nil, ErrProviderUnavailable
	}
	request.ContentLength = body.length
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Authorization", "Bearer "+p.cfg.APIKey)
	if path == "/responses" {
		request.Header.Set("Accept", "text/event-stream")
	}
	resp, err := p.client.Do(request)
	if err != nil {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, ErrProviderUnavailable
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		resp.Body.Close()
		e := &providerHTTPError{status: resp.StatusCode}
		if resp.StatusCode == http.StatusTooManyRequests {
			e.retryAfter = time.Minute
			value := resp.Header.Get("Retry-After")
			if seconds, err := strconv.Atoi(value); err == nil && seconds >= 0 {
				e.retryAfter = time.Duration(min(3600, max(1, seconds))) * time.Second
			} else if when, err := http.ParseTime(value); err == nil {
				e.retryAfter = min(time.Hour, max(time.Second, time.Until(when)))
			}
		}
		return nil, e
	}
	return resp, nil
}

func (p *openAIProvider) Stream(ctx context.Context, req ChatRequest) (ChatStream, error) {
	req, err := PrepareChat(req)
	if err != nil {
		return nil, err
	}
	input := map[string]any{"model": p.cfg.Model(req.Alias), "stream": true,
		"instructions": instructions(req), "max_output_tokens": maxOutput(req)}
	if req.Mode == "deep" && !req.Title {
		input["reasoning"] = map[string]string{"effort": "high", "summary": "auto"}
	} else if req.Title {
		input["reasoning"] = map[string]string{"effort": "none"}
	}
	if p.official {
		if req.TenantID == "" || req.UserID == "" {
			return nil, ErrProviderUnavailable
		}
		input["store"] = false
		input["service_tier"] = "default"
		input["safety_identifier"] = safetyID(p.cfg.SafetyIDKey, req.TenantID, req.UserID)
	}
	if req.RunPython && !req.Title {
		input["tools"] = []json.RawMessage{json.RawMessage(pythonToolSchema)}
	}
	if (req.RunPython || len(req.toolHistory) > 0) && !req.Title {
		input["parallel_tool_calls"] = false
		input["include"] = []string{"reasoning.encrypted_content"}
		input["store"] = false
	}
	resp, err := p.post(ctx, "/responses", input, func(b *providerBody) { b.chat(req.Input, req.toolHistory...) })
	if err != nil {
		return nil, err
	}
	media, _, err := mime.ParseMediaType(resp.Header.Get("Content-Type"))
	if err != nil || media != "text/event-stream" {
		resp.Body.Close()
		return nil, ErrProviderUnavailable
	}
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 4096), 1<<20)
	return &responsesStream{scanner: scanner, body: resp.Body, ctx: ctx, tools: req.RunPython && !req.Title}, nil
}

type responsesStream struct {
	scanner *bufio.Scanner
	body    io.Closer
	ctx     context.Context
	done    bool
	tools   bool
	items   responseItems
}

func (s *responsesStream) Close() error { return s.body.Close() }

type responseUsage struct {
	Input        *int64 `json:"input_tokens"`
	Output       *int64 `json:"output_tokens"`
	InputDetails struct {
		Cached  int64 `json:"cached_tokens"`
		Written int64 `json:"cache_write_tokens"`
	} `json:"input_tokens_details"`
	OutputDetails struct {
		Reasoning int64 `json:"reasoning_tokens"`
	} `json:"output_tokens_details"`
}

func (u responseUsage) tokens() (TokenUsage, error) {
	if u.Input == nil || u.Output == nil || *u.Input < 0 || *u.Output < 0 || *u.Input > 2_000_000 || *u.Output > 2_000_000 ||
		u.InputDetails.Cached < 0 || u.InputDetails.Cached > *u.Input ||
		u.InputDetails.Written < 0 || u.InputDetails.Written > *u.Input-u.InputDetails.Cached ||
		u.OutputDetails.Reasoning < 0 || u.OutputDetails.Reasoning > *u.Output {
		return TokenUsage{}, ErrProviderUnavailable
	}
	return TokenUsage{Input: *u.Input, CachedInput: u.InputDetails.Cached, Output: *u.Output, Reasoning: u.OutputDetails.Reasoning, cacheWrite: u.InputDetails.Written}, nil
}

func (s *responsesStream) Next() (ChatEvent, error) {
	if s.done {
		return ChatEvent{}, io.EOF
	}
	var data bytes.Buffer
	for s.scanner.Scan() {
		line := s.scanner.Bytes()
		if len(line) > 0 {
			if bytes.HasPrefix(line, []byte("data:")) {
				payload := bytes.TrimPrefix(line[5:], []byte(" "))
				if data.Len()+len(payload)+1 > 1<<20 {
					return ChatEvent{}, ErrProviderUnavailable
				}
				data.Write(payload)
				data.WriteByte('\n')
			}
			continue
		}
		if data.Len() == 0 {
			continue
		}
		event, err := parseResponseEvent(data.Bytes())
		if err == nil {
			err = s.items.observe(data.Bytes(), s.tools, &event)
		}
		data.Reset()
		if err != nil {
			return ChatEvent{}, err
		}
		if event.Kind == "" {
			continue
		}
		s.done = event.Kind == "completed" || event.Kind == "incomplete"
		return event, nil
	}
	if s.ctx.Err() != nil {
		return ChatEvent{}, s.ctx.Err()
	}
	// Even a clean EOF without a terminal event is an interrupted provider.
	return ChatEvent{}, ErrProviderUnavailable
}

func parseResponseEvent(payload []byte) (ChatEvent, error) {
	var frame struct {
		Type, Delta string
		Response    struct {
			Usage             *responseUsage
			IncompleteDetails struct{ Reason string } `json:"incomplete_details"`
		}
	}
	// encoding/json replaces invalid input bytes with U+FFFD. Reject the
	// original frame before parsing so an artifact's source remains exact.
	if !utf8.Valid(payload) || json.Unmarshal(payload, &frame) != nil || frame.Type == "" {
		return ChatEvent{}, ErrProviderUnavailable
	}
	switch frame.Type {
	case "response.output_text.delta", "response.refusal.delta":
		return ChatEvent{Kind: "text", Text: frame.Delta}, nil
	case "response.reasoning_summary_text.delta":
		return ChatEvent{Kind: "reasoning", Text: frame.Delta}, nil
	case "response.completed", "response.incomplete":
		if frame.Response.Usage == nil {
			return ChatEvent{}, ErrProviderUnavailable
		}
		usage, err := frame.Response.Usage.tokens()
		if err != nil {
			return ChatEvent{}, err
		}
		e := ChatEvent{Kind: "completed", FinishReason: "stop", Usage: usage}
		if frame.Type == "response.incomplete" {
			e.Kind = "incomplete"
			switch reason := frame.Response.IncompleteDetails.Reason; reason {
			case "max_output_tokens", "content_filter":
				e.FinishReason = reason
			default:
				e.FinishReason = "incomplete"
			}
		}
		return e, nil
	case "error", "response.failed":
		return ChatEvent{}, ErrProviderUnavailable
	default:
		return ChatEvent{}, nil
	}
}

func (p *openAIProvider) Check(ctx context.Context, text string, privateValues []string, images ...ChatImage) (ModerationResult, error) {
	text = newScrubber(privateValues).clean(text)
	resp, err := p.post(ctx, "/moderations", map[string]any{"model": "omni-moderation-latest"}, func(b *providerBody) { b.moderation(text, images) })
	if err != nil {
		return ModerationResult{}, err
	}
	defer resp.Body.Close()
	var out struct {
		Results []struct {
			Flagged    *bool
			Categories map[string]bool
		}
	}
	const limit = 64 << 10
	data, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil || len(data) > limit || json.Unmarshal(data, &out) != nil ||
		len(out.Results) != 1 || out.Results[0].Flagged == nil {
		return ModerationResult{}, ErrProviderUnavailable
	}
	row := out.Results[0]
	for name, blocked := range row.Categories {
		if blocked && strings.HasPrefix(name, "self-harm") {
			return ModerationResult{true, "self_harm"}, nil
		}
	}
	if *row.Flagged {
		return ModerationResult{true, "unsafe_content"}, nil
	}
	return ModerationResult{}, nil
}
