// Tệp voice.go xử lý chuyển giọng nói thành văn bản (STT), đọc văn bản (TTS) và thiết lập phiên đàm thoại trực tiếp qua WebRTC.
package lavie

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

var ErrVoiceSessionActive = errors.New("Lavie voice session is active")

type ContentBlocked struct{ Support string }

func (*ContentBlocked) Error() string { return "Lavie content blocked" }

type StartVoiceInput struct {
	privatePayload
	Offer        string     `json:"sdp_offer"`
	Thread       *uuid.UUID `json:"thread_id"`
	ClientThread *uuid.UUID `json:"client_thread_id"`
	Class        *uuid.UUID `json:"class_id"`
	Mode         string     `json:"mode"`
	Voice        string     `json:"voice"`
	Locale       string     `json:"locale"`
}
type VoiceSession struct {
	privatePayload
	ID         uuid.UUID `json:"session_id"`
	Transport  string    `json:"transport"`
	Answer     string    `json:"sdp_answer"`
	Alias      string    `json:"model_alias"`
	Voice      string    `json:"voice"`
	Mode       string    `json:"mode"`
	Expires    time.Time `json:"expires_at"`
	MaxSeconds int       `json:"max_duration_seconds"`
}
type VoiceTurn struct {
	privatePayload
	Role string `json:"role"`
	Text string `json:"text"`
}
type CompleteVoiceInput struct {
	Status   string      `json:"status"`
	Duration *int        `json:"duration_seconds"`
	Turns    []VoiceTurn `json:"turns"`
}
type VoiceCompletion struct {
	Session  uuid.UUID  `json:"session_id"`
	Status   string     `json:"status"`
	Billed   int        `json:"billed_seconds"`
	Thread   *uuid.UUID `json:"thread_id,omitempty"`
	Messages []Message  `json:"messages"`
	Usage    Usage      `json:"usage"`
}

func (s *Service) WithVoiceProviders(t TranscribeProvider, p SpeechProvider, m VoiceSessionManager) *Service {
	s.transcriber, s.speech, s.voiceManager = t, p, m
	return s
}
func (s *Service) voiceScoped(ctx context.Context, a Actor, r target, fn func(context.Context, pgx.Tx, string) error) error {
	return s.scoped(ctx, a, r, func(ctx context.Context, tx pgx.Tx, role string) error {
		if err := s.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureLavieVoice); err != nil {
			return err
		}
		return fn(ctx, tx, role)
	})
}

