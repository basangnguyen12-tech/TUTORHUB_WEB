package config

import (
	"strconv"
	"strings"
)

const LavieOfficialURL = "https://api.openai.com/v1"

// Validation belongs to the Lavie provider factory so an invalid deployment
// setting disables only Lavie. The rest of the API can still start.
type LavieConfig struct {
	redactedConfig
	Provider, ModerationProvider                                       string
	BaseURL, APIKey, SafetyIDKey                                       string
	ModerationAPIKey                                                   string
	ModelFast, ModelStandard, ModelDeep                                string
	ModelTranscribe, ModelVoice, TTSProvider                           string
	ModelImage                                                         string
	ImageMicros                                                        int64
	TranscribeMicrosPerMinute, VoiceMicrosPerMinute, TTSMicrosPerMChar int64
	CustomOwnerTest                                                    bool
	CustomMediaFakeDemo                                                bool
	BudgetMicros                                                       int64
	Invalid                                                            bool
	Prices                                                             map[string]LavieRates
}

// Rates are integer microdollars per million tokens.
type LavieRates struct{ Input, CachedInput, CacheWrite, Output int64 }

var knownLavieRates = map[string]LavieRates{
	"gpt-6-luna":    {100_000, 10_000, 125_000, 500_000},
	"gpt-6.1-terra": {1_000_000, 50_000, 1_250_000, 5_000_000},
	"gpt-6.2-sol":   {2_000_000, 100_000, 2_500_000, 10_000_000},
}

func (rates LavieRates) Valid() bool {
	// One run's bounded usage times the highest allowed rate fits int64.
	const maxRate = 1_000_000_000
	return rates.Input > 0 && rates.Input <= maxRate && rates.Output > 0 && rates.Output <= maxRate &&
		rates.CachedInput >= 0 && rates.CachedInput <= maxRate && rates.CacheWrite >= 0 && rates.CacheWrite <= maxRate
}

func (cfg LavieConfig) Rates(alias string) LavieRates {
	if v, ok := cfg.Prices[alias]; ok {
		return v
	}
	if v, ok := knownLavieRates[cfg.Model(alias)]; ok {
		return v
	}
	if cfg.Provider == "fake" {
		switch alias {
		case "fast":
			return knownLavieRates["gpt-6-luna"]
		case "deep":
			return knownLavieRates["gpt-6.2-sol"]
		case "standard":
			return knownLavieRates["gpt-6.1-terra"]
		}
	}
	return LavieRates{}
}

func readLaviePrices(lookup lookupEnv, alias string) (v LavieRates, set, valid bool) {
	keys := []string{"INPUT", "CACHED_INPUT", "CACHE_WRITE", "OUTPUT"}
	fields := []*int64{&v.Input, &v.CachedInput, &v.CacheWrite, &v.Output}
	valid = true
	count := 0
	for i, key := range keys {
		raw, present := lookup("LAVIE_PRICE_" + strings.ToUpper(alias) + "_" + key + "_USD_PER_MTOK")
		if !present {
			continue
		}
		count++
		n, err := usdMicros(strings.TrimSpace(raw))
		if err != nil {
			valid = false
		}
		*fields[i] = n
	}
	return v, count > 0, count == 0 || valid && count == len(keys) && v.Valid()
}

