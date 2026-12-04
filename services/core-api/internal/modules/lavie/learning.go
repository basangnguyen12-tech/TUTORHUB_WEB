package lavie

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

var (
	ErrLearningVersion     = errors.New("stale learning version")
	ErrLearningLimit       = errors.New("learning collection full")
	ErrLearningBlocked     = errors.New("learning text blocked")
	ErrLearningUnavailable = errors.New("learning moderation unavailable")
)

func learningSubject(s string) bool {
	switch s {
	case "math", "physics", "chemistry", "biology", "literature", "english", "history", "geography", "informatics", "general":
		return true
	}
	return false
}

func learningRow(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrMissing
	}
	return err
}

// The preference row exists even for users who only save mistakes. Locking it
// serializes capacity checks without upgrading the shared membership lock.
func lockLearning(ctx context.Context, tx pgx.Tx, a Actor) error {
	if _, err := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_memory_preferences(tenant_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING`, a.Tenant, a.User); err != nil {
		return err
	}
	_, err := tx.Exec(ctx, `SELECT 1 FROM tutorhub.lavie_memory_preferences WHERE tenant_id=$1 AND user_id=$2 FOR UPDATE`, a.Tenant, a.User)
	return err
}

func (s *Service) moderateLearning(ctx context.Context, a Actor, text string) error {
	result, err := s.checkInput(ctx, text, a.PrivateValues, nil)
	if err != nil {
		return ErrLearningUnavailable
	}
	if result.Blocked {
		return ErrLearningBlocked
	}
	return nil
}

func learningText(a Actor, text string, limit int) (string, error) {
	if !validText(text, limit) {
		return "", ErrInvalid
	}
	text = strings.TrimSpace(newScrubber(a.PrivateValues).clean(text))
	if !validText(text, limit) {
		return "", ErrInvalid
	}
	return text, nil
}

// Check ownership before sending input to moderation. The mutation rechecks
// scope and version after the network call, in a separate transaction.
func (s *Service) learningAccess(ctx context.Context, a Actor, r target) error {
	return s.scoped(ctx, a, r, func(context.Context, pgx.Tx, string) error { return nil })
}

const liveLearning = owner + " AND hidden_at IS NULL AND retention_until>now()"
const hideLearning = "hidden_at=now(),retention_until=least(retention_until,now()+interval '30 days'),version=version+1,updated_at=now()"

type MemoryInput struct {
	Subject        string     `json:"subject"`
	Content        string     `json:"content"`
	SourceThreadID *uuid.UUID `json:"source_thread_id,omitempty"`
}

type MemoryPatch struct {
	Subject *string `json:"subject,omitempty"`
	Content *string `json:"content,omitempty"`
	Enabled *bool   `json:"enabled,omitempty"`
}

type Memory struct {
	MemoryInput
	ID        uuid.UUID `json:"id"`
	Enabled   bool      `json:"enabled"`
	Version   int64     `json:"version"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}

type MemoryList struct {
	Enabled bool     `json:"enabled"`
	Version int64    `json:"version"`
	Items   []Memory `json:"items"`
}

const memoryColumns = "id,subject,content,source_thread_id,enabled,version,created_at,updated_at"

func scanMemory(row pgx.Row) (v Memory, err error) {
	err = learningRow(row.Scan(&v.ID, &v.Subject, &v.Content, &v.SourceThreadID, &v.Enabled, &v.Version, &v.CreatedAt, &v.UpdatedAt))
	return
}

func readMemories(ctx context.Context, tx pgx.Tx, a Actor) (MemoryList, error) {
	out := MemoryList{Items: []Memory{}, Version: 1}
	err := tx.QueryRow(ctx, `SELECT enabled,version FROM tutorhub.lavie_memory_preferences WHERE tenant_id=$1 AND user_id=$2`, a.Tenant, a.User).Scan(&out.Enabled, &out.Version)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return out, err
	}
	rows, err := tx.Query(ctx, "SELECT "+memoryColumns+" FROM tutorhub.lavie_memories WHERE "+liveLearning+" ORDER BY updated_at DESC,id", a.Tenant, a.User)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		m, e := scanMemory(rows)
		if e != nil {
			return out, e
		}
		out.Items = append(out.Items, m)
	}
	return out, rows.Err()
}

func (s *Service) ListMemories(ctx context.Context, a Actor) (out MemoryList, err error) {
	err = s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var e error
		out, e = readMemories(ctx, tx, a)
		return e
	})
	return
}

func (s *Service) SetMemoryPreferences(ctx context.Context, a Actor, version int64, enabled bool) (out MemoryList, err error) {
	err = s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		if e := lockLearning(ctx, tx, a); e != nil {
			return e
		}
		tag, e := tx.Exec(ctx, `UPDATE tutorhub.lavie_memory_preferences SET enabled=$4,version=version+1,updated_at=now() WHERE tenant_id=$1 AND user_id=$2 AND version=$3`, a.Tenant, a.User, version, enabled)
		if e != nil {
			return e
		}
		if tag.RowsAffected() == 0 {
			return ErrLearningVersion
		}
		out, e = readMemories(ctx, tx, a)
		return e
	})
	return
}

