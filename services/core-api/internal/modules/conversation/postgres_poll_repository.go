package conversation

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-SYNC-03 (ADR-0048 v2 §4, D2–D8): server polls backed by
// tutorhub.message_polls, the insert-only tutorhub.message_poll_options and
// tutorhub.message_poll_votes. Poll actions never write audit or outbox
// payloads (P4-08 message boundary), never bump unread counts,
// conversations.updated_at or messages.version, and errors never carry a
// question, a label or a choice.

// preparePollEmbed validates a new poll inside the send transaction, after
// authorizeMessageWrite locked the source rows and the conversation.
func (repository *PostgresRepository) preparePollEmbed(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID uuid.UUID,
	poll PollEmbedInput,
	now time.Time,
) error {
	kind, err := loadConversationKind(ctx, transaction, access.TenantID, conversationID)
	if err != nil {
		return err
	}
	// D4: polls are a class/room feature; direct chats have none.
	if kind != KindClass && kind != KindRoom {
		return ErrPollForbidden
	}
	if poll.ClosesAt != nil &&
		(poll.ClosesAt.Before(now.Add(minimumPollDeadline)) ||
			poll.ClosesAt.After(now.Add(maximumPollDeadline))) {
		return ErrInvalidInput
	}
	if !poll.PinOnCreate {
		return nil
	}
	// pin_on_create needs can_pin_messages and a free slot, both read under
	// the conversation row lock.
	if err := repository.requirePinAuthority(
		ctx, transaction, access, conversationID, kind,
	); err != nil {
		return err
	}
	return requirePinCapacity(ctx, transaction, access.TenantID, conversationID)
}

// insertMessagePoll stores the poll and its options 0..n-1 after the
// message and its poll embed row.
func insertMessagePoll(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	poll PollEmbedInput,
	now time.Time,
) error {
	if _, err := transaction.Exec(
		ctx,
		`INSERT INTO tutorhub.message_polls (
    tenant_id, conversation_id, message_id, created_by_user_id, question,
    allow_multiple, voter_visibility, hide_results_until_voted,
    allow_member_options, closes_at, state, created_at, updated_at
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'open', $11, $11)`,
		access.TenantID, conversationID, messageID, access.ActorID, poll.Question,
		poll.AllowMultiple, string(poll.VoterVisibility), poll.HideResultsUntilVoted,
		poll.AllowMemberOptions, poll.ClosesAt, now,
	); err != nil {
		return safeMessageStoreError("insert message poll", err)
	}
	keys := make([]string, 0, len(poll.Options))
	for _, label := range poll.Options {
		keys = append(keys, pollLabelKey(label))
	}
	if _, err := transaction.Exec(
		ctx,
		`INSERT INTO tutorhub.message_poll_options (
    tenant_id, message_id, option_index, label, label_key, added_by_user_id, created_at
)
SELECT $1, $2, (choice.position - 1)::smallint, choice.label, choice.label_key, $3, $4
FROM unnest($5::text[], $6::text[]) WITH ORDINALITY AS choice(label, label_key, position)`,
		access.TenantID, messageID, access.ActorID, now, poll.Options, keys,
	); err != nil {
		return safeMessageStoreError("insert message poll options", err)
	}
	return nil
}

// closeRecalledPoll closes the open poll of a message that is being
// recalled or moderated (close_reason message_recalled).
func closeRecalledPoll(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	now time.Time,
) error {
	if _, err := transaction.Exec(
		ctx,
		`UPDATE tutorhub.message_polls
SET state = 'closed',
    closed_at = greatest($5, created_at),
    closed_by_user_id = $4,
    close_reason = 'message_recalled',
    updated_at = greatest($5, updated_at)
WHERE tenant_id = $1
  AND conversation_id = $2
  AND message_id = $3
  AND state = 'open'`,
		access.TenantID, conversationID, messageID, access.ActorID, now,
	); err != nil {
		return safeMessageStoreError("close recalled poll", err)
	}
	return nil
}

func loadConversationKind(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID uuid.UUID,
) (Kind, error) {
	var kind Kind
	if err := transaction.QueryRow(
		ctx,
		`SELECT kind FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2`,
		tenantID, conversationID,
	).Scan(&kind); errors.Is(err, pgx.ErrNoRows) {
		return "", ErrNotFound
	} else if err != nil {
		return "", fmt.Errorf("load poll conversation kind: %w", err)
	}
	return kind, nil
}

