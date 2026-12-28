package conversation

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// MSG-SYNC-03 (ADR-0048 v2 §4, D5): shared pins backed by
// tutorhub.message_pins, at most 10 pinned per conversation (checked under
// the conversation row lock). Unpinning sets state 'unpinned'; the runtime
// role has no DELETE. Pins never write audit or outbox payloads.

type unpinReason string

const (
	unpinReasonManual          unpinReason = "manual"
	unpinReasonMessageRecalled unpinReason = "message_recalled"
)

// requirePinAuthority applies can_pin_messages inside a write transaction
// after authorizeMessageWrite: both direct members; room moderators only;
// class moderators, or every class poster while the class allows member
// pins (MSG-SYNC-05A), read under the conversation row lock (D5).
func (repository *PostgresRepository) requirePinAuthority(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID uuid.UUID,
	kind Kind,
) error {
	if kind == KindDirect {
		return nil
	}
	moderator, err := repository.messageModerationAuthority(ctx, transaction, access, conversationID)
	if err != nil {
		return err
	}
	if moderator {
		return nil
	}
	if kind == KindClass {
		allowed, err := classMemberPinsAllowed(ctx, transaction, access.TenantID, conversationID)
		if err != nil {
			return err
		}
		if allowed {
			return nil
		}
	}
	return ErrPinForbidden
}

// requirePinCapacity counts active pins (message_pins_active_idx) under the
// conversation row lock every pin mutation holds.
func requirePinCapacity(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID uuid.UUID,
) error {
	var pinned int
	if err := transaction.QueryRow(
		ctx,
		`SELECT count(*)::int
FROM tutorhub.message_pins
WHERE tenant_id = $1 AND conversation_id = $2 AND state = 'pinned'`,
		tenantID, conversationID,
	).Scan(&pinned); err != nil {
		return fmt.Errorf("count conversation pins: %w", err)
	}
	if pinned >= maximumConversationPins {
		return ErrPinLimitReached
	}
	return nil
}

// pinMessage pins a message, reviving an earlier unpinned row; times never
// move backwards.
func pinMessage(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	now time.Time,
) error {
	if _, err := transaction.Exec(
		ctx,
		`INSERT INTO tutorhub.message_pins AS pin (
    tenant_id, conversation_id, message_id, state, pinned_by_user_id, pinned_at,
    unpinned_by_user_id, unpin_reason, created_at, updated_at
)
VALUES ($1, $2, $3, 'pinned', $4, $5, NULL, NULL, $5, $5)
ON CONFLICT (tenant_id, conversation_id, message_id)
DO UPDATE SET
    state = 'pinned',
    pinned_by_user_id = EXCLUDED.pinned_by_user_id,
    pinned_at = greatest(EXCLUDED.pinned_at, pin.updated_at),
    unpinned_by_user_id = NULL,
    unpin_reason = NULL,
    updated_at = greatest(EXCLUDED.updated_at, pin.updated_at)`,
		access.TenantID, conversationID, messageID, access.ActorID, now,
	); err != nil {
		return safeMessageStoreError("pin message", err)
	}
	return nil
}

// unpinMessage unpins a pinned message (manual, or message_recalled from
// DeleteMessage); an unpinned message is left as it is.
func unpinMessage(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	reason unpinReason,
	now time.Time,
) error {
	if _, err := transaction.Exec(
		ctx,
		`UPDATE tutorhub.message_pins
SET state = 'unpinned',
    unpinned_by_user_id = $4,
    unpin_reason = $5,
    updated_at = greatest(updated_at, $6)
WHERE tenant_id = $1
  AND conversation_id = $2
  AND message_id = $3
  AND state = 'pinned'`,
		access.TenantID, conversationID, messageID, access.ActorID, string(reason), now,
	); err != nil {
		return safeMessageStoreError("unpin message", err)
	}
	return nil
}

