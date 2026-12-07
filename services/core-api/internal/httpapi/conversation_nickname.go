package httpapi

import (
	"bytes"
	"encoding/json"
	"net/http"

	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
)

// MSG-NICKNAME-01: PUT /api/v1/conversations/{conversation_id}/nickname sets
// or clears the viewer's private nickname for the other member of a direct
// conversation. The nickname is personal data: it is never logged.
const (
	conversationNicknamePattern = "/api/v1/conversations/{conversation_id}/nickname"
	maximumNicknameBodySize     = 1024
)

type nicknameRequest struct {
	// Nickname must be present: a string sets it (blank clears), null clears.
	Nickname json.RawMessage `json:"nickname"`
}

// parseNicknameRequest returns the requested nickname (nil clears). A
// missing field or any value other than a string or null is invalid.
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
