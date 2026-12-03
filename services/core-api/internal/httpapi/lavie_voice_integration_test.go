//go:build integration

package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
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

type voiceHTTPFixture struct {
	handler  http.Handler
	identity *fakeIdentityService
	tenant   uuid.UUID
}

// Each recorder and upload lives only in memory. Failures report HTTP status and
// problem code, never the audio, SDP or transcript returned by the handler.
func (f voiceHTTPFixture) call(t *testing.T, who uuid.UUID, method, path, contentType string, data io.Reader, adjust ...func(*http.Request)) *httptest.ResponseRecorder {
	t.Helper()
	f.identity.principal = identity.Principal{SessionID: uuid.New(), User: identity.User{ID: who, Locale: "vi"}, ActiveTenant: &identity.Tenant{ID: f.tenant, Role: "student", IsActive: true}}
	r := httptest.NewRequest(method, "/api/v1/tenants/"+f.tenant.String()+"/lavie/"+path, data)
	r.AddCookie(&http.Cookie{Name: "tutorhub_session", Value: "session-token"})
	r.AddCookie(&http.Cookie{Name: "tutorhub_csrf", Value: "csrf-token"})
	r.Header.Set(csrfHeader, "csrf-token")
	r.Header.Set("X-Active-Tenant-ID", f.tenant.String())
	r.Header.Set("Content-Type", contentType)
	for _, fn := range adjust {
		fn(r)
	}
	w := httptest.NewRecorder()
	f.handler.ServeHTTP(w, r)
	if w.Header().Get(requestIDHeader) == "" {
		t.Fatal("voice request missing request ID")
	}
	return w
}

func (f voiceHTTPFixture) post(t *testing.T, who uuid.UUID, path string, body any) *httptest.ResponseRecorder {
	t.Helper()
	data, err := json.Marshal(body)
	if err != nil {
		t.Fatal("cannot serialize request")
	}
	return f.call(t, who, http.MethodPost, path, "application/json", bytes.NewReader(data))
}

func voiceHTTPProblem(t *testing.T, w *httptest.ResponseRecorder, status int, code string) Problem {
	t.Helper()
	var p Problem
	if w.Code != status || json.Unmarshal(w.Body.Bytes(), &p) != nil || p.Code != code || p.RequestID == "" {
		t.Fatalf("HTTP %d, expected %d with problem %s", w.Code, status, code)
	}
	return p
}

func voiceHTTPJSON(t *testing.T, w *httptest.ResponseRecorder, status int, output any) {
	t.Helper()
	if w.Code != status || json.Unmarshal(w.Body.Bytes(), output) != nil {
		t.Fatalf("expected structured HTTP %d, got %d", status, w.Code)
	}
}

func voiceHTTPForm(t *testing.T, clip []byte, filename string, fields map[string]string) ([]byte, string) {
	t.Helper()
	var buf bytes.Buffer
	m := multipart.NewWriter(&buf)
	part, err := m.CreateFormFile("file", filename)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = part.Write(clip); err != nil {
		t.Fatal(err)
	}
	for key, value := range fields {
		if err = m.WriteField(key, value); err != nil {
			t.Fatal(err)
		}
	}
	if err = m.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes(), m.FormDataContentType()
}

