package lavie

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type ArtifactVersionSummary struct {
	ArtifactID    uuid.UUID `json:"artifact_id"`
	MessageID     uuid.UUID `json:"message_id"`
	MessageOffset *int      `json:"message_offset,omitempty"`
	Key           string    `json:"key"`
	Type          string    `json:"type"`
	Title         string    `json:"title"`
	Language      string    `json:"language,omitempty"`
	Version       int       `json:"version"`
	Bytes         int       `json:"bytes"`
	SHA256        string    `json:"sha256"`
	Valid         bool      `json:"valid"`
	CreatedAt     time.Time `json:"created_at"`
}

type ArtifactVersion struct {
	ArtifactVersionSummary
	Content  string                   `json:"content"`
	Versions []ArtifactVersionSummary `json:"versions"`
}

type ThreadArtifact struct {
	ArtifactID    uuid.UUID                `json:"artifact_id"`
	Key           string                   `json:"key"`
	Type          string                   `json:"type"`
	Title         string                   `json:"title"`
	Language      string                   `json:"language,omitempty"`
	LatestVersion int                      `json:"latest_version"`
	Versions      []ArtifactVersionSummary `json:"versions"`
}

type ArtifactList struct {
	Items []ThreadArtifact `json:"items"`
}

type artifactLockKey struct {
	tenant uuid.UUID
	thread uuid.UUID
	key    string
}

type artifactKeyLock struct {
	ch   chan struct{}
	refs int
}

func (s *Store) acquireArtifactKey(ctx context.Context, tenant, thread uuid.UUID, key string) (func(), error) {
	k := artifactLockKey{tenant: tenant, thread: thread, key: key}
	s.artifactMu.Lock()
	if s.artifactKeys == nil {
		s.artifactKeys = make(map[artifactLockKey]*artifactKeyLock)
	}
	entry := s.artifactKeys[k]
	if entry == nil {
		entry = &artifactKeyLock{ch: make(chan struct{}, 1)}
		entry.ch <- struct{}{}
		s.artifactKeys[k] = entry
	}
	entry.refs++
	s.artifactMu.Unlock()

	decrement := func() {
		s.artifactMu.Lock()
		entry.refs--
		if entry.refs == 0 {
			delete(s.artifactKeys, k)
		}
		s.artifactMu.Unlock()
	}

	select {
	case <-entry.ch:
		var once sync.Once
		return func() {
			once.Do(func() {
				entry.ch <- struct{}{}
				decrement()
			})
		}, nil
	case <-ctx.Done():
		decrement()
		return nil, ctx.Err()
	}
}

// Serialize concurrent streams targeting the same (tenant, thread, key) in Go
// memory so no PostgreSQL connection sits idle in transaction across upstream
// LLM streaming, while committing identity, version, and checkpoint atomically.
type artifactDraft struct {
	ID              uuid.UUID
	Version         int
	store           *Store
	release         func()
	actor           Actor
	thread, message uuid.UUID
	header          artifactHeader
}

func (s *Store) beginArtifact(ctx context.Context, a Actor, thread, message uuid.UUID, h artifactHeader) (*artifactDraft, error) {
	if !validArtifactHeader(h) {
		return nil, ErrInvalid
	}
	// Two branches can open the same key. Let the lock wait for the other
	// provider stream, bounded by the caller's run deadline, not the CRUD timeout.
	release, err := s.acquireArtifactKey(ctx, a.Tenant, thread, h.Key)
	if err != nil {
		return nil, err
	}
	var existingID, existingOwner *uuid.UUID
	var latestVersion *int
	err = s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		var streamingOK bool
		if err := tx.QueryRow(ctx, `SELECT
			EXISTS (
				SELECT 1 FROM tutorhub.lavie_messages
				WHERE tenant_id=$1 AND owner_user_id=$2 AND thread_id=$3 AND id=$4
				  AND role='assistant' AND status='streaming'
			),
			ar.id,
			ar.owner_user_id,
			ar.latest_version
		FROM (SELECT 1) AS probe
		LEFT JOIN tutorhub.lavie_artifacts ar
			ON ar.tenant_id=$1 AND ar.thread_id=$3 AND ar.artifact_key=$5`,
			a.Tenant, a.User, thread, message, h.Key).Scan(&streamingOK, &existingID, &existingOwner, &latestVersion); err != nil {
			return err
		}
		if !streamingOK || (existingOwner != nil && *existingOwner != a.User) {
			return ErrConflict
		}
		return nil
	})
	if err != nil {
		release()
		return nil, err
	}
	d := &artifactDraft{
		ID:      uuid.New(),
		Version: 1,
		store:   s,
		release: release,
		actor:   a,
		thread:  thread,
		message: message,
		header:  h,
	}
	if existingID != nil && latestVersion != nil {
		d.ID = *existingID
		d.Version = *latestVersion + 1
	}
	return d, nil
}

func (d *artifactDraft) abort() {
	if d.release != nil {
		d.release()
	}
}

