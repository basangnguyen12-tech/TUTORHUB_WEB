//go:build integration

package lavie

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func testVoiceRollback(t *testing.T, ctx context.Context, tx pgx.Tx, tenant, user, msg uuid.UUID) {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "000070_lavie_voice.down.sql"))
	if err != nil {
		t.Fatal(err)
	}
	down := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(string(raw)), "BEGIN;"), "COMMIT;")
	args := pgx.NamedArgs{"tenant": tenant, "user": user, "msg": msg}
	for _, tc := range []struct{ name, setup string }{
		{"feature override", `INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES(@tenant,'lavie_voice',false,@user)`},
		{"quota override", `INSERT INTO tutorhub.tenant_quota_overrides(tenant_id,quota_key,limit_value,updated_by) VALUES(@tenant,'lavie_voice_minutes_per_member_per_day',1,@user)`},
		{"used seconds", `INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,audio_seconds) VALUES(@tenant,@user,current_date,1)`},
		{"held seconds", `INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,reserved_audio_seconds) VALUES(@tenant,@user,current_date,1)`},
		{"message duration", `UPDATE tutorhub.lavie_messages SET audio_seconds=1 WHERE id=@msg`},
		{"closed session", `INSERT INTO tutorhub.lavie_voice_sessions(tenant_id,owner_user_id,status,usage_date,max_duration_seconds,reserved_seconds,expires_at)
			VALUES(@tenant,@user,'cancelled',current_date,15,0,now())`},
	} {
		t.Run("restrict voice "+tc.name, func(t *testing.T) {
			sp, err := tx.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer sp.Rollback(ctx)
			if _, err := sp.Exec(ctx, tc.setup, args); err != nil {
				t.Fatal(err)
			}
			_, err = sp.Exec(ctx, down)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "23001" {
				t.Fatalf("expected restrict_violation, got %v", err)
			}
		})
	}
}

func testVoiceMaintenance(t *testing.T, ctx context.Context, tx pgx.Tx, tenant, user uuid.UUID, runtime, maintenance string) {
	t.Helper()
	sp, err := tx.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer sp.Rollback(ctx)
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := sp.Exec(ctx, q, args...); err != nil {
			t.Fatal(err)
		}
	}
	// Pin both reservations to yesterday so settlement on the current date
	// would immediately fail. The two holds have independent costs.
	live, stt := uuid.New(), uuid.New()
	exec("SET LOCAL ROLE " + runtime)
	exec(`INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,reserved_audio_seconds,reserved_cost_micros_usd)
		VALUES($1,$2,current_date-1,47,30100)`, tenant, user)
	exec(`INSERT INTO tutorhub.lavie_voice_sessions(id,tenant_id,owner_user_id,kind,status,usage_date,max_duration_seconds,
		reserved_seconds,reserved_cost_micros_usd,expires_at,retention_until,upstream_session_id)
		VALUES($1,$3,$4,'live','active',current_date-1,30,30,30000,now()-interval '1 hour',now()-interval '1 day','ls_fixture'),
		      ($2,$3,$4,'transcription','processing',current_date-1,17,17,100,now()-interval '1 hour',now()-interval '1 day','')`,
		live, stt, tenant, user)
	expire := func(owner, session uuid.UUID, want bool) {
		t.Helper()
		var processed bool
		err := sp.QueryRow(ctx, "SELECT tutorhub.expire_lavie_voice_session($1,$2,$3)", tenant, owner, session).Scan(&processed)
		if err != nil || processed != want {
			t.Fatalf("expire=%v, want=%v err=%v", processed, want, err)
		}
	}
	expire(uuid.New(), live, false)
	expire(user, live, true)
	expire(user, live, false)
	exec("RESET ROLE")
	purgeOne := func() {
		t.Helper()
		exec("SET LOCAL ROLE " + maintenance)
		var count int
		if err := sp.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&count); err != nil || count != 1 {
			t.Fatalf("maintenance count=%d err=%v", count, err)
		}
		exec("RESET ROLE")
	}
	purgeOne() // expires the abandoned transcription
	var settled bool
	if err := sp.QueryRow(ctx, `SELECT audio_seconds=47 AND reserved_audio_seconds=0 AND cost_micros_usd=30100 AND reserved_cost_micros_usd=0
		FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1 AND user_id=$2 AND usage_date=current_date-1`, tenant, user).Scan(&settled); err != nil || !settled {
		t.Fatalf("incorrect voice settlement on original day: %v", err)
	}
	purgeOne() // removes the terminal STT lease and keeps the outstanding close
	var retained bool
	if err := sp.QueryRow(ctx, `SELECT NOT EXISTS(SELECT FROM tutorhub.lavie_voice_sessions WHERE id=$1) AND
		EXISTS(SELECT FROM tutorhub.lavie_voice_sessions WHERE id=$2 AND status='expired' AND close_pending AND actual_seconds=30)`, stt, live).Scan(&retained); err != nil || !retained {
		t.Fatalf("voice retention or pending upstream close: %v", err)
	}
	exec("SET LOCAL ROLE " + runtime)
	exec("UPDATE tutorhub.lavie_voice_sessions SET close_pending=false WHERE id=$1", live)
	exec("RESET ROLE")
	purgeOne()
	if err := sp.QueryRow(ctx, "SELECT EXISTS(SELECT FROM tutorhub.lavie_voice_sessions WHERE id=$1)", live).Scan(&retained); err != nil || retained {
		t.Fatalf("closed voice session outlived retention: %v", err)
	}
	expired := uuid.New()
	exec(`INSERT INTO tutorhub.lavie_voice_sessions(id,tenant_id,owner_user_id,status,usage_date,max_duration_seconds,
		reserved_seconds,upstream_session_id,close_pending,expires_at,retention_until,completed_at)
		VALUES($1,$2,$3,'expired',current_date-31,15,0,'ls_unreachable',true,now()-interval '31 days',
			now()-interval '1 day',now()-interval '2 minutes')`, expired, tenant, user)
	purgeOne()
	if err := sp.QueryRow(ctx, "SELECT EXISTS(SELECT FROM tutorhub.lavie_voice_sessions WHERE id=$1)", expired).Scan(&retained); err != nil || retained {
		t.Fatalf("unreachable upstream extended retention indefinitely: %v", err)
	}
}
