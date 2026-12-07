package conversation

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation/stickers"
)

func (service *Service) ListMessages(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input MessageListInput,
) (MessagePage, error) {
	if service == nil {
		return MessagePage{}, fmt.Errorf("list messages: service is unavailable")
	}
	if !validAccess(access) {
		return MessagePage{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return MessagePage{}, ErrNotFound
	}
	input.Cursor = strings.TrimSpace(input.Cursor)
	if input.Limit == 0 {
		input.Limit = defaultMessageListLimit
	}
	if input.Limit < 1 || input.Limit > maximumMessageListLimit {
		return MessagePage{}, ErrInvalidInput
	}
	cursor, err := decodeMessageCursor(access.TenantID, conversationID, input.Cursor)
	if err != nil {
		return MessagePage{}, err
	}
	result, err := service.repository.ListMessages(
		ctx, access, conversationID, input, cursor,
	)
	if err != nil {
		return MessagePage{}, err
	}
	page := MessagePage{
		Items:             result.Items,
		UnreadCount:       result.UnreadCount,
		UnreadCountCapped: result.UnreadCountCapped,
		ReadState:         result.ReadState,
		ActivitySeq:       result.ActivitySeq,
		// MSG-SYNC-05A: the viewer's unseen-reaction indicator.
		UnseenReactionCount:     result.UnseenReactions.Count,
		UnseenReactionMessageID: result.UnseenReactions.MessageID,
		// MSG-SYNC-05C: Zalo's "<emoji> <name>" line.
		UnseenReactionKey:   result.UnseenReactions.Key,
		UnseenReactionActor: result.UnseenReactions.Actor,
	}
	if page.Items == nil {
		page.Items = []Message{}
	}
	// MSG-SYNC-04: the viewer's private marks position for GET /changes.
	if page.MarksCursor, err = encodeMarksCursor(
		access.TenantID, conversationID, result.MarksPosition,
	); err != nil {
		return MessagePage{}, err
	}
	if result.HasMore && len(page.Items) > 0 {
		page.NextCursor, err = encodeMessageCursor(
			access.TenantID,
			conversationID,
			messageCursor{BeforeSequence: page.Items[len(page.Items)-1].Sequence},
		)
		if err != nil {
			return MessagePage{}, err
		}
	}
	return page, nil
}

func (service *Service) SendMessage(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input SendMessageInput,
) (MessageMutationResult, error) {
	if service == nil {
		return MessageMutationResult{}, fmt.Errorf("send message: service is unavailable")
	}
	if !validAccess(access) {
		return MessageMutationResult{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return MessageMutationResult{}, ErrNotFound
	}
	if input.ClientMessageID == uuid.Nil {
		return MessageMutationResult{}, ErrInvalidInput
	}
	if input.ReplyToMessageID != nil {
		if *input.ReplyToMessageID == uuid.Nil {
			return MessageMutationResult{}, ErrInvalidInput
		}
		replyTo := *input.ReplyToMessageID
		input.ReplyToMessageID = &replyTo
	}
	attachmentIDs, err := normalizeAttachmentIDs(input.AttachmentIDs)
	if err != nil {
		return MessageMutationResult{}, err
	}
	var content string
	switch {
	case input.Embed != nil:
		// A card is the whole message: no caption and no attachments.
		if len(attachmentIDs) > 0 || !validMessageEmbedInput(*input.Embed) {
			return MessageMutationResult{}, ErrInvalidInput
		}
		if !utf8.ValidString(input.Content) || strings.TrimSpace(input.Content) != "" {
			return MessageMutationResult{}, ErrInvalidInput
		}
		embed := *input.Embed
		if embed.Kind == EmbedKindPoll {
			// MSG-SYNC-03: canonical poll before the request fingerprint.
			poll, err := normalizePollInput(*embed.Poll)
			if err != nil {
				return MessageMutationResult{}, err
			}
			embed.Poll = &poll
		}
		input.Embed = &embed
	case len(attachmentIDs) > 0:
		content, err = normalizeOptionalMessageContent(input.Content)
	default:
		content, err = normalizeMessageContent(input.Content)
	}
	if err != nil {
		return MessageMutationResult{}, err
	}
	input.Content = content
	input.AttachmentIDs = attachmentIDs
	result, err := service.repository.SendMessage(ctx, access, conversationID, input)
	if err != nil {
		return MessageMutationResult{}, err
	}
	// MSG-UX-POLISH-01: sending counts as activity (throttled, best effort).
	service.touchPresence(ctx, access)
	return result, nil
}

// validMessageEmbedInput requires exactly the identifier of the card kind.
func validMessageEmbedInput(embed MessageEmbedInput) bool {
	if embed.Kind == embedKindLavieShare {
		return embed.lavieShare != nil && embed.Poll == nil && embed.UserID == uuid.Nil && embed.MediaSpaceID == uuid.Nil && embed.StickerID == ""
	}
	if embed.Kind == EmbedKindPoll {
		return embed.Poll != nil && embed.UserID == uuid.Nil &&
			embed.MediaSpaceID == uuid.Nil && embed.StickerID == ""
	}
	if embed.Poll != nil {
		return false
	}
	switch embed.Kind {
	case EmbedKindContactCard:
		return embed.UserID != uuid.Nil && embed.MediaSpaceID == uuid.Nil && embed.StickerID == ""
	case EmbedKindInstantClass:
		return embed.MediaSpaceID != uuid.Nil && embed.UserID == uuid.Nil && embed.StickerID == ""
	case EmbedKindSticker:
		return stickers.ValidID(embed.StickerID) &&
			embed.UserID == uuid.Nil && embed.MediaSpaceID == uuid.Nil
	default:
		return false
	}
}

// sendRequestFingerprint binds idempotent replays to the exact request,
// keeping the historical fingerprint for text, attachment and card sends. A
// reply (MSG-SYNC-01) appends the domain-separated \x00reply\x00 + 16-byte
// target, so a send without reply_to_message_id is byte-identical to before.
func sendRequestFingerprint(input SendMessageInput) [32]byte {
	payload := sendRequestPayload(input)
	if input.ReplyToMessageID != nil {
		replyTo := *input.ReplyToMessageID
		payload = append(payload, 0)
		payload = append(payload, "reply"...)
		payload = append(payload, 0)
		payload = append(payload, replyTo[:]...)
	}
	return sha256.Sum256(payload)
}

func sendRequestPayload(input SendMessageInput) []byte {
	if input.Embed == nil {
		return messageRequestPayload(input.Content, input.AttachmentIDs)
	}
	if input.Embed.Kind == embedKindLavieShare && input.Embed.lavieShare != nil {
		return input.Embed.lavieShare.fingerprintPayload()
	}
	if input.Embed.Kind == EmbedKindPoll && input.Embed.Poll != nil {
		// MSG-SYNC-03: \x00embed:poll\x00 + every setting and option.
		return pollRequestPayload(*input.Embed.Poll)
	}
	if input.Embed.Kind == EmbedKindSticker {
		// \x00embed:sticker\x00 + uint16 length + ID bytes (ADR-0047 §4).
		payload := make([]byte, 0, 18+len(input.Embed.StickerID)+23)
		payload = append(payload, 0)
		payload = append(payload, "embed:"...)
		payload = append(payload, EmbedKindSticker...)
		payload = append(payload, 0)
		payload = binary.BigEndian.AppendUint16(payload, uint16(len(input.Embed.StickerID)))
		payload = append(payload, input.Embed.StickerID...)
		return payload
	}
	target := input.Embed.UserID
	if input.Embed.Kind == EmbedKindInstantClass {
		target = input.Embed.MediaSpaceID
	}
	payload := make([]byte, 0, 64)
	payload = append(payload, 0)
	payload = append(payload, "embed:"...)
	payload = append(payload, input.Embed.Kind...)
	payload = append(payload, 0)
	payload = append(payload, target[:]...)
	return payload
}

func (service *Service) EditMessage(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input EditMessageInput,
) (Message, error) {
	if service == nil {
		return Message{}, fmt.Errorf("edit message: service is unavailable")
	}
	if !validAccess(access) {
		return Message{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil || messageID == uuid.Nil {
		return Message{}, ErrNotFound
	}
	if input.ExpectedVersion < 1 {
		return Message{}, ErrInvalidInput
	}
	content, err := normalizeMessageContent(input.Content)
	if err != nil {
		return Message{}, err
	}
	input.Content = content
	return service.repository.EditMessage(
		ctx, access, conversationID, messageID, input,
	)
}

func (service *Service) DeleteMessage(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input DeleteMessageInput,
) (Message, error) {
	if service == nil {
		return Message{}, fmt.Errorf("delete message: service is unavailable")
	}
	if !validAccess(access) {
		return Message{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil || messageID == uuid.Nil {
		return Message{}, ErrNotFound
	}
	if input.ExpectedVersion < 1 {
		return Message{}, ErrInvalidInput
	}
	item, objectKeys, err := service.repository.DeleteMessage(
		ctx, access, conversationID, messageID, input,
	)
	if err != nil {
		return Message{}, err
	}
	service.deleteAttachmentObjects(ctx, objectKeys)
	return item, nil
}

func (service *Service) MarkRead(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
) (MessageReadState, error) {
	if service == nil {
		return MessageReadState{}, fmt.Errorf("mark messages read: service is unavailable")
	}
	if !validAccess(access) {
		return MessageReadState{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil || messageID == uuid.Nil {
		return MessageReadState{}, ErrNotFound
	}
	state, err := service.repository.MarkRead(ctx, access, conversationID, messageID)
	if err != nil {
		return MessageReadState{}, err
	}
	// MSG-UX-POLISH-01: reading counts as activity (throttled, best effort).
	service.touchPresence(ctx, access)
	return state, nil
}

// normalizeAttachmentIDs rejects nil, duplicate, or more than four IDs and
// returns them in canonical order for the request fingerprint.
func normalizeAttachmentIDs(values []uuid.UUID) ([]uuid.UUID, error) {
	if len(values) == 0 {
		return nil, nil
	}
	if len(values) > MaximumAttachmentsPerMessage {
		return nil, ErrInvalidInput
	}
	normalized := append([]uuid.UUID(nil), values...)
	slices.SortFunc(normalized, func(left, right uuid.UUID) int {
		return bytes.Compare(left[:], right[:])
	})
	for index, value := range normalized {
		if value == uuid.Nil || (index > 0 && normalized[index-1] == value) {
			return nil, ErrInvalidInput
		}
	}
	return normalized, nil
}

// normalizeOptionalMessageContent allows an empty caption for a message that
// carries attachments; every other bound still applies.
func normalizeOptionalMessageContent(value string) (string, error) {
	if !utf8.ValidString(value) {
		return "", ErrInvalidInput
	}
	if strings.TrimSpace(value) == "" {
		return "", nil
	}
	return normalizeMessageContent(value)
}

// messageRequestFingerprint keeps the pre-attachment fingerprint for
// text-only sends so committed replays stay byte-identical.
func messageRequestFingerprint(content string, attachmentIDs []uuid.UUID) [32]byte {
	return sha256.Sum256(messageRequestPayload(content, attachmentIDs))
}

func messageRequestPayload(content string, attachmentIDs []uuid.UUID) []byte {
	if len(attachmentIDs) == 0 {
		return []byte(content)
	}
	payload := make([]byte, 0, len(content)+13+len(attachmentIDs)*16)
	payload = append(payload, content...)
	payload = append(payload, 0)
	payload = append(payload, "attachments:"...)
	for _, attachmentID := range attachmentIDs {
		payload = append(payload, attachmentID[:]...)
	}
	return payload
}

func normalizeMessageContent(value string) (string, error) {
	if !utf8.ValidString(value) {
		return "", ErrInvalidInput
	}
	value = strings.ReplaceAll(value, "\r\n", "\n")
	value = strings.ReplaceAll(value, "\r", "\n")
	value = strings.TrimSpace(value)
	if value == "" || strings.ContainsRune(value, '\x00') ||
		utf8.RuneCountInString(value) > maximumMessageCharacters ||
		len([]byte(value)) > maximumMessageBytes {
		return "", ErrInvalidInput
	}
	return value, nil
}
