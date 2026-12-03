//go:build integration

package lavie

import (
	"context"
	"errors"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// Simulate provider billing and an unavailable sideband without network I/O.
// The recorder keeps identifiers and close acknowledgements only.
type fixtureLiveManager struct {
	fakeLiveManager
	reject, malformed, rejectClose atomic.Bool
}

type fixtureTranscription func(context.Context, TranscribeRequest) (TranscribeResult, error)

func (f fixtureTranscription) Transcribe(ctx context.Context, req TranscribeRequest) (TranscribeResult, error) {
	return f(ctx, req)
}

func (m *fixtureLiveManager) CreateVoiceSession(ctx context.Context, in VoiceSessionIssueRequest) (CreatedVoiceSession, error) {
	if m.reject.Load() {
		return CreatedVoiceSession{}, ErrProviderUnavailable
	}
	out, err := m.fakeLiveManager.CreateVoiceSession(ctx, in)
	if err == nil && m.malformed.Load() {
		return CreatedVoiceSession{ProviderSessionID: out.ProviderSessionID}, ErrProviderUnavailable
	}
	return out, err
}

func (m *fixtureLiveManager) CloseVoiceSession(ctx context.Context, id string) error {
	if m.rejectClose.Load() {
		return ErrProviderUnavailable
	}
	return m.fakeLiveManager.CloseVoiceSession(ctx, id)
}

func (m *fixtureLiveManager) acknowledged(id string) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, closed := range m.closed {
		if closed == id && closed != "" {
			return true
		}
	}
	return false
}

