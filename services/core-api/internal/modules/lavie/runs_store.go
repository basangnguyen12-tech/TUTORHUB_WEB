package lavie

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

type RunInput struct {
	Action          string                `json:"action"`
	Mode            string                `json:"mode"`
	Thread          *uuid.UUID            `json:"thread_id,omitempty"`
	ClientThread    *uuid.UUID            `json:"client_thread_id,omitempty"`
	Parent          *uuid.UUID            `json:"parent_message_id,omitempty"`
	Text            string                `json:"text,omitempty"`
	Key             uuid.UUID             `json:"idempotency_key"`
	AttachmentIDs   []uuid.UUID           `json:"attachment_ids,omitempty"`
	Quote           *QuoteRef             `json:"quote,omitempty"`
	ClassID         *uuid.UUID            `json:"class_id,omitempty"`
	ClassDocuments  []RunDocument         `json:"class_documents,omitempty"`
	ClientTools     []string              `json:"client_tools,omitempty"`
	ImageGeneration *ImageGenerationInput `json:"image_generation,omitempty"`
}

func (in RunInput) valid() bool {
	if !validMode(in.Mode) || in.Key == uuid.Nil {
		return false
	}
	if len(in.ClientTools) > 1 || len(in.ClientTools) == 1 && in.ClientTools[0] != "run_python" {
		return false
	}
	if in.ImageGeneration != nil && (!in.ImageGeneration.valid() || in.Action != "regenerate" && !validText(in.Text, 16000)) {
		return false
	}
	for _, id := range []*uuid.UUID{in.Thread, in.ClientThread, in.Parent, in.ClassID} {
		if id != nil && *id == uuid.Nil {
			return false
		}
	}
	if (in.ClassID != nil && (in.Thread != nil || in.Action != "send")) || !validRunDocuments(in.ClassDocuments) || len(in.AttachmentIDs) > 12 || in.Quote != nil && (in.Quote.ConversationID == uuid.Nil || in.Quote.MessageID == uuid.Nil) {
		return false
	}
	seen := make(map[uuid.UUID]bool, len(in.AttachmentIDs))
	for _, id := range in.AttachmentIDs {
		if id == uuid.Nil || seen[id] {
			return false
		}
		seen[id] = true
	}
	hasSource := len(in.AttachmentIDs) > 0 || in.Quote != nil || len(in.ClassDocuments) > 0
	hasContent := validText(in.Text, 16000) || in.Text == "" && hasSource
	switch in.Action {
	case "send":
		return hasContent && (in.Parent == nil || in.Thread != nil)
	case "edit":
		return in.Thread != nil && in.Parent != nil && hasContent
	case "regenerate":
		return in.Thread != nil && in.Parent != nil && in.Text == "" && !hasSource
	}
	return false
}

type pendingRun struct {
	ThreadID               uuid.UUID
	Created, Title, Replay bool
	User, Assistant        Message
	Request                ChatRequest
	TitleRequest           ChatRequest
	Reserved, ReservedCost int64
	ModerationText         string
	ClassID                *uuid.UUID
	Documents              []documentSource
	ImageGeneration        *ImageGenerationInput
}

func digest(in RunInput) []byte {
	payload, _ := json.Marshal(in)
	h := sha256.Sum256(payload)
	return h[:]
}

var localDay = time.FixedZone("Asia/Ho_Chi_Minh", 7*3600)

func nextDay(t time.Time) time.Time {
	v := t.In(localDay)
	return time.Date(v.Year(), v.Month(), v.Day()+1, 0, 0, 0, 0, localDay)
}
func nextMonth(t time.Time) time.Time {
	v := t.In(localDay)
	return time.Date(v.Year(), v.Month()+1, 1, 0, 0, 0, 0, localDay)
}

type quotaError struct{ reset time.Time }

func (e quotaError) Error() string { return "Lavie quota exceeded" }
func RetryAfter(err error) (time.Duration, bool) {
	var q quotaError
	if errors.As(err, &q) {
		return time.Until(q.reset), true
	}
	return 0, false
}

