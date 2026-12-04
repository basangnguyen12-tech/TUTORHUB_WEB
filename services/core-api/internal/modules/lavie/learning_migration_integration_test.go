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

func testLearningMigration(t *testing.T, ctx context.Context, tx pgx.Tx, tenant, user, thread, msg uuid.UUID, runtime, maintenance string) {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "000072_lavie_memory_skills_mistakes.down.sql"))
	if err != nil {
		t.Fatal(err)
	}
	down := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(string(raw)), "BEGIN;"), "COMMIT;")
	args := pgx.NamedArgs{"tenant": tenant, "user": user, "thread": thread, "msg": msg}
	const memory = `INSERT INTO tutorhub.lavie_memories(tenant_id,owner_user_id,source_thread_id,subject,content) VALUES(@tenant,@user,@thread,'math','algebra')`
	const mistake = `INSERT INTO tutorhub.lavie_mistakes(tenant_id,owner_user_id,source_thread_id,source_message_id,subject,topic,prompt_summary,mistake_summary,correction_hint)
 VALUES(@tenant,@user,@thread,@msg,'math','topic','prompt','mistake','hint')`
	var class uuid.UUID
	if e := tx.QueryRow(ctx, "SELECT id FROM tutorhub.classes WHERE tenant_id=$1 LIMIT 1", tenant).Scan(&class); e != nil {
		t.Fatal(e)
	}
	args["class"] = class
	for _, tc := range []struct{ name, sql string }{
		{"preferences", `INSERT INTO tutorhub.lavie_memory_preferences(tenant_id,user_id) VALUES(@tenant,@user)`},
		{"memories", memory}, {"mistakes", mistake},
		{"proposals", `INSERT INTO tutorhub.lavie_action_proposals(tenant_id,owner_user_id,thread_id,message_id,kind,target_class_id,payload,message_offset)
 VALUES(@tenant,@user,@thread,@msg,'class_poll',@class,'{}',0)`},
		{"skills", `UPDATE tutorhub.lavie_messages SET skill_executions='[]' WHERE id=@msg`},
		{"suggestions", `UPDATE tutorhub.lavie_messages SET follow_up_suggestions='[]' WHERE id=@msg`},
	} {
		t.Run("restrict learning "+tc.name, func(t *testing.T) {
			sp, e := tx.Begin(ctx)
			if e != nil {
				t.Fatal(e)
			}
			defer sp.Rollback(ctx)
			if _, e = sp.Exec(ctx, "SET LOCAL ROLE "+runtime); e != nil {
				t.Fatal(e)
			}
			if _, e = sp.Exec(ctx, tc.sql, args); e != nil {
				t.Fatal(e)
			}
			if _, e = sp.Exec(ctx, "RESET ROLE"); e != nil {
				t.Fatal(e)
			}
			_, e = sp.Exec(ctx, down)
			var pgErr *pgconn.PgError
			if !errors.As(e, &pgErr) || pgErr.Code != "23001" {
				t.Fatalf("expected 23001, got %v", e)
			}
		})
	}
	t.Run("learning retention and source purge", func(t *testing.T) {
		sp, e := tx.Begin(ctx)
		if e != nil {
			t.Fatal(e)
		}
		defer sp.Rollback(ctx)
		exec := func(q string, v ...any) {
			t.Helper()
			if _, e := sp.Exec(ctx, q, v...); e != nil {
				t.Fatal(e)
			}
		}
		purge := func(want int) {
			t.Helper()
			exec("SET LOCAL ROLE " + maintenance)
			var n int
			if e := sp.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&n); e != nil || n != want {
				t.Fatalf("purge got %d want %d: %v", n, want, e)
			}
			exec("RESET ROLE")
		}
		exec("SET LOCAL ROLE " + runtime)
		exec(memory, args)
		exec(mistake, args)
		exec("RESET ROLE")
		purge(1)
		exec("SET CONSTRAINTS ALL IMMEDIATE")
		var detached bool
		if e := sp.QueryRow(ctx, `SELECT EXISTS(SELECT FROM tutorhub.lavie_memories WHERE tenant_id=$1 AND source_thread_id IS NULL)
 AND EXISTS(SELECT FROM tutorhub.lavie_mistakes WHERE tenant_id=$1 AND source_thread_id IS NULL AND source_message_id IS NULL)`, tenant).Scan(&detached); e != nil || !detached {
			t.Fatal("source purge lost independent learning data", e)
		}
		purge(0)
		exec("UPDATE tutorhub.lavie_memories SET retention_until=now() WHERE tenant_id=$1", tenant)
		exec("UPDATE tutorhub.lavie_mistakes SET retention_until=now() WHERE tenant_id=$1", tenant)
		purge(1)
		purge(1)
		purge(0)
	})
}