// beginMessageActionMutation is the shared prefix of every poll and pin
// mutation: read access, the conversations feature, then the write gate
// (enforcePosting) or the react gate (D7), which lock the P4-08 source rows
// before the conversation row; then the server clock and the message row
// lock. Only an active message passes.
func (repository *PostgresRepository) beginMessageActionMutation(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	enforcePosting bool,
) (AccessContext, time.Time, error) {
	access, err := repository.authorizeMessageRead(ctx, transaction, access, conversationID)
	if err != nil {
		return AccessContext{}, time.Time{}, err
	}
	if err := repository.controls.RequireFeature(
		ctx, transaction, access.TenantID, featurecontrol.FeatureConversations,
	); err != nil {
		return AccessContext{}, time.Time{}, err
	}
	if enforcePosting {
		access, err = repository.authorizeMessageWrite(ctx, transaction, access, conversationID)
	} else {
		access, err = repository.authorizeMessageReact(ctx, transaction, access, conversationID)
	}
	if err != nil {
		return AccessContext{}, time.Time{}, err
	}
	var now time.Time
	if err := transaction.QueryRow(ctx, `SELECT clock_timestamp()`).Scan(&now); err != nil {
		return AccessContext{}, time.Time{}, fmt.Errorf("read message action server time: %w", err)
	}
	target, err := loadMessageForUpdate(ctx, transaction, access.TenantID, conversationID, messageID)
	if errors.Is(err, pgx.ErrNoRows) {
		return AccessContext{}, time.Time{}, ErrMessageNotFound
	}
	if err != nil {
		return AccessContext{}, time.Time{}, safeMessageStoreError("load message action target", err)
	}
	if target.State != MessageStateActive {
		return AccessContext{}, time.Time{}, ErrMessageDeleted
	}
	return access, now.UTC(), nil
}

// markMessageChanged moves the shared watermark so GET /changes delivers
// the message; list order, the message version and unread state stay put.
func markMessageChanged(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, messageID uuid.UUID,
) error {
	changeSeq, err := advanceConversationActivity(ctx, transaction, tenantID, conversationID, nil)
	if err != nil {
		return err
	}
	if _, err := transaction.Exec(
		ctx,
		`UPDATE tutorhub.messages
SET change_seq = $4
WHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`,
		tenantID, conversationID, messageID, changeSeq,
	); err != nil {
		return safeMessageStoreError("advance message action change", err)
	}
	return nil
}

type lockedPoll struct {
	creatorID          uuid.UUID
	allowMultiple      bool
	allowMemberOptions bool
	state              PollState
	expired            bool
}

func (poll lockedPoll) closed() bool {
	return poll.state == PollStateClosed || poll.expired
}

// lockMessagePoll row-locks the poll (message_polls has updatable columns,
// so FOR UPDATE is permitted); option inserts and votes serialize on it.
func lockMessagePoll(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, messageID uuid.UUID,
	now time.Time,
) (lockedPoll, error) {
	var poll lockedPoll
	if err := transaction.QueryRow(
		ctx,
		`SELECT created_by_user_id, allow_multiple, allow_member_options, state,
    COALESCE(closes_at <= $4, false)
FROM tutorhub.message_polls
WHERE tenant_id = $1 AND conversation_id = $2 AND message_id = $3
FOR UPDATE`,
		tenantID, conversationID, messageID, now,
	).Scan(
		&poll.creatorID, &poll.allowMultiple, &poll.allowMemberOptions, &poll.state, &poll.expired,
	); errors.Is(err, pgx.ErrNoRows) {
		return lockedPoll{}, ErrMessageNotAPoll
	} else if err != nil {
		return lockedPoll{}, safeMessageStoreError("lock message poll", err)
	}
	return poll, nil
}

