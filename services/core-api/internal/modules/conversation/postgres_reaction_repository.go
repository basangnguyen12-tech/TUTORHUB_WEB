package conversation

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-02 (ADR-0048 v2 §3, D7/D9/D10): Zalo tap-accumulating reactions
// backed by tutorhub.message_reactions and the insert-only idempotency
// ledger tutorhub.message_reaction_mutations. Reactions never write audit
// or outbox payloads (P4-08 message boundary), never bump unread counts,
// conversations.updated_at or messages.version, and errors never carry the
// chosen reaction key or tap count.

const (
	actorReactionRateQuota  featurecontrol.QuotaKey = "actor_message_reactions_per_minute"
	actorReactionRateWindow                         = time.Minute
)

// ApplyReactionMutation applies one idempotent delta under the conversation
// row lock taken by authorizeMessageReact, after the P4-08 source locks.
func (repository *PostgresRepository) ApplyReactionMutation(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input ReactionMutationInput,
) (MessageReactionsSummary, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return MessageReactionsSummary{}, fmt.Errorf("begin reaction mutation: %w", err)
	}
	defer rollback(transaction)
	access, err = repository.authorizeMessageRead(
		queryContext, transaction, access, conversationID,
	)
	if err != nil {
		return MessageReactionsSummary{}, err
	}
	fingerprint := reactionRequestFingerprint(conversationID, messageID, input)
	if summary, found, err := replayReactionMutation(
		queryContext, transaction, access, conversationID, messageID,
		input.ClientMutationID, fingerprint[:],
	); err != nil {
		return MessageReactionsSummary{}, err
	} else if found {
		if err := transaction.Commit(queryContext); err != nil {
			return MessageReactionsSummary{}, fmt.Errorf("commit reaction replay: %w", err)
		}
		return summary, nil
	}
	if err := repository.controls.RequireFeature(
		queryContext, transaction, access.TenantID, featurecontrol.FeatureConversations,
	); err != nil {
		return MessageReactionsSummary{}, err
	}
	access, err = repository.authorizeMessageReact(
		queryContext, transaction, access, conversationID,
	)
	if err != nil {
		return MessageReactionsSummary{}, err
	}
	// RequireFeature holds the tenant control advisory lock, so a concurrent
	// first attempt with the same client_mutation_id has committed by now.
	if summary, found, err := replayReactionMutation(
		queryContext, transaction, access, conversationID, messageID,
		input.ClientMutationID, fingerprint[:],
	); err != nil {
		return MessageReactionsSummary{}, err
	} else if found {
		if err := transaction.Commit(queryContext); err != nil {
			return MessageReactionsSummary{}, fmt.Errorf("commit concurrent reaction replay: %w", err)
		}
		return summary, nil
	}
	var now time.Time
	if err := transaction.QueryRow(queryContext, `SELECT clock_timestamp()`).Scan(&now); err != nil {
		return MessageReactionsSummary{}, fmt.Errorf("read reaction server time: %w", err)
	}
	now = now.UTC()
	if err := enforceActorReactionRate(queryContext, transaction, access, now); err != nil {
		return MessageReactionsSummary{}, err
	}
	target, err := loadMessageForUpdate(
		queryContext, transaction, access.TenantID, conversationID, messageID,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return MessageReactionsSummary{}, ErrMessageNotFound
	}
	if err != nil {
		return MessageReactionsSummary{}, safeMessageStoreError("load reaction message", err)
	}
	if target.State != MessageStateActive {
		return MessageReactionsSummary{}, ErrMessageDeleted
	}
	current, err := lockViewerReactions(
		queryContext, transaction, access.TenantID, messageID, access.ActorID,
	)
	if err != nil {
		return MessageReactionsSummary{}, err
	}
	changed := false
	var applied *int
	switch input.Operation {
	case ReactionOperationAdd:
		value := min(input.Taps, maximumReactionTaps-current.total())
		if value < 0 {
			value = 0
		}
		applied = &value
		if value > 0 {
			if err := addReactionTaps(
				queryContext, transaction, access, conversationID, messageID,
				input.ReactionKey, value, now,
			); err != nil {
				return MessageReactionsSummary{}, err
			}
			changed = true
		}
	case ReactionOperationClear:
		cleared, err := clearViewerReactions(
			queryContext, transaction, access, messageID, now,
		)
		if err != nil {
			return MessageReactionsSummary{}, err
		}
		changed = cleared > 0
	default:
		return MessageReactionsSummary{}, ErrInvalidInput
	}
	if err := insertReactionMutation(
		queryContext, transaction, access, conversationID, messageID, input, fingerprint[:], now,
	); err != nil {
		return MessageReactionsSummary{}, err
	}
	if changed {
		// The shared watermark moves so GET /changes delivers the message;
		// list order, the message version and unread state stay put (D10).
		changeSeq, err := advanceConversationActivity(
			queryContext, transaction, access.TenantID, conversationID, nil,
		)
		if err != nil {
			return MessageReactionsSummary{}, err
		}
		if _, err := transaction.Exec(
			queryContext,
			`UPDATE tutorhub.messages
SET change_seq = $4
WHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`,
			access.TenantID, conversationID, messageID, changeSeq,
		); err != nil {
			return MessageReactionsSummary{}, safeMessageStoreError("advance reaction message change", err)
		}
	}
	summary, err := loadMessageReactionSummary(
		queryContext, transaction, access.TenantID, conversationID, access.ActorID, messageID,
	)
	if err != nil {
		return MessageReactionsSummary{}, err
	}
	summary.AppliedTaps = applied
	if err := transaction.Commit(queryContext); err != nil {
		return MessageReactionsSummary{}, fmt.Errorf("commit reaction mutation: %w", err)
	}
	return summary, nil
}