// VoiceAccess runs before decoding a potentially large media body. Each mutation
// rechecks controls in the admission transaction.
func (s *Service) VoiceAccess(ctx context.Context, a Actor) error {
	return s.voiceScoped(ctx, a, target{}, func(context.Context, pgx.Tx, string) error { return nil })
}
func voiceLocale(v string) bool { return v == "" || v == "vi" || v == "en" }
func (s *Service) CreateVoice(ctx context.Context, a Actor, in StartVoiceInput) (VoiceSession, error) {
	var out VoiceSession
	if in.Voice == "" {
		in.Voice = "sage"
	}
	if !ValidVoiceSDP(in.Offer) || !ValidVoice(in.Voice) || !voiceLocale(in.Locale) || (in.Mode != "tutor" && in.Mode != "solve") {
		return out, ErrInvalid
	}
	if s.voiceManager == nil {
		return out, ErrUnavailable
	}
	if err := s.reconcileOwner(ctx, a); err != nil {
		return out, err
	}
	var row voiceHold
	var prompt ChatRequest
	err := s.voiceScoped(ctx, a, target{thread: in.Thread, clientThread: in.ClientThread, class: in.Class, runClass: true}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if err := budgetLock(ctx, tx); err != nil {
			return err
		}
		tid, classID, e := resolveVoiceThread(ctx, tx, a, in.Thread, in.ClientThread, in.Class)
		if e != nil {
			return e
		}
		var class Classroom
		if classID != nil {
			class, e = classroomAt(ctx, tx, a, role, *classID)
			if e != nil {
				return e
			}
		}
		lock, e := activeExam(ctx, tx, a, role)
		if e != nil {
			return e
		}
		hints, e := enforceClassPolicy(lock, class, in.Mode)
		if e != nil {
			return e
		}
		suppress := false
		if role == string(policy.OrganizationRoleStudent) {
			e = s.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureLavieStudentFullSolutions)
			if errors.Is(e, featurecontrol.ErrFeatureDisabled) {
				if in.Mode == "solve" {
					return ErrClassSolveDisabled
				}
				suppress = true
			} else if e != nil {
				return e
			}
		}
		var active bool
		// A terminal local session may still have a live media connection
		// while its close acknowledgement is being retried.
		if e = tx.QueryRow(ctx, "SELECT EXISTS(SELECT FROM tutorhub.lavie_voice_sessions WHERE "+owner+" AND (status='active' OR close_pending))", a.Tenant, a.User).Scan(&active); e != nil {
			return e
		}
		if active {
			return ErrVoiceSessionActive
		}
		locale := in.Locale
		if locale == "" {
			locale = a.Locale
		}
		prompt = ChatRequest{Role: role, Mode: in.Mode, Locale: locale, TenantID: a.Tenant.String(), UserID: a.User.String(), PrivateValues: a.PrivateValues, SuppressFullSolutions: suppress, ClassHintsOnly: hints}
		if class.Policy.CustomInstructions != nil {
			prompt.classGuidance = *class.Policy.CustomInstructions
		}
		row = voiceHold{ID: uuid.New(), Kind: "live", Mode: in.Mode, Voice: in.Voice, Thread: tid, ClientThread: in.ClientThread, Class: classID, Rate: s.cfg.VoiceMicrosPerMinute}
		return s.reserveVoice(ctx, tx, a, &row, 300)
	})
	if err != nil {
		return out, err
	}
	s.scheduleVoice(a, row.ID, row.Expires)
	providerCtx, stop := context.WithDeadline(ctx, row.Expires)
	created, err := s.voiceManager.CreateVoiceSession(providerCtx, VoiceSessionIssueRequest{OfferSDP: in.Offer, Voice: in.Voice, Policy: prompt})
	stop()
	cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 8*time.Second)
	defer cancel()
	if err != nil || !upstreamSessionID.MatchString(created.ProviderSessionID) || !ValidVoiceSDP(created.AnswerSDP) {
		if e := s.abortNegotiation(cleanup, a, row.ID, created.ProviderSessionID); e != nil {
			return out, e
		}
		s.unscheduleVoice(row.ID)
		return out, ErrUnavailable
	}
	// A concurrent expiry can win while the provider is negotiating. Never hand
	// out an answer unless its upstream ID has been durably attached.
	err = s.transaction(cleanup, func(ctx context.Context, tx pgx.Tx) error {
		tag, e := tx.Exec(ctx, "UPDATE tutorhub.lavie_voice_sessions SET upstream_session_id=$4,updated_at=now() WHERE "+owner+" AND id=$3 AND status='active' AND expires_at>clock_timestamp()", a.Tenant, a.User, row.ID, created.ProviderSessionID)
		if e == nil && tag.RowsAffected() != 1 {
			return ErrConflict
		}
		return e
	})
	if err != nil {
		// Preserve the ID for a later close even when the original deadline
		// settled the row before the provider returned the answer.
		if e := s.abortNegotiation(cleanup, a, row.ID, created.ProviderSessionID); e != nil {
			return out, e
		}
		return out, err
	}
	s.voiceMetric("live", "created", in.Mode, 0)
	return VoiceSession{ID: row.ID, Transport: created.Transport, Answer: created.AnswerSDP, Alias: "voice", Voice: in.Voice, Mode: in.Mode, Expires: row.Expires, MaxSeconds: row.Reserved}, nil
}
func resolveVoiceThread(ctx context.Context, tx pgx.Tx, a Actor, thread, client, class *uuid.UUID) (*uuid.UUID, *uuid.UUID, error) {
	if thread == nil && client == nil {
		return nil, class, nil
	}
	var tid uuid.UUID
	var linked *uuid.UUID
	var hidden bool
	err := tx.QueryRow(ctx, "SELECT id,class_id,hidden_at IS NOT NULL FROM tutorhub.lavie_threads WHERE "+owner+" AND (($3::uuid IS NOT NULL AND id=$3) OR ($3::uuid IS NULL AND client_thread_id=$4))", a.Tenant, a.User, thread, client).Scan(&tid, &linked, &hidden)
	if errors.Is(err, pgx.ErrNoRows) && thread == nil {
		return nil, class, nil
	}
	if err != nil {
		return nil, nil, err
	}
	if hidden {
		return nil, nil, ErrMissing
	}
	if class != nil && (linked == nil || *linked != *class) {
		return nil, nil, ErrConflict
	}
	return &tid, linked, nil
}
func (s *Service) CompleteVoice(ctx context.Context, a Actor, id uuid.UUID, in CompleteVoiceInput) (out VoiceCompletion, err error) {
	if (in.Status != "completed" && in.Status != "cancelled") || in.Duration == nil || *in.Duration < 0 || *in.Duration > 300 || len(in.Turns) > 40 {
		return out, ErrInvalid
	}
	for _, t := range in.Turns {
		if (t.Role != "user" && t.Role != "assistant") || len(t.Text) > 16000 || !validText(t.Text, 16000) {
			return out, ErrInvalid
		}
	}
	var row voiceHold
	var settled bool
	err = s.voiceScoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		var e error
		row, e = readVoiceHold(ctx, tx, a, id, true)
		if e != nil {
			return e
		}
		if row.Status == "active" {
			var received time.Time
			if e = tx.QueryRow(ctx, "SELECT clock_timestamp()").Scan(&received); e != nil {
				return e
			}
			if !received.Before(row.Expires) {
				e = expireVoice(ctx, tx, a, id)
			} else {
				if row.Upstream == "" {
					return ErrConflict
				}
				status := in.Status
				if len(in.Turns) > 0 {
					status = "finalizing"
				}
				actual := voiceElapsed(row, received, *in.Duration)
				e = settleVoice(ctx, tx, a, row, status, actual, voiceCost(row.Rate, billableVoiceSeconds(actual, row)))
			}
			if e != nil {
				return e
			}
			settled = true
			row, e = readVoiceHold(ctx, tx, a, id, false)
			if e != nil {
				return e
			}
		}
		if row.Status == "finalizing" {
			if len(in.Turns) == 0 {
				return ErrConflict
			}
			return nil
		}
		out, e = s.voiceReceipt(ctx, tx, a, role, row)
		return e
	})
	if err != nil {
		return
	}

	// The reservation and close intent are durable before any network call.
	// A timer or a restarted replica cannot charge a full lease during moderation.
	s.unscheduleVoice(id)
	if row.Pending {
		s.tryVoiceClose(ctx, a, id, row.Provider, row.Upstream)
	}
	if row.Status != "finalizing" {
		if settled {
			s.voiceMetric("live", row.Status, row.Mode, row.Actual)
		}
		return
	}
	defer func() {
		if err == nil {
			return
		}
		cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		// An unavailable moderator or a rejected append must never persist
		// the submitted turns. A simultaneous successful commit wins.
		_ = s.transaction(cleanup, func(ctx context.Context, tx pgx.Tx) error {
			_, e := tx.Exec(ctx, "UPDATE tutorhub.lavie_voice_sessions SET status='cancelled',updated_at=now() WHERE "+owner+" AND id=$3 AND status='finalizing'", a.Tenant, a.User, id)
			return e
		})
	}()

	scrub := newScrubber(a.PrivateValues)
	turns := make([]VoiceTurn, 0, len(in.Turns))
	category := ""
	for _, t := range in.Turns {
		t.Text = strings.TrimSpace(scrub.clean(t.Text))
		if !validText(t.Text, 16000) || len(t.Text) > 16000 {
			return out, ErrInvalid
		}
		verdict, e := s.check(ctx, t.Text, a.PrivateValues)
		if e != nil {
			return out, e
		}
		if verdict.Blocked {
			category = verdict.Category
			turns = []VoiceTurn{{Role: "assistant", Text: SupportMessage(a.Locale, category)}}
			break
		}
		turns = append(turns, t)
	}
	var appended bool
	err = s.voiceScoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, role string) error {
		// Chat appends and retention take this lock before locking any thread.
		if e := budgetLock(ctx, tx); e != nil {
			return e
		}
		var e error
		row, e = readVoiceHold(ctx, tx, a, id, true)
		if e != nil {
			return e
		}
		if row.Status == "finalizing" {
			if e = s.persistVoiceTurns(ctx, tx, a, role, &row, turns, category, row.Actual); e != nil {
				return e
			}
			row.Status = in.Status
			if category != "" {
				row.Status = "blocked"
			}
			_, e = tx.Exec(ctx, `UPDATE tutorhub.lavie_voice_sessions SET status=$4,thread_id=$5,message_ids=$6,
 user_message_id=$7,assistant_message_id=$8,updated_at=now() WHERE `+owner+" AND id=$3", a.Tenant, a.User, id, row.Status, row.Thread, row.Messages, row.UserMessage, row.AssistantMessage)
			if e != nil {
				return e
			}
			appended = true
		}
		out, e = s.voiceReceipt(ctx, tx, a, role, row)
		return e
	})
	if err == nil && appended {
		s.voiceMetric("live", out.Status, row.Mode, out.Billed)
	}
	return
}
func voiceElapsed(r voiceHold, at time.Time, reported int) int {
	return min(r.Reserved, max(0, reported, int(at.Sub(r.Created)/time.Second)))
}
func (s *Service) voiceReceipt(ctx context.Context, tx pgx.Tx, a Actor, role string, row voiceHold) (out VoiceCompletion, err error) {
	out = VoiceCompletion{Session: row.ID, Status: row.Status, Thread: row.Thread, Billed: row.Actual, Messages: []Message{}}
	if row.Thread != nil && len(row.Messages) > 0 {
		if _, err = threadAt(ctx, tx, a, *row.Thread, false); err != nil {
			return out, err
		}
		rows, e := tx.Query(ctx, "SELECT "+messageCols+` FROM unnest($4::uuid[]) WITH ORDINALITY saved(id,seq)
		 JOIN tutorhub.lavie_messages m ON m.id=saved.id AND m.tenant_id=$1 AND m.owner_user_id=$2 AND m.thread_id=$3
		 ORDER BY saved.seq`, a.Tenant, a.User, *row.Thread, row.Messages)
		if e != nil {
			return out, e
		}
		defer rows.Close()
		for rows.Next() {
			m, e := scanMessage(rows)
			if e != nil {
				return out, e
			}
			out.Messages = append(out.Messages, m)
		}
		if e = rows.Err(); e != nil {
			return out, e
		}
		if len(out.Messages) != len(row.Messages) {
			return out, ErrMissing
		}
	}
	out.Usage, err = s.daily(ctx, tx, a, time.Now())
	if err == nil {
		out.Usage.ActiveExamLock, err = activeExam(ctx, tx, a, role)
	}
	return
}
