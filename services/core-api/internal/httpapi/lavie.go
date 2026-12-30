// Tệp lavie.go đăng ký và xử lý các điểm cuối HTTP/SSE cho trợ lý học thuật Lavie AI:
// danh sách cuộc trò chuyện, chi tiết tin nhắn, phiên bản Artifacts, phân nhánh câu hỏi,
// chạy luồng suy luận SSE, hủy phiên, gửi đánh giá chất lượng và xem hạn mức sử dụng.
package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
)

type lavieHandlers struct {
	auth    authHandlers
	service *lavie.Service
	shares  conversation.LavieShareAPI
}
type lavieEndpoint func(http.ResponseWriter, *http.Request, lavie.Actor) error

// register gắn toàn bộ nhóm đường dẫn /api/v1/lavie/* vào bộ định tuyến HTTP của máy chủ.
func (h lavieHandlers) register(mux *http.ServeMux) {
	const prefix = "/api/v1/tenants/{tenant_id}/lavie/"
	for _, route := range []struct {
		method, path string
		endpoint     lavieEndpoint
	}{
		{"GET", "threads", h.list}, {"GET", "threads/{thread_id}", h.thread}, {"PATCH", "threads/{thread_id}", h.patch}, {"DELETE", "threads/{thread_id}", h.hide},
		{"GET", "threads/{thread_id}/artifacts", h.artifacts},
		{"GET", "threads/{thread_id}/artifacts/{artifact_id}/versions/{version}", h.artifactVersion},
		{"POST", "threads/{thread_id}/branch", h.branch}, {"POST", "runs", h.run}, {"POST", "runs/{assistant_message_id}/cancel", h.cancel}, {"PUT", "messages/{message_id}/feedback", h.feedback}, {"GET", "usage", h.usage},
		{"POST", "attachments/intents", h.intent},
		{"POST", "runs/{assistant_message_id}/tool-results", h.toolResult},
		{"GET", "images/{image_id}/download-capability", h.imageDownload},
		{"GET", "images/{image_id}/content", h.imageContent},
		{"POST", "audio/transcriptions", h.voice(h.transcribe)},
		{"POST", "audio/speech", h.voice(h.speechAudio)},
		{"POST", "voice/sessions", h.voice(h.startVoice)},
		{"POST", "voice/sessions/{session_id}/complete", h.voice(h.completeVoice)},
		{"PUT", "attachments/{attachment_id}/upload-bytes", h.upload},
		{"POST", "attachments/{attachment_id}/finalize", h.finalize},
		{"GET", "attachments/{attachment_id}/download-capability", h.download},
		{"GET", "attachments/{attachment_id}/content", h.content},
		{"GET", "classes", h.classes},
		{"GET", "classes/{class_id}/policy", h.classPolicy},
		{"PUT", "classes/{class_id}/policy", h.updateClassPolicy},
		{"GET", "classes/{class_id}/documents", h.classDocuments},
		{"POST", "classes/{class_id}/documents/{file_id}/view-capability", h.classView},
		{"PUT", "classes/{class_id}/documents/{file_id}/pages", h.putClassPages},
		{"GET", "memories", h.listMemories},
		{"POST", "memories", h.createMemory},
		{"PUT", "memories/preferences", h.updateMemoryPreferences},
		{"PATCH", "memories/{memory_id}", h.updateMemory},
		{"DELETE", "memories/{memory_id}", h.hideMemory},
		{"POST", "memories/clear", h.clearMemories},
		{"GET", "mistakes", h.listMistakes},
		{"POST", "mistakes", h.createMistake},
		{"POST", "mistakes/{mistake_id}/review", h.reviewMistake},
		{"PATCH", "mistakes/{mistake_id}", h.updateMistake},
		{"DELETE", "mistakes/{mistake_id}", h.hideMistake},
		{"POST", "actions/{proposal_id}/confirm", h.confirmAction},
		{"POST", "actions/{proposal_id}/dismiss", h.dismissAction},
		{"POST", "shares", h.createShare}, {"GET", "shares/{message_id}", h.share},
	} {
		mux.Handle(route.method+" "+prefix+route.path, featureControlResponseHeaders(h.guard(route.endpoint)))
	}
}

