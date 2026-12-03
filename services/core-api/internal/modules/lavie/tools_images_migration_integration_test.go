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

func testToolsAndImagesMigration(t *testing.T, ctx context.Context, tx pgx.Tx, tenant, user, thread, msg uuid.UUID, runtime, maintenance string) {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "000071_lavie_tools_and_images.down.sql"))
	if err != nil {
		t.Fatal(err)
	}
	down := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(string(raw)), "BEGIN;"), "COMMIT;")
	args := pgx.NamedArgs{"tenant": tenant, "user": user, "thread": thread, "msg": msg}
	const insertImage = `INSERT INTO tutorhub.lavie_generated_images(tenant_id,owner_user_id,thread_id,message_id,aspect_ratio,
		width_px,height_px,size_bytes,sha256,storage_backend,inline_bytes,status)
		VALUES(@tenant,@user,@thread,@msg,'1:1',64,64,1,repeat('0',64),'inline_dev',decode('00','hex'),'ready')`
	for _, tc := range []struct{ name, setup string }{
		{"feature override", `INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES(@tenant,'lavie_image_generation',false,@user)`},
		{"quota override", `INSERT INTO tutorhub.tenant_quota_overrides(tenant_id,quota_key,limit_value,updated_by) VALUES(@tenant,'lavie_images_per_member_per_day',1,@user)`},
		{"used image", `INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,images_out) VALUES(@tenant,@user,current_date,1)`},
		{"held image", `INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,reserved_images_out) VALUES(@tenant,@user,current_date,1)`},
		{"message images", `UPDATE tutorhub.lavie_messages SET images_out=1 WHERE id=@msg`},
		{"message image hold", `UPDATE tutorhub.lavie_messages SET reserved_images_out=1 WHERE id=@msg`},
		{"message tool calls", `UPDATE tutorhub.lavie_messages SET tool_calls_count=1 WHERE id=@msg`},
		{"image receipt", insertImage},
		{"tool receipt", `INSERT INTO tutorhub.lavie_tool_executions(tenant_id,owner_user_id,thread_id,message_id,round,call_id,tool_name,code,status)
			VALUES(@tenant,@user,@thread,@msg,1,'call-1','run_python','print(1)','completed')`},
	} {
		t.Run("restrict tools and images "+tc.name, func(t *testing.T) {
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
				t.Fatalf("expected SQLSTATE 23001, got %v", err)
			}
		})
	}
	for _, method := range []string{"read", "maintenance"} {
		t.Run("abandoned image holds via "+method, func(t *testing.T) {
			testAbandonedImageHolds(t, ctx, tx, Actor{Tenant: tenant, User: user}, thread, runtime, maintenance, method)
		})
	}
	t.Run("image retention", func(t *testing.T) {
		sp, err := tx.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer sp.Rollback(ctx)
		exec := func(q string, params ...any) {
			t.Helper()
			if _, err := sp.Exec(ctx, q, params...); err != nil {
				t.Fatal(err)
			}
		}
		// Keep the parent live so the image deadline is independent of thread purge.
		exec("UPDATE tutorhub.lavie_threads SET retention_until=now()+interval '365 days' WHERE id=$1", thread)
		exec("SET LOCAL ROLE " + runtime)
		var image uuid.UUID
		var ninetyDays bool
		if err := sp.QueryRow(ctx, insertImage+" RETURNING id, retention_until=created_at+interval '90 days'", args).Scan(&image, &ninetyDays); err != nil || !ninetyDays {
			t.Fatalf("image retention default: %v", err)
		}
		purge := func(want int) {
			t.Helper()
			exec("RESET ROLE")
			exec("SET LOCAL ROLE " + maintenance)
			var count int
			if err := sp.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&count); err != nil || count != want {
				t.Fatalf("purged %d, want %d: %v", count, want, err)
			}
			exec("RESET ROLE")
		}
		purge(0)
		exec("UPDATE tutorhub.lavie_generated_images SET retention_until=now() WHERE id=$1", image)
		purge(1)
		var gone bool
		if err := sp.QueryRow(ctx, "SELECT NOT EXISTS(SELECT FROM tutorhub.lavie_generated_images WHERE id=$1)", image).Scan(&gone); err != nil || !gone {
			t.Fatalf("expired image still present: %v", err)
		}
		args["image"] = image
		exec("SET LOCAL ROLE " + runtime)
		exec(`INSERT INTO tutorhub.lavie_generated_images(id,tenant_id,owner_user_id,thread_id,message_id,aspect_ratio,width_px,height_px,
			size_bytes,sha256,storage_backend,object_key,status,created_at)
			VALUES(@image,@tenant,@user,@thread,@msg,'1:1',64,64,1,repeat('0',64),'b2',
			'lavie-images/' || @tenant::uuid::text || '/' || @image::uuid::text || '.png','pending',now()-interval '25 hours')`, args)
		purge(1)
		if err := sp.QueryRow(ctx, "SELECT NOT EXISTS(SELECT FROM tutorhub.lavie_generated_images WHERE id=$1)", image).Scan(&gone); err != nil || !gone {
			t.Fatalf("stale B2 upload intent still present: %v", err)
		}
	})
}