func voiceLifecycleFixture(t *testing.T, db *pgxpool.Pool, svc *Service, actor, other, foreign Actor) {
	t.Helper()
	ctx := t.Context()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := db.Exec(ctx, q, args...); err != nil {
			t.Fatal(err)
		}
	}
	defer exec("DELETE FROM tutorhub.lavie_voice_sessions WHERE tenant_id=$1", actor.Tenant)
	// Full-suite chat and artifact provider-failure fixtures may leave a
	// conservative cost reservation on the same daily row.
	var priorCostHold int64
	if e := db.QueryRow(ctx, `SELECT coalesce(sum(reserved_cost_micros_usd),0)::bigint FROM tutorhub.lavie_usage_daily
		WHERE tenant_id=$1 AND user_id=$2 AND usage_date=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`, actor.Tenant, actor.User).Scan(&priorCostHold); e != nil {
		t.Fatal(e)
	}
	exec(`INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by)
		VALUES($1,'lavie_voice',true,$2)`, foreign.Tenant, foreign.User)
	p := &fixtureLiveManager{}
	cfg := svc.cfg
	cfg.Provider, cfg.TTSProvider = "openai", "fake"
	cfg.ModelVoice, cfg.ModelTranscribe = "gpt-live-1.1", "gpt-transcribe"
	cfg.VoiceMicrosPerMinute, cfg.TranscribeMicrosPerMinute = 60_000, 4_500
	newService := func() *Service {
		return NewService(svc.Store, cfg, svc.chat, svc.moderation, nil).WithVoiceProviders(fakeVoiceProvider{}, fakeVoiceProvider{}, p)
	}
	s := newService()
	input := StartVoiceInput{Mode: "tutor", Offer: strings.Join([]string{"v=0", "m=audio 9 RTP/AVP 0", ""}, "\r\n")}
	zero := 0
	cancel := CompleteVoiceInput{Status: "cancelled", Duration: &zero}
	wav, err := (fakeVoiceProvider{}).Synthesize(ctx, SpeechRequest{})
	if err != nil {
		t.Fatal(err)
	}
	speech := ReadSpeechInput{Text: "Practice"}

	setEnabled := func(key string, on bool) {
		exec("UPDATE tutorhub.tenant_feature_overrides SET enabled=$2 WHERE tenant_id=$1 AND feature_key=$3", actor.Tenant, on, key)
	}
	voiceActions := []func() error{
		func() error { _, e := s.TranscribeAudio(ctx, actor, wav.Data, nil, "vi"); return e },
		func() error { _, e := s.SynthesizeSpeech(ctx, actor, speech); return e },
		func() error { _, e := s.CreateVoice(ctx, actor, input); return e },
		func() error { _, e := s.CompleteVoice(ctx, actor, uuid.New(), cancel); return e },
	}
	for _, key := range []string{"lavie_ai", "lavie_voice"} {
		setEnabled(key, false)
		for _, action := range voiceActions {
			if err := action(); !errors.Is(err, featurecontrol.ErrFeatureDisabled) {
				t.Fatal("disabled feature", key, err)
			}
		}
		setEnabled(key, true)
	}
	class := uuid.New()
	exec(`INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone)
		VALUES($1,$2,$3,'VOICE','Voice','active','Asia/Ho_Chi_Minh')`, class, actor.Tenant, other.User)
	defer exec("DELETE FROM tutorhub.classes WHERE id=$1", class)
	exec(`INSERT INTO tutorhub.class_enrollments(tenant_id,class_id,user_id,enrolled_by,class_role,status,joined_at)
		VALUES($1,$2,$3,$4,'student','active',now())`, actor.Tenant, class, actor.User, other.User)
	allow, until := true, time.Now().Add(time.Hour)
	policy := ClassPolicyInput{AllowFullSolutions: &allow, ExamLockMode: "locked", ExamLockUntil: &until}
	if _, e := s.UpdateClassPolicy(ctx, other, class, 1, policy); e != nil {
		t.Fatal(e)
	}
	for _, action := range voiceActions[:3] {
		e := action()
		if retry, ok := ExamRetryAfter(e); !errors.Is(e, ErrExamLocked) || !ok || retry < 1 {
			t.Fatal("exam lock and retry", e)
		}
	}
	policy.ExamLockMode = "hints_only"
	if _, e := s.UpdateClassPolicy(ctx, other, class, 2, policy); e != nil {
		t.Fatal(e)
	}
	setEnabled("lavie_student_full_solutions", true)
	classSolve := input
	classSolve.Mode, classSolve.Class = "solve", &class
	if _, err := s.CreateVoice(ctx, actor, classSolve); !errors.Is(err, ErrClassSolveDisabled) {
		t.Fatal("hints only", err)
	}
	policy.ExamLockMode, policy.ExamLockUntil = "off", nil
	if _, e := s.UpdateClassPolicy(ctx, other, class, 3, policy); e != nil {
		t.Fatal(e)
	}
	setEnabled("lavie_student_full_solutions", false)
	if _, err := s.CreateVoice(ctx, actor, classSolve); !errors.Is(err, ErrClassSolveDisabled) {
		t.Fatal("tenant solve off", err)
	}
	tight := newService()
	tight.cfg.BudgetMicros = 1
	for _, call := range []func() error{
		func() error { _, e := tight.CreateVoice(ctx, actor, input); return e },
		func() error { _, e := tight.TranscribeAudio(ctx, actor, wav.Data, nil, "vi"); return e },
		func() error { _, e := tight.SynthesizeSpeech(ctx, actor, speech); return e },
	} {
		if e := call(); !errors.Is(e, ErrBudget) {
			t.Fatal("spent global budget", e)
		}
	}
	var wg sync.WaitGroup
	outcomes := make(chan error, 6)
	sessions := make(chan VoiceSession, 6)
	for range 6 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			session, e := s.CreateVoice(ctx, actor, input)
			outcomes <- e
			if e == nil {
				sessions <- session
			}
		}()
	}
	wg.Wait()
	close(outcomes)
	for e := range outcomes {
		if e != nil && !errors.Is(e, ErrVoiceSessionActive) {
			t.Fatal("concurrent start", e)
		}
	}
	if len(sessions) != 1 {
		t.Fatal("concurrent active sessions", len(sessions))
	}
	first := <-sessions
	if u, e := s.Usage(ctx, actor); e != nil || first.MaxSeconds != 60 || u.VoiceSeconds != (Limit{60, 60}) {
		t.Fatal("entire remaining quota must be held", u.VoiceSeconds, e)
	}
	for _, outsider := range []Actor{other, foreign} {
		if _, e := s.CompleteVoice(ctx, outsider, first.ID, cancel); !errors.Is(e, pgx.ErrNoRows) && !errors.Is(e, ErrMissing) {
			t.Fatal("session ownership", e)
		}
	}
	// Make elapsed wall time independent of machine/test speed.
	exec("UPDATE tutorhub.lavie_voice_sessions SET created_at=clock_timestamp()-interval '5 seconds' WHERE id=$1", first.ID)
	p.rejectClose.Store(true)
	in := CompleteVoiceInput{Status: "completed", Duration: &zero, Turns: []VoiceTurn{
		{Role: "user", Text: "Contact me at private@example.test"}, {Role: "assistant", Text: "Let us practice."},
	}}
	result, err := s.CompleteVoice(ctx, actor, first.ID, in)
	if err != nil || result.Thread == nil || result.Billed < 5 || len(result.Messages) != 2 || result.Usage.VoiceSeconds.Used != int64(result.Billed) {
		t.Fatalf("early settlement billed=%d, messages=%d, err=%v", result.Billed, len(result.Messages), err)
	}
	if strings.Contains(result.Messages[0].Content, "@") || result.Messages[1].AudioSeconds != result.Billed {
		t.Fatal("scrubbed transcript or final assistant duration")
	}
	var upstream string
	var cost int64
	var pending bool
	if e := db.QueryRow(ctx, "SELECT upstream_session_id, cost_micros_usd, close_pending FROM tutorhub.lavie_voice_sessions WHERE id=$1", first.ID).Scan(&upstream, &cost, &pending); e != nil || !pending || cost != int64(max(15, result.Billed))*1000 {
		t.Fatal("provider setup floor / retryable close", cost, pending, e)
	}
	if _, e := s.CreateVoice(ctx, actor, input); !errors.Is(e, ErrVoiceSessionActive) {
		t.Fatal("new session admitted while close was pending", e)
	}
	p.rejectClose.Store(false)
	if _, e := s.Usage(ctx, actor); e != nil || !p.acknowledged(upstream) {
		t.Fatal("retry sideband close", e)
	}
	replay, err := s.CompleteVoice(ctx, actor, first.ID, cancel)
	if err != nil || replay.Status != "completed" || len(replay.Messages) != 2 || replay.Messages[1].ID != result.Messages[1].ID || replay.Usage.VoiceSeconds != result.Usage.VoiceSeconds {
		t.Fatal("idempotent completion with changed payload", err)
	}
	messageSpeech := ReadSpeechInput{Text: "#blocked self-harm", Message: &result.Messages[1].ID}
	if _, e := s.SynthesizeSpeech(ctx, other, messageSpeech); !errors.Is(e, ErrMissing) && !errors.Is(e, pgx.ErrNoRows) {
		t.Fatal("another user's message could be synthesized", e)
	}
	var muted *ContentBlocked
	if _, e := s.SynthesizeSpeech(ctx, actor, messageSpeech); !errors.As(e, &muted) {
		t.Fatal("message ID bypassed moderation of supplied text", e)
	}
	input.Thread = result.Thread
	second, err := s.CreateVoice(ctx, actor, input)
	if err != nil || second.MaxSeconds != 60-result.Billed {
		t.Fatal("reservation refund", err)
	}
	in.Turns = []VoiceTurn{{Role: "user", Text: "#blocked self-harm"}}
	blocked, err := s.CompleteVoice(ctx, actor, second.ID, in)
	if err != nil || blocked.Status != "blocked" || len(blocked.Messages) == 0 || !strings.Contains(blocked.Messages[len(blocked.Messages)-1].Content, "111") {
		t.Fatal("moderated transcript", err)
	}
	var safe bool
	if e := db.QueryRow(ctx, `SELECT EXISTS(SELECT FROM tutorhub.lavie_safety_events WHERE thread_id=$1 AND category='self_harm') AND
		NOT EXISTS(SELECT FROM tutorhub.lavie_messages WHERE thread_id=$1 AND content LIKE '%#blocked%')`, result.Thread).Scan(&safe); e != nil || !safe {
		t.Fatal("safety event or raw blocked content", e)
	}
	replay, err = s.CompleteVoice(ctx, actor, first.ID, cancel)
	if err != nil || len(replay.Messages) != 2 || replay.Messages[1].ID != result.Messages[1].ID {
		t.Fatal("receipt included a later session", err)
	}
	input.Thread = nil
	copy(wav.Data[44:], "#self-harm")
	before, err := s.Usage(ctx, actor)
	if err != nil {
		t.Fatal(err)
	}
	_, err = s.TranscribeAudio(ctx, actor, wav.Data, nil, "vi")
	var denial *ContentBlocked
	if !errors.As(err, &denial) || !strings.Contains(denial.Support, "111") {
		t.Fatal("blocked STT moderation", err)
	}
	after, err := s.Usage(ctx, actor)
	if err != nil || after.VoiceSeconds.Used != before.VoiceSeconds.Used+1 {
		t.Fatal("blocked STT charges actual duration", err)
	}
	p.reject.Store(true)
	if _, e := s.CreateVoice(ctx, actor, input); !errors.Is(e, ErrUnavailable) {
		t.Fatal("upstream unavailable", e)
	}
	p.reject.Store(false)
	if u, e := s.Usage(ctx, actor); e != nil || u.VoiceSeconds != after.VoiceSeconds {
		t.Fatal("failed create did not refund reservation", e)
	}
	p.malformed.Store(true)
	p.rejectClose.Store(true)
	if _, e := s.CreateVoice(ctx, actor, input); !errors.Is(e, ErrUnavailable) {
		t.Fatal("malformed answer", e)
	}
	p.malformed.Store(false)
	if e := db.QueryRow(ctx, `SELECT upstream_session_id,cost_micros_usd FROM tutorhub.lavie_voice_sessions
		WHERE tenant_id=$1 AND owner_user_id=$2 AND close_pending`, actor.Tenant, actor.User).Scan(&upstream, &cost); e != nil || upstream == "" || cost != 15000 {
		t.Fatal("opened but unusable upstream must be closed and account for startup", cost, e)
	}
	p.rejectClose.Store(false)
	if _, e := s.Usage(ctx, actor); e != nil || !p.acknowledged(upstream) {
		t.Fatal("retry malformed response close", e)
	}
	voiceFollowupFixture(t, db, s, svc, p, actor, input, priorCostHold)
	voiceExpiryFixture(t, db, newService, s, p, actor, input)
	last, e := s.CreateVoice(ctx, actor, input)
	if e != nil {
		t.Fatal(e)
	}
	leaveOne := last.MaxSeconds - 1
	end := CompleteVoiceInput{Status: "completed", Duration: &leaveOne}
	if _, e := s.CompleteVoice(ctx, actor, last.ID, end); e != nil {
		t.Fatal(e)
	}
	_, e = s.CreateVoice(ctx, actor, input)
	if retry, limited := RetryAfter(e); !limited || retry <= 0 {
		t.Fatal("exhausted daily quota needs a future retry", e)
	}
	// The container is one billable second. The provider measures two. The
	// global budget covers the actual charge, even with only one member second left.
	s.transcriber = fixtureTranscription(func(ctx context.Context, _ TranscribeRequest) (TranscribeResult, error) {
		var heldSeconds int
		var heldCost int64
		e := db.QueryRow(ctx, `SELECT reserved_audio_seconds,reserved_cost_micros_usd FROM tutorhub.lavie_usage_daily
			WHERE tenant_id=$1 AND user_id=$2 AND usage_date=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`, actor.Tenant, actor.User).Scan(&heldSeconds, &heldCost)
		if e != nil || heldSeconds != 1 || heldCost-priorCostHold != 9000 {
			t.Errorf("STT reservation: seconds=%d incremental cost=%d err=%v", heldSeconds, heldCost-priorCostHold, e)
		}
		return TranscribeResult{Text: "Practice", DurationSeconds: 2}, nil
	})
	if _, e := s.TranscribeAudio(ctx, actor, wav.Data, nil, "vi"); e != nil {
		t.Fatal(e)
	}
	var balanced bool
	if e := db.QueryRow(ctx, `SELECT d.audio_seconds=60 AND d.reserved_audio_seconds=0 AND d.reserved_cost_micros_usd=$3
		AND s.actual_seconds=1 AND s.cost_micros_usd=150 AND s.reserved_cost_micros_usd=0
		FROM tutorhub.lavie_voice_sessions s JOIN tutorhub.lavie_usage_daily d
		ON (s.tenant_id,s.owner_user_id,s.usage_date)=(d.tenant_id,d.user_id,d.usage_date)
		WHERE s.tenant_id=$1 AND s.owner_user_id=$2 AND s.status='completed' AND s.kind='transcription'
		ORDER BY s.created_at DESC LIMIT 1`, actor.Tenant, actor.User, priorCostHold).Scan(&balanced); e != nil || !balanced {
		t.Fatal("STT exceeded member capacity or lost actual provider charge", e)
	}
}

