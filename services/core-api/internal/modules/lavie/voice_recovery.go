package lavie

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// StartVoiceRecovery re-arms active deadlines after a restart. The scan also
// delivers closes committed independently by the retention login or another
// replica. Failed closes stay pending and can be retried idempotently.
func (s *Service) StartVoiceRecovery(parent context.Context) func() {
	ctx, cancel := context.WithCancel(parent)
	done := make(chan struct{})
	go func() {
		defer close(done)
		ticker := time.NewTicker(15 * time.Second)
		defer ticker.Stop()
		for ctx.Err() == nil {
			_ = s.scanVoice(ctx, nil)
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
	return func() {
		cancel()
		<-done
		s.mu.Lock()
		s.voiceStopped = true
		for _, t := range s.voiceTimers {
			t.Stop()
		}
		s.voiceTimers = nil
		s.mu.Unlock()
	}
}
func (s *Service) scheduleVoice(a Actor, id uuid.UUID, end time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.voiceStopped || s.voiceManager == nil {
		return
	}
	if s.voiceTimers == nil {
		s.voiceTimers = make(map[uuid.UUID]*time.Timer)
	}
	if s.voiceTimers[id] != nil {
		return
	}
	// Timer closures retain only IDs, never a principal/profile or media.
	actor := Actor{Tenant: a.Tenant, User: a.User}
	s.voiceTimers[id] = time.AfterFunc(max(0, time.Until(end)), func() {
		s.unscheduleVoice(id)
		ctx, stop := context.WithTimeout(context.Background(), 10*time.Second)
		defer stop()
		_ = s.reconcileOne(ctx, actor, id)
	})
}
func (s *Service) unscheduleVoice(id uuid.UUID) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if timer := s.voiceTimers[id]; timer != nil {
		timer.Stop()
		delete(s.voiceTimers, id)
	}
}
func (s *Service) reconcileOwner(ctx context.Context, a Actor) error { return s.scanVoice(ctx, &a) }

type recoveryRow struct {
	tenant, user, id uuid.UUID
	expires          time.Time
	status           string
	pending          bool
}

func (s *Service) scanVoice(ctx context.Context, a *Actor) error {
	var cursor uuid.UUID
	for {
		var batch []recoveryRow
		e := s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
			query := `SELECT tenant_id,owner_user_id,id,expires_at,status,close_pending FROM tutorhub.lavie_voice_sessions WHERE id>$1
    AND (status='active' OR (status='processing' AND expires_at<=clock_timestamp()) OR close_pending)`
			args := []any{cursor}
			if a != nil {
				query += " AND tenant_id=$2 AND owner_user_id=$3 AND (close_pending OR expires_at<=clock_timestamp())"
				args = append(args, a.Tenant, a.User)
			}
			rows, e := tx.Query(ctx, query+" ORDER BY id LIMIT 100", args...)
			if e != nil {
				return e
			}
			defer rows.Close()
			for rows.Next() {
				var r recoveryRow
				if e = rows.Scan(&r.tenant, &r.user, &r.id, &r.expires, &r.status, &r.pending); e != nil {
					return e
				}
				batch = append(batch, r)
			}
			return rows.Err()
		})
		if e != nil {
			return e
		}
		for _, r := range batch {
			actor := Actor{Tenant: r.tenant, User: r.user}
			if r.status == "active" && time.Now().Before(r.expires) {
				s.scheduleVoice(actor, r.id, r.expires)
				if !r.pending {
					cursor = r.id
					continue
				}
			}
			if e = s.reconcileOne(ctx, actor, r.id); e != nil {
				return e
			}
			cursor = r.id
		}
		if len(batch) < 100 {
			return nil
		}
	}
}
func (s *Service) reconcileOne(ctx context.Context, a Actor, id uuid.UUID) error {
	var provider, upstream, status, mode, kind string
	var pending, expired bool
	var actual int
	err := s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if e := tx.QueryRow(ctx, "SELECT tutorhub.expire_lavie_voice_session($1,$2,$3)", a.Tenant, a.User, id).Scan(&expired); e != nil {
			return e
		}
		return tx.QueryRow(ctx, "SELECT provider,upstream_session_id,close_pending,status,mode,actual_seconds,kind FROM tutorhub.lavie_voice_sessions WHERE "+owner+" AND id=$3", a.Tenant, a.User, id).Scan(&provider, &upstream, &pending, &status, &mode, &actual, &kind)
	})
	if err == pgx.ErrNoRows {
		return nil
	}
	if err != nil {
		return err
	}
	if expired {
		s.voiceMetric(kind, status, mode, actual)
	}
	if pending {
		s.tryVoiceClose(ctx, a, id, provider, upstream)
	}
	return nil
}
func (s *Service) closeUnbound(id string) error {
	ctx, stop := context.WithTimeout(context.Background(), 3*time.Second)
	defer stop()
	return s.voiceManager.CloseVoiceSession(ctx, id)
}
func (s *Service) tryVoiceClose(parent context.Context, a Actor, id uuid.UUID, provider, upstream string) {
	if upstream == "" || s.voiceManager == nil || s.cfg.Provider != provider {
		return
	}
	if e := s.closeUnbound(upstream); e != nil {
		return
	}
	ctx, stop := context.WithTimeout(context.WithoutCancel(parent), 3*time.Second)
	defer stop()
	_ = s.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		_, e := tx.Exec(ctx, "UPDATE tutorhub.lavie_voice_sessions SET close_pending=false,updated_at=now() WHERE "+owner+" AND id=$3 AND upstream_session_id=$4 AND close_pending", a.Tenant, a.User, id, upstream)
		return e
	})
}
