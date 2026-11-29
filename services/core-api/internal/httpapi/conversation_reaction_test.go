package httpapi

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-02 (ADR-0048 v2 §3): POST/GET /messages/{id}/reactions.

func TestMessageReactionMutationHandlerParsesDeltasStrictly(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	userID := uuid.New()
	conversationID := uuid.New()
	messageID := uuid.New()
	applied := 2
	last := conversation.ReactionLove
	service := &fakeConversationService{reactionSummary: conversation.MessageReactionsSummary{
		Counts:      conversation.ReactionCounts{conversation.ReactionLove: 2, conversation.ReactionLike: 4},
		Total:       6,
		Mine:        conversation.ViewerReactions{Counts: conversation.ReactionCounts{conversation.ReactionLove: 2}, Last: &last},
		AppliedTaps: &applied,
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/messages/" + messageID.String() + "/reactions"
	mutationID := uuid.New().String()

	for _, body := range []string{
		`{}`,
		`{"client_mutation_id":"` + mutationID + `"}`,
		`{"client_mutation_id":"nope","operation":"clear"}`,
		`{"client_mutation_id":"` + mutationID + `","operation":"toggle"}`,
		`{"client_mutation_id":"` + mutationID + `","operation":"add","reaction_key":"like"}`,
		`{"client_mutation_id":"` + mutationID + `","operation":"add","taps":1}`,
		`{"client_mutation_id":"` + mutationID + `","operation":"add","reaction_key":"like","taps":1.5}`,
		`{"client_mutation_id":"` + mutationID + `","operation":"clear","reaction_key":"like"}`,
		`{"client_mutation_id":"` + mutationID + `","operation":"clear","taps":1}`,
		`{"client_mutation_id":"` + mutationID + `","operation":"clear","extra":true}`,
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationMutationRequest(path, body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.reactionCalls != 0 {
		t.Fatalf("invalid deltas reached the service %d times", service.reactionCalls)
	}

	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationMutationRequest(
		path,
		`{"client_mutation_id":"`+mutationID+`","operation":"add","reaction_key":"love","taps":3}`,
		tenantID,
	))
	if response.Code != http.StatusOK {
		t.Fatalf("add status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	if service.reactionCalls != 1 || service.reactionConversationID != conversationID ||
		service.reactionMessageID != messageID || service.reactionAccess.ActorID != userID ||
		service.reactionInput.Operation != conversation.ReactionOperationAdd ||
		service.reactionInput.ReactionKey != conversation.ReactionLove ||
		service.reactionInput.Taps != 3 || service.reactionInput.ClientMutationID.String() != mutationID {
		t.Fatalf("unexpected add invocation: %+v", service.reactionInput)
	}
	if body := strings.TrimSpace(response.Body.String()); body !=
		`{"counts":{"like":4,"love":2},"total":6,"mine":{"counts":{"love":2},"last":"love"},"applied_taps":2}` {
		t.Fatalf("add body=%s", body)
	}

	clear := httptest.NewRecorder()
	handler.ServeHTTP(clear, conversationMutationRequest(
		path, `{"client_mutation_id":"`+mutationID+`","operation":"clear"}`, tenantID,
	))
	if clear.Code != http.StatusOK || service.reactionInput.Operation != conversation.ReactionOperationClear ||
		service.reactionInput.ReactionKey != "" || service.reactionInput.Taps != 0 {
		t.Fatalf("clear status=%d input=%+v", clear.Code, service.reactionInput)
	}

	withoutCSRF := httptest.NewRequest(http.MethodPost, path, strings.NewReader(`{"client_mutation_id":"`+mutationID+`","operation":"clear"}`))
	withoutCSRF.Header.Set("Content-Type", "application/json")
	withoutCSRF.Header.Set(conversationTenantHeader, tenantID.String())
	addSessionCookie(withoutCSRF)
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, withoutCSRF)
	if rejected.Code != http.StatusForbidden || service.reactionCalls != 2 {
		t.Fatalf("POST without CSRF status=%d calls=%d", rejected.Code, service.reactionCalls)
	}

	put := httptest.NewRecorder()
	handler.ServeHTTP(put, conversationAuthenticatedMutationRequest(http.MethodPut, path, `{}`, tenantID))
	if put.Code != http.StatusMethodNotAllowed || put.Header().Get("Allow") != "GET, HEAD, POST" {
		t.Fatalf("PUT status=%d allow=%q", put.Code, put.Header().Get("Allow"))
	}
}

func TestMessageReactionMutationHandlerMapsCodedProblems(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	conversationID := uuid.New()
	messageID := uuid.New()
	service := &fakeConversationService{}
	handler := conversationTestHandler(classIdentityService(tenantID, uuid.New(), nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/messages/" + messageID.String() + "/reactions"
	body := `{"client_mutation_id":"` + uuid.New().String() + `","operation":"add","reaction_key":"like","taps":1}`

	for _, testCase := range []struct {
		err    error
		status int
		code   string
	}{
		{conversation.ErrMessageDeleted, http.StatusConflict, "message_deleted"},
		{conversation.ErrReactionIdempotencyConflict, http.StatusConflict, "reaction_idempotency_conflict"},
		{conversation.ErrMessageNotFound, http.StatusNotFound, "message_not_found"},
		{conversation.ErrNotFound, http.StatusNotFound, "conversation_not_found"},
		{conversation.ErrReadOnly, http.StatusConflict, "conversation_read_only"},
		{featurecontrol.ErrFeatureDisabled, http.StatusForbidden, "feature_disabled"},
	} {
		service.reactionError = testCase.err
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationMutationRequest(path, body, tenantID))
		assertConversationProblem(t, response, testCase.status, testCase.code)
	}

	service.reactionError = &featurecontrol.QuotaExceededError{
		Quota: "actor_message_reactions_per_minute", Limit: 120, Used: 120,
		RetryAfter: 7 * time.Second,
	}
	limited := httptest.NewRecorder()
	handler.ServeHTTP(limited, conversationMutationRequest(path, body, tenantID))
	assertConversationProblem(t, limited, http.StatusTooManyRequests, "quota_exceeded")
	if limited.Header().Get("Retry-After") != "7" {
		t.Fatalf("Retry-After=%q, want 7", limited.Header().Get("Retry-After"))
	}

	invalidMessage := httptest.NewRecorder()
	handler.ServeHTTP(invalidMessage, conversationMutationRequest(
		"/api/v1/conversations/"+conversationID.String()+"/messages/not-a-uuid/reactions", body, tenantID,
	))
	assertConversationProblem(t, invalidMessage, http.StatusNotFound, "message_not_found")
}

func TestMessageReactionMutationNeverLogsTheReactionChoice(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	var logs bytes.Buffer
	service := &fakeConversationService{reactionError: errUnexpectedReactionStore}
	handler := NewHandlerWithOptions(
		config.Config{
			Environment: "test", Port: "8080", WebOrigin: "http://localhost:5173",
			Authentication: config.AuthenticationConfig{SessionTTL: 8 * time.Hour},
		},
		slog.New(slog.NewTextHandler(&logs, nil)),
		Options{
			Clock:    func() time.Time { return conversationTestTime },
			Identity: classIdentityService(tenantID, uuid.New(), nil), Conversations: service,
		},
	)
	path := "/api/v1/conversations/" + uuid.New().String() + "/messages/" + uuid.New().String() + "/reactions"
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationMutationRequest(
		path,
		`{"client_mutation_id":"`+uuid.New().String()+`","operation":"add","reaction_key":"angry","taps":42}`,
		tenantID,
	))
	assertConversationProblem(t, response, http.StatusServiceUnavailable, "conversation_unavailable")
	for _, forbidden := range []string{"angry", "reaction_key", `"taps"`, "taps=", "taps\":"} {
		if strings.Contains(logs.String(), forbidden) {
			t.Fatalf("reaction failure log leaked %q: %s", forbidden, logs.String())
		}
	}
}

type reactionStoreError struct{}

func (reactionStoreError) Error() string { return "add reaction taps: PostgreSQL error 23514" }

var errUnexpectedReactionStore = reactionStoreError{}

func TestMessageReactionListHandlerParsesFilterAndPages(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	viewerID := uuid.New()
	conversationID := uuid.New()
	messageID := uuid.New()
	name := "Cô Mai"
	service := &fakeConversationService{reactorPage: conversation.MessageReactionListPage{
		Viewer: &conversation.MessageReactor{
			ActiveMember: true, UserID: &viewerID, DisplayName: &name, Total: 2,
			Counts: conversation.ReactionCounts{conversation.ReactionLove: 2},
		},
		Items: []conversation.MessageReactor{{
			ActiveMember: false, Total: 1,
			Counts: conversation.ReactionCounts{conversation.ReactionLove: 1},
		}},
		NextCursor: "threactv1_next",
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, viewerID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/messages/" + messageID.String() + "/reactions"

	for _, query := range []string{"?reaction_key=thumbs", "?limit=0", "?limit=x"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedGetRequest(path+query, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.reactorCalls != 0 {
		t.Fatal("invalid list queries reached the service")
	}

	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedGetRequest(
		path+"?reaction_key=love&cursor=threactv1_prev&limit=40", tenantID,
	))
	if response.Code != http.StatusOK {
		t.Fatalf("list status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	if service.reactorMessageID != messageID || service.reactorInput.Limit != 40 ||
		service.reactorInput.Cursor != "threactv1_prev" || service.reactorInput.ReactionKey == nil ||
		*service.reactorInput.ReactionKey != conversation.ReactionLove {
		t.Fatalf("list input=%+v", service.reactorInput)
	}
	var page map[string]any
	if err := json.Unmarshal(response.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	items := page["items"].([]any)
	former := items[0].(map[string]any)
	if _, ok := former["user_id"]; ok || former["active_member"] != false {
		t.Fatalf("former member exposed identity: %#v", former)
	}
	if page["next_cursor"] != "threactv1_next" || page["viewer"].(map[string]any)["display_name"] != name {
		t.Fatalf("list page=%#v", page)
	}

	service.reactorError = conversation.ErrMessageNotFound
	gone := httptest.NewRecorder()
	handler.ServeHTTP(gone, conversationAuthenticatedGetRequest(path, tenantID))
	assertConversationProblem(t, gone, http.StatusNotFound, "message_not_found")

	unauthenticated := httptest.NewRequest(http.MethodGet, path, nil)
	unauthenticated.Header.Set(conversationTenantHeader, tenantID.String())
	unauthenticatedResponse := httptest.NewRecorder()
	handler.ServeHTTP(unauthenticatedResponse, unauthenticated)
	if unauthenticatedResponse.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated list status=%d", unauthenticatedResponse.Code)
	}
}