func voiceFollowupFixture(t *testing.T, db *pgxpool.Pool, voice, chat *Service, p *fixtureLiveManager, a Actor, start StartVoiceInput, priorCostHold int64) {
	t.Helper()
	ctx := t.Context()
	before, err := voice.Usage(ctx, a)
	if err != nil {
		t.Fatal(err)
	}
	r, err := voice.CreateVoice(ctx, a, start)
	if err != nil {
		t.Fatal(err)
	}
	reported := 3
	in := CompleteVoiceInput{Status: "completed", Duration: &reported, Turns: []VoiceTurn{{Role: "user", Text: "Last spoken question"}}}
	moderation := voice.moderation
	// Force the deadline to pass and trigger the lazy reaper while the request
	// is waiting on external moderation. Receipt and elapsed time are fixed at
	// the owner's earlier completion, and unmoderated text has not been stored.
	voice.moderation = testModerator(func(ctx context.Context, text string, values []string) (ModerationResult, error) {
		var charged int64
		e := db.QueryRow(ctx, `UPDATE tutorhub.lavie_voice_sessions SET expires_at=clock_timestamp()-interval '1 second'
			WHERE id=$1 AND status='finalizing' AND reserved_seconds=0 AND reserved_cost_micros_usd=0
			AND thread_id IS NULL AND cardinality(message_ids)=0 RETURNING actual_seconds`, r.ID).Scan(&charged)
		if e != nil {
			return ModerationResult{}, e
		}
		u, e := voice.Usage(ctx, a)
		if e != nil {
			return ModerationResult{}, e
		}
		if charged < int64(reported) || charged >= int64(r.MaxSeconds) || u.VoiceSeconds.Used != before.VoiceSeconds.Used+charged {
			return ModerationResult{}, errors.New("expired in-flight completion changed its early settlement")
		}
		return moderation.Check(ctx, text, values)
	})
	receipt, err := voice.CompleteVoice(ctx, a, r.ID, in)
	voice.moderation = moderation
	if err != nil || receipt.Thread == nil || len(receipt.Messages) != 1 || receipt.Billed < reported || receipt.Billed >= r.MaxSeconds {
		t.Fatal("last turn user", err)
	}
	followup := RunInput{Action: "send", Mode: "tutor", Key: uuid.New(), Thread: receipt.Thread, Text: "Continue in chat"}
	if e := chat.Run(ctx, a, followup, func(string, any) error { return nil }); e != nil {
		t.Fatal("text followup", e)
	}
	d, e := chat.Detail(ctx, a, *receipt.Thread)
	if e != nil || len(d.Messages) != 3 || d.Messages[1].Parent == nil || *d.Messages[1].Parent != receipt.Messages[0].ID {
		t.Fatal("followup branch path", e)
	}
	replay, e := voice.CompleteVoice(ctx, a, r.ID, in)
	if e != nil || len(replay.Messages) != 1 || replay.Messages[0].ID != receipt.Messages[0].ID {
		t.Fatal("followup replay scope", e)
	}
	r, e = voice.CreateVoice(ctx, a, start)
	if e != nil {
		t.Fatal(e)
	}
	outage := errors.New("moderation fixture unavailable")
	voice.moderation = testModerator(func(context.Context, string, []string) (ModerationResult, error) { return ModerationResult{}, outage })
	in.Turns[0].Text = "Unique outage fixture turn"
	_, e = voice.CompleteVoice(ctx, a, r.ID, in)
	voice.moderation = moderation
	if !errors.Is(e, outage) {
		t.Fatal("moderation failure was masked", e)
	}
	var upstream string
	var settled, discarded bool
	var heldSeconds, heldCost int64
	if e := db.QueryRow(ctx, `SELECT upstream_session_id,status='cancelled' AND NOT close_pending AND reserved_seconds=0
		AND s.reserved_cost_micros_usd=0,cardinality(message_ids)=0 AND thread_id IS NULL
		AND NOT EXISTS(SELECT FROM tutorhub.lavie_messages WHERE tenant_id=$2 AND owner_user_id=$3 AND content=$4),
		d.reserved_audio_seconds,d.reserved_cost_micros_usd
		FROM tutorhub.lavie_voice_sessions s JOIN tutorhub.lavie_usage_daily d
		ON (d.tenant_id,d.user_id,d.usage_date)=(s.tenant_id,s.owner_user_id,s.usage_date) WHERE s.id=$1`,
		r.ID, a.Tenant, a.User, in.Turns[0].Text).Scan(&upstream, &settled, &discarded, &heldSeconds, &heldCost); e != nil || !settled || !discarded || heldSeconds != 0 || heldCost != priorCostHold || !p.acknowledged(upstream) {
		t.Fatalf("moderation outage: settled=%v discarded=%v closed=%v held seconds=%d incremental cost=%d err=%v",
			settled, discarded, p.acknowledged(upstream), heldSeconds, heldCost-priorCostHold, e)
	}
}

