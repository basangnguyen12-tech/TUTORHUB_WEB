//go:build integration

package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// Keep cross-module fixtures and in-flight requests isolated from other migration tests.
func classroomTestDatabase(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := os.Getenv("DATABASE_MIGRATION_URL")
	if dsn == "" {
		t.Skip("requires disposable PostgreSQL 17")
	}
	u, err := url.Parse(dsn)
	if err != nil || u.Hostname() != "localhost" && !net.ParseIP(u.Hostname()).IsLoopback() {
		t.Fatal("requires a loopback disposable cluster")
	}
	admin, err := pgxpool.New(t.Context(), dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(admin.Close)
	name := "lv_class_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	if _, err = admin.Exec(t.Context(), "CREATE DATABASE "+name); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if _, err := admin.Exec(context.Background(), "DROP DATABASE "+name); err != nil {
			t.Error(err)
		}
	})
	u.Path = "/" + name
	if err := migrationrunner.Up(t.Context(), u.String()); err != nil {
		t.Fatal(err)
	}
	db, err := pgxpool.New(t.Context(), u.String())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(db.Close)
	return db
}

type classViewSigner struct {
	lavie.AttachmentStorage
	input objectstorage.DownloadPresignInput
}

func (s *classViewSigner) PresignDownload(_ context.Context, input objectstorage.DownloadPresignInput) (objectstorage.PresignedRequest, error) {
	s.input = input
	return objectstorage.PresignedRequest{Method: "GET", URL: "https://fixture.example.test/view"}, nil
}