func TestLavieVoiceHTTPPostgres(t *testing.T) {
	ctx := t.Context()
	db := classroomTestDatabase(t)
	tenant, student, other, teacher, class := uuid.New(), uuid.New(), uuid.New(), uuid.New(), uuid.New()
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := db.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec("INSERT INTO tutorhub.tenants(id,slug,name) VALUES($1,$2,'Voice fixture')", tenant, "voice-"+tenant.String())
	for _, id := range []uuid.UUID{student, other, teacher} {
		role := "student"
		if id == teacher {
			role = "teacher"
		}
		exec("INSERT INTO tutorhub.users(id,email,display_name) VALUES($1,$2,'Test member')", id, id.String()+"@example.test")
		exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,$3,'active',now())", tenant, id, role)
	}
	exec("INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone) VALUES($1,$2,$3,'VOICE','Voice','active','Asia/Ho_Chi_Minh')", class, tenant, teacher)
	exec("INSERT INTO tutorhub.class_enrollments(tenant_id,class_id,user_id,class_role,status,enrolled_by,joined_at) VALUES($1,$2,$3,'student','active',$4,now())", tenant, class, student, teacher)
	feature := func(key string, enabled bool) {
		exec("INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES($1,$2,$3,$4) ON CONFLICT(tenant_id,feature_key) DO UPDATE SET enabled=excluded.enabled", tenant, key, enabled, teacher)
	}
	controls, err := featurecontrol.NewPostgresRepository(db, 5*time.Second, policy.NewEngine(), featurecontrol.NewDefaultCatalog())
	if err != nil {
		t.Fatal(err)
	}
	cfg := config.LavieConfig{Provider: "fake", ModelFast: "fast", ModelStandard: "standard", ModelDeep: "deep", ModelTranscribe: "gpt-transcribe", ModelVoice: "gpt-live-1.1", TTSProvider: "fake", BudgetMicros: 20_000_000, TranscribeMicrosPerMinute: 4500, VoiceMicrosPerMinute: 60_000, TTSMicrosPerMChar: 15_000_000}
	chat, mod, err := lavie.NewProviders("test", cfg)
	if err != nil {
		t.Fatal(err)
	}
	transcribe, speech, live, err := lavie.NewVoiceProviders("test", cfg)
	if err != nil {
		t.Fatal(err)
	}
	service := lavie.NewService(lavie.NewStore(db, controls, controls, 5*time.Second), cfg, chat, mod, nil).WithVoiceProviders(transcribe, speech, live)
	stop := service.StartVoiceRecovery(ctx)
	t.Cleanup(stop)
	auth := &fakeIdentityService{}
	var logs bytes.Buffer
	f := voiceHTTPFixture{NewHandlerWithOptions(config.Config{Environment: "test"}, slog.New(slog.NewTextHandler(&logs, nil)), Options{Identity: auth, Lavie: service}), auth, tenant}
	// A per-run nonce distinguishes privacy failures from unrelated log messages.
	nonce := uuid.NewString()
	filename := "clip-" + nonce + ".wav"
	offer := strings.Join([]string{"v=0", "o=- 0 0 IN IP4 127.0.0.1", "s=" + nonce, "t=0 0", "m=audio 9 RTP/AVP 0", ""}, "\r\n")
	tutor := map[string]any{"mode": "tutor", "sdp_offer": offer}
	speak := map[string]any{"text": "Speech " + nonce, "locale": "vi", "speed": 1}
	finish := map[string]any{"status": "completed", "duration_seconds": 8, "turns": []map[string]string{{"role": "user", "text": "Question " + nonce}, {"role": "assistant", "text": "Answer " + nonce}}}
	clip, err := speech.Synthesize(ctx, lavie.SpeechRequest{Text: "test", Speed: 1})
	if err != nil {
		t.Fatal("cannot construct test recording")
	}
	sendClip := func(t *testing.T, data []byte, fields map[string]string) *httptest.ResponseRecorder {
		t.Helper()
		body, typ := voiceHTTPForm(t, data, filename, fields)
		return f.call(t, student, "POST", "audio/transcriptions", typ, bytes.NewReader(body))
	}
	usage := func(t *testing.T) (used, limit int) {
		t.Helper()
		var result struct {
			Voice *struct{ Used, Limit int } `json:"voice_seconds"`
		}
		voiceHTTPJSON(t, f.call(t, student, "GET", "usage", "", nil), 200, &result)
		if result.Voice == nil {
			t.Fatal("daily usage missing voice_seconds")
		}
		return result.Voice.Used, result.Voice.Limit
	}
	feature("lavie_ai", true)
	paths := []string{"audio/transcriptions", "audio/speech", "voice/sessions", "voice/sessions/" + uuid.NewString() + "/complete"}
	t.Run("both controls and request guards", func(t *testing.T) {
		if used, limit := usage(t); used != 0 || limit != 600 {
			t.Fatal("unexpected initial daily usage")
		}
		for _, flags := range [][2]bool{{true, false}, {false, true}} {
			feature("lavie_ai", flags[0])
			feature("lavie_voice", flags[1])
			for _, path := range paths {
				voiceHTTPProblem(t, f.post(t, student, path, map[string]string{}), 403, "feature_disabled")
			}
		}
		feature("lavie_ai", true)
		feature("lavie_voice", true)
		for _, path := range paths {
			w := f.call(t, student, "POST", path, "application/json", nil, func(r *http.Request) { r.Header.Del(csrfHeader) })
			if w.Code != 403 {
				t.Fatalf("missing CSRF got %d", w.Code)
			}
			w = f.call(t, student, "POST", path, "application/json", nil, func(r *http.Request) { r.Header.Set("X-Active-Tenant-ID", uuid.NewString()) })
			voiceHTTPProblem(t, w, 404, "not_found")
		}
	})
	t.Run("exam locks and classroom solve policy", func(t *testing.T) {
		exec("INSERT INTO tutorhub.lavie_class_policies(tenant_id,class_id,exam_lock_mode,exam_lock_until,updated_by_user_id) VALUES($1,$2,'locked',now()+interval '12 minutes',$3)", tenant, class, teacher)
		defer exec("DELETE FROM tutorhub.lavie_class_policies WHERE tenant_id=$1 AND class_id=$2", tenant, class)
		for _, w := range []*httptest.ResponseRecorder{sendClip(t, clip.Data, nil), f.post(t, student, "audio/speech", speak), f.post(t, student, "voice/sessions", tutor)} {
			voiceHTTPProblem(t, w, 403, "exam_locked")
			seconds, err := strconv.Atoi(w.Header().Get("Retry-After"))
			if err != nil || seconds < 1 {
				t.Fatal("missing exam-lock cooldown")
			}
		}
		solve := map[string]any{"mode": "solve", "sdp_offer": offer, "class_id": class}
		exec("UPDATE tutorhub.lavie_class_policies SET exam_lock_mode='hints_only' WHERE tenant_id=$1 AND class_id=$2", tenant, class)
		voiceHTTPProblem(t, f.post(t, student, "voice/sessions", solve), 403, "solve_disabled_by_class_policy")
		exec("UPDATE tutorhub.lavie_class_policies SET allow_full_solutions=false,exam_lock_mode='off',exam_lock_until=NULL WHERE tenant_id=$1 AND class_id=$2", tenant, class)
		voiceHTTPProblem(t, f.post(t, student, "voice/sessions", solve), 403, "solve_disabled_by_class_policy")
		voiceHTTPProblem(t, f.post(t, other, "voice/sessions", solve), 404, "not_found")
	})
	t.Run("multipart validation moderation and accounting", func(t *testing.T) {
		// A non-existent temp destination makes a disk-backed parser fail closed.
		temp := filepath.Join(t.TempDir(), "missing")
		for _, key := range []string{"TEMP", "TMP", "TMPDIR"} {
			t.Setenv(key, temp)
		}
		for _, data := range [][]byte{nil, []byte("<html>fixture</html>"), []byte("%PDF-1.7")} {
			voiceHTTPProblem(t, sendClip(t, data, nil), 422, "invalid_audio_format")
		}
		voiceHTTPProblem(t, sendClip(t, clip.Data, map[string]string{"duration_ms": "120001"}), 422, "audio_too_long")
		voiceHTTPProblem(t, sendClip(t, clip.Data, map[string]string{"locale": "xx"}), 422, "validation_error")
		body, typ := voiceHTTPForm(t, clip.Data, filename, nil)
		// Chunked transfer has no Content-Length. The final MIME delimiter must
		// still count towards the complete request-body limit, including epilogue.
		epilogue := io.MultiReader(bytes.NewReader(body), bytes.NewReader(make([]byte, 10<<20)))
		w := f.call(t, student, "POST", "audio/transcriptions", typ, epilogue, func(r *http.Request) { r.ContentLength = -1 })
		voiceHTTPProblem(t, w, 422, "audio_too_large")
		var result struct {
			Text    string
			Seconds int `json:"duration_seconds"`
		}
		voiceHTTPJSON(t, sendClip(t, clip.Data, map[string]string{"locale": "en", "duration_ms": "1"}), 200, &result)
		if result.Text == "" || result.Seconds != 1 {
			t.Fatal("unexpected verified transcription duration or missing text")
		}
		blocked := bytes.Clone(clip.Data)
		copy(blocked[44:], "#self-harm")
		p := voiceHTTPProblem(t, sendClip(t, blocked, nil), 422, "content_blocked")
		if !strings.Contains(p.Detail, "111") || strings.Contains(p.Detail, "#blocked") {
			t.Fatal("blocked transcription missing safe support")
		}
		if used, limit := usage(t); used != 2 || limit != 600 {
			t.Fatalf("STT usage %d/%d", used, limit)
		}
		if _, err := os.Stat(temp); !os.IsNotExist(err) {
			t.Fatal("upload touched the disk-backed temp path")
		}
	})
	t.Run("brokered SDP, transcript replay and speech ownership", func(t *testing.T) {
		for _, bad := range []map[string]any{{"sdp_offer": "invalid", "mode": "tutor"}, {"sdp_offer": offer + strings.Repeat("x", 65536), "mode": "tutor"}, {"sdp_offer": offer, "mode": "deep"}} {
			voiceHTTPProblem(t, f.post(t, student, "voice/sessions", bad), 422, "validation_error")
		}
		w := f.post(t, student, "voice/sessions", tutor)
		var created lavie.VoiceSession
		voiceHTTPJSON(t, w, 201, &created)
		if created.ID == uuid.Nil || created.Transport != "fake" || created.Alias != "voice" || created.MaxSeconds != 300 || created.Voice != "sage" || created.Mode != "tutor" || !lavie.ValidVoiceSDP(created.Answer) || !created.Expires.After(time.Now()) || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal("invalid brokered session response")
		}
		var keys map[string]json.RawMessage
		if json.Unmarshal(w.Body.Bytes(), &keys) != nil || len(keys) != 8 {
			t.Fatal("session response exposed unexpected fields")
		}
		voiceHTTPProblem(t, f.post(t, student, "voice/sessions", tutor), 409, "voice_session_active")
		path := "voice/sessions/" + created.ID.String() + "/complete"
		voiceHTTPProblem(t, f.post(t, other, path, finish), 404, "not_found")
		if used, _ := usage(t); used != 302 {
			t.Fatalf("daily usage with a reservation %d", used)
		}
		var done lavie.VoiceCompletion
		voiceHTTPJSON(t, f.post(t, student, path, finish), 200, &done)
		if done.Session != created.ID || done.Status != "completed" || done.Billed != 8 || done.Thread == nil || len(done.Messages) != 2 || done.Messages[1].AudioSeconds != 8 {
			t.Fatal("incorrect session settlement or transcript")
		}
		var replay lavie.VoiceCompletion
		voiceHTTPJSON(t, f.post(t, student, path, finish), 200, &replay)
		if replay.Billed != done.Billed || len(replay.Messages) != 2 || replay.Messages[0].ID != done.Messages[0].ID || replay.Messages[1].ID != done.Messages[1].ID {
			t.Fatal("replay changed committed transcript")
		}
		if used, _ := usage(t); used != 10 {
			t.Fatalf("daily usage after replay %d", used)
		}
		input := map[string]any{"text": "Answer " + nonce, "message_id": done.Messages[1].ID}
		voiceHTTPProblem(t, f.post(t, other, "audio/speech", input), 404, "not_found")
		sound := f.post(t, student, "audio/speech", input)
		if sound.Code != 200 || sound.Header().Get("Content-Type") != "audio/wav" || sound.Header().Get("Cache-Control") != "no-store" || sound.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Fatalf("unexpected speech response %d", sound.Code)
		}
		if _, err := lavie.InspectAudio(sound.Body.Bytes()); err != nil {
			t.Fatal("speech response is not a valid waveform")
		}
		unsafeText := map[string]any{"text": "#blocked unsafe", "message_id": done.Messages[1].ID}
		voiceHTTPProblem(t, f.post(t, student, "audio/speech", unsafeText), 422, "content_blocked")
		var persisted bool
		if err := db.QueryRow(ctx, "SELECT EXISTS(SELECT FROM tutorhub.lavie_voice_sessions v WHERE tenant_id=$1 AND strpos(to_jsonb(v)::text,$2)>0)", tenant, nonce).Scan(&persisted); err != nil || persisted {
			t.Fatal("unexpected private payload in session metadata")
		}
	})
	if strings.Contains(logs.String(), nonce) || strings.Contains(logs.String(), "m=audio ") || strings.Contains(logs.String(), "RIFF") {
		t.Fatal("voice request logs include private data")
	}
}
