package httpapi

import (
	"bytes"
	"errors"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"

	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation/stickers"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/platform/logsafe"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

const (
	conversationsCollectionPath = "/api/v1/conversations"
	conversationDirectPath      = "/api/v1/conversations/direct"
	conversationResourcePattern = "/api/v1/conversations/{conversation_id}"
	conversationMessagesPattern = "/api/v1/conversations/{conversation_id}/messages"
	conversationMessagePattern  = "/api/v1/conversations/{conversation_id}/messages/{message_id}"
	conversationReadPattern     = "/api/v1/conversations/{conversation_id}/read"
	// MSG-SYNC-01 (ADR-0048 v2 §2): delta sync and deep-history windows.
	conversationChangesPattern        = "/api/v1/conversations/{conversation_id}/changes"
	conversationMessageContextPattern = "/api/v1/conversations/{conversation_id}/messages/{message_id}/context"
	defaultMessageContextNeighbours   = 20
	// MSG-SYNC-02 (ADR-0048 v2 §3): Zalo reactions and the "who reacted" sheet.
	conversationMessageReactionsPattern = "/api/v1/conversations/{conversation_id}/messages/{message_id}/reactions"
	maximumReactionBodySize             = 1024
	// MSG-SYNC-03 (ADR-0048 v2 §4): polls and shared pins.
	conversationPollVotePattern    = "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/vote"
	conversationPollOptionsPattern = "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/options"
	conversationPollClosePattern   = "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/close"
	conversationPollVotersPattern  = "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/voters"
	conversationPollsPattern       = "/api/v1/conversations/{conversation_id}/polls"
	conversationMessagePinPattern  = "/api/v1/conversations/{conversation_id}/messages/{message_id}/pin"
	conversationPinsPattern        = "/api/v1/conversations/{conversation_id}/pins"
	maximumPollActionBodySize      = 2 * 1024
	// MSG-SYNC-04 (ADR-0048 v2 §5): the viewer's own stars and "delete for
	// me" marks (100 IDs at most per batch).
	conversationViewerMarksPattern = "/api/v1/conversations/{conversation_id}/viewer-marks"
	maximumViewerMarksBodySize     = 8 * 1024
	maximumMarksCursorQueryLength  = 512
	// MSG-SYNC-05A (ADR-0048 v2 §6): the class student-pin switch and the
	// author unseen-reaction acknowledgement.
	conversationClassSettingsPattern = "/api/v1/conversations/{conversation_id}/class-settings"
	conversationReactionsReadPattern = "/api/v1/conversations/{conversation_id}/reactions/read"
	maximumSlice5BodySize            = 1024
	// MSG-STICKER-01 (ADR-0047): GET /api/v1/conversations/sticker-packs is
	// served through conversationResourcePattern (a literal first segment).
	conversationStickerPacksSegment = "sticker-packs"
	conversationStickerPacksPath    = "/api/v1/conversations/" + conversationStickerPacksSegment
	stickerPacksCacheControl        = "private, max-age=300"
	// MSG-UX-POLISH-01 (ADR-0053 §1): POST (heartbeat) and PUT (sharing
	// switch) /api/v1/conversations/presence, also a literal first segment.
	conversationPresenceSegment = "presence"
	conversationPresencePath    = "/api/v1/conversations/" + conversationPresenceSegment
	maximumPresenceBodySize     = 1024
	// ADR-0042 room chat moderation and attachments.
	conversationRoomSettingsPattern      = "/api/v1/conversations/{conversation_id}/room-settings"
	conversationAttachmentsPattern       = "/api/v1/conversations/{conversation_id}/attachments"
	conversationAttachmentContentPattern = "/api/v1/conversations/{conversation_id}/attachments/{attachment_id}/content"
	maximumAttachmentRequestBodySize     = 11 * 1024 * 1024
	maximumAttachmentFieldSize           = 64
	classConversationPattern             = "/api/v1/classes/{class_id}/conversation"
	mediaSpaceConversationPattern        = "/api/v1/media/spaces/{space_id}/conversation"
	conversationTenantHeader             = "X-TutorHub-Expected-Tenant-ID"
	maximumConversationBodySize          = 16 * 1024
	maximumMessageBodySize               = 64 * 1024
)

var errConversationScopeChanged = errors.New("conversation active tenant changed")

type conversationHandlers struct {
	logger  *slog.Logger
	auth    authHandlers
	service conversation.ServiceAPI
}

type createDirectConversationRequest struct {
	TargetMemberEmail *string `json:"target_member_email"`
	// SourceMessageID names a contact card the actor can read
	// (MSG-COMPOSER-TOOLS-01); exactly one target field is allowed.
	SourceMessageID *string `json:"source_message_id"`
}

type sendMessageRequest struct {
	ClientMessageID *string              `json:"client_message_id"`
	Content         *string              `json:"content"`
	AttachmentIDs   []string             `json:"attachment_ids"`
	Embed           *messageEmbedRequest `json:"embed"`
	// ReplyToMessageID names the original of a reply (MSG-SYNC-01).
	ReplyToMessageID *string `json:"reply_to_message_id"`
}

type messageEmbedRequest struct {
	Kind         *string `json:"kind"`
	UserID       *string `json:"user_id"`
	MediaSpaceID *string `json:"media_space_id"`
	StickerID    *string `json:"sticker_id"`
	// MSG-SYNC-03 poll fields (kind "poll" only).
	Question              *string  `json:"question"`
	Options               []string `json:"options"`
	AllowMultiple         *bool    `json:"allow_multiple"`
	VoterVisibility       *string  `json:"voter_visibility"`
	HideResultsUntilVoted *bool    `json:"hide_results_until_voted"`
	AllowMemberOptions    *bool    `json:"allow_member_options"`
	ClosesAt              *string  `json:"closes_at"`
	PinOnCreate           *bool    `json:"pin_on_create"`
}

func (request *messageEmbedRequest) hasPollFields() bool {
	return request.Question != nil || request.Options != nil || request.AllowMultiple != nil ||
		request.VoterVisibility != nil || request.HideResultsUntilVoted != nil ||
		request.AllowMemberOptions != nil || request.ClosesAt != nil || request.PinOnCreate != nil
}

// parsePollEmbed applies the MSG-SYNC-03 defaults: allow_multiple true,
// voter_visibility public (D2), hide_results_until_voted, allow_member_options
// (D8) and pin_on_create false.
func parsePollEmbed(request *messageEmbedRequest) (*conversation.MessageEmbedInput, bool) {
	if request.UserID != nil || request.MediaSpaceID != nil || request.StickerID != nil ||
		request.Question == nil || request.Options == nil ||
		len(request.Options) > conversation.MaximumPollOptions {
		return nil, false
	}
	poll := conversation.PollEmbedInput{
		Question:        *request.Question,
		Options:         append([]string(nil), request.Options...),
		AllowMultiple:   true,
		VoterVisibility: conversation.PollVoterVisibilityPublic,
	}
	if request.AllowMultiple != nil {
		poll.AllowMultiple = *request.AllowMultiple
	}
	if request.VoterVisibility != nil {
		poll.VoterVisibility = conversation.PollVoterVisibility(*request.VoterVisibility)
		if !conversation.ValidPollVoterVisibility(poll.VoterVisibility) {
			return nil, false
		}
	}
	if request.HideResultsUntilVoted != nil {
		poll.HideResultsUntilVoted = *request.HideResultsUntilVoted
	}
	if request.AllowMemberOptions != nil {
		poll.AllowMemberOptions = *request.AllowMemberOptions
	}
	if request.PinOnCreate != nil {
		poll.PinOnCreate = *request.PinOnCreate
	}
	if request.ClosesAt != nil {
		closesAt, err := time.Parse(time.RFC3339Nano, *request.ClosesAt)
		if err != nil {
			return nil, false
		}
		poll.ClosesAt = &closesAt
	}
	return &conversation.MessageEmbedInput{Kind: conversation.EmbedKindPoll, Poll: &poll}, true
}

// parseMessageEmbed accepts exactly the identifier of the card kind.
func parseMessageEmbed(request *messageEmbedRequest) (*conversation.MessageEmbedInput, bool) {
	if request == nil {
		return nil, true
	}
	if request.Kind == nil {
		return nil, false
	}
	if conversation.EmbedKind(*request.Kind) == conversation.EmbedKindPoll {
		return parsePollEmbed(request)
	}
	if request.hasPollFields() {
		return nil, false
	}
	switch conversation.EmbedKind(*request.Kind) {
	case conversation.EmbedKindSticker:
		if request.StickerID == nil || request.UserID != nil || request.MediaSpaceID != nil ||
			!stickers.ValidID(*request.StickerID) {
			return nil, false
		}
		return &conversation.MessageEmbedInput{
			Kind: conversation.EmbedKindSticker, StickerID: *request.StickerID,
		}, true
	case conversation.EmbedKindContactCard:
		if request.UserID == nil || request.MediaSpaceID != nil || request.StickerID != nil {
			return nil, false
		}
		userID, ok := parseResourceUUID(*request.UserID)
		if !ok {
			return nil, false
		}
		return &conversation.MessageEmbedInput{
			Kind: conversation.EmbedKindContactCard, UserID: userID,
		}, true
	case conversation.EmbedKindInstantClass:
		if request.MediaSpaceID == nil || request.UserID != nil || request.StickerID != nil {
			return nil, false
		}
		spaceID, ok := parseResourceUUID(*request.MediaSpaceID)
		if !ok {
			return nil, false
		}
		return &conversation.MessageEmbedInput{
			Kind: conversation.EmbedKindInstantClass, MediaSpaceID: spaceID,
		}, true
	default:
		return nil, false
	}
}

type presenceSettingsRequest struct {
	SharePresence *bool `json:"share_presence"`
}

type roomSettingsRequest struct {
	ParticipantChatEnabled *bool `json:"participant_chat_enabled"`
}

type classSettingsRequest struct {
	AllowMemberPins *bool `json:"allow_member_pins"`
}

type markReactionsReadRequest struct{}

type editMessageRequest struct {
	Content         *string `json:"content"`
	ExpectedVersion *int64  `json:"expected_version"`
}

type deleteMessageRequest struct {
	ExpectedVersion *int64 `json:"expected_version"`
}

type markMessagesReadRequest struct {
	MessageID *string `json:"message_id"`
}

// reactionMutationRequest is the add/clear delta (MSG-SYNC-02); clear
// carries neither reaction_key nor taps.
type reactionMutationRequest struct {
	ClientMutationID *string `json:"client_mutation_id"`
	Operation        *string `json:"operation"`
	ReactionKey      *string `json:"reaction_key"`
	Taps             *int    `json:"taps"`
}

func parseReactionMutation(request reactionMutationRequest) (conversation.ReactionMutationInput, bool) {
	if request.ClientMutationID == nil || request.Operation == nil {
		return conversation.ReactionMutationInput{}, false
	}
	clientMutationID, ok := parseResourceUUID(*request.ClientMutationID)
	if !ok {
		return conversation.ReactionMutationInput{}, false
	}
	input := conversation.ReactionMutationInput{
		ClientMutationID: clientMutationID,
		Operation:        conversation.ReactionOperation(*request.Operation),
	}
	switch input.Operation {
	case conversation.ReactionOperationAdd:
		if request.ReactionKey == nil || request.Taps == nil {
			return conversation.ReactionMutationInput{}, false
		}
		input.ReactionKey = conversation.ReactionKey(*request.ReactionKey)
		input.Taps = *request.Taps
	case conversation.ReactionOperationClear:
		if request.ReactionKey != nil || request.Taps != nil {
			return conversation.ReactionMutationInput{}, false
		}
	default:
		return conversation.ReactionMutationInput{}, false
	}
	return input, true
}

func newConversationHandlers(
	logger *slog.Logger,
	auth authHandlers,
	service conversation.ServiceAPI,
) conversationHandlers {
	return conversationHandlers{logger: logger, auth: auth, service: service}
}

func conversationResponseHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Add("Vary", "Cookie")
		w.Header().Add("Vary", conversationTenantHeader)
		next.ServeHTTP(w, r)
	})
}

