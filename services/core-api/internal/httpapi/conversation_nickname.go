// Tệp conversation_nickname.go xử lý điểm cuối đặt hoặc xóa biệt danh riêng (PUT /api/v1/conversations/{id}/nickname)
// cho đối phương trong cuộc trò chuyện trực tiếp 1-1; biệt danh chỉ hiển thị riêng cho người đặt và không ghi ra log.
package httpapi

import (
	"bytes"
	"encoding/json"
	"net/http"

	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
)

const (
	conversationNicknamePattern = "/api/v1/conversations/{conversation_id}/nickname"
	maximumNicknameBodySize     = 1024
)

type nicknameRequest struct {
	Nickname json.RawMessage `json:"nickname"`
}

// parseNicknameRequest kiểm tra chuỗi biệt danh gửi lên (chuỗi rỗng hoặc null sẽ xóa biệt danh về tên gốc).
func parseNicknameRequest(request nicknameRequest) (*string, bool) {
	raw := bytes.TrimSpace(request.Nickname)
	if len(raw) == 0 {
		return nil, false
	}
	if bytes.Equal(raw, []byte("null")) {
		return nil, true
	}
	var value string
	if err := json.Unmarshal(raw, &value); err != nil {
		return nil, false
	}
	return &value, true
}

// nickname xác thực CSRF và lưu biệt danh riêng của người xem cho cuộc trò chuyện 1-1 trong phạm vi tenant.
func (handlers conversationHandlers) nickname(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(
		w, r, http.MethodPut, "Conversation nicknames support PUT requests.", http.MethodPut,
	) {
		return
	}
	access, conversationID, _, ok := handlers.messageActionTarget(w, r, true)
	if !ok {
		return
	}
	var request nicknameRequest
	if err := decodeJSONRequest(w, r, &request, maximumNicknameBodySize); err != nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	nickname, ok := parseNicknameRequest(request)
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	item, err := handlers.service.UpdateNickname(
		r.Context(), access, conversationID, conversation.NicknameInput{Nickname: nickname},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, item)
}
