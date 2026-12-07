package httpapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-NICKNAME-01: PUT /api/v1/conversations/{id}/nickname.

type fakeNicknameService struct {
	calls        int
	input        conversation.NicknameInput
	result       conversation.Conversation
	err          error
	access       conversation.AccessContext
	conversation uuid.UUID
}

func (service *fakeConversationService) UpdateNickname(
	_ context.Context, access conversation.AccessContext, conversationID uuid.UUID,
	input conversation.NicknameInput,
) (conversation.Conversation, error) {
	service.nickname.calls++
	service.nickname.input = input
	service.nickname.access, service.nickname.conversation = access, conversationID
	return service.nickname.result, service.nickname.err
}

func TestNicknameHandlerValidatesRequiresCSRFAndMapsErrors(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID := uuid.New(), uuid.New(), uuid.New()
	nickname := "Cô My"
	service := &fakeConversationService{nickname: fakeNicknameService{
		result: conversation.Conversation{
			ID: conversationID, Kind: conversation.KindDirect, Title: "Nguyen Thi My",
			Participants: []conversation.Participant{}, ViewerNickname: &nickname,
			ViewerAccess: conversation.ViewerAccess{CanPostMessages: true},
		},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/nickname"

	for _, body := range []string{
		``, `{}`, `[]`, `"Cô My"`, `{"nickname":3}`, `{"nickname":true}`, `{"nickname":["a"]}`,
		`{"nickname":"a","extra":1}`, `{"nickname":"a","nickname":"b"}`,
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPut, path, body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.nickname.calls != 0 {
		t.Fatalf("invalid bodies reached the service %d times", service.nickname.calls)
	}

	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(
		http.MethodPut, path, `{"nickname":"  Cô My "}`, tenantID,
	))
	if response.Code != http.StatusOK {
		t.Fatalf("update status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	if service.nickname.calls != 1 || service.nickname.input.Nickname == nil ||
		*service.nickname.input.Nickname != "  Cô My " || service.nickname.conversation != conversationID ||
		service.nickname.access.ActorID != userID || service.nickname.access.TenantID != tenantID {
		t.Fatalf("unexpected nickname invocation: %+v", service.nickname)
	}
	var body struct {
		Title          string  `json:"title"`
		ViewerNickname *string `json:"viewer_nickname"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil ||
		body.Title != "Nguyen Thi My" || body.ViewerNickname == nil || *body.ViewerNickname != "Cô My" {
		t.Fatalf("nickname body=%s err=%v", response.Body.String(), err)
	}

	cleared := httptest.NewRecorder()
	handler.ServeHTTP(cleared, conversationAuthenticatedMutationRequest(
		http.MethodPut, path, `{"nickname":null}`, tenantID,
	))
	if cleared.Code != http.StatusOK || service.nickname.calls != 2 || service.nickname.input.Nickname != nil {
		t.Fatalf("clear status=%d input=%+v", cleared.Code, service.nickname.input)
	}

	withoutCSRF := httptest.NewRequest(http.MethodPut, path, strings.NewReader(`{"nickname":"x"}`))
	withoutCSRF.Header.Set("Content-Type", "application/json")
	withoutCSRF.Header.Set(conversationTenantHeader, tenantID.String())
	addSessionCookie(withoutCSRF)
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, withoutCSRF)
	if rejected.Code != http.StatusForbidden || service.nickname.calls != 2 {
		t.Fatalf("update without CSRF status=%d calls=%d", rejected.Code, service.nickname.calls)
	}

	for _, method := range []string{http.MethodPatch, http.MethodPost, http.MethodGet, http.MethodDelete} {
		wrong := httptest.NewRecorder()
		handler.ServeHTTP(wrong, conversationAuthenticatedMutationRequest(method, path, `{"nickname":"x"}`, tenantID))
		if wrong.Code != http.StatusMethodNotAllowed || wrong.Header().Get("Allow") != http.MethodPut {
			t.Fatalf("%s status=%d allow=%q", method, wrong.Code, wrong.Header().Get("Allow"))
		}
	}
	invalidConversation := httptest.NewRecorder()
	handler.ServeHTTP(invalidConversation, conversationAuthenticatedMutationRequest(
		http.MethodPut, "/api/v1/conversations/nope/nickname", `{"nickname":"x"}`, tenantID,
	))
	assertConversationProblem(t, invalidConversation, http.StatusNotFound, "conversation_not_found")

	for _, test := range []struct {
		err    error
		status int
		code   string
	}{
		{conversation.ErrNicknameDirectOnly, http.StatusConflict, "conversation_nickname_direct_only"},
		{conversation.ErrInvalidInput, http.StatusBadRequest, "conversation_invalid"},
		{conversation.ErrNotFound, http.StatusNotFound, "conversation_not_found"},
		{conversation.ErrAccessDenied, http.StatusForbidden, "conversation_forbidden"},
		{featurecontrol.ErrFeatureDisabled, http.StatusForbidden, "feature_disabled"},
	} {
		service.nickname.err = test.err
		mapped := httptest.NewRecorder()
		handler.ServeHTTP(mapped, conversationAuthenticatedMutationRequest(
			http.MethodPut, path, `{"nickname":"x"}`, tenantID,
		))
		assertConversationProblem(t, mapped, test.status, test.code)
	}
}
