package conversation

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-05A (ADR-0048 v2 §6, D10 extension): the author unseen-reaction
// indicator backed by tutorhub.conversation_reaction_reads. A message of
// conversation c counts as unseen for viewer v when v authored it, it is
// active and not hidden by v, and another member reacted to it (tap_count
// > 0) after v's seen_at. Acknowledging never touches message_receipts,
// unread counts, conversations.updated_at or activity_seq, never writes
// audit or outbox payloads and never logs a message or user id.

// unseenReactionsQuery counts, per conversation of $2, at most $4 of the
// viewer's ($3) unseen messages newest first (messages_author_active_idx,
// message_reactions_tapped_idx) and names the newest one.
var unseenReactionsQuery = `SELECT
    target.conversation_id,
    unseen.unseen_count,
    unseen.newest_message_id
FROM unnest($2::uuid[]) AS target(conversation_id)
LEFT JOIN tutorhub.conversation_reaction_reads AS reads
  ON reads.tenant_id = $1
 AND reads.conversation_id = target.conversation_id
 AND reads.user_id = $3
CROSS JOIN LATERAL (
    SELECT
        count(*)::int AS unseen_count,
        (array_agg(candidate.id ORDER BY candidate.sequence DESC))[1] AS newest_message_id
    FROM (
        SELECT message.id, message.sequence
        FROM tutorhub.messages AS message
        WHERE message.tenant_id = $1
          AND message.conversation_id = target.conversation_id
          AND message.author_user_id = $3
          AND message.state = 'active'
          AND ` + notHiddenByViewer("message", "$3") + `
          AND EXISTS (
              SELECT 1
              FROM tutorhub.message_reactions AS reaction
              WHERE reaction.tenant_id = message.tenant_id
                AND reaction.conversation_id = message.conversation_id
                AND reaction.message_id = message.id
                AND reaction.tap_count > 0
                AND reaction.user_id <> $3
                AND reaction.last_tapped_at > COALESCE(reads.seen_at, '-infinity'::timestamptz)
          )
        ORDER BY message.sequence DESC
        LIMIT $4
    ) AS candidate
) AS unseen`

// queryUnseenReactions returns the indicator of every conversation in
// conversationIDs (zero when nothing is unseen).
func queryUnseenReactions(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, viewerID uuid.UUID,
	conversationIDs []uuid.UUID,
) (map[uuid.UUID]unseenReactions, error) {
	result := make(map[uuid.UUID]unseenReactions, len(conversationIDs))
	if len(conversationIDs) == 0 {
		return result, nil
	}
	rows, err := transaction.Query(
		ctx, unseenReactionsQuery,
		tenantID, conversationIDs, viewerID, maximumUnseenReactionCount,
	)
	if err != nil {
		return nil, fmt.Errorf("query unseen reactions: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var conversationID uuid.UUID
		var count int
		var newest uuid.NullUUID
		if err := rows.Scan(&conversationID, &count, &newest); err != nil {
			return nil, safeMessageStoreError("scan unseen reactions", err)
		}
		state := unseenReactions{Count: min(count, maximumUnseenReactionCount)}
		if state.Count > 0 && newest.Valid {
			messageID := newest.UUID
			state.MessageID = &messageID
		} else {
			state.Count = 0
		}
		result[conversationID] = state
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate unseen reactions: %w", err)
	}
	return result, nil
}

// applyUnseenReactions projects the viewer's indicator onto one page of
// conversations in a single query.
func applyUnseenReactions(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, viewerID uuid.UUID,
	items []Conversation,
) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		ids = append(ids, items[index].ID)
	}
	states, err := queryUnseenReactions(ctx, transaction, tenantID, viewerID, ids)
	if err != nil {
		return err
	}
	for index := range items {
		state := states[items[index].ID]
		count := state.Count
		items[index].UnseenReactionCount = &count
		items[index].UnseenReactionMessageID = state.MessageID
	}
	return nil
}

// loadViewerUnseenReactions reads the indicator of one conversation for
// message pages and non-idle change pages.
func loadViewerUnseenReactions(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, viewerID uuid.UUID,
) (unseenReactions, error) {
	states, err := queryUnseenReactions(
		ctx, transaction, tenantID, viewerID, []uuid.UUID{conversationID},
	)
	if err != nil {
		return unseenReactions{}, err
	}
	return states[conversationID], nil
}

// MarkReactionsRead advances the viewer's seen_at past every reaction on
// the viewer's messages committed so far. Read access is enough, so it works
// in archived classes, closed rooms and while room chat is paused. seen_at
// and updated_at only move forward.
func (repository *PostgresRepository) MarkReactionsRead(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
) (ReactionReadState, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return ReactionReadState{}, fmt.Errorf("begin reaction read marker: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(
		queryContext, transaction, access, conversationID,
	)
	if err != nil {
		return ReactionReadState{}, err
	}
	if err := repository.controls.RequireFeature(
		queryContext, transaction, access.TenantID, featurecontrol.FeatureConversations,
	); err != nil {
		return ReactionReadState{}, err
	}
	var seenAt time.Time
	if err := transaction.QueryRow(
		queryContext,
		`WITH target AS (
    SELECT greatest(
        clock_timestamp(),
        COALESCE((
            SELECT max(reaction.last_tapped_at)
            FROM tutorhub.messages AS message
            JOIN tutorhub.message_reactions AS reaction
              ON reaction.tenant_id = message.tenant_id
             AND reaction.conversation_id = message.conversation_id
             AND reaction.message_id = message.id
             AND reaction.tap_count > 0
            WHERE message.tenant_id = $1
              AND message.conversation_id = $2
              AND message.author_user_id = $3
        ), clock_timestamp())
    ) AS seen_at
)
INSERT INTO tutorhub.conversation_reaction_reads AS reads (
    tenant_id, conversation_id, user_id, seen_at, updated_at
)
SELECT $1, $2, $3, target.seen_at, target.seen_at
FROM target
ON CONFLICT (tenant_id, conversation_id, user_id)
DO UPDATE SET
    seen_at = greatest(reads.seen_at, EXCLUDED.seen_at),
    updated_at = greatest(reads.updated_at, EXCLUDED.updated_at)
RETURNING reads.seen_at`,
		access.TenantID,
		conversationID,
		access.ActorID,
	).Scan(&seenAt); err != nil {
		return ReactionReadState{}, fmt.Errorf("advance reaction read marker: %w", err)
	}
	if err := transaction.Commit(queryContext); err != nil {
		return ReactionReadState{}, fmt.Errorf("commit reaction read marker: %w", err)
	}
	return ReactionReadState{SeenAt: seenAt.UTC()}, nil
}
