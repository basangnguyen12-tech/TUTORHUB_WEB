package config

import (
	"fmt"
	"strings"
	"testing"
)

func TestLavieInvalidSettingsIsolateFailure(t *testing.T) {
	vars := map[string]string{"LAVIE_GLOBAL_MONTHLY_BUDGET_USD": "-100", "LAVIE_OPENAI_API_KEY": "private-test-only", "FEATURE_CONTROL_ENABLE_LAVIE_AI": "yes-invalid"}
	lookup := func(k string) (string, bool) { v, ok := vars[k]; return v, ok }
	all, err := load(lookup)
	if err != nil || !all.Lavie.Invalid || all.FeatureControls.EnableLavieAI {
		t.Fatal("malformed Lavie settings must only disable Lavie")
	}
	if strings.Contains(fmt.Sprintf("%v %#v", all.Lavie, all.Lavie), "private-test-only") {
		t.Fatal("configuration formatting leaked a protected value")
	}
	for _, raw := range []string{"NaN", "+5", "1e3", "0.0000001", "1.2.3", "18446744073709551615"} {
		if _, err := usdMicros(raw); err == nil {
			t.Errorf("invalid dollar amount accepted: %s", raw)
		}
	}
	vars["LAVIE_GLOBAL_MONTHLY_BUDGET_USD"] = "10.000015"
	vars["FEATURE_CONTROL_ENABLE_LAVIE_AI"] = "true"
	all, err = load(lookup)
	if err != nil || all.Lavie.BudgetMicros != 10_000_015 || all.Lavie.Invalid || !all.FeatureControls.EnableLavieAI {
		t.Fatal("valid budget/feature setting")
	}
}

func TestLavieRatesFollowModelAndRequireCompleteOverrides(t *testing.T) {
	vars := map[string]string{"LAVIE_MODEL_FAST": "gpt-6.2-sol"}
	lookup := func(k string) (string, bool) { v, ok := vars[k]; return v, ok }
	cfg := lavieConfig(lookup, "development")
	if cfg.Rates("fast").Input != 2_000_000 {
		t.Fatal("model swap retained old price")
	}
	vars["LAVIE_MODEL_FAST"] = "custom"
	vars["LAVIE_PRICE_FAST_INPUT_USD_PER_MTOK"] = "0.003"
	if !lavieConfig(lookup, "development").Invalid {
		t.Fatal("partial pricing accepted")
	}
	vars["LAVIE_PRICE_FAST_CACHED_INPUT_USD_PER_MTOK"] = "0.001"
	vars["LAVIE_PRICE_FAST_CACHE_WRITE_USD_PER_MTOK"] = "0.004"
	vars["LAVIE_PRICE_FAST_OUTPUT_USD_PER_MTOK"] = "0.006"
	cfg = lavieConfig(lookup, "development")
	if cfg.Invalid || cfg.Rates("fast") != (LavieRates{3000, 1000, 4000, 6000}) {
		t.Fatal("audited rate override")
	}
}

func TestLavieVoiceConfiguration(t *testing.T) {
	vars := map[string]string{"LAVIE_GLOBAL_MONTHLY_BUDGET_USD": "10"}
	lookup := func(k string) (string, bool) { v, ok := vars[k]; return v, ok }
	for _, env := range []string{"development", "test", "staging", "production"} {
		cfg := lavieConfig(lookup, env)
		tts := "disabled"
		if env == "development" || env == "test" {
			tts = "fake"
		}
		if cfg.Invalid || cfg.TTSProvider != tts || cfg.ModelTranscribe != "gpt-transcribe" || cfg.ModelVoice != "gpt-live-1.1" || cfg.VoiceMicrosPerMinute != 60000 || cfg.TranscribeMicrosPerMinute != 4500 {
			t.Fatalf("unexpected voice defaults in %s", env)
		}
	}
	for key, val := range map[string]string{"LAVIE_TTS_PROVIDER": "openai", "LAVIE_PRICE_VOICE_USD_PER_MIN": "0", "LAVIE_PRICE_TRANSCRIBE_USD_PER_MIN": "-1", "LAVIE_PRICE_TTS_USD_PER_MCHAR": "9999999999999"} {
		vars[key] = val
		if !lavieConfig(lookup, "test").Invalid {
			t.Fatalf("invalid setting accepted: %s", key)
		}
		delete(vars, key)
	}
	vars["LAVIE_TTS_PROVIDER"] = "fake"
	if !lavieConfig(lookup, "production").Invalid {
		t.Fatal("enabled fake speech at production")
	}
}

func TestLavieImageConfiguration(t *testing.T) {
	vars := map[string]string{}
	lookup := func(k string) (string, bool) { v, ok := vars[k]; return v, ok }
	cfg := lavieConfig(lookup, "test")
	if cfg.Invalid || cfg.ModelImage != "gpt-image-2" || cfg.ImageMicros != 53000 {
		t.Fatal("image defaults")
	}
	vars["LAVIE_MODEL_IMAGE"] = "configured-image-model"
	vars["LAVIE_PRICE_IMAGE_USD"] = "0.042001"
	cfg = lavieConfig(lookup, "test")
	if cfg.Invalid || cfg.ModelImage != "configured-image-model" || cfg.ImageMicros != 42001 {
		t.Fatal("image overrides")
	}
	vars["LAVIE_PRICE_IMAGE_USD"] = "0"
	if !lavieConfig(lookup, "test").Invalid {
		t.Fatal("missing image rate")
	}
}

func TestLavieCustomMediaDemoFakeGuardrails(t *testing.T) {
	vars := map[string]string{
		"LAVIE_GLOBAL_MONTHLY_BUDGET_USD": "10",
		"LAVIE_CUSTOM_MEDIA_DEMO_FAKE":    "true",
	}
	lookup := func(k string) (string, bool) { v, ok := vars[k]; return v, ok }
	if !lavieConfig(lookup, "staging").Invalid {
		t.Fatal("custom media demo fake accepted without owner test flag")
	}
	vars["LAVIE_OPENAI_CUSTOM_BASE_URL_OWNER_TEST_ONLY"] = "true"
	if !lavieConfig(lookup, "production").Invalid {
		t.Fatal("custom media demo fake accepted in production")
	}
	cfg := lavieConfig(lookup, "staging")
	if cfg.Invalid || !cfg.CustomOwnerTest || !cfg.CustomMediaFakeDemo {
		t.Fatal("valid staging custom media demo fake rejected")
	}
}
