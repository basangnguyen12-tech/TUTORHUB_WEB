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

// MSG-SYNC-03 (ADR-0048 v2 §4): poll votes, options, close, voters, the
// board poll list, message pins and the pin list.

type fakePollService struct {
	embed          conversation.PollEmbed
	err            error
	voteInput      conversation.PollVoteInput
	voteCalls      int
	optionInput    conversation.AddPollOptionInput
	optionCalls    int
	closeCalls     int
	votersInput    conversation.ListPollVotersInput
	votersPage     conversation.PollVotersPage
	votersCalls    int
	listInput      conversation.ListPollsInput
	listPage       conversation.ConversationPollsPage
	listCalls      int
	pinInput       conversation.PinMessageInput
	pinResult      conversation.MessagePinResult
	pinCalls       int
	pins           conversation.ConversationPins
	pinsCalls      int
	conversationID uuid.UUID
	messageID      uuid.UUID
	access         conversation.AccessContext
}

func (service *fakeConversationService) VotePoll(
	_ context.Context, access conversation.AccessContext, conversationID, messageID uuid.UUID,
	input conversation.PollVoteInput,
) (conversation.PollEmbed, error) {
	service.polls.voteCalls++
	service.polls.voteInput = input
	service.polls.access, service.polls.conversationID, service.polls.messageID = access, conversationID, messageID
	return service.polls.embed, service.polls.err
}

func (service *fakeConversationService) AddPollOption(
	_ context.Context, _ conversation.AccessContext, _, messageID uuid.UUID,
	input conversation.AddPollOptionInput,
) (conversation.PollEmbed, error) {
	service.polls.optionCalls++
	service.polls.optionInput = input
	service.polls.messageID = messageID
	return service.polls.embed, service.polls.err
}

func (service *fakeConversationService) ClosePoll(
	_ context.Context, _ conversation.AccessContext, _, messageID uuid.UUID,
) (conversation.PollEmbed, error) {
	service.polls.closeCalls++
	service.polls.messageID = messageID
	return service.polls.embed, service.polls.err
}

func (service *fakeConversationService) ListPollVoters(
	_ context.Context, _ conversation.AccessContext, _, messageID uuid.UUID,
	input conversation.ListPollVotersInput,
) (conversation.PollVotersPage, error) {
	service.polls.votersCalls++
	service.polls.votersInput = input
	service.polls.messageID = messageID
	return service.polls.votersPage, service.polls.err
}

func (service *fakeConversationService) ListPolls(
	_ context.Context, _ conversation.AccessContext, conversationID uuid.UUID,
	input conversation.ListPollsInput,
) (conversation.ConversationPollsPage, error) {
	service.polls.listCalls++
	service.polls.listInput = input
	service.polls.conversationID = conversationID
	return service.polls.listPage, service.polls.err
}

func (service *fakeConversationService) SetMessagePin(
	_ context.Context, _ conversation.AccessContext, _, messageID uuid.UUID,
	input conversation.PinMessageInput,
) (conversation.MessagePinResult, error) {
	service.polls.pinCalls++
	service.polls.pinInput = input
	service.polls.messageID = messageID
	return service.polls.pinResult, service.polls.err
}

func (service *fakeConversationService) ListPins(
	_ context.Context, _ conversation.AccessContext, conversationID uuid.UUID,
) (conversation.ConversationPins, error) {
	service.polls.pinsCalls++
	service.polls.conversationID = conversationID
	return service.polls.pins, service.polls.err
}

func testPollEmbed() conversation.PollEmbed {
	return conversation.PollEmbed{
		Kind: conversation.EmbedKindPoll, Available: true, Question: "Đi đâu?",
		Options: []conversation.PollOption{
			{Index: 0, Label: "Đà Lạt"}, {Index: 1, Label: "Vũng Tàu"},
		},
		AllowMultiple: true, VoterVisibility: conversation.PollVoterVisibilityPublic,
		State:  conversation.PollStateOpen,
		Viewer: conversation.PollViewerState{CanVote: true, HasVoted: true, CanViewVoters: true},
		Tally:  conversation.PollTally{Visible: true, Counts: []int{1, 0}, Voters: 1, Mine: []int{0}},
	}
}

