package lavie

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// After a process restart no request owns these streams. Keep any unresolved
// provider reservation and expose the last durable checkpoint as interrupted.
func expireAbandoned(ctx context.Context, tx pgx.Tx, a Actor, thread uuid.UUID) error {
	_, err := tx.Exec(ctx, "UPDATE tutorhub.lavie_messages SET status='interrupted',finish_reason='connection_lost',completed_at=now(),updated_at=now() WHERE "+owner+` AND thread_id=$3 AND status='streaming'
 AND created_at < now() - CASE mode WHEN 'deep' THEN interval '9 minutes' ELSE interval '6 minutes' END`, a.Tenant, a.User, thread)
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
			return tx.QueryRow(ctx, "SELECT coalesce(finish_reason,''),input_tokens,cached_input_tokens,output_tokens,reasoning_tokens,cost_micros_usd FROM tutorhub.lavie_messages WHERE "+owner+" AND id=$3", a.Tenant, a.User, m.ID).Scan(&finish, &u.Input, &u.CachedInput, &u.Output, &u.Reasoning, &cost)
		})
		if err != nil {
			return emitError(emit, "lavie_unavailable")
		}
		if m.Status != "streaming" {
			if m.Status == "failed" {
				return emitError(emit, "lavie_provider_error")
			}
			if m.Content != "" {
				if e := emit("text.delta", map[string]any{"text": m.Content, "seq": 1}); e != nil {
					return e
				}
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