// replayReactionMutation answers an exact retry with the current summary.
// The same client_mutation_id for another payload, message or conversation
// is a conflict; a retry after the message was recalled is message_deleted.
func replayReactionMutation(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID, clientMutationID uuid.UUID,
	fingerprint []byte,
) (MessageReactionsSummary, bool, error) {
	var storedConversationID, storedMessageID uuid.UUID
	var storedFingerprint []byte
	if err := transaction.QueryRow(
		ctx,
		`SELECT conversation_id, message_id, request_fingerprint
FROM tutorhub.message_reaction_mutations
WHERE tenant_id = $1 AND actor_user_id = $2 AND client_mutation_id = $3`,
		access.TenantID, access.ActorID, clientMutationID,
	).Scan(&storedConversationID, &storedMessageID, &storedFingerprint); errors.Is(err, pgx.ErrNoRows) {
		return MessageReactionsSummary{}, false, nil
	} else if err != nil {
		return MessageReactionsSummary{}, false, fmt.Errorf("load reaction mutation ledger: %w", err)
	}
	if storedConversationID != conversationID || storedMessageID != messageID ||
		subtle.ConstantTimeCompare(storedFingerprint, fingerprint) != 1 {
		return MessageReactionsSummary{}, false, ErrReactionIdempotencyConflict
	}
	var state MessageState
	if err := transaction.QueryRow(
		ctx,
		`SELECT state
FROM tutorhub.messages
WHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`,
		access.TenantID, conversationID, messageID,
	).Scan(&state); errors.Is(err, pgx.ErrNoRows) {
		return MessageReactionsSummary{}, false, ErrMessageNotFound
	} else if err != nil {
		return MessageReactionsSummary{}, false, fmt.Errorf("resolve replayed reaction message: %w", err)
	}
	if state != MessageStateActive {
		return MessageReactionsSummary{}, false, ErrMessageDeleted
	}
	summary, err := loadMessageReactionSummary(
		ctx, transaction, access.TenantID, conversationID, access.ActorID, messageID,
	)
	if err != nil {
		return MessageReactionsSummary{}, false, err
	}
	return summary, true, nil
}

