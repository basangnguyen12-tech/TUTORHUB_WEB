//go:build integration

package lavie

import (
	"context"
	"errors"
	"net"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
)

// The fixture, roles, provisioning and attempted rollback share one outer
// transaction. Roll it back even if an assertion fails.
func TestLaviePostgresRuntimeACLAndRetention(t *testing.T) {
	dsn := os.Getenv("DATABASE_MIGRATION_URL")
	if dsn == "" {
		t.Skip("requires a disposable PostgreSQL 17 migration connection")
	}
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil || (cfg.Host != "localhost" && !net.ParseIP(cfg.Host).IsLoopback()) {
		t.Fatal("requires a loopback disposable cluster")
	}
	ctx, cancel := context.WithTimeout(t.Context(), time.Minute)
	defer cancel()
	if err := migrationrunner.Up(ctx, dsn); err != nil {
		t.Fatal("apply disposable migrations", err)
	}
	conn, err := pgx.ConnectConfig(ctx, cfg)
	if err != nil {
		t.Fatal("connect to disposable PostgreSQL")
	}
	defer conn.Close(context.Background())
	t.Run("image recovery defers busy holds", func(t *testing.T) { testBusyImageRecovery(t, ctx, conn) })
	tx, err := conn.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(context.Background())
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	mustFail := func(query, state string) {
		t.Helper()
		sp, err := tx.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		_, err = sp.Exec(ctx, query)
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != state {
			t.Fatalf("expected SQLSTATE %s, got %v", state, err)
		}
		if err := sp.Rollback(ctx); err != nil {
			t.Fatal(err)
		}
	}
	var version int
	if err := tx.QueryRow(ctx, "SELECT current_setting('server_version_num')::int / 10000").Scan(&version); err != nil || version != 17 {
		t.Fatal("expected PostgreSQL 17")
	}
	suffix := strings.ReplaceAll(uuid.NewString(), "-", "")
	runtime, maintenance := "lv_rt_"+suffix, "lv_mt_"+suffix
	exec("CREATE ROLE " + runtime + " LOGIN")
	exec("CREATE ROLE " + maintenance + " LOGIN")
	// Simulate stale grants from a previous deployment.
	exec("GRANT ALL ON tutorhub.lavie_threads TO " + runtime)
	exec("GRANT UPDATE (id) ON tutorhub.lavie_messages TO " + runtime)
	exec("GRANT ALL ON tutorhub.lavie_artifact_versions TO " + runtime)
	exec("GRANT UPDATE (content) ON tutorhub.lavie_artifact_versions TO " + runtime)
	exec("GRANT UPDATE (class_id) ON tutorhub.lavie_threads TO " + runtime)
	exec("GRANT ALL ON tutorhub.lavie_message_shares TO " + runtime)
	exec("GRANT UPDATE (usage_date, unit_cost_per_minute) ON tutorhub.lavie_voice_sessions TO " + runtime)
	exec("GRANT ALL ON tutorhub.lavie_tool_executions TO " + runtime)
	exec("GRANT UPDATE (inline_bytes) ON tutorhub.lavie_generated_images TO " + runtime)
	exec("GRANT ALL ON tutorhub.lavie_memory_preferences,tutorhub.lavie_memories,tutorhub.lavie_action_proposals,tutorhub.lavie_mistakes TO " + runtime)
	block := lavieProvisioningBlock(t, runtime, maintenance)
	exec(block)
	exec(block)
	var directRuntime, directMaintenance, elevated bool
	err = tx.QueryRow(ctx, `SELECT has_function_privilege($1,p.oid,'EXECUTE'),has_function_privilege($2,p.oid,'EXECUTE'),p.prosecdef
		FROM pg_proc p WHERE p.oid='tutorhub.interrupt_stale_lavie_message(uuid,uuid,uuid,uuid)'::regprocedure`, runtime, maintenance).Scan(&directRuntime, &directMaintenance, &elevated)
	if err != nil || !directRuntime || directMaintenance || elevated {
		t.Fatalf("incorrect recovery routine privileges: %v", err)
	}
	wantUpdates := map[string][]string{
		"lavie_threads":              strings.Fields("title title_source default_mode pinned_at current_leaf_message_id last_message_at hidden_at retention_until version updated_at"),
		"lavie_messages":             strings.Fields("status content skill_executions follow_up_suggestions reasoning_summary reserved_tokens reserved_cost_micros_usd input_tokens cached_input_tokens output_tokens reasoning_tokens cost_micros_usd images_in images_out reserved_images_out tool_calls_count ttft_ms finish_reason error_code feedback_rating feedback_reason feedback_at updated_at completed_at"),
		"lavie_usage_daily":          strings.Fields("runs deep_runs reserved_tokens reserved_cost_micros_usd input_tokens cached_input_tokens output_tokens reasoning_tokens cost_micros_usd images_in images_out reserved_images_out audio_seconds reserved_audio_seconds updated_at"),
		"lavie_attachments":          strings.Fields("thread_id message_id parent_attachment_id width_px height_px page_count extracted_text storage_version_id inline_bytes status rejection_reason version updated_at"),
		"lavie_artifacts":            strings.Fields("artifact_type title language latest_version updated_at"),
		"lavie_artifact_versions":    nil,
		"lavie_safety_events":        nil,
		"lavie_class_policies":       strings.Fields("allow_full_solutions exam_lock_mode exam_lock_until custom_instructions version updated_by_user_id updated_at"),
		"lavie_class_document_pages": strings.Fields("storage_version_id content indexed_by_user_id updated_at"),
		"lavie_message_citations":    nil,
		"lavie_message_shares":       nil,
		"lavie_voice_sessions":       strings.Fields("status thread_id upstream_session_id close_pending reserved_seconds reserved_cost_micros_usd actual_seconds cost_micros_usd user_message_id assistant_message_id message_ids completed_at updated_at"),
		"lavie_generated_images":     strings.Fields("status storage_version_id message_offset updated_at"),
		"lavie_memory_preferences":   strings.Fields("enabled version updated_at"),
		"lavie_memories":             strings.Fields("enabled subject content hidden_at retention_until version updated_at"),
		"lavie_action_proposals":     strings.Fields("payload status result_resource_id decided_at version updated_at"),
		"lavie_mistakes":             strings.Fields("mastery_level review_count last_reviewed_at next_review_at archived_at hidden_at retention_until version updated_at"),
		"lavie_tool_executions":      nil,
		"message_embeds":             nil,
	}
	for table, columns := range wantUpdates {
		rel := "tutorhub." + table
		var read, write, extra, maint bool
		err := tx.QueryRow(ctx, `SELECT has_table_privilege($1,$3,'SELECT'),has_table_privilege($1,$3,'INSERT'),
			has_table_privilege($1,$3,'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN,SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION'),
			has_table_privilege($2,$3,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
			OR has_any_column_privilege($2,$3,'SELECT,INSERT,UPDATE,REFERENCES')`, runtime, maintenance, rel).Scan(&read, &write, &extra, &maint)
		if err != nil || read != (table != "lavie_safety_events") || !write || extra || maint {
			t.Fatalf("incorrect privileges on %s: %v", rel, err)
		}
		rows, err := tx.Query(ctx, `SELECT a.attname, has_column_privilege($1,a.attrelid,a.attnum,'UPDATE'),
			has_column_privilege($1,a.attrelid,a.attnum,'UPDATE WITH GRANT OPTION,REFERENCES')
			FROM pg_attribute a WHERE a.attrelid=$2::regclass AND a.attnum>0 AND NOT a.attisdropped`, runtime, rel)
		if err != nil {
			t.Fatal(err)
		}
		for rows.Next() {
			var name string
			var update, broader bool
			if err := rows.Scan(&name, &update, &broader); err != nil {
				t.Fatal(err)
			}
			if update != slices.Contains(columns, name) || broader {
				t.Fatalf("incorrect column ACL: %s.%s", table, name)
			}
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		rows.Close()
	}
	// Run actual DML at exact privileges and check cascade/retention isolation.
	tenant, user, expired, live, msg := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	exec("INSERT INTO tutorhub.users(id,email,display_name,locale,timezone,status) VALUES($1,$2,'Fixture','vi','Asia/Ho_Chi_Minh','active')", user, suffix+"@example.test")
	exec("INSERT INTO tutorhub.tenants(id,slug,name,locale,timezone,status) VALUES($1,$2,'Fixture','vi','Asia/Ho_Chi_Minh','active')", tenant, "lv-"+suffix)
	exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'student','active',now())", tenant, user)
	exec("SET LOCAL ROLE " + runtime)
	exec(`INSERT INTO tutorhub.lavie_threads(id,tenant_id,owner_user_id,retention_until) VALUES($1,$3,$4,now()),($2,$3,$4,now()+interval '1 day')`, expired, live, tenant, user)
	exec(`INSERT INTO tutorhub.lavie_messages(id,tenant_id,owner_user_id,thread_id,role,status,mode)
		VALUES($1,$2,$3,$4,'user','complete','tutor')`, msg, tenant, user, expired)
	exec("UPDATE tutorhub.lavie_threads SET current_leaf_message_id=$1 WHERE id=$2", msg, expired)
	exec("INSERT INTO tutorhub.lavie_safety_events(tenant_id,user_id,thread_id,message_id,category,severity,action) VALUES($1,$2,$3,$4,'self_harm','high','blocked')", tenant, user, expired, msg)
	artifact := uuid.New()
	exec(`INSERT INTO tutorhub.lavie_artifacts(id,tenant_id,owner_user_id,thread_id,artifact_key,artifact_type,title)
		VALUES($1,$2,$3,$4,'sample','html','A')`, artifact, tenant, user, expired)
	exec("RESET ROLE")
	testClassroomRollback(t, ctx, tx, tenant, user, expired, msg)
	testLearningMigration(t, ctx, tx, tenant, user, expired, msg, runtime, maintenance)
	testVoiceRollback(t, ctx, tx, tenant, user, msg)
	testToolsAndImagesMigration(t, ctx, tx, tenant, user, expired, msg, runtime, maintenance)
	testVoiceMaintenance(t, ctx, tx, tenant, user, runtime, maintenance)
	v68, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "000068_lavie_artifacts.down.sql"))
	if err != nil {
		t.Fatal(err)
	}
	down68 := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(string(v68)), "BEGIN;"), "COMMIT;")
	mustFail(down68, "23001")
	exec("SET LOCAL ROLE " + runtime)
	exec(`INSERT INTO tutorhub.lavie_artifact_versions(tenant_id,owner_user_id,thread_id,artifact_id,message_id,version,artifact_type,title,content,content_bytes,sha256)
		VALUES($1,$2,$3,$4,$5,1,'html','A','',0,repeat('0',64))`, tenant, user, expired, artifact, msg)
	mustFail("UPDATE tutorhub.lavie_artifact_versions SET valid=false WHERE false", "42501")
	mustFail("DELETE FROM tutorhub.lavie_artifact_versions WHERE false", "42501")
	mustFail("TRUNCATE tutorhub.lavie_artifact_versions", "42501")
	mustFail("UPDATE tutorhub.lavie_threads SET current_leaf_message_id='"+msg.String()+"' WHERE id='"+live.String()+"'", "23503")
	mustFail("DELETE FROM tutorhub.lavie_threads WHERE false", "42501")
	mustFail("SELECT tutorhub.purge_lavie_expired(1)", "42501")
	exec("RESET ROLE")
	mustFail(down68, "23001")
	v67, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "000067_lavie_attachments_and_quotes.down.sql"))
	if err != nil {
		t.Fatal(err)
	}
	down67 := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(string(v67)), "BEGIN;"), "COMMIT;")
	exec("UPDATE tutorhub.lavie_messages SET images_in=1 WHERE id=$1", msg)
	mustFail(down67, "23001")
	exec("UPDATE tutorhub.lavie_messages SET images_in=0, quoted_conversation_id=$2, quoted_message_id=$3, quoted_kind='text', quoted_excerpt='snapshot' WHERE id=$1", msg, uuid.New(), uuid.New())
	mustFail(down67, "23001")
	exec("UPDATE tutorhub.lavie_messages SET quoted_conversation_id=NULL, quoted_message_id=NULL, quoted_kind=NULL, quoted_excerpt=NULL WHERE id=$1", msg)
	exec("INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date,images_in) VALUES($1,$2,current_date,1)", tenant, user)
	mustFail(down67, "23001")
	exec("DELETE FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1", tenant)
	downSQL, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "000066_lavie_core.down.sql"))
	if err != nil {
		t.Fatal(err)
	}
	// Remove outer controls so the failing down script uses a rollbackable savepoint.
	down := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(string(downSQL)), "BEGIN;"), "COMMIT;")
	mustFail(down, "23001")
	exec("SET LOCAL ROLE " + maintenance)
	var count int
	if err := tx.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&count); err != nil || count != 1 {
		t.Fatalf("purge count = %d, err %v", count, err)
	}
	mustFail("SELECT tutorhub.purge_lavie_expired(0)", "22023")
	exec("RESET ROLE")
	var gone, kept bool
	if err := tx.QueryRow(ctx, `SELECT NOT EXISTS(SELECT FROM tutorhub.lavie_messages WHERE id=$1) AND
		NOT EXISTS(SELECT FROM tutorhub.lavie_safety_events WHERE message_id=$1) AND
		NOT EXISTS(SELECT FROM tutorhub.lavie_artifact_versions WHERE message_id=$1) AND
		NOT EXISTS(SELECT FROM tutorhub.lavie_artifacts WHERE id=$3), EXISTS(SELECT FROM tutorhub.lavie_threads WHERE id=$2)`, msg, live, artifact).Scan(&gone, &kept); err != nil || !gone || !kept {
		t.Fatal("retention did not isolate the live thread", err)
	}
	// A hidden thread ages out after 30 days even if its inactivity deadline
	// is later. Overdue inactivity was tested independently above.
	exec("UPDATE tutorhub.lavie_threads SET hidden_at=now()-interval '29 days' WHERE id=$1", live)
	if err := tx.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&count); err != nil || count != 0 {
		t.Fatal("purged a thread still within its hidden retention period", err)
	}
	exec("UPDATE tutorhub.lavie_threads SET hidden_at=now()-interval '30 days' WHERE id=$1", live)
	if err := tx.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&count); err != nil || count != 1 {
		t.Fatal("failed to purge at the hidden retention deadline", err)
	}
	exec("INSERT INTO tutorhub.lavie_usage_daily(tenant_id,user_id,usage_date) VALUES($1,$2,current_date)", tenant, user)
	mustFail(down, "23001")
	exec("DELETE FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1", tenant)
	exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'lavie_ai',true,$2)", tenant, user)
	mustFail(down, "23001")
	exec("SET LOCAL ROLE " + runtime)
	exec(`INSERT INTO tutorhub.lavie_attachments(tenant_id, owner_user_id, client_attachment_id, kind, display_name,
		media_type,size_bytes,expected_checksum_sha256,storage_backend,upload_expires_at)
		VALUES($1,$2,gen_random_uuid(),'text','note.txt','text/plain',1,repeat('0',64),'inline_dev',now())`, tenant, user)
	exec("RESET ROLE")
	mustFail(down67, "23001")
	exec("SET LOCAL ROLE " + maintenance)
	if err := tx.QueryRow(ctx, "SELECT tutorhub.purge_lavie_expired(1)").Scan(&count); err != nil || count != 1 {
		t.Fatalf("expired pending attachment: count=%d err=%v", count, err)
	}
}

// The operational runbook and test use the same SQL grants. Role names come
// from the UUID-based fixture, never from a connection URL or CLI argument.
func lavieProvisioningBlock(t *testing.T, runtime, maintenance string) string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "..", "docs", "DATABASE.md"))
	if err != nil {
		t.Fatal(err)
	}
	_, after, ok := strings.Cut(string(raw), "<!-- lavie-acl-begin -->")
	if !ok {
		t.Fatal("missing Lavie provisioning block")
	}
	block, _, ok := strings.Cut(after, "<!-- lavie-acl-end -->")
	if !ok {
		t.Fatal("missing end of Lavie provisioning block")
	}
	_, block, ok = strings.Cut(block, "BEGIN;")
	if !ok {
		t.Fatal("missing ACL transaction")
	}
	block, _, ok = strings.Cut(block, "COMMIT;")
	if !ok {
		t.Fatal("missing ACL commit")
	}
	block = strings.NewReplacer(":'runtime_role'", "'"+runtime+"'",
		":'lavie_maintenance_role'", "'"+maintenance+"'").Replace(block)
	return block
}
