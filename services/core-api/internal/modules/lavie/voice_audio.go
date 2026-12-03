package lavie

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

type Transcription struct {
	Text     string `json:"text"`
	Duration int    `json:"duration_seconds"`
}
type ReadSpeechInput struct {
	privatePayload
	Text    string     `json:"text"`
	Message *uuid.UUID `json:"message_id"`
	Locale  string     `json:"locale"`
	Speed   *float64   `json:"speed"`
}

func (s *Service) TranscribeAudio(ctx context.Context, a Actor, data []byte, durationMS *int, locale string) (out Transcription, err error) {
	if !voiceLocale(locale) || durationMS != nil && *durationMS <= 0 {
		return out, ErrInvalid
	}
	if durationMS != nil && *durationMS > 120000 {
		return out, ErrAudioTooLong
	}
	format, err := InspectAudio(data)
	if err != nil {
		return out, err
	}
	if s.transcriber == nil {
		return out, ErrUnavailable
	}
	// Unmeasured containers need sufficient headroom even when duration_ms is
	// understated. The client estimate is used only when provider usage is absent.
	estimate := format.DurationSeconds
	if durationMS != nil {
		estimate = max(estimate, (*durationMS+999)/1000)
	}
	reserved := estimate
	if format.DurationSeconds <= 0 {
		reserved = 120
		if estimate == 0 {
			estimate = 30
		}
	}
	if reserved > 120 {
		return out, ErrAudioTooLong
	}
	if err = s.reconcileOwner(ctx, a); err != nil {
		return out, err
	}
	r := voiceHold{ID: uuid.New(), Kind: "transcription", Mode: "tutor", Voice: "sage", Rate: s.cfg.TranscribeMicrosPerMinute}
	err = s.voiceScoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		if e := voiceExam(ctx, tx, a, role); e != nil {
			return e
		}
		return s.reserveVoice(ctx, tx, a, &r, reserved)
	})
	if err != nil {
		return out, err
	}
	providerCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	result, callErr := s.transcriber.Transcribe(providerCtx, TranscribeRequest{Audio: data, Format: format, Locale: locale, TenantID: a.Tenant.String(), UserID: a.User.String()})
	cancel()
	actual := estimate
	status := "completed"
	unknownCost := false
	if callErr != nil {
		status = "cancelled"
		// A rejected clip / local fake call has no upstream charge. On ambiguous
		// network failure settle the reservation conservatively.
		var rejected *providerHTTPError
		if r.Provider == "fake" || errors.As(callErr, &rejected) && rejected.status >= 400 && rejected.status < 500 {
			actual = 0
		} else {
			actual = reserved
			unknownCost = true
		}
		err = ErrUnavailable
	} else {
		if result.DurationSeconds > 0 {
			actual = result.DurationSeconds
		}
		if actual > 120 {
			err = ErrAudioTooLong
			actual = 120
		}
		text := strings.TrimSpace(newScrubber(a.PrivateValues).clean(result.Text))
		if err == nil && (!utf8.ValidString(text) || len(text) > 64<<10) {
			err = ErrUnavailable
		}
		if err == nil && text != "" {
			v, e := s.check(ctx, text, a.PrivateValues)
			if e != nil {
				err = e
			} else if v.Blocked {
				status = "blocked"
				err = &ContentBlocked{Support: SupportMessage(a.Locale, v.Category)}
			}
		}
		if err == nil {
			out = Transcription{Text: text, Duration: actual}
		}
	}
	settleCtx, stop := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
	defer stop()
	e := s.transaction(settleCtx, func(ctx context.Context, tx pgx.Tx) error {
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		cost := voiceCost(r.Rate, actual)
		if unknownCost {
			cost = r.ReservedCost
		}
		billed := actual
		if actual > reserved {
			q, e := s.quotas.ResolveQuota(ctx, tx, a.Tenant, featurecontrol.QuotaLavieVoiceMinutesPerMemberPerDay)
			if e != nil {
				return e
			}
			var used int64
			e = tx.QueryRow(ctx, "SELECT audio_seconds+reserved_audio_seconds FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1 AND user_id=$2 AND usage_date=$3::date", a.Tenant, a.User, r.Date).Scan(&used)
			if e != nil {
				return e
			}
			billed = min(actual, reserved+int(max(0, q.Limit*60-used)))
		}
		return settleVoice(ctx, tx, a, r, status, billed, cost)
	})
	if e != nil {
		return Transcription{}, e
	}
	s.voiceMetric("transcription", status, "", actual)
	return out, err
}