func TestLavieClassroomHTTPPostgres(t *testing.T) {
	ctx := t.Context()
	db := classroomTestDatabase(t)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := db.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	tenant, foreign, teacher, student, other := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	class, file := uuid.New(), uuid.New()
	for _, id := range []uuid.UUID{tenant, foreign} {
		exec("INSERT INTO tutorhub.tenants(id,slug,name) VALUES($1,$2,'Classroom')", id, "test-"+id.String())
	}
	for _, id := range []uuid.UUID{teacher, student, other} {
		exec("INSERT INTO tutorhub.users(id,email,display_name) VALUES($1,$2,'Member')", id, id.String()+"@example.test")
		role := "student"
		if id == teacher {
			role = "teacher"
		}
		exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,$3,'active',now())", tenant, id, role)
	}
	exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'student','active',now())", foreign, other)
	for _, id := range []uuid.UUID{tenant, foreign} {
		who := teacher
		if id == foreign {
			who = other
		}
		exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'lavie_ai',true,$2),($1,'conversations',true,$2),($1,'lavie_student_full_solutions',true,$2)", id, who)
	}
	exec("INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone) VALUES($1,$2,$3,'STEM','Geometry','active','Asia/Ho_Chi_Minh')", class, tenant, teacher)
	exec(`INSERT INTO tutorhub.class_enrollments(tenant_id,class_id,user_id,class_role,status,enrolled_by,joined_at)
		VALUES($1,$2,$3,'student','active',$4,now())`, tenant, class, student, teacher)
	exec(`INSERT INTO tutorhub.content_files(id,tenant_id,class_id,creator_user_id,client_request_id,request_fingerprint,
		object_key,display_name,declared_media_type,expected_size_bytes,expected_checksum_sha256,status,upload_expires_at,
		stored_size_bytes,stored_media_type,stored_checksum_sha256,storage_etag,storage_version_id,uploaded_at,processing_at,ready_at,
		page_count,first_page_aspect,allow_student_download)
		VALUES ($1,$2,$3,$4,gen_random_uuid(),decode(repeat('11',32),'hex'),$5,'Geometry.pdf','application/pdf',80,
		decode(repeat('12',32),'hex'),'ready',now()+interval '1 hour',80,'application/pdf',decode(repeat('12',32),'hex'),
		'etag','pdf-version',now(),now(),now(),3,1.4,false)`, file, tenant, class, teacher, "tenants/"+tenant.String()+"/files/"+file.String()+"/original")
	engine := policy.NewEngine()
	controls, err := featurecontrol.NewPostgresRepository(db, 5*time.Second, engine, featurecontrol.NewDefaultCatalog())
	if err != nil {
		t.Fatal(err)
	}
	repo, err := conversation.NewPostgresRepository(db, 5*time.Second, engine, controls)
	if err != nil {
		t.Fatal(err)
	}
	convos, err := conversation.NewService(repo)
	if err != nil {
		t.Fatal(err)
	}
	lc := config.LavieConfig{Provider: "fake", ModelFast: "fast", ModelStandard: "standard", ModelDeep: "deep", BudgetMicros: 50_000_000}
	chat, mod, err := lavie.NewProviders("test", lc)
	if err != nil {
		t.Fatal(err)
	}
	store := lavie.NewStore(db, controls, controls, 5*time.Second)
	signer := &classViewSigner{}
	service := lavie.NewService(store, lc, chat, mod, nil).WithAttachments(lavie.NewAttachmentService(store, "test", signer))
	auth := &fakeIdentityService{}
	var logs bytes.Buffer
	h := NewHandlerWithOptions(config.Config{Environment: "test"}, slog.New(slog.NewTextHandler(&logs, nil)), Options{Identity: auth, Lavie: service, Conversations: convos})
	scope := tenant
	call := func(who uuid.UUID, method, path string, body any, expected int, ifMatch ...string) *httptest.ResponseRecorder {
		t.Helper()
		role := "student"
		if who == teacher {
			role = "teacher"
		}
		auth.principal = identity.Principal{SessionID: uuid.New(), User: identity.User{ID: who, Email: who.String() + "@example.test", Locale: "vi"},
			ActiveTenant: &identity.Tenant{ID: scope, Role: role, IsActive: true}}
		data, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		if !strings.HasPrefix(path, "/api/") {
			path = "/api/v1/tenants/" + scope.String() + "/lavie/" + path
		}
		r := httptest.NewRequest(method, path, bytes.NewReader(data))
		r.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
		r.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
		r.Header.Set(csrfHeader, "csrf-token")
		r.Header.Set("X-Active-Tenant-ID", scope.String())
		r.Header.Set(conversationTenantHeader, scope.String())
		r.Header.Set("Content-Type", "application/json")
		if len(ifMatch) > 0 {
			r.Header.Set("If-Match", ifMatch[0])
		}
		w := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder(), flushed: make(chan struct{}, 1)}
		h.ServeHTTP(w, r)
		if w.Code != expected {
			t.Fatalf("%s %s got %d, want %d: %s\n%s", method, path, w.Code, expected, w.Body.String(), logs.String())
		}
		return w.ResponseRecorder
	}
	run := func(text string) map[string]any {
		return map[string]any{"action": "send", "mode": "tutor", "text": text, "idempotency_key": uuid.New()}
	}
	base := "classes/" + class.String()
	policyURL, docs := base+"/policy", base+"/documents"
	fileURL := docs + "/" + file.String()
	pages := []map[string]any{{"page_number": 2, "text": "Triangle ABC"}}
	rule := map[string]any{"exam_lock_mode": "locked", "exam_lock_until": time.Now().UTC().Add(time.Hour), "allow_full_solutions": true, "custom_instructions": "Teach slowly contact@example.test"}
	for _, scopeID := range []uuid.UUID{foreign, tenant} {
		scope = scopeID
		call(other, "GET", policyURL, nil, 404)
		call(other, "GET", docs, nil, 404)
		call(other, "POST", fileURL+"/view-capability", nil, 404)
		input := run("bind")
		input["class_id"] = class
		call(other, "POST", "runs", input, 404)
	}
	call(student, "PUT", policyURL, rule, 403, `"1"`)
	call(student, "PUT", fileURL+"/pages", pages, 403)
	call(student, "POST", fileURL+"/view-capability", nil, 200)
	if signer.input.VersionID != "pdf-version" || signer.input.Expires != 5*time.Minute || signer.input.ContentDisposition != "inline" {
		t.Fatalf("invalid view target %+v", signer.input)
	}
	docRun := run("#class-doc question@example.test")
	docRun["class_id"] = class
	docRun["class_documents"] = []map[string]any{{"file_id": file, "pages": pages}}
	first := call(student, "POST", "runs", docRun, 200)
	threadID, assistantID := classRunIDs(t, first.Body.String())
	if !strings.Contains(first.Body.String(), `"citations":[`) || !strings.Contains(first.Body.String(), "[[cite:"+file.String()+"#p2]]") {
		t.Fatal("verified citation absent from stream", first.Body)
	}
	if !strings.Contains(call(student, "GET", docs, nil, 200).Body.String(), `"indexed_pages":0`) {
		t.Fatal("student text entered the shared index")
	}
	call(teacher, "PUT", fileURL+"/pages", pages, 204)
	if !strings.Contains(call(student, "GET", docs, nil, 200).Body.String(), `"indexed_pages":1`) {
		t.Fatal("confirmed page missing")
	}
	saved := call(teacher, "PUT", policyURL, rule, 200, `"1"`)
	if strings.Contains(saved.Body.String(), "contact@example.test") || saved.Header().Get("ETag") != `"2"` {
		t.Fatal("policy redaction or version failed", saved.Body)
	}
	call(teacher, "PUT", policyURL, rule, 412, `"1"`)
	for _, path := range []string{policyURL, "classes"} {
		if strings.Contains(call(student, "GET", path, nil, 200).Body.String(), "custom_instructions") {
			t.Fatal("student can read teacher guidance")
		}
	}
	if !strings.Contains(call(student, "GET", "usage", nil, 200).Body.String(), `"active_exam_lock"`) {
		t.Fatal("missing active lock")
	}
	for _, bound := range []bool{false, true} {
		input := run("test")
		if bound {
			input["thread_id"] = threadID
		}
		w := call(student, "POST", "runs", input, 403)
		if w.Header().Get("Retry-After") == "" || !strings.Contains(w.Body.String(), `"exam_locked"`) {
			t.Fatal("missing lock or cooldown", w.Body)
		}
	}
	educatorRun := run("#artifact-html")
	educatorRun["class_id"] = class
	artifactStream := call(teacher, "POST", "runs", educatorRun, 200)
	artifactThread, _ := classRunIDs(t, artifactStream.Body.String())
	var artifactID uuid.UUID
	if err := db.QueryRow(ctx, "SELECT id FROM tutorhub.lavie_artifacts WHERE thread_id=$1", artifactThread).Scan(&artifactID); err != nil {
		t.Fatal(err)
	}
	access := conversation.AccessContext{TenantID: tenant, ActorID: teacher, MembershipActive: true, OrganizationRoles: []policy.OrganizationRole{policy.OrganizationRoleTeacher}}
	direct, err := convos.CreateDirect(ctx, access, student.String()+"@example.test")
	if err != nil {
		t.Fatal(err)
	}
	classChat, err := convos.CreateClass(ctx, access, class)
	if err != nil {
		t.Fatal(err)
	}
	call(teacher, "GET", "threads/"+threadID.String(), nil, 404)
	for _, test := range []struct {
		who, receiver, chat uuid.UUID
		kind                string
		source              any
	}{
		{student, teacher, direct.Conversation.ID, "turn", map[string]any{"thread_id": threadID, "assistant_message_id": assistantID}},
		{teacher, student, classChat.Conversation.ID, "artifact", map[string]any{"thread_id": artifactThread, "artifact_id": artifactID, "version": 1}},
	} {
		input := map[string]any{"conversation_id": test.chat, "client_message_id": uuid.New(), "pin_on_create": true, "note": "review mail@example.test", test.kind: test.source}
		// A legitimate conversation peer still cannot copy a private source
		// owned by the other party. A fresh key reaches source authorization.
		copyRequest := map[string]any{"conversation_id": test.chat, "client_message_id": uuid.New(), test.kind: test.source}
		call(test.receiver, "POST", "shares", copyRequest, 404)
		if test.kind == "artifact" {
			for _, status := range []string{"streaming", "blocked"} {
				exec("UPDATE tutorhub.lavie_messages SET status=$2 WHERE thread_id=$1 AND role='assistant'", artifactThread, status)
				call(test.who, "POST", "shares", copyRequest, 404)
			}
			exec("UPDATE tutorhub.lavie_messages SET status='complete' WHERE thread_id=$1 AND role='assistant'", artifactThread)
			exec("UPDATE tutorhub.lavie_artifact_versions SET valid=false WHERE artifact_id=$1 AND version=1", artifactID)
			call(test.who, "POST", "shares", copyRequest, 404)
			exec("UPDATE tutorhub.lavie_artifact_versions SET valid=true WHERE artifact_id=$1 AND version=1", artifactID)
		}
		created := call(test.who, "POST", "shares", input, 201)
		var message conversation.Message
		if json.Unmarshal(created.Body.Bytes(), &message) != nil || message.ID == uuid.Nil || message.Pinned == nil || message.LavieShare == nil || message.Embed != nil {
			t.Fatal("invalid share projection", created.Body)
		}
		call(test.who, "POST", "shares", input, 200)
		input["note"] = "review another@example.test"
		call(test.who, "POST", "shares", input, 409)
		input["note"] = "review mail@example.test"
		checkListPreview := func(active bool) {
			t.Helper()
			preview := call(test.receiver, "GET", "/api/v1/conversations", nil, 200)
			var page conversation.Page
			if err := json.Unmarshal(preview.Body.Bytes(), &page); err != nil {
				t.Fatal(err)
			}
			for _, chat := range page.Items {
				if chat.ID != test.chat {
					continue
				}
				m := chat.LastMessage
				if m == nil || m.MessageID != message.ID {
					t.Fatal("missing share preview")
				}
				if active {
					if m.Kind == nil || *m.Kind != "lavie_share" || m.Excerpt == nil || *m.Excerpt != "" {
						t.Fatal("active share preview exposed snapshot or lost its kind")
					}
				} else if m.Kind != nil || m.Excerpt != nil || m.State != "deleted" {
					t.Fatal("recalled share still visible in preview")
				}
				return
			}
			t.Fatal("conversation missing from list")
		}
		checkListPreview(true)
		detail := "shares/" + message.ID.String()
		got := call(test.receiver, "GET", detail, nil, 200).Body.String()
		if strings.Contains(got, "@example.test") || strings.Contains(got, "thread_id") || !strings.Contains(got, `"share_kind":"`+test.kind+`"`) {
			t.Fatal("invalid snapshot", got)
		}
		if test.kind == "turn" && !strings.Contains(got, `"answer_text":`) || test.kind == "artifact" && !strings.Contains(got, `"artifact_sha256":`) {
			t.Fatal("snapshot missing source", got)
		}
		call(other, "GET", detail, nil, 404)
		call(test.who, "DELETE", "/api/v1/conversations/"+test.chat.String()+"/messages/"+message.ID.String(), map[string]any{"expected_version": message.Version}, 200)
		call(test.receiver, "GET", detail, nil, 404)
		call(test.who, "POST", "shares", input, 404)
		checkListPreview(false)
	}
	for _, state := range []string{"invited", "suspended", "left", "removed"} {
		exec(`UPDATE tutorhub.class_enrollments SET status=$1,joined_at=CASE WHEN $1='invited' THEN NULL ELSE created_at END,
			suspended_at=CASE WHEN $1='suspended' THEN now() END,left_at=CASE WHEN $1='left' THEN now() END,
			removed_at=CASE WHEN $1='removed' THEN now() END,updated_at=now() WHERE class_id=$2`, state, class)
		input := run("attach")
		input["class_id"] = class
		call(student, "POST", "runs", input, 404)
		input = run("continue")
		input["thread_id"] = threadID
		call(student, "POST", "runs", input, 404)
		call(student, "GET", policyURL, nil, 404)
		call(student, "GET", docs, nil, 404)
	}
	call(student, "GET", "threads/"+threadID.String(), nil, 200)
	call(student, "DELETE", "threads/"+threadID.String(), nil, 204)
}

func classRunIDs(t *testing.T, stream string) (uuid.UUID, uuid.UUID) {
	t.Helper()
	if !strings.Contains(stream, "event: run.completed") {
		t.Fatal("run did not complete", stream)
	}
	for _, line := range strings.Split(stream, "\n") {
		if data, ok := strings.CutPrefix(line, "data: "); ok {
			var start struct {
				ThreadID    uuid.UUID `json:"thread_id"`
				AssistantID uuid.UUID `json:"assistant_message_id"`
			}
			if json.Unmarshal([]byte(data), &start) == nil && start.AssistantID != uuid.Nil {
				return start.ThreadID, start.AssistantID
			}
		}
	}
	t.Fatal("missing run.started", stream)
	return uuid.Nil, uuid.Nil
}