// enforceActorReactionRate counts the actor's ledger rows of the last minute
// (message_reaction_mutations_rate_idx); the client batches taps for 300 ms.
func enforceActorReactionRate(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	now time.Time,
) error {
	var used int64
	var oldest sql.NullTime
	if err := transaction.QueryRow(
		ctx,
		`SELECT count(*), min(created_at)
FROM (
    SELECT created_at
    FROM tutorhub.message_reaction_mutations
    WHERE tenant_id = $1
      AND actor_user_id = $2
      AND created_at >= $3
    ORDER BY created_at DESC
    LIMIT $4
) AS recent_reactions`,
		access.TenantID,
		access.ActorID,
		now.Add(-actorReactionRateWindow),
		reactionMutationRateLimit,
	).Scan(&used, &oldest); err != nil {
		return fmt.Errorf("inspect actor reaction rate: %w", err)
	}
	if used < reactionMutationRateLimit {
		return nil
	}
	// The window admits a new mutation once the oldest of the newest
	// `limit` mutations leaves it.
	retryAfter := actorReactionRateWindow
	if oldest.Valid {
		retryAfter = oldest.Time.Add(actorReactionRateWindow).Sub(now)
		if retryAfter < time.Second {
			retryAfter = time.Second
		}
	}
	return &featurecontrol.QuotaExceededError{
		Quota:      actorReactionRateQuota,
		Limit:      reactionMutationRateLimit,
		Used:       used,
		ResetAt:    now.Add(retryAfter),
		RetryAfter: retryAfter,
	}
}

