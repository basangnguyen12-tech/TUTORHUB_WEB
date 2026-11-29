package httpapi

import (
	"bytes"
	"context"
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

// MSG-SYNC-04 (ADR-0048 v2 §5): PUT/GET /viewer-marks and marks_after on
// /changes. Message IDs and marks never reach a log.

type fakeMarksService struct {
	updateInput  conversation.UpdateViewerMarksInput
	updateResult conversation.ViewerMarksUpdate
	updateCalls  int
	starredInput conversation.ListStarredMessagesInput
	starredPage  conversation.StarredMessagesPage
	starredCalls int
	err          error
	access       conversation.AccessContext
	conversation uuid.UUID
}

func (service *fakeConversationService) UpdateViewerMarks(
	_ context.Context, access conversation.AccessContext, conversationID uuid.UUID,
	input conversation.UpdateViewerMarksInput,
) (conversation.ViewerMarksUpdate, error) {
	service.marks.updateCalls++
	service.marks.updateInput = input
	service.marks.access, service.marks.conversation = access, conversationID
	return service.marks.updateResult, service.marks.err
}

func (service *fakeConversationService) ListStarredMessages(
	_ context.Context, access conversation.AccessContext, conversationID uuid.UUID,
	input conversation.ListStarredMessagesInput,
) (conversation.StarredMessagesPage, error) {
	service.marks.starredCalls++
	service.marks.starredInput = input
	service.marks.access, service.marks.conversation = access, conversationID
	return service.marks.starredPage, service.marks.err
}

func TestViewerMarksUpdateHandlerValidatesAndRequiresCSRF(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID := uuid.New(), uuid.New(), uuid.New()
	first, second := uuid.New(), uuid.New()
	starredAt := time.Date(2026, 11, 29, 8, 0, 0, 0, time.UTC)
	service := &fakeConversationService{marks: fakeMarksService{
		updateResult: conversation.ViewerMarksUpdate{
			Items: []conversation.ViewerMessageMark{
				{MessageID: first, Starred: true, StarredAt: &starredAt},
				{MessageID: second, Starred: true, StarredAt: &starredAt},
			},
			MarksCursor: "thmarksv1_after",
		},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/viewer-marks"

	for _, body := range []string{
		`{}`,
		`{"message_ids":["` + first.String() + `"]}`,
		`{"message_ids":["nope"],"starred":true}`,
		`{"message_ids":null,"hidden":true}`,
		`{"message_ids":["` + first.String() + `"],"starred":"yes"}`,
		`{"message_ids":["` + first.String() + `"],"starred":true,"pinned":true}`,
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPut, path, body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.marks.updateCalls != 0 {
		t.Fatalf("invalid bodies reached the service %d times", service.marks.updateCalls)
	}

	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPut, path,
		`{"message_ids":["`+first.String()+`","`+second.String()+`"],"starred":true}`, tenantID))
	if response.Code != http.StatusOK {
		t.Fatalf("update status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	input := service.marks.updateInput
	if service.marks.updateCalls != 1 || service.marks.conversation != conversationID ||
		len(input.MessageIDs) != 2 || input.MessageIDs[0] != first || input.Starred == nil || !*input.Starred ||
		input.Hidden != nil || service.marks.access.ActorID != userID || service.marks.access.TenantID != tenantID {
		t.Fatalf("unexpected update invocation: %+v", input)
	}
	var body struct {
		Items []struct {
			MessageID string `json:"message_id"`
			Starred   bool   `json:"starred"`
			Hidden    bool   `json:"hidden"`
		} `json:"items"`
		MarksCursor string `json:"marks_cursor"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil ||
		len(body.Items) != 2 || body.MarksCursor != "thmarksv1_after" || !body.Items[0].Starred {
		t.Fatalf("update body=%s err=%v", response.Body.String(), err)
	}

	hide := httptest.NewRecorder()
	handler.ServeHTTP(hide, conversationAuthenticatedMutationRequest(http.MethodPut, path,
		`{"message_ids":["`+first.String()+`"],"hidden":true}`, tenantID))
	if hide.Code != http.StatusOK || service.marks.updateInput.Hidden == nil || !*service.marks.updateInput.Hidden ||
		service.marks.updateInput.Starred != nil {
		t.Fatalf("hide status=%d input=%+v", hide.Code, service.marks.updateInput)
	}

	withoutCSRF := httptest.NewRequest(http.MethodPut, path, strings.NewReader(`{"message_ids":["`+first.String()+`"],"hidden":true}`))
	withoutCSRF.Header.Set("Content-Type", "application/json")
	withoutCSRF.Header.Set(conversationTenantHeader, tenantID.String())
	addSessionCookie(withoutCSRF)
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, withoutCSRF)
	if rejected.Code != http.StatusForbidden || service.marks.updateCalls != 2 {
		t.Fatalf("update without CSRF status=%d calls=%d", rejected.Code, service.marks.updateCalls)
	}

	post := httptest.NewRecorder()
	handler.ServeHTTP(post, conversationAuthenticatedMutationRequest(http.MethodPost, path, `{}`, tenantID))
	if post.Code != http.StatusMethodNotAllowed || post.Header().Get("Allow") != "GET, HEAD, PUT" {
		t.Fatalf("POST status=%d allow=%q", post.Code, post.Header().Get("Allow"))
	}
	invalidConversation := httptest.NewRecorder()
	handler.ServeHTTP(invalidConversation, conversationAuthenticatedMutationRequest(http.MethodPut,
		"/api/v1/conversations/nope/viewer-marks", `{"message_ids":["`+first.String()+`"],"hidden":true}`, tenantID))
	assertConversationProblem(t, invalidConversation, http.StatusNotFound, "conversation_not_found")
}

func TestViewerMarksHandlersMapCodedProblemsAndRateLimit(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	service := &fakeConversationService{}
	handler := conversationTestHandler(classIdentityService(tenantID, uuid.New(), nil), service)
	path := "/api/v1/conversations/" + uuid.NewString() + "/viewer-marks"
	body := `{"message_ids":["` + uuid.NewString() + `"],"starred":true}`
	for _, testCase := range []struct {
		err    error
		status int
		code   string
	}{
		{conversation.ErrMessageNotFound, http.StatusNotFound, "message_not_found"},
		{conversation.ErrMessageDeleted, http.StatusConflict, "message_deleted"},
		{conversation.ErrNotFound, http.StatusNotFound, "conversation_not_found"},
		{conversation.ErrInvalidInput, http.StatusBadRequest, "conversation_invalid"},
		{featurecontrol.ErrFeatureDisabled, http.StatusForbidden, "feature_disabled"},
	} {
		service.marks.err = testCase.err
		for _, request := range []*http.Request{
			conversationAuthenticatedMutationRequest(http.MethodPut, path, body, tenantID),
			conversationAuthenticatedGetRequest(path, tenantID),
		} {
			if testCase.err == conversation.ErrMessageDeleted && request.Method == http.MethodGet {
				continue
			}
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			assertConversationProblem(t, response, testCase.status, testCase.code)
		}
	}
	service.marks.err = &featurecontrol.QuotaExceededError{
		Quota: "actor_viewer_marks_per_minute", Limit: 120, Used: 120, RetryAfter: 7 * time.Second,
	}
	limited := httptest.NewRecorder()
	handler.ServeHTTP(limited, conversationAuthenticatedMutationRequest(http.MethodPut, path, body, tenantID))
	assertConversationProblem(t, limited, http.StatusTooManyRequests, "quota_exceeded")
	if limited.Header().Get("Retry-After") != "7" {
		t.Fatalf("Retry-After=%q", limited.Header().Get("Retry-After"))
	}
}

func TestStarredMessagesHandlerParsesQuery(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID := uuid.New(), uuid.New(), uuid.New()
	service := &fakeConversationService{marks: fakeMarksService{
		starredPage: conversation.StarredMessagesPage{
			Items: []conversation.StarredMessage{{
				MessageID: uuid.New(), Sequence: 3, Kind: conversation.MessageContentText, Excerpt: "Bài 3",
				Author:    conversation.MessageAuthor{UserID: uuid.New(), DisplayName: "Cô Mai"},
				CreatedAt: conversationTestTime, StarredAt: conversationTestTime,
			}},
			NextCursor: "thstarsv1_next",
		},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/viewer-marks"
	for _, query := range []string{
		"?starred=false", "?starred=maybe", "?limit=0", "?limit=x",
		"?cursor=" + strings.Repeat("a", 513),
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedGetRequest(path+query, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.marks.starredCalls != 0 {
		t.Fatalf("invalid queries reached the service %d times", service.marks.starredCalls)
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedGetRequest(path+"?starred=true&limit=20&cursor=thstarsv1_a", tenantID))
	if response.Code != http.StatusOK {
		t.Fatalf("starred status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	if service.marks.starredInput.Limit != 20 || service.marks.starredInput.Cursor != "thstarsv1_a" ||
		service.marks.conversation != conversationID || service.marks.access.ActorID != userID {
		t.Fatalf("unexpected starred invocation: %+v", service.marks.starredInput)
	}
	if !strings.Contains(response.Body.String(), `"next_cursor":"thstarsv1_next"`) ||
		!strings.Contains(response.Body.String(), `"excerpt":"Bài 3"`) ||
		strings.Contains(response.Body.String(), userID.String()) {
		t.Fatalf("starred body=%s", response.Body.String())
	}
	defaults := httptest.NewRecorder()
	handler.ServeHTTP(defaults, conversationAuthenticatedGetRequest(path, tenantID))
	if defaults.Code != http.StatusOK || service.marks.starredInput.Limit != 0 || service.marks.starredInput.Cursor != "" {
		t.Fatalf("default starred status=%d input=%+v", defaults.Code, service.marks.starredInput)
	}
}

func TestConversationChangesHandlerParsesMarksAfter(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID := uuid.New(), uuid.New(), uuid.New()
	starredAt := time.Date(2026, 11, 29, 8, 0, 0, 0, time.UTC)
	marked := uuid.New()
	service := &fakeConversationService{changesPage: conversation.ChangesPage{
		ActivitySeq: 12, PollAfterMS: 4000, MarksCursor: "thmarksv1_next",
		ViewerMarks: []conversation.ViewerMessageMark{
			{MessageID: marked, Starred: true, StarredAt: &starredAt},
		},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	basePath := "/api/v1/conversations/" + conversationID.String() + "/changes"
	for _, query := range []string{"?after_seq=1&marks_after=", "?after_seq=1&marks_after=" + strings.Repeat("a", 513)} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedGetRequest(basePath+query, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.changesCalls != 0 {
		t.Fatalf("invalid marks_after reached the service %d times", service.changesCalls)
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedGetRequest(basePath+"?after_seq=12&marks_after=thmarksv1_prev", tenantID))
	if response.Code != http.StatusOK || service.changesInput.MarksAfter != "thmarksv1_prev" ||
		service.changesInput.AfterSeq != 12 {
		t.Fatalf("changes status=%d input=%+v", response.Code, service.changesInput)
	}
	body := response.Body.String()
	if !strings.Contains(body, `"viewer_marks":[{"message_id":"`+marked.String()+`","starred":true,"starred_at":"2026-11-29T08:00:00Z","hidden":false}]`) ||
		!strings.Contains(body, `"marks_cursor":"thmarksv1_next"`) {
		t.Fatalf("changes body=%s", body)
	}
	absent := httptest.NewRecorder()
	handler.ServeHTTP(absent, conversationAuthenticatedGetRequest(basePath+"?after_seq=12", tenantID))
	if absent.Code != http.StatusOK || service.changesInput.MarksAfter != "" {
		t.Fatalf("changes without marks_after status=%d input=%+v", absent.Code, service.changesInput)
	}
}

func TestViewerMarksHandlersNeverLogMessageIDs(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	var logs bytes.Buffer
	service := &fakeConversationService{marks: fakeMarksService{err: errUnexpectedReactionStore}}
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
	secret := uuid.New()
	path := "/api/v1/conversations/" + uuid.NewString() + "/viewer-marks"
	for _, request := range []*http.Request{
		conversationAuthenticatedMutationRequest(http.MethodPut, path, `{"message_ids":["`+secret.String()+`"],"hidden":true}`, tenantID),
		conversationAuthenticatedGetRequest(path+"?cursor=thstarsv1_private", tenantID),
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		assertConversationProblem(t, response, http.StatusServiceUnavailable, "conversation_unavailable")
	}
	for _, secretValue := range []string{secret.String(), "thstarsv1_private", `"hidden"`} {
		if strings.Contains(logs.String(), secretValue) {
			t.Fatalf("logs leak %q: %s", secretValue, logs.String())
		}
	}
}
