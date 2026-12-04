package lavie

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/config"
)

var ErrProviderUnavailable = errors.New("lavie provider unavailable")

// Never format an entire upstream event or request into a log message.
type privatePayload struct{}

func (privatePayload) String() string       { return "[redacted]" }
func (privatePayload) GoString() string     { return "[redacted]" }
func (privatePayload) LogValue() slog.Value { return slog.StringValue("[redacted]") }

type ChatProvider interface {
	Stream(context.Context, ChatRequest) (ChatStream, error)
}
type ModerationProvider interface {
	Check(ctx context.Context, text string, privateValues []string, images ...ChatImage) (ModerationResult, error)
}
type ModerationResult struct {
	Blocked  bool
	Category string
}
type ChatStream interface {
	Next() (ChatEvent, error)
	Close() error
}
type ChatTurn struct {
	privatePayload
	Role      string      `json:"role"`
	Content   string      `json:"content"`
	Images    []ChatImage `json:"-"`
	sources   []untrustedPart
	documents []documentSource
	artifacts []contextArtifact
}
type ChatImage struct {
	privatePayload
	MediaType    string
	Data         []byte
	attachmentID uuid.UUID
}
type ChatRequest struct {
	privatePayload
	TenantID, UserID, Mode, Role, Locale, Alias string
	Input                                       []ChatTurn
	PrivateValues                               []string
	Title                                       bool
	RunPython                                   bool
	ImageGenerationEnabled                      bool
	toolHistory                                 []json.RawMessage
	dataFiles                                   []string
	SuppressFullSolutions                       bool
	ClassHintsOnly                              bool
	classGuidance                               string
	framedDocuments                             []documentSource
	prepared                                    bool
	skills, currentClass                        bool
	memory                                      string
}
type ChatEvent struct {
	privatePayload
	Kind, Text, FinishReason string
	Usage                    TokenUsage
	toolCall                 *functionCall
	outputItems              []json.RawMessage
}
type TokenUsage struct {
	Input       int64 `json:"input_tokens"`
	CachedInput int64 `json:"cached_input_tokens"`
	Output      int64 `json:"output_tokens"`
	Reasoning   int64 `json:"reasoning_tokens"`
	cacheWrite  int64
}

func NewProviders(environment string, cfg config.LavieConfig) (ChatProvider, ModerationProvider, error) {
	if cfg.Invalid || cfg.BudgetMicros <= 0 ||
		(environment != "test" && environment != "development" && environment != "staging" && environment != "production") ||
		cfg.ModelFast == "" || cfg.ModelStandard == "" || cfg.ModelDeep == "" ||
		!cfg.Rates("fast").Valid() || !cfg.Rates("standard").Valid() || !cfg.Rates("deep").Valid() {
		return nil, nil, ErrProviderUnavailable
	}
	if environment == "production" && (cfg.Provider != "openai" || cfg.CustomOwnerTest || cfg.BaseURL != config.LavieOfficialURL || cfg.ModerationProvider != "openai") {
		return nil, nil, ErrProviderUnavailable
	}
	if cfg.Provider == "fake" {
		return fakeProvider{}, localModeration{}, nil
	}
	if cfg.Provider != "openai" || cfg.APIKey == "" {
		return nil, nil, ErrProviderUnavailable
	}
	base, official, err := validateBase(cfg.BaseURL, cfg.CustomOwnerTest)
	if err != nil || (official && len(cfg.SafetyIDKey) < 32) {
		return nil, nil, ErrProviderUnavailable
	}
	p := &openAIProvider{base: base, official: official, cfg: cfg, client: publicClient()}
	switch cfg.ModerationProvider {
	case "local_only":
		if official || !cfg.CustomOwnerTest {
			return nil, nil, ErrProviderUnavailable
		}
		return p, localModeration{}, nil
	case "openai":
		if !official {
			// Keep an owner-test gateway credential bound to its own origin.
			if cfg.ModerationAPIKey == "" {
				return nil, nil, ErrProviderUnavailable
			}
			m := *p
			m.cfg.APIKey = cfg.ModerationAPIKey
			m.base = config.LavieOfficialURL
			m.official = true
			return p, &m, nil
		}
		return p, p, nil
	default:
		return nil, nil, ErrProviderUnavailable
	}
}

const contextBudget = 24_000
const PolicyVersion = "v6"
const imageTokens = 1500
const maxChatImages = 8

func maxOutput(req ChatRequest) int64 {
	if req.Title {
		return 128
	}
	if req.Mode == "deep" {
		return 16384
	}
	return 8192
}

