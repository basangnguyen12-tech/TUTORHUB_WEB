//go:build integration

package httpapi

import (
	"bufio"
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// Separate authenticated clients share one service so the tool-result POST can
// arrive before the original /runs response has finished streaming.
type lavieTestClient struct {
	server *httptest.Server
	prefix string
	tenant uuid.UUID
}

func (c lavieTestClient) request(t *testing.T, method, path string, body any, want int, adjust ...func(*http.Request)) *http.Response {
	t.Helper()
	var data io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatal(err)
		}
		data = bytes.NewReader(encoded)
	}
	if !strings.HasPrefix(path, "/api/") {
		path = c.prefix + path
	}
	req, err := http.NewRequestWithContext(t.Context(), method, c.server.URL+path, data)
	if err != nil {
		t.Fatal(err)
	}
	req.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
	req.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
	req.Header.Set(csrfHeader, "csrf-token")
	req.Header.Set("X-Active-Tenant-ID", c.tenant.String())
	req.Header.Set("Content-Type", "application/json")
	for _, f := range adjust {
		f(req)
	}
	response, err := c.server.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { response.Body.Close() })
	if response.StatusCode != want || response.Header.Get(requestIDHeader) == "" {
		var p Problem
		_ = json.NewDecoder(response.Body).Decode(&p)
		t.Fatalf("%s %s returned HTTP %d (%s), want %d", method, strings.Split(path, "?")[0], response.StatusCode, p.Code, want)
	}
	return response
}

