package lavie

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"regexp"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/config"
)

var ErrTTSUnavailable = errors.New("speech synthesis unavailable")

type TranscribeProvider interface {
	Transcribe(context.Context, TranscribeRequest) (TranscribeResult, error)
}
type TranscribeRequest struct {
	privatePayload
	Audio            []byte
	Format           AudioFormat
	Locale           string
	TenantID, UserID string
}
type TranscribeResult struct {
	privatePayload
	Text            string
	DurationSeconds int
}
type SpeechProvider interface {
	Synthesize(context.Context, SpeechRequest) (SpeechAudio, error)
}
type SpeechRequest struct {
	privatePayload
	Text, Voice, Locale string
	Speed               float64
}
type SpeechAudio struct {
	privatePayload
	Data      []byte
	MediaType string
}
type VoiceSessionManager interface {
	CreateVoiceSession(context.Context, VoiceSessionIssueRequest) (CreatedVoiceSession, error)
	CloseVoiceSession(context.Context, string) error
}
type VoiceSessionIssueRequest struct {
	privatePayload
	OfferSDP, Voice string
	Policy          ChatRequest
}
type CreatedVoiceSession struct {
	privatePayload
	ProviderSessionID, AnswerSDP, Transport string
}
type IssuedVoiceSession = CreatedVoiceSession

var upstreamSessionID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)
var providerModelID = regexp.MustCompile(`^[A-Za-z0-9_.:-]{1,128}$`)

func ValidVoiceSDP(s string) bool {
	if len(s) > 64<<10 || !utf8.ValidString(s) || strings.ContainsRune(s, 0) {
		return false
	}
	first, rest, ok := strings.Cut(s, "\n")
	if !ok || strings.TrimSuffix(first, "\r") != "v=0" {
		return false
	}
	for line := range strings.SplitSeq(rest, "\n") {
		if strings.HasPrefix(line, "m=audio ") && len(strings.Fields(line)) >= 4 {
			return true
		}
	}
	return false
}

func ValidVoice(voice string) bool {
	switch voice {
	case "marin", "alloy", "ash", "ballad", "coral", "echo", "sage", "shimmer", "verse":
		return true
	}
	return false
}

func NewVoiceProviders(environment string, cfg config.LavieConfig) (TranscribeProvider, SpeechProvider, VoiceSessionManager, error) {
	if cfg.Invalid || !providerModelID.MatchString(cfg.ModelTranscribe) || !providerModelID.MatchString(cfg.ModelVoice) {
		return nil, nil, nil, ErrProviderUnavailable
	}
	switch environment {
	case "test", "development", "staging", "production":
	default:
		return nil, nil, nil, ErrProviderUnavailable
	}
	speech := SpeechProvider(disabledSpeech{})
	switch cfg.TTSProvider {
	case "fake":
		if environment == "production" {
			return nil, nil, nil, ErrProviderUnavailable
		}
		speech = fakeVoiceProvider{}
	case "disabled":
	default:
		return nil, nil, nil, ErrProviderUnavailable
	}
	if cfg.Provider == "fake" && environment != "production" {
		return fakeVoiceProvider{}, speech, &fakeLiveManager{}, nil
	}
	base, official, err := validateBase(cfg.BaseURL, cfg.CustomOwnerTest)
	if cfg.Provider != "openai" || err != nil || cfg.APIKey == "" ||
		(environment == "production" && (!official || cfg.BaseURL != config.LavieOfficialURL || cfg.CustomOwnerTest)) ||
		(official && len(cfg.SafetyIDKey) < 32) {
		return nil, nil, nil, ErrProviderUnavailable
	}
	if !official && cfg.CustomOwnerTest && cfg.CustomMediaFakeDemo && environment != "production" {
		return fakeVoiceProvider{}, speech, &fakeLiveManager{}, nil
	}
	p := &openAIProvider{base: base, official: official, cfg: cfg, client: publicClient()}
	return p, speech, p, nil
}