// VotePoll replaces the viewer's choices under the poll row lock taken
// after authorizeMessageReact (D7: allowed while room posting is paused).
func (repository *PostgresRepository) VotePoll(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input PollVoteInput,
) (PollEmbed, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return PollEmbed{}, fmt.Errorf("begin poll vote: %w", err)
	}
	defer rollback(transaction)
	access, now, err := repository.beginMessageActionMutation(
		queryContext, transaction, access, conversationID, messageID, false,
	)
	if err != nil {
		return PollEmbed{}, err
	}
	poll, err := lockMessagePoll(queryContext, transaction, access.TenantID, conversationID, messageID, now)
	if err != nil {
		return PollEmbed{}, err
	}
	if poll.closed() {
		return PollEmbed{}, ErrPollClosed
	}
	if !poll.allowMultiple && len(input.OptionIndexes) > 1 {
		return PollEmbed{}, ErrInvalidInput
	}
	var optionCount int
	if err := transaction.QueryRow(
		queryContext,
		`SELECT count(*)::int
FROM tutorhub.message_poll_options
WHERE tenant_id = $1 AND message_id = $2`,
		access.TenantID, messageID,
	).Scan(&optionCount); err != nil {
		return PollEmbed{}, fmt.Errorf("count poll options: %w", err)
	}
	choices := make([]int16, 0, len(input.OptionIndexes))
	for _, index := range input.OptionIndexes {
		if index < 0 || index >= optionCount {
			return PollEmbed{}, ErrInvalidInput
		}
		choices = append(choices, int16(index))
	}
	var stored []int16
	voted := true
	if err := transaction.QueryRow(
		queryContext,
		`SELECT option_indexes
FROM tutorhub.message_poll_votes
WHERE tenant_id = $1 AND message_id = $2 AND voter_user_id = $3`,
		access.TenantID, messageID, access.ActorID,
	).Scan(&stored); errors.Is(err, pgx.ErrNoRows) {
		voted = false
	} else if err != nil {
		return PollEmbed{}, safeMessageStoreError("load viewer poll vote", err)
	}
	// A retraction without a vote and a repeated choice change nothing.
	if !slices.Equal(stored, choices) && (voted || len(choices) > 0) {
		if _, err := transaction.Exec(
			queryContext,
			`INSERT INTO tutorhub.message_poll_votes AS vote (
    tenant_id, conversation_id, message_id, voter_user_id, option_indexes,
    first_voted_at, updated_at
)
VALUES ($1, $2, $3, $4, $5::smallint[], $6, $6)
ON CONFLICT (tenant_id, message_id, voter_user_id)
DO UPDATE SET
    option_indexes = EXCLUDED.option_indexes,
    updated_at = greatest(EXCLUDED.updated_at, vote.updated_at)`,
			access.TenantID, conversationID, messageID, access.ActorID, choices, now,
		); err != nil {
			return PollEmbed{}, safeMessageStoreError("record poll vote", err)
		}
		if err := markMessageChanged(
			queryContext, transaction, access.TenantID, conversationID, messageID,
		); err != nil {
			return PollEmbed{}, err
		}
	}
	embed, err := repository.projectMessagePoll(queryContext, transaction, access, conversationID, messageID)
	if err != nil {
		return PollEmbed{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return PollEmbed{}, fmt.Errorf("commit poll vote: %w", err)
	}
	return embed, nil
}