// SetMessagePin pins or unpins an active message idempotently under the
// write gate (P4-08 source locks, then the conversation row).
func (repository *PostgresRepository) SetMessagePin(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input PinMessageInput,
) (MessagePinResult, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return MessagePinResult{}, fmt.Errorf("begin message pin: %w", err)
	}
	defer rollback(transaction)
	access, now, err := repository.beginMessageActionMutation(
		queryContext, transaction, access, conversationID, messageID, true,
	)
	if err != nil {
		return MessagePinResult{}, err
	}
	kind, err := loadConversationKind(queryContext, transaction, access.TenantID, conversationID)
	if err != nil {
		return MessagePinResult{}, err
	}
	if err := repository.requirePinAuthority(
		queryContext, transaction, access, conversationID, kind,
	); err != nil {
		return MessagePinResult{}, err
	}
	current, err := loadMessagePinInfo(queryContext, transaction, access.TenantID, conversationID, messageID)
	if err != nil {
		return MessagePinResult{}, err
	}
	changed := false
	switch {
	case input.Pinned && current == nil:
		if err := requirePinCapacity(queryContext, transaction, access.TenantID, conversationID); err != nil {
			return MessagePinResult{}, err
		}
		if err := pinMessage(queryContext, transaction, access, conversationID, messageID, now); err != nil {
			return MessagePinResult{}, err
		}
		changed = true
	case !input.Pinned && current != nil:
		if err := unpinMessage(
			queryContext, transaction, access, conversationID, messageID, unpinReasonManual, now,
		); err != nil {
			return MessagePinResult{}, err
		}
		changed = true
	}
	if changed {
		if err := markMessageChanged(
			queryContext, transaction, access.TenantID, conversationID, messageID,
		); err != nil {
			return MessagePinResult{}, err
		}
		current, err = loadMessagePinInfo(queryContext, transaction, access.TenantID, conversationID, messageID)
		if err != nil {
			return MessagePinResult{}, err
		}
	}
	if err := transaction.Commit(queryContext); err != nil {
		return MessagePinResult{}, fmt.Errorf("commit message pin: %w", err)
	}
	return MessagePinResult{MessageID: messageID, Pinned: current}, nil
}