func TestSendMessageHandlerParsesPollEmbedsWithZaloDefaults(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID := uuid.New(), uuid.New(), uuid.New()
	service := &fakeConversationService{messageResult: conversation.MessageMutationResult{
		Created: true,
		Message: conversation.Message{ID: uuid.New(), ConversationID: conversationID, State: conversation.MessageStateActive},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	path := "/api/v1/conversations/" + conversationID.String() + "/messages"
	send := func(embed string) *httptest.ResponseRecorder {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationMutationRequest(path,
			`{"client_message_id":"`+uuid.NewString()+`","content":"","embed":`+embed+`}`, tenantID))
		return response
	}

	minimal := send(`{"kind":"poll","question":"Đi đâu?","options":["Đà Lạt","Vũng Tàu"]}`)
	if minimal.Code != http.StatusCreated {
		t.Fatalf("minimal poll status=%d body=%s", minimal.Code, minimal.Body.String())
	}
	poll := service.messageInput.Embed
	if poll == nil || poll.Kind != conversation.EmbedKindPoll || poll.Poll == nil ||
		!poll.Poll.AllowMultiple || poll.Poll.VoterVisibility != conversation.PollVoterVisibilityPublic ||
		poll.Poll.HideResultsUntilVoted || poll.Poll.AllowMemberOptions || poll.Poll.PinOnCreate ||
		poll.Poll.ClosesAt != nil || len(poll.Poll.Options) != 2 || poll.Poll.Question != "Đi đâu?" {
		t.Fatalf("defaults=%+v", poll)
	}

	full := send(`{"kind":"poll","question":"Q","options":["A","B","C"],"allow_multiple":false,` +
		`"voter_visibility":"anonymous","hide_results_until_voted":true,"allow_member_options":true,` +
		`"closes_at":"2026-12-01T10:00:00+07:00","pin_on_create":true}`)
	if full.Code != http.StatusCreated {
		t.Fatalf("full poll status=%d body=%s", full.Code, full.Body.String())
	}
	poll = service.messageInput.Embed
	if poll.Poll.AllowMultiple || poll.Poll.VoterVisibility != conversation.PollVoterVisibilityAnonymous ||
		!poll.Poll.HideResultsUntilVoted || !poll.Poll.AllowMemberOptions || !poll.Poll.PinOnCreate ||
		poll.Poll.ClosesAt == nil || !poll.Poll.ClosesAt.Equal(time.Date(2026, 12, 1, 3, 0, 0, 0, time.UTC)) {
		t.Fatalf("full=%+v", poll.Poll)
	}

	calls := service.messageCalls
	for name, embed := range map[string]string{
		"missing question":   `{"kind":"poll","options":["A","B"]}`,
		"missing options":    `{"kind":"poll","question":"Q"}`,
		"too many options":   `{"kind":"poll","question":"Q","options":["1","2","3","4","5","6","7","8","9","10","11"]}`,
		"bad visibility":     `{"kind":"poll","question":"Q","options":["A","B"],"voter_visibility":"teachers"}`,
		"bad deadline":       `{"kind":"poll","question":"Q","options":["A","B"],"closes_at":"tomorrow"}`,
		"poll with user":     `{"kind":"poll","question":"Q","options":["A","B"],"user_id":"` + uuid.NewString() + `"}`,
		"sticker with poll":  `{"kind":"sticker","sticker_id":"noto:1f600","question":"Q"}`,
		"contact with pin":   `{"kind":"contact_card","user_id":"` + uuid.NewString() + `","pin_on_create":true}`,
		"string multiple":    `{"kind":"poll","question":"Q","options":["A","B"],"allow_multiple":"yes"}`,
		"unknown poll field": `{"kind":"poll","question":"Q","options":["A","B"],"anonymous":true}`,
	} {
		response := send(embed)
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
		if service.messageCalls != calls {
			t.Fatalf("%s reached the service", name)
		}
	}
	for err, code := range map[error]string{
		conversation.ErrPollForbidden:       "poll_forbidden",
		conversation.ErrPinForbidden:        "pin_forbidden",
		conversation.ErrPinLimitReached:     "conversation_pin_limit_reached",
		conversation.ErrPollOptionDuplicate: "poll_option_duplicate",
	} {
		service.messageError = err
		response := send(`{"kind":"poll","question":"Q","options":["A","B"],"pin_on_create":true}`)
		status := http.StatusForbidden
		if code == "conversation_pin_limit_reached" || code == "poll_option_duplicate" {
			status = http.StatusConflict
		}
		assertConversationProblem(t, response, status, code)
	}
}

func TestPollMutationHandlersParseStrictlyAndReturnThePoll(t *testing.T) {
	t.Parallel()
	tenantID, userID, conversationID, messageID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	service := &fakeConversationService{polls: fakePollService{embed: testPollEmbed()}}
	handler := conversationTestHandler(classIdentityService(tenantID, userID, nil), service)
	base := "/api/v1/conversations/" + conversationID.String() + "/messages/" + messageID.String()

	for _, body := range []string{`{}`, `{"option_indexes":null}`, `{"option_indexes":[1.5]}`, `{"option_indexes":"0"}`, `{"option_indexes":[0],"x":1}`} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPut, base+"/poll/vote", body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	if service.polls.voteCalls != 0 {
		t.Fatal("invalid votes reached the service")
	}
	vote := httptest.NewRecorder()
	handler.ServeHTTP(vote, conversationAuthenticatedMutationRequest(http.MethodPut, base+"/poll/vote", `{"option_indexes":[1,0]}`, tenantID))
	if vote.Code != http.StatusOK || service.polls.voteCalls != 1 || service.polls.messageID != messageID ||
		service.polls.conversationID != conversationID || service.polls.access.ActorID != userID ||
		len(service.polls.voteInput.OptionIndexes) != 2 {
		t.Fatalf("vote status=%d input=%+v", vote.Code, service.polls.voteInput)
	}
	assertConversationHeaders(t, vote)
	var poll map[string]any
	if err := json.Unmarshal(vote.Body.Bytes(), &poll); err != nil {
		t.Fatal(err)
	}
	if poll["kind"] != "poll" || poll["state"] != "open" || poll["tally"].(map[string]any)["voters"] != float64(1) {
		t.Fatalf("vote body=%s", vote.Body.String())
	}
	retract := httptest.NewRecorder()
	handler.ServeHTTP(retract, conversationAuthenticatedMutationRequest(http.MethodPut, base+"/poll/vote", `{"option_indexes":[]}`, tenantID))
	if retract.Code != http.StatusOK || service.polls.voteInput.OptionIndexes == nil || len(service.polls.voteInput.OptionIndexes) != 0 {
		t.Fatalf("retract status=%d input=%+v", retract.Code, service.polls.voteInput)
	}
	post := httptest.NewRecorder()
	handler.ServeHTTP(post, conversationAuthenticatedMutationRequest(http.MethodPost, base+"/poll/vote", `{"option_indexes":[0]}`, tenantID))
	if post.Code != http.StatusMethodNotAllowed || post.Header().Get("Allow") != http.MethodPut {
		t.Fatalf("POST vote status=%d allow=%q", post.Code, post.Header().Get("Allow"))
	}

	for _, body := range []string{`{}`, `{"label":null}`, `{"label":1}`} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationMutationRequest(base+"/poll/options", body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	option := httptest.NewRecorder()
	handler.ServeHTTP(option, conversationMutationRequest(base+"/poll/options", `{"label":"Huế"}`, tenantID))
	if option.Code != http.StatusOK || service.polls.optionInput.Label != "Huế" {
		t.Fatalf("option status=%d input=%+v", option.Code, service.polls.optionInput)
	}

	badClose := httptest.NewRecorder()
	handler.ServeHTTP(badClose, conversationMutationRequest(base+"/poll/close", `{"reason":"x"}`, tenantID))
	assertConversationProblem(t, badClose, http.StatusBadRequest, "conversation_invalid")
	closed := httptest.NewRecorder()
	handler.ServeHTTP(closed, conversationMutationRequest(base+"/poll/close", `{}`, tenantID))
	if closed.Code != http.StatusOK || service.polls.closeCalls != 1 {
		t.Fatalf("close status=%d calls=%d", closed.Code, service.polls.closeCalls)
	}

	withoutCSRF := httptest.NewRequest(http.MethodPut, base+"/poll/vote", strings.NewReader(`{"option_indexes":[0]}`))
	withoutCSRF.Header.Set("Content-Type", "application/json")
	withoutCSRF.Header.Set(conversationTenantHeader, tenantID.String())
	addSessionCookie(withoutCSRF)
	rejected := httptest.NewRecorder()
	handler.ServeHTTP(rejected, withoutCSRF)
	if rejected.Code != http.StatusForbidden || service.polls.voteCalls != 2 {
		t.Fatalf("vote without CSRF status=%d calls=%d", rejected.Code, service.polls.voteCalls)
	}

	invalidMessage := httptest.NewRecorder()
	handler.ServeHTTP(invalidMessage, conversationAuthenticatedMutationRequest(http.MethodPut,
		"/api/v1/conversations/"+conversationID.String()+"/messages/nope/poll/vote", `{"option_indexes":[0]}`, tenantID))
	assertConversationProblem(t, invalidMessage, http.StatusNotFound, "message_not_found")
}

func TestPollHandlersMapCodedProblems(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	service := &fakeConversationService{}
	handler := conversationTestHandler(classIdentityService(tenantID, uuid.New(), nil), service)
	base := "/api/v1/conversations/" + uuid.NewString() + "/messages/" + uuid.NewString()
	for _, testCase := range []struct {
		err    error
		status int
		code   string
	}{
		{conversation.ErrMessageNotAPoll, http.StatusConflict, "message_not_a_poll"},
		{conversation.ErrPollClosed, http.StatusConflict, "poll_closed"},
		{conversation.ErrPollOptionDuplicate, http.StatusConflict, "poll_option_duplicate"},
		{conversation.ErrPollOptionLimitReached, http.StatusConflict, "poll_option_limit_reached"},
		{conversation.ErrPollOptionsLocked, http.StatusForbidden, "poll_options_locked"},
		{conversation.ErrPollCloseForbidden, http.StatusForbidden, "poll_close_forbidden"},
		{conversation.ErrPollVotersHidden, http.StatusForbidden, "poll_voters_hidden"},
		{conversation.ErrPinForbidden, http.StatusForbidden, "pin_forbidden"},
		{conversation.ErrPinLimitReached, http.StatusConflict, "conversation_pin_limit_reached"},
		{conversation.ErrMessageDeleted, http.StatusConflict, "message_deleted"},
		{conversation.ErrMessageNotFound, http.StatusNotFound, "message_not_found"},
		{conversation.ErrReadOnly, http.StatusConflict, "conversation_read_only"},
		{featurecontrol.ErrFeatureDisabled, http.StatusForbidden, "feature_disabled"},
	} {
		service.polls.err = testCase.err
		for _, request := range []*http.Request{
			conversationAuthenticatedMutationRequest(http.MethodPut, base+"/poll/vote", `{"option_indexes":[0]}`, tenantID),
			conversationMutationRequest(base+"/poll/options", `{"label":"A"}`, tenantID),
			conversationMutationRequest(base+"/poll/close", `{}`, tenantID),
			conversationAuthenticatedMutationRequest(http.MethodPut, base+"/pin", `{"pinned":true}`, tenantID),
			conversationAuthenticatedGetRequest(base+"/poll/voters", tenantID),
		} {
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			assertConversationProblem(t, response, testCase.status, testCase.code)
		}
	}
	service.polls.err = &featurecontrol.QuotaExceededError{
		Quota: "actor_poll_votes_per_minute", Limit: 60, Used: 60, RetryAfter: 9 * time.Second,
	}
	limited := httptest.NewRecorder()
	handler.ServeHTTP(limited, conversationAuthenticatedMutationRequest(http.MethodPut, base+"/poll/vote", `{"option_indexes":[0]}`, tenantID))
	assertConversationProblem(t, limited, http.StatusTooManyRequests, "quota_exceeded")
	if limited.Header().Get("Retry-After") != "9" {
		t.Fatalf("Retry-After=%q", limited.Header().Get("Retry-After"))
	}
}

func TestPollReadHandlersParseQueriesAndPage(t *testing.T) {
	t.Parallel()
	tenantID, viewerID, conversationID, messageID := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	name := "Cô Mai"
	voted := time.Date(2026, 11, 29, 1, 0, 0, 0, time.UTC)
	service := &fakeConversationService{polls: fakePollService{
		votersPage: conversation.PollVotersPage{
			Viewer:     &conversation.PollVoter{ActiveMember: true, UserID: &viewerID, DisplayName: &name, OptionIndexes: []int{1}, VotedAt: voted},
			Items:      []conversation.PollVoter{{OptionIndexes: []int{1}, VotedAt: voted}},
			NextCursor: "thpollvv1_next",
		},
		listPage: conversation.ConversationPollsPage{Items: []conversation.ConversationPollItem{{
			MessageID: messageID, Sequence: 7, Author: conversation.MessageAuthor{UserID: viewerID, DisplayName: name},
			CreatedAt: voted, Poll: testPollEmbed(),
		}}},
		pins: conversation.ConversationPins{Items: []conversation.PinnedMessage{{
			MessageID: messageID, Sequence: 7, Author: conversation.MessageAuthor{UserID: viewerID, DisplayName: name},
			Kind: conversation.MessageContentPoll, Excerpt: "Đi đâu?", CreatedAt: voted, PinnedAt: voted,
		}}},
		pinResult: conversation.MessagePinResult{MessageID: messageID, Pinned: &conversation.MessagePinInfo{PinnedAt: voted}},
	}}
	handler := conversationTestHandler(classIdentityService(tenantID, viewerID, nil), service)
	conversationPath := "/api/v1/conversations/" + conversationID.String()
	votersPath := conversationPath + "/messages/" + messageID.String() + "/poll/voters"

	for _, query := range []string{"?option_index=x", "?limit=0", "?limit=x"} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedGetRequest(votersPath+query, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	voters := httptest.NewRecorder()
	handler.ServeHTTP(voters, conversationAuthenticatedGetRequest(votersPath+"?option_index=1&cursor=thpollvv1_prev&limit=40", tenantID))
	if voters.Code != http.StatusOK || service.polls.votersInput.OptionIndex == nil ||
		*service.polls.votersInput.OptionIndex != 1 || service.polls.votersInput.Limit != 40 ||
		service.polls.votersInput.Cursor != "thpollvv1_prev" || service.polls.messageID != messageID {
		t.Fatalf("voters status=%d input=%+v", voters.Code, service.polls.votersInput)
	}
	var page map[string]any
	if err := json.Unmarshal(voters.Body.Bytes(), &page); err != nil {
		t.Fatal(err)
	}
	former := page["items"].([]any)[0].(map[string]any)
	if _, ok := former["user_id"]; ok || former["active_member"] != false || page["next_cursor"] != "thpollvv1_next" {
		t.Fatalf("voters page=%s", voters.Body.String())
	}

	polls := httptest.NewRecorder()
	handler.ServeHTTP(polls, conversationAuthenticatedGetRequest(conversationPath+"/polls?limit=5&cursor=thpollsv1_c", tenantID))
	if polls.Code != http.StatusOK || service.polls.listInput.Limit != 5 || service.polls.listInput.Cursor != "thpollsv1_c" ||
		service.polls.conversationID != conversationID || !strings.Contains(polls.Body.String(), `"poll":{"kind":"poll"`) {
		t.Fatalf("polls status=%d body=%s", polls.Code, polls.Body.String())
	}
	assertConversationHeaders(t, polls)

	pins := httptest.NewRecorder()
	handler.ServeHTTP(pins, conversationAuthenticatedGetRequest(conversationPath+"/pins", tenantID))
	if pins.Code != http.StatusOK || service.polls.pinsCalls != 1 ||
		!strings.Contains(pins.Body.String(), `"kind":"poll","excerpt":"Đi đâu?"`) {
		t.Fatalf("pins status=%d body=%s", pins.Code, pins.Body.String())
	}

	for _, body := range []string{`{}`, `{"pinned":"yes"}`, `{"pinned":null}`} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, conversationAuthenticatedMutationRequest(http.MethodPut,
			conversationPath+"/messages/"+messageID.String()+"/pin", body, tenantID))
		assertConversationProblem(t, response, http.StatusBadRequest, "conversation_invalid")
	}
	pin := httptest.NewRecorder()
	handler.ServeHTTP(pin, conversationAuthenticatedMutationRequest(http.MethodPut,
		conversationPath+"/messages/"+messageID.String()+"/pin", `{"pinned":false}`, tenantID))
	if pin.Code != http.StatusOK || service.polls.pinInput.Pinned || service.polls.pinCalls != 1 ||
		strings.TrimSpace(pin.Body.String()) != `{"message_id":"`+messageID.String()+`","pinned":{"pinned_at":"2026-11-29T01:00:00Z"}}` {
		t.Fatalf("pin status=%d body=%s", pin.Code, pin.Body.String())
	}

	post := httptest.NewRecorder()
	handler.ServeHTTP(post, conversationMutationRequest(conversationPath+"/pins", `{}`, tenantID))
	if post.Code != http.StatusMethodNotAllowed || post.Header().Get("Allow") != "GET, HEAD" {
		t.Fatalf("POST pins status=%d allow=%q", post.Code, post.Header().Get("Allow"))
	}
	unauthenticated := httptest.NewRequest(http.MethodGet, conversationPath+"/polls", nil)
	unauthenticated.Header.Set(conversationTenantHeader, tenantID.String())
	unauthenticatedResponse := httptest.NewRecorder()
	handler.ServeHTTP(unauthenticatedResponse, unauthenticated)
	if unauthenticatedResponse.Code != http.StatusUnauthorized || service.polls.listCalls != 1 {
		t.Fatalf("unauthenticated polls status=%d", unauthenticatedResponse.Code)
	}
}

func TestPollHandlersNeverLogQuestionsLabelsOrChoices(t *testing.T) {
	t.Parallel()
	tenantID := uuid.New()
	var logs bytes.Buffer
	service := &fakeConversationService{
		messageError: errUnexpectedReactionStore,
		polls:        fakePollService{err: errUnexpectedReactionStore},
	}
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
	conversationPath := "/api/v1/conversations/" + uuid.NewString()
	base := conversationPath + "/messages/" + uuid.NewString()
	for _, request := range []*http.Request{
		conversationMutationRequest(conversationPath+"/messages",
			`{"client_message_id":"`+uuid.NewString()+`","content":"","embed":{"kind":"poll","question":"Bí mật câu hỏi","options":["Phương án kín","Khác"]}}`, tenantID),
		conversationAuthenticatedMutationRequest(http.MethodPut, base+"/poll/vote", `{"option_indexes":[7]}`, tenantID),
		conversationMutationRequest(base+"/poll/options", `{"label":"Nhãn riêng tư"}`, tenantID),
	} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		assertConversationProblem(t, response, http.StatusServiceUnavailable, "conversation_unavailable")
	}
	for _, forbidden := range []string{"Bí mật", "Phương án kín", "Nhãn riêng tư", "option_indexes", "[7]", "question", "label"} {
		if strings.Contains(logs.String(), forbidden) {
			t.Fatalf("poll failure log leaked %q: %s", forbidden, logs.String())
		}
	}
}