// lockViewerReactions row-locks the actor's reaction rows of one message
// (message_reactions has updatable columns, so FOR UPDATE is permitted).
func lockViewerReactions(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, messageID, actorID uuid.UUID,
) (ReactionCounts, error) {
	rows, err := transaction.Query(
		ctx,
		`SELECT reaction_key, tap_count
FROM tutorhub.message_reactions
WHERE tenant_id = $1 AND message_id = $2 AND user_id = $3
ORDER BY reaction_key
FOR UPDATE`,
		tenantID, messageID, actorID,
	)
	if err != nil {
		return nil, fmt.Errorf("lock viewer reactions: %w", err)
	}
	defer rows.Close()
	counts := ReactionCounts{}
	for rows.Next() {
		var key ReactionKey
		var taps int
		if err := rows.Scan(&key, &taps); err != nil {
			return nil, safeMessageStoreError("scan viewer reaction", err)
		}
		if taps > 0 {
			counts[key] = taps
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate viewer reactions: %w", err)
	}
	return counts, nil
}

// addReactionTaps adds taps to one key. A key that was cleared (tap_count 0)
// starts a fresh reaction; times never move backwards.
func addReactionTaps(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	key ReactionKey,
	taps int,
	now time.Time,
) error {
	if _, err := transaction.Exec(
		ctx,
		`INSERT INTO tutorhub.message_reactions AS reaction (
    tenant_id, conversation_id, message_id, user_id, reaction_key,
    tap_count, first_reacted_at, last_tapped_at, updated_at
)
VALUES ($1, $2, $3, $4, $5, $6::smallint, $7, $7, $7)
ON CONFLICT (tenant_id, message_id, user_id, reaction_key)
DO UPDATE SET
    tap_count = reaction.tap_count + EXCLUDED.tap_count,
    first_reacted_at = CASE
        WHEN reaction.tap_count = 0
            THEN greatest(EXCLUDED.first_reacted_at, reaction.updated_at)
        ELSE reaction.first_reacted_at
    END,
    last_tapped_at = greatest(EXCLUDED.last_tapped_at, reaction.updated_at),
    updated_at = greatest(EXCLUDED.updated_at, reaction.updated_at)`,
		access.TenantID, conversationID, messageID, access.ActorID, string(key), taps, now,
	); err != nil {
		return safeMessageStoreError("add reaction taps", err)
	}
	return nil
}

// clearViewerReactions takes back every reaction of the actor (Zalo ✕) by
// zeroing tap_count; the runtime role has no DELETE.
func clearViewerReactions(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	messageID uuid.UUID,
	now time.Time,
) (int64, error) {
	tag, err := transaction.Exec(
		ctx,
		`UPDATE tutorhub.message_reactions
SET tap_count = 0,
    updated_at = greatest(updated_at, $4)
WHERE tenant_id = $1
  AND message_id = $2
  AND user_id = $3
  AND tap_count > 0`,
		access.TenantID, messageID, access.ActorID, now,
	)
	if err != nil {
		return 0, safeMessageStoreError("clear viewer reactions", err)
	}
	return tag.RowsAffected(), nil
}

func insertReactionMutation(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input ReactionMutationInput,
	fingerprint []byte,
	now time.Time,
) error {
	var key sql.NullString
	var taps sql.NullInt16
	if input.Operation == ReactionOperationAdd {
		key = sql.NullString{String: string(input.ReactionKey), Valid: true}
		taps = sql.NullInt16{Int16: int16(input.Taps), Valid: true}
	}
	if _, err := transaction.Exec(
		ctx,
		`INSERT INTO tutorhub.message_reaction_mutations (
    tenant_id, actor_user_id, client_mutation_id, conversation_id, message_id,
    operation, reaction_key, taps, request_fingerprint, created_at
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
		access.TenantID, access.ActorID, input.ClientMutationID, conversationID, messageID,
		string(input.Operation), key, taps, fingerprint, now,
	); err != nil {
		return safeMessageStoreError("record reaction mutation", err)
	}
	return nil
}

// queryReactionSummaries aggregates the reactions of messageIDs for one
// reader in a single indexed query (message_reactions_message_idx).
func queryReactionSummaries(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, viewerID uuid.UUID,
	messageIDs []uuid.UUID,
) (map[uuid.UUID]*MessageReactionsSummary, error) {
	summaries := make(map[uuid.UUID]*MessageReactionsSummary, len(messageIDs))
	if len(messageIDs) == 0 {
		return summaries, nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT
    reaction.message_id,
    reaction.reaction_key,
    sum(reaction.tap_count)::int,
    COALESCE(sum(reaction.tap_count) FILTER (WHERE reaction.user_id = $4), 0)::int,
    max(reaction.last_tapped_at) FILTER (WHERE reaction.user_id = $4)
FROM tutorhub.message_reactions AS reaction
WHERE reaction.tenant_id = $1
  AND reaction.conversation_id = $2
  AND reaction.message_id = ANY($3::uuid[])
  AND reaction.tap_count > 0
GROUP BY reaction.message_id, reaction.reaction_key`,
		tenantID, conversationID, messageIDs, viewerID,
	)
	if err != nil {
		return nil, fmt.Errorf("query message reactions: %w", err)
	}
	defer rows.Close()
	lastTaps := make(map[uuid.UUID]map[ReactionKey]int64, len(messageIDs))
	for rows.Next() {
		var messageID uuid.UUID
		var key ReactionKey
		var total, mine int
		var mineLast sql.NullTime
		if err := rows.Scan(&messageID, &key, &total, &mine, &mineLast); err != nil {
			return nil, safeMessageStoreError("scan message reactions", err)
		}
		if !ValidReactionKey(key) || total <= 0 {
			continue
		}
		summary := summaries[messageID]
		if summary == nil {
			summary = &MessageReactionsSummary{
				Counts: ReactionCounts{}, Mine: ViewerReactions{Counts: ReactionCounts{}},
			}
			summaries[messageID] = summary
		}
		summary.Counts[key] = total
		summary.Total += total
		if mine > 0 {
			summary.Mine.Counts[key] = mine
			if mineLast.Valid {
				if lastTaps[messageID] == nil {
					lastTaps[messageID] = map[ReactionKey]int64{}
				}
				lastTaps[messageID][key] = mineLast.Time.UnixMicro()
			}
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate message reactions: %w", err)
	}
	for messageID, candidates := range lastTaps {
		summaries[messageID].Mine.Last = lastViewerReaction(candidates)
	}
	return summaries, nil
}

// loadMessageReactions attaches reactions to the active messages of one
// page; a message without any reaction (and every tombstone) carries none.
func loadMessageReactions(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, viewerID uuid.UUID,
	items []Message,
) error {
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		items[index].Reactions = nil
		if items[index].State == MessageStateActive {
			ids = append(ids, items[index].ID)
		}
	}
	summaries, err := queryReactionSummaries(
		ctx, transaction, tenantID, conversationID, viewerID, ids,
	)
	if err != nil {
		return err
	}
	for index := range items {
		if items[index].State != MessageStateActive {
			continue
		}
		if summary, ok := summaries[items[index].ID]; ok && summary.Total > 0 {
			copied := *summary
			items[index].Reactions = &copied
		}
	}
	return nil
}

// loadMessageReactionSummary returns the summary of one message, including
// an empty one (total 0) after the last reaction was removed.
func loadMessageReactionSummary(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, viewerID, messageID uuid.UUID,
) (MessageReactionsSummary, error) {
	summaries, err := queryReactionSummaries(
		ctx, transaction, tenantID, conversationID, viewerID, []uuid.UUID{messageID},
	)
	if err != nil {
		return MessageReactionsSummary{}, err
	}
	if summary, ok := summaries[messageID]; ok {
		return *summary, nil
	}
	return MessageReactionsSummary{
		Counts: ReactionCounts{}, Mine: ViewerReactions{Counts: ReactionCounts{}},
	}, nil
}

// ListMessageReactions pages who reacted to an active message: the viewer
// separately (first page), then others by (total DESC, last tap DESC,
// user_id ASC). Former members are listed without identity (ADR-0040).
func (repository *PostgresRepository) ListMessageReactions(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input ListReactionsInput,
	cursor *reactionCursor,
) (reactionListResult, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return reactionListResult{}, fmt.Errorf("begin message reaction list: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(
		queryContext, transaction, access, conversationID,
	)
	if err != nil {
		return reactionListResult{}, err
	}
	var state MessageState
	if err := transaction.QueryRow(
		queryContext,
		`SELECT state
FROM tutorhub.messages
WHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`,
		access.TenantID, conversationID, messageID,
	).Scan(&state); errors.Is(err, pgx.ErrNoRows) {
		return reactionListResult{}, ErrMessageNotFound
	} else if err != nil {
		return reactionListResult{}, fmt.Errorf("resolve reaction list message: %w", err)
	}
	// A recalled or moderated message keeps no visible reactions.
	if state != MessageStateActive {
		return reactionListResult{}, ErrMessageNotFound
	}
	var filter sql.NullString
	if input.ReactionKey != nil {
		filter = sql.NullString{String: string(*input.ReactionKey), Valid: true}
	}
	result := reactionListResult{Items: []MessageReactor{}}
	if cursor == nil {
		viewer, err := loadViewerReactor(
			queryContext, transaction, access, messageID, filter,
		)
		if err != nil {
			return reactionListResult{}, err
		}
		result.Viewer = viewer
	}
	var boundaryTotal sql.NullInt32
	var boundaryTapped sql.NullTime
	skip := 0
	if cursor != nil {
		boundaryTotal = sql.NullInt32{Int32: int32(cursor.Total), Valid: true}
		boundaryTapped = sql.NullTime{Time: time.UnixMicro(cursor.LastTapped).UTC(), Valid: true}
		skip = cursor.Skip
	}
	rows, err := transaction.Query(
		queryContext,
		`WITH people AS (
    SELECT
        reaction.user_id,
        sum(reaction.tap_count)::int AS total,
        max(reaction.last_tapped_at) AS last_tapped_at
    FROM tutorhub.message_reactions AS reaction
    WHERE reaction.tenant_id = $1
      AND reaction.message_id = $2
      AND reaction.tap_count > 0
      AND ($3::text IS NULL OR reaction.reaction_key = $3::text)
      AND reaction.user_id <> $4
    GROUP BY reaction.user_id
)
SELECT
    people.user_id,
    people.total,
    people.last_tapped_at,
    COALESCE(member.status = 'active' AND tutor.status = 'active', false),
    tutor.display_name
FROM people
LEFT JOIN tutorhub.memberships AS member
  ON member.tenant_id = $1
 AND member.user_id = people.user_id
LEFT JOIN tutorhub.users AS tutor
  ON tutor.id = people.user_id
WHERE $5::int IS NULL
   OR people.total < $5::int
   OR (people.total = $5::int AND people.last_tapped_at <= $6::timestamptz)
ORDER BY people.total DESC, people.last_tapped_at DESC, people.user_id ASC
OFFSET $7
LIMIT $8`,
		access.TenantID, messageID, filter, access.ActorID,
		boundaryTotal, boundaryTapped, skip, input.Limit+1,
	)
	if err != nil {
		return reactionListResult{}, fmt.Errorf("query message reactors: %w", err)
	}
	type reactorRow struct {
		userID      uuid.UUID
		total       int
		lastTapped  time.Time
		active      bool
		displayName sql.NullString
	}
	people := make([]reactorRow, 0, input.Limit+1)
	for rows.Next() {
		var row reactorRow
		if err := rows.Scan(
			&row.userID, &row.total, &row.lastTapped, &row.active, &row.displayName,
		); err != nil {
			rows.Close()
			return reactionListResult{}, safeMessageStoreError("scan message reactor", err)
		}
		people = append(people, row)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return reactionListResult{}, fmt.Errorf("iterate message reactors: %w", err)
	}
	if len(people) > input.Limit {
		people = people[:input.Limit]
		result.HasMore = true
	}
	userIDs := make([]uuid.UUID, 0, len(people))
	for _, person := range people {
		userIDs = append(userIDs, person.userID)
	}
	counts, err := loadReactorCounts(
		queryContext, transaction, access.TenantID, messageID, userIDs, filter,
	)
	if err != nil {
		return reactionListResult{}, err
	}
	for _, person := range people {
		reactor := MessageReactor{
			ActiveMember: person.active && person.displayName.Valid,
			Total:        person.total,
			Counts:       counts[person.userID],
		}
		if reactor.Counts == nil {
			reactor.Counts = ReactionCounts{}
		}
		if reactor.ActiveMember {
			userID := person.userID
			name := person.displayName.String
			reactor.UserID, reactor.DisplayName = &userID, &name
		}
		result.Items = append(result.Items, reactor)
	}
	if result.HasMore && len(people) > 0 {
		last := people[len(people)-1]
		next := reactionCursor{Total: last.total, LastTapped: last.lastTapped.UnixMicro()}
		for _, person := range people {
			if person.total == next.Total && person.lastTapped.UnixMicro() == next.LastTapped {
				next.Skip++
			}
		}
		if cursor != nil && cursor.Total == next.Total && cursor.LastTapped == next.LastTapped {
			next.Skip += cursor.Skip
		}
		result.Next = next
	}
	if err := applyReactorAvatars(queryContext, transaction, access.TenantID, &result); err != nil {
		return reactionListResult{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return reactionListResult{}, fmt.Errorf("commit message reaction list: %w", err)
	}
	return result, nil
}

// loadViewerReactor returns the viewer's own row (pinned first as "You")
// when the viewer has taps matching the filter.
func loadViewerReactor(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	messageID uuid.UUID,
	filter sql.NullString,
) (*MessageReactor, error) {
	counts, err := loadReactorCounts(
		ctx, transaction, access.TenantID, messageID, []uuid.UUID{access.ActorID}, filter,
	)
	if err != nil {
		return nil, err
	}
	mine := counts[access.ActorID]
	if mine.total() == 0 {
		return nil, nil
	}
	var name string
	if err := transaction.QueryRow(
		ctx,
		`SELECT display_name FROM tutorhub.users WHERE id = $1`,
		access.ActorID,
	).Scan(&name); err != nil {
		return nil, fmt.Errorf("resolve viewer reactor name: %w", err)
	}
	userID := access.ActorID
	return &MessageReactor{
		ActiveMember: true,
		UserID:       &userID,
		DisplayName:  &name,
		Total:        mine.total(),
		Counts:       mine,
	}, nil
}

func loadReactorCounts(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, messageID uuid.UUID,
	userIDs []uuid.UUID,
	filter sql.NullString,
) (map[uuid.UUID]ReactionCounts, error) {
	counts := make(map[uuid.UUID]ReactionCounts, len(userIDs))
	if len(userIDs) == 0 {
		return counts, nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT user_id, reaction_key, tap_count
FROM tutorhub.message_reactions
WHERE tenant_id = $1
  AND message_id = $2
  AND user_id = ANY($3::uuid[])
  AND tap_count > 0
  AND ($4::text IS NULL OR reaction_key = $4::text)`,
		tenantID, messageID, userIDs, filter,
	)
	if err != nil {
		return nil, fmt.Errorf("query reactor counts: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var userID uuid.UUID
		var key ReactionKey
		var taps int
		if err := rows.Scan(&userID, &key, &taps); err != nil {
			return nil, safeMessageStoreError("scan reactor count", err)
		}
		if !ValidReactionKey(key) || taps <= 0 {
			continue
		}
		if counts[userID] == nil {
			counts[userID] = ReactionCounts{}
		}
		counts[userID][key] = taps
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate reactor counts: %w", err)
	}
	return counts, nil
}
