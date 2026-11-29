package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
)

// MSG-SYNC-01 (ADR-0048 v2 §2): reply_to_message_id, GET /changes, GET
// /messages/{id}/context and the new coded problems.

func conversationAuthenticatedGetRequest(path string, tenantID uuid.UUID) *http.Request {
	request := httptest.NewRequest(http.MethodGet, path, nil)
	addSessionCookie(request)
	request.Header.Set(conversationTenantHeader, tenantID.String())
	return request
}

func TestConversationChangesHandlerParsesWatermarkAndServesDelta(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	userID := uuid.New()
	conversationID := uuid.New()
	service := &fakeConversationService{
		changesPage: conversation.ChangesPage{ActivitySeq: 12, PollAfterMS: 4000},
	}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	basePath := "/api/v1/conversations/" + conversationID.String() + "/changes"

	for _, query := range []string{"", "?after_seq=", "?after_seq=-1", "?after_seq=abc", "?after_seq=1&limit=0", "?after_seq=1&limit=x"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedGetRequest(basePath+query, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.changesCalls != 0 {
		t.Fatalf("invalid queries reached the service %d times", service.changesCalls)
	}

	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedGetRequest(basePath+"?after_seq=12&limit=25", tenantID))
	if response.Code != http.StatusOK {
		t.Fatalf("changes status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	if service.changesCalls != 1 || service.changesConversationID != conversationID ||
		service.changesInput.AfterSeq != 12 || service.changesInput.Limit != 25 ||
		service.changesAccess.TenantID != tenantID || service.changesAccess.ActorID != userID {
		t.Fatalf("unexpected changes invocation: %+v", service.changesInput)
	}
	if body := strings.TrimSpace(response.Body.String()); body !=
		`{"activity_seq":12,"items":[],"has_more":false,"reset_required":false,"poll_after_ms":4000}` {
		t.Fatalf("idle changes body=%s", body)
	}

	post := conversationAuthenticatedMutationRequest(http.MethodPost, basePath+"?after_seq=1", "", tenantID)
	postResponse := httptest.NewRecorder()
	handler.ServeHTTP(postResponse, post)
	if postResponse.Code != http.StatusMethodNotAllowed || postResponse.Header().Get("Allow") != "GET, HEAD" {
		t.Fatalf("changes POST status=%d allow=%q", postResponse.Code, postResponse.Header().Get("Allow"))
	}

	service.changesError = conversation.ErrNotFound
	concealed := httptest.NewRecorder()
	handler.ServeHTTP(concealed, conversationAuthenticatedGetRequest(basePath+"?after_seq=0", tenantID))
	assertConversationProblem(t, concealed, http.StatusNotFound, "conversation_not_found")

	unauthenticated := httptest.NewRequest(http.MethodGet, basePath+"?after_seq=0", nil)
	unauthenticated.Header.Set(conversationTenantHeader, tenantID.String())
	unauthenticatedResponse := httptest.NewRecorder()
	handler.ServeHTTP(unauthenticatedResponse, unauthenticated)
	if unauthenticatedResponse.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated changes status=%d", unauthenticatedResponse.Code)
	}
}

func TestConversationMessageContextHandlerDefaultsAndBounds(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	conversationID := uuid.New()
	messageID := uuid.New()
	service := &fakeConversationService{
		contextWindow: conversation.MessageContextWindow{
			TargetMessageID: messageID, Items: []conversation.Message{}, HasNewer: true,
		},
	}
	handler := conversationTestHandler(classIdentityService(tenantID, uuid.New(), nil), service)
	basePath := "/api/v1/conversations/" + conversationID.String() + "/messages/"

	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedGetRequest(basePath+messageID.String()+"/context", tenantID))
	if response.Code != http.StatusOK {
		t.Fatalf("context status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	if service.contextInput.Before != 20 || service.contextInput.After != 20 ||
		service.contextConversationID != conversationID || service.contextMessageID != messageID {
		t.Fatalf("context defaults=%+v", service.contextInput)
	}
	var body map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode context: %v", err)
	}
	if body["target_message_id"] != messageID.String() || body["has_newer"] != true {
		t.Fatalf("context body=%#v", body)
	}
	if _, present := body["before_cursor"]; present {
		t.Fatalf("context without older messages exposed before_cursor: %#v", body)
	}

	explicit := httptest.NewRecorder()
	handler.ServeHTTP(explicit, conversationAuthenticatedGetRequest(
		basePath+messageID.String()+"/context?before=0&after=5", tenantID,
	))
	if explicit.Code != http.StatusOK || service.contextInput.Before != 0 || service.contextInput.After != 5 {
		t.Fatalf("explicit context status=%d input=%+v", explicit.Code, service.contextInput)
	}

	bad := httptest.NewRecorder()
	handler.ServeHTTP(bad, conversationAuthenticatedGetRequest(basePath+messageID.String()+"/context?before=x", tenantID))
	assertConversationProblem(t, bad, http.StatusBadRequest, "conversation_invalid")

	invalidID := httptest.NewRecorder()
	handler.ServeHTTP(invalidID, conversationAuthenticatedGetRequest(basePath+"not-a-uuid/context", tenantID))
	assertConversationProblem(t, invalidID, http.StatusNotFound, "message_not_found")

	service.contextError = conversation.ErrMessageNotFound
	missing := httptest.NewRecorder()
	handler.ServeHTTP(missing, conversationAuthenticatedGetRequest(basePath+uuid.NewString()+"/context", tenantID))
	assertConversationProblem(t, missing, http.StatusNotFound, "message_not_found")
}

func TestConversationSendParsesReplyAndMapsSyncProblems(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	conversationID := uuid.New()
	messageID := uuid.New()
	targetID := uuid.New()
	service := &fakeConversationService{}
	handler := conversationTestHandler(classIdentityService(tenantID, uuid.New(), nil), service)
	basePath := "/api/v1/conversations/" + conversationID.String() + "/messages"

	send := func(body string) *httptest.ResponseRecorder {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPost, basePath, body, tenantID))
		return response
	}
	invalid := send(`{"client_message_id":"` + uuid.NewString() + `","content":"x","reply_to_message_id":"nope"}`)
	assertConversationProblem(t, invalid, http.StatusBadRequest, "conversation_invalid")
	if service.messageCalls != 0 {
		t.Fatal("an invalid reply target reached the service")
	}
	send(`{"client_message_id":"` + uuid.NewString() + `","content":"Đúng rồi","reply_to_message_id":"` + targetID.String() + `"}`)
	if service.messageCalls != 1 || service.messageInput.ReplyToMessageID == nil ||
		*service.messageInput.ReplyToMessageID != targetID || service.messageInput.Content != "Đúng rồi" {
		t.Fatalf("reply input=%+v", service.messageInput)
	}
	send(`{"client_message_id":"` + uuid.NewString() + `","content":"plain"}`)
	if service.messageInput.ReplyToMessageID != nil {
		t.Fatal("a send without reply_to_message_id must not name a target")
	}

	service.messageError = conversation.ErrReplyTargetUnavailable
	unavailable := send(`{"client_message_id":"` + uuid.NewString() + `","content":"secret reply","reply_to_message_id":"` + targetID.String() + `"}`)
	assertConversationProblem(t, unavailable, http.StatusConflict, "reply_target_unavailable")
	if strings.Contains(unavailable.Body.String(), "secret reply") {
		t.Fatal("reply problem exposed message content")
	}

	for _, test := range []struct {
		err    error
		status int
		code   string
	}{
		{conversation.ErrRecallWindowExpired, http.StatusConflict, "message_recall_window_expired"},
		{conversation.ErrModerationForbidden, http.StatusForbidden, "message_moderation_forbidden"},
	} {
		service.deleteError = test.err
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(
			http.MethodDelete, basePath+"/"+messageID.String(), `{"expected_version":1}`, tenantID,
		))
		assertConversationProblem(t, response, test.status, test.code)
	}
}
