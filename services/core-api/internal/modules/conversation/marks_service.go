package conversation

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
)

// MSG-SYNC-04 (ADR-0048 v2 §5): the viewer's own stars and "delete for me"
// marks. The repository authorizes read access; this layer validates the
// batch first and never logs which message a viewer marked.

// UpdateViewerMarks stars/unstars and hides/unhides 1..100 messages for
// the viewer only. Duplicate IDs collapse in request order.
func (service *Service) UpdateViewerMarks(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input UpdateViewerMarksInput,
) (ViewerMarksUpdate, error) {
	if service == nil {
		return ViewerMarksUpdate{}, fmt.Errorf("update viewer marks: service is unavailable")
	}
	if !validAccess(access) {
		return ViewerMarksUpdate{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return ViewerMarksUpdate{}, ErrNotFound
	}
	ids := dedupeMessageIDs(input.MessageIDs)
	if len(ids) < 1 || len(input.MessageIDs) > maximumViewerMarkBatch {
		return ViewerMarksUpdate{}, ErrInvalidInput
	}
	if input.Starred == nil && input.Hidden == nil {
		return ViewerMarksUpdate{}, ErrInvalidInput
	}
	if input.Starred != nil && *input.Starred && input.Hidden != nil && *input.Hidden {
		return ViewerMarksUpdate{}, ErrInvalidInput
	}
	for _, id := range ids {
		if id == uuid.Nil {
			return ViewerMarksUpdate{}, ErrMessageNotFound
		}
	}
	if err := service.viewerMarks.allow(access.TenantID, access.ActorID); err != nil {
		return ViewerMarksUpdate{}, err
	}
	result, err := service.repository.UpdateViewerMarks(ctx, access, conversationID, UpdateViewerMarksInput{
		MessageIDs: ids, Starred: input.Starred, Hidden: input.Hidden,
	})
	if err != nil {
		return ViewerMarksUpdate{}, err
	}
	update := ViewerMarksUpdate{Items: result.Items}
	if update.Items == nil {
		update.Items = []ViewerMessageMark{}
	}
	update.MarksCursor, err = encodeMarksCursor(access.TenantID, conversationID, result.Position)
	if err != nil {
		return ViewerMarksUpdate{}, err
	}
	return update, nil
}

// ListStarredMessages pages the viewer's starred active messages, most
// recently starred first, for the Board's private region.
func (service *Service) ListStarredMessages(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ListStarredMessagesInput,
) (StarredMessagesPage, error) {
	if service == nil {
		return StarredMessagesPage{}, fmt.Errorf("list starred messages: service is unavailable")
	}
	if !validAccess(access) {
		return StarredMessagesPage{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return StarredMessagesPage{}, ErrNotFound
	}
	if input.Limit == 0 {
		input.Limit = defaultStarredListLimit
	}
	if input.Limit < 1 || input.Limit > maximumStarredListLimit {
		return StarredMessagesPage{}, ErrInvalidInput
	}
	input.Cursor = strings.TrimSpace(input.Cursor)
	cursor, err := decodeStarredCursor(access.TenantID, conversationID, input.Cursor)
	if err != nil {
		return StarredMessagesPage{}, err
	}
	result, err := service.repository.ListStarredMessages(ctx, access, conversationID, input, cursor)
	if err != nil {
		return StarredMessagesPage{}, err
	}
	page := StarredMessagesPage{Items: result.Items}
	if page.Items == nil {
		page.Items = []StarredMessage{}
	}
	if result.HasMore && len(page.Items) > 0 {
		last := page.Items[len(page.Items)-1]
		page.NextCursor, err = encodeStarredCursor(access.TenantID, conversationID, starredCursor{
			StarredAt: last.StarredAt.UTC().UnixMicro(), MessageID: last.MessageID,
		})
		if err != nil {
			return StarredMessagesPage{}, err
		}
	}
	return page, nil
}

// decodeChangesMarksAfter validates the optional marks_after cursor of
// GET /changes (MSG-SYNC-04).
func decodeChangesMarksAfter(access AccessContext, conversationID uuid.UUID, input *ChangesInput) error {
	input.MarksAfter = strings.TrimSpace(input.MarksAfter)
	position, present, err := decodeMarksCursor(access.TenantID, conversationID, input.MarksAfter)
	if err != nil {
		return err
	}
	input.marksAfter = nil
	if present {
		input.marksAfter = &position
	}
	return nil
}
