package conversation

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// UpdateNickname sets or clears the viewer's private nickname for the other
// member of a direct conversation (at most 30 changes per actor per minute)
// and returns the refreshed conversation. The nickname is never logged.
func (service *Service) UpdateNickname(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input NicknameInput,
) (Conversation, error) {
	if service == nil {
		return Conversation{}, fmt.Errorf("update conversation nickname: service is unavailable")
	}
	if !validAccess(access) {
		return Conversation{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return Conversation{}, ErrNotFound
	}
	nickname, err := normalizeNickname(input.Nickname)
	if err != nil {
		return Conversation{}, err
	}
	if err := service.nicknameUpdates.allow(access.TenantID, access.ActorID); err != nil {
		return Conversation{}, err
	}
	item, err := service.repository.UpdateNickname(
		ctx, access, conversationID, NicknameInput{Nickname: nickname},
	)
	if err != nil {
		return Conversation{}, err
	}
	return service.decorateConversation(item), nil
}
