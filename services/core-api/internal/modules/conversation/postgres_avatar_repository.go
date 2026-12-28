package conversation

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

func conversationAvatarURL(userID uuid.UUID, objectKey string) *string {
	trimmed := strings.TrimSpace(objectKey)
	if userID == uuid.Nil || trimmed == "" {
		return nil
	}
	digest := sha256.Sum256([]byte(trimmed))
	url := "/api/v1/users/" + userID.String() + "/avatar?v=" + hex.EncodeToString(digest[:4])
	return &url
}

func loadTenantMemberAvatarURLs(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	userIDs []uuid.UUID,
) (map[uuid.UUID]string, error) {
	if len(userIDs) == 0 {
		return nil, nil
	}
	seen := make(map[uuid.UUID]struct{}, len(userIDs))
	unique := make([]uuid.UUID, 0, len(userIDs))
	for _, id := range userIDs {
		if id == uuid.Nil {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		unique = append(unique, id)
	}
	if len(unique) == 0 {
		return nil, nil
	}

	rows, err := transaction.Query(
		ctx,
		`SELECT member.user_id, COALESCE(target_user.avatar_object_key, '')
FROM tutorhub.memberships AS member
JOIN tutorhub.users AS target_user ON target_user.id = member.user_id
WHERE member.tenant_id = $1
  AND member.user_id = ANY($2::uuid[])
  AND member.status = 'active'
  AND target_user.status = 'active'
  AND COALESCE(btrim(target_user.avatar_object_key), '') <> ''`,
		tenantID,
		unique,
	)
	if err != nil {
		return nil, fmt.Errorf("query member avatars: %w", err)
	}
	defer rows.Close()

	urls := make(map[uuid.UUID]string, len(unique))
	for rows.Next() {
		var userID uuid.UUID
		var objectKey string
		if err := rows.Scan(&userID, &objectKey); err != nil {
			return nil, fmt.Errorf("scan member avatar: %w", err)
		}
		if url := conversationAvatarURL(userID, objectKey); url != nil {
			urls[userID] = *url
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate member avatars: %w", err)
	}
	return urls, nil
}

func stringPtrCopy(urls map[uuid.UUID]string, userID uuid.UUID) *string {
	if urls == nil {
		return nil
	}
	value, ok := urls[userID]
	if !ok || value == "" {
		return nil
	}
	copied := value
	return &copied
}

func applyConversationAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	items []Conversation,
) error {
	if len(items) == 0 {
		return nil
	}
	var ids []uuid.UUID
	for index := range items {
		for _, participant := range items[index].Participants {
			ids = append(ids, participant.UserID)
		}
		if items[index].Kind == KindDirect && items[index].directPeerActive {
			ids = append(ids, items[index].directPeerID)
		}
		if items[index].UnseenReactionActor != nil {
			ids = append(ids, items[index].UnseenReactionActor.UserID)
		}
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		items[index].PeerAvatarURL = nil
		for pIndex := range items[index].Participants {
			items[index].Participants[pIndex].AvatarURL = stringPtrCopy(
				urls, items[index].Participants[pIndex].UserID,
			)
		}
		if items[index].Kind == KindDirect && items[index].directPeerActive {
			items[index].PeerAvatarURL = stringPtrCopy(urls, items[index].directPeerID)
		}
		if items[index].UnseenReactionActor != nil {
			items[index].UnseenReactionActor.AvatarURL = stringPtrCopy(
				urls, items[index].UnseenReactionActor.UserID,
			)
		}
	}
	return nil
}

func applyLastMessageAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	items []Conversation,
) error {
	var ids []uuid.UUID
	for index := range items {
		if items[index].LastMessage != nil {
			ids = append(ids, items[index].LastMessage.Author.UserID)
		}
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		if items[index].LastMessage != nil {
			items[index].LastMessage.Author.AvatarURL = stringPtrCopy(
				urls, items[index].LastMessage.Author.UserID,
			)
		}
	}
	return nil
}

func applyMessagePageAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	items []Message,
) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, 0, len(items)*2)
	for index := range items {
		ids = append(ids, items[index].Author.UserID)
		if items[index].ReplyTo != nil && items[index].ReplyTo.Author != nil {
			ids = append(ids, items[index].ReplyTo.Author.UserID)
		}
		if items[index].Embed != nil &&
			items[index].Embed.Kind == EmbedKindContactCard &&
			items[index].Embed.Available != nil &&
			*items[index].Embed.Available &&
			items[index].Embed.UserID != nil {
			ids = append(ids, *items[index].Embed.UserID)
		}
		if items[index].Pinned != nil && items[index].Pinned.PinnedBy != nil {
			ids = append(ids, items[index].Pinned.PinnedBy.UserID)
		}
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		items[index].Author.AvatarURL = stringPtrCopy(urls, items[index].Author.UserID)
		if items[index].ReplyTo != nil && items[index].ReplyTo.Author != nil {
			items[index].ReplyTo.Author.AvatarURL = stringPtrCopy(
				urls, items[index].ReplyTo.Author.UserID,
			)
		}
		if items[index].Embed != nil &&
			items[index].Embed.Kind == EmbedKindContactCard &&
			items[index].Embed.Available != nil &&
			*items[index].Embed.Available &&
			items[index].Embed.UserID != nil {
			items[index].Embed.AvatarURL = stringPtrCopy(urls, *items[index].Embed.UserID)
		}
		if items[index].Pinned != nil && items[index].Pinned.PinnedBy != nil {
			items[index].Pinned.PinnedBy.AvatarURL = stringPtrCopy(
				urls, items[index].Pinned.PinnedBy.UserID,
			)
		}
	}
	return nil
}

func applyReactorAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	result *reactionListResult,
) error {
	if result == nil {
		return nil
	}
	var ids []uuid.UUID
	if result.Viewer != nil && result.Viewer.ActiveMember && result.Viewer.UserID != nil {
		ids = append(ids, *result.Viewer.UserID)
	}
	for index := range result.Items {
		if result.Items[index].ActiveMember && result.Items[index].UserID != nil {
			ids = append(ids, *result.Items[index].UserID)
		}
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	if result.Viewer != nil && result.Viewer.ActiveMember && result.Viewer.UserID != nil {
		result.Viewer.AvatarURL = stringPtrCopy(urls, *result.Viewer.UserID)
	}
	for index := range result.Items {
		if result.Items[index].ActiveMember && result.Items[index].UserID != nil {
			result.Items[index].AvatarURL = stringPtrCopy(urls, *result.Items[index].UserID)
		}
	}
	return nil
}

func applyPollVoterAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	result *pollVoterListResult,
) error {
	if result == nil {
		return nil
	}
	var ids []uuid.UUID
	if result.Viewer != nil && result.Viewer.ActiveMember && result.Viewer.UserID != nil {
		ids = append(ids, *result.Viewer.UserID)
	}
	for index := range result.Items {
		if result.Items[index].ActiveMember && result.Items[index].UserID != nil {
			ids = append(ids, *result.Items[index].UserID)
		}
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	if result.Viewer != nil && result.Viewer.ActiveMember && result.Viewer.UserID != nil {
		result.Viewer.AvatarURL = stringPtrCopy(urls, *result.Viewer.UserID)
	}
	for index := range result.Items {
		if result.Items[index].ActiveMember && result.Items[index].UserID != nil {
			result.Items[index].AvatarURL = stringPtrCopy(urls, *result.Items[index].UserID)
		}
	}
	return nil
}

func applyPinListAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	items []PinnedMessage,
) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, 0, len(items)*2)
	for index := range items {
		ids = append(ids, items[index].Author.UserID)
		if items[index].PinnedBy != nil {
			ids = append(ids, items[index].PinnedBy.UserID)
		}
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		items[index].Author.AvatarURL = stringPtrCopy(urls, items[index].Author.UserID)
		if items[index].PinnedBy != nil {
			items[index].PinnedBy.AvatarURL = stringPtrCopy(urls, items[index].PinnedBy.UserID)
		}
	}
	return nil
}

func applyStarredMessageAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	items []StarredMessage,
) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		ids = append(ids, items[index].Author.UserID)
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		items[index].Author.AvatarURL = stringPtrCopy(urls, items[index].Author.UserID)
	}
	return nil
}

func applyPollListAvatars(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID uuid.UUID,
	items []ConversationPollItem,
) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		ids = append(ids, items[index].Author.UserID)
	}
	urls, err := loadTenantMemberAvatarURLs(ctx, transaction, tenantID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		items[index].Author.AvatarURL = stringPtrCopy(urls, items[index].Author.UserID)
	}
	return nil
}
