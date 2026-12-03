package lavie

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// After a process restart no request owns these streams. Keep any unresolved
// provider reservation and expose the last durable checkpoint as interrupted.
func expireAbandoned(ctx context.Context, tx pgx.Tx, a Actor, thread uuid.UUID) error {
	_, err := tx.Exec(ctx, `SELECT tutorhub.interrupt_stale_lavie_message(m.tenant_id,m.owner_user_id,m.thread_id,m.id)
 FROM tutorhub.lavie_messages m WHERE m.tenant_id=$1 AND m.owner_user_id=$2 AND m.thread_id=$3
 AND m.role='assistant' AND m.status='streaming'
 AND m.created_at < now() - CASE m.mode WHEN 'deep' THEN interval '9 minutes' ELSE interval '6 minutes' END`, a.Tenant, a.User, thread)
	return err
}

func (s *Store) replay(ctx context.Context, a Actor, r pendingRun, emit Emit) error {
	if err := emit("run.started", startPayload(r)); err != nil {
		return err
	}
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		var m Message
		var finish string
		var u TokenUsage
		var cost int64
		var bodies map[int]string
		err := s.scoped(ctx, a, target{thread: &r.ThreadID}, func(ctx context.Context, tx pgx.Tx, _ string) error {
			if _, e := threadAt(ctx, tx, a, r.ThreadID, false); e != nil {
				return e
			}
			e := expireAbandoned(ctx, tx, a, r.ThreadID)
			if e != nil {
				return e
			}
			m, e = messageAt(ctx, tx, a, r.ThreadID, r.Assistant.ID)
			if e != nil {
				return e
			}
			if m.Status == "streaming" {
				return nil
			}
			if len(m.Artifacts) > 0 {
				bodies, e = replayBodies(ctx, tx, a, r.ThreadID, m.ID)
				if e != nil {
					return e
				}
			}
			return tx.QueryRow(ctx, "SELECT coalesce(finish_reason,''),input_tokens,cached_input_tokens,output_tokens,reasoning_tokens,cost_micros_usd FROM tutorhub.lavie_messages WHERE "+owner+" AND id=$3", a.Tenant, a.User, m.ID).Scan(&finish, &u.Input, &u.CachedInput, &u.Output, &u.Reasoning, &cost)
		})
		if err != nil {
			return emitError(emit, "lavie_unavailable")
		}
		if m.Status != "streaming" {
			if e := replayOutput(m, bodies, emit); e != nil {
				if errors.Is(e, ErrUnavailable) {
					return emitError(emit, "lavie_unavailable")
				}
				return e
			}
			if m.Status == "failed" {
				return emitError(emit, "lavie_provider_error")
			}
			return emitComplete(emit, m, finish, u, cost)
		}
		select {
		case <-ctx.Done():
			return emitError(emit, "lavie_unavailable")
		case <-ticker.C:
		}
	}
}

// Read at most four sources in the same owner-scoped transaction as the
// terminal message. Release the connection before writing to a slow client.
func replayBodies(ctx context.Context, tx pgx.Tx, a Actor, thread, message uuid.UUID) (map[int]string, error) {
	rows, err := tx.Query(ctx, "SELECT message_offset,content FROM tutorhub.lavie_artifact_versions WHERE "+owner+
		" AND thread_id=$3 AND message_id=$4 AND message_offset IS NOT NULL ORDER BY message_offset LIMIT 4", a.Tenant, a.User, thread, message)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	bodies := make(map[int]string, 4)
	for rows.Next() {
		var offset int
		var content string
		if err := rows.Scan(&offset, &content); err != nil {
			return nil, err
		}
		bodies[offset] = content
	}
	return bodies, rows.Err()
}

// Reconstruct the durable transcript in document order. Only summaries linked
// to this assistant message may resolve a reference. Chunk sizes can differ
// from live generation while the concatenated bytes and digest stay identical.
func replayOutput(m Message, bodies map[int]string, emit Emit) error {
	textSeq := 0
	text := func(part string) error {
		if part == "" {
			return nil
		}
		textSeq++
		return emit("text.delta", map[string]any{"seq": textSeq, "text": part})
	}
	pos := 0
	// Explicit image runs and chat artifact runs have distinct output paths.
	for _, img := range m.GeneratedImages {
		ref := imageReference(img.ImageID)
		offset := img.MessageOffset
		if offset < pos || offset > len(m.Content) || !strings.HasPrefix(m.Content[offset:], ref) {
			return ErrUnavailable
		}
		if err := text(m.Content[pos:offset]); err != nil {
			return err
		}
		if err := imageStarted(emit, img.ImageID, img.AspectRatio); err != nil {
			return err
		}
		if err := emit("image.completed", img.ImageMetadata); err != nil {
			return err
		}
		if err := text(ref); err != nil {
			return err
		}
		pos = offset + len(ref)
	}
	for _, summary := range m.Artifacts {
		reference := "\n" + artifactToken(summary.Key, summary.Version) + "\n"
		if summary.MessageOffset == nil {
			return ErrUnavailable
		}
		offset := *summary.MessageOffset
		body, ok := bodies[offset]
		if !ok || offset < pos || offset > len(m.Content) || !strings.HasPrefix(m.Content[offset:], reference) {
			return ErrUnavailable
		}
		if err := text(m.Content[pos:offset]); err != nil {
			return err
		}
		if err := emitArtifactStarted(emit, summary); err != nil {
			return err
		}
		for seq := 1; body != ""; seq++ {
			chunk := utf8Prefix(body, 8192)
			if err := emit("artifact.delta", map[string]any{"artifact_id": summary.ArtifactID, "seq": seq, "text": chunk}); err != nil {
				return err
			}
			body = body[len(chunk):]
		}
		if err := emitArtifactCompleted(emit, summary); err != nil {
			return err
		}
		if err := text(reference); err != nil {
			return err
		}
		pos = offset + len(reference)
	}
	return text(m.Content[pos:])
}