func (s *Store) daily(ctx context.Context, tx pgx.Tx, a Actor, now time.Time) (u Usage, err error) {
	u.Reset = nextDay(now)
	q, err := s.quotas.ResolveQuota(ctx, tx, a.Tenant, featurecontrol.QuotaLavieRunsPerMemberPerDay)
	if err != nil {
		return u, err
	}
	u.Runs.Limit = q.Limit
	q, err = s.quotas.ResolveQuota(ctx, tx, a.Tenant, featurecontrol.QuotaLavieDeepRunsPerMemberPerDay)
	if err != nil {
		return u, err
	}
	u.Deep.Limit = q.Limit
	q, err = s.quotas.ResolveQuota(ctx, tx, a.Tenant, featurecontrol.QuotaLavieVoiceMinutesPerMemberPerDay)
	if err != nil {
		return u, err
	}
	u.VoiceSeconds.Limit = q.Limit * 60
	q, err = s.quotas.ResolveQuota(ctx, tx, a.Tenant, featurecontrol.QuotaLavieImagesPerMemberPerDay)
	if err != nil {
		return u, err
	}
	u.ImagesOut.Limit = q.Limit
	err = tx.QueryRow(ctx, `SELECT coalesce(sum(runs),0)::bigint,coalesce(sum(deep_runs),0)::bigint,coalesce(sum(images_in),0)::bigint,coalesce(sum(audio_seconds+reserved_audio_seconds),0)::bigint,coalesce(sum(images_out+reserved_images_out),0)::bigint FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1 AND user_id=$2 AND usage_date=$3::date`, a.Tenant, a.User, now.In(localDay).Format(time.DateOnly)).Scan(&u.Runs.Used, &u.Deep.Used, &u.ImagesIn, &u.VoiceSeconds.Used, &u.ImagesOut.Used)
	return
}
func (s *Store) Usage(ctx context.Context, a Actor) (u Usage, err error) {
	err = s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, role string) error {
		var e error
		u, e = s.daily(ctx, tx, a, time.Now())
		if e == nil {
			u.ActiveExamLock, e = activeExam(ctx, tx, a, role)
		}
		return e
	})
	return
}

