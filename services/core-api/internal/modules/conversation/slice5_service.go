package conversation

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// MSG-SYNC-05A (ADR-0048 v2 §6): the class student-pin switch and the
// author unseen-reaction acknowledgement. The repository authorizes; this
// layer validates scope, applies the actor rate limit and never logs which
// conversation a viewer acknowledged.

// UpdateClassSettings replaces the class conversation settings (class
// moderators only) and returns the refreshed class projection.
func (service *Service) UpdateClassSettings(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ClassSettingsInput,
) (Conversation, error) {
	if service == nil {
		return Conversation{}, fmt.Errorf("update class settings: service is unavailable")
	}
	if !validAccess(access) {
		return Conversation{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return Conversation{}, ErrNotFound
	}
	item, err := service.repository.UpdateClassSettings(ctx, access, conversationID, input)
	if err != nil {
		return Conversation{}, err
	}
	return service.decorateConversation(item), nil
}

// MarkReactionsRead acknowledges every reaction on the viewer's own
// messages of the conversation committed so far (at most 120 per actor per
// minute).
func (service *Service) MarkReactionsRead(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
) (ReactionReadState, error) {
	if service == nil {
		return ReactionReadState{}, fmt.Errorf("mark reactions read: service is unavailable")
	}
	if !validAccess(access) {
		return ReactionReadState{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return ReactionReadState{}, ErrNotFound
	}
	if err := service.reactionReads.allow(access.TenantID, access.ActorID); err != nil {
		return ReactionReadState{}, err
	}
	state, err := service.repository.MarkReactionsRead(ctx, access, conversationID)
	if err != nil {
		return ReactionReadState{}, err
	}
	state.UnseenReactionCount = 0
	return state, nil
}
