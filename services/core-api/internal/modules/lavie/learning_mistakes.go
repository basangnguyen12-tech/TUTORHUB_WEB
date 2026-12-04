package lavie

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type MistakeInput struct {
	Subject         string     `json:"subject"`
	Topic           string     `json:"topic"`
	PromptSummary   string     `json:"prompt_summary"`
	MistakeSummary  string     `json:"mistake_summary"`
	CorrectionHint  string     `json:"correction_hint"`
	SourceThreadID  *uuid.UUID `json:"source_thread_id,omitempty"`
	SourceMessageID *uuid.UUID `json:"source_message_id,omitempty"`
}

type Mistake struct {
	MistakeInput
	ID             uuid.UUID  `json:"id"`
	ClassID        *uuid.UUID `json:"class_id,omitempty"`
	MasteryLevel   int        `json:"mastery_level"`
	ReviewCount    int        `json:"review_count"`
	LastReviewedAt *time.Time `json:"last_reviewed_at,omitempty"`
	NextReviewAt   time.Time  `json:"next_review_at"`
	Archived       bool       `json:"archived"`
	Version        int64      `json:"version"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

type MistakeFilter struct {
	Subject, Cursor   string
	DueOnly, Archived bool
	Limit             int
}

type MistakePage struct {
	Items      []Mistake `json:"items"`
	DueCount   int       `json:"due_count"`
	NextCursor string    `json:"next_cursor,omitempty"`
}

const mistakeColumns = `id,subject,topic,prompt_summary,mistake_summary,correction_hint,source_thread_id,source_message_id,class_id,
 mastery_level,review_count,last_reviewed_at,next_review_at,(archived_at IS NOT NULL) AS archived,version,created_at,updated_at`
const capturedMistakesSQL = `(SELECT jsonb_agg(jsonb_strip_nulls(to_jsonb(item)) ORDER BY item.created_at,item.id)
 FROM (SELECT ` + mistakeColumns + ` FROM tutorhub.lavie_mistakes n
 WHERE m.status='complete' AND m.role='assistant' AND m.mode='tutor' AND n.auto_captured
 AND n.tenant_id=m.tenant_id AND n.owner_user_id=m.owner_user_id AND n.source_thread_id=m.thread_id AND n.source_message_id=m.id
 AND n.hidden_at IS NULL AND n.retention_until>now() ORDER BY n.created_at,n.id LIMIT 2) item)`

func scanMistake(row pgx.Row) (v Mistake, err error) {
	err = row.Scan(&v.ID, &v.Subject, &v.Topic, &v.PromptSummary, &v.MistakeSummary, &v.CorrectionHint, &v.SourceThreadID, &v.SourceMessageID, &v.ClassID,
		&v.MasteryLevel, &v.ReviewCount, &v.LastReviewedAt, &v.NextReviewAt, &v.Archived, &v.Version, &v.CreatedAt, &v.UpdatedAt)
	return
}

func (s *Service) cleanMistake(ctx context.Context, a Actor, in MistakeInput) (MistakeInput, error) {
	if !learningSubject(in.Subject) {
		return in, ErrInvalid
	}
	fields := []*string{&in.Topic, &in.PromptSummary, &in.MistakeSummary, &in.CorrectionHint}
	parts := make([]string, 0, len(fields))
	for i, p := range fields {
		limit := 600
		if i == 0 {
			limit = 160
		}
		text, err := learningText(a, *p, limit)
		if err != nil {
			return in, err
		}
		*p = text
		parts = append(parts, text)
	}
	return in, s.moderateLearning(ctx, a, strings.Join(parts, "\n"))
}

func insertMistake(ctx context.Context, tx pgx.Tx, a Actor, in MistakeInput, classID *uuid.UUID, auto bool) (Mistake, error) {
	return scanMistake(tx.QueryRow(ctx, `INSERT INTO tutorhub.lavie_mistakes
 (tenant_id,owner_user_id,source_thread_id,source_message_id,class_id,subject,topic,prompt_summary,mistake_summary,correction_hint,auto_captured)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT(tenant_id,source_message_id,topic) DO NOTHING RETURNING `+mistakeColumns,
		a.Tenant, a.User, in.SourceThreadID, in.SourceMessageID, classID, in.Subject, in.Topic, in.PromptSummary, in.MistakeSummary, in.CorrectionHint, auto))
}

// Called only during settlement of a moderated tutor answer. Never let the
// provider choose the source or class. A full notebook does not fail the run.
func captureMistakes(ctx context.Context, tx pgx.Tx, a Actor, threadID, messageID uuid.UUID, classID *uuid.UUID, items []MistakeInput) ([]Mistake, error) {
	if len(items) == 0 {
		return nil, nil
	}
	if err := lockLearning(ctx, tx, a); err != nil {
		return nil, err
	}
	var remaining int
	err := tx.QueryRow(ctx, `SELECT least(200-count(*) FILTER(WHERE hidden_at IS NULL),
 2-count(*) FILTER(WHERE auto_captured AND source_message_id=$3)) FROM tutorhub.lavie_mistakes WHERE `+owner, a.Tenant, a.User, messageID).Scan(&remaining)
	if err != nil {
		return nil, err
	}
	var out []Mistake
	for _, in := range items {
		if len(out) >= remaining {
			break
		}
		in.SourceThreadID = &threadID
		in.SourceMessageID = &messageID
		v, e := insertMistake(ctx, tx, a, in, classID, true)
		if errors.Is(e, pgx.ErrNoRows) {
			continue
		}
		if e != nil {
			return nil, e
		}
		out = append(out, v)
	}
	return out, nil
}

func (s *Service) CreateMistake(ctx context.Context, a Actor, in MistakeInput) (out Mistake, err error) {
	if in.SourceThreadID != nil && in.SourceMessageID == nil {
		return out, ErrInvalid
	}
	r := target{thread: in.SourceThreadID, message: in.SourceMessageID}
	if err = s.learningAccess(ctx, a, r); err != nil {
		return
	}
	if in, err = s.cleanMistake(ctx, a, in); err != nil {
		return
	}
	err = s.scoped(ctx, a, r, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var classID *uuid.UUID
		if in.SourceMessageID != nil {
			e := tx.QueryRow(ctx, `SELECT t.id,t.class_id FROM tutorhub.lavie_threads t JOIN tutorhub.lavie_messages m
 ON m.tenant_id=t.tenant_id AND m.owner_user_id=t.owner_user_id AND m.thread_id=t.id
 WHERE m.tenant_id=$1 AND m.owner_user_id=$2 AND m.id=$3 AND t.hidden_at IS NULL
 AND m.role='assistant' AND m.mode='tutor' AND m.status='complete' FOR SHARE OF t,m`, a.Tenant, a.User, in.SourceMessageID).Scan(&in.SourceThreadID, &classID)
			if e != nil {
				return learningRow(e)
			}
		}
		if e := lockLearning(ctx, tx, a); e != nil {
			return e
		}
		var full bool
		if e := tx.QueryRow(ctx, "SELECT count(*)>=200 FROM tutorhub.lavie_mistakes WHERE "+owner+" AND hidden_at IS NULL", a.Tenant, a.User).Scan(&full); e != nil {
			return e
		}
		if full {
			return ErrLearningLimit
		}
		var e error
		out, e = insertMistake(ctx, tx, a, in, classID, false)
		if errors.Is(e, pgx.ErrNoRows) {
			return ErrConflict
		}
		return e
	})
	return
}

const dueToday = `next_review_at < (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`

func (s *Service) ListMistakes(ctx context.Context, a Actor, f MistakeFilter) (out MistakePage, err error) {
	if f.Limit == 0 {
		f.Limit = 20
	}
	if f.Limit < 1 || f.Limit > 100 || len(f.Cursor) > 512 || f.Subject != "" && !learningSubject(f.Subject) {
		return out, ErrInvalid
	}
	var c pageCursor
	if f.Cursor != "" {
		b, e := base64.RawURLEncoding.DecodeString(f.Cursor)
		if e != nil || json.Unmarshal(b, &c) != nil || c.ID == uuid.Nil || c.Last.IsZero() {
			return out, ErrInvalid
		}
	}
	out.Items = []Mistake{}
	err = s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		const filter = " FROM tutorhub.lavie_mistakes WHERE " + liveLearning + " AND ($3='' OR subject=$3)"
		if e := tx.QueryRow(ctx, "SELECT count(*)"+filter+" AND archived_at IS NULL AND "+dueToday, a.Tenant, a.User, f.Subject).Scan(&out.DueCount); e != nil {
			return e
		}
		rows, e := tx.Query(ctx, "SELECT "+mistakeColumns+filter+" AND (archived_at IS NOT NULL)=$4 AND (NOT $5 OR ("+dueToday+` AND archived_at IS NULL))
 AND ($6 OR (next_review_at,id)>($7,$8)) ORDER BY next_review_at,id LIMIT $9`, a.Tenant, a.User, f.Subject, f.Archived, f.DueOnly, f.Cursor == "", c.Last, c.ID, f.Limit+1)
		if e != nil {
			return e
		}
		defer rows.Close()
		for rows.Next() {
			v, e := scanMistake(rows)
			if e != nil {
				return e
			}
			out.Items = append(out.Items, v)
		}
		if e = rows.Err(); e != nil {
			return e
		}
		if len(out.Items) > f.Limit {
			out.Items = out.Items[:f.Limit]
			last := out.Items[f.Limit-1]
			b, e := json.Marshal(pageCursor{Last: last.NextReviewAt, ID: last.ID})
			if e != nil {
				return e
			}
			out.NextCursor = base64.RawURLEncoding.EncodeToString(b)
		}
		return nil
	})
	return
}

func (s *Service) ReviewMistake(ctx context.Context, a Actor, id uuid.UUID, outcome string) (out Mistake, err error) {
	if outcome != "again" && outcome != "good" && outcome != "mastered" {
		return out, ErrInvalid
	}
	err = s.scoped(ctx, a, target{mistake: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var e error
		out, e = scanMistake(tx.QueryRow(ctx, `UPDATE tutorhub.lavie_mistakes SET
 mastery_level=CASE $4::text WHEN 'again' THEN greatest(0,mastery_level-1) WHEN 'good' THEN least(3,mastery_level+1) ELSE 3 END,
 next_review_at=now()+make_interval(days=>CASE $4::text WHEN 'again' THEN 1 WHEN 'mastered' THEN 21
 ELSE CASE mastery_level WHEN 0 THEN 1 WHEN 1 THEN 3 ELSE 7 END END),
 last_reviewed_at=now(),review_count=review_count+1,version=version+1,updated_at=now()
 WHERE `+liveLearning+" AND id=$3 RETURNING "+mistakeColumns, a.Tenant, a.User, id, outcome))
		return learningRow(e)
	})
	return
}

func (s *Service) ArchiveMistake(ctx context.Context, a Actor, id uuid.UUID, version int64, archived bool) (out Mistake, err error) {
	err = s.scoped(ctx, a, target{mistake: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var current int64
		if e := tx.QueryRow(ctx, "SELECT version FROM tutorhub.lavie_mistakes WHERE "+liveLearning+" AND id=$3 FOR UPDATE", a.Tenant, a.User, id).Scan(&current); e != nil {
			return learningRow(e)
		}
		if current != version {
			return ErrLearningVersion
		}
		var e error
		out, e = scanMistake(tx.QueryRow(ctx, `UPDATE tutorhub.lavie_mistakes SET archived_at=CASE WHEN $4 THEN now() END,version=version+1,updated_at=now()
 WHERE `+owner+" AND id=$3 RETURNING "+mistakeColumns, a.Tenant, a.User, id, archived))
		return e
	})
	return
}

func (s *Service) DeleteMistake(ctx context.Context, a Actor, id uuid.UUID) error {
	return s.scoped(ctx, a, target{mistake: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		tag, e := tx.Exec(ctx, "UPDATE tutorhub.lavie_mistakes SET "+hideLearning+" WHERE "+liveLearning+" AND id=$3", a.Tenant, a.User, id)
		if e == nil && tag.RowsAffected() == 0 {
			return ErrMissing
		}
		return e
	})
}