// guard xác thực phiên người dùng, kiểm tra CSRF cho thao tác ghi và chuyển đổi lỗi nghiệp vụ về chuẩn RFC 9457.
func (h lavieHandlers) guard(next lavieEndpoint) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !h.auth.available(w, r) {
			return
		}
		var p identity.Principal
		var ok bool
		if r.Method == http.MethodGet || r.Method == http.MethodHead {
			p, ok = h.auth.authenticatedPrincipal(w, r)
		} else {
			token, has := h.auth.sessionToken(w, r)
			if !has {
				return
			}
			p, ok = h.auth.csrfPrincipal(w, r, token)
		}
		if !ok {
			return
		}
		scoped, ok := activeTenantContext(p, r.PathValue("tenant_id"))
		assertion := r.Header.Values("X-Active-Tenant-ID")
		if !ok || len(assertion) != 1 || assertion[0] != scoped.TenantID.String() {
			lavieProblem(w, r, lavie.ErrMissing)
			return
		}
		if h.service == nil {
			lavieProblem(w, r, lavie.ErrUnavailable)
			return
		}
		a := lavie.Actor{Tenant: scoped.TenantID, User: scoped.ActorID, OrganizationRole: p.ActiveTenant.Role, Locale: p.User.Locale, PrivateValues: []string{p.User.DisplayName, p.User.Email, p.IdentityID.String(), p.SessionID.String()}}
		if err := next(w, r, a); err != nil {
			lavieProblem(w, r, err)
		}
	}
}

// lavieProblem ánh xạ lỗi miền của Lavie (khóa giờ kiểm tra, hết hạn mức, không có quyền...) sang mã HTTP tương ứng.
func lavieProblem(w http.ResponseWriter, r *http.Request, err error) {
	status, code := http.StatusServiceUnavailable, "lavie_unavailable"
	var validation *lavie.AttachmentError
	var blocked *lavie.ContentBlocked
	switch {
	case errors.As(err, &blocked):
		writeCodedProblem(w, r, 422, "content_blocked", http.StatusText(422), blocked.Support)
		return
	case errors.Is(err, lavie.ErrAudioTooLarge):
		status, code = 422, "audio_too_large"
	case errors.Is(err, lavie.ErrInvalidAudioFormat):
		status, code = 422, "invalid_audio_format"
	case errors.Is(err, lavie.ErrAudioTooLong):
		status, code = 422, "audio_too_long"
	case errors.Is(err, lavie.ErrTTSUnavailable):
		code = "tts_unavailable"
	case errors.Is(err, lavie.ErrVoiceSessionActive):
		status, code = 409, "voice_session_active"
	case errors.Is(err, lavie.ErrExamLocked):
		status, code = http.StatusForbidden, "exam_locked"
		if seconds, ok := lavie.ExamRetryAfter(err); ok {
			w.Header().Set("Retry-After", strconv.Itoa(seconds))
		}
	case errors.Is(err, lavie.ErrClassSolveDisabled):
		status, code = http.StatusForbidden, "solve_disabled_by_class_policy"
	case errors.Is(err, lavie.ErrProposalAlreadyDecided):
		status, code = 409, "proposal_already_decided"
	case errors.Is(err, lavie.ErrLearningVersion):
		status, code = 412, "version_conflict"
	case errors.Is(err, lavie.ErrLearningLimit):
		status, code = 409, "learning_limit"
	case errors.Is(err, lavie.ErrLearningBlocked):
		status, code = 422, "content_blocked"
	case errors.Is(err, lavie.ErrPolicyVersion):
		status, code = http.StatusPreconditionFailed, "version_conflict"
	case errors.Is(err, lavie.ErrStorageUnavailable):
		code = "lavie_storage_unavailable"
	case errors.Is(err, lavie.ErrMessageUnavailable):
		status, code = 409, "message_unavailable"
	case errors.As(err, &validation):
		status, code = 422, validation.Code
	case errors.Is(err, lavie.ErrBudget):
		code = "lavie_budget_exhausted"
	case errors.Is(err, lavie.ErrInvalid):
		status, code = 422, "validation_error"
	case errors.Is(err, pgx.ErrNoRows) || errors.Is(err, lavie.ErrMissing) || errors.Is(err, featurecontrol.ErrTenantNotFound):
		status, code = 404, "not_found"
	case errors.Is(err, lavie.ErrConflict):
		status, code = 409, "version_conflict"
	case errors.Is(err, featurecontrol.ErrFeatureDisabled):
		status, code = 403, "feature_disabled"
	case errors.Is(err, lavie.ErrForbidden):
		status, code = 403, "forbidden"
	default:
		if d, ok := lavie.RetryAfter(err); ok {
			status, code = 429, "quota_exceeded"
			w.Header().Set("Retry-After", strconv.Itoa(max(1, int(math.Ceil(d.Seconds())))))
		}
	}
	writeCodedProblem(w, r, status, code, http.StatusText(status), "")
}
func lavieID(r *http.Request, key string) (uuid.UUID, error) {
	id, ok := parseResourceUUID(r.PathValue(key))
	if !ok {
		return uuid.Nil, lavie.ErrMissing
	}
	return id, nil
}
func lavieJSON(w http.ResponseWriter, r *http.Request, out any, limit int64) error {
	if e := decodeJSONRequest(w, r, out, limit); e != nil {
		return lavie.ErrInvalid
	}
	return nil
}