// Reservations and settlement take this same short transaction lock. It spans tenants
// because the deployment budget is shared. Network calls never hold the lock.
func budgetLock(ctx context.Context, tx pgx.Tx) error {
	_, err := tx.Exec(ctx, "SELECT pg_advisory_xact_lock(1279346249,1)")
	return err
}
func (s *Store) reserve(ctx context.Context, tx pgx.Tx, a Actor, run pendingRun, budget int64, now time.Time) error {
	usage, err := s.daily(ctx, tx, a, now)
	if err != nil {
		return err
	}
	deep := int64(0)
	if run.Request.Mode == "deep" {
		deep = 1
	}
	if usage.Runs.Used >= usage.Runs.Limit || deep == 1 && usage.Deep.Used >= usage.Deep.Limit {
		return quotaError{usage.Reset}
	}
	imageCount := 0
	if run.ImageGeneration != nil {
		if usage.ImagesOut.Used >= usage.ImagesOut.Limit {
			return quotaError{usage.Reset}
		}
		imageCount = 1
	}
	if err := s.checkMonthlyBudget(ctx, tx, a, now, run.Reserved, run.ReservedCost, budget); err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,runs,deep_runs,reserved_tokens,reserved_cost_micros_usd,reserved_images_out)
 VALUES($1,$2,$3::date,1,$4,$5,$6,$7) ON CONFLICT (tenant_id,user_id,usage_date) DO UPDATE SET runs=lavie_usage_daily.runs+1,
 deep_runs=lavie_usage_daily.deep_runs+excluded.deep_runs,reserved_tokens=lavie_usage_daily.reserved_tokens+excluded.reserved_tokens,
 reserved_cost_micros_usd=lavie_usage_daily.reserved_cost_micros_usd+excluded.reserved_cost_micros_usd,
 reserved_images_out=lavie_usage_daily.reserved_images_out+excluded.reserved_images_out,updated_at=now()`, a.Tenant, a.User, now.In(localDay).Format(time.DateOnly), deep, run.Reserved, run.ReservedCost, imageCount)
	return err
}

func (s *Store) checkMonthlyBudget(ctx context.Context, tx pgx.Tx, a Actor, now time.Time, reserved, reservedCost, budget int64) error {
	monthly, err := s.quotas.ResolveQuota(ctx, tx, a.Tenant, featurecontrol.QuotaLavieTokensPerTenantPerMonth)
	if err != nil {
		return err
	}
	var tokens, cost int64
	date := now.In(localDay).Format(time.DateOnly)
	err = tx.QueryRow(ctx, `SELECT coalesce(sum(input_tokens+output_tokens+reserved_tokens) FILTER(WHERE tenant_id=$1),0)::bigint,
 coalesce(sum(cost_micros_usd+reserved_cost_micros_usd),0)::bigint FROM tutorhub.lavie_usage_daily
 WHERE usage_date>=date_trunc('month',$2::date)::date AND usage_date<(date_trunc('month',$2::date)+interval '1 month')::date`, a.Tenant, date).Scan(&tokens, &cost)
	if err != nil {
		return err
	}
	if reserved > monthly.Limit-tokens {
		return quotaError{nextMonth(now)}
	}
	if budget <= 0 {
		return ErrUnavailable
	}
	if reservedCost > budget-cost {
		return ErrBudget
	}
	return nil
}

func (s *Store) reserveToolContinuation(ctx context.Context, a Actor, r *pendingRun, req ChatRequest, cfg config.LavieConfig) error {
	tokens, cost := Reservation(req, cfg)
	day := r.Assistant.CreatedAt.In(localDay)
	err := s.scoped(ctx, a, target{thread: &r.ThreadID, message: &r.Assistant.ID}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if err := budgetLock(ctx, tx); err != nil {
			return err
		}
		lock, err := activeExam(ctx, tx, a, role)
		if err != nil {
			return err
		}
		if _, err = enforceClassPolicy(lock, Classroom{}, req.Mode); err != nil {
			return err
		}
		if err = s.checkMonthlyBudget(ctx, tx, a, day, tokens, cost, cfg.BudgetMicros); err != nil {
			return err
		}
		tag, err := tx.Exec(ctx, `UPDATE tutorhub.lavie_messages SET reserved_tokens=reserved_tokens+$4,reserved_cost_micros_usd=reserved_cost_micros_usd+$5 WHERE `+owner+` AND id=$3 AND status='streaming'`, a.Tenant, a.User, r.Assistant.ID, tokens, cost)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrConflict
		}
		tag, err = tx.Exec(ctx, `UPDATE tutorhub.lavie_usage_daily SET reserved_tokens=reserved_tokens+$4,reserved_cost_micros_usd=reserved_cost_micros_usd+$5,updated_at=now() WHERE tenant_id=$1 AND user_id=$2 AND usage_date=$3::date`, a.Tenant, a.User, day.Format(time.DateOnly), tokens, cost)
		if err == nil && tag.RowsAffected() != 1 {
			return ErrConflict
		}
		return err
	})
	if err == nil {
		r.Reserved += tokens
		r.ReservedCost += cost
	}
	return err
}
func (s *Store) beginRun(ctx context.Context, a Actor, in RunInput, cfg config.LavieConfig, quote *MessageQuote) (r pendingRun, err error) {
	if !in.valid() {
		return r, ErrInvalid
	}
	err = s.scoped(ctx, a, target{thread: in.Thread, message: in.Parent, attachments: in.AttachmentIDs, class: in.ClassID, runClass: true, clientThread: in.ClientThread}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		tid := in.Thread
		r.ClassID = in.ClassID
		if tid != nil || in.ClientThread != nil {
			var storedID uuid.UUID
			var storedClass *uuid.UUID
			var hidden bool
			e := tx.QueryRow(ctx, `SELECT id,class_id,hidden_at IS NOT NULL FROM tutorhub.lavie_threads WHERE `+owner+`
			 AND (($3::uuid IS NOT NULL AND id=$3) OR ($3::uuid IS NULL AND client_thread_id=$4))`, a.Tenant, a.User, tid, in.ClientThread).Scan(&storedID, &storedClass, &hidden)
			if e == nil {
				if hidden {
					return ErrMissing
				}
				if in.ClassID != nil && (storedClass == nil || *storedClass != *in.ClassID) {
					return ErrConflict
				}
				tid, r.ClassID = &storedID, storedClass
			} else if !errors.Is(e, pgx.ErrNoRows) {
				return e
			} else if tid != nil {
				return ErrMissing
			}
		}
		var class Classroom
		var e error
		if r.ClassID != nil {
			class, e = classroomAt(ctx, tx, a, role, *r.ClassID)
			if e != nil {
				return e
			}
		}
		if len(in.ClassDocuments) > 0 && r.ClassID == nil {
			return ErrInvalid
		}
		lock, e := activeExam(ctx, tx, a, role)
		if e != nil {
			return e
		}
		classHints, e := enforceClassPolicy(lock, class, in.Mode)
		if e != nil {
			return e
		}
		suppressSolutions := false
		imageFeatureErr := s.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureLavieImageGeneration)
		if imageFeatureErr != nil && (in.ImageGeneration != nil || !errors.Is(imageFeatureErr, featurecontrol.ErrFeatureDisabled)) {
			return imageFeatureErr
		}
		r.ImageGeneration = in.ImageGeneration
		if policy.OrganizationRole(role) == policy.OrganizationRoleStudent {
			if e := s.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureLavieStudentFullSolutions); e != nil {
				if !errors.Is(e, featurecontrol.ErrFeatureDisabled) || in.Mode == "solve" {
					return e
				}
				suppressSolutions = true
			}
		}
		var id uuid.UUID
		var reqDigest []byte
		var hidden bool
		e = tx.QueryRow(ctx, `SELECT m.thread_id,m.id,m.request_digest,t.hidden_at IS NOT NULL FROM tutorhub.lavie_messages m JOIN tutorhub.lavie_threads t ON t.tenant_id=m.tenant_id AND t.id=m.thread_id AND t.owner_user_id=m.owner_user_id
 WHERE m.tenant_id=$1 AND m.owner_user_id=$2 AND m.idempotency_key=$3`, a.Tenant, a.User, in.Key).Scan(&r.ThreadID, &id, &reqDigest, &hidden)
		if e == nil {
			if hidden {
				return ErrMissing
			}
			if !bytes.Equal(reqDigest, digest(in)) {
				return ErrConflict
			}
			r.Replay = true
			r.Assistant, e = messageAt(ctx, tx, a, r.ThreadID, id)
			if e != nil {
				return e
			}
			if r.Assistant.Parent == nil {
				return ErrConflict
			}
			r.User, e = messageAt(ctx, tx, a, r.ThreadID, *r.Assistant.Parent)
			return e
		}
		if !errors.Is(e, pgx.ErrNoRows) {
			return e
		}
		if tid == nil {
			r.ThreadID = uuid.New()
			r.Created = true
			_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_threads(id,tenant_id,owner_user_id,client_thread_id,default_mode,class_id) VALUES($1,$2,$3,$4,$5,$6)`, r.ThreadID, a.Tenant, a.User, in.ClientThread, in.Mode, r.ClassID)
			if e != nil {
				return e
			}
		} else {
			r.ThreadID = *tid
		}
		thread, e := threadAt(ctx, tx, a, r.ThreadID, true)
		if e != nil {
			return e
		}
		r.Title = thread.Leaf == nil && thread.TitleSource == "auto"
		if thread.Leaf != nil {
			if e := expireAbandoned(ctx, tx, a, thread.ID); e != nil {
				return e
			}
		}
		parent := in.Parent
		if parent == nil {
			parent = thread.Leaf
		}
		path, e := pathTo(ctx, tx, a, r.ThreadID, parent)
		if e != nil {
			return e
		}
		if len(path) > 0 {
			last := path[len(path)-1]
			switch in.Action {
			case "edit":
				if last.Role != "user" {
					return ErrInvalid
				}
				path = path[:len(path)-1]
				parent = last.Parent
			case "regenerate":
				if last.Role != "assistant" || len(path) < 2 {
					return ErrInvalid
				}
				path = path[:len(path)-1]
				r.User = path[len(path)-1]
				if r.User.Role != "user" {
					return ErrInvalid
				}
			case "send":
				if last.Role != "assistant" {
					// A learner can close the microphone before the model replies.
					// That completed transcript can be followed by a normal chat
					// question, including after the voice session metadata expires.
					var voiceTurn bool
					e = tx.QueryRow(ctx, `SELECT coalesce(finish_reason='voice_transcript',false) FROM tutorhub.lavie_messages
						WHERE tenant_id=$1 AND owner_user_id=$2 AND thread_id=$3 AND id=$4`, a.Tenant, a.User, r.ThreadID, last.ID).Scan(&voiceTurn)
					if e != nil {
						return e
					}
					if !voiceTurn {
						return ErrInvalid
					}
				}
				if last.Status == "streaming" {
					return ErrConflict
				}
			}
		}
		if len(path)+1 > 500 || in.Action != "regenerate" && len(path)+2 > 500 {
			return ErrConflict
		}
		alias := "standard"
		if in.Mode == "deep" {
			alias = "deep"
		}
		req := ChatRequest{TenantID: a.Tenant.String(), UserID: a.User.String(), Role: role, Locale: a.Locale, Mode: in.Mode, Alias: alias, PrivateValues: a.PrivateValues, SuppressFullSolutions: suppressSolutions, ClassHintsOnly: classHints}
		req.ImageGenerationEnabled = imageFeatureErr == nil && in.ImageGeneration == nil
		if in.ImageGeneration == nil {
			req.skills = true
			req.currentClass = r.ClassID != nil
			req.memory, e = loadLearningMemory(ctx, tx, a)
			if e != nil {
				return e
			}
		}
		req.RunPython = len(in.ClientTools) == 1 && in.ImageGeneration == nil
		if class.Policy.CustomInstructions != nil {
			req.classGuidance = *class.Policy.CustomInstructions
		}
		r.Documents, e = documentSources(ctx, tx, a, r.ClassID, in.ClassDocuments, in.Text)
		if e != nil {
			return e
		}
		if in.Action != "regenerate" {
			id = uuid.New()
			var quoteConversation, quoteMessage, quoteKind, quoteExcerpt any
			if quote != nil {
				quoteConversation, quoteMessage, quoteKind, quoteExcerpt = quote.ConversationID, quote.MessageID, quote.Kind, quote.Excerpt
			}
			_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_messages(id,tenant_id,owner_user_id,thread_id,parent_message_id,role,status,mode,content,model_alias,
			 quoted_conversation_id,quoted_message_id,quoted_kind,quoted_excerpt)
			 VALUES($1,$2,$3,$4,$5,'user','complete',$6,$7,$8,$9,$10,$11,$12)`, id, a.Tenant, a.User, r.ThreadID, parent, in.Mode, in.Text, alias, quoteConversation, quoteMessage, quoteKind, quoteExcerpt)
			if e != nil {
				return e
			}
			var original *uuid.UUID
			if in.Action == "edit" {
				original = in.Parent
			}
			if e = bindSources(ctx, tx, a, r.ThreadID, id, original, in.AttachmentIDs); e != nil {
				return e
			}
			r.User, e = messageAt(ctx, tx, a, r.ThreadID, id)
			if e != nil {
				return e
			}
			path = append(path, r.User)
		}
		r.Request, r.ModerationText, e = s.buildRunContext(ctx, tx, a, r.ThreadID, path, req, r.Documents...)
		if e != nil {
			return e
		}
		r.Documents = r.Request.framedDocuments
		r.Request.framedDocuments = nil
		r.Reserved, r.ReservedCost = Reservation(r.Request, cfg)
		providerModel := cfg.Model(alias)
		if r.ImageGeneration != nil {
			if !validText(r.User.Content, 16000) {
				return ErrInvalid
			}
			if cfg.ImageMicros <= 0 || cfg.ModelImage == "" {
				return ErrUnavailable
			}
			r.Reserved, r.ReservedCost, r.Title = 0, cfg.ImageMicros, false
			providerModel = cfg.ModelImage
		}
		if r.Title {
			title := req
			title.RunPython, title.ImageGenerationEnabled = false, false
			title.PrivateValues = r.Request.PrivateValues
			title.Title = true
			title.classGuidance = ""
			title.Alias = "fast"
			titleText := in.Text
			if titleText == "" {
				titleText = "A learning question about reference material."
			}
			title.Input = []ChatTurn{{Role: "user", Content: titleText}}
			r.TitleRequest, e = PrepareChat(title)
			if e != nil {
				return e
			}
			n, c := Reservation(r.TitleRequest, cfg)
			r.Reserved += n
			r.ReservedCost += c
		}
		var now time.Time
		if e = tx.QueryRow(ctx, "SELECT now()").Scan(&now); e != nil {
			return e
		}
		if e = s.reserve(ctx, tx, a, r, cfg.BudgetMicros, now); e != nil {
			return e
		}

		id = uuid.New()
		_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_messages(id,tenant_id,owner_user_id,thread_id,parent_message_id,role,status,mode,content,model_alias,provider,provider_model,prompt_policy_version,idempotency_key,request_digest,reserved_tokens,reserved_cost_micros_usd,reserved_images_out)
 VALUES($1,$2,$3,$4,$5,'assistant','streaming',$6,'',$7,$8,$9,$14,$10,$11,$12,$13,CASE WHEN $15::boolean THEN 1 ELSE 0 END)`, id, a.Tenant, a.User, r.ThreadID, r.User.ID, in.Mode, alias, cfg.Provider, providerModel, in.Key, digest(in), r.Reserved, r.ReservedCost, PolicyVersion, r.ImageGeneration != nil)
		if e != nil {
			return e
		}
		r.Assistant, e = messageAt(ctx, tx, a, r.ThreadID, id)
		if e != nil {
			return e
		}
		_, e = tx.Exec(ctx, "UPDATE tutorhub.lavie_threads SET current_leaf_message_id=$4,last_message_at=now(),updated_at=now(),retention_until=now()+interval '365 days',version=version+1 WHERE "+owner+" AND id=$3", a.Tenant, a.User, r.ThreadID, id)
		return e
	})
	return
}

