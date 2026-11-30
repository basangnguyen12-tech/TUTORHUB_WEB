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

// MSG-SYNC-05A (ADR-0048 v2 §6): PUT /class-settings and POST
// /reactions/read. Which conversation a viewer acknowledged never reaches a
// log beyond the request path.

type fakeSlice5Service struct {
	settingsInput  conversation.ClassSettingsInput
	settingsResult conversation.Conversation
	settingsCalls  int
	readsResult    conversation.ReactionReadState
	readsCalls     int
	err            error
	access         conversation.AccessContext
	conversation   uuid.UUID
}

func (service *fakeConversationService) UpdateClassSettings(
	_ context.Context, access conversation.AccessContext, conversationID uuid.UUID,
	input conversation.ClassSettingsInput,
) (conversation.Conversation, error) {
	service.slice5.settingsCalls++
	service.slice5.settingsInput = input
	service.slice5.access, service.slice5.conversation = access, conversationID
	return service.slice5.settingsResult, service.slice5.err
}

func (service *fakeConversationService) MarkReactionsRead(
	_ context.Context, access conversation.AccessContext, conversationID uuid.UUID,
) (conversation.ReactionReadState, error) {
	service.slice5.readsCalls++
	service.slice5.access, service.slice5.conversation = access, conversationID
	return service.slice5.readsResult, service.slice5.err
}