func (handlers conversationHandlers) collection(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "The conversation collection supports GET requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.auth.authenticatedPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	input, err := parseConversationListInput(r)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	page, err := handlers.service.List(r.Context(), access, input)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, page)
}

func (handlers conversationHandlers) resource(w http.ResponseWriter, r *http.Request) {
	switch r.PathValue("conversation_id") {
	case conversationStickerPacksSegment:
		handlers.stickerPacks(w, r)
		return
	case conversationPresenceSegment:
		handlers.presence(w, r)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Conversation details support GET requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.auth.authenticatedPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	input, err := parseConversationGetInput(r)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	item, err := handlers.service.Get(r.Context(), access, conversationID, input)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, item)
}

// presence serves the viewer's own activity presence (ADR-0053 §1): POST
// is the foreground heartbeat and PUT turns sharing on or off. Both are
// CSRF-protected mutations and only ever return the viewer's own settings.
func (handlers conversationHandlers) presence(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost && r.Method != http.MethodPut {
		w.Header().Set("Allow", "POST, PUT")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Conversation presence supports POST and PUT requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	var (
		state conversation.PresenceState
		err   error
	)
	if r.Method == http.MethodPost {
		if decodeErr := decodeOptionalEmptyJSONObject(w, r, maximumPresenceBodySize); decodeErr != nil {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		state, err = handlers.service.RecordPresence(r.Context(), access)
	} else {
		var request presenceSettingsRequest
		if decodeErr := decodeJSONRequest(w, r, &request, maximumPresenceBodySize); decodeErr != nil ||
			request.SharePresence == nil {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		state, err = handlers.service.UpdatePresence(
			r.Context(), access, conversation.PresenceSettingsInput{SharePresence: *request.SharePresence},
		)
	}
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, state)
}

// stickerPacks serves the embedded sticker catalog (ADR-0047 §4). The body
// is identical for every authorized reader, so it carries a strong ETag and a
// short private cache lifetime; errors keep the conversation no-store policy.
func (handlers conversationHandlers) stickerPacks(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Sticker packs support GET requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.auth.authenticatedPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	packs, err := handlers.service.ListStickerPacks(r.Context(), access)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", stickerPacksCacheControl)
	if packs.ETag != "" {
		w.Header().Set("ETag", packs.ETag)
		if entityTagMatches(r.Header.Values("If-None-Match"), packs.ETag) {
			w.WriteHeader(http.StatusNotModified)
			return
		}
	}
	writeJSON(handlers.logger, w, http.StatusOK, packs.Catalog)
}

// entityTagMatches applies the weak comparison If-None-Match requires.
func entityTagMatches(headers []string, current string) bool {
	opaque := strings.TrimPrefix(current, "W/")
	for _, header := range headers {
		for _, candidate := range strings.Split(header, ",") {
			candidate = strings.TrimSpace(candidate)
			if candidate == "*" || (candidate != "" && strings.TrimPrefix(candidate, "W/") == opaque) {
				return true
			}
		}
	}
	return false
}

func (handlers conversationHandlers) createDirect(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Direct conversation creation supports POST requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	var request createDirectConversationRequest
	if err := decodeJSONRequest(
		w, r, &request, maximumConversationBodySize,
	); err != nil || (request.TargetMemberEmail == nil) == (request.SourceMessageID == nil) {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	var result conversation.CreateResult
	var err error
	if request.SourceMessageID != nil {
		sourceMessageID, ok := parseResourceUUID(*request.SourceMessageID)
		if !ok {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		result, err = handlers.service.CreateDirectFromContactCard(
			r.Context(), access, sourceMessageID,
		)
	} else {
		result, err = handlers.service.CreateDirect(
			r.Context(), access, *request.TargetMemberEmail,
		)
	}
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	status := http.StatusOK
	if result.Created {
		status = http.StatusCreated
	}
	writeJSON(handlers.logger, w, status, result.Conversation)
}

func (handlers conversationHandlers) createClass(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Class conversation creation supports POST requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	classID, ok := parseResourceUUID(r.PathValue("class_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	if r.ContentLength != 0 {
		var request struct{}
		if err := decodeJSONRequest(
			w, r, &request, maximumConversationBodySize,
		); err != nil {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
	}
	result, err := handlers.service.CreateClass(r.Context(), access, classID)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	status := http.StatusOK
	if result.Created {
		status = http.StatusCreated
	}
	writeJSON(handlers.logger, w, status, result.Conversation)
}

func (handlers conversationHandlers) createRoom(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Room conversation creation supports POST requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	mediaSpaceID, ok := parseResourceUUID(r.PathValue("space_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	if r.ContentLength != 0 {
		var request struct{}
		if err := decodeJSONRequest(
			w, r, &request, maximumConversationBodySize,
		); err != nil {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
	}
	result, err := handlers.service.CreateRoom(r.Context(), access, mediaSpaceID)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	status := http.StatusOK
	if result.Created {
		status = http.StatusCreated
	}
	writeJSON(handlers.logger, w, status, result.Conversation)
}

func (handlers conversationHandlers) messages(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodPost {
		w.Header().Set("Allow", "GET, HEAD, POST")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Conversation messages support GET, HEAD, and POST requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	var principal identity.Principal
	var ok bool
	if r.Method == http.MethodPost {
		principal, ok = handlers.csrfPrincipal(w, r)
	} else {
		principal, ok = handlers.auth.authenticatedPrincipal(w, r)
	}
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	if r.Method == http.MethodGet || r.Method == http.MethodHead {
		input, err := parseMessageListInput(r)
		if err != nil {
			handlers.writeProblem(w, r, err)
			return
		}
		page, err := handlers.service.ListMessages(
			r.Context(), access, conversationID, input,
		)
		if err != nil {
			handlers.writeProblem(w, r, err)
			return
		}
		writeJSON(handlers.logger, w, http.StatusOK, page)
		return
	}
	var request sendMessageRequest
	if err := decodeJSONRequest(w, r, &request, maximumMessageBodySize); err != nil ||
		request.ClientMessageID == nil || request.Content == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	clientMessageID, ok := parseResourceUUID(*request.ClientMessageID)
	if !ok || len(request.AttachmentIDs) > conversation.MaximumAttachmentsPerMessage {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	attachmentIDs := make([]uuid.UUID, 0, len(request.AttachmentIDs))
	for _, raw := range request.AttachmentIDs {
		attachmentID, ok := parseResourceUUID(raw)
		if !ok {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		attachmentIDs = append(attachmentIDs, attachmentID)
	}
	embed, ok := parseMessageEmbed(request.Embed)
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	var replyToMessageID *uuid.UUID
	if request.ReplyToMessageID != nil {
		replyTo, ok := parseResourceUUID(*request.ReplyToMessageID)
		if !ok {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		replyToMessageID = &replyTo
	}
	result, err := handlers.service.SendMessage(
		r.Context(),
		access,
		conversationID,
		conversation.SendMessageInput{
			ClientMessageID:  clientMessageID,
			Content:          *request.Content,
			AttachmentIDs:    attachmentIDs,
			Embed:            embed,
			ReplyToMessageID: replyToMessageID,
		},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	status := http.StatusOK
	if result.Created {
		status = http.StatusCreated
	}
	writeJSON(handlers.logger, w, status, result.Message)
}

func (handlers conversationHandlers) message(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPatch && r.Method != http.MethodDelete {
		w.Header().Set("Allow", "PATCH, DELETE")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Message lifecycle supports PATCH and DELETE requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, conversationOK := parseResourceUUID(r.PathValue("conversation_id"))
	messageID, messageOK := parseResourceUUID(r.PathValue("message_id"))
	if !conversationOK || !messageOK {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	if r.Method == http.MethodPatch {
		var request editMessageRequest
		if err := decodeJSONRequest(w, r, &request, maximumMessageBodySize); err != nil ||
			request.Content == nil || request.ExpectedVersion == nil {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		item, err := handlers.service.EditMessage(
			r.Context(),
			access,
			conversationID,
			messageID,
			conversation.EditMessageInput{
				Content:         *request.Content,
				ExpectedVersion: *request.ExpectedVersion,
			},
		)
		if err != nil {
			handlers.writeProblem(w, r, err)
			return
		}
		writeJSON(handlers.logger, w, http.StatusOK, item)
		return
	}
	var request deleteMessageRequest
	if err := decodeJSONRequest(w, r, &request, maximumMessageBodySize); err != nil ||
		request.ExpectedVersion == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	item, err := handlers.service.DeleteMessage(
		r.Context(),
		access,
		conversationID,
		messageID,
		conversation.DeleteMessageInput{ExpectedVersion: *request.ExpectedVersion},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, item)
}

func (handlers conversationHandlers) markRead(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Conversation read state supports POST requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	var request markMessagesReadRequest
	if err := decodeJSONRequest(w, r, &request, maximumMessageBodySize); err != nil ||
		request.MessageID == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	messageID, ok := parseResourceUUID(*request.MessageID)
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	state, err := handlers.service.MarkRead(
		r.Context(), access, conversationID, messageID,
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, state)
}

// changes serves GET /conversations/{id}/changes (MSG-SYNC-01).
func (handlers conversationHandlers) changes(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Conversation changes support GET and HEAD requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.auth.authenticatedPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	input, err := parseConversationChangesInput(r)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	page, err := handlers.service.ListChanges(r.Context(), access, conversationID, input)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, page)
}

// messageContext serves GET /conversations/{id}/messages/{id}/context.
func (handlers conversationHandlers) messageContext(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Message context supports GET and HEAD requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.auth.authenticatedPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	messageID, ok := parseResourceUUID(r.PathValue("message_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrMessageNotFound)
		return
	}
	input, err := parseMessageContextInput(r)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	window, err := handlers.service.GetMessageContext(
		r.Context(), access, conversationID, messageID, input,
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, window)
}

// messageReactions serves GET (who reacted) and POST (add/clear delta) on
// /conversations/{id}/messages/{id}/reactions (MSG-SYNC-02). Request bodies
// and reaction choices are never logged.
func (handlers conversationHandlers) messageReactions(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodPost {
		w.Header().Set("Allow", "GET, HEAD, POST")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Message reactions support GET, HEAD and POST requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	var principal identity.Principal
	var ok bool
	if r.Method == http.MethodPost {
		principal, ok = handlers.csrfPrincipal(w, r)
	} else {
		principal, ok = handlers.auth.authenticatedPrincipal(w, r)
	}
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	messageID, ok := parseResourceUUID(r.PathValue("message_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrMessageNotFound)
		return
	}
	if r.Method == http.MethodPost {
		var request reactionMutationRequest
		if err := decodeJSONRequest(w, r, &request, maximumReactionBodySize); err != nil {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		input, ok := parseReactionMutation(request)
		if !ok {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		summary, err := handlers.service.ApplyReactionMutation(
			r.Context(), access, conversationID, messageID, input,
		)
		if err != nil {
			handlers.writeProblem(w, r, err)
			return
		}
		writeJSON(handlers.logger, w, http.StatusOK, summary)
		return
	}
	input, err := parseMessageReactionListInput(r)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	page, err := handlers.service.ListMessageReactions(
		r.Context(), access, conversationID, messageID, input,
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, page)
}

type pollVoteRequest struct {
	OptionIndexes []int `json:"option_indexes"`
}

type addPollOptionRequest struct {
	Label *string `json:"label"`
}

type closePollRequest struct{}

type messagePinRequest struct {
	Pinned *bool `json:"pinned"`
}

// messageActionTarget authenticates (CSRF for mutations) and resolves the
// conversation and message of a poll or pin request.
func (handlers conversationHandlers) messageActionTarget(
	w http.ResponseWriter,
	r *http.Request,
	mutation bool,
) (conversation.AccessContext, uuid.UUID, uuid.UUID, bool) {
	if !handlers.available(w, r) {
		return conversation.AccessContext{}, uuid.Nil, uuid.Nil, false
	}
	var principal identity.Principal
	var ok bool
	if mutation {
		principal, ok = handlers.csrfPrincipal(w, r)
	} else {
		principal, ok = handlers.auth.authenticatedPrincipal(w, r)
	}
	if !ok {
		return conversation.AccessContext{}, uuid.Nil, uuid.Nil, false
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return conversation.AccessContext{}, uuid.Nil, uuid.Nil, false
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return conversation.AccessContext{}, uuid.Nil, uuid.Nil, false
	}
	messageID := uuid.Nil
	if raw := r.PathValue("message_id"); raw != "" {
		messageID, ok = parseResourceUUID(raw)
		if !ok {
			handlers.writeProblem(w, r, conversation.ErrMessageNotFound)
			return conversation.AccessContext{}, uuid.Nil, uuid.Nil, false
		}
	}
	return access, conversationID, messageID, true
}

func requireConversationMethod(w http.ResponseWriter, r *http.Request, allowed, description string, methods ...string) bool {
	for _, method := range methods {
		if r.Method == method {
			return true
		}
	}
	w.Header().Set("Allow", allowed)
	writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", description)
	return false
}

// pollVote serves PUT /messages/{id}/poll/vote (MSG-SYNC-03). Choices are
// never logged.
func (handlers conversationHandlers) pollVote(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(w, r, http.MethodPut, "Poll votes support PUT requests.", http.MethodPut) {
		return
	}
	access, conversationID, messageID, ok := handlers.messageActionTarget(w, r, true)
	if !ok {
		return
	}
	var request pollVoteRequest
	if err := decodeJSONRequest(w, r, &request, maximumPollActionBodySize); err != nil ||
		request.OptionIndexes == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	poll, err := handlers.service.VotePoll(
		r.Context(), access, conversationID, messageID,
		conversation.PollVoteInput{OptionIndexes: request.OptionIndexes},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, poll)
}

// pollOptions serves POST /messages/{id}/poll/options. Labels are never
// logged.
func (handlers conversationHandlers) pollOptions(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(w, r, http.MethodPost, "Poll options support POST requests.", http.MethodPost) {
		return
	}
	access, conversationID, messageID, ok := handlers.messageActionTarget(w, r, true)
	if !ok {
		return
	}
	var request addPollOptionRequest
	if err := decodeJSONRequest(w, r, &request, maximumPollActionBodySize); err != nil ||
		request.Label == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	poll, err := handlers.service.AddPollOption(
		r.Context(), access, conversationID, messageID,
		conversation.AddPollOptionInput{Label: *request.Label},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, poll)
}

// pollClose serves POST /messages/{id}/poll/close with an empty object.
func (handlers conversationHandlers) pollClose(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(w, r, http.MethodPost, "Poll close supports POST requests.", http.MethodPost) {
		return
	}
	access, conversationID, messageID, ok := handlers.messageActionTarget(w, r, true)
	if !ok {
		return
	}
	var request closePollRequest
	if err := decodeJSONRequest(w, r, &request, maximumPollActionBodySize); err != nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	poll, err := handlers.service.ClosePoll(r.Context(), access, conversationID, messageID)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, poll)
}

// pollVoters serves GET /messages/{id}/poll/voters.
func (handlers conversationHandlers) pollVoters(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(w, r, "GET, HEAD", "Poll voters support GET and HEAD requests.", http.MethodGet, http.MethodHead) {
		return
	}
	access, conversationID, messageID, ok := handlers.messageActionTarget(w, r, false)
	if !ok {
		return
	}
	query := r.URL.Query()
	input := conversation.ListPollVotersInput{Cursor: strings.TrimSpace(query.Get("cursor"))}
	if raw := strings.TrimSpace(query.Get("option_index")); raw != "" {
		index, err := strconv.Atoi(raw)
		if err != nil {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		input.OptionIndex = &index
	}
	limit, err := parsePositiveLimit(query.Get("limit"))
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	input.Limit = limit
	page, err := handlers.service.ListPollVoters(r.Context(), access, conversationID, messageID, input)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, page)
}

// polls serves GET /conversations/{id}/polls for the shared board.
func (handlers conversationHandlers) polls(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(w, r, "GET, HEAD", "Conversation polls support GET and HEAD requests.", http.MethodGet, http.MethodHead) {
		return
	}
	access, conversationID, _, ok := handlers.messageActionTarget(w, r, false)
	if !ok {
		return
	}
	query := r.URL.Query()
	limit, err := parsePositiveLimit(query.Get("limit"))
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	page, err := handlers.service.ListPolls(r.Context(), access, conversationID, conversation.ListPollsInput{
		Limit: limit, Cursor: strings.TrimSpace(query.Get("cursor")),
	})
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, page)
}

// messagePin serves PUT /messages/{id}/pin {pinned}.
func (handlers conversationHandlers) messagePin(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(w, r, http.MethodPut, "Message pins support PUT requests.", http.MethodPut) {
		return
	}
	access, conversationID, messageID, ok := handlers.messageActionTarget(w, r, true)
	if !ok {
		return
	}
	var request messagePinRequest
	if err := decodeJSONRequest(w, r, &request, maximumPollActionBodySize); err != nil ||
		request.Pinned == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	result, err := handlers.service.SetMessagePin(
		r.Context(), access, conversationID, messageID,
		conversation.PinMessageInput{Pinned: *request.Pinned},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, result)
}

// pins serves GET /conversations/{id}/pins.
func (handlers conversationHandlers) pins(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(w, r, "GET, HEAD", "Conversation pins support GET and HEAD requests.", http.MethodGet, http.MethodHead) {
		return
	}
	access, conversationID, _, ok := handlers.messageActionTarget(w, r, false)
	if !ok {
		return
	}
	pins, err := handlers.service.ListPins(r.Context(), access, conversationID)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, pins)
}

type viewerMarksRequest struct {
	MessageIDs []string `json:"message_ids"`
	Starred    *bool    `json:"starred"`
	Hidden     *bool    `json:"hidden"`
}

// viewerMarks serves GET (starred list) and PUT (batch update) of
// /conversations/{id}/viewer-marks (MSG-SYNC-04). Message IDs and marks are
// never logged.
func (handlers conversationHandlers) viewerMarks(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(
		w, r, "GET, HEAD, PUT", "Viewer marks support GET, HEAD and PUT requests.",
		http.MethodGet, http.MethodHead, http.MethodPut,
	) {
		return
	}
	mutation := r.Method == http.MethodPut
	access, conversationID, _, ok := handlers.messageActionTarget(w, r, mutation)
	if !ok {
		return
	}
	if !mutation {
		query := r.URL.Query()
		if raw := strings.TrimSpace(query.Get("starred")); raw != "" {
			starred, err := strconv.ParseBool(raw)
			if err != nil || !starred {
				handlers.writeProblem(w, r, conversation.ErrInvalidInput)
				return
			}
		}
		cursor := strings.TrimSpace(query.Get("cursor"))
		limit, err := parsePositiveLimit(query.Get("limit"))
		if err != nil || len(cursor) > maximumMarksCursorQueryLength {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		page, err := handlers.service.ListStarredMessages(
			r.Context(), access, conversationID,
			conversation.ListStarredMessagesInput{Limit: limit, Cursor: cursor},
		)
		if err != nil {
			handlers.writeProblem(w, r, err)
			return
		}
		writeJSON(handlers.logger, w, http.StatusOK, page)
		return
	}
	var request viewerMarksRequest
	if err := decodeJSONRequest(w, r, &request, maximumViewerMarksBodySize); err != nil ||
		request.MessageIDs == nil || (request.Starred == nil && request.Hidden == nil) {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	ids := make([]uuid.UUID, 0, len(request.MessageIDs))
	for _, raw := range request.MessageIDs {
		id, ok := parseResourceUUID(raw)
		if !ok {
			handlers.writeProblem(w, r, conversation.ErrInvalidInput)
			return
		}
		ids = append(ids, id)
	}
	result, err := handlers.service.UpdateViewerMarks(
		r.Context(), access, conversationID,
		conversation.UpdateViewerMarksInput{
			MessageIDs: ids, Starred: request.Starred, Hidden: request.Hidden,
		},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, result)
}

// parsePositiveLimit returns 0 (service default) for an absent limit.
func parsePositiveLimit(raw string) (int, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return 0, nil
	}
	limit, err := strconv.Atoi(raw)
	if err != nil || limit < 1 {
		return 0, conversation.ErrInvalidInput
	}
	return limit, nil
}

func parseMessageReactionListInput(r *http.Request) (conversation.ListReactionsInput, error) {
	query := r.URL.Query()
	input := conversation.ListReactionsInput{Cursor: strings.TrimSpace(query.Get("cursor"))}
	if raw := strings.TrimSpace(query.Get("reaction_key")); raw != "" {
		key := conversation.ReactionKey(raw)
		if !conversation.ValidReactionKey(key) {
			return conversation.ListReactionsInput{}, conversation.ErrInvalidInput
		}
		input.ReactionKey = &key
	}
	if raw := strings.TrimSpace(query.Get("limit")); raw != "" {
		limit, err := strconv.Atoi(raw)
		if err != nil || limit < 1 {
			return conversation.ListReactionsInput{}, conversation.ErrInvalidInput
		}
		input.Limit = limit
	}
	return input, nil
}

// parseConversationGetInput reads the optional after_sequence watermark
// (the viewer's local "delete chat history" boundary) for shared media
// counts.
func parseConversationGetInput(r *http.Request) (conversation.GetInput, error) {
	query := r.URL.Query()
	if _, present := query["after_sequence"]; !present {
		return conversation.GetInput{}, nil
	}
	afterSequence, err := strconv.ParseInt(strings.TrimSpace(query.Get("after_sequence")), 10, 64)
	if err != nil || afterSequence < 0 {
		return conversation.GetInput{}, conversation.ErrInvalidInput
	}
	return conversation.GetInput{AfterSequence: afterSequence}, nil
}

func parseConversationChangesInput(r *http.Request) (conversation.ChangesInput, error) {
	query := r.URL.Query()
	raw := strings.TrimSpace(query.Get("after_seq"))
	if raw == "" {
		return conversation.ChangesInput{}, conversation.ErrInvalidInput
	}
	afterSeq, err := strconv.ParseInt(raw, 10, 64)
	if err != nil || afterSeq < 0 {
		return conversation.ChangesInput{}, conversation.ErrInvalidInput
	}
	input := conversation.ChangesInput{AfterSeq: afterSeq}
	// MSG-SYNC-04: the viewer's private marks cursor (optional).
	if _, present := query["marks_after"]; present {
		input.MarksAfter = strings.TrimSpace(query.Get("marks_after"))
		if input.MarksAfter == "" || len(input.MarksAfter) > maximumMarksCursorQueryLength {
			return conversation.ChangesInput{}, conversation.ErrInvalidInput
		}
	}
	if raw := strings.TrimSpace(query.Get("limit")); raw != "" {
		limit, err := strconv.Atoi(raw)
		if err != nil || limit < 1 {
			return conversation.ChangesInput{}, conversation.ErrInvalidInput
		}
		input.Limit = limit
	}
	return input, nil
}

func parseMessageContextInput(r *http.Request) (conversation.MessageContextInput, error) {
	query := r.URL.Query()
	input := conversation.MessageContextInput{
		Before: defaultMessageContextNeighbours,
		After:  defaultMessageContextNeighbours,
	}
	for name, target := range map[string]*int{"before": &input.Before, "after": &input.After} {
		raw := strings.TrimSpace(query.Get(name))
		if raw == "" {
			continue
		}
		value, err := strconv.Atoi(raw)
		if err != nil {
			return conversation.MessageContextInput{}, conversation.ErrInvalidInput
		}
		*target = value
	}
	return input, nil
}

func parseConversationListInput(r *http.Request) (conversation.ListInput, error) {
	query := r.URL.Query()
	input := conversation.ListInput{Cursor: strings.TrimSpace(query.Get("cursor"))}
	if raw := strings.TrimSpace(query.Get("kind")); raw != "" {
		kind := conversation.Kind(raw)
		input.Kind = &kind
	}
	if raw := strings.TrimSpace(query.Get("limit")); raw != "" {
		limit, err := strconv.Atoi(raw)
		if err != nil {
			return conversation.ListInput{}, conversation.ErrInvalidInput
		}
		input.Limit = limit
	}
	return input, nil
}

func parseMessageListInput(r *http.Request) (conversation.MessageListInput, error) {
	query := r.URL.Query()
	input := conversation.MessageListInput{Cursor: strings.TrimSpace(query.Get("cursor"))}
	if raw := strings.TrimSpace(query.Get("limit")); raw != "" {
		limit, err := strconv.Atoi(raw)
		if err != nil {
			return conversation.MessageListInput{}, conversation.ErrInvalidInput
		}
		input.Limit = limit
	}
	return input, nil
}

func (handlers conversationHandlers) access(
	w http.ResponseWriter,
	r *http.Request,
	principal identity.Principal,
) (conversation.AccessContext, bool) {
	if principal.ActiveTenant == nil {
		handlers.writeProblem(w, r, conversation.ErrAccessDenied)
		return conversation.AccessContext{}, false
	}
	expectedTenantID, ok := parseResourceUUID(
		strings.TrimSpace(r.Header.Get(conversationTenantHeader)),
	)
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return conversation.AccessContext{}, false
	}
	if expectedTenantID != principal.ActiveTenant.ID {
		handlers.writeProblem(w, r, errConversationScopeChanged)
		return conversation.AccessContext{}, false
	}
	return conversation.AccessContext{
		TenantID:          principal.ActiveTenant.ID,
		ActorID:           principal.User.ID,
		MembershipActive:  principal.ActiveTenant.IsActive,
		OrganizationRoles: []policy.OrganizationRole{policy.OrganizationRole(principal.ActiveTenant.Role)},
	}, true
}

func (handlers conversationHandlers) csrfPrincipal(
	w http.ResponseWriter,
	r *http.Request,
) (identity.Principal, bool) {
	sessionToken, ok := handlers.auth.sessionToken(w, r)
	if !ok {
		return identity.Principal{}, false
	}
	return handlers.auth.csrfPrincipal(w, r, sessionToken)
}

func (handlers conversationHandlers) available(w http.ResponseWriter, r *http.Request) bool {
	if !handlers.auth.available(w, r) {
		return false
	}
	if handlers.service == nil {
		writeCodedProblem(w, r, http.StatusServiceUnavailable, "conversation_unavailable", "Conversations unavailable", "Conversations are not configured for this environment.")
		return false
	}
	return true
}

func (handlers conversationHandlers) writeProblem(w http.ResponseWriter, r *http.Request, err error) {
	if writeFeatureControlEnforcementProblem(w, r, err) {
		return
	}
	status, code := http.StatusServiceUnavailable, "conversation_unavailable"
	title, detail := "Conversation request failed", "The conversation request could not be completed safely."
	switch {
	case errors.Is(err, conversation.ErrInvalidInput):
		status, code = http.StatusBadRequest, "conversation_invalid"
		title, detail = "Invalid conversation request", "Review the conversation kind, pagination, or target member."
	case errors.Is(err, conversation.ErrAccessDenied):
		status, code = http.StatusForbidden, "conversation_forbidden"
		title, detail = "Conversation access denied", "The active workspace cannot authorize this conversation request."
	case errors.Is(err, conversation.ErrNotFound), errors.Is(err, conversation.ErrUnavailable):
		status, code = http.StatusNotFound, "conversation_not_found"
		title, detail = "Conversation unavailable", "The conversation or member is unavailable in the active workspace."
	case errors.Is(err, conversation.ErrReadOnly):
		status, code = http.StatusConflict, "conversation_read_only"
		title, detail = "Conversation is read only", "Archived classes and ended rooms keep authorized history but cannot create or receive new conversation content."
	case errors.Is(err, conversation.ErrIdempotencyConflict):
		status, code = http.StatusConflict, "message_idempotency_conflict"
		title, detail = "Message retry conflict", "Use a new client message identifier after changing the conversation or message content."
	case errors.Is(err, conversation.ErrVersionConflict):
		status, code = http.StatusConflict, "message_version_conflict"
		title, detail = "Message changed", "Reload the latest message state before retrying this change."
	case errors.Is(err, conversation.ErrMessageNotEditable):
		status, code = http.StatusConflict, "message_not_editable"
		title, detail = "Message cannot be edited", "Contact cards, class cards and stickers keep their content; unsend and send a new one instead."
	case errors.Is(err, conversation.ErrEmbedUnavailable):
		status, code = http.StatusConflict, "message_embed_unavailable"
		title, detail = "Card unavailable", "The contact, class or sticker can no longer be shared in this conversation."
	case errors.Is(err, conversation.ErrReplyTargetUnavailable):
		status, code = http.StatusConflict, "reply_target_unavailable"
		title, detail = "Reply target unavailable", "The original message was recalled, removed or is not in this conversation; send without the reply."
	case errors.Is(err, conversation.ErrRecallWindowExpired):
		status, code = http.StatusConflict, "message_recall_window_expired"
		title, detail = "Recall window expired", "Messages can be recalled for everyone only within 24 hours of sending."
	case errors.Is(err, conversation.ErrModerationForbidden):
		status, code = http.StatusForbidden, "message_moderation_forbidden"
		title, detail = "Message removal not allowed", "Only teachers and moderators of this conversation can remove other members' messages."
	case errors.Is(err, conversation.ErrMessageNotFound):
		status, code = http.StatusNotFound, "message_not_found"
		title, detail = "Message unavailable", "The message is not part of this conversation."
	case errors.Is(err, conversation.ErrMessageDeleted):
		status, code = http.StatusConflict, "message_deleted"
		title, detail = "Message recalled", "The message was recalled or removed and no longer accepts reactions."
	case errors.Is(err, conversation.ErrReactionIdempotencyConflict):
		status, code = http.StatusConflict, "reaction_idempotency_conflict"
		title, detail = "Reaction retry conflict", "Use a new client mutation identifier for a different reaction change."
	case errors.Is(err, conversation.ErrPollForbidden):
		status, code = http.StatusForbidden, "poll_forbidden"
		title, detail = "Polls unavailable", "Polls can be created only in class and room conversations by members who can post."
	case errors.Is(err, conversation.ErrMessageNotAPoll):
		status, code = http.StatusConflict, "message_not_a_poll"
		title, detail = "Message is not a poll", "Poll actions apply only to poll messages."
	case errors.Is(err, conversation.ErrPollClosed):
		status, code = http.StatusConflict, "poll_closed"
		title, detail = "Poll closed", "The poll was closed or reached its deadline and no longer accepts votes or options."
	case errors.Is(err, conversation.ErrPollOptionDuplicate):
		status, code = http.StatusConflict, "poll_option_duplicate"
		title, detail = "Option already exists", "Options must differ even when accents and letter case are ignored."
	case errors.Is(err, conversation.ErrPollOptionLimitReached):
		status, code = http.StatusConflict, "poll_option_limit_reached"
		title, detail = "Option limit reached", "A poll can have at most 10 options."
	case errors.Is(err, conversation.ErrPollOptionsLocked):
		status, code = http.StatusForbidden, "poll_options_locked"
		title, detail = "Options locked", "Only the poll creator and teachers can add options to this poll."
	case errors.Is(err, conversation.ErrPollCloseForbidden):
		status, code = http.StatusForbidden, "poll_close_forbidden"
		title, detail = "Poll close not allowed", "Only the poll creator and teachers can close this poll."
	case errors.Is(err, conversation.ErrPollVotersHidden):
		status, code = http.StatusForbidden, "poll_voters_hidden"
		title, detail = "Voters hidden", "This poll does not show who voted to you."
	case errors.Is(err, conversation.ErrPinForbidden):
		status, code = http.StatusForbidden, "pin_forbidden"
		title, detail = "Pinning not allowed", "Only teachers and moderators can pin messages in this conversation."
	case errors.Is(err, conversation.ErrPinLimitReached):
		status, code = http.StatusConflict, "conversation_pin_limit_reached"
		title, detail = "Pin limit reached", "A conversation can have at most 10 pinned messages; unpin one first."
	case errors.Is(err, conversation.ErrPinSettingsForbidden):
		status, code = http.StatusForbidden, "pin_settings_forbidden"
		title, detail = "Pin settings not allowed", "Only teachers and moderators of this class can change who may pin messages."
	case errors.Is(err, conversation.ErrNicknameDirectOnly):
		status, code = http.StatusConflict, "conversation_nickname_direct_only"
		title, detail = "Nickname unavailable", "Nicknames apply only to direct conversations."
	case errors.Is(err, conversation.ErrKindMismatch):
		status, code = http.StatusConflict, "conversation_kind_mismatch"
		title, detail = "Setting unavailable", "This setting applies only to class conversations."
	case errors.Is(err, conversation.ErrAttachmentUnsupported):
		status, code = http.StatusUnsupportedMediaType, "conversation_attachment_unsupported"
		title, detail = "Attachment type not allowed", "Send PNG, JPEG, WebP or GIF images, or PDF, Office, text, CSV, Markdown or ZIP lesson files."
	case errors.Is(err, conversation.ErrAttachmentTooLarge):
		status, code = http.StatusRequestEntityTooLarge, "conversation_attachment_too_large"
		title, detail = "Attachment too large", "Images may be up to 5 MiB and files up to 10 MiB."
	case errors.Is(err, conversation.ErrAttachmentsUnavailable):
		status, code = http.StatusServiceUnavailable, "conversation_attachments_unavailable"
		title, detail = "Attachments unavailable", "Attachments are not available for this conversation in this environment."
	case errors.Is(err, conversation.ErrAttachmentUnavailable):
		status, code = http.StatusConflict, "conversation_attachment_unavailable"
		title, detail = "Attachment unavailable", "Upload the attachment again; it expired, was already sent, or belongs to another conversation."
	case errors.Is(err, errConversationScopeChanged):
		status, code = http.StatusConflict, "conversation_scope_changed"
		title, detail = "Active workspace changed", "Reload the current session before retrying the conversation request."
	default:
		handlers.logger.Error(
			"conversation request failed",
			"request_id", RequestIDFromContext(r.Context()),
			"path", logsafe.String(r.URL.Path),
			"error", logsafe.Error(err),
		)
	}
	writeCodedProblem(w, r, status, code, title, detail)
}

func (handlers conversationHandlers) roomSettings(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPatch {
		w.Header().Set("Allow", http.MethodPatch)
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Room chat settings support PATCH requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	var request roomSettingsRequest
	if err := decodeJSONRequest(w, r, &request, maximumConversationBodySize); err != nil ||
		request.ParticipantChatEnabled == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	item, err := handlers.service.UpdateRoomSettings(
		r.Context(), access, conversationID,
		conversation.RoomSettingsInput{ParticipantChatEnabled: *request.ParticipantChatEnabled},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, item)
}

// classSettings serves PUT /conversations/{id}/class-settings (MSG-SYNC-05A).
func (handlers conversationHandlers) classSettings(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(
		w, r, http.MethodPut, "Class conversation settings support PUT requests.", http.MethodPut,
	) {
		return
	}
	access, conversationID, _, ok := handlers.messageActionTarget(w, r, true)
	if !ok {
		return
	}
	var request classSettingsRequest
	if err := decodeJSONRequest(w, r, &request, maximumSlice5BodySize); err != nil ||
		request.AllowMemberPins == nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	item, err := handlers.service.UpdateClassSettings(
		r.Context(), access, conversationID,
		conversation.ClassSettingsInput{AllowMemberPins: *request.AllowMemberPins},
	)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, item)
}

// reactionsRead serves POST /conversations/{id}/reactions/read
// (MSG-SYNC-05A). The body may be absent or an empty JSON object; which
// conversation was acknowledged is never logged.
func (handlers conversationHandlers) reactionsRead(w http.ResponseWriter, r *http.Request) {
	if !requireConversationMethod(
		w, r, http.MethodPost, "Reaction read state supports POST requests.", http.MethodPost,
	) {
		return
	}
	access, conversationID, _, ok := handlers.messageActionTarget(w, r, true)
	if !ok {
		return
	}
	if err := decodeOptionalEmptyJSONObject(w, r, maximumSlice5BodySize); err != nil {
		handlers.writeProblem(w, r, conversation.ErrInvalidInput)
		return
	}
	state, err := handlers.service.MarkReactionsRead(r.Context(), access, conversationID)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	writeJSON(handlers.logger, w, http.StatusOK, state)
}

// decodeOptionalEmptyJSONObject accepts no body at all or exactly an empty
// JSON object; anything else (including unknown fields) is rejected.
func decodeOptionalEmptyJSONObject(w http.ResponseWriter, r *http.Request, maximumBytes int64) error {
	if r.Body == nil || r.Body == http.NoBody {
		return nil
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maximumBytes))
	if err != nil {
		return err
	}
	if len(bytes.TrimSpace(raw)) == 0 {
		return nil
	}
	r.Body = io.NopCloser(bytes.NewReader(raw))
	var request markReactionsReadRequest
	return decodeJSONRequest(w, r, &request, maximumBytes)
}

func (handlers conversationHandlers) attachments(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		w.Header().Set("Allow", http.MethodPost)
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Conversation attachments support POST uploads.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.csrfPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, ok := parseResourceUUID(r.PathValue("conversation_id"))
	if !ok {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	input, err := parseAttachmentUpload(w, r)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	result, err := handlers.service.UploadAttachment(r.Context(), access, conversationID, input)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	status := http.StatusOK
	if result.Created {
		status = http.StatusCreated
	}
	writeJSON(handlers.logger, w, status, result.Attachment)
}

// parseAttachmentUpload streams a bounded multipart body without temporary
// files: one UUID field, optional pixel dimensions, and exactly one file part.
func parseAttachmentUpload(
	w http.ResponseWriter,
	r *http.Request,
) (conversation.UploadAttachmentInput, error) {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || mediaType != "multipart/form-data" {
		return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
	}
	r.Body = http.MaxBytesReader(w, r.Body, maximumAttachmentRequestBodySize)
	reader, err := r.MultipartReader()
	if err != nil {
		return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
	}
	var input conversation.UploadAttachmentInput
	fileSeen := false
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return conversation.UploadAttachmentInput{}, multipartError(err)
		}
		name := part.FormName()
		switch name {
		case "client_attachment_id", "width_px", "height_px":
			if part.FileName() != "" {
				_ = part.Close()
				return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
			}
			raw, err := io.ReadAll(io.LimitReader(part, maximumAttachmentFieldSize+1))
			_ = part.Close()
			if err != nil {
				return conversation.UploadAttachmentInput{}, multipartError(err)
			}
			if len(raw) > maximumAttachmentFieldSize {
				return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
			}
			value := strings.TrimSpace(string(raw))
			if name == "client_attachment_id" {
				id, ok := parseResourceUUID(value)
				if !ok || input.ClientAttachmentID != uuid.Nil {
					return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
				}
				input.ClientAttachmentID = id
				continue
			}
			dimension, err := strconv.Atoi(value)
			if err != nil {
				return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
			}
			if name == "width_px" {
				input.WidthPx = &dimension
			} else {
				input.HeightPx = &dimension
			}
		case "file":
			if fileSeen {
				_ = part.Close()
				return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
			}
			fileSeen = true
			input.FileName = part.FileName()
			content, err := io.ReadAll(io.LimitReader(part, conversation.MaximumFileAttachmentBytes+1))
			_ = part.Close()
			if err != nil {
				return conversation.UploadAttachmentInput{}, multipartError(err)
			}
			if len(content) > conversation.MaximumFileAttachmentBytes {
				return conversation.UploadAttachmentInput{}, conversation.ErrAttachmentTooLarge
			}
			input.Content = content
		default:
			_ = part.Close()
			return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
		}
	}
	if !fileSeen || len(input.Content) == 0 || input.ClientAttachmentID == uuid.Nil {
		return conversation.UploadAttachmentInput{}, conversation.ErrInvalidInput
	}
	return input, nil
}

func multipartError(err error) error {
	var maxBytes *http.MaxBytesError
	if errors.As(err, &maxBytes) {
		return conversation.ErrAttachmentTooLarge
	}
	return conversation.ErrInvalidInput
}

func (handlers conversationHandlers) attachmentContent(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		writeProblem(w, r, http.StatusMethodNotAllowed, "Method not allowed", "Attachment content supports GET requests.")
		return
	}
	if !handlers.available(w, r) {
		return
	}
	principal, ok := handlers.auth.authenticatedPrincipal(w, r)
	if !ok {
		return
	}
	access, ok := handlers.access(w, r, principal)
	if !ok {
		return
	}
	conversationID, conversationOK := parseResourceUUID(r.PathValue("conversation_id"))
	attachmentID, attachmentOK := parseResourceUUID(r.PathValue("attachment_id"))
	if !conversationOK || !attachmentOK {
		handlers.writeProblem(w, r, conversation.ErrNotFound)
		return
	}
	content, err := handlers.service.ReadAttachmentContent(r.Context(), access, conversationID, attachmentID)
	if err != nil {
		handlers.writeProblem(w, r, err)
		return
	}
	defer func() { _ = content.Body.Close() }()
	header := w.Header()
	header.Set("Content-Type", content.Attachment.MediaType)
	header.Set("Content-Length", strconv.FormatInt(content.Attachment.SizeBytes, 10))
	header.Set("Cache-Control", "private, no-store")
	header.Set("X-Content-Type-Options", "nosniff")
	header.Set("Content-Security-Policy", "default-src 'none'")
	header.Set("Content-Disposition", attachmentContentDisposition(content.Attachment.DisplayName))
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodHead {
		return
	}
	_, _ = io.CopyN(w, content.Body, content.Attachment.SizeBytes)
}

// attachmentContentDisposition always forces a download (never inline) with
// an ASCII fallback and an RFC 5987 UTF-8 filename.
func attachmentContentDisposition(name string) string {
	fallback := strings.Map(func(character rune) rune {
		if character > unicode.MaxASCII || character < 0x20 || character == 0x7f ||
			character == '"' || character == '\\' || character == ';' {
			return '_'
		}
		return character
	}, name)
	if strings.TrimSpace(fallback) == "" {
		fallback = "attachment"
	}
	return `attachment; filename="` + fallback + `"; filename*=UTF-8''` + rfc5987Encode(name)
}

// rfc5987Encode percent-encodes every byte outside RFC 5987 attr-char.
func rfc5987Encode(value string) string {
	const hex = "0123456789ABCDEF"
	var builder strings.Builder
	for index := 0; index < len(value); index++ {
		character := value[index]
		if (character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z') ||
			(character >= '0' && character <= '9') || strings.IndexByte("!#$&+-.^_`|~", character) >= 0 {
			builder.WriteByte(character)
			continue
		}
		builder.WriteByte('%')
		builder.WriteByte(hex[character>>4])
		builder.WriteByte(hex[character&0x0f])
	}
	return builder.String()
}