func lavieConfig(lookup lookupEnv, environment string) LavieConfig {
	get := func(name, fallback string) string {
		return strings.TrimSpace(valueOrDefault(lookup, name, fallback))
	}
	provider := "openai"
	if environment == "development" || environment == "test" {
		provider = "fake"
	}
	tts := "disabled"
	if environment == "development" || environment == "test" {
		tts = "fake"
	}
	cfg := LavieConfig{
		Provider:           get("LAVIE_PROVIDER", provider),
		ModerationProvider: get("LAVIE_MODERATION_PROVIDER", "openai"),
		BaseURL:            get("LAVIE_OPENAI_BASE_URL", LavieOfficialURL),
		APIKey:             get("LAVIE_OPENAI_API_KEY", ""),
		ModerationAPIKey:   get("LAVIE_OPENAI_MODERATION_API_KEY", ""),
		SafetyIDKey:        get("LAVIE_SAFETY_ID_KEY", ""),
		ModelFast:          get("LAVIE_MODEL_FAST", "gpt-6-luna"),
		ModelStandard:      get("LAVIE_MODEL_STANDARD", "gpt-6.1-terra"),
		ModelDeep:          get("LAVIE_MODEL_DEEP", "gpt-6.2-sol"),
		ModelTranscribe:    get("LAVIE_MODEL_TRANSCRIBE", "gpt-transcribe"),
		ModelVoice:         get("LAVIE_MODEL_VOICE", "gpt-live-1.1"),
		ModelImage:         get("LAVIE_MODEL_IMAGE", "gpt-image-2"),
		TTSProvider:        get("LAVIE_TTS_PROVIDER", tts),
	}
	var err, mediaFakeErr error
	cfg.CustomOwnerTest, err = strconv.ParseBool(get("LAVIE_OPENAI_CUSTOM_BASE_URL_OWNER_TEST_ONLY", "false"))
	cfg.CustomMediaFakeDemo, mediaFakeErr = strconv.ParseBool(get("LAVIE_CUSTOM_MEDIA_DEMO_FAKE", "false"))
	cfg.Invalid = err != nil || mediaFakeErr != nil ||
		(cfg.CustomMediaFakeDemo && (environment == "production" || !cfg.CustomOwnerTest))
	cfg.Invalid = cfg.Invalid || (cfg.TTSProvider != "fake" && cfg.TTSProvider != "disabled") ||
		(environment == "production" && cfg.TTSProvider == "fake")
	for _, price := range []struct {
		key, fallback string
		target        *int64
	}{
		{"LAVIE_PRICE_TRANSCRIBE_USD_PER_MIN", "0.0045", &cfg.TranscribeMicrosPerMinute},
		{"LAVIE_PRICE_VOICE_USD_PER_MIN", "0.06", &cfg.VoiceMicrosPerMinute},
		{"LAVIE_PRICE_TTS_USD_PER_MCHAR", "0", &cfg.TTSMicrosPerMChar},
		{"LAVIE_PRICE_IMAGE_USD", "0.053", &cfg.ImageMicros},
	} {
		*price.target, err = usdMicros(get(price.key, price.fallback))
		cfg.Invalid = cfg.Invalid || err != nil || *price.target > 1_000_000_000 || (*price.target == 0 && price.target != &cfg.TTSMicrosPerMChar)
	}
	budgetDefault := ""
	if cfg.Provider == "fake" && environment != "production" {
		budgetDefault = "50"
	}
	cfg.BudgetMicros, err = usdMicros(get("LAVIE_GLOBAL_MONTHLY_BUDGET_USD", budgetDefault))
	cfg.Invalid = cfg.Invalid || err != nil
	cfg.Prices = make(map[string]LavieRates)
	for _, alias := range []string{"fast", "standard", "deep"} {
		v, set, valid := readLaviePrices(lookup, alias)
		cfg.Invalid = cfg.Invalid || !valid
		if set {
			cfg.Prices[alias] = v
		}
	}
	return cfg
}

func usdMicros(s string) (int64, error) {
	whole, frac, _ := strings.Cut(s, ".")
	if len(whole) == 0 || len(frac) > 6 || strings.Trim(s, "0123456789.") != "" {
		return 0, strconv.ErrSyntax
	}
	return strconv.ParseInt(whole+frac+strings.Repeat("0", 6-len(frac)), 10, 64)
}

func (cfg LavieConfig) Model(alias string) string {
	switch alias {
	case "fast":
		return cfg.ModelFast
	case "standard":
		return cfg.ModelStandard
	case "deep":
		return cfg.ModelDeep
	default:
		return ""
	}
}