// list trả về danh sách các cuộc trò chuyện Lavie của người dùng hiện tại (hỗ trợ lọc theo lớp và tìm kiếm).
func (h lavieHandlers) list(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	q := r.URL.Query()
	limit := 30
	var err error
	if q.Has("limit") {
		limit, err = strconv.Atoi(q.Get("limit"))
		if err != nil {
			return lavie.ErrInvalid
		}
	}
	v, e := h.service.List(r.Context(), a, q.Get("q"), q.Get("cursor"), limit)
	if e == nil {
		writeJSON(h.auth.logger, w, 200, v)
	}
	return e
}

// thread trả về toàn bộ cây tin nhắn và danh sách sản phẩm Artifacts của một cuộc trò chuyện.
func (h lavieHandlers) thread(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, e := lavieID(r, "thread_id")
	if e != nil {
		return e
	}
	v, e := h.service.Detail(r.Context(), a, id)
	if e == nil {
		writeJSON(h.auth.logger, w, 200, v)
	}
	return e
}

// artifacts liệt kê các sản phẩm tương tác đã sinh ra trong một cuộc trò chuyện.
func (h lavieHandlers) artifacts(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	thread, err := lavieID(r, "thread_id")
	if err != nil {
		return err
	}
	list, err := h.service.ListThreadArtifacts(r.Context(), a, thread)
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, list)
	}
	return err
}

// artifactVersion trả về mã nguồn chi tiết của một phiên bản Artifact cụ thể để kết xuất trong khung cô lập.
func (h lavieHandlers) artifactVersion(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	thread, err := lavieID(r, "thread_id")
	if err != nil {
		return err
	}
	artifact, err := lavieID(r, "artifact_id")
	if err != nil {
		return err
	}
	version, err := strconv.ParseInt(r.PathValue("version"), 10, 32)
	if err != nil || version < 1 {
		return lavie.ErrMissing
	}
	result, err := h.service.GetArtifactVersion(r.Context(), a, thread, artifact, int(version))
	if err == nil {
		writeJSON(h.auth.logger, w, http.StatusOK, result)
	}
	return err
}

// patch đổi tiêu đề hoặc trạng thái ghim của cuộc trò chuyện Lavie.
func (h lavieHandlers) patch(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, e := lavieID(r, "thread_id")
	if e != nil {
		return e
	}
	version, ok := lavieVersion(r)
	if !ok {
		return lavie.ErrInvalid
	}
	var p lavie.Patch
	if e = lavieJSON(w, r, &p, 2048); e != nil {
		return e
	}
	v, e := h.service.Patch(r.Context(), a, id, version, p)
	if e == nil {
		writeJSON(h.auth.logger, w, 200, v)
	}
	return e
}