type disabledSpeech struct{}

func (disabledSpeech) Synthesize(context.Context, SpeechRequest) (SpeechAudio, error) {
	return SpeechAudio{}, ErrTTSUnavailable
}

type fakeVoiceProvider struct{}

func (fakeVoiceProvider) Transcribe(ctx context.Context, req TranscribeRequest) (TranscribeResult, error) {
	if err := ctx.Err(); err != nil {
		return TranscribeResult{}, err
	}
	result := TranscribeResult{DurationSeconds: req.Format.DurationSeconds, Text: "Em cần trợ giúp với bài học này."}
	switch {
	case bytes.Contains(req.Audio, []byte("#error")):
		return TranscribeResult{}, ErrProviderUnavailable
	case bytes.Contains(req.Audio, []byte("#empty")):
		result.Text = ""
	case bytes.Contains(req.Audio, []byte("#self-harm")):
		result.Text = "#blocked self-harm"
	case bytes.Contains(req.Audio, []byte("#unsafe")):
		result.Text = "#blocked unsafe"
	case req.Locale == "en" || bytes.Contains(req.Audio, []byte("#en")):
		result.Text = "Please help me with this lesson."
	}
	return result, nil
}
func (fakeVoiceProvider) Synthesize(ctx context.Context, _ SpeechRequest) (SpeechAudio, error) {
	if err := ctx.Err(); err != nil {
		return SpeechAudio{}, err
	}
	const sampleRate = 8000
	const dataSize = sampleRate * 120 / 1000 * 2
	wav := make([]byte, 44+dataSize)
	copy(wav, "RIFF")
	binary.LittleEndian.PutUint32(wav[4:], uint32(len(wav)-8))
	copy(wav[8:], "WAVEfmt ")
	binary.LittleEndian.PutUint32(wav[16:], 16)
	binary.LittleEndian.PutUint16(wav[20:], 1)
	binary.LittleEndian.PutUint16(wav[22:], 1)
	binary.LittleEndian.PutUint32(wav[24:], sampleRate)
	binary.LittleEndian.PutUint32(wav[28:], 2*sampleRate)
	binary.LittleEndian.PutUint16(wav[32:], 2)
	binary.LittleEndian.PutUint16(wav[34:], 16)
	copy(wav[36:], "data")
	binary.LittleEndian.PutUint32(wav[40:], dataSize)
	return SpeechAudio{Data: wav, MediaType: "audio/wav"}, nil
}

// Only a bounded close history is kept, so tests can observe upstream cleanup
// without retaining session payloads in a long-running development server.
type fakeLiveManager struct {
	mu     sync.Mutex
	closed [128]string
	next   int
}

func (m *fakeLiveManager) CreateVoiceSession(ctx context.Context, r VoiceSessionIssueRequest) (CreatedVoiceSession, error) {
	if err := ctx.Err(); err != nil {
		return CreatedVoiceSession{}, err
	}
	if !ValidVoiceSDP(r.OfferSDP) || !ValidVoice(r.Voice) {
		return CreatedVoiceSession{}, ErrInvalid
	}
	answer := strings.Join([]string{"v=0", "o=- 0 0 IN IP4 127.0.0.1", "s=Fake", "t=0 0", "m=audio 9 RTP/AVP 0", "a=inactive", ""}, "\r\n")
	return CreatedVoiceSession{ProviderSessionID: "fake_" + uuid.NewString(), AnswerSDP: answer, Transport: "fake"}, nil
}
func (m *fakeLiveManager) CloseVoiceSession(ctx context.Context, id string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if !upstreamSessionID.MatchString(id) {
		return ErrInvalid
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, prior := range m.closed {
		if prior == id {
			return nil
		}
	}
	m.closed[m.next] = id
	m.next = (m.next + 1) % len(m.closed)
	return nil
}