func lavieTestBody(t *testing.T, r *http.Response) []byte {
	t.Helper()
	defer r.Body.Close()
	b, err := io.ReadAll(r.Body)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func awaitLavieFrame(t *testing.T, scanner *bufio.Scanner, want string, value any) {
	t.Helper()
	var event string
	for scanner.Scan() {
		line := scanner.Text()
		if name, ok := strings.CutPrefix(line, "event: "); ok {
			event = name
			continue
		}
		if data, ok := strings.CutPrefix(line, "data: "); ok && event == want {
			if err := json.Unmarshal([]byte(data), value); err != nil {
				t.Fatal(err)
			}
			return
		}
	}
	t.Fatalf("expected SSE %s (scan error %v)", want, scanner.Err())
}

func TestLavieToolsAndImagesHTTPPostgres(t *testing.T) {
	db := classroomTestDatabase(t)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := db.Exec(t.Context(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	tenant, student, teacher, class := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	exec("INSERT INTO tutorhub.tenants(id,slug,name) VALUES($1,$2,'Tools')", tenant, "tools-"+tenant.String())
	for id, role := range map[uuid.UUID]string{student: "student", teacher: "teacher"} {
		exec("INSERT INTO tutorhub.users(id,email,display_name) VALUES($1,$2,'Sample member')", id, id.String()+"@example.test")
		exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,$3,'active',now())", tenant, id, role)
	}
	exec("INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone) VALUES($1,$2,$3,'DATA','Data','active','Asia/Ho_Chi_Minh')", class, tenant, teacher)
	exec("INSERT INTO tutorhub.class_enrollments(tenant_id,class_id,user_id,class_role,status,enrolled_by,joined_at) VALUES($1,$2,$3,'student','active',$4,now())", tenant, class, student, teacher)
	exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'lavie_ai',true,$2)", tenant, teacher)
	controls, err := featurecontrol.NewPostgresRepository(db, 5*time.Second, policy.NewEngine(), featurecontrol.NewDefaultCatalog())
	if err != nil {
		t.Fatal(err)
	}
	cfg := config.LavieConfig{Provider: "fake", ModelStandard: "standard", ModelFast: "fast", ModelDeep: "deep", ModelImage: "gpt-image-2", ImageMicros: 53000, BudgetMicros: 20_000_000}
	chat, mod, err := lavie.NewProviders("test", cfg)
	if err != nil {
		t.Fatal(err)
	}
	store := lavie.NewStore(db, controls, controls, 5*time.Second)
	svc := lavie.NewService(store, cfg, chat, mod, nil).WithAttachments(lavie.NewAttachmentService(store, "test", nil)).WithImageProvider(chat.(lavie.ImageProvider))
	client := func(who uuid.UUID, role string) lavieTestClient {
		principal := identity.Principal{SessionID: uuid.New(), User: identity.User{ID: who, Locale: "vi"}, ActiveTenant: &identity.Tenant{ID: tenant, Role: role, IsActive: true}}
		server := httptest.NewServer(NewHandlerWithOptions(config.Config{Environment: "test"}, slog.New(slog.NewTextHandler(io.Discard, nil)), Options{Identity: &fakeIdentityService{principal: principal}, Lavie: svc}))
		t.Cleanup(server.Close)
		server.Client().Timeout = 10 * time.Second
		return lavieTestClient{server, "/api/v1/tenants/" + tenant.String() + "/lavie/", tenant}
	}
	owner, other := client(student, "student"), client(teacher, "teacher")
	run := func(text string) map[string]any {
		return map[string]any{"mode": "tutor", "action": "send", "text": text, "idempotency_key": uuid.New(), "client_thread_id": uuid.New()}
	}

	t.Run("submit on active stream and replay", func(t *testing.T) {
		input := run("#analyze")
		input["client_tools"] = []string{"run_python"}
		stream := owner.request(t, "POST", "runs", input, 200)
		scan := bufio.NewScanner(stream.Body)
		var start struct {
			Thread    uuid.UUID `json:"thread_id"`
			Assistant uuid.UUID `json:"assistant_message_id"`
		}
		var call struct {
			ID    string `json:"call_id"`
			Name  string
			Round int
			Input struct{ Code string }
		}
		awaitLavieFrame(t, scan, "run.started", &start)
		awaitLavieFrame(t, scan, "tool.call", &call)
		if start.Assistant == uuid.Nil || call.ID == "" || call.Name != "run_python" || call.Round != 1 || call.Input.Code == "" {
			t.Fatal("malformed tool call")
		}
		path := "runs/" + start.Assistant.String() + "/tool-results"
		result := map[string]any{"call_id": call.ID, "status": "completed", "duration_ms": 100, "stdout": "42"}
		other.request(t, "POST", path, result, 404)
		owner.request(t, "POST", path, result, 403, func(r *http.Request) { r.Header.Del(csrfHeader) })
		owner.request(t, "POST", path, result, 404, func(r *http.Request) { r.Header.Set("X-Active-Tenant-ID", uuid.NewString()) })
		owner.request(t, "POST", path, map[string]any{"call_id": "other-call", "status": "completed"}, 409)
		owner.request(t, "POST", path, map[string]any{"call_id": call.ID, "status": "completed", "stdout": strings.Repeat("é", 32769)}, 422)
		owner.request(t, "POST", path, result, 204)
		var terminal struct {
			Status  string
			Message struct {
				Tools []struct {
					ID     string `json:"call_id"`
					Stdout string `json:"stdout_excerpt"`
				} `json:"tool_executions"`
			} `json:"assistant_message"`
		}
		awaitLavieFrame(t, scan, "run.completed", &terminal)
		if terminal.Status != "complete" || len(terminal.Message.Tools) != 1 || terminal.Message.Tools[0].ID != call.ID || terminal.Message.Tools[0].Stdout != "42" {
			t.Fatal("terminal tool receipt mismatch")
		}
		stream.Body.Close()
		owner.request(t, "POST", path, result, 204)
		saved := lavieTestBody(t, owner.request(t, "GET", "threads/"+start.Thread.String(), nil, 200))
		replay := lavieTestBody(t, owner.request(t, "POST", "runs", input, 200))
		if !bytes.Contains(saved, []byte(`"tool_executions":[`)) || !bytes.Contains(saved, []byte(call.ID)) || !bytes.Contains(replay, []byte(call.ID)) || bytes.Contains(replay, []byte("event: tool.call")) {
			t.Fatal("tool history did not replay durably")
		}
	})
	t.Run("generation requires confirmation and authenticated downloads", func(t *testing.T) {
		plain := run("#image")
		imageRun := func() map[string]any {
			input := run("Draw a coordinate grid")
			input["image_generation"] = map[string]string{"aspect_ratio": "16:9"}
			return input
		}
		disabled := lavieTestBody(t, owner.request(t, "POST", "runs", imageRun(), 403))
		if !bytes.Contains(disabled, []byte(`"feature_disabled"`)) {
			t.Fatal("wrong disabled feature response")
		}
		usage := lavieTestBody(t, owner.request(t, "GET", "usage", nil, 200))
		if !bytes.Contains(usage, []byte(`"images_out"`)) {
			t.Fatal("missing daily image usage with feature disabled")
		}
		exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'lavie_image_generation',true,$2)", tenant, teacher)
		suggested := lavieTestBody(t, owner.request(t, "POST", "runs", plain, 200))
		if bytes.Contains(suggested, []byte("event: image.")) {
			t.Fatal("unconfirmed chat generated an image")
		}
		policyURL := "classes/" + class.String() + "/policy"
		lock := map[string]any{"allow_full_solutions": true, "exam_lock_mode": "locked", "exam_lock_until": time.Now().UTC().Add(time.Hour), "custom_instructions": ""}
		other.request(t, "PUT", policyURL, lock, 200, func(r *http.Request) { r.Header.Set("If-Match", `"1"`) })
		blocked := owner.request(t, "POST", "runs", imageRun(), 403)
		if blocked.Header.Get("Retry-After") == "" || !bytes.Contains(lavieTestBody(t, blocked), []byte(`"exam_locked"`)) {
			t.Fatal("image request bypassed student exam lock")
		}
		exec("UPDATE tutorhub.lavie_class_policies SET exam_lock_until=now()-interval '1 minute' WHERE tenant_id=$1 AND class_id=$2", tenant, class)
		for _, actor := range []lavieTestClient{owner, other} {
			stream := lavieTestBody(t, actor.request(t, "POST", "runs", imageRun(), 200))
			scan := bufio.NewScanner(bytes.NewReader(stream))
			var start, done struct {
				ID uuid.UUID `json:"image_id"`
			}
			awaitLavieFrame(t, scan, "image.started", &start)
			awaitLavieFrame(t, scan, "image.completed", &done)
			if start.ID == uuid.Nil || start.ID != done.ID {
				t.Fatal("image receipt mismatch")
			}
			thread, message := classRunIDs(t, string(stream))
			if actor.server != owner.server {
				continue
			}
			base := "images/" + done.ID.String()
			capPath := base + "/download-capability"
			other.request(t, "GET", capPath, nil, 404)
			exec("UPDATE tutorhub.tenant_feature_overrides SET enabled=false WHERE tenant_id=$1 AND feature_key='lavie_ai'", tenant)
			other.request(t, "GET", capPath, nil, 404)
			exec("UPDATE tutorhub.tenant_feature_overrides SET enabled=true WHERE tenant_id=$1 AND feature_key='lavie_ai'", tenant)
			owner.request(t, "GET", base+"/content", nil, 404)
			var last string
			for _, mode := range []string{"inline", "attachment"} {
				issue := owner.request(t, "GET", capPath+"?disposition="+mode, nil, 200)
				var cap struct {
					URL    string
					Expiry time.Time `json:"expires_at"`
				}
				if err := json.NewDecoder(issue.Body).Decode(&cap); err != nil {
					t.Fatal(err)
				}
				issue.Body.Close()
				remaining := time.Until(cap.Expiry)
				if remaining <= 115*time.Second || remaining > 120*time.Second {
					t.Fatalf("unexpected capability TTL %v", remaining)
				}
				download := owner.request(t, "GET", cap.URL, nil, 200)
				if download.Header.Get("Content-Disposition") != mode || download.Header.Get("Content-Type") != "image/png" || !bytes.Contains(lavieTestBody(t, download), []byte("Software\x00Lavie AI (AI-generated)")) {
					t.Fatal("disposition, MIME or PNG provenance missing")
				}
				other.request(t, "GET", cap.URL, nil, 404)
				parsed, err := url.Parse(cap.URL)
				if err != nil {
					t.Fatal(err)
				}
				q := parsed.Query()
				if mode == "inline" {
					q.Set("disposition", "attachment")
				} else {
					q.Set("disposition", "inline")
				}
				parsed.RawQuery = q.Encode()
				owner.request(t, "GET", parsed.String(), nil, 404)
				last = cap.URL
			}
			exec("UPDATE tutorhub.lavie_messages SET status='blocked' WHERE id=$1", message)
			owner.request(t, "GET", capPath, nil, 404)
			owner.request(t, "GET", last, nil, 404)
			exec("UPDATE tutorhub.lavie_messages SET status='complete' WHERE id=$1", message)
			exec("UPDATE tutorhub.lavie_threads SET hidden_at=now() WHERE id=$1", thread)
			owner.request(t, "GET", capPath, nil, 404)
			owner.request(t, "GET", last, nil, 404)
		}
	})
}