func voiceExam(ctx context.Context, tx pgx.Tx, a Actor, role string) error {
	lock, e := activeExam(ctx, tx, a, role)
	if e != nil {
		return e
	}
	_, e = enforceClassPolicy(lock, Classroom{}, "tutor")
	return e
}
func (s *Service) SynthesizeSpeech(ctx context.Context, a Actor, in ReadSpeechInput) (out SpeechAudio, err error) {
	speed := 1.0
	if in.Speed != nil {
		speed = *in.Speed
	}
	if len(in.Text) > 4096 || !validText(in.Text, 4096) || !voiceLocale(in.Locale) || speed < 0.8 || speed > 1.5 {
		return out, ErrInvalid
	}
	err = s.voiceScoped(ctx, a, target{message: in.Message}, func(ctx context.Context, tx pgx.Tx, role string) error { return voiceExam(ctx, tx, a, role) })
	if err != nil {
		return out, err
	}
	if s.speech == nil || s.cfg.TTSProvider == "disabled" {
		return out, ErrTTSUnavailable
	}
	text := newScrubber(a.PrivateValues).clean(in.Text)
	verdict, e := s.check(ctx, text, a.PrivateValues)
	if e != nil {
		return out, e
	}
	if verdict.Blocked {
		return out, &ContentBlocked{Support: SupportMessage(a.Locale, verdict.Category)}
	}
	out, e = s.speech.Synthesize(ctx, SpeechRequest{Text: text, Locale: in.Locale, Speed: speed})
	if e != nil {
		return out, e
	}
	// Only the deterministic in-memory synthesizer runs in this release.
	// Account atomically before returning any bytes to the client.
	cost := (s.cfg.TTSMicrosPerMChar*int64(utf8.RuneCountInString(text)) + 999999) / 1000000
	err = s.voiceScoped(ctx, a, target{message: in.Message}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		if e := voiceExam(ctx, tx, a, role); e != nil {
			return e
		}
		date := time.Now().In(localDay).Format(time.DateOnly)
		var used int64
		if e := tx.QueryRow(ctx, `SELECT coalesce(sum(cost_micros_usd+reserved_cost_micros_usd),0)::bigint FROM tutorhub.lavie_usage_daily WHERE usage_date>=date_trunc('month',$1::date)::date AND usage_date<(date_trunc('month',$1::date)+interval '1 month')::date`, date).Scan(&used); e != nil {
			return e
		}
		if s.cfg.BudgetMicros <= 0 || used >= s.cfg.BudgetMicros || cost > s.cfg.BudgetMicros-used {
			return ErrBudget
		}
		if cost == 0 {
			return nil
		}
		_, e := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,cost_micros_usd) VALUES($1,$2,$3::date,$4)
   ON CONFLICT(tenant_id,user_id,usage_date) DO UPDATE SET cost_micros_usd=lavie_usage_daily.cost_micros_usd+excluded.cost_micros_usd,updated_at=now()`, a.Tenant, a.User, date, cost)
		return e
	})
	if err != nil {
		return SpeechAudio{}, err
	}
	s.voiceMetric("speech", "completed", "", 0)
	return out, nil
}

func (s *Service) voiceMetric(kind, outcome, mode string, seconds int) {
	if m, ok := s.metrics.(interface {
		LavieVoice(string, string, string, int)
	}); ok {
		m.LavieVoice(kind, outcome, mode, seconds)
	}
}
