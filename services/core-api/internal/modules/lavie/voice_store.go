package lavie

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type voiceHold struct {
	Pending                                                    bool
	ID                                                         uuid.UUID
	Kind, Status, Provider, Mode, Voice, Upstream, Date        string
	Thread, ClientThread, Class, UserMessage, AssistantMessage *uuid.UUID
	Rate, ReservedCost                                         int64
	Reserved, Actual                                           int
	Created, Expires                                           time.Time
	Messages                                                   []uuid.UUID
}

func voiceCost(rate int64, seconds int) int64 {
	// Avoid overflowing the intermediate product even at high configured rates.
	return (rate/60)*int64(seconds) + (rate%60*int64(seconds)+59)/60
}
func billableVoiceSeconds(actual int, r voiceHold) int {
	if r.Kind == "live" && r.Provider == "openai" && r.Upstream != "" {
		return max(actual, 15)
	}
	return actual
}

// Called under budgetLock. A short transcription lease can be recovered after
// a process crash without keeping audio or a connection open during inference.
func (s *Service) reserveVoice(ctx context.Context, tx pgx.Tx, a Actor, r *voiceHold, requested int) error {
	var now time.Time
	if e := tx.QueryRow(ctx, "SELECT clock_timestamp()").Scan(&now); e != nil {
		return e
	}
	u, e := s.daily(ctx, tx, a, now)
	if e != nil {
		return e
	}
	available := u.VoiceSeconds.Limit - u.VoiceSeconds.Used
	r.Status = "processing"
	model := s.cfg.ModelTranscribe
	if r.Kind == "live" {
		if available < 15 {
			return quotaError{u.Reset}
		}
		requested = min(requested, int(available))
		r.Status = "active"
		model = s.cfg.ModelVoice
	} else if int64(requested) > available {
		return quotaError{u.Reset}
	}
	r.Reserved = requested
	r.Date = now.In(localDay).Format(time.DateOnly)
	r.Created = now
	r.Expires = now.Add(time.Duration(requested) * time.Second)
	maximum := requested
	if r.Kind == "transcription" {
		r.Expires = now.Add(3 * time.Minute)
		maximum = 120
	}
	r.ReservedCost = voiceCost(r.Rate, requested)
	r.Provider = s.cfg.Provider
	// Official STT reports its own measured duration. Hold the maximum cost
	// of one accepted clip so a rounding discrepancy cannot overspend the
	// deployment budget. Member reservations still use measured clip length.
	if r.Kind == "transcription" && r.Provider == "openai" {
		r.ReservedCost = voiceCost(r.Rate, 120)
	}
	var spent int64
	if e = tx.QueryRow(ctx, `SELECT coalesce(sum(cost_micros_usd+reserved_cost_micros_usd),0)::bigint FROM tutorhub.lavie_usage_daily
 WHERE usage_date>=date_trunc('month',$1::date)::date AND usage_date<(date_trunc('month',$1::date)+interval '1 month')::date`, r.Date).Scan(&spent); e != nil {
		return e
	}
	if s.cfg.BudgetMicros <= 0 || r.ReservedCost > s.cfg.BudgetMicros-spent {
		return ErrBudget
	}
	_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,reserved_audio_seconds,reserved_cost_micros_usd)
 VALUES($1,$2,$3::date,$4,$5) ON CONFLICT (tenant_id,user_id,usage_date) DO UPDATE SET reserved_audio_seconds=lavie_usage_daily.reserved_audio_seconds+excluded.reserved_audio_seconds,
 reserved_cost_micros_usd=lavie_usage_daily.reserved_cost_micros_usd+excluded.reserved_cost_micros_usd,updated_at=now()`, a.Tenant, a.User, r.Date, r.Reserved, r.ReservedCost)
	if e != nil {
		return e
	}
	_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_voice_sessions(id,tenant_id,owner_user_id,kind,status,thread_id,client_thread_id,class_id,mode,voice,provider,provider_model,prompt_policy_version,usage_date,max_duration_seconds,reserved_seconds,reserved_cost_micros_usd,unit_cost_per_minute,created_at,expires_at)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::date,$20,$15,$16,$17,$18,$19)`, r.ID, a.Tenant, a.User, r.Kind, r.Status, r.Thread, r.ClientThread, r.Class, r.Mode, r.Voice, r.Provider, model, PolicyVersion, r.Date, r.Reserved, r.ReservedCost, r.Rate, now, r.Expires, maximum)
	return e
}
func readVoiceHold(ctx context.Context, tx pgx.Tx, a Actor, id uuid.UUID, lock bool) (r voiceHold, err error) {
	q := `SELECT id,kind,status,provider,mode,voice,upstream_session_id,usage_date::text,thread_id,client_thread_id,class_id,unit_cost_per_minute,reserved_cost_micros_usd,
 reserved_seconds,actual_seconds,created_at,expires_at,message_ids,close_pending FROM tutorhub.lavie_voice_sessions WHERE ` + owner + " AND id=$3 AND kind='live'"
	if lock {
		q += " FOR UPDATE"
	}
	err = tx.QueryRow(ctx, q, a.Tenant, a.User, id).Scan(&r.ID, &r.Kind, &r.Status, &r.Provider, &r.Mode, &r.Voice, &r.Upstream, &r.Date, &r.Thread, &r.ClientThread, &r.Class, &r.Rate, &r.ReservedCost, &r.Reserved, &r.Actual, &r.Created, &r.Expires, &r.Messages, &r.Pending)
	return
}

