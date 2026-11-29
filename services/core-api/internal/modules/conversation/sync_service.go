package conversation

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// ListChanges returns shared message changes after a watermark
// (MSG-SYNC-01, ADR-0048 v2 §2). Read access is rechecked on every call.
func (service *Service) ListChanges(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ChangesInput,
) (ChangesPage, error) {
	if service == nil {
		return ChangesPage{}, fmt.Errorf("list conversation changes: service is unavailable")
	}
	if !validAccess(access) {
		return ChangesPage{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return ChangesPage{}, ErrNotFound
	}
	if input.Limit == 0 {
		input.Limit = defaultChangesLimit
	}
	if input.AfterSeq < 0 || input.Limit < 1 || input.Limit > maximumChangesLimit {
		return ChangesPage{}, ErrInvalidInput
	}
	if err := decodeChangesMarksAfter(access, conversationID, &input); err != nil {
		return ChangesPage{}, err
	}
	page, err := service.repository.ListChanges(ctx, access, conversationID, input)
	if err != nil {
		return ChangesPage{}, err
	}
	if page.Items == nil {
		page.Items = []Message{}
	}
	// MSG-SYNC-04: the viewer's marks position this page covers.
	if page.MarksCursor, err = encodeMarksCursor(
		access.TenantID, conversationID, page.marksPosition,
	); err != nil {
		return ChangesPage{}, err
	}
	page.PollAfterMS = changesPollAfterMS
	return page, nil
}

// GetMessageContext loads a bounded newest-first window around one message
// for deep-history jumps.
func (service *Service) GetMessageContext(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input MessageContextInput,
) (MessageContextWindow, error) {
	if service == nil {
		return MessageContextWindow{}, fmt.Errorf("get message context: service is unavailable")
	}
	if !validAccess(access) {
		return MessageContextWindow{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return MessageContextWindow{}, ErrNotFound
	}
	if messageID == uuid.Nil {
		return MessageContextWindow{}, ErrMessageNotFound
	}
	if input.Before < 0 || input.Before > maximumContextWindow ||
		input.After < 0 || input.After > maximumContextWindow {
		return MessageContextWindow{}, ErrInvalidInput
	}
	result, err := service.repository.GetMessageContext(
		ctx, access, conversationID, messageID, input,
	)
	if err != nil {
		return MessageContextWindow{}, err
	}
	window := MessageContextWindow{
		TargetMessageID: messageID,
		Items:           result.Items,
		HasNewer:        result.HasNewer,
	}
	if window.Items == nil {
		window.Items = []Message{}
	}
	if result.HasOlder && len(window.Items) > 0 {
		window.BeforeCursor, err = encodeMessageCursor(
			access.TenantID,
			conversationID,
			messageCursor{BeforeSequence: window.Items[len(window.Items)-1].Sequence},
		)
		if err != nil {
			return MessageContextWindow{}, err
		}
	}
	return window, nil
}