// AddPollOption appends one option under the poll row lock taken after
// authorizeMessageWrite. The same actor adding the same folded label again
// is an idempotent replay.
func (repository *PostgresRepository) AddPollOption(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input AddPollOptionInput,
) (PollEmbed, error) {
	if input.Label == "" || input.labelKey == "" {
		return PollEmbed{}, ErrInvalidInput
	}
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return PollEmbed{}, fmt.Errorf("begin poll option: %w", err)
	}
	defer rollback(transaction)
	access, now, err := repository.beginMessageActionMutation(
		queryContext, transaction, access, conversationID, messageID, true,
	)
	if err != nil {
		return PollEmbed{}, err
	}
	poll, err := lockMessagePoll(queryContext, transaction, access.TenantID, conversationID, messageID, now)
	if err != nil {
		return PollEmbed{}, err
	}
	rows, err := transaction.Query(
		queryContext,
		`SELECT option_index, label_key, added_by_user_id
FROM tutorhub.message_poll_options
WHERE tenant_id = $1 AND message_id = $2
ORDER BY option_index`,
		access.TenantID, messageID,
	)
	if err != nil {
		return PollEmbed{}, fmt.Errorf("query poll options: %w", err)
	}
	nextIndex, optionCount := 0, 0
	var match *uuid.UUID
	for rows.Next() {
		var index int16
		var key string
		var addedBy uuid.UUID
		if err := rows.Scan(&index, &key, &addedBy); err != nil {
			rows.Close()
			return PollEmbed{}, safeMessageStoreError("scan poll option", err)
		}
		optionCount++
		nextIndex = max(nextIndex, int(index)+1)
		if key == input.labelKey {
			author := addedBy
			match = &author
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return PollEmbed{}, fmt.Errorf("iterate poll options: %w", err)
	}
	if match != nil && *match == access.ActorID {
		embed, err := repository.projectMessagePoll(queryContext, transaction, access, conversationID, messageID)
		if err != nil {
			return PollEmbed{}, err
		}
		if err := transaction.Commit(queryContext); err != nil {
			return PollEmbed{}, fmt.Errorf("commit poll option replay: %w", err)
		}
		return embed, nil
	}
	if poll.closed() {
		return PollEmbed{}, ErrPollClosed
	}
	if !poll.allowMemberOptions && poll.creatorID != access.ActorID {
		moderator, err := repository.messageModerationAuthority(
			queryContext, transaction, access, conversationID,
		)
		if err != nil {
			return PollEmbed{}, err
		}
		if !moderator {
			return PollEmbed{}, ErrPollOptionsLocked
		}
	}
	if match != nil {
		return PollEmbed{}, ErrPollOptionDuplicate
	}
	if optionCount >= MaximumPollOptions || nextIndex >= MaximumPollOptions {
		return PollEmbed{}, ErrPollOptionLimitReached
	}
	if _, err := transaction.Exec(
		queryContext,
		`INSERT INTO tutorhub.message_poll_options (
    tenant_id, message_id, option_index, label, label_key, added_by_user_id, created_at
)
VALUES ($1, $2, $3::smallint, $4, $5, $6, $7)`,
		access.TenantID, messageID, nextIndex, input.Label, input.labelKey, access.ActorID, now,
	); err != nil {
		return PollEmbed{}, safeMessageStoreError("insert poll option", err)
	}
	if err := markMessageChanged(
		queryContext, transaction, access.TenantID, conversationID, messageID,
	); err != nil {
		return PollEmbed{}, err
	}
	embed, err := repository.projectMessagePoll(queryContext, transaction, access, conversationID, messageID)
	if err != nil {
		return PollEmbed{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return PollEmbed{}, fmt.Errorf("commit poll option: %w", err)
	}
	return embed, nil
}

// ClosePoll closes the poll for good (creator or moderator, D3) under the
// react gate; a closed or expired poll is returned unchanged.
func (repository *PostgresRepository) ClosePoll(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
) (PollEmbed, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return PollEmbed{}, fmt.Errorf("begin poll close: %w", err)
	}
	defer rollback(transaction)
	access, now, err := repository.beginMessageActionMutation(
		queryContext, transaction, access, conversationID, messageID, false,
	)
	if err != nil {
		return PollEmbed{}, err
	}
	poll, err := lockMessagePoll(queryContext, transaction, access.TenantID, conversationID, messageID, now)
	if err != nil {
		return PollEmbed{}, err
	}
	if poll.creatorID != access.ActorID {
		moderator, err := repository.messageModerationAuthority(
			queryContext, transaction, access, conversationID,
		)
		if err != nil {
			return PollEmbed{}, err
		}
		if !moderator {
			return PollEmbed{}, ErrPollCloseForbidden
		}
	}
	if !poll.closed() {
		if _, err := transaction.Exec(
			queryContext,
			`UPDATE tutorhub.message_polls
SET state = 'closed',
    closed_at = greatest($5, created_at),
    closed_by_user_id = $4,
    close_reason = 'manual',
    updated_at = greatest($5, updated_at)
WHERE tenant_id = $1
  AND conversation_id = $2
  AND message_id = $3
  AND state = 'open'`,
			access.TenantID, conversationID, messageID, access.ActorID, now,
		); err != nil {
			return PollEmbed{}, safeMessageStoreError("close message poll", err)
		}
		if err := markMessageChanged(
			queryContext, transaction, access.TenantID, conversationID, messageID,
		); err != nil {
			return PollEmbed{}, err
		}
	}
	embed, err := repository.projectMessagePoll(queryContext, transaction, access, conversationID, messageID)
	if err != nil {
		return PollEmbed{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return PollEmbed{}, fmt.Errorf("commit poll close: %w", err)
	}
	return embed, nil
}

// loadPollViewer resolves the reader's conversation authority exactly as
// GET /conversations/{id} projects it (room posting switch included).
func (repository *PostgresRepository) loadPollViewer(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID uuid.UUID,
) (pollViewer, error) {
	row, err := loadConversationRow(ctx, transaction, access.TenantID, access.ActorID, conversationID)
	if errors.Is(err, pgx.ErrNoRows) {
		return pollViewer{}, ErrNotFound
	}
	if err != nil {
		return pollViewer{}, fmt.Errorf("load poll viewer conversation: %w", err)
	}
	item, err := repository.project(access, row, policy.ActionClassView)
	if err != nil {
		return pollViewer{}, err
	}
	items := []Conversation{item}
	if err := repository.applyRoomChatControls(ctx, transaction, access, items); err != nil {
		return pollViewer{}, err
	}
	return pollViewerFromConversation(access.ActorID, items[0]), nil
}

// projectMessagePoll returns one poll as the reader sees it now.
func (repository *PostgresRepository) projectMessagePoll(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID, messageID uuid.UUID,
) (PollEmbed, error) {
	records, err := loadPollRecords(
		ctx, transaction, access.TenantID, conversationID, access.ActorID, []uuid.UUID{messageID},
	)
	if err != nil {
		return PollEmbed{}, err
	}
	record, ok := records[messageID]
	if !ok {
		return PollEmbed{}, ErrMessageNotAPoll
	}
	viewer, err := repository.loadPollViewer(ctx, transaction, access, conversationID)
	if err != nil {
		return PollEmbed{}, err
	}
	return projectPoll(*record, viewer), nil
}

// loadMessagePolls attaches the reader's poll projection to the active poll
// messages of one page; the reader's authority is resolved only when the
// page holds a poll.
func (repository *PostgresRepository) loadMessagePolls(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID uuid.UUID,
	items []Message,
) error {
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		items[index].Poll = nil
		if items[index].State == MessageStateActive {
			ids = append(ids, items[index].ID)
		}
	}
	records, err := loadPollRecords(
		ctx, transaction, access.TenantID, conversationID, access.ActorID, ids,
	)
	if err != nil || len(records) == 0 {
		return err
	}
	viewer, err := repository.loadPollViewer(ctx, transaction, access, conversationID)
	if err != nil {
		return err
	}
	for index := range items {
		if items[index].State != MessageStateActive {
			continue
		}
		if record, ok := records[items[index].ID]; ok {
			embed := projectPoll(*record, viewer)
			items[index].Poll = &embed
		}
	}
	return nil
}