// queryMessagePins returns the active pins of messageIDs. The pinner is
// identified only while their membership and user are active (ADR-0040).
func queryMessagePins(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID uuid.UUID,
	messageIDs []uuid.UUID,
) (map[uuid.UUID]*MessagePinInfo, error) {
	pins := make(map[uuid.UUID]*MessagePinInfo, len(messageIDs))
	if len(messageIDs) == 0 {
		return pins, nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT
    pin.message_id,
    pin.pinned_at,
    pin.pinned_by_user_id,
    COALESCE(member.status = 'active' AND pinner.status = 'active', false),
    pinner.display_name
FROM tutorhub.message_pins AS pin
LEFT JOIN tutorhub.memberships AS member
  ON member.tenant_id = pin.tenant_id
 AND member.user_id = pin.pinned_by_user_id
LEFT JOIN tutorhub.users AS pinner
  ON pinner.id = pin.pinned_by_user_id
WHERE pin.tenant_id = $1
  AND pin.conversation_id = $2
  AND pin.message_id = ANY($3::uuid[])
  AND pin.state = 'pinned'`,
		tenantID, conversationID, messageIDs,
	)
	if err != nil {
		return nil, fmt.Errorf("query message pins: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var messageID, pinnerID uuid.UUID
		var pinnedAt time.Time
		var active bool
		var name sql.NullString
		if err := rows.Scan(&messageID, &pinnedAt, &pinnerID, &active, &name); err != nil {
			return nil, safeMessageStoreError("scan message pin", err)
		}
		pins[messageID] = newMessagePinInfo(pinnedAt, pinnerID, active, name)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate message pins: %w", err)
	}
	return pins, nil
}

func newMessagePinInfo(
	pinnedAt time.Time,
	pinnerID uuid.UUID,
	active bool,
	name sql.NullString,
) *MessagePinInfo {
	info := &MessagePinInfo{PinnedAt: pinnedAt.UTC()}
	if active && name.Valid {
		info.PinnedBy = &MessageAuthor{UserID: pinnerID, DisplayName: name.String}
	}
	return info
}

func loadMessagePinInfo(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, messageID uuid.UUID,
) (*MessagePinInfo, error) {
	pins, err := queryMessagePins(ctx, transaction, tenantID, conversationID, []uuid.UUID{messageID})
	if err != nil {
		return nil, err
	}
	return pins[messageID], nil
}

// loadMessagePins attaches the pin of each active pinned message of one
// page; tombstones never carry one.
func loadMessagePins(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID uuid.UUID,
	items []Message,
) error {
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		items[index].Pinned = nil
		if items[index].State == MessageStateActive {
			ids = append(ids, items[index].ID)
		}
	}
	pins, err := queryMessagePins(ctx, transaction, tenantID, conversationID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		if items[index].State != MessageStateActive {
			continue
		}
		if pin, ok := pins[items[index].ID]; ok {
			copied := *pin
			items[index].Pinned = &copied
		}
	}
	return nil
}

// ListPins returns the active pinned messages of a readable conversation,
// newest pin first, with author, kind and excerpt for the banner. A pin the
// viewer deleted for themselves (MSG-SYNC-04) is left out for that viewer.
func (repository *PostgresRepository) ListPins(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
) (ConversationPins, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return ConversationPins{}, fmt.Errorf("begin pin list: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(queryContext, transaction, access, conversationID)
	if err != nil {
		return ConversationPins{}, err
	}
	rows, err := transaction.Query(
		queryContext,
		`SELECT
    pin.message_id,
    message.sequence,
    message.author_user_id,
    author.display_name,
    message.created_at,
    left(message.content, $3),
    embed.kind,
    left(poll.question, $3),
    (
        SELECT count(*)::int
        FROM tutorhub.message_attachments AS attachment
        WHERE attachment.tenant_id = message.tenant_id
          AND attachment.conversation_id = message.conversation_id
          AND attachment.message_id = message.id
          AND attachment.state = 'attached'
    ),
    pin.pinned_at,
    pin.pinned_by_user_id,
    COALESCE(member.status = 'active' AND pinner.status = 'active', false),
    pinner.display_name
FROM tutorhub.message_pins AS pin
JOIN tutorhub.messages AS message
  ON message.tenant_id = pin.tenant_id
 AND message.conversation_id = pin.conversation_id
 AND message.id = pin.message_id
JOIN tutorhub.users AS author ON author.id = message.author_user_id
LEFT JOIN tutorhub.message_embeds AS embed
  ON embed.tenant_id = message.tenant_id
 AND embed.message_id = message.id
LEFT JOIN tutorhub.message_polls AS poll
  ON poll.tenant_id = message.tenant_id
 AND poll.message_id = message.id
LEFT JOIN tutorhub.memberships AS member
  ON member.tenant_id = pin.tenant_id
 AND member.user_id = pin.pinned_by_user_id
LEFT JOIN tutorhub.users AS pinner
  ON pinner.id = pin.pinned_by_user_id
WHERE pin.tenant_id = $1
  AND pin.conversation_id = $2
  AND pin.state = 'pinned'
  AND message.state = 'active'
  AND `+notHiddenByViewer("message", "$5")+`
ORDER BY pin.pinned_at DESC, pin.message_id
LIMIT $4`,
		access.TenantID, conversationID, maximumMessageExcerptRunes, maximumConversationPins,
		access.ActorID,
	)
	if err != nil {
		return ConversationPins{}, fmt.Errorf("query conversation pins: %w", err)
	}
	pins := ConversationPins{Items: []PinnedMessage{}}
	for rows.Next() {
		var item PinnedMessage
		var excerpt, embedKind, question, pinnerName sql.NullString
		var pinnerID uuid.UUID
		var pinnerActive bool
		if err := rows.Scan(
			&item.MessageID, &item.Sequence, &item.Author.UserID, &item.Author.DisplayName,
			&item.CreatedAt, &excerpt, &embedKind, &question, &item.AttachmentCount,
			&item.PinnedAt, &pinnerID, &pinnerActive, &pinnerName,
		); err != nil {
			rows.Close()
			return ConversationPins{}, safeMessageStoreError("scan conversation pin", err)
		}
		excerpt = pollExcerpt(excerpt, embedKind, question)
		item.Excerpt = excerpt.String
		item.Kind = messageContentKind(embedKind, item.Excerpt, item.AttachmentCount)
		item.CreatedAt = item.CreatedAt.UTC()
		info := newMessagePinInfo(item.PinnedAt, pinnerID, pinnerActive, pinnerName)
		item.PinnedAt, item.PinnedBy = info.PinnedAt, info.PinnedBy
		pins.Items = append(pins.Items, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return ConversationPins{}, fmt.Errorf("iterate conversation pins: %w", err)
	}
	if err := applyPinListAvatars(queryContext, transaction, access.TenantID, pins.Items); err != nil {
		return ConversationPins{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return ConversationPins{}, fmt.Errorf("commit pin list: %w", err)
	}
	return pins, nil
}
