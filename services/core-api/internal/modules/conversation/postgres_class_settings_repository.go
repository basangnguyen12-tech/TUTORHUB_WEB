package conversation

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-SYNC-05A (ADR-0048 v2 §6, D5 extension): the class student-pin switch
// stored in tutorhub.class_conversation_settings. Like the room posting
// switch it never writes audit or outbox payloads (P4-08 message boundary)
// and never advances the shared activity watermark.

// applyClassConversationSettings finalizes class projections with the
// student-pin switch in one bounded query per page: class moderators manage
// it, and while it is on every class poster may pin.
func applyClassConversationSettings(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	items []Conversation,
) error {
	classIDs := make([]uuid.UUID, 0, len(items))
	for _, item := range items {
		if item.Kind == KindClass {
			classIDs = append(classIDs, item.ID)
		}
	}
	if len(classIDs) == 0 {
		return nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT settings.conversation_id, settings.allow_member_pins
FROM tutorhub.class_conversation_settings AS settings
WHERE settings.tenant_id = $1
  AND settings.conversation_id = ANY($2::uuid[])`,
		access.TenantID,
		classIDs,
	)
	if err != nil {
		return fmt.Errorf("query class conversation settings: %w", err)
	}
	defer rows.Close()
	allowed := make(map[uuid.UUID]bool, len(classIDs))
	for rows.Next() {
		var id uuid.UUID
		var allowMemberPins bool
		if err := rows.Scan(&id, &allowMemberPins); err != nil {
			return fmt.Errorf("scan class conversation settings: %w", err)
		}
		allowed[id] = allowMemberPins
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate class conversation settings: %w", err)
	}
	for index := range items {
		if items[index].Kind == KindClass {
			projectClassPinSettings(&items[index], allowed[items[index].ID])
		}
	}
	return nil
}

// projectClassPinSettings applies the student-pin switch to one class
// projection: class moderators manage it, and while it is on every member
// who can post in a non-archived class may pin.
func projectClassPinSettings(item *Conversation, allowMemberPins bool) {
	item.AllowMemberPins = &allowMemberPins
	item.ViewerAccess.CanManagePinSettings = item.ViewerAccess.CanModerateMessages
	if allowMemberPins {
		archived := item.ClassStatus != nil && *item.ClassStatus == "archived"
		item.ViewerAccess.CanPinMessages = item.ViewerAccess.CanPostMessages && !archived
	}
}

// classMemberPinsAllowed reads the student-pin switch. Callers hold the
// conversation row lock (authorizeMessageWrite), which UpdateClassSettings
// also takes before writing, so the answer matches the committed switch.
func classMemberPinsAllowed(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID uuid.UUID,
) (bool, error) {
	var allowed bool
	if err := transaction.QueryRow(
		ctx,
		`SELECT COALESCE((
    SELECT allow_member_pins
    FROM tutorhub.class_conversation_settings
    WHERE tenant_id = $1 AND conversation_id = $2
), false)`,
		tenantID,
		conversationID,
	).Scan(&allowed); err != nil {
		return false, fmt.Errorf("read class member pin switch: %w", err)
	}
	return allowed, nil
}

// UpdateClassSettings lets a class moderator turn the student-pin switch on
// or off. Read access first (404/403), then the kind, the conversations
// feature and the class write gate, which locks class -> membership ->
// enrollment -> conversation in P4-08 order (archived: ErrReadOnly).
func (repository *PostgresRepository) UpdateClassSettings(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ClassSettingsInput,
) (Conversation, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return Conversation{}, fmt.Errorf("begin class settings update: %w", err)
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
	if kind != KindClass {
		return Conversation{}, ErrKindMismatch
	}
	if err := repository.controls.RequireFeature(
		queryContext, transaction, access.TenantID, featurecontrol.FeatureConversations,
	); err != nil {
		return Conversation{}, err
	}
	access, err = repository.authorizeMessageWrite(queryContext, transaction, access, conversationID)
	if err != nil {
		return Conversation{}, err
	}
	moderator, err := repository.messageModerationAuthority(
		queryContext, transaction, access, conversationID,
	)
	if err != nil {
		return Conversation{}, err
	}
	if !moderator {
		return Conversation{}, ErrPinSettingsForbidden
	}
	if _, err := transaction.Exec(
		queryContext,
		`INSERT INTO tutorhub.class_conversation_settings AS settings (
    tenant_id, conversation_id, allow_member_pins, updated_by_user_id, updated_at
)
VALUES ($1, $2, $3, $4, clock_timestamp())
ON CONFLICT (tenant_id, conversation_id)
DO UPDATE SET
    allow_member_pins = EXCLUDED.allow_member_pins,
    updated_by_user_id = EXCLUDED.updated_by_user_id,
    updated_at = greatest(EXCLUDED.updated_at, settings.updated_at)
WHERE settings.allow_member_pins IS DISTINCT FROM EXCLUDED.allow_member_pins`,
		access.TenantID,
		conversationID,
		input.AllowMemberPins,
		access.ActorID,
	); err != nil {
		return Conversation{}, fmt.Errorf("store class conversation settings: %w", err)
	}
	row, err := loadConversationRow(
		queryContext, transaction, access.TenantID, access.ActorID, conversationID,
	)
	if err != nil {
		return Conversation{}, fmt.Errorf("reload class settings conversation: %w", err)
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
		return Conversation{}, fmt.Errorf("commit class settings update: %w", err)
	}
	return items[0], nil
}

// finishConversationProjections applies the per-page projections every
// Conversation response shares: room chat controls, the class student-pin
// switch, direct-chat peer presence (MSG-UX-POLISH-01), the viewer's
// direct-chat nickname (MSG-NICKNAME-01) and the viewer's unseen reactions. List, Get and UpdateClassSettings
// also project the newest message preview (applyLastMessages).
func (repository *PostgresRepository) finishConversationProjections(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	items []Conversation,
) error {
	if err := repository.applyRoomChatControls(ctx, transaction, access, items); err != nil {
		return err
	}
	if err := applyClassConversationSettings(ctx, transaction, access, items); err != nil {
		return err
	}
	if err := applyPeerPresence(ctx, transaction, access, items); err != nil {
		return err
	}
	if err := applyViewerNicknames(ctx, transaction, access, items); err != nil {
		return err
	}
	if err := applyUnseenReactions(ctx, transaction, access.TenantID, access.ActorID, items); err != nil {
		return err
	}
	return applyConversationAvatars(ctx, transaction, access.TenantID, items)
}