func (s *Service) CreateMemory(ctx context.Context, a Actor, in MemoryInput) (out Memory, err error) {
	if !learningSubject(in.Subject) {
		return out, ErrInvalid
	}
	r := target{thread: in.SourceThreadID}
	if err = s.learningAccess(ctx, a, r); err != nil {
		return
	}
	if in.Content, err = learningText(a, in.Content, 280); err != nil {
		return
	}
	if err = s.moderateLearning(ctx, a, in.Content); err != nil {
		return
	}
	err = s.scoped(ctx, a, r, func(ctx context.Context, tx pgx.Tx, _ string) error {
		if e := lockLearning(ctx, tx, a); e != nil {
			return e
		}
		var full bool
		if e := tx.QueryRow(ctx, "SELECT count(*)>=50 FROM tutorhub.lavie_memories WHERE "+owner+" AND hidden_at IS NULL", a.Tenant, a.User).Scan(&full); e != nil {
			return e
		}
		if full {
			return ErrLearningLimit
		}
		var e error
		out, e = scanMemory(tx.QueryRow(ctx, `INSERT INTO tutorhub.lavie_memories(tenant_id,owner_user_id,subject,content,source_thread_id) VALUES($1,$2,$3,$4,$5) RETURNING `+memoryColumns, a.Tenant, a.User, in.Subject, in.Content, in.SourceThreadID))
		return e
	})
	return
}

func (s *Service) UpdateMemory(ctx context.Context, a Actor, id uuid.UUID, version int64, in MemoryPatch) (out Memory, err error) {
	if (in.Subject != nil && !learningSubject(*in.Subject)) || (in.Subject == nil && in.Content == nil && in.Enabled == nil) {
		return out, ErrInvalid
	}
	if in.Content != nil {
		if err = s.learningAccess(ctx, a, target{memory: &id}); err != nil {
			return
		}
		text, e := learningText(a, *in.Content, 280)
		if e != nil {
			return out, e
		}
		if e = s.moderateLearning(ctx, a, text); e != nil {
			return out, e
		}
		in.Content = &text
	}
	err = s.scoped(ctx, a, target{memory: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		var current int64
		if e := tx.QueryRow(ctx, "SELECT version FROM tutorhub.lavie_memories WHERE "+liveLearning+" AND id=$3 FOR UPDATE", a.Tenant, a.User, id).Scan(&current); e != nil {
			return learningRow(e)
		}
		if current != version {
			return ErrLearningVersion
		}
		var e error
		out, e = scanMemory(tx.QueryRow(ctx, `UPDATE tutorhub.lavie_memories SET subject=coalesce($4,subject),content=coalesce($5,content),enabled=coalesce($6,enabled),version=version+1,updated_at=now() WHERE `+owner+" AND id=$3 RETURNING "+memoryColumns, a.Tenant, a.User, id, in.Subject, in.Content, in.Enabled))
		return e
	})
	return
}

func (s *Service) DeleteMemory(ctx context.Context, a Actor, id uuid.UUID) error {
	return s.scoped(ctx, a, target{memory: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		tag, e := tx.Exec(ctx, "UPDATE tutorhub.lavie_memories SET "+hideLearning+" WHERE "+liveLearning+" AND id=$3", a.Tenant, a.User, id)
		if e == nil && tag.RowsAffected() == 0 {
			return ErrMissing
		}
		return e
	})
}

func (s *Service) ClearMemories(ctx context.Context, a Actor) (count int64, err error) {
	err = s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		if e := lockLearning(ctx, tx, a); e != nil {
			return e
		}
		tag, e := tx.Exec(ctx, "UPDATE tutorhub.lavie_memories SET "+hideLearning+" WHERE "+owner+" AND hidden_at IS NULL", a.Tenant, a.User)
		count = tag.RowsAffected()
		return e
	})
	return
}

func loadLearningMemory(ctx context.Context, tx pgx.Tx, a Actor) (string, error) {
	rows, err := tx.Query(ctx, `SELECT subject,content FROM tutorhub.lavie_memories WHERE `+liveLearning+` AND enabled
 AND EXISTS(SELECT FROM tutorhub.lavie_memory_preferences WHERE tenant_id=$1 AND user_id=$2 AND enabled)
 ORDER BY updated_at DESC,id LIMIT 50`, a.Tenant, a.User)
	if err != nil {
		return "", err
	}
	defer rows.Close()
	scrub := newScrubber(a.PrivateValues)
	var b strings.Builder
	for rows.Next() {
		var subject, content string
		if err = rows.Scan(&subject, &content); err != nil {
			return "", err
		}
		line := subject + ": " + scrub.clean(content) + "\n"
		if b.Len()+len(line) <= 2000 {
			b.WriteString(line)
		}
	}
	return strings.TrimSpace(b.String()), rows.Err()
}