func voiceExpiryFixture(t *testing.T, db *pgxpool.Pool, newService func() *Service, s *Service, p *fixtureLiveManager, a Actor, in StartVoiceInput) {
	t.Helper()
	ctx := t.Context()
	r, err := s.CreateVoice(ctx, a, in)
	if err != nil {
		t.Fatal(err)
	}
	s.unscheduleVoice(r.ID) // process shutdown before the deadline
	tx, err := db.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	var date, upstream string
	var cost int64
	if err := tx.QueryRow(ctx, "SELECT usage_date::text,upstream_session_id,reserved_cost_micros_usd FROM tutorhub.lavie_voice_sessions WHERE id=$1", r.ID).Scan(&date, &upstream, &cost); err != nil {
		t.Fatal(err)
	}
	// Move this one reservation across midnight. Other chat usage remains on
	// its original day. The restarted process must close without any user call.
	for _, step := range []struct {
		sql  string
		args []any
	}{
		{`UPDATE tutorhub.lavie_usage_daily SET reserved_audio_seconds=reserved_audio_seconds-$4,
			reserved_cost_micros_usd=reserved_cost_micros_usd-$5 WHERE tenant_id=$1 AND user_id=$2 AND usage_date=$3::date`, []any{a.Tenant, a.User, date, r.MaxSeconds, cost}},
		{`INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,reserved_audio_seconds,reserved_cost_micros_usd)
			VALUES($1,$2,$3::date-1,$4,$5)`, []any{a.Tenant, a.User, date, r.MaxSeconds, cost}},
		{`UPDATE tutorhub.lavie_voice_sessions SET usage_date=usage_date-1,expires_at=clock_timestamp()+interval '1 second' WHERE id=$1`, []any{r.ID}},
	} {
		if _, e := tx.Exec(ctx, step.sql, step.args...); e != nil {
			t.Fatal(e)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	restarted := newService()
	stop := restarted.StartVoiceRecovery(ctx)
	defer stop()
	limit := time.Now().Add(5 * time.Second)
	for !p.acknowledged(upstream) && time.Now().Before(limit) {
		time.Sleep(20 * time.Millisecond)
	}
	if !p.acknowledged(upstream) {
		t.Fatal("deadline timer did not close abandoned upstream after restart")
	}
	var settled bool
	if e := db.QueryRow(ctx, `SELECT s.status='expired' AND d.audio_seconds=$2 AND d.reserved_audio_seconds=0
		AND d.cost_micros_usd=$3 AND d.reserved_cost_micros_usd=0
		FROM tutorhub.lavie_voice_sessions s JOIN tutorhub.lavie_usage_daily d
		ON (d.tenant_id,d.user_id,d.usage_date)=(s.tenant_id,s.owner_user_id,s.usage_date) WHERE s.id=$1`, r.ID, r.MaxSeconds, cost).Scan(&settled); e != nil || !settled {
		t.Fatal("original-day abandoned settlement", e)
	}
}