// hide ẩn mềm cuộc trò chuyện khỏi danh sách lịch sử của người dùng (không dùng lệnh DELETE vật lý).
func (h lavieHandlers) hide(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, e := lavieID(r, "thread_id")
	if e != nil {
		return e
	}
	if e = h.service.Hide(r.Context(), a, id); e == nil {
		w.WriteHeader(204)
	}
	return e
}

// branch chuyển nhánh hội thoại đang hiển thị khi người học sửa lại câu hỏi trước đó.
func (h lavieHandlers) branch(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, e := lavieID(r, "thread_id")
	if e != nil {
		return e
	}
	var body struct {
		Message uuid.UUID `json:"message_id"`
	}
	if e = lavieJSON(w, r, &body, 1024); e != nil || body.Message == uuid.Nil {
		return lavie.ErrInvalid
	}
	v, e := h.service.Branch(r.Context(), a, id, body.Message)
	if e == nil {
		writeJSON(h.auth.logger, w, 200, v)
	}
	return e
}

// run mở kết nối SSE và kích hoạt luồng trả lời trực tuyến của Lavie AI cho câu hỏi mới hoặc yêu cầu tạo lại.
func (h lavieHandlers) run(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	var body struct {
		lavie.RunInput
		Text json.RawMessage `json:"text"`
	}
	if err := decodeJSONBody(w, r, &body, 6*((200<<10)+16000)+64<<10, validateUTF8Object); err != nil {
		return lavie.ErrInvalid
	}
	in := body.RunInput
	if len(body.Text) > 0 && (in.Action == "regenerate" || body.Text[0] != '"' || json.Unmarshal(body.Text, &in.Text) != nil) {
		return lavie.ErrInvalid
	}
	ctx, stop := context.WithCancel(r.Context())
	defer stop()
	writer := newSSEWriter(ctx, w, 15*time.Second, stop)
	defer writer.Close()
	e := h.service.Run(ctx, a, in, func(event string, data any) error {
		err := writer.Event(event, data)
		if err != nil {
			stop()
		}
		return err
	})
	writer.mu.Lock()
	opened := writer.opened
	writer.mu.Unlock()
	if opened {
		return nil
	}
	return e
}

// cancel nhận yêu cầu dừng luồng trả lời đang chạy từ phía trình duyệt.
func (h lavieHandlers) cancel(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, e := lavieID(r, "assistant_message_id")
	if e != nil {
		return e
	}
	if e = h.service.Cancel(r.Context(), a, id); e == nil {
		w.WriteHeader(204)
	}
	return e
}

// feedback ghi nhận đánh giá hữu ích / chưa tốt của người học cho một câu trả lời của Lavie.
func (h lavieHandlers) feedback(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	id, e := lavieID(r, "message_id")
	if e != nil {
		return e
	}
	var body struct {
		Rating json.RawMessage `json:"rating"`
		Reason *string         `json:"reason"`
	}
	if e = lavieJSON(w, r, &body, 3072); e != nil {
		return e
	}
	var rating *int16
	if len(body.Rating) == 0 || json.Unmarshal(body.Rating, &rating) != nil {
		return lavie.ErrInvalid
	}
	if e = h.service.Feedback(r.Context(), a, id, rating, body.Reason); e == nil {
		w.WriteHeader(204)
	}
	return e
}

// usage trả về hạn mức sử dụng còn lại và trạng thái khóa giờ kiểm tra hiện hành để đồng bộ giao diện.
func (h lavieHandlers) usage(w http.ResponseWriter, r *http.Request, a lavie.Actor) error {
	v, e := h.service.Usage(r.Context(), a)
	if e == nil {
		writeJSON(h.auth.logger, w, 200, v)
	}
	return e
}
