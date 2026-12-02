//go:build integration

package httpapi

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// Exercise HTTP preflight, live frames and observability through the normal
// router, using real PostgreSQL membership/controls and the fake chat provider.
func TestLavieHTTPPostgres(t *testing.T) {
	ctx := t.Context()
	dsn := os.Getenv("DATABASE_MIGRATION_URL")
	if dsn == "" {
		t.Skip("requires disposable PostgreSQL 17")
	}
	pc, err := pgxpool.ParseConfig(dsn)
	if err != nil || pc.ConnConfig.Host != "localhost" && !net.ParseIP(pc.ConnConfig.Host).IsLoopback() {
		t.Fatal("expected loopback test database")
	}
	if err = migrationrunner.Up(ctx, dsn); err != nil {
		t.Fatal(err)
	}
	db, err := pgxpool.NewWithConfig(ctx, pc)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	tenant, user := uuid.New(), uuid.New()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, e := db.Exec(ctx, q, args...); e != nil {
			t.Fatal(e)
		}
	}
	exec("INSERT INTO tutorhub.tenants(id,slug,name,locale,timezone,status) VALUES($1,$2,'Lavie HTTP','vi','Asia/Ho_Chi_Minh','active')", tenant, "lv-"+tenant.String())
	exec("INSERT INTO tutorhub.users(id,email,display_name,locale,timezone,status) VALUES($1,$2,'Lavie HTTP','vi','Asia/Ho_Chi_Minh','active')", user, user.String()+"@example.test")
	exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'student','active',now())", tenant, user)
	defer func() {
		for _, rel := range []string{"lavie_threads", "lavie_usage_daily", "tenant_feature_overrides", "tenant_quota_overrides", "memberships"} {
			exec("DELETE FROM tutorhub."+rel+" WHERE tenant_id=$1", tenant)
		}
		exec("DELETE FROM tutorhub.tenants WHERE id=$1", tenant)
		exec("DELETE FROM tutorhub.users WHERE id=$1", user)
	}()
	controls, e := featurecontrol.NewPostgresRepository(db, 5*time.Second, policy.NewEngine(), featurecontrol.NewDefaultCatalog())
	if e != nil {
		t.Fatal(e)
	}
	lc := config.LavieConfig{Provider: "fake", ModelFast: "fast", ModelStandard: "standard", ModelDeep: "deep", BudgetMicros: 20_000_000}
	chat, mod, e := lavie.NewProviders("test", lc)
	if e != nil {
		t.Fatal(e)
	}
	p := identity.Principal{SessionID: uuid.New(), User: identity.User{ID: user, Locale: "vi"}, ActiveTenant: &identity.Tenant{ID: tenant, Role: "student"}}
	var logs bytes.Buffer
	svc := lavie.NewService(lavie.NewStore(db, controls, controls, 5*time.Second), lc, chat, mod, nil)
	h := NewHandlerWithOptions(config.Config{Environment: "test"}, slog.New(slog.NewTextHandler(&logs, nil)), Options{Identity: &fakeIdentityService{principal: p}, Lavie: svc})
	request := func(method, path string, body any) *httptest.ResponseRecorder {
		t.Helper()
		data, e := json.Marshal(body)
		if e != nil {
			t.Fatal(e)
		}
		req := httptest.NewRequest(method, "/api/v1/tenants/"+tenant.String()+"/lavie/"+path, bytes.NewReader(data))
		req.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
		req.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
		req.Header.Set("X-Active-Tenant-ID", tenant.String())
		req.Header.Set(csrfHeader, "csrf-token")
		req.Header.Set("Content-Type", "application/json")
		w := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder(), flushed: make(chan struct{}, 1)}
		h.ServeHTTP(w, req)
		if w.Header().Get(requestIDHeader) == "" {
			t.Fatal("missing request ID")
		}
		return w.ResponseRecorder
	}
	problem := func(w *httptest.ResponseRecorder, status int, code string) {
		t.Helper()
		var p Problem
		if w.Code != status || json.Unmarshal(w.Body.Bytes(), &p) != nil || p.Code != code || p.RequestID == "" {
			t.Fatalf("unexpected problem %d %s", w.Code, w.Body.String())
		}
	}
	send := func(text string) map[string]any {
		return map[string]any{"text": text, "mode": "tutor", "action": "send", "idempotency_key": uuid.New()}
	}
	problem(request("POST", "runs", send("disabled")), 403, "feature_disabled")
	exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by,created_at,updated_at) VALUES($1,'lavie_ai',true,$2,now(),now())", tenant, user)
	problem(request("POST", "runs", send("")), 422, "validation_error")
	problem(request("POST", "runs", send("#error-before")), 503, "lavie_unavailable")
	mid := request("POST", "runs", send("#error-mid"))
	if mid.Code != 200 || !strings.Contains(mid.Body.String(), "event: run.error") {
		t.Fatal("missing terminal error", mid.Code, mid.Body)
	}
	const secretText = "private_lavie_fixture_in_prompt"
	w := request("POST", "runs", send(secretText))
	if w.Code != 200 || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/event-stream") || !strings.Contains(w.Body.String(), "event: run.completed") || !strings.Contains(w.Body.String(), "event: thread.updated") {
		t.Fatal("missing stream", w.Code, w.Body)
	}
	exec("INSERT INTO tutorhub.tenant_quota_overrides(tenant_id,quota_key,limit_value,updated_by,created_at,updated_at) VALUES($1,'lavie_runs_per_member_per_day',1,$2,now(),now())", tenant, user)
	q := request("POST", "runs", send("over quota"))
	problem(q, 429, "quota_exceeded")
	if q.Header().Get("Retry-After") == "" {
		t.Fatal("missing Retry-After")
	}
	request("GET", "threads?q="+secretText, nil)
	request("GET", "threads/"+secretText, nil)
	if strings.Contains(logs.String(), secretText) {
		t.Fatal("Lavie private text in request logs")
	}
}
