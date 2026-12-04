package lavie

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

var (
	ErrInvalid     = errors.New("invalid Lavie request")
	ErrMissing     = errors.New("Lavie resource not found")
	ErrConflict    = errors.New("Lavie conflict")
	ErrForbidden   = errors.New("Lavie permission denied")
	ErrUnavailable = errors.New("Lavie unavailable")
	ErrBudget      = errors.New("Lavie deployment budget exhausted")
)

type Actor struct {
	Tenant, User     uuid.UUID
	Locale           string
	PrivateValues    []string
	OrganizationRole string
}
type Thread struct {
	ClassID       *uuid.UUID `json:"class_id,omitempty"`
	ClassTitle    *string    `json:"class_title,omitempty"`
	ClassCode     *string    `json:"class_code,omitempty"`
	ID            uuid.UUID  `json:"id"`
	Title         string     `json:"title"`
	TitleSource   string     `json:"title_source"`
	DefaultMode   string     `json:"default_mode"`
	PinnedAt      *time.Time `json:"pinned_at"`
	Leaf          *uuid.UUID `json:"current_leaf_message_id"`
	LastMessageAt time.Time  `json:"last_message_at"`
	Version       int64      `json:"version"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}
type Message struct {
	SkillExecutions     []SkillExecution         `json:"skill_executions,omitempty"`
	ActionProposals     []ActionProposal         `json:"action_proposals,omitempty"`
	CapturedMistakes    []Mistake                `json:"captured_mistakes,omitempty"`
	FollowUpSuggestions []string                 `json:"follow_up_suggestions,omitempty"`
	GeneratedImages     []GeneratedImage         `json:"generated_images,omitempty"`
	ToolExecutions      []ToolExecution          `json:"tool_executions,omitempty"`
	AudioSeconds        int                      `json:"audio_seconds,omitempty"`
	Citations           []Citation               `json:"citations,omitempty"`
	ID                  uuid.UUID                `json:"id"`
	Parent              *uuid.UUID               `json:"parent_message_id"`
	Role                string                   `json:"role"`
	Status              string                   `json:"status"`
	Mode                string                   `json:"mode"`
	Content             string                   `json:"content"`
	Alias               string                   `json:"model_alias"`
	Reasoning           *string                  `json:"reasoning_summary,omitempty"`
	Rating              *int16                   `json:"feedback_rating,omitempty"`
	Reason              *string                  `json:"feedback_reason,omitempty"`
	CreatedAt           time.Time                `json:"created_at"`
	Siblings            []string                 `json:"sibling_ids"`
	Attachments         []Attachment             `json:"attachments,omitempty"`
	Artifacts           []ArtifactVersionSummary `json:"artifacts,omitempty"`
	Quote               *MessageQuote            `json:"quote,omitempty"`
}
type Detail struct {
	Thread   Thread    `json:"thread"`
	Messages []Message `json:"messages"`
}
type ThreadList struct {
	Items      []Thread `json:"items"`
	NextCursor *string  `json:"next_cursor"`
}
type Patch struct {
	Title  *string `json:"title"`
	Pinned *bool   `json:"pinned"`
	Mode   *string `json:"default_mode"`
}
type Limit struct {
	Used  int64 `json:"used"`
	Limit int64 `json:"limit"`
}
type Usage struct {
	ImagesOut      Limit     `json:"images_out"`
	VoiceSeconds   Limit     `json:"voice_seconds"`
	ActiveExamLock *ExamLock `json:"active_exam_lock,omitempty"`
	ImagesIn       int64     `json:"images_in"`
	Runs           Limit     `json:"runs"`
	Deep           Limit     `json:"deep_runs"`
	Reset          time.Time `json:"reset_at"`
}
type Store struct {
	db       featurecontrol.DBTX
	features featurecontrol.Enforcer
	quotas   featurecontrol.QuotaResolver
	timeout  time.Duration

	artifactMu   sync.Mutex
	artifactKeys map[artifactLockKey]*artifactKeyLock
}

func NewStore(db featurecontrol.DBTX, features featurecontrol.Enforcer, quotas featurecontrol.QuotaResolver, timeout time.Duration) *Store {
	return &Store{db: db, features: features, quotas: quotas, timeout: timeout}
}

func (s *Store) transaction(ctx context.Context, fn func(context.Context, pgx.Tx) error) error {
	ctx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if err = fn(ctx, tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

type target struct {
	proposal            *uuid.UUID
	decide              bool
	thread, message     *uuid.UUID
	class, clientThread *uuid.UUID
	runClass            bool
	includingHidden     bool
	attachments         []uuid.UUID
	artifact            *uuid.UUID
	image               *uuid.UUID
	memory, mistake     *uuid.UUID
}

func (s *Store) scoped(ctx context.Context, a Actor, resource target, fn func(context.Context, pgx.Tx, string) error) error {
	return s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if resource.proposal != nil {
			var visible bool
			if err := tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1"+visibleAction+")", a.Tenant, a.User, resource.proposal).Scan(&visible); err != nil {
				return err
			}
			if !visible {
				return ErrMissing
			}
		}
		// Domain writes take the exclusive tenant feature lock before any
		// row locks. Never upgrade a shared lock during confirmation.
		if resource.decide {
			if err := s.features.RequireFeature(ctx, tx, a.Tenant, featurecontrol.FeatureLavieAI); err != nil {
				return err
			}
		}
		var role string
		err := tx.QueryRow(ctx, `SELECT m.role FROM tutorhub.memberships m JOIN tutorhub.tenants t ON t.id=m.tenant_id
 WHERE m.tenant_id=$1 AND m.user_id=$2 AND m.status='active' AND t.status='active'
 AND ($3::uuid IS NULL OR EXISTS (
   SELECT 1 FROM tutorhub.lavie_threads th WHERE th.tenant_id=$1 AND th.owner_user_id=$2 AND th.id=$3 AND ($5 OR th.hidden_at IS NULL)))
 AND ($4::uuid IS NULL OR EXISTS (
   SELECT 1 FROM tutorhub.lavie_messages msg JOIN tutorhub.lavie_threads th ON th.id=msg.thread_id AND th.tenant_id=msg.tenant_id AND th.owner_user_id=msg.owner_user_id
   WHERE msg.tenant_id=$1 AND msg.owner_user_id=$2 AND msg.id=$4 AND ($3::uuid IS NULL OR msg.thread_id=$3) AND th.hidden_at IS NULL))
 AND ($6::uuid[] IS NULL OR cardinality($6::uuid[]) = (
   SELECT count(*) FROM tutorhub.lavie_attachments att
   WHERE att.tenant_id=$1 AND att.owner_user_id=$2 AND att.id=ANY($6::uuid[])))
 AND ($7::uuid IS NULL OR EXISTS (
   SELECT FROM tutorhub.lavie_artifacts ar WHERE ar.tenant_id=$1 AND ar.owner_user_id=$2 AND ar.thread_id=$3 AND ar.id=$7))
 AND ($8::uuid IS NULL OR EXISTS (SELECT FROM tutorhub.lavie_memories WHERE `+liveLearning+` AND id=$8))
 AND ($9::uuid IS NULL OR EXISTS (SELECT FROM tutorhub.lavie_mistakes WHERE `+liveLearning+` AND id=$9))
 FOR SHARE OF m`, a.Tenant, a.User, resource.thread, resource.message, resource.includingHidden, resource.attachments, resource.artifact, resource.memory, resource.mistake).Scan(&role)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrMissing
		}
		if err != nil {
			return err
		}
		switch policy.OrganizationRole(role) {
		case policy.OrganizationRoleStudent, policy.OrganizationRoleTeacher, policy.OrganizationRoleAdmin:
		default:
			return ErrForbidden
		}
		if err = concealClassTarget(ctx, tx, a, role, resource); err != nil {
			return err
		}
		if resource.image != nil {
			var visible bool
			if err = tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1"+readableImage+")", a.Tenant, a.User, resource.image).Scan(&visible); err != nil {
				return err
			}
			if !visible {
				return ErrMissing
			}
		}
		if !resource.decide {
			if err = s.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureLavieAI); err != nil {
				return err
			}
		}
		return fn(ctx, tx, role)
	})
}
func validMode(s string) bool { return s == "tutor" || s == "solve" || s == "deep" }
func validText(s string, max int) bool {
	return utf8.ValidString(s) && !strings.ContainsRune(s, 0) && strings.TrimSpace(s) != "" && utf8.RuneCountInString(s) <= max
}

const threadCols = `id,title,title_source,default_mode,pinned_at,current_leaf_message_id,last_message_at,version,created_at,updated_at,class_id,
 (SELECT c.title FROM tutorhub.classes c WHERE c.tenant_id=lavie_threads.tenant_id AND c.id=lavie_threads.class_id),
 (SELECT c.code FROM tutorhub.classes c WHERE c.tenant_id=lavie_threads.tenant_id AND c.id=lavie_threads.class_id)`
const owner = "tenant_id=$1 AND owner_user_id=$2"

func scanThread(row pgx.Row) (v Thread, err error) {
	err = row.Scan(&v.ID, &v.Title, &v.TitleSource, &v.DefaultMode, &v.PinnedAt, &v.Leaf, &v.LastMessageAt, &v.Version, &v.CreatedAt, &v.UpdatedAt, &v.ClassID, &v.ClassTitle, &v.ClassCode)
	return
}
func threadAt(ctx context.Context, tx pgx.Tx, a Actor, id uuid.UUID, lock bool) (Thread, error) {
	q := "SELECT " + threadCols + " FROM tutorhub.lavie_threads WHERE " + owner + " AND id=$3 AND hidden_at IS NULL"
	if lock {
		q += " FOR UPDATE"
	}
	return scanThread(tx.QueryRow(ctx, q, a.Tenant, a.User, id))
}

const messageCols = `m.id,m.parent_message_id,m.role,m.status,m.mode,m.content,m.model_alias,m.reasoning_summary,m.feedback_rating,m.feedback_reason,m.created_at,m.audio_seconds,
 ARRAY(SELECT b.id::text FROM tutorhub.lavie_messages b WHERE b.tenant_id=m.tenant_id AND b.thread_id=m.thread_id AND b.owner_user_id=m.owner_user_id AND b.parent_message_id IS NOT DISTINCT FROM m.parent_message_id ORDER BY b.created_at,b.id),
 CASE WHEN m.quoted_message_id IS NOT NULL THEN jsonb_build_object('conversation_id',m.quoted_conversation_id,'message_id',m.quoted_message_id,'kind',m.quoted_kind,'excerpt',m.quoted_excerpt) END,
 (SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',a.id,'kind',a.kind,'display_name',a.display_name,'media_type',a.media_type,'size_bytes',a.size_bytes,'width_px',a.width_px,'height_px',a.height_px,'page_count',a.page_count,'status',a.status,'version',a.version)) ORDER BY a.created_at,a.id)
 FROM tutorhub.lavie_attachments a WHERE a.tenant_id=m.tenant_id AND a.owner_user_id=m.owner_user_id AND a.thread_id=m.thread_id AND a.message_id=m.id AND a.kind<>'pdf_page_image' AND a.status='attached' AND a.retention_until>now()),
 (SELECT jsonb_agg(` + versionSummaryJSON + ` ORDER BY v.message_offset,v.created_at,v.id)` + versionsWithKey + `
 WHERE m.status<>'blocked' AND v.message_offset IS NOT NULL AND v.tenant_id=m.tenant_id AND v.owner_user_id=m.owner_user_id AND v.thread_id=m.thread_id AND v.message_id=m.id),
 (SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('file_id',c.file_id,'display_name',f.display_name,'page',c.page_number,'message_offset',c.message_offset)) ORDER BY c.message_offset,c.id)
  FROM tutorhub.lavie_message_citations c JOIN tutorhub.content_files f ON f.tenant_id=c.tenant_id AND f.class_id=c.class_id AND f.id=c.file_id
  JOIN tutorhub.lavie_threads ct ON ct.tenant_id=c.tenant_id AND ct.id=c.thread_id AND ct.owner_user_id=c.owner_user_id AND ct.class_id=c.class_id
  WHERE c.tenant_id=m.tenant_id AND c.owner_user_id=m.owner_user_id AND c.thread_id=m.thread_id AND c.message_id=m.id AND m.role='assistant' AND m.status IN ('complete','interrupted')
   AND f.owner_kind='class' AND f.status='ready' AND f.deleted_at IS NULL AND f.stored_media_type='application/pdf' AND c.page_number<=f.page_count),
 (SELECT jsonb_agg(jsonb_build_object('image_id',g.id,'aspect_ratio',g.aspect_ratio,'media_type',g.media_type,'width_px',g.width_px,'height_px',g.height_px,'size_bytes',g.size_bytes,'sha256',g.sha256,'ai_generated',g.ai_generated,'message_offset',g.message_offset) ORDER BY g.message_offset)
  FROM tutorhub.lavie_generated_images g WHERE g.tenant_id=m.tenant_id AND g.owner_user_id=m.owner_user_id AND g.thread_id=m.thread_id AND g.message_id=m.id
  AND m.status IN ('complete','interrupted') AND g.status='ready' AND g.message_offset IS NOT NULL AND g.retention_until>now()),
 (SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object('round',e.round,'call_id',e.call_id,'tool_name',e.tool_name,'code',e.code,'purpose',e.purpose,
  'status',e.status,'stdout_excerpt',e.stdout_excerpt,'stderr_excerpt',e.stderr_excerpt,'duration_ms',e.duration_ms)) ORDER BY e.round)
  FROM tutorhub.lavie_tool_executions e WHERE e.tenant_id=m.tenant_id AND e.owner_user_id=m.owner_user_id AND e.thread_id=m.thread_id AND e.message_id=m.id AND m.status<>'blocked'),m.skill_executions,m.follow_up_suggestions,` + actionProposalsSQL + `,` + capturedMistakesSQL

func scanMessage(row pgx.Row) (m Message, err error) {
	err = row.Scan(&m.ID, &m.Parent, &m.Role, &m.Status, &m.Mode, &m.Content, &m.Alias, &m.Reasoning, &m.Rating, &m.Reason, &m.CreatedAt, &m.AudioSeconds, &m.Siblings, &m.Quote, &m.Attachments, &m.Artifacts, &m.Citations, &m.GeneratedImages, &m.ToolExecutions, &m.SkillExecutions, &m.FollowUpSuggestions, &m.ActionProposals, &m.CapturedMistakes)
	return
}
func messageAt(ctx context.Context, tx pgx.Tx, a Actor, thread, id uuid.UUID) (Message, error) {
	return scanMessage(tx.QueryRow(ctx, "SELECT "+messageCols+` FROM tutorhub.lavie_messages m WHERE m.tenant_id=$1 AND m.owner_user_id=$2 AND m.thread_id=$3 AND m.id=$4`, a.Tenant, a.User, thread, id))
}
func pathTo(ctx context.Context, tx pgx.Tx, a Actor, thread uuid.UUID, leaf *uuid.UUID) ([]Message, error) {
	result := []Message{}
	if leaf == nil {
		return result, nil
	}
	rows, err := tx.Query(ctx, `WITH RECURSIVE path(id,parent,depth) AS (
 SELECT id,parent_message_id,1 FROM tutorhub.lavie_messages WHERE tenant_id=$1 AND owner_user_id=$2 AND thread_id=$3 AND id=$4
 UNION ALL SELECT m.id,m.parent_message_id,p.depth+1 FROM path p JOIN tutorhub.lavie_messages m ON m.id=p.parent
 WHERE m.tenant_id=$1 AND m.owner_user_id=$2 AND m.thread_id=$3 AND p.depth<500)
 SELECT `+messageCols+` FROM path p JOIN tutorhub.lavie_messages m ON m.id=p.id AND m.tenant_id=$1 AND m.owner_user_id=$2 AND m.thread_id=$3 ORDER BY p.depth DESC`, a.Tenant, a.User, thread, *leaf)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		m, e := scanMessage(rows)
		if e != nil {
			return nil, e
		}
		result = append(result, m)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	if len(result) == 0 {
		return nil, ErrMissing
	}
	if result[0].Parent != nil {
		return nil, ErrConflict
	}
	return result, nil
}

type pageCursor struct {
	Pinned *time.Time `json:"p"`
	Last   time.Time  `json:"l"`
	ID     uuid.UUID  `json:"i"`
}

func (s *Store) List(ctx context.Context, a Actor, q, cursor string, limit int) (ThreadList, error) {
	out := ThreadList{Items: []Thread{}}
	var c pageCursor
	if limit < 1 || limit > 100 || utf8.RuneCountInString(q) > 120 || strings.ContainsRune(q, 0) || len(cursor) > 512 {
		return out, ErrInvalid
	}
	if cursor != "" {
		b, err := base64.RawURLEncoding.DecodeString(cursor)
		if err != nil || json.Unmarshal(b, &c) != nil || c.ID == uuid.Nil || c.Last.IsZero() {
			return out, ErrInvalid
		}
	}
	err := s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		rows, err := tx.Query(ctx, "SELECT "+threadCols+" FROM tutorhub.lavie_threads WHERE "+owner+` AND hidden_at IS NULL AND strpos(lower(title), lower($3))>0
 AND ($4::boolean OR (coalesce(pinned_at,'-infinity'::timestamptz),last_message_at,id)<(coalesce($5::timestamptz,'-infinity'::timestamptz),$6,$7))
 ORDER BY pinned_at DESC NULLS LAST,last_message_at DESC,id DESC LIMIT $8`, a.Tenant, a.User, q, cursor == "", c.Pinned, c.Last, c.ID, limit+1)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			t, e := scanThread(rows)
			if e != nil {
				return e
			}
			out.Items = append(out.Items, t)
		}
		return rows.Err()
	})
	if len(out.Items) > limit {
		last := out.Items[limit-1]
		b, _ := json.Marshal(pageCursor{last.PinnedAt, last.LastMessageAt, last.ID})
		v := base64.RawURLEncoding.EncodeToString(b)
		out.NextCursor = &v
		out.Items = out.Items[:limit]
	}
	return out, err
}
func (s *Store) Detail(ctx context.Context, a Actor, id uuid.UUID) (d Detail, err error) {
	err = s.scoped(ctx, a, target{thread: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var e error
		d.Thread, e = threadAt(ctx, tx, a, id, false)
		if e != nil {
			return e
		}
		if e = expireAbandoned(ctx, tx, a, id); e != nil {
			return e
		}
		d.Messages, e = pathTo(ctx, tx, a, id, d.Thread.Leaf)
		return e
	})
	return
}
func (s *Store) Patch(ctx context.Context, a Actor, id uuid.UUID, version int64, p Patch) (t Thread, err error) {
	if p.Title == nil && p.Pinned == nil && p.Mode == nil || p.Title != nil && !validText(*p.Title, 60) || p.Mode != nil && !validMode(*p.Mode) {
		return t, ErrInvalid
	}
	err = s.scoped(ctx, a, target{thread: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		v, e := threadAt(ctx, tx, a, id, true)
		if e != nil {
			return e
		}
		if v.Version != version {
			return ErrConflict
		}
		t, e = scanThread(tx.QueryRow(ctx, `UPDATE tutorhub.lavie_threads SET title=coalesce($4,title),title_source=CASE WHEN $4::text IS NULL THEN title_source ELSE 'user' END,
 pinned_at=CASE $5::boolean WHEN true THEN coalesce(pinned_at,now()) WHEN false THEN NULL ELSE pinned_at END,
 default_mode=coalesce($6,default_mode),version=version+1,updated_at=now() WHERE `+owner+" AND id=$3 RETURNING "+threadCols, a.Tenant, a.User, id, p.Title, p.Pinned, p.Mode))
		return e
	})
	return
}
func (s *Store) Hide(ctx context.Context, a Actor, id uuid.UUID) error {
	return s.scoped(ctx, a, target{thread: &id, includingHidden: true}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var hidden *time.Time
		if err := tx.QueryRow(ctx, "SELECT hidden_at FROM tutorhub.lavie_threads WHERE "+owner+" AND id=$3 FOR UPDATE", a.Tenant, a.User, id).Scan(&hidden); err != nil {
			return err
		}
		if hidden != nil {
			return nil
		}
		_, err := tx.Exec(ctx, "UPDATE tutorhub.lavie_threads SET hidden_at=now(),retention_until=now()+interval '30 days',updated_at=now(),version=version+1 WHERE "+owner+" AND id=$3", a.Tenant, a.User, id)
		return err
	})
}
func (s *Store) Branch(ctx context.Context, a Actor, id, node uuid.UUID) (d Detail, err error) {
	err = s.scoped(ctx, a, target{thread: &id, message: &node}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		if _, e := threadAt(ctx, tx, a, id, true); e != nil {
			return e
		}
		var leaf uuid.UUID
		e := tx.QueryRow(ctx, `WITH RECURSIVE branch(id,created_at,depth) AS (
 SELECT id,created_at,1 FROM tutorhub.lavie_messages WHERE tenant_id=$1 AND owner_user_id=$2 AND thread_id=$3 AND id=$4
 UNION ALL SELECT m.id,m.created_at,b.depth+1 FROM branch b JOIN tutorhub.lavie_messages m ON m.parent_message_id=b.id WHERE m.tenant_id=$1 AND m.owner_user_id=$2 AND m.thread_id=$3 AND b.depth<500)
 SELECT id FROM branch b WHERE NOT EXISTS(SELECT 1 FROM tutorhub.lavie_messages m WHERE m.tenant_id=$1 AND m.owner_user_id=$2 AND m.thread_id=$3 AND m.parent_message_id=b.id)
 ORDER BY created_at DESC,id DESC LIMIT 1`, a.Tenant, a.User, id, node).Scan(&leaf)
		if e != nil {
			return e
		}
		d.Thread, e = scanThread(tx.QueryRow(ctx, "UPDATE tutorhub.lavie_threads SET current_leaf_message_id=$4,version=version+1,updated_at=now() WHERE "+owner+" AND id=$3 RETURNING "+threadCols, a.Tenant, a.User, id, leaf))
		if e != nil {
			return e
		}
		d.Messages, e = pathTo(ctx, tx, a, id, &leaf)
		return e
	})
	return
}

const ownAssistant = `m.tenant_id=$1 AND m.owner_user_id=$2 AND m.id=$3 AND m.role='assistant'
 AND EXISTS(SELECT 1 FROM tutorhub.lavie_threads t WHERE t.tenant_id=$1 AND t.owner_user_id=$2 AND t.id=m.thread_id AND t.hidden_at IS NULL)`

func (s *Store) Feedback(ctx context.Context, a Actor, id uuid.UUID, rating *int16, reason *string) error {
	if rating != nil && *rating != -1 && *rating != 1 || reason != nil && (utf8.RuneCountInString(*reason) > 240 || strings.ContainsRune(*reason, 0)) {
		return ErrInvalid
	}
	if rating == nil {
		reason = nil
	}
	return s.scoped(ctx, a, target{message: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		tag, e := tx.Exec(ctx, `UPDATE tutorhub.lavie_messages m SET feedback_rating=$4,feedback_reason=$5,feedback_at=CASE WHEN $4::smallint IS NULL THEN NULL ELSE now() END,updated_at=now() WHERE `+ownAssistant, a.Tenant, a.User, id, rating, reason)
		if e == nil && tag.RowsAffected() == 0 {
			return ErrMissing
		}
		return e
	})
}
func (s *Store) ownsAssistant(ctx context.Context, a Actor, id uuid.UUID) error {
	return s.scoped(ctx, a, target{message: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var exists bool
		return tx.QueryRow(ctx, "SELECT true FROM tutorhub.lavie_messages m WHERE "+ownAssistant, a.Tenant, a.User, id).Scan(&exists)
	})
}