// The checked body and its message checkpoint become visible together.
func (d *artifactDraft) complete(ctx context.Context, content string, valid bool, messageText, summary string) error {
	defer d.abort()
	digest := sha256.Sum256([]byte(content))
	h := d.header
	reference := "\n" + artifactToken(h.Key, d.Version) + "\n"
	var offset *int
	if strings.HasSuffix(messageText, reference) {
		start := len(messageText) - len(reference)
		offset = &start
	}
	return d.store.transaction(context.WithoutCancel(ctx), func(ctx context.Context, tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `UPDATE tutorhub.lavie_messages SET content=$5,reasoning_summary=NULLIF($6,''),updated_at=now()
			WHERE tenant_id=$1 AND owner_user_id=$2 AND thread_id=$3 AND id=$4 AND status='streaming'`, d.actor.Tenant, d.actor.User, d.thread, d.message, messageText, summary)
		if err != nil {
			return err
		}
		if tag.RowsAffected() != 1 {
			return ErrConflict
		}
		var gotID uuid.UUID
		var gotVersion int
		err = tx.QueryRow(ctx, `INSERT INTO tutorhub.lavie_artifacts AS a
			(id,tenant_id,owner_user_id,thread_id,artifact_key,artifact_type,title,language,latest_version)
			VALUES ($1,$2,$3,$4,$5,$6,$7,NULLIF($8,''),1)
			ON CONFLICT (tenant_id,thread_id,artifact_key) DO UPDATE SET latest_version=a.latest_version+1,
				artifact_type=EXCLUDED.artifact_type,title=EXCLUDED.title,language=EXCLUDED.language,updated_at=clock_timestamp()
			WHERE a.owner_user_id=EXCLUDED.owner_user_id RETURNING id,latest_version`,
			d.ID, d.actor.Tenant, d.actor.User, d.thread, h.Key, h.Type, h.Title, h.Language).Scan(&gotID, &gotVersion)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrConflict
		}
		if err != nil {
			return err
		}
		if gotID != d.ID || gotVersion != d.Version {
			return ErrConflict
		}
		_, err = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_artifact_versions
			(tenant_id,owner_user_id,thread_id,message_id,artifact_id,version,artifact_type,title,language,content,content_bytes,sha256,valid,message_offset)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NULLIF($9,''),$10,$11,$12,$13,$14)`,
			d.actor.Tenant, d.actor.User, d.thread, d.message, d.ID, d.Version, h.Type, h.Title, h.Language, content, len(content), hex.EncodeToString(digest[:]), valid, offset)
		return err
	})
}

const versionSummaryJSON = `jsonb_build_object(
	'artifact_id',v.artifact_id,'message_id',v.message_id,'key',a.artifact_key,'type',v.artifact_type,
	'title',v.title,'language',v.language,'version',v.version,'bytes',v.content_bytes,'sha256',v.sha256,
	'valid',v.valid,'created_at',v.created_at,'message_offset',v.message_offset)`
const versionsWithKey = ` FROM tutorhub.lavie_artifact_versions v
	JOIN tutorhub.lavie_artifacts a ON (a.tenant_id,a.owner_user_id,a.thread_id,a.id)=(v.tenant_id,v.owner_user_id,v.thread_id,v.artifact_id) `
const visibleVersions = versionsWithKey + `JOIN tutorhub.lavie_messages m
	ON (m.tenant_id,m.owner_user_id,m.thread_id,m.id)=(v.tenant_id,v.owner_user_id,v.thread_id,v.message_id)
	WHERE v.tenant_id=$1 AND v.owner_user_id=$2 AND v.thread_id=$3 AND m.status<>'blocked' AND v.message_offset IS NOT NULL `

func (s *Store) ListThreadArtifacts(ctx context.Context, a Actor, thread uuid.UUID) (ArtifactList, error) {
	result := ArtifactList{Items: []ThreadArtifact{}}
	err := s.scoped(ctx, a, target{thread: &thread}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		rows, err := tx.Query(ctx, "SELECT "+versionSummaryJSON+visibleVersions+"ORDER BY a.created_at,a.id,v.version", a.Tenant, a.User, thread)
		if err != nil {
			return err
		}
		defer rows.Close()
		var current *ThreadArtifact
		for rows.Next() {
			var v ArtifactVersionSummary
			if err := rows.Scan(&v); err != nil {
				return err
			}
			if current == nil || current.ArtifactID != v.ArtifactID {
				result.Items = append(result.Items, ThreadArtifact{ArtifactID: v.ArtifactID, Key: v.Key})
				current = &result.Items[len(result.Items)-1]
			}
			current.Type, current.Title, current.Language, current.LatestVersion = v.Type, v.Title, v.Language, v.Version
			current.Versions = append(current.Versions, v)
		}
		return rows.Err()
	})
	return result, err
}

func (s *Store) GetArtifactVersion(ctx context.Context, a Actor, thread, id uuid.UUID, version int) (ArtifactVersion, error) {
	var out ArtifactVersion
	if version < 1 {
		return out, ErrInvalid
	}
	err := s.scoped(ctx, a, target{thread: &thread, artifact: &id}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		rows, err := tx.Query(ctx, "SELECT "+versionSummaryJSON+", CASE WHEN v.version=$5::bigint THEN v.content END"+visibleVersions+
			"AND v.artifact_id=$4 ORDER BY v.version", a.Tenant, a.User, thread, id, version)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var v ArtifactVersionSummary
			var content *string
			if err := rows.Scan(&v, &content); err != nil {
				return err
			}
			out.Versions = append(out.Versions, v)
			if content != nil {
				out.ArtifactVersionSummary = v
				out.Content = *content
			}
		}
		if err := rows.Err(); err != nil {
			return err
		}
		if out.Version == 0 {
			return ErrMissing
		}
		return nil
	})
	if err != nil {
		return ArtifactVersion{}, err
	}
	return out, nil
}

func (v ArtifactVersionSummary) token() string {
	return artifactToken(v.Key, v.Version)
}