// Bound even adversarial UTF-8 input without a tokenizer. A byte is a
// conservative token bound and each structured record reserves framing space.
func PrepareChat(req ChatRequest) (ChatRequest, error) {
	if len(req.Input) == 0 || (req.Alias != "fast" && req.Alias != "standard" && req.Alias != "deep") ||
		(req.Mode != "tutor" && req.Mode != "solve" && req.Mode != "deep") {
		return ChatRequest{}, ErrProviderUnavailable
	}
	if req.prepared {
		if inputEstimate(req) > contextBudget {
			return ChatRequest{}, ErrInvalid
		}
		return req, nil
	}
	remaining := contextBudget - int(requestOverhead(req))
	imagesLeft := maxChatImages
	scrub := newScrubber(append(append([]string{}, req.PrivateValues...), req.TenantID, req.UserID))
	kept := make([]ChatTurn, 0, min(len(req.Input), 500))
	for i := len(req.Input) - 1; i >= 0; i-- {
		m := req.Input[i]
		if m.Role != "assistant" && m.Role != "user" {
			return ChatRequest{}, ErrProviderUnavailable
		}
		if len(m.Images) > imagesLeft {
			if i == len(req.Input)-1 {
				return ChatRequest{}, ErrInvalid
			}
			m.Images = m.Images[:imagesLeft]
			m.Content += "\n[Ảnh đính kèm ở lượt trước]"
		}
		available := remaining - 16 - len(m.Images)*imageTokens
		if available < 0 {
			if len(kept) == 0 {
				return ChatRequest{}, ErrInvalid
			}
			break
		}
		content, truncated, framed := turnContent(m, scrub, available)
		if truncated && len(kept) > 0 {
			break
		}
		m.Content = content
		req.framedDocuments = append(req.framedDocuments, m.documents[:framed]...)
		m.sources = nil
		m.documents = nil
		kept = append(kept, m)
		imagesLeft -= len(m.Images)
		remaining -= len(m.Content) + 16 + len(m.Images)*imageTokens
	}
	for i, j := 0, len(kept)-1; i < j; i, j = i+1, j-1 {
		kept[i], kept[j] = kept[j], kept[i]
	}
	// Remove the orphan response when an old turn would only fit in part.
	if len(kept) > 1 && kept[0].Role == "assistant" {
		kept = kept[1:]
	}
	req.Input = kept
	req.prepared = true
	return req, nil
}

func requestOverhead(req ChatRequest) int64 {
	n := int64(64 + len(instructions(req)))
	for _, schema := range req.functionTools() {
		n += int64(len(schema) + 16)
	}
	for _, item := range req.toolHistory {
		n += int64(len(item)) + 16
	}
	return n
}

func inputEstimate(req ChatRequest) int64 {
	n := requestOverhead(req)
	for _, m := range req.Input {
		n += int64(16 + len(m.Content) + len(m.Images)*imageTokens)
	}
	return n
}

func Reservation(req ChatRequest, cfg config.LavieConfig) (tokens, costMicros int64) {
	u := TokenUsage{Input: inputEstimate(req), Output: maxOutput(req)}
	rates := cfg.Rates(req.Alias)
	rates.Input = max(rates.Input, rates.CacheWrite, rates.CachedInput)
	return u.Input + u.Output, CostMicros(rates, u)
}

// Reads and writes are disjoint subsets of input; reasoning is part of output.
// Each provider request rounds its cost once at the persisted microdollar unit.
func CostMicros(rates config.LavieRates, u TokenUsage) int64 {
	return ((u.Input-u.CachedInput-u.cacheWrite)*rates.Input + u.CachedInput*rates.CachedInput +
		u.cacheWrite*rates.CacheWrite + u.Output*rates.Output + 999_999) / 1_000_000
}

func SupportMessage(locale, category string) string {
	if category == "self_harm" {
		if strings.HasPrefix(strings.ToLower(locale), "en") {
			return "I’m glad you told me. Please reach out to a trusted adult who can stay with you. In Vietnam, children can contact the National Child Protection Helpline (111). If you are in immediate danger, seek emergency assistance now."
		}
		return "Cảm ơn em đã chia sẻ. Hãy tìm một người lớn em tin tưởng để ở bên và giúp em ngay lúc này. Ở Việt Nam, em có thể liên hệ Tổng đài quốc gia bảo vệ trẻ em 111. Nếu đang gặp nguy hiểm trước mắt, hãy nhờ người gần em gọi cấp cứu."
	}
	if strings.HasPrefix(strings.ToLower(locale), "en") {
		return "I can help you explore this topic safely. Could you describe what you would like to learn?"
	}
	return "Mình có thể cùng bạn tìm hiểu chủ đề này theo cách an toàn. Bạn muốn học điều gì về chủ đề này?"
}

// Only preserve the numeric status and bounded backoff. Upstream bodies can
// contain private text or credentials and must never escape this adapter.
type providerHTTPError struct {
	status     int
	retryAfter time.Duration
}

func (e *providerHTTPError) Error() string {
	return fmt.Sprintf("lavie provider unavailable (HTTP %d)", e.status)
}
func (e *providerHTTPError) Unwrap() error { return ErrProviderUnavailable }
