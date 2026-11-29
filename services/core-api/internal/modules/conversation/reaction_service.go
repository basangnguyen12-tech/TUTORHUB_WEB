package conversation

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
)

// ApplyReactionMutation applies one idempotent reaction delta
// (MSG-SYNC-02, ADR-0048 v2 §3). The repository authorizes with
// authorizeMessageReact, which allows reactions while room posting is paused.
func (service *Service) ApplyReactionMutation(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input ReactionMutationInput,
) (MessageReactionsSummary, error) {
	if service == nil {
		return MessageReactionsSummary{}, fmt.Errorf("apply reaction mutation: service is unavailable")
	}
	if !validAccess(access) {
		return MessageReactionsSummary{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return MessageReactionsSummary{}, ErrNotFound
	}
	if messageID == uuid.Nil {
		return MessageReactionsSummary{}, ErrMessageNotFound
	}
	if !validReactionMutation(input) {
		return MessageReactionsSummary{}, ErrInvalidInput
	}
	summary, err := service.repository.ApplyReactionMutation(
		ctx, access, conversationID, messageID, input,
	)
	if err != nil {
		return MessageReactionsSummary{}, err
	}
	if summary.Counts == nil {
		summary.Counts = ReactionCounts{}
	}
	if summary.Mine.Counts == nil {
		summary.Mine.Counts = ReactionCounts{}
	}
	return summary, nil
}

// ListMessageReactions pages the "who reacted" sheet of an active message.
func (service *Service) ListMessageReactions(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input ListReactionsInput,
) (MessageReactionListPage, error) {
	if service == nil {
		return MessageReactionListPage{}, fmt.Errorf("list message reactions: service is unavailable")
	}
	if !validAccess(access) {
		return MessageReactionListPage{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return MessageReactionListPage{}, ErrNotFound
	}
	if messageID == uuid.Nil {
		return MessageReactionListPage{}, ErrMessageNotFound
	}
	if input.Limit == 0 {
		input.Limit = defaultReactionListLimit
	}
	if input.Limit < 1 || input.Limit > maximumReactionListLimit {
		return MessageReactionListPage{}, ErrInvalidInput
	}
	if input.ReactionKey != nil && !ValidReactionKey(*input.ReactionKey) {
		return MessageReactionListPage{}, ErrInvalidInput
	}
	input.Cursor = strings.TrimSpace(input.Cursor)
	cursor, hasCursor, err := decodeReactionCursor(
		access.TenantID, messageID, input.ReactionKey, input.Cursor,
	)
	if err != nil {
		return MessageReactionListPage{}, err
	}
	var position *reactionCursor
	if hasCursor {
		position = &cursor
	}
	result, err := service.repository.ListMessageReactions(
		ctx, access, conversationID, messageID, input, position,
	)
	if err != nil {
		return MessageReactionListPage{}, err
	}
	page := MessageReactionListPage{Items: result.Items}
	if page.Items == nil {
		page.Items = []MessageReactor{}
	}
	// The viewer row is pinned on the first page only.
	if !hasCursor {
		page.Viewer = result.Viewer
	}
	if result.HasMore && len(page.Items) > 0 {
		page.NextCursor, err = encodeReactionCursor(
			access.TenantID, messageID, input.ReactionKey, result.Next,
		)
		if err != nil {
			return MessageReactionListPage{}, err
		}
	}
	return page, nil
}

func validReactionMutation(input ReactionMutationInput) bool {
	if input.ClientMutationID == uuid.Nil {
		return false
	}
	switch input.Operation {
	case ReactionOperationAdd:
		return ValidReactionKey(input.ReactionKey) &&
			input.Taps >= 1 && input.Taps <= maximumReactionTaps
	case ReactionOperationClear:
		return input.ReactionKey == "" && input.Taps == 0
	default:
		return false
	}
}
