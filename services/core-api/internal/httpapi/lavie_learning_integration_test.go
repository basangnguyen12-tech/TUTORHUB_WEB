//go:build integration

package httpapi

import (
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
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

func TestLavieLearningHTTPPostgres(t *testing.T) {
	db := classroomTestDatabase(t)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := db.Exec(t.Context(), sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	tenant, foreign, owner, other, class := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	for _, id := range []uuid.UUID{owner, other} {
		exec("INSERT INTO tutorhub.users(id,email,display_name) VALUES($1,$2,'Teacher')", id, id.String()+"@example.test")
	}
	for _, id := range []uuid.UUID{tenant, foreign} {
		exec("INSERT INTO tutorhub.tenants(id,slug,name) VALUES($1,$2,'Learning')", id, "test-"+id.String())
		for _, user := range []uuid.UUID{owner, other} {
			exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'teacher','active',now())", id, user)
		}
		exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'lavie_ai',true,$2)", id, owner)
	}
	exec("INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone) VALUES($1,$2,$3,'ALG','Algebra','active','UTC')", class, tenant, owner)
	controls, err := featurecontrol.NewPostgresRepository(db, 5*time.Second, policy.NewEngine(), featurecontrol.NewDefaultCatalog())
	if err != nil {
		t.Fatal(err)
	}
	lc := config.LavieConfig{Provider: "fake", ModelFast: "fast", ModelStandard: "standard", ModelDeep: "deep", BudgetMicros: 50_000_000}
	chat, moderation, err := lavie.NewProviders("test", lc)
	if err != nil {
		t.Fatal(err)
	}
	service := lavie.NewService(lavie.NewStore(db, controls, controls, 5*time.Second), lc, chat, moderation, nil)
	auth := &fakeIdentityService{}
	h := NewHandlerWithOptions(config.Config{Environment: "test"}, slog.New(slog.NewTextHandler(io.Discard, nil)), Options{Identity: auth, Lavie: service})
	scope, user := tenant, owner
	csrf := true
	call := func(method, path, body string, want int, version ...string) string {
		t.Helper()
		auth.principal = identity.Principal{SessionID: uuid.New(), User: identity.User{ID: user, Email: user.String() + "@example.test", Locale: "vi"}, ActiveTenant: &identity.Tenant{ID: scope, Role: "teacher", IsActive: true}}
		r := httptest.NewRequest(method, "/api/v1/tenants/"+scope.String()+"/lavie/"+path, strings.NewReader(body))
		r.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
		r.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
		if csrf {
			r.Header.Set(csrfHeader, "csrf-token")
		}
		r.Header.Set("X-Active-Tenant-ID", scope.String())
		r.Header.Set("Content-Type", "application/json")
		if len(version) > 0 {
			r.Header.Set("If-Match", version[0])
		}
		w := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder(), flushed: make(chan struct{}, 1)}
		h.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s %s got %d want %d: %s", method, path, w.Code, want, w.Body.String())
		}
		return w.Body.String()
	}
	idOf := func(body string) string {
		t.Helper()
		var item struct {
			ID uuid.UUID `json:"id"`
		}
		if json.Unmarshal([]byte(body), &item) != nil || item.ID == uuid.Nil {
			t.Fatalf("missing id: %s", body)
		}
		return item.ID.String()
	}
	const version = `"1"`
	const enable = `{"enabled":true}`
	const archive = `{"archived":true}`
	const review = `{"outcome":"good"}`
	const memory = `{"subject":"math","content":"Use fractions"`
	const mistake = `{"subject":"math","topic":"Adding fractions","prompt_summary":"Add","mistake_summary":"Wrong denominator","correction_hint":"Use a common denominator"`
	var defaults lavie.MemoryList
	if err := json.Unmarshal([]byte(call("GET", "memories", "", 200)), &defaults); err != nil || defaults.Enabled || defaults.Version != 1 || len(defaults.Items) != 0 {
		t.Fatalf("unexpected defaults %+v %v", defaults, err)
	}
	call("PUT", "memories/preferences", enable, 422)
	call("PUT", "memories/preferences", enable, 200, version)
	call("PUT", "memories/preferences", enable, 412, version)
	mem := "memories/" + idOf(call("POST", "memories", memory+"}", 201))
	item := "mistakes/" + idOf(call("POST", "mistakes", mistake+"}", 201))
	run := fmt.Sprintf(`{"action":"send","mode":"tutor","text":"#propose-announcement","class_id":"%s","idempotency_key":"%s"}`, class, uuid.New())
	stream := call("POST", "runs", run, 200)
	thread, message := classRunIDs(t, stream)
	if strings.Contains(stream, "<lavie-action") || !strings.Contains(stream, "action_proposals") {
		t.Fatal("expected a projected proposal")
	}
	var proposal uuid.UUID
	if err := db.QueryRow(t.Context(), "SELECT id FROM tutorhub.lavie_action_proposals WHERE message_id=$1", message).Scan(&proposal); err != nil {
		t.Fatal(err)
	}
	action := "actions/" + proposal.String()
	csrf = false
	call("POST", action+"/confirm", "", 403)
	call("POST", action+"/dismiss", "", 403)
	call("POST", "memories/clear", "", 403)
	call("POST", item+"/review", review, 403)
	csrf = true
	for _, actor := range []struct{ tenant, user uuid.UUID }{{tenant, other}, {foreign, owner}} {
		scope, user = actor.tenant, actor.user
		call("PATCH", mem, enable, 404, version)
		call("DELETE", mem, "", 404)
		call("POST", "memories", memory+fmt.Sprintf(`,"source_thread_id":"%s"}`, thread), 404)
		call("PATCH", item, archive, 404, version)
		call("POST", item+"/review", review, 404)
		call("DELETE", item, "", 404)
		call("POST", "mistakes", mistake+fmt.Sprintf(`,"source_thread_id":"%s","source_message_id":"%s"}`, thread, message), 404)
		call("POST", action+"/confirm", "", 404)
		call("POST", action+"/dismiss", "", 404)
		for _, list := range []string{"memories", "mistakes"} {
			var response struct {
				Items   []json.RawMessage `json:"items"`
				Enabled bool              `json:"enabled"`
			}
			if json.Unmarshal([]byte(call("GET", list, "", 200)), &response) != nil || response.Items == nil || len(response.Items) != 0 || response.Enabled {
				t.Fatalf("non-private %s", list)
			}
		}
		call("PUT", "memories/preferences", enable, 200, version)
		call("POST", "memories/clear", "", 200)
	}
	scope, user = tenant, owner
	call("PATCH", mem, `{"enabled":false,"content":null}`, 422, version)
	call("POST", action+"/confirm", `{"payload":null}`, 422)
	call("PATCH", mem, `{"enabled":false}`, 200, version)
	call("PATCH", mem, enable, 412, version)
	call("DELETE", mem, "", 204)
	call("POST", "memories", memory+"}", 201)
	if !strings.Contains(call("POST", "memories/clear", "", 200), `"cleared_count":1`) {
		t.Fatal("wrong clear count")
	}
	call("GET", "mistakes?due_only=false&subject=math&archived=false&limit=1", "", 200)
	call("GET", "mistakes?due_only=true&due_only=false", "", 422)
	call("PATCH", item, archive, 200, version)
	call("PATCH", item, archive, 412, version)
	call("PATCH", item, `{"archived":false}`, 200, `"2"`)
	call("POST", item+"/review", review, 200)
	call("DELETE", item, "", 204)
	call("POST", action+"/confirm", `{"payload":{"content":"a","content":"b"}}`, 422)
	call("POST", action+"/dismiss", "", 200)
	if !strings.Contains(call("POST", action+"/confirm", "", 409), "proposal_already_decided") {
		t.Fatal("missing decision conflict")
	}
}