func TestClassSettingsHandlerValidatesRequiresCSRFAndMapsErrors(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID := uuid.New(), uuid.New(), uuid.New()
	allow, unseen := true, 2
	newestID := uuid.New()
	status := "active"
	// MSG-SYNC-05C: the newest unseen reaction and its reactor.
	haha := conversation.ReactionHaha
	reactorID := uuid.New()
	service := &fakeConversationService{slice5: fakeSlice5Service{
		settingsResult: conversation.Conversation{
			ID: conversationID, Kind: conversation.KindClass, Title: "Toán 10A",
			ClassStatus: &status, Participants: []conversation.Participant{},
			AllowMemberPins: &allow, UnseenReactionCount: &unseen, UnseenReactionMessageID: &newestID,
			UnseenReactionKey: &haha,
			UnseenReactionActor: &conversation.MessageAuthor{
				UserID: reactorID, DisplayName: "Nguyễn Minh Anh",
			},
			ViewerAccess: conversation.ViewerAccess{
				CanPostMessages: true, CanModerateMessages: true, CanPinMessages: true,
				CanManagePinSettings: true,
			},
		},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/class-settings"

	for _, body := range []string{
		``, `{}`, `[]`, `{"allow_member_pins":null}`, `{"allow_member_pins":"yes"}`,
		`{"allow_member_pins":true,"participant_chat_enabled":true}`,
		`{"allow_member_pins":true,"allow_member_pins":false}`,
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPut, path, body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.slice5.settingsCalls != 0 {
		t.Fatalf("invalid bodies reached the service %d times", service.slice5.settingsCalls)
	}

	response := httptest.NewRecorder()
	handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(
		http.MethodPut, path, `{"allow_member_pins":true}`, tenantID,
	))
	if response.Code != http.StatusOK {
		t.Fatalf("update status=%d body=%s", response.Code, response.Body.String())
	}
	assertConversationHeaders(t, response)
	if service.slice5.settingsCalls != 1 || !service.slice5.settingsInput.AllowMemberPins ||
		service.slice5.conversation != conversationID || service.slice5.access.ActorID != userID ||
		service.slice5.access.TenantID != tenantID {
		t.Fatalf("unexpected settings invocation: %+v", service.slice5)
	}
	var body struct {
		AllowMemberPins         *bool  `json:"allow_member_pins"`
		UnseenReactionCount     *int   `json:"unseen_reaction_count"`
		UnseenReactionMessageID string `json:"unseen_reaction_message_id"`
		UnseenReactionKey       string `json:"unseen_reaction_key"`
		UnseenReactionActor     *struct {
			UserID      string `json:"user_id"`
			DisplayName string `json:"display_name"`
		} `json:"unseen_reaction_actor"`
		ViewerAccess struct {
			CanManagePinSettings bool `json:"can_manage_pin_settings"`
			CanPinMessages       bool `json:"can_pin_messages"`
		} `json:"viewer_access"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil ||
		body.AllowMemberPins == nil || !*body.AllowMemberPins || body.UnseenReactionCount == nil ||
		*body.UnseenReactionCount != 2 || body.UnseenReactionMessageID != newestID.String() ||
		body.UnseenReactionKey != "haha" || body.UnseenReactionActor == nil ||
		body.UnseenReactionActor.UserID != reactorID.String() ||
		body.UnseenReactionActor.DisplayName != "Nguyễn Minh Anh" ||
		!body.ViewerAccess.CanManagePinSettings || !body.ViewerAccess.CanPinMessages {
		t.Fatalf("settings body=%s err=%v", response.Body.String(), err)
	}

	withoutCSRF := httptest.NewRequest(http.MethodPut, path, strings.NewReader(`{"allow_member_pins":false}`))
	withoutCSRF.Header.Set("Content-Type", "application/json")
	withoutCSRF.Header.Set(conversationTenantHeader, tenantID.String())
	addSessionCookie(withoutCSRF)
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, withoutCSRF)
	if rejected.Code != http.StatusForbidden || service.slice5.settingsCalls != 1 {
		t.Fatalf("update without CSRF status=%d calls=%d", rejected.Code, service.slice5.settingsCalls)
	}

	for _, method := range []string{http.MethodPatch, http.MethodPost, http.MethodGet} {
		wrong := httptest.NewRecorder()
		handler.ServeHTTP(wrong, conversationAuthenticatedMutationRequest(method, path, `{"allow_member_pins":true}`, tenantID))
		if wrong.Code != http.StatusMethodNotAllowed || wrong.Header().Get("Allow") != http.MethodPut {
			t.Fatalf("%s status=%d allow=%q", method, wrong.Code, wrong.Header().Get("Allow"))
		}
	}
	invalidConversation := httptest.NewRecorder()
	handler.ServeHTTP(invalidConversation, conversationAuthenticatedMutationRequest(
		http.MethodPut, "/api/v1/conversations/nope/class-settings", `{"allow_member_pins":true}`, tenantID,
	))
	assertConversationProblem(t, invalidConversation, http.StatusNotFound, "conversation_not_found")

	for _, test := range []struct {
		err    error
		status int
		code   string
	}{
		{conversation.ErrPinSettingsForbidden, http.StatusForbidden, "pin_settings_forbidden"},
		{conversation.ErrKindMismatch, http.StatusConflict, "conversation_kind_mismatch"},
		{conversation.ErrReadOnly, http.StatusConflict, "conversation_read_only"},
		{conversation.ErrNotFound, http.StatusNotFound, "conversation_not_found"},
		{conversation.ErrAccessDenied, http.StatusForbidden, "conversation_forbidden"},
		{featurecontrol.ErrFeatureDisabled, http.StatusForbidden, "feature_disabled"},
	} {
		service.slice5.err = test.err
		mapped := httptest.NewRecorder()
		handler.ServeHTTP(mapped, conversationAuthenticatedMutationRequest(
			http.MethodPut, path, `{"allow_member_pins":false}`, tenantID,
		))
		assertConversationProblem(t, mapped, test.status, test.code)
	}
}

func TestReactionsReadHandlerAcceptsEmptyBodiesAndRateLimits(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID := uuid.New(), uuid.New(), uuid.New()
	seenAt := time.Date(2026, 11, 30, 2, 0, 0, 123456000, time.UTC)
	service := &fakeConversationService{slice5: fakeSlice5Service{
		readsResult: conversation.ReactionReadState{SeenAt: seenAt},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/reactions/read"

	for name, request := range map[string]*http.Request{
		"no body":      conversationAuthenticatedMutationRequest(http.MethodPost, path, "", tenantID),
		"empty object": conversationAuthenticatedMutationRequest(http.MethodPost, path, `{}`, tenantID),
		"whitespace":   conversationAuthenticatedMutationRequest(http.MethodPost, path, "  \n", tenantID),
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusOK {
			t.Fatalf("%s status=%d body=%s", name, response.Code, response.Body.String())
		}
		assertConversationHeaders(t, response)
		if strings.TrimSpace(response.Body.String()) != `{"seen_at":"2026-11-30T02:00:00.123456Z","unseen_reaction_count":0}` {
			t.Fatalf("%s body=%q", name, response.Body.String())
		}
	}
	if service.slice5.readsCalls != 3 || service.slice5.conversation != conversationID ||
		service.slice5.access.ActorID != userID || service.slice5.access.TenantID != tenantID {
		t.Fatalf("unexpected reads invocation: %+v", service.slice5)
	}

	for _, body := range []string{`[]`, `null`, `{"conversation_id":"x"}`, `{}{}`, `"x"`} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPost, path, body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	untyped := conversationAuthenticatedMutationRequest(http.MethodPost, path, `{}`, tenantID)
	untyped.Header.Del("Content-Type")
	untypedResponse := httptest.NewRecorder()
	handler.ServeHTTP(untypedResponse, untyped)
	assertConversationProblem(t, untypedResponse, http.StatusBadRequest, "conversation_invalid")
	if service.slice5.readsCalls != 3 {
		t.Fatalf("invalid bodies reached the service: calls=%d", service.slice5.readsCalls)
	}

	withoutCSRF := httptest.NewRequest(http.MethodPost, path, nil)
	withoutCSRF.Header.Set(conversationTenantHeader, tenantID.String())
	addSessionCookie(withoutCSRF)
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, withoutCSRF)
	if rejected.Code != http.StatusForbidden || service.slice5.readsCalls != 3 {
		t.Fatalf("reads without CSRF status=%d calls=%d", rejected.Code, service.slice5.readsCalls)
	}
	get := httptest.NewRecorder()
	handler.ServeHTTP(get, conversationAuthenticatedGetRequest(path, tenantID))
	if get.Code != http.StatusMethodNotAllowed || get.Header().Get("Allow") != http.MethodPost {
		t.Fatalf("GET status=%d allow=%q", get.Code, get.Header().Get("Allow"))
	}

	service.slice5.err = &featurecontrol.QuotaExceededError{
		Quota: "actor_reaction_reads_per_minute", Limit: 120, Used: 120,
		ResetAt: seenAt.Add(17 * time.Second), RetryAfter: 17 * time.Second,
	}
	limited := httptest.NewRecorder()
	handler.ServeHTTP(limited, conversationAuthenticatedMutationRequest(http.MethodPost, path, "", tenantID))
	if limited.Code != http.StatusTooManyRequests || limited.Header().Get("Retry-After") != "17" {
		t.Fatalf("limited status=%d retry=%q body=%s", limited.Code, limited.Header().Get("Retry-After"), limited.Body.String())
	}
	service.slice5.err = conversation.ErrNotFound
	missing := httptest.NewRecorder()
	handler.ServeHTTP(missing, conversationAuthenticatedMutationRequest(http.MethodPost, path, `{}`, tenantID))
	assertConversationProblem(t, missing, http.StatusNotFound, "conversation_not_found")
}

func TestSlice5HandlersNeverLogActorOrSettings(t *testing.T) {
	t.Parallel()
	tenantID, userID := uuid.New(), uuid.New()
	var logs bytes.Buffer
	service := &fakeConversationService{slice5: fakeSlice5Service{err: errUnexpectedReactionStore}}
	handler := NewHandlerWithOptions(
		config.Config{
			Environment: "test", Port: "8080", WebOrigin: "http://localhost:5173",
			Authentication: config.AuthenticationConfig{SessionTTL: 8 * time.Hour},
		},
		slog.New(slog.NewTextHandler(&logs, nil)),
		Options{
			Clock:    func() time.Time { return conversationTestTime },
			Identity: classIdentityService(tenantID, userID, nil), Conversations: service,
		},
	)
	base := "/api/v1/conversations/" + uuid.NewString()
	for _, request := range []*http.Request{
		conversationAuthenticatedMutationRequest(http.MethodPut, base+"/class-settings", `{"allow_member_pins":true}`, tenantID),
		conversationAuthenticatedMutationRequest(http.MethodPost, base+"/reactions/read", `{}`, tenantID),
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		assertConversationProblem(t, response, http.StatusServiceUnavailable, "conversation_unavailable")
	}
	for _, secretValue := range []string{userID.String(), "allow_member_pins"} {
		if strings.Contains(logs.String(), secretValue) {
			t.Fatalf("logs leak %q: %s", secretValue, logs.String())
		}
	}
}