// loadPollRecords reads polls, options and tallies of messageIDs in three
// indexed queries (primary keys and message_poll_votes_pk).
func loadPollRecords(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, viewerID uuid.UUID,
	messageIDs []uuid.UUID,
) (map[uuid.UUID]*pollRecord, error) {
	records := make(map[uuid.UUID]*pollRecord, len(messageIDs))
	if len(messageIDs) == 0 {
		return records, nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT
    poll.message_id,
    poll.created_by_user_id,
    poll.question,
    poll.allow_multiple,
    poll.voter_visibility,
    poll.hide_results_until_voted,
    poll.allow_member_options,
    poll.closes_at,
    poll.state,
    poll.close_reason,
    poll.created_at,
    COALESCE(poll.closes_at <= clock_timestamp(), false),
    CASE WHEN poll.closes_at IS NOT NULL THEN
        greatest(0, floor(extract(epoch FROM poll.closes_at - clock_timestamp())))::bigint
    END,
    COALESCE(mine.option_indexes, '{}'::smallint[]),
    (
        SELECT count(*)::int
        FROM tutorhub.message_poll_votes AS vote
        WHERE vote.tenant_id = poll.tenant_id
          AND vote.message_id = poll.message_id
          AND cardinality(vote.option_indexes) > 0
    )
FROM tutorhub.message_polls AS poll
LEFT JOIN tutorhub.message_poll_votes AS mine
  ON mine.tenant_id = poll.tenant_id
 AND mine.message_id = poll.message_id
 AND mine.voter_user_id = $4
WHERE poll.tenant_id = $1
  AND poll.conversation_id = $2
  AND poll.message_id = ANY($3::uuid[])`,
		tenantID, conversationID, messageIDs, viewerID,
	)
	if err != nil {
		return nil, fmt.Errorf("query message polls: %w", err)
	}
	for rows.Next() {
		var record pollRecord
		var visibility, state string
		var closesAt sql.NullTime
		var closeReason sql.NullString
		var remaining sql.NullInt64
		var mine []int16
		if err := rows.Scan(
			&record.messageID, &record.creatorID, &record.question, &record.allowMultiple,
			&visibility, &record.hideResultsUntilVoted, &record.allowMemberOptions,
			&closesAt, &state, &closeReason, &record.createdAt, &record.expired,
			&remaining, &mine, &record.voters,
		); err != nil {
			rows.Close()
			return nil, safeMessageStoreError("scan message poll", err)
		}
		record.visibility = PollVoterVisibility(visibility)
		record.state = PollState(state)
		if !ValidPollVoterVisibility(record.visibility) ||
			(record.state != PollStateOpen && record.state != PollStateClosed) {
			continue
		}
		if closesAt.Valid {
			value := closesAt.Time.UTC()
			record.closesAt = &value
		}
		if closeReason.Valid {
			value := PollCloseReason(closeReason.String)
			record.closeReason = &value
		}
		if remaining.Valid {
			value := remaining.Int64
			record.remainingSeconds = &value
		}
		record.mine = make([]int, 0, len(mine))
		for _, index := range mine {
			record.mine = append(record.mine, int(index))
		}
		copied := record
		records[record.messageID] = &copied
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate message polls: %w", err)
	}
	if len(records) == 0 {
		return records, nil
	}
	pollIDs := make([]uuid.UUID, 0, len(records))
	for messageID := range records {
		pollIDs = append(pollIDs, messageID)
	}
	optionRows, err := transaction.Query(
		ctx,
		`SELECT choice.message_id, choice.option_index, choice.label,
    choice.created_at > poll.created_at
FROM tutorhub.message_poll_options AS choice
JOIN tutorhub.message_polls AS poll
  ON poll.tenant_id = choice.tenant_id
 AND poll.message_id = choice.message_id
WHERE choice.tenant_id = $1
  AND choice.message_id = ANY($2::uuid[])
ORDER BY choice.message_id, choice.option_index`,
		tenantID, pollIDs,
	)
	if err != nil {
		return nil, fmt.Errorf("query message poll options: %w", err)
	}
	for optionRows.Next() {
		var messageID uuid.UUID
		var index int16
		var option PollOption
		if err := optionRows.Scan(&messageID, &index, &option.Label, &option.AddedByMember); err != nil {
			optionRows.Close()
			return nil, safeMessageStoreError("scan message poll option", err)
		}
		if record, ok := records[messageID]; ok {
			option.Index = int(index)
			record.options = append(record.options, option)
		}
	}
	optionRows.Close()
	if err := optionRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate message poll options: %w", err)
	}
	for _, record := range records {
		record.counts = make([]int, len(record.options))
	}
	countRows, err := transaction.Query(
		ctx,
		`SELECT vote.message_id, picked.option_index, count(*)::int
FROM tutorhub.message_poll_votes AS vote
CROSS JOIN LATERAL unnest(vote.option_indexes) AS picked(option_index)
WHERE vote.tenant_id = $1
  AND vote.message_id = ANY($2::uuid[])
GROUP BY vote.message_id, picked.option_index`,
		tenantID, pollIDs,
	)
	if err != nil {
		return nil, fmt.Errorf("query message poll tallies: %w", err)
	}
	defer countRows.Close()
	for countRows.Next() {
		var messageID uuid.UUID
		var index int16
		var count int
		if err := countRows.Scan(&messageID, &index, &count); err != nil {
			return nil, safeMessageStoreError("scan message poll tally", err)
		}
		if record, ok := records[messageID]; ok && int(index) >= 0 && int(index) < len(record.counts) {
			record.counts[index] = count
		}
	}
	if err := countRows.Err(); err != nil {
		return nil, fmt.Errorf("iterate message poll tallies: %w", err)
	}
	return records, nil
}

// ListPollVoters pages who voted on an active poll message: the viewer
// separately (first page), then others by (updated_at DESC, voter ASC).
// Former members are listed without identity (ADR-0040).
func (repository *PostgresRepository) ListPollVoters(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input ListPollVotersInput,
	cursor *pollVoterCursor,
) (pollVoterListResult, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return pollVoterListResult{}, fmt.Errorf("begin poll voter list: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(queryContext, transaction, access, conversationID)
	if err != nil {
		return pollVoterListResult{}, err
	}
	var state MessageState
	if err := transaction.QueryRow(
		queryContext,
		`SELECT state
FROM tutorhub.messages
WHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`,
		access.TenantID, conversationID, messageID,
	).Scan(&state); errors.Is(err, pgx.ErrNoRows) {
		return pollVoterListResult{}, ErrMessageNotFound
	} else if err != nil {
		return pollVoterListResult{}, fmt.Errorf("resolve poll voter message: %w", err)
	}
	// A recalled or moderated poll exposes nothing.
	if state != MessageStateActive {
		return pollVoterListResult{}, ErrMessageNotFound
	}
	records, err := loadPollRecords(
		queryContext, transaction, access.TenantID, conversationID, access.ActorID, []uuid.UUID{messageID},
	)
	if err != nil {
		return pollVoterListResult{}, err
	}
	record, ok := records[messageID]
	if !ok {
		return pollVoterListResult{}, ErrMessageNotAPoll
	}
	viewer, err := repository.loadPollViewer(queryContext, transaction, access, conversationID)
	if err != nil {
		return pollVoterListResult{}, err
	}
	if !record.votersVisible(viewer) {
		return pollVoterListResult{}, ErrPollVotersHidden
	}
	var filter sql.NullInt16
	if input.OptionIndex != nil {
		if *input.OptionIndex >= len(record.options) {
			return pollVoterListResult{}, ErrInvalidInput
		}
		filter = sql.NullInt16{Int16: int16(*input.OptionIndex), Valid: true}
	}
	result := pollVoterListResult{Items: []PollVoter{}}
	if cursor == nil && len(record.mine) > 0 &&
		(!filter.Valid || slices.Contains(record.mine, int(filter.Int16))) {
		var votedAt time.Time
		var name string
		if err := transaction.QueryRow(
			queryContext,
			`SELECT vote.updated_at, voter.display_name
FROM tutorhub.message_poll_votes AS vote
JOIN tutorhub.users AS voter ON voter.id = vote.voter_user_id
WHERE vote.tenant_id = $1 AND vote.message_id = $2 AND vote.voter_user_id = $3`,
			access.TenantID, messageID, access.ActorID,
		).Scan(&votedAt, &name); err != nil {
			return pollVoterListResult{}, safeMessageStoreError("load viewer poll voter", err)
		}
		userID := access.ActorID
		result.Viewer = &PollVoter{
			ActiveMember: true, UserID: &userID, DisplayName: &name,
			OptionIndexes: append([]int{}, record.mine...), VotedAt: votedAt.UTC(),
		}
	}
	var boundary sql.NullTime
	skip := 0
	if cursor != nil {
		boundary = sql.NullTime{Time: time.UnixMicro(cursor.VotedAt).UTC(), Valid: true}
		skip = cursor.Skip
	}
	rows, err := transaction.Query(
		queryContext,
		`SELECT
    vote.voter_user_id,
    vote.option_indexes,
    vote.updated_at,
    COALESCE(member.status = 'active' AND voter.status = 'active', false),
    voter.display_name
FROM tutorhub.message_poll_votes AS vote
LEFT JOIN tutorhub.memberships AS member
  ON member.tenant_id = vote.tenant_id
 AND member.user_id = vote.voter_user_id
LEFT JOIN tutorhub.users AS voter
  ON voter.id = vote.voter_user_id
WHERE vote.tenant_id = $1
  AND vote.message_id = $2
  AND cardinality(vote.option_indexes) > 0
  AND ($3::smallint IS NULL OR $3::smallint = ANY(vote.option_indexes))
  AND vote.voter_user_id <> $4
  AND ($5::timestamptz IS NULL OR vote.updated_at <= $5::timestamptz)
ORDER BY vote.updated_at DESC, vote.voter_user_id ASC
OFFSET $6
LIMIT $7`,
		access.TenantID, messageID, filter, access.ActorID, boundary, skip, input.Limit+1,
	)
	if err != nil {
		return pollVoterListResult{}, fmt.Errorf("query poll voters: %w", err)
	}
	type voterRow struct {
		userID      uuid.UUID
		choices     []int16
		votedAt     time.Time
		active      bool
		displayName sql.NullString
	}
	voters := make([]voterRow, 0, input.Limit+1)
	for rows.Next() {
		var row voterRow
		if err := rows.Scan(&row.userID, &row.choices, &row.votedAt, &row.active, &row.displayName); err != nil {
			rows.Close()
			return pollVoterListResult{}, safeMessageStoreError("scan poll voter", err)
		}
		voters = append(voters, row)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return pollVoterListResult{}, fmt.Errorf("iterate poll voters: %w", err)
	}
	if len(voters) > input.Limit {
		voters = voters[:input.Limit]
		result.HasMore = true
	}
	for _, row := range voters {
		voter := PollVoter{
			ActiveMember:  row.active && row.displayName.Valid,
			OptionIndexes: make([]int, 0, len(row.choices)),
			VotedAt:       row.votedAt.UTC(),
		}
		for _, index := range row.choices {
			voter.OptionIndexes = append(voter.OptionIndexes, int(index))
		}
		if voter.ActiveMember {
			userID, name := row.userID, row.displayName.String
			voter.UserID, voter.DisplayName = &userID, &name
		}
		result.Items = append(result.Items, voter)
	}
	if result.HasMore && len(voters) > 0 {
		next := pollVoterCursor{VotedAt: voters[len(voters)-1].votedAt.UnixMicro()}
		for _, row := range voters {
			if row.votedAt.UnixMicro() == next.VotedAt {
				next.Skip++
			}
		}
		if cursor != nil && cursor.VotedAt == next.VotedAt {
			next.Skip += cursor.Skip
		}
		result.Next = next
	}
	if err := applyPollVoterAvatars(queryContext, transaction, access.TenantID, &result); err != nil {
		return pollVoterListResult{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return pollVoterListResult{}, fmt.Errorf("commit poll voter list: %w", err)
	}
	return result, nil
}

// ListPolls pages the polls of active messages newest-first for the board;
// polls the viewer deleted for themselves (MSG-SYNC-04) are left out.
func (repository *PostgresRepository) ListPolls(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ListPollsInput,
	cursor pollListCursor,
) (pollListResult, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return pollListResult{}, fmt.Errorf("begin poll list: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(queryContext, transaction, access, conversationID)
	if err != nil {
		return pollListResult{}, err
	}
	rows, err := transaction.Query(
		queryContext,
		`SELECT
    poll.message_id,
    message.sequence,
    message.author_user_id,
    author.display_name,
    message.created_at
FROM tutorhub.message_polls AS poll
JOIN tutorhub.messages AS message
  ON message.tenant_id = poll.tenant_id
 AND message.conversation_id = poll.conversation_id
 AND message.id = poll.message_id
JOIN tutorhub.users AS author ON author.id = message.author_user_id
WHERE poll.tenant_id = $1
  AND poll.conversation_id = $2
  AND message.state = 'active'
  AND ($3::bigint = 0 OR message.sequence < $3)
  AND `+notHiddenByViewer("message", "$5")+`
ORDER BY message.sequence DESC
LIMIT $4`,
		access.TenantID, conversationID, cursor.BeforeSequence, input.Limit+1, access.ActorID,
	)
	if err != nil {
		return pollListResult{}, fmt.Errorf("query poll list: %w", err)
	}
	items := make([]ConversationPollItem, 0, input.Limit+1)
	for rows.Next() {
		var item ConversationPollItem
		if err := rows.Scan(
			&item.MessageID, &item.Sequence, &item.Author.UserID, &item.Author.DisplayName, &item.CreatedAt,
		); err != nil {
			rows.Close()
			return pollListResult{}, safeMessageStoreError("scan poll list", err)
		}
		items = append(items, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return pollListResult{}, fmt.Errorf("iterate poll list: %w", err)
	}
	result := pollListResult{Items: []ConversationPollItem{}}
	if len(items) > input.Limit {
		items = items[:input.Limit]
		result.HasMore = true
	}
	if len(items) > 0 {
		ids := make([]uuid.UUID, 0, len(items))
		for _, item := range items {
			ids = append(ids, item.MessageID)
		}
		records, err := loadPollRecords(
			queryContext, transaction, access.TenantID, conversationID, access.ActorID, ids,
		)
		if err != nil {
			return pollListResult{}, err
		}
		viewer, err := repository.loadPollViewer(queryContext, transaction, access, conversationID)
		if err != nil {
			return pollListResult{}, err
		}
		for _, item := range items {
			record, ok := records[item.MessageID]
			if !ok {
				continue
			}
			item.CreatedAt = item.CreatedAt.UTC()
			item.Poll = projectPoll(*record, viewer)
			result.Items = append(result.Items, item)
		}
	}
	if err := applyPollListAvatars(queryContext, transaction, access.TenantID, result.Items); err != nil {
		return pollListResult{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return pollListResult{}, fmt.Errorf("commit poll list: %w", err)
	}
	return result, nil
}

// pollExcerpt uses the question as the excerpt of an active poll message.
func pollExcerpt(excerpt, embedKind, question sql.NullString) sql.NullString {
	if embedKind.Valid && EmbedKind(embedKind.String) == EmbedKindPoll && question.Valid {
		return question
	}
	return excerpt
}