type outcome struct {
	skills                                               []SkillExecution
	suggestions                                          []string
	actions                                              []ActionProposal
	mistakes                                             []MistakeInput
	aliases                                              map[string]uuid.UUID
	Status, Text, Summary, Reason, Code, Title, Category string
	Tokens                                               TokenUsage
	Cost, TTFT                                           int64
	// Keep the unresolved portion of an upstream request reserved if it ended
	// without provider usage. Never present a local estimate as billed tokens.
	UnknownTokens, UnknownCost int64
	ImagesIn                   int64
	ImagesOut                  int64
}

func (s *Store) checkpoint(ctx context.Context, a Actor, id uuid.UUID, text, summary string) error {
	return s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		tag, e := tx.Exec(ctx, "UPDATE tutorhub.lavie_messages SET content=$4,reasoning_summary=NULLIF($5,''),updated_at=now() WHERE "+owner+" AND id=$3 AND status='streaming'", a.Tenant, a.User, id, text, summary)
		if e == nil && tag.RowsAffected() != 1 {
			return ErrConflict
		}
		return e
	})
}
func (s *Store) finish(ctx context.Context, a Actor, r pendingRun, o outcome) (m Message, title string, err error) {
	err = s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		var skills, suggestions any
		if o.Status != "blocked" && len(o.skills) > 0 {
			skills = o.skills
		}
		if o.Status == "complete" && len(o.suggestions) > 0 {
			suggestions = o.suggestions
		}
		tag, e := tx.Exec(ctx, `UPDATE tutorhub.lavie_messages SET skill_executions=$19,follow_up_suggestions=$20,status=$4,content=$5,reasoning_summary=NULLIF($6,''),finish_reason=$7,error_code=NULLIF($8,''),
 input_tokens=$9,cached_input_tokens=$10,output_tokens=$11,reasoning_tokens=$12,cost_micros_usd=$13,ttft_ms=$14,reserved_tokens=$15,reserved_cost_micros_usd=$16,images_in=$17,images_out=$18,
 reserved_images_out=0,tool_calls_count=(SELECT count(*) FROM tutorhub.lavie_tool_executions WHERE tenant_id=$1 AND owner_user_id=$2 AND message_id=$3),completed_at=now(),updated_at=now()
 WHERE `+owner+" AND id=$3 AND status='streaming'", a.Tenant, a.User, r.Assistant.ID, o.Status, o.Text, o.Summary, o.Reason, o.Code, o.Tokens.Input, o.Tokens.CachedInput, o.Tokens.Output, o.Tokens.Reasoning, o.Cost, o.TTFT, o.UnknownTokens, o.UnknownCost, o.ImagesIn, o.ImagesOut, skills, suggestions)
		if e != nil {
			return e
		}
		if tag.RowsAffected() == 1 {
			if o.Status == "complete" {
				if e = insertActions(ctx, tx, a, r.ThreadID, r.Assistant.ID, o.actions); e != nil {
					return e
				}
				if len(o.mistakes) > 0 && r.Request.Mode == "tutor" {
					if _, e = captureMistakes(ctx, tx, a, r.ThreadID, r.Assistant.ID, r.ClassID, o.mistakes); e != nil {
						return e
					}
				}
			}
			if e = storeCitations(ctx, tx, a, r, o); e != nil {
				return e
			}
			tag, e = tx.Exec(ctx, `UPDATE tutorhub.lavie_usage_daily SET reserved_tokens=reserved_tokens-$4+$5,reserved_cost_micros_usd=reserved_cost_micros_usd-$6+$7,
 input_tokens=input_tokens+$8,cached_input_tokens=cached_input_tokens+$9,output_tokens=output_tokens+$10,reasoning_tokens=reasoning_tokens+$11,cost_micros_usd=cost_micros_usd+$12,images_in=images_in+$13,updated_at=now()
 ,images_out=images_out+$14,reserved_images_out=reserved_images_out-CASE WHEN $15::boolean THEN 1 ELSE 0 END
 WHERE tenant_id=$1 AND user_id=$2 AND usage_date=$3::date`, a.Tenant, a.User, r.Assistant.CreatedAt.In(localDay).Format(time.DateOnly), r.Reserved, o.UnknownTokens, r.ReservedCost, o.UnknownCost, o.Tokens.Input, o.Tokens.CachedInput, o.Tokens.Output, o.Tokens.Reasoning, o.Cost, o.ImagesIn, o.ImagesOut, r.ImageGeneration != nil)
			if e != nil {
				return e
			}
			if tag.RowsAffected() != 1 {
				return ErrConflict
			}
			if o.Category != "" {
				_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_safety_events(id,tenant_id,user_id,thread_id,message_id,category,severity,action) VALUES($1,$2,$3,$4,$5,$6,'high','blocked')`, uuid.New(), a.Tenant, a.User, r.ThreadID, r.Assistant.ID, o.Category)
				if e != nil {
					return e
				}
			}
			if o.Title != "" {
				tag, e = tx.Exec(ctx, "UPDATE tutorhub.lavie_threads SET title=$4,version=version+1,updated_at=now() WHERE "+owner+" AND id=$3 AND title_source='auto' AND hidden_at IS NULL", a.Tenant, a.User, r.ThreadID, o.Title)
				if e != nil {
					return e
				}
				if tag.RowsAffected() == 1 {
					title = o.Title
				}
			}
		}
		m, e = messageAt(ctx, tx, a, r.ThreadID, r.Assistant.ID)
		return e
	})
	return
}
