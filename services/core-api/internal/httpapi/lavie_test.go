package httpapi

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
)

type deadlineRecorder struct {
	*httptest.ResponseRecorder
	deadlines []time.Time
	flushed   chan struct{}
}

func (w *deadlineRecorder) SetWriteDeadline(t time.Time) error {
	w.deadlines = append(w.deadlines, t)
	return nil
}
func (w *deadlineRecorder) Flush() {
	w.ResponseRecorder.Flush()
	select {
	case w.flushed <- struct{}{}:
	default:
	}
}

func TestLavieSSEThroughStatusRecorder(t *testing.T) {
	raw := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder(), flushed: make(chan struct{}, 8)}
	w := &statusRecorder{ResponseWriter: raw}
	writer := newSSEWriter(t.Context(), w, 5*time.Millisecond, func() { t.Error("unexpected heartbeat failure") })
	if err := writer.Event("text.delta", map[string]any{"seq": 1, "text": "đề\n\n"}); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		select {
		case <-raw.flushed:
		case <-time.After(time.Second):
			t.Fatal("heartbeat did not flush")
		}
	}
	writer.Close()
	if len(raw.deadlines) < 2 || !raw.deadlines[1].After(raw.deadlines[0]) || time.Until(raw.deadlines[0]) < 28*time.Second || time.Until(raw.deadlines[0]) > 30*time.Second {
		t.Fatal("expected rolling deadlines", raw.deadlines)
	}
	if !raw.Flushed || w.status != http.StatusOK || !strings.Contains(raw.Body.String(), ": ka\n\n") || !strings.Contains(raw.Body.String(), `đề\n\n`) {
		t.Fatal(raw.Body)
	}
	if raw.Header().Get("Cache-Control") != "no-store, no-transform" || raw.Header().Get("X-Accel-Buffering") != "no" || raw.Header().Get("Content-Type") != "text/event-stream; charset=utf-8" {
		t.Fatal(raw.Header())
	}
	if lavie.RunDuration("deep") != 8*time.Minute || lavie.RunDuration("solve") != 5*time.Minute {
		t.Fatal("run caps")
	}
}

func TestLavieRequiresSessionTenantAssertionAndCSRF(t *testing.T) {
	tenant := uuid.New()
	id := &fakeIdentityService{principal: identity.Principal{SessionID: uuid.New(), User: identity.User{ID: uuid.New()}, ActiveTenant: &identity.Tenant{ID: tenant, Role: "student"}}}
	h := newAuthTestHandler(id, false)
	classPath := "classes/" + uuid.NewString()
	documentPath := classPath + "/documents/" + uuid.NewString()
	for _, test := range []struct {
		name, method, path, assert string
		session, csrf              bool
		status                     int
	}{
		{"session", "GET", "usage", tenant.String(), false, false, 401}, {"assertion", "GET", "threads", "", true, false, 404},
		{"wrong tenant", "GET", "threads", uuid.NewString(), true, false, 404}, {"csrf", "POST", "runs", tenant.String(), true, false, 403},
		{"configured service required", "POST", "runs", tenant.String(), true, true, 503},
		{"upload needs CSRF", "PUT", "attachments/" + uuid.NewString() + "/upload-bytes", tenant.String(), true, false, 403},
		{"finalize needs CSRF", "POST", "attachments/" + uuid.NewString() + "/finalize", tenant.String(), true, false, 403},
		{"download needs session", "GET", "attachments/" + uuid.NewString() + "/download-capability", tenant.String(), false, false, 401},
		{"artifacts need session", "GET", "threads/" + uuid.NewString() + "/artifacts", tenant.String(), false, false, 401},
		{"artifact version needs tenant assertion", "GET", "threads/" + uuid.NewString() + "/artifacts/" + uuid.NewString() + "/versions/1", "", true, false, 404},
		{"class list needs session", "GET", "classes", tenant.String(), false, false, 401},
		{"class policy needs tenant assertion", "GET", classPath + "/policy", "", true, false, 404},
		{"policy write needs CSRF", "PUT", classPath + "/policy", tenant.String(), true, false, 403},
		{"class documents need session", "GET", classPath + "/documents", tenant.String(), false, false, 401},
		{"view capability needs CSRF", "POST", documentPath + "/view-capability", tenant.String(), true, false, 403},
		{"page index needs CSRF", "PUT", documentPath + "/pages", tenant.String(), true, false, 403},
		{"share needs CSRF", "POST", "shares", tenant.String(), true, false, 403},
		{"shared snapshot needs tenant assertion", "GET", "shares/" + uuid.NewString(), "", true, false, 404},
	} {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest(test.method, "/api/v1/tenants/"+tenant.String()+"/lavie/"+test.path, bytes.NewBufferString("{}"))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("X-Active-Tenant-ID", test.assert)
			if test.session {
				req.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
			}
			if test.csrf {
				req.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
				req.Header.Set(csrfHeader, "csrf-token")
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, req)
			var p Problem
			if w.Code != test.status || !strings.HasPrefix(w.Header().Get("Content-Type"), "application/problem+json") || json.Unmarshal(w.Body.Bytes(), &p) != nil || p.RequestID == "" {
				t.Errorf("status %d, body %s", w.Code, w.Body.String())
			}
		})
	}
}