func settleVoice(ctx context.Context, tx pgx.Tx, a Actor, r voiceHold, status string, actual int, cost int64) error {
	if r.Messages == nil {
		r.Messages = []uuid.UUID{}
	}
	tag, e := tx.Exec(ctx, `UPDATE tutorhub.lavie_voice_sessions SET status=$4,actual_seconds=$5,cost_micros_usd=$6,thread_id=$7,message_ids=$8,
 user_message_id=$9,assistant_message_id=$10,reserved_seconds=0,reserved_cost_micros_usd=0,completed_at=clock_timestamp(),updated_at=clock_timestamp(),
 close_pending=(upstream_session_id<>'') WHERE `+owner+" AND id=$3 AND status IN ('active','processing')", a.Tenant, a.User, r.ID, status, actual, cost, r.Thread, r.Messages, r.UserMessage, r.AssistantMessage)
	if e != nil {
		return e
	}
	if tag.RowsAffected() != 1 {
		return ErrConflict
	}
	tag, e = tx.Exec(ctx, `UPDATE tutorhub.lavie_usage_daily SET audio_seconds=audio_seconds+$4,cost_micros_usd=cost_micros_usd+$5,reserved_audio_seconds=reserved_audio_seconds-$6,
 reserved_cost_micros_usd=reserved_cost_micros_usd-$7,updated_at=now() WHERE tenant_id=$1 AND user_id=$2 AND usage_date=$3::date`, a.Tenant, a.User, r.Date, actual, cost, r.Reserved, r.ReservedCost)
	if e == nil && tag.RowsAffected() != 1 {
		return ErrConflict
	}
	return e
}
func (s *Service) abortNegotiation(ctx context.Context, a Actor, id uuid.UUID, upstream string) error {
	if !upstreamSessionID.MatchString(upstream) {
		upstream = ""
	}
	err := s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		r, e := readVoiceHold(ctx, tx, a, id, true)
		if e != nil {
			return e
		}
		if upstream != "" {
			_, e = tx.Exec(ctx, "UPDATE tutorhub.lavie_voice_sessions SET upstream_session_id=$4,close_pending=true WHERE "+owner+" AND id=$3", a.Tenant, a.User, id, upstream)
			if e != nil {
				return e
			}
			r.Upstream = upstream
		}
		if r.Status != "active" {
			return nil
		}
		return settleVoice(ctx, tx, a, r, "cancelled", 0, voiceCost(r.Rate, billableVoiceSeconds(0, r)))
	})
	if upstream != "" {
		if err != nil {
			_ = s.closeUnbound(upstream)
		} else {
			s.tryVoiceClose(ctx, a, id, s.cfg.Provider, upstream)
		}
	}
	return err
}
func expireVoice(ctx context.Context, tx pgx.Tx, a Actor, id uuid.UUID) error {
	_, err := tx.Exec(ctx, "SELECT tutorhub.expire_lavie_voice_session($1,$2,$3)", a.Tenant, a.User, id)
	return err
}
func (s *Service) persistVoiceTurns(ctx context.Context, tx pgx.Tx, a Actor, role string, r *voiceHold, turns []VoiceTurn, category string, actual int) error {
	thread, class, e := resolveVoiceThread(ctx, tx, a, r.Thread, r.ClientThread, r.Class)
	if e != nil {
		return e
	}
	if class != nil {
		if _, e = classroomAt(ctx, tx, a, role, *class); e != nil {
			return e
		}
	}
	if thread == nil {
		id := uuid.New()
		thread = &id
		_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_threads(id,tenant_id,owner_user_id,client_thread_id,class_id,default_mode) VALUES($1,$2,$3,$4,$5,$6)`, id, a.Tenant, a.User, r.ClientThread, class, r.Mode)
		if e != nil {
			return e
		}
	}
	th, e := threadAt(ctx, tx, a, *thread, true)
	if e != nil {
		return e
	}
	if e = expireAbandoned(ctx, tx, a, th.ID); e != nil {
		return e
	}
	path, e := pathTo(ctx, tx, a, th.ID, th.Leaf)
	if e != nil {
		return e
	}
	if len(path)+len(turns) > 500 || (len(path) > 0 && path[len(path)-1].Status == "streaming") {
		return ErrConflict
	}
	r.Thread = thread
	parent := th.Leaf
	lastReply := -1
	for i, t := range turns {
		if t.Role == "assistant" {
			lastReply = i
		}
	}
	for i, t := range turns {
		id := uuid.New()
		status := "complete"
		secs := 0
		if category != "" {
			status = "blocked"
		}
		if i == lastReply {
			secs = actual
		}
		_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_messages(id,tenant_id,owner_user_id,thread_id,parent_message_id,role,status,mode,content,model_alias,provider,provider_model,prompt_policy_version,audio_seconds,finish_reason,completed_at)
  SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,'standard',provider,provider_model,prompt_policy_version,$10,'voice_transcript',clock_timestamp() FROM tutorhub.lavie_voice_sessions WHERE tenant_id=$2 AND owner_user_id=$3 AND id=$11`, id, a.Tenant, a.User, th.ID, parent, t.Role, status, r.Mode, t.Text, secs, r.ID)
		if e != nil {
			return e
		}
		parent = &id
		r.Messages = append(r.Messages, id)
		if t.Role == "user" {
			r.UserMessage = &id
		} else {
			r.AssistantMessage = &id
		}
	}
	if category != "" {
		_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_safety_events(tenant_id,user_id,thread_id,message_id,category,severity,action) VALUES($1,$2,$3,$4,$5,'high','blocked')`, a.Tenant, a.User, th.ID, r.AssistantMessage, category)
		if e != nil {
			return e
		}
	}
	title := ""
	if th.Leaf == nil && th.TitleSource == "auto" {
		t := []rune(turns[0].Text)
		title = string(t[:min(len(t), 60)])
	}
	_, e = tx.Exec(ctx, `UPDATE tutorhub.lavie_threads SET current_leaf_message_id=$4,title=CASE WHEN $5::text='' THEN title ELSE $5 END,
 last_message_at=now(),updated_at=now(),retention_until=now()+interval '365 days',version=version+1 WHERE `+owner+" AND id=$3", a.Tenant, a.User, th.ID, parent, title)
	return e
}

func (s *Service) Usage(ctx context.Context, a Actor) (Usage, error) {
	// Access checks precede lazy cleanup, including for a chat-only tenant.
	if e := s.scoped(ctx, a, target{}, func(context.Context, pgx.Tx, string) error { return nil }); e != nil {
		return Usage{}, e
	}
	if e := s.reconcileOwner(ctx, a); e != nil && !errors.Is(e, pgx.ErrNoRows) {
		return Usage{}, e
	}
	return s.Store.Usage(ctx, a)
}
