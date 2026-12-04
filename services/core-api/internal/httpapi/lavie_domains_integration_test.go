//go:build integration

package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/calendar"
	"github.com/tutorhub-v2/core-api/internal/modules/classroom"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

func TestLavieSkillsAndActionDecisionsPostgres(t *testing.T) {
	ctx := t.Context()
	db := classroomTestDatabase(t)
	must := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	exec := func(q string, args ...any) { t.Helper(); _, err := db.Exec(ctx, q, args...); must(err) }
	count := func(table string, want int) {
		t.Helper()
		var n int
		must(db.QueryRow(ctx, "SELECT count(*) FROM tutorhub."+table).Scan(&n))
		if n != want {
			t.Fatalf("%s got %d, want %d", table, n, want)
		}
	}
	tenant, foreign, teacher, student, class := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	for _, id := range []uuid.UUID{tenant, foreign} {
		exec("INSERT INTO tutorhub.tenants(id,slug,name) VALUES($1,$2,'School')", id, "lv-"+id.String())
	}
	for id, role := range map[uuid.UUID]string{teacher: "teacher", student: "student"} {
		exec("INSERT INTO tutorhub.users(id,email,display_name) VALUES($1,$2,'Member')", id, id.String()+"@example.test")
		exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,$3,'active',now())", tenant, id, role)
	}
	exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'teacher','active',now())", foreign, teacher)
	exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,'lavie_ai',true,$2),($1,'conversations',true,$2)", tenant, teacher)
	exec("INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone) VALUES($1,$2,$3,'GEOM','Geometry','active','UTC'),(gen_random_uuid(),$2,$3,'OTHER','Unrelated','active','UTC')", class, tenant, teacher)
	exec("INSERT INTO tutorhub.class_enrollments(tenant_id,class_id,user_id,class_role,status,enrolled_by,joined_at) VALUES($1,$2,$3,'student','active',$4,now())", tenant, class, student, teacher)
	timeout := 8 * time.Second
	engine := policy.NewEngine()
	controls, err := featurecontrol.NewPostgresRepository(db, timeout, engine, featurecontrol.NewDefaultCatalog())
	must(err)
	repo, err := conversation.NewPostgresRepository(db, timeout, engine, controls)
	must(err)
	chats, err := conversation.NewService(repo)
	must(err)
	calRepo, err := calendar.NewPostgresRepository(db, timeout, engine)
	must(err)
	cal, err := calendar.NewService(calRepo, time.Now)
	must(err)
	classes, err := classroom.NewService(classroom.NewPostgresRepository(db, timeout, engine, controls), engine)
	must(err)
	cfg := config.LavieConfig{Provider: "fake", ModelFast: "fast", ModelStandard: "standard", ModelDeep: "deep", BudgetMicros: 50_000_000}
	chat, mod, err := lavie.NewProviders("test", cfg)
	must(err)
	store := lavie.NewStore(db, controls, controls, timeout)
	service := lavie.NewService(store, cfg, chat, mod, nil).WithLearningDomains(NewLavieDomains(cal, classes, chats, engine, controls, timeout))
	auth := &fakeIdentityService{}
	handler := NewHandlerWithOptions(config.Config{Environment: "test"}, slog.New(slog.NewTextHandler(io.Discard, nil)), Options{Identity: auth, Lavie: service})
	decide := func(scope, user, id uuid.UUID, action, body string, want int) lavie.ActionProposal {
		t.Helper()
		role := "student"
		if user == teacher {
			role = "teacher"
		}
		auth.principal = identity.Principal{SessionID: uuid.New(), User: identity.User{ID: user, Locale: "vi"}, ActiveTenant: &identity.Tenant{ID: scope, Role: role, IsActive: true}}
		r := httptest.NewRequest("POST", "/api/v1/tenants/"+scope.String()+"/lavie/actions/"+id.String()+"/"+action, strings.NewReader(body))
		r.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
		r.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
		r.Header.Set(csrfHeader, "csrf-token")
		r.Header.Set("X-Active-Tenant-ID", scope.String())
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != want {
			t.Fatalf("%s got %d want %d: %s", action, w.Code, want, w.Body.String())
		}
		var p lavie.ActionProposal
		if want == 200 {
			must(json.Unmarshal(w.Body.Bytes(), &p))
		}
		return p
	}
	actor := func(id uuid.UUID) lavie.Actor { return lavie.Actor{Tenant: tenant, User: id, Locale: "vi"} }
	run := func(user uuid.UUID, command string, bound bool) lavie.Message {
		t.Helper()
		in := lavie.RunInput{Action: "send", Mode: "tutor", Text: command, Key: uuid.New()}
		if bound {
			in.ClassID = &class
		}
		var m lavie.Message
		var thread uuid.UUID
		must(service.Run(ctx, actor(user), in, func(event string, data any) error {
			switch event {
			case "run.started":
				thread = data.(map[string]any)["thread_id"].(uuid.UUID)
			case "run.completed":
				m = data.(map[string]any)["assistant_message"].(lavie.Message)
			case "run.error":
				t.Errorf("failed %s: %v", command, data)
			}
			return nil
		}))
		if m.Status != "complete" || strings.Contains(m.Content, "<lavie-") {
			t.Fatalf("%s incomplete or exposed markup: %+v", command, m)
		}
		d, e := service.Detail(ctx, actor(user), thread)
		must(e)
		if len(d.Messages) != 2 || len(d.Messages[1].ActionProposals) != len(m.ActionProposals) || len(d.Messages[1].SkillExecutions) != len(m.SkillExecutions) {
			t.Fatalf("missing detail projection for %s", command)
		}
		return m
	}
	proposal := func(user uuid.UUID, cmd string, bound bool) uuid.UUID {
		t.Helper()
		m := run(user, cmd, bound)
		if len(m.ActionProposals) != 1 {
			t.Fatalf("expected proposal for %s: %+v", cmd, m)
		}
		p := m.ActionProposals[0]
		if p.Status != "pending" || p.TargetClassID != class || p.MessageOffset < 0 || p.MessageOffset >= len(m.Content) || !strings.HasPrefix(m.Content[p.MessageOffset:], "\n[[action:"+p.ID.String()+"]]\n") {
			t.Fatalf("bad proposal or UTF-8 offset: %+v %q", p, m.Content)
		}
		return p.ID
	}
	ann := proposal(teacher, "#propose-announcement", true)
	poll := proposal(teacher, "#propose-poll", true)
	session := proposal(teacher, "#propose-session", true)
	refused := proposal(student, "#propose-session", false)
	badPin := proposal(student, "#propose-announcement", true)
	before := run(student, "#classes", false)
	if len(before.SkillExecutions) != 2 || before.SkillExecutions[0].ItemCount != 1 || strings.Contains(before.Content, "Unrelated") {
		t.Fatalf("unexpected class access: %+v", before)
	}
	for _, action := range []string{"confirm", "dismiss"} {
		decide(tenant, student, ann, action, "", 404)
		decide(foreign, teacher, ann, action, "", 404)
	}
	decide(tenant, student, refused, "confirm", "", 403)
	decide(tenant, student, badPin, "confirm", `{"payload":{"content":"Notice","pin_on_create":true}}`, 403)
	exec("UPDATE tutorhub.class_enrollments SET status='suspended',suspended_at=now(),updated_at=now() WHERE class_id=$1 AND user_id=$2", class, student)
	decide(tenant, student, badPin, "confirm", "", 403)
	exec("UPDATE tutorhub.class_enrollments SET status='active',suspended_at=NULL,updated_at=now() WHERE class_id=$1 AND user_id=$2", class, student)
	decide(tenant, teacher, ann, "confirm", `{"payload":{"content":"#blocked"}}`, 422)
	for _, table := range []string{"conversations", "messages", "message_polls", "class_sessions"} {
		count(table, 0)
	}
	first := decide(tenant, teacher, ann, "confirm", `{"payload":{"content":"Geometry review contact trial@example.test","pin_on_create":true}}`, 200)
	if strings.Contains(first.Payload.Content, "@") || !first.Payload.PinOnCreate {
		t.Fatal("edited announcement was not scrubbed and saved")
	}
	start := time.Now().UTC().Truncate(time.Hour).Add(48 * time.Hour)
	edit, _ := json.Marshal(map[string]any{"payload": map[string]any{"title": "Review lesson", "starts_at": start, "ends_at": start.Add(time.Hour), "timezone": "UTC"}})
	decide(tenant, teacher, poll, "confirm", "", 200)
	// A session has no client message key. Race two confirmations against
	// the row lock and require both callers to see the very same commit.
	type decision struct {
		p   lavie.ActionProposal
		err error
	}
	results := make(chan decision, 2)
	var input lavie.ConfirmActionInput
	must(json.Unmarshal(edit, &input))
	for range 2 {
		go func() { p, e := service.ConfirmAction(ctx, actor(teacher), session, input); results <- decision{p, e} }()
	}
	one, two := <-results, <-results
	must(one.err)
	must(two.err)
	if one.p.ResultResourceID == nil || two.p.ResultResourceID == nil || *one.p.ResultResourceID != *two.p.ResultResourceID {
		t.Fatal("concurrent session replay mismatch")
	}
	for _, id := range []uuid.UUID{ann, poll, session} {
		replay := decide(tenant, teacher, id, "confirm", "", 200)
		if replay.Status != "confirmed" || replay.ResultResourceID == nil || replay.Version != 2 {
			t.Fatalf("replay: %+v", replay)
		}
		decide(tenant, teacher, id, "dismiss", "", 409)
	}
	count("messages", 2)
	count("message_polls", 1)
	count("message_pins", 1)
	count("class_sessions", 1)
	board := run(student, "#classes", false)
	if len(board.SkillExecutions) != 2 || board.SkillExecutions[1].ItemCount != 2 || !strings.Contains(board.Content, "Geometry review") || strings.Contains(board.Content, "trial@example.test") {
		t.Fatalf("board projection: %+v", board)
	}
	schedule := run(student, "#schedule", false)
	if len(schedule.SkillExecutions) != 1 || schedule.SkillExecutions[0].ItemCount != 1 || len(schedule.FollowUpSuggestions) != 2 || !strings.Contains(schedule.Content, "Review lesson") {
		t.Fatalf("schedule: %+v", schedule)
	}
	decide(tenant, student, badPin, "dismiss", "", 200)
	decide(tenant, student, badPin, "confirm", "", 409)
	exec("INSERT INTO tutorhub.lavie_class_policies(tenant_id,class_id,exam_lock_mode,exam_lock_until,updated_by_user_id) VALUES($1,$2,'locked',now()+interval '1 hour',$3)", tenant, class, teacher)
	if err := service.Run(ctx, actor(student), lavie.RunInput{Action: "send", Mode: "tutor", Text: "#schedule", Key: uuid.New()}, func(string, any) error { return nil }); !errors.Is(err, lavie.ErrExamLocked) {
		t.Fatalf("exam run: %v", err)
	}
	if _, err := service.ConfirmAction(ctx, actor(student), refused, lavie.ConfirmActionInput{}); !errors.Is(err, lavie.ErrExamLocked) {
		t.Fatalf("exam confirm: %v", err)
	}
	if _, err := service.DismissAction(ctx, actor(student), refused); !errors.Is(err, lavie.ErrExamLocked) {
		t.Fatalf("exam dismiss: %v", err)
	}
}
