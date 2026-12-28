package conversation

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-04 (ADR-0048 v2 §5): personal marks in
// tutorhub.message_user_marks. Every statement is limited to the
// authenticated viewer (access.ActorID) inside the tenant; marks never
// advance the shared conversation or message watermarks, never write
// audit or outbox payloads (P4-08 message boundary), and storage errors
// are reduced to their SQLSTATE so no message or user ID reaches a log.

// notHiddenByViewer is the NOT EXISTS probe (message_user_marks_hidden_idx)
// that drops messages the viewer deleted for themselves. alias names a
// tutorhub.messages row; viewerParam is the placeholder of the viewer ID.
func notHiddenByViewer(alias, viewerParam string) string {
	return `NOT EXISTS (
    SELECT 1
    FROM tutorhub.message_user_marks AS viewer_mark
    WHERE viewer_mark.tenant_id = ` + alias + `.tenant_id
      AND viewer_mark.user_id = ` + viewerParam + `
      AND viewer_mark.conversation_id = ` + alias + `.conversation_id
      AND viewer_mark.message_id = ` + alias + `.id
      AND viewer_mark.hidden
)`
}

// viewerMarksLockKey serializes one viewer's mark writes in one
// conversation, so (updated_at, message_id) commit in cursor order.
func viewerMarksLockKey(tenantID, userID, conversationID uuid.UUID) string {
	return "tutorhub.message_user_marks:" + tenantID.String() + ":" + userID.String() + ":" +
		conversationID.String()
}

// loadViewerMarksPosition reads the newest (updated_at, message_id) of the
// viewer's marks in the conversation; the zero position when none exists.
func loadViewerMarksPosition(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, viewerID, conversationID uuid.UUID,
) (marksPosition, error) {
	var updatedAt time.Time
	var messageID uuid.UUID
	err := transaction.QueryRow(
		ctx,
		`SELECT updated_at, message_id
FROM tutorhub.message_user_marks
WHERE tenant_id = $1 AND user_id = $2 AND conversation_id = $3
ORDER BY updated_at DESC, message_id DESC
LIMIT 1`,
		tenantID, viewerID, conversationID,
	).Scan(&updatedAt, &messageID)
	if errors.Is(err, pgx.ErrNoRows) {
		return marksPosition{}, nil
	}
	if err != nil {
		return marksPosition{}, safeMessageStoreError("load viewer marks position", err)
	}
	return marksPositionAt(updatedAt, messageID), nil
}

// loadViewerMarkChanges reads at most maximumViewerMarkChanges of the
// viewer's mark changes after a position (one range scan on
// message_user_marks_sync_idx), oldest first. More reports that changes
// remain after the returned position.
func loadViewerMarkChanges(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, viewerID, conversationID uuid.UUID,
	after marksPosition,
) ([]ViewerMessageMark, marksPosition, bool, error) {
	rows, err := transaction.Query(
		ctx,
		`SELECT message_id, starred, starred_at, hidden, updated_at
FROM tutorhub.message_user_marks
WHERE tenant_id = $1
  AND user_id = $2
  AND conversation_id = $3
  AND (updated_at, message_id) > ($4::timestamptz, $5::uuid)
ORDER BY updated_at, message_id
LIMIT $6`,
		tenantID, viewerID, conversationID, after.time(), after.MessageID,
		maximumViewerMarkChanges+1,
	)
	if err != nil {
		return nil, marksPosition{}, false, safeMessageStoreError("query viewer mark changes", err)
	}
	defer rows.Close()
	marks := make([]ViewerMessageMark, 0)
	positions := make([]marksPosition, 0)
	for rows.Next() {
		var mark ViewerMessageMark
		var starredAt sql.NullTime
		var updatedAt time.Time
		if err := rows.Scan(&mark.MessageID, &mark.Starred, &starredAt, &mark.Hidden, &updatedAt); err != nil {
			return nil, marksPosition{}, false, safeMessageStoreError("scan viewer mark change", err)
		}
		if mark.Starred && starredAt.Valid {
			value := starredAt.Time.UTC()
			mark.StarredAt = &value
		}
		marks = append(marks, mark)
		positions = append(positions, marksPositionAt(updatedAt, mark.MessageID))
	}
	if err := rows.Err(); err != nil {
		return nil, marksPosition{}, false, safeMessageStoreError("iterate viewer mark changes", err)
	}
	more := len(marks) > maximumViewerMarkChanges
	if more {
		marks, positions = marks[:maximumViewerMarkChanges], positions[:maximumViewerMarkChanges]
	}
	position := after
	if len(positions) > 0 {
		position = positions[len(positions)-1]
	}
	return marks, position, more, nil
}

