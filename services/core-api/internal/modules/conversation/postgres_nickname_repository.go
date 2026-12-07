package conversation

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-NICKNAME-01 (migration 000074): viewer-private nicknames for direct
// conversations. Like the other viewer-only state they never write audit or
// outbox payloads, never advance the shared activity watermark and are never
// logged.

// applyViewerNicknames projects the viewer's own nickname onto direct
// conversations in one bounded query per page. Class and room conversations
// never carry one.
func applyViewerNicknames(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	items []Conversation,
) error {
	directIDs := make([]uuid.UUID, 0, len(items))
	for index := range items {
		items[index].ViewerNickname = nil
		if items[index].Kind == KindDirect {
			directIDs = append(directIDs, items[index].ID)
		}
	}
	if len(directIDs) == 0 {
		return nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT nickname.conversation_id, nickname.nickname
FROM tutorhub.conversation_nicknames AS nickname
WHERE nickname.tenant_id = $1
  AND nickname.user_id = $2
  AND nickname.conversation_id = ANY($3::uuid[])
  AND nickname.nickname IS NOT NULL`,
		access.TenantID,
		access.ActorID,
		directIDs,
	)
	if err != nil {
		return fmt.Errorf("query viewer nicknames: %w", err)
	}
	defer rows.Close()
	stored := make(map[uuid.UUID]string, len(directIDs))
	for rows.Next() {
		var conversationID uuid.UUID
		var nickname string
		if err := rows.Scan(&conversationID, &nickname); err != nil {
			return fmt.Errorf("scan viewer nickname: %w", err)
		}
		stored[conversationID] = nickname
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate viewer nicknames: %w", err)
	}
	for index := range items {
		if items[index].Kind != KindDirect {
			continue
		}
		if nickname, ok := stored[items[index].ID]; ok {
			value := nickname
			items[index].ViewerNickname = &value
		}
	}
	return nil
}

// UpdateNickname stores (or clears, with a nil nickname) the viewer's
// nickname for a direct conversation. Read access is enough: a member keeps
// renaming a conversation whose peer left the workspace. Order: read access
// (404/403), then the kind (409), then the conversations feature.
func (repository *PostgresRepository) UpdateNickname(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input NicknameInput,
) (Conversation, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return Conversation{}, fmt.Errorf("begin conversation nickname update: %w", err)
	}
	defer rollback(transaction)
	access, err = repository.authorizeMessageRead(queryContext, transaction, access, conversationID)
	if err != nil {
		return Conversation{}, err
	}
	kind, err := loadConversationKind(queryContext, transaction, access.TenantID, conversationID)
	if err != nil {
		return Conversation{}, err
	}
	if kind != KindDirect {
		return Conversation{}, ErrNicknameDirectOnly
	}
	if err := repository.controls.RequireFeature(
		queryContext, transaction, access.TenantID, featurecontrol.FeatureConversations,
	); err != nil {
		return Conversation{}, err
	}
	if input.Nickname == nil {
		// Clearing never creates a row; an existing one keeps its identity.
		if _, err := transaction.Exec(
			queryContext,
			`UPDATE tutorhub.conversation_nicknames AS nickname
SET nickname = NULL,
    updated_at = greatest(clock_timestamp(), nickname.updated_at)
WHERE nickname.tenant_id = $1
  AND nickname.conversation_id = $2
  AND nickname.user_id = $3
  AND nickname.nickname IS NOT NULL`,
			access.TenantID,
			conversationID,
			access.ActorID,
		); err != nil {
			return Conversation{}, fmt.Errorf("clear conversation nickname: %w", err)
		}
	} else if _, err := transaction.Exec(
		queryContext,
		`INSERT INTO tutorhub.conversation_nicknames AS nickname (
    tenant_id, conversation_id, user_id, nickname, updated_at
)
VALUES ($1, $2, $3, $4, clock_timestamp())
ON CONFLICT (tenant_id, conversation_id, user_id)
DO UPDATE SET
    nickname = EXCLUDED.nickname,
    updated_at = greatest(EXCLUDED.updated_at, nickname.updated_at)
WHERE nickname.nickname IS DISTINCT FROM EXCLUDED.nickname`,
		access.TenantID,
		conversationID,
		access.ActorID,
		*input.Nickname,
	); err != nil {
		return Conversation{}, fmt.Errorf("store conversation nickname: %w", err)
	}
	row, err := loadConversationRow(
		queryContext, transaction, access.TenantID, access.ActorID, conversationID,
	)
	if err != nil {
		return Conversation{}, fmt.Errorf("reload nickname conversation: %w", err)
	}
	item, err := repository.project(access, row, policy.ActionClassView)
	if err != nil {
		return Conversation{}, err
	}
	items := []Conversation{item}
	if err := repository.finishConversationProjections(queryContext, transaction, access, items); err != nil {
		return Conversation{}, err
	}
	if err := applyLastMessages(queryContext, transaction, access, items); err != nil {
		return Conversation{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return Conversation{}, fmt.Errorf("commit conversation nickname update: %w", err)
	}
	return items[0], nil
}
