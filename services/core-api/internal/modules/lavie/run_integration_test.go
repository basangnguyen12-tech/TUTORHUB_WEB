//go:build integration

package lavie

import (
	"errors"
	"net"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

func TestLavieRunLifecyclePostgres(t *testing.T) {
	dsn := os.Getenv("DATABASE_MIGRATION_URL")
	if dsn == "" {
		t.Skip("requires disposable PostgreSQL 17")
	}
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil || cfg.Host != "localhost" && !net.ParseIP(cfg.Host).IsLoopback() {
		t.Fatal("expected a disposable loopback database")
	}
	ctx := t.Context()
	if err = migrationrunner.Up(ctx, dsn); err != nil {
		t.Fatal(err)
	}
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, e := db.Exec(ctx, q, args...); e != nil {
			t.Fatal(e)
		}
	}
	actor := Actor{Tenant: uuid.New(), User: uuid.New(), Locale: "vi"}
	other := Actor{Tenant: actor.Tenant, User: uuid.New(), Locale: "vi"}
	foreign := Actor{Tenant: uuid.New(), User: actor.User, Locale: "vi"}
	for _, id := range []uuid.UUID{actor.Tenant, foreign.Tenant} {
		exec("INSERT INTO tutorhub.tenants(id,slug,name,locale,timezone,status) VALUES($1,$2,'Lavie test','vi','Asia/Ho_Chi_Minh','active')", id, "lv-"+id.String())
	}
	for _, id := range []uuid.UUID{actor.User, other.User} {
		exec("INSERT INTO tutorhub.users(id,email,display_name,locale,timezone,status) VALUES($1,$2,'Learner','vi','Asia/Ho_Chi_Minh','active')", id, id.String()+"@example.test")
	}
	for _, a := range []Actor{actor, other, foreign} {
		exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'student','active',now())", a.Tenant, a.User)
	}
	defer func() {
		for _, tid := range []uuid.UUID{actor.Tenant, foreign.Tenant} {
			for _, table := range []string{"lavie_mistakes", "lavie_memories", "lavie_memory_preferences", "lavie_threads", "lavie_usage_daily", "tenant_quota_overrides", "tenant_feature_overrides", "memberships"} {
				exec("DELETE FROM tutorhub."+table+" WHERE tenant_id=$1", tid)
			}
			exec("DELETE FROM tutorhub.tenants WHERE id=$1", tid)
		}
		exec("DELETE FROM tutorhub.users WHERE id=$1 OR id=$2", actor.User, other.User)
	}()
	// Provision independent non-owner credentials. Only fixture creation and
	// cleanup below use the owner connection.
	suffix := strings.ReplaceAll(uuid.NewString(), "-", "")
	runtimeRole, maintenanceRole := "lv_run_"+suffix, "lv_job_"+suffix
	password := uuid.NewString()
	setup, err := db.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer setup.Rollback(ctx)
	for _, query := range []string{
		"CREATE ROLE " + runtimeRole + " LOGIN PASSWORD '" + password + "'",
		"CREATE ROLE " + maintenanceRole + " LOGIN",
		lavieProvisioningBlock(t, runtimeRole, maintenanceRole),
		"GRANT SELECT ON tutorhub.memberships, tutorhub.tenants, tutorhub.classes, tutorhub.class_enrollments, tutorhub.content_files, tutorhub.tenant_feature_overrides, tutorhub.tenant_quota_overrides TO " + runtimeRole,
		"GRANT UPDATE(status) ON tutorhub.classes,tutorhub.class_enrollments,tutorhub.content_files TO " + runtimeRole,
		// SELECT FOR SHARE also requires UPDATE privilege on one column.
		"GRANT UPDATE(status) ON tutorhub.memberships TO " + runtimeRole,
		"GRANT UPDATE(status) ON tutorhub.tenants TO " + runtimeRole,
	} {
		if _, err := setup.Exec(ctx, query); err != nil {
			t.Fatal("provision local runtime role", err)
		}
	}
	if err := setup.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	defer func() {
		exec("DROP OWNED BY " + runtimeRole + ", " + maintenanceRole)
		exec("DROP ROLE " + runtimeRole + ", " + maintenanceRole)
	}()
	runtimeConfig, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal("parse disposable connection")
	}
	runtimeConfig.ConnConfig.User, runtimeConfig.ConnConfig.Password = runtimeRole, password
	runtimePool, err := pgxpool.NewWithConfig(ctx, runtimeConfig)
	if err != nil {
		t.Fatal("open runtime connection")
	}
	defer runtimePool.Close()
	fc, err := featurecontrol.NewPostgresRepository(runtimePool, 8*time.Second, policy.NewEngine(), featurecontrol.NewDefaultCatalog())
	if err != nil {
		t.Fatal(err)
	}
	store := NewStore(runtimePool, fc, fc, 8*time.Second)
	config := config.LavieConfig{Provider: "fake", ModelFast: "f", ModelStandard: "s", ModelDeep: "d", BudgetMicros: 50_000_000}
	chat, moderation, err := NewProviders("test", config)
	if err != nil {
		t.Fatal(err)
	}
	svc := NewService(store, config, chat, moderation, nil)
	noop := func(string, any) error { return nil }
	send := func(txt string) RunInput { return RunInput{Action: "send", Mode: "tutor", Key: uuid.New(), Text: txt} }
	if e := svc.Run(ctx, actor, send("off"), noop); !errors.Is(e, featurecontrol.ErrFeatureDisabled) {
		t.Fatalf("feature off: %v", e)
	}
	setFeature := func(tid uuid.UUID, key string, enabled bool) {
		exec(`INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now()) ON CONFLICT(tenant_id,feature_key) DO UPDATE SET enabled=excluded.enabled`, tid, key, enabled, actor.User)
	}
	setFeature(actor.Tenant, "lavie_ai", true)
	setFeature(foreign.Tenant, "lavie_ai", true)
	setFeature(actor.Tenant, "lavie_student_full_solutions", false)
	solve := send("solve")
	solve.Mode = "solve"
	if e := svc.Run(ctx, actor, solve, noop); !errors.Is(e, featurecontrol.ErrFeatureDisabled) {
		t.Fatalf("student solve: %v", e)
	}
	first := send("#math")
	client := uuid.New()
	first.ClientThread = &client
	var events []string
	if e := svc.Run(ctx, actor, first, func(v string, _ any) error { events = append(events, v); return nil }); e != nil {
		t.Fatal(e)
	}
	if len(events) < 4 || events[0] != "run.started" || events[len(events)-2] != "thread.updated" || events[len(events)-1] != "run.completed" {
		t.Fatal(events)
	}
	list, e := svc.List(ctx, actor, "", "", 2)
	if e != nil || len(list.Items) != 1 {
		t.Fatalf("list: %v (%d)", e, len(list.Items))
	}
	tid := list.Items[0].ID
	d, e := svc.Detail(ctx, actor, tid)
	if e != nil || len(d.Messages) != 2 {
		t.Fatalf("detail: %v", e)
	}
	user, answer := d.Messages[0].ID, d.Messages[1].ID
	for _, outsider := range []Actor{other, foreign} {
		for _, e := range []error{func() error { _, e := svc.Detail(ctx, outsider, tid); return e }(), svc.Feedback(ctx, outsider, answer, nil, nil), svc.Cancel(ctx, outsider, answer), svc.Hide(ctx, outsider, tid)} {
			if !errors.Is(e, pgx.ErrNoRows) && !errors.Is(e, ErrMissing) {
				t.Fatalf("owner isolation: %v", e)
			}
		}
	}
	if e := svc.Run(ctx, actor, first, noop); e != nil {
		t.Fatalf("idempotent replay: %v", e)
	}
	different := first
	different.Text = "changed"
	if e := svc.Run(ctx, actor, different, noop); !errors.Is(e, ErrConflict) {
		t.Fatal("changed payload", e)
	}
	u, e := svc.Usage(ctx, actor)
	if e != nil || u.Runs.Used != 1 || u.Deep.Used != 0 {
		t.Fatal("usage", u, e)
	}
	edit := send("new question")
	edit.Action = "edit"
	edit.Thread = &tid
	edit.Parent = &user
	if e = svc.Run(ctx, actor, edit, noop); e != nil {
		t.Fatal(e)
	}
	d, e = svc.Branch(ctx, actor, tid, user)
	if e != nil || d.Messages[1].ID != answer || len(d.Messages[0].Siblings) != 2 {
		t.Fatal("branch", e)
	}
	regen := RunInput{Action: "regenerate", Mode: "deep", Parent: &answer, Thread: &tid, Key: uuid.New()}
	if e = svc.Run(ctx, actor, regen, noop); e != nil {
		t.Fatal("regenerate", e)
	}
	rating := int16(-1)
	reason := "unclear"
	if e = svc.Feedback(ctx, actor, answer, &rating, &reason); e != nil {
		t.Fatal(e)
	}
	title := "Practice %_"
	pin := true
	d, e = svc.Detail(ctx, actor, tid)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = svc.Patch(ctx, actor, tid, d.Thread.Version, Patch{Title: &title, Pinned: &pin}); e != nil {
		t.Fatal(e)
	}
	if _, e = svc.Patch(ctx, actor, tid, d.Thread.Version, Patch{Pinned: &pin}); !errors.Is(e, ErrConflict) {
		t.Fatal("stale CAS", e)
	}
	list, e = svc.List(ctx, actor, "%_", "", 1)
	if e != nil || len(list.Items) != 1 {
		t.Fatal("literal filter", e)
	}
	list, e = svc.List(ctx, actor, "_X", "", 1)
	if e != nil || len(list.Items) != 0 {
		t.Fatal("literal filter incorrectly matched", e)
	}
	slow := send("#slow")
	slow.Thread = &tid
	var slowID uuid.UUID
	cancelled := false
	e = svc.Run(ctx, actor, slow, func(event string, data any) error {
		if event == "run.started" {
			slowID = data.(map[string]any)["assistant_message_id"].(uuid.UUID)
		}
		if event == "text.delta" && !cancelled {
			cancelled = true
			return svc.Cancel(ctx, actor, slowID)
		}
		return nil
	})
	if e != nil || !cancelled {
		t.Fatal("cancel", e)
	}
	d, e = svc.Detail(ctx, actor, tid)
	if e != nil {
		t.Fatal(e)
	}
	m := d.Messages[len(d.Messages)-1]
	if m.Status != "interrupted" || m.Content == "" {
		t.Fatal("cancel lost partial text", m.Status)
	}
	blocked := send("#blocked self-harm")
	if e = svc.Run(ctx, actor, blocked, noop); e != nil {
		t.Fatal("moderation", e)
	}
	var category string
	if e = db.QueryRow(ctx, "SELECT category FROM tutorhub.lavie_safety_events WHERE tenant_id=$1 AND user_id=$2", actor.Tenant, actor.User).Scan(&category); e != nil || category != "self_harm" {
		t.Fatal("safety metadata", e)
	}
	if e = svc.Hide(ctx, actor, tid); e != nil {
		t.Fatal(e)
	}
	if e = svc.Hide(ctx, actor, tid); e != nil {
		t.Fatal("hide retry", e)
	}
	if e = svc.Run(ctx, actor, first, noop); !errors.Is(e, ErrMissing) {
		t.Fatal("idempotent retry revealed a hidden run", e)
	}
	setQuota := func(k string, n int) {
		exec(`INSERT INTO tutorhub.tenant_quota_overrides(tenant_id,quota_key,limit_value,updated_by,created_at,updated_at) VALUES($1,$2,$3,$4,now(),now()) ON CONFLICT(tenant_id,quota_key) DO UPDATE SET limit_value=excluded.limit_value`, actor.Tenant, k, n, actor.User)
	}
	t.Run("Vision attachment branches and immutable quote", func(t *testing.T) {
		setQuota("lavie_runs_per_member_per_day", 50)
		setFeature(actor.Tenant, "file_uploads", true)
		visionBranchFixture(t, db, svc, actor, other, foreign, func(enabled bool) { setFeature(actor.Tenant, "file_uploads", enabled) })
	})
	t.Run("Artifact versions, branch context and replay", func(t *testing.T) {
		setQuota("lavie_runs_per_member_per_day", 100)
		artifactBranchFixture(t, svc, actor, other, foreign)
		artifactSafetyFixture(t, svc, actor)
	})
	t.Run("Class policy and verified PDF pages", func(t *testing.T) {
		classroomFixture(t, db, svc, actor, other, foreign)
	})
	t.Run("Client Python rounds, cancellation and replay", func(t *testing.T) {
		setQuota("lavie_runs_per_member_per_day", 100)
		pythonToolFixture(t, db, svc, actor, other)
		t.Run("mixed skills and Python replay", func(t *testing.T) { mixedToolFixture(t, svc, actor) })
	})
	t.Run("Voice reservations, recovery and replay", func(t *testing.T) {
		setFeature(actor.Tenant, "lavie_voice", true)
		setQuota("lavie_voice_minutes_per_member_per_day", 1)
		voiceLifecycleFixture(t, db, svc, actor, other, foreign)
	})
	setQuota("lavie_runs_per_member_per_day", 2)
	var wg sync.WaitGroup
	results := make(chan error, 6)
	for range 6 {
		wg.Add(1)
		go func() { defer wg.Done(); results <- svc.Run(ctx, other, send("one run"), noop) }()
	}
	wg.Wait()
	close(results)
	ok, limited := 0, 0
	for e := range results {
		if e == nil {
			ok++
		} else if _, q := RetryAfter(e); q {
			limited++
		} else {
			t.Fatal(e)
		}
	}
	if ok != 2 || limited != 4 {
		t.Fatal("concurrent limit", ok, limited)
	}
	var reserved, cost, inputs int64
	e = db.QueryRow(ctx, "SELECT reserved_tokens,cost_micros_usd,input_tokens FROM tutorhub.lavie_usage_daily WHERE tenant_id=$1 AND user_id=$2", actor.Tenant, other.User).Scan(&reserved, &cost, &inputs)
	if e != nil || reserved != 0 || cost <= 0 || inputs <= 0 {
		t.Fatal("settlement", reserved, cost, inputs, e)
	}
	setQuota("lavie_runs_per_member_per_day", 50)
	setQuota("lavie_deep_runs_per_member_per_day", 1)
	deep := send("another deep run")
	deep.Mode = "deep"
	if _, limited := RetryAfter(svc.Run(ctx, actor, deep, noop)); !limited {
		t.Fatal("daily deep cap did not apply")
	}
	setQuota("lavie_tokens_per_tenant_per_month", 1)
	if _, limited := RetryAfter(svc.Run(ctx, other, send("tenant token cap"), noop)); !limited {
		t.Fatal("tenant monthly reservation cap did not apply")
	}
	// The second tenant has no usage. Spend from the first tenant still
	// exhausts a one-microdollar global budget.
	config.BudgetMicros = 1
	tight := NewService(store, config, chat, moderation, nil)
	if e := tight.Run(ctx, foreign, send("global cap"), noop); !errors.Is(e, ErrBudget) {
		t.Fatal("global budget did not apply", e)
	}
	u, e = svc.Usage(ctx, foreign)
	if e != nil || u.Runs.Used != 0 {
		t.Fatal("rejected reservation modified usage", u, e)
	}
	if strings.TrimSpace(m.Content) == "" {
		t.Fatal("unexpected empty checkpoint")
	}
	t.Run("Confirmed image generation and retention", func(t *testing.T) {
		setQuota("lavie_runs_per_member_per_day", 100)
		setQuota("lavie_tokens_per_tenant_per_month", 5_000_000)
		generatedImageFixture(t, db, svc, actor, other, foreign)
	})
	t.Run("Learning memory and mistake notebook", func(t *testing.T) {
		setQuota("lavie_runs_per_member_per_day", 100)
		setQuota("lavie_tokens_per_tenant_per_month", 5_000_000)
		setQuota("lavie_deep_runs_per_member_per_day", 10)
		testLearning(t, svc, actor, other, foreign)
		metadataSettlementFixture(t, svc, other)
	})
}
