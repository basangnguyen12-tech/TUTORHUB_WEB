//go:build integration

package httpapi

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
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
		for _, rel := range []string{"lavie_attachments", "lavie_threads", "lavie_usage_daily", "tenant_feature_overrides", "tenant_quota_overrides", "memberships"} {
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
	store := lavie.NewStore(db, controls, controls, 5*time.Second)
	svc := lavie.NewService(store, lc, chat, mod, nil).WithAttachments(lavie.NewAttachmentService(store, "test", nil))
	identityService := &fakeIdentityService{principal: p}
	h := NewHandlerWithOptions(config.Config{Environment: "test"}, slog.New(slog.NewTextHandler(&logs, nil)), Options{Identity: identityService, Lavie: svc})
	request := func(method, path string, body any) *httptest.ResponseRecorder {
		t.Helper()
		data, raw := body.([]byte)
		if !raw {
			var err error
			data, err = json.Marshal(body)
			if err != nil {
				t.Fatal(err)
			}
		}
		active := identityService.principal.ActiveTenant.ID.String()
		req := httptest.NewRequest(method, "/api/v1/tenants/"+active+"/lavie/"+path, bytes.NewReader(data))
		req.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
		req.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
		req.Header.Set("X-Active-Tenant-ID", active)
		req.Header.Set(csrfHeader, "csrf-token")
		req.Header.Set("Content-Type", "application/json")
		if raw && method == http.MethodPut {
			req.Header.Set("Content-Type", "application/octet-stream")
		}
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
	{
		exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'file_uploads',true,$2)", tenant, user)
		payload := []byte("sample attachment text")
		sum := sha256.Sum256(payload)
		intent := map[string]any{"client_attachment_id": uuid.New(), "kind": "text", "display_name": "private_fixture_name.txt",
			"declared_media_type": "text/plain", "expected_size_bytes": len(payload), "checksum_sha256": hex.EncodeToString(sum[:])}
		svc.WithAttachments(lavie.NewAttachmentService(store, "staging", nil))
		problem(request("POST", "attachments/intents", intent), 503, "lavie_storage_unavailable")
		if resp := request("POST", "runs", send("text without B2")); resp.Code != 200 {
			t.Fatalf("text-only chat without storage returned %d", resp.Code)
		}
		svc.WithAttachments(lavie.NewAttachmentService(store, "test", nil))
		resp := request("POST", "attachments/intents", intent)
		var result struct {
			Attachment struct {
				ID      string
				Version int64
			}
			Upload struct{ URL string }
		}
		if resp.Code != 200 || json.Unmarshal(resp.Body.Bytes(), &result) != nil || result.Attachment.ID == "" || result.Attachment.Version < 1 {
			t.Fatalf("intent %d %s", resp.Code, resp.Body.String())
		}
		path := "attachments/" + result.Attachment.ID
		fin := map[string]any{"expected_version": result.Attachment.Version}
		if resp = request("POST", "attachments/intents", intent); resp.Code != 200 || !strings.Contains(resp.Body.String(), result.Attachment.ID) {
			t.Fatalf("intent replay %d", resp.Code)
		}
		if resp = request("PUT", path+"/upload-bytes", payload); resp.Code != 204 {
			t.Fatalf("PUT %d %s", resp.Code, resp.Body.String())
		}
		problem(request("POST", path+"/finalize", []byte("{\"expected_version\":1,\"extracted_text\":\"\xff\"}")), 422, "invalid_extracted_text")
		if resp = request("POST", path+"/finalize", fin); resp.Code != 200 || !strings.Contains(resp.Body.String(), `"ready"`) {
			t.Fatalf("finalize %d %s", resp.Code, resp.Body.String())
		}
		other, foreign := uuid.New(), uuid.New()
		artifactRun := request("POST", "runs", send("#artifact-html"))
		if artifactRun.Code != http.StatusOK || !strings.Contains(artifactRun.Body.String(), "event: artifact.completed") {
			t.Fatalf("artifact run returned %d without a completed artifact", artifactRun.Code)
		}
		var started struct {
			Thread string `json:"thread_id"`
		}
		for frame := range strings.SplitSeq(artifactRun.Body.String(), "\n\n") {
			data, ok := strings.CutPrefix(frame, "event: run.started\ndata: ")
			if ok && json.Unmarshal([]byte(data), &started) == nil {
				break
			}
		}
		if _, err := uuid.Parse(started.Thread); err != nil {
			t.Fatal("missing thread ID in artifact stream")
		}
		artifactPath := "threads/" + started.Thread + "/artifacts"
		list := request("GET", artifactPath, nil)
		var artifacts struct {
			Items []struct {
				ID       string `json:"artifact_id"`
				Versions []struct {
					Message string `json:"message_id"`
					Valid   bool
					Version int
				}
			}
		}
		if list.Code != http.StatusOK || json.Unmarshal(list.Body.Bytes(), &artifacts) != nil ||
			len(artifacts.Items) != 1 || len(artifacts.Items[0].Versions) != 1 || strings.Contains(list.Body.String(), `"content":`) {
			t.Fatalf("unexpected artifact list projection, HTTP %d", list.Code)
		}
		item := artifacts.Items[0]
		if _, err := uuid.Parse(item.ID); err != nil || !item.Versions[0].Valid || item.Versions[0].Version != 1 {
			t.Fatal("invalid first version summary")
		}
		versionPath := artifactPath + "/" + item.ID + "/versions/"
		version := request("GET", versionPath+"1", nil)
		var saved struct {
			Content  string
			SHA256   string
			Bytes    int
			Versions []json.RawMessage
		}
		if version.Code != http.StatusOK || json.Unmarshal(version.Body.Bytes(), &saved) != nil || saved.Content == "" ||
			saved.Bytes != len(saved.Content) || len(saved.Versions) != 1 {
			t.Fatalf("unexpected artifact version projection, HTTP %d", version.Code)
		}
		digest := sha256.Sum256([]byte(saved.Content))
		if saved.SHA256 != hex.EncodeToString(digest[:]) {
			t.Fatal("artifact version checksum differs from its source")
		}
		for _, missing := range []string{"2", "0", "2147483648", "abc"} {
			problem(request("GET", versionPath+missing, nil), 404, "not_found")
		}
		exec("INSERT INTO tutorhub.users(id,email,display_name,locale,timezone,status) VALUES($1,$2,'Other','vi','UTC','active')", other, other.String()+"@example.test")
		exec("INSERT INTO tutorhub.tenants(id,slug,name,locale,timezone,status) VALUES($1,$2,'Other','vi','UTC','active')", foreign, "lv-"+foreign.String())
		defer func() {
			identityService.principal = p
			exec("DELETE FROM tutorhub.tenant_feature_overrides WHERE tenant_id=$1", foreign)
			exec("DELETE FROM tutorhub.memberships WHERE user_id=$1", other)
			exec("DELETE FROM tutorhub.users WHERE id=$1", other)
			exec("DELETE FROM tutorhub.tenants WHERE id=$1", foreign)
		}()
		for _, scope := range []uuid.UUID{tenant, foreign} {
			exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'student','active',now())", scope, other)
			if scope == foreign {
				// Conceal foreign IDs even when this tenant has disabled Lavie.
				exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'file_uploads',true,$2),($1,'lavie_ai',false,$2)", scope, other)
			}
			identityService.principal.User.ID = other
			identityService.principal.ActiveTenant = &identity.Tenant{ID: scope, Role: "student"}
			problem(request("GET", artifactPath, nil), 404, "not_found")
			problem(request("GET", versionPath+"1", nil), 404, "not_found")
			problem(request("POST", path+"/finalize", fin), 404, "not_found")
			problem(request("GET", path+"/download-capability", nil), 404, "not_found")
			problem(request("POST", "runs", map[string]any{"mode": "tutor", "action": "send", "attachment_ids": []string{result.Attachment.ID}, "idempotency_key": uuid.New()}), 404, "not_found")
		}
		identityService.principal = p
		var cap struct{ URL string }
		resp = request("GET", path+"/download-capability", nil)
		if resp.Code != 200 || json.Unmarshal(resp.Body.Bytes(), &cap) != nil || !strings.Contains(cap.URL, "/lavie/") {
			t.Fatalf("download capability %d", resp.Code)
		}
		_, contentPath, _ := strings.Cut(cap.URL, "/lavie/")
		resp = request("GET", contentPath, nil)
		if resp.Code != 200 || !bytes.Equal(resp.Body.Bytes(), payload) || resp.Header().Get("Content-Security-Policy") != "sandbox" || resp.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Fatalf("inline content %d", resp.Code)
		}
		if resp = request("GET", path+"/content", nil); resp.Code == 200 {
			t.Fatal("content without issued capability")
		}
		input := map[string]any{"mode": "tutor", "action": "send", "attachment_ids": []string{result.Attachment.ID}, "idempotency_key": uuid.New()}
		resp = request("POST", "runs", input)
		if resp.Code != 200 || !strings.Contains(resp.Body.String(), result.Attachment.ID) {
			t.Fatalf("send file %d %s", resp.Code, resp.Body.String())
		}
		input["idempotency_key"] = uuid.New()
		if resp = request("POST", "runs", input); resp.Code == 200 {
			t.Fatal("attachment bound twice")
		}
	}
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
	if strings.Contains(logs.String(), secretText) || strings.Contains(logs.String(), "private_fixture_name") || strings.Contains(logs.String(), "sample attachment text") {
		t.Fatal("Lavie private text in request logs")
	}
}