func testAbandonedImageHolds(t *testing.T, ctx context.Context, tx pgx.Tx, a Actor, thread uuid.UUID, runtime, maintenance, method string) {
	t.Helper()
	sp, err := tx.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer sp.Rollback(ctx)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := sp.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("SET LOCAL ROLE " + runtime)
	// The old messages started on Jan 1 UTC but all three reservations belong
	// to Jan 2 in Vietnam. A fourth, live reservation is on today's ledger.
	exec(`INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,reserved_images_out,reserved_cost_micros_usd)
          VALUES($1,$2,'2020-01-02',3,159000),($1,$2,(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,1,53000)`, a.Tenant, a.User)
	for _, state := range []string{"ready", "pending", "no proof", "active"} {
		message := uuid.New()
		exec(`INSERT INTO tutorhub.lavie_messages(id,tenant_id,owner_user_id,thread_id,role,status,mode,reserved_images_out,reserved_cost_micros_usd,created_at)
            VALUES($1,$2,$3,$4,'assistant','streaming','tutor',1,53000,CASE WHEN $5 THEN now() ELSE '2020-01-01 17:05Z'::timestamptz END)`, message, a.Tenant, a.User, thread, state == "active")
		if state == "ready" || state == "pending" {
			id := uuid.New()
			var version string
			if state == "ready" {
				version = "version-1"
			}
			exec(`INSERT INTO tutorhub.lavie_generated_images(id,tenant_id,owner_user_id,thread_id,message_id,aspect_ratio,width_px,height_px,size_bytes,
                sha256,storage_backend,object_key,storage_version_id,status)
                VALUES($1,$2,$3,$4,$5,'1:1',64,64,1,repeat('0',64),'b2',$6,NULLIF($7,''),$8)`, id, a.Tenant, a.User, thread, message,
				"lavie-images/"+a.Tenant.String()+"/"+id.String()+".png", version, state)
		}
	}
	// Each item consumes exactly one maintenance slot. The parent thread is
	// eligible for deletion, but its fourth, still active hold protects it.
	if method == "maintenance" {
		exec("RESET ROLE")
		exec("SET LOCAL ROLE " + maintenance)
		for i := 0; i < 3; i++ {
			var worked int
			if err := sp.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&worked); err != nil || worked != 1 {
				t.Fatalf("maintenance step %d, processed %d: %v", i, worked, err)
			}
		}
		exec("RESET ROLE")
		exec("SET LOCAL ROLE " + runtime)
	}
	for pass := 1; pass <= 2; pass++ {
		if err := expireAbandoned(ctx, sp, a, thread); err != nil {
			t.Fatal(err)
		}
		var charged, unresolved, active int
		err := sp.QueryRow(ctx, `SELECT
            count(*) FILTER(WHERE status='interrupted' AND finish_reason='connection_lost' AND reserved_images_out=0 AND images_out=1 AND reserved_cost_micros_usd=0 AND cost_micros_usd=53000),
            count(*) FILTER(WHERE status='interrupted' AND finish_reason='connection_lost' AND reserved_images_out=0 AND images_out=0 AND reserved_cost_micros_usd=53000 AND cost_micros_usd=0),
            count(*) FILTER(WHERE status='streaming' AND reserved_images_out=1 AND images_out=0 AND reserved_cost_micros_usd=53000 AND cost_micros_usd=0)
            FROM tutorhub.lavie_messages WHERE tenant_id=$1 AND owner_user_id=$2 AND thread_id=$3 AND role='assistant'`, a.Tenant, a.User, thread).Scan(&charged, &unresolved, &active)
		if err != nil || charged != 2 || unresolved != 1 || active != 1 {
			t.Fatalf("pass %d: charged=%d unresolved=%d active=%d: %v", pass, charged, unresolved, active, err)
		}
		var originalDay, today bool
		err = sp.QueryRow(ctx, `SELECT
            EXISTS(SELECT FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1 AND user_id=$2 AND usage_date='2020-01-02'
                AND images_out=2 AND reserved_images_out=0 AND cost_micros_usd=106000 AND reserved_cost_micros_usd=53000),
            EXISTS(SELECT FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1 AND user_id=$2 AND usage_date=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                AND images_out=0 AND reserved_images_out=1 AND cost_micros_usd=0 AND reserved_cost_micros_usd=53000)`, a.Tenant, a.User).Scan(&originalDay, &today)
		if err != nil || !originalDay || !today {
			t.Fatalf("pass %d: original ledger=%v current ledger=%v: %v", pass, originalDay, today, err)
		}
	}
}