// loadMessageViewerMarks attaches the viewer's star to each active starred
// message of one page (primary-key lookups).
func loadMessageViewerMarks(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, viewerID uuid.UUID,
	items []Message,
) error {
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		items[index].ViewerMarks = nil
		if items[index].State == MessageStateActive {
			ids = append(ids, items[index].ID)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT message_id, starred_at
FROM tutorhub.message_user_marks
WHERE tenant_id = $1
  AND user_id = $2
  AND message_id = ANY($3::uuid[])
  AND conversation_id = $4
  AND starred`,
		tenantID, viewerID, ids, conversationID,
	)
	if err != nil {
		return safeMessageStoreError("query message viewer marks", err)
	}
	defer rows.Close()
	starred := make(map[uuid.UUID]time.Time, len(ids))
	for rows.Next() {
		var messageID uuid.UUID
		var starredAt time.Time
		if err := rows.Scan(&messageID, &starredAt); err != nil {
			return safeMessageStoreError("scan message viewer mark", err)
		}
		starred[messageID] = starredAt.UTC()
	}
	if err := rows.Err(); err != nil {
		return safeMessageStoreError("iterate message viewer marks", err)
	}
	for index := range items {
		if items[index].State != MessageStateActive {
			continue
		}
		if at, ok := starred[items[index].ID]; ok {
			items[index].ViewerMarks = &MessageViewerMarks{Starred: true, StarredAt: at}
		}
	}
	return nil
}

// UpdateViewerMarks applies one batch of the viewer's own marks. Read
// access is enough (paused room chat, archived classes and closed rooms
// included); nothing shared changes.
func (repository *PostgresRepository) UpdateViewerMarks(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input UpdateViewerMarksInput,
) (viewerMarksResult, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return viewerMarksResult{}, fmt.Errorf("begin viewer marks update: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(queryContext, transaction, access, conversationID)
	if err != nil {
		return viewerMarksResult{}, err
	}
	if err := repository.controls.RequireFeature(
		queryContext, transaction, access.TenantID, featurecontrol.FeatureConversations,
	); err != nil {
		return viewerMarksResult{}, err
	}
	if _, err := transaction.Exec(
		queryContext,
		`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
		viewerMarksLockKey(access.TenantID, access.ActorID, conversationID),
	); err != nil {
		return viewerMarksResult{}, safeMessageStoreError("lock viewer marks", err)
	}
	if err := requireMarkableMessages(
		queryContext, transaction, access.TenantID, conversationID, input,
	); err != nil {
		return viewerMarksResult{}, err
	}
	// Strictly after every committed mark of this viewer in this
	// conversation, even if the server clock stepped back.
	var now time.Time
	if err := transaction.QueryRow(
		queryContext,
		`SELECT greatest(
    clock_timestamp(),
    COALESCE((
        SELECT mark.updated_at + interval '1 microsecond'
        FROM tutorhub.message_user_marks AS mark
        WHERE mark.tenant_id = $1 AND mark.user_id = $2 AND mark.conversation_id = $3
        ORDER BY mark.updated_at DESC, mark.message_id DESC
        LIMIT 1
    ), clock_timestamp())
)`,
		access.TenantID, access.ActorID, conversationID,
	).Scan(&now); err != nil {
		return viewerMarksResult{}, safeMessageStoreError("read viewer marks time", err)
	}
	var starred, hidden sql.NullBool
	if input.Starred != nil {
		starred = sql.NullBool{Bool: *input.Starred, Valid: true}
	}
	if input.Hidden != nil {
		hidden = sql.NullBool{Bool: *input.Hidden, Valid: true}
	}
	// A new row starts unmarked; an existing row keeps a flag the request
	// does not name, keeps starred_at/hidden_at while the flag stays set,
	// and keeps updated_at when nothing changes (an idempotent retry does
	// not reach the viewer's other devices again). Hiding clears the star.
	rows, err := transaction.Query(
		queryContext,
		`INSERT INTO tutorhub.message_user_marks AS mark (
    tenant_id, user_id, conversation_id, message_id,
    starred, starred_at, hidden, hidden_at, created_at, updated_at
)
SELECT
    $1, $2, $3, target.id,
    NOT COALESCE($6::boolean, false) AND COALESCE($5::boolean, false),
    CASE WHEN NOT COALESCE($6::boolean, false) AND COALESCE($5::boolean, false) THEN $7::timestamptz END,
    COALESCE($6::boolean, false),
    CASE WHEN COALESCE($6::boolean, false) THEN $7::timestamptz END,
    $7::timestamptz,
    $7::timestamptz
FROM unnest($4::uuid[]) AS target(id)
ON CONFLICT (tenant_id, user_id, message_id) DO UPDATE SET
    hidden = COALESCE($6::boolean, mark.hidden),
    hidden_at = CASE
        WHEN COALESCE($6::boolean, mark.hidden) THEN COALESCE(mark.hidden_at, $7::timestamptz)
    END,
    starred = NOT COALESCE($6::boolean, mark.hidden) AND COALESCE($5::boolean, mark.starred),
    starred_at = CASE
        WHEN NOT COALESCE($6::boolean, mark.hidden) AND COALESCE($5::boolean, mark.starred)
        THEN COALESCE(mark.starred_at, $7::timestamptz)
    END,
    updated_at = CASE
        WHEN COALESCE($6::boolean, mark.hidden) IS DISTINCT FROM mark.hidden
          OR (NOT COALESCE($6::boolean, mark.hidden) AND COALESCE($5::boolean, mark.starred))
             IS DISTINCT FROM mark.starred
        THEN $7::timestamptz
        ELSE mark.updated_at
    END
RETURNING mark.message_id, mark.starred, mark.starred_at, mark.hidden`,
		access.TenantID, access.ActorID, conversationID, input.MessageIDs, starred, hidden, now,
	)
	if err != nil {
		return viewerMarksResult{}, safeMessageStoreError("upsert viewer marks", err)
	}
	updated := make(map[uuid.UUID]ViewerMessageMark, len(input.MessageIDs))
	for rows.Next() {
		var mark ViewerMessageMark
		var starredAt sql.NullTime
		if err := rows.Scan(&mark.MessageID, &mark.Starred, &starredAt, &mark.Hidden); err != nil {
			rows.Close()
			return viewerMarksResult{}, safeMessageStoreError("scan viewer mark", err)
		}
		if mark.Starred && starredAt.Valid {
			value := starredAt.Time.UTC()
			mark.StarredAt = &value
		}
		updated[mark.MessageID] = mark
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return viewerMarksResult{}, safeMessageStoreError("iterate viewer marks", err)
	}
	result := viewerMarksResult{Items: make([]ViewerMessageMark, 0, len(input.MessageIDs))}
	for _, id := range input.MessageIDs {
		mark, ok := updated[id]
		if !ok {
			return viewerMarksResult{}, fmt.Errorf("upsert viewer marks: a requested mark was not returned")
		}
		result.Items = append(result.Items, mark)
	}
	result.Position, err = loadViewerMarksPosition(
		queryContext, transaction, access.TenantID, access.ActorID, conversationID,
	)
	if err != nil {
		return viewerMarksResult{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return viewerMarksResult{}, fmt.Errorf("commit viewer marks update: %w", err)
	}
	return result, nil
}

// requireMarkableMessages accepts only messages of this conversation;
// starring a recalled or moderated message is a conflict, while hiding a
// tombstone is allowed.
func requireMarkableMessages(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID uuid.UUID,
	input UpdateViewerMarksInput,
) error {
	rows, err := transaction.Query(
		ctx,
		`SELECT id, state
FROM tutorhub.messages
WHERE tenant_id = $1 AND conversation_id = $2 AND id = ANY($3::uuid[])`,
		tenantID, conversationID, input.MessageIDs,
	)
	if err != nil {
		return safeMessageStoreError("query viewer mark targets", err)
	}
	defer rows.Close()
	found := 0
	tombstone := false
	for rows.Next() {
		var id uuid.UUID
		var state MessageState
		if err := rows.Scan(&id, &state); err != nil {
			return safeMessageStoreError("scan viewer mark target", err)
		}
		found++
		if state != MessageStateActive {
			tombstone = true
		}
	}
	if err := rows.Err(); err != nil {
		return safeMessageStoreError("iterate viewer mark targets", err)
	}
	if found != len(input.MessageIDs) {
		return ErrMessageNotFound
	}
	if tombstone && input.Starred != nil && *input.Starred {
		return ErrMessageDeleted
	}
	return nil
}

// ListStarredMessages pages the viewer's starred active messages, most
// recently starred first (message_user_marks_starred_idx). A starred poll
// carries the viewer's live projection.
func (repository *PostgresRepository) ListStarredMessages(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ListStarredMessagesInput,
	cursor *starredCursor,
) (starredListResult, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return starredListResult{}, fmt.Errorf("begin starred message list: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(queryContext, transaction, access, conversationID)
	if err != nil {
		return starredListResult{}, err
	}
	var beforeAt sql.NullTime
	beforeID := uuid.Nil
	if cursor != nil {
		beforeAt = sql.NullTime{Time: time.UnixMicro(cursor.StarredAt).UTC(), Valid: true}
		beforeID = cursor.MessageID
	}
	rows, err := transaction.Query(
		queryContext,
		`SELECT
    mark.message_id,
    message.sequence,
    message.author_user_id,
    author.display_name,
    message.created_at,
    mark.starred_at,
    left(message.content, $7),
    embed.kind,
    left(poll.question, $7),
    (
        SELECT count(*)::int
        FROM tutorhub.message_attachments AS attachment
        WHERE attachment.tenant_id = message.tenant_id
          AND attachment.conversation_id = message.conversation_id
          AND attachment.message_id = message.id
          AND attachment.state = 'attached'
    )
FROM tutorhub.message_user_marks AS mark
JOIN tutorhub.messages AS message
  ON message.tenant_id = mark.tenant_id
 AND message.conversation_id = mark.conversation_id
 AND message.id = mark.message_id
JOIN tutorhub.users AS author ON author.id = message.author_user_id
LEFT JOIN tutorhub.message_embeds AS embed
  ON embed.tenant_id = message.tenant_id
 AND embed.message_id = message.id
LEFT JOIN tutorhub.message_polls AS poll
  ON poll.tenant_id = message.tenant_id
 AND poll.message_id = message.id
WHERE mark.tenant_id = $1
  AND mark.user_id = $2
  AND mark.conversation_id = $3
  AND mark.starred
  AND NOT mark.hidden
  AND message.state = 'active'
  AND ($4::timestamptz IS NULL OR (mark.starred_at, mark.message_id) < ($4::timestamptz, $5::uuid))
ORDER BY mark.starred_at DESC, mark.message_id DESC
LIMIT $6`,
		access.TenantID, access.ActorID, conversationID, beforeAt, beforeID,
		input.Limit+1, maximumMessageExcerptRunes,
	)
	if err != nil {
		return starredListResult{}, safeMessageStoreError("query starred messages", err)
	}
	items := make([]StarredMessage, 0, input.Limit+1)
	for rows.Next() {
		var item StarredMessage
		var excerpt, embedKind, question sql.NullString
		if err := rows.Scan(
			&item.MessageID, &item.Sequence, &item.Author.UserID, &item.Author.DisplayName,
			&item.CreatedAt, &item.StarredAt, &excerpt, &embedKind, &question, &item.AttachmentCount,
		); err != nil {
			rows.Close()
			return starredListResult{}, safeMessageStoreError("scan starred message", err)
		}
		excerpt = pollExcerpt(excerpt, embedKind, question)
		item.Excerpt = excerpt.String
		item.Kind = messageContentKind(embedKind, item.Excerpt, item.AttachmentCount)
		item.CreatedAt, item.StarredAt = item.CreatedAt.UTC(), item.StarredAt.UTC()
		items = append(items, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return starredListResult{}, safeMessageStoreError("iterate starred messages", err)
	}
	result := starredListResult{}
	if len(items) > input.Limit {
		items = items[:input.Limit]
		result.HasMore = true
	}
	pollIDs := make([]uuid.UUID, 0, len(items))
	for _, item := range items {
		if item.Kind == MessageContentKind(EmbedKindPoll) {
			pollIDs = append(pollIDs, item.MessageID)
		}
	}
	if len(pollIDs) > 0 {
		records, err := loadPollRecords(
			queryContext, transaction, access.TenantID, conversationID, access.ActorID, pollIDs,
		)
		if err != nil {
			return starredListResult{}, err
		}
		if len(records) > 0 {
			viewer, err := repository.loadPollViewer(queryContext, transaction, access, conversationID)
			if err != nil {
				return starredListResult{}, err
			}
			for index := range items {
				if record, ok := records[items[index].MessageID]; ok {
					embed := projectPoll(*record, viewer)
					items[index].Poll = &embed
				}
			}
		}
	}
	if err := applyStarredMessageAvatars(queryContext, transaction, access.TenantID, items); err != nil {
		return starredListResult{}, err
	}
	result.Items = items
	if err := transaction.Commit(queryContext); err != nil {
		return starredListResult{}, fmt.Errorf("commit starred message list: %w", err)
	}
	return result, nil
}