func testBusyImageRecovery(t *testing.T, ctx context.Context, conn *pgx.Conn) {
	t.Helper()
	observer, err := pgx.ConnectConfig(ctx, conn.Config())
	if err != nil {
		t.Fatal(err)
	}
	defer observer.Close(context.Background())
	// A blocked query or cascading DELETE must fail this test rather than wait
	// for the lock holder, which is intentionally kept open until purge returns.
	if _, err = observer.Exec(ctx, "SET statement_timeout='2s'"); err != nil {
		t.Fatal(err)
	}
	tenant, user, thread, msg, image := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	args := pgx.NamedArgs{"tenant": tenant, "user": user, "thread": thread, "msg": msg, "image": image}
	seed := []string{
		`INSERT INTO tutorhub.tenants(id,slug,name) VALUES(@tenant,'rcv-' || @tenant::uuid::text,'Recovery test')`,
		`INSERT INTO tutorhub.users(id,email,display_name) VALUES(@user,@user::uuid::text || '@example.test','Member')`,
		`INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES(@tenant,@user,'student','active',now())`,
		`INSERT INTO tutorhub.lavie_threads(id,tenant_id,owner_user_id,retention_until) VALUES(@thread,@tenant,@user,now()-interval '1 day')`,
		`INSERT INTO tutorhub.lavie_messages(id,tenant_id,owner_user_id,thread_id,role,status,mode,reserved_images_out,reserved_cost_micros_usd,created_at)
          VALUES(@msg,@tenant,@user,@thread,'assistant','streaming','tutor',1,53000,'2020-01-01 17:05Z')`,
		`INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,reserved_images_out,reserved_cost_micros_usd)
          VALUES(@tenant,@user,'2020-01-02',1,53000)`,
		`INSERT INTO tutorhub.lavie_generated_images(id,tenant_id,owner_user_id,thread_id,message_id,aspect_ratio,width_px,height_px,size_bytes,
            sha256,storage_backend,object_key,status,created_at)
          VALUES(@image,@tenant,@user,@thread,@msg,'1:1',64,64,1,repeat('0',64),'b2',
            'lavie-images/' || @tenant::uuid::text || '/' || @image::uuid::text || '.png','pending',now()-interval '25 hours')`,
	}
	err = pgx.BeginFunc(ctx, conn, func(tx pgx.Tx) error {
		for _, q := range seed {
			if _, err := tx.Exec(ctx, q, args); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		for _, q := range []string{"DELETE FROM tutorhub.lavie_threads WHERE id=@thread", "DELETE FROM tutorhub.lavie_usage_daily WHERE tenant_id=@tenant", "DELETE FROM tutorhub.memberships WHERE tenant_id=@tenant", "DELETE FROM tutorhub.tenants WHERE id=@tenant", "DELETE FROM tutorhub.users WHERE id=@user"} {
			if _, err := conn.Exec(ctx, q, args); err != nil {
				t.Error(err)
			}
		}
	}()
	purge := func(t *testing.T, want int) {
		t.Helper()
		var count int
		if err := observer.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&count); err != nil || count != want {
			t.Fatalf("purge count=%d want=%d err=%v", count, want, err)
		}
	}
	for _, tc := range []struct{ name, lock string }{
		{"global budget", "SELECT pg_advisory_xact_lock(1279346249,1)"},
		{"assistant", "SELECT id FROM tutorhub.lavie_messages WHERE id=@msg FOR UPDATE"},
		{"daily ledger", "SELECT usage_date FROM tutorhub.lavie_usage_daily WHERE tenant_id=@tenant FOR UPDATE"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			tx, err := conn.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer tx.Rollback(context.Background())
			if _, err = tx.Exec(ctx, tc.lock, args); err != nil {
				t.Fatal(err)
			}
			purge(t, 0)
			var intact bool
			if err := observer.QueryRow(ctx, `SELECT EXISTS(SELECT FROM tutorhub.lavie_generated_images g
                JOIN tutorhub.lavie_messages m ON m.id=g.message_id WHERE g.id=$1 AND g.status='pending' AND m.status='streaming' AND m.reserved_images_out=1)`, image).Scan(&intact); err != nil || !intact {
				t.Fatalf("lost pending image evidence: %v", err)
			}
		})
	}
	purge(t, 1) // Only the hold, even when both the thread and pending object are expired.
	var settled bool
	if err := observer.QueryRow(ctx, `SELECT EXISTS(SELECT FROM tutorhub.lavie_generated_images g
        JOIN tutorhub.lavie_messages m ON m.id=g.message_id JOIN tutorhub.lavie_usage_daily u ON (u.tenant_id,u.user_id)=(m.tenant_id,m.owner_user_id)
        WHERE g.id=$1 AND m.status='interrupted' AND m.images_out=1 AND u.images_out=1 AND u.reserved_images_out=0 AND u.cost_micros_usd=53000 AND u.reserved_cost_micros_usd=0)`, image).Scan(&settled); err != nil || !settled {
		t.Fatalf("prior-day recovery missing: %v", err)
	}
	purge(t, 1) // Thread cascade now safely removes the evidence.
	var removed bool
	if err := observer.QueryRow(ctx, `SELECT NOT EXISTS(SELECT FROM tutorhub.lavie_generated_images WHERE id=$1) AND NOT EXISTS(SELECT FROM tutorhub.lavie_threads WHERE id=$2)`, image, thread).Scan(&removed); err != nil || !removed {
		t.Fatalf("expired evidence was not purged: %v", err)
	}
	purge(t, 0)
}
