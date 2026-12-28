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
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-SYNC-01 (ADR-0048 v2 §2): reply-by-ID projections, recall vs.
// moderation authority, the activity_seq/change_seq watermark, delta sync,
// deep-history context windows and server-projected last messages. None of
// these paths writes audit or outbox payloads (P4-08 message boundary).

// advanceConversationActivity allocates the next shared-change watermark
// under the conversation row lock every message mutation already holds. A
// new message also advances list order (updated_at); recalls, removals and
// edits do not.
func advanceConversationActivity(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID uuid.UUID,
	messageTime *time.Time,
) (int64, error) {
	var sequence int64
	var err error
	if messageTime != nil {
		err = transaction.QueryRow(
			ctx,
			`UPDATE tutorhub.conversations
SET updated_at = greatest(updated_at, $3),
    activity_seq = activity_seq + 1
WHERE tenant_id = $1 AND id = $2
RETURNING activity_seq`,
			tenantID, conversationID, *messageTime,
		).Scan(&sequence)
	} else {
		err = transaction.QueryRow(
			ctx,
			`UPDATE tutorhub.conversations
SET activity_seq = activity_seq + 1
WHERE tenant_id = $1 AND id = $2
RETURNING activity_seq`,
			tenantID, conversationID,
		).Scan(&sequence)
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, fmt.Errorf("advance conversation activity: %w", err)
	}
	return sequence, nil
}

// requireActiveReplyTarget accepts only an active message of the same
// conversation; anything else is indistinguishable for the sender.
func requireActiveReplyTarget(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, targetID uuid.UUID,
) error {
	var state MessageState
	if err := transaction.QueryRow(
		ctx,
		`SELECT state
FROM tutorhub.messages
WHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`,
		tenantID, conversationID, targetID,
	).Scan(&state); errors.Is(err, pgx.ErrNoRows) {
		return ErrReplyTargetUnavailable
	} else if err != nil {
		return fmt.Errorf("resolve reply target: %w", err)
	}
	if state != MessageStateActive {
		return ErrReplyTargetUnavailable
	}
	return nil
}

// messageContentKind names what an active message carries: its card kind,
// otherwise attachment for an empty caption with files, otherwise text.
func messageContentKind(embedKind sql.NullString, excerpt string, attachments int) MessageContentKind {
	if embedKind.Valid && embedKind.String != "" {
		return MessageContentKind(embedKind.String)
	}
	if excerpt == "" && attachments > 0 {
		return MessageContentAttachment
	}
	return MessageContentText
}

// loadMessageReplies batches the reply_to projection for one page of
// messages in a single query. Content, author and card kind are selected
// only while the original is active, so a recalled or moderated original
// never leaves the database through a reply. MSG-SYNC-04: an original the
// viewer deleted for themselves is projected as hidden only (zero
// characters of author or content), whatever its state.
func loadMessageReplies(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, conversationID, viewerID uuid.UUID,
	items []Message,
) error {
	targetIDs := make([]uuid.UUID, 0, len(items))
	for index := range items {
		items[index].ReplyTo = nil
		if items[index].State == MessageStateActive && items[index].replyToMessageID.Valid {
			targetIDs = append(targetIDs, items[index].replyToMessageID.UUID)
		}
	}
	if len(targetIDs) == 0 {
		return nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT
    target.id,
    target.state,
    target.deletion_kind,
    viewer_mark.message_id IS NOT NULL,
    CASE WHEN target.state = 'active' THEN target.author_user_id END,
    CASE WHEN target.state = 'active' THEN author.display_name END,
    CASE WHEN target.state = 'active' THEN left(target.content, $4) END,
    CASE WHEN target.state = 'active' THEN (
        SELECT count(*)::int
        FROM tutorhub.message_attachments AS attachment
        WHERE attachment.tenant_id = target.tenant_id
          AND attachment.conversation_id = target.conversation_id
          AND attachment.message_id = target.id
          AND attachment.state = 'attached'
    ) END,
    CASE WHEN target.state = 'active' THEN embed.kind END,
    CASE WHEN target.state = 'active' THEN left(poll.question, $4) END
FROM tutorhub.messages AS target
JOIN tutorhub.users AS author ON author.id = target.author_user_id
LEFT JOIN tutorhub.message_embeds AS embed
  ON embed.tenant_id = target.tenant_id
 AND embed.message_id = target.id
LEFT JOIN tutorhub.message_polls AS poll
  ON poll.tenant_id = target.tenant_id
 AND poll.message_id = target.id
LEFT JOIN tutorhub.message_user_marks AS viewer_mark
  ON viewer_mark.tenant_id = target.tenant_id
 AND viewer_mark.user_id = $5
 AND viewer_mark.message_id = target.id
 AND viewer_mark.conversation_id = target.conversation_id
 AND viewer_mark.hidden
WHERE target.tenant_id = $1
  AND target.conversation_id = $2
  AND target.id = ANY($3::uuid[])`,
		tenantID, conversationID, targetIDs, maximumMessageExcerptRunes, viewerID,
	)
	if err != nil {
		return fmt.Errorf("query message reply targets: %w", err)
	}
	defer rows.Close()
	references := make(map[uuid.UUID]*MessageReplyReference, len(targetIDs))
	for rows.Next() {
		var targetID uuid.UUID
		var state MessageState
		var hiddenByViewer bool
		var deletionKind, displayName, excerpt, embedKind, question sql.NullString
		var authorID uuid.NullUUID
		var attachments sql.NullInt32
		if err := rows.Scan(
			&targetID, &state, &deletionKind, &hiddenByViewer, &authorID, &displayName,
			&excerpt, &attachments, &embedKind, &question,
		); err != nil {
			return safeMessageStoreError("scan message reply target", err)
		}
		excerpt = pollExcerpt(excerpt, embedKind, question)
		reference := &MessageReplyReference{MessageID: targetID}
		switch {
		case hiddenByViewer:
			reference.State = ReplyReferenceHidden
		case state == MessageStateActive:
			if !authorID.Valid || !displayName.Valid {
				continue
			}
			reference.State = ReplyReferenceActive
			author := MessageAuthor{UserID: authorID.UUID, DisplayName: displayName.String}
			text := excerpt.String
			count := int(attachments.Int32)
			kind := messageContentKind(embedKind, text, count)
			reference.Author, reference.Excerpt = &author, &text
			reference.AttachmentCount, reference.Kind = &count, &kind
		case deletionKind.Valid && DeletionKind(deletionKind.String) == DeletionKindModerated:
			reference.State = ReplyReferenceModerated
		default:
			reference.State = ReplyReferenceRecalled
		}
		references[targetID] = reference
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate message reply targets: %w", err)
	}
	for index := range items {
		item := &items[index]
		if item.State != MessageStateActive || !item.replyToMessageID.Valid {
			continue
		}
		if reference, ok := references[item.replyToMessageID.UUID]; ok {
			copied := *reference
			item.ReplyTo = &copied
		}
	}
	return nil
}

type viewerUnreadState struct {
	Count     int
	Capped    bool
	ReadState *MessageReadState
}

// loadViewerUnreadState reads the viewer marker and the bounded count of
// unread active messages authored by others that the viewer did not
// delete for themselves (MSG-SYNC-04).
func loadViewerUnreadState(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID uuid.UUID,
) (viewerUnreadState, error) {
	readState, err := loadMessageReadState(
		ctx, transaction, access.TenantID, conversationID, access.ActorID,
	)
	if err != nil {
		return viewerUnreadState{}, err
	}
	lastReadSequence := int64(0)
	if readState != nil {
		lastReadSequence = readState.LastReadSequence
	}
	var unread int
	if err := transaction.QueryRow(
		ctx,
		`SELECT count(*)
FROM (
    SELECT 1
    FROM tutorhub.messages AS message
    WHERE message.tenant_id = $1
      AND message.conversation_id = $2
      AND message.author_user_id <> $3
      AND message.state <> 'deleted'
      AND message.sequence > $4
      AND `+notHiddenByViewer("message", "$3")+`
    ORDER BY message.sequence
    LIMIT $5
) AS bounded_unread`,
		access.TenantID,
		conversationID,
		access.ActorID,
		lastReadSequence,
		maximumUnreadCount+1,
	).Scan(&unread); err != nil {
		return viewerUnreadState{}, fmt.Errorf("count bounded unread messages: %w", err)
	}
	state := viewerUnreadState{Count: unread, ReadState: readState}
	if unread > maximumUnreadCount {
		state.Count, state.Capped = maximumUnreadCount, true
	}
	return state, nil
}

// classRolesModerateMessages: class owner, co-teacher, teaching assistant or
// organization admin (ADR-0048 v2 D5).
func classRolesModerateMessages(access AccessContext, classRoles []policy.ClassRole) bool {
	return hasOrganizationAdmin(access) ||
		slices.Contains(classRoles, policy.ClassRoleOwner) ||
		slices.Contains(classRoles, policy.ClassRoleCoTeacher) ||
		slices.Contains(classRoles, policy.ClassRoleTeachingAssistant)
}

// messageModerationAuthority re-derives moderator authority inside a write
// transaction after authorizeMessageWrite locked the source rows and the
// conversation, so the answer matches the authority that admitted the write.
func (repository *PostgresRepository) messageModerationAuthority(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID uuid.UUID,
) (bool, error) {
	var kind Kind
	var classID, mediaSpaceID uuid.NullUUID
	if err := transaction.QueryRow(
		ctx,
		`SELECT kind, class_id, media_space_id
FROM tutorhub.conversations
WHERE tenant_id = $1 AND id = $2`,
		access.TenantID, conversationID,
	).Scan(&kind, &classID, &mediaSpaceID); errors.Is(err, pgx.ErrNoRows) {
		return false, ErrNotFound
	} else if err != nil {
		return false, fmt.Errorf("resolve moderation conversation: %w", err)
	}
	switch kind {
	case KindClass:
		if !classID.Valid {
			return false, nil
		}
		var owner bool
		var status string
		var enrollmentRole sql.NullString
		if err := transaction.QueryRow(
			ctx,
			`SELECT
    class.owner_user_id = $3,
    class.status,
    CASE WHEN enrollment.status = 'active' THEN enrollment.class_role END
FROM tutorhub.classes AS class
LEFT JOIN tutorhub.class_enrollments AS enrollment
  ON enrollment.tenant_id = class.tenant_id
 AND enrollment.class_id = class.id
 AND enrollment.user_id = $3
WHERE class.tenant_id = $1 AND class.id = $2`,
			access.TenantID, classID.UUID, access.ActorID,
		).Scan(&owner, &status, &enrollmentRole); errors.Is(err, pgx.ErrNoRows) {
			return false, ErrNotFound
		} else if err != nil {
			return false, fmt.Errorf("resolve class moderation authority: %w", err)
		}
		if status == "archived" {
			return false, nil
		}
		classRoles := make([]policy.ClassRole, 0, 2)
		if owner {
			classRoles = append(classRoles, policy.ClassRoleOwner)
		}
		if enrollmentRole.Valid {
			classRoles = append(classRoles, policy.ClassRole(enrollmentRole.String))
		}
		return classRolesModerateMessages(access, classRoles), nil
	case KindRoom:
		if !mediaSpaceID.Valid {
			return false, nil
		}
		return roomChatModeratorAuthority(ctx, transaction, access, mediaSpaceID.UUID)
	default:
		// Direct conversations have no moderators (D1).
		return false, nil
	}
}

// applyLastMessages projects the newest message of each conversation on one
// page in a single indexed query. Tombstones expose only state and kind of
// deletion. MSG-SYNC-04: messages the viewer deleted for themselves are
// skipped, so the preview is the newest message this viewer still sees.
func applyLastMessages(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	items []Conversation,
) error {
	if len(items) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, 0, len(items))
	for index := range items {
		items[index].LastMessage = nil
		ids = append(ids, items[index].ID)
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT
    target.conversation_id,
    latest.id,
    latest.sequence,
    latest.author_user_id,
    author.display_name,
    latest.state,
    latest.deletion_kind,
    CASE WHEN latest.state = 'active' THEN left(latest.content, $3) END,
    CASE WHEN latest.state = 'active' THEN (
        SELECT count(*)::int
        FROM tutorhub.message_attachments AS attachment
        WHERE attachment.tenant_id = latest.tenant_id
          AND attachment.conversation_id = latest.conversation_id
          AND attachment.message_id = latest.id
          AND attachment.state = 'attached'
    ) END,
    CASE WHEN latest.state = 'active' THEN embed.kind END,
    latest.created_at,
    CASE WHEN latest.state = 'active' THEN left(poll.question, $3) END
FROM unnest($2::uuid[]) AS target(conversation_id)
JOIN LATERAL (
    SELECT
        message.id,
        message.tenant_id,
        message.conversation_id,
        message.sequence,
        message.author_user_id,
        message.state,
        message.deletion_kind,
        message.content,
        message.created_at
    FROM tutorhub.messages AS message
    WHERE message.tenant_id = $1
      AND message.conversation_id = target.conversation_id
      AND `+notHiddenByViewer("message", "$4")+`
    ORDER BY message.sequence DESC
    LIMIT 1
) AS latest ON true
JOIN tutorhub.users AS author ON author.id = latest.author_user_id
LEFT JOIN tutorhub.message_embeds AS embed
  ON embed.tenant_id = latest.tenant_id
 AND embed.message_id = latest.id
LEFT JOIN tutorhub.message_polls AS poll
  ON poll.tenant_id = latest.tenant_id
 AND poll.message_id = latest.id`,
		access.TenantID, ids, maximumMessageExcerptRunes, access.ActorID,
	)
	if err != nil {
		return fmt.Errorf("query conversation last messages: %w", err)
	}
	defer rows.Close()
	latest := make(map[uuid.UUID]*ConversationLastMessage, len(items))
	for rows.Next() {
		var conversationID uuid.UUID
		var item ConversationLastMessage
		var deletionKind, excerpt, embedKind, question sql.NullString
		var attachments sql.NullInt32
		if err := rows.Scan(
			&conversationID, &item.MessageID, &item.Sequence, &item.Author.UserID,
			&item.Author.DisplayName, &item.State, &deletionKind, &excerpt,
			&attachments, &embedKind, &item.CreatedAt, &question,
		); err != nil {
			return safeMessageStoreError("scan conversation last message", err)
		}
		excerpt = pollExcerpt(excerpt, embedKind, question)
		if item.State == MessageStateActive {
			text := excerpt.String
			kind := messageContentKind(embedKind, text, int(attachments.Int32))
			item.Excerpt, item.Kind = &text, &kind
		} else {
			value := DeletionKindRecalled
			if deletionKind.Valid && DeletionKind(deletionKind.String) == DeletionKindModerated {
				value = DeletionKindModerated
			}
			item.DeletionKind = &value
		}
		latest[conversationID] = &item
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate conversation last messages: %w", err)
	}
	for index := range items {
		if item, ok := latest[items[index].ID]; ok {
			items[index].LastMessage = item
		}
	}
	return applyLastMessageAvatars(ctx, transaction, access.TenantID, items)
}

// loadMessagePageExtras projects attachments, cards, polls, pins, replies,
// reactions and the viewer's own stars for items.
func (repository *PostgresRepository) loadMessagePageExtras(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	conversationID uuid.UUID,
	items []Message,
) error {
	if err := loadMessageAttachments(ctx, transaction, access.TenantID, conversationID, items); err != nil {
		return err
	}
	if err := loadMessageEmbeds(
		ctx, transaction, access.TenantID, conversationID, access.ActorID, items,
	); err != nil {
		return err
	}
	// MSG-SYNC-03: reader-specific polls and shared pins.
	if err := repository.loadMessagePolls(ctx, transaction, access, conversationID, items); err != nil {
		return err
	}
	if err := loadMessagePins(ctx, transaction, access.TenantID, conversationID, items); err != nil {
		return err
	}
	if err := loadMessageReplies(
		ctx, transaction, access.TenantID, conversationID, access.ActorID, items,
	); err != nil {
		return err
	}
	// MSG-SYNC-04: the reader's own stars.
	if err := loadMessageViewerMarks(
		ctx, transaction, access.TenantID, conversationID, access.ActorID, items,
	); err != nil {
		return err
	}
	if err := applyMessagePageAvatars(ctx, transaction, access.TenantID, items); err != nil {
		return err
	}
	return loadMessageReactions(
		ctx, transaction, access.TenantID, conversationID, access.ActorID, items,
	)
}

func collectMessages(rows pgx.Rows, capacity int, operation string) ([]Message, error) {
	defer rows.Close()
	items := make([]Message, 0, capacity)
	for rows.Next() {
		item, err := scanMessage(rows)
		if err != nil {
			return nil, safeMessageStoreError(operation, err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate %s: %w", operation, err)
	}
	return items, nil
}

// ListChanges returns messages whose change_seq lies in (after_seq,
// activity_seq]. Read access is rechecked first on every call; an idle call
// reads no message rows. MSG-SYNC-04: the viewer's own mark changes after
// marks_after come from one range scan of message_user_marks_sync_idx even
// when no shared change happened (marks never move the watermark), and
// messages the viewer hid are never returned as items.
func (repository *PostgresRepository) ListChanges(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ChangesInput,
) (ChangesPage, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return ChangesPage{}, fmt.Errorf("begin conversation changes: %w", err)
	}
	defer rollback(transaction)
	access, row, err := repository.authorizeConversationRead(
		queryContext, transaction, access, conversationID,
	)
	if err != nil {
		return ChangesPage{}, err
	}
	current := row.ActivitySeq
	page := ChangesPage{ActivitySeq: current, Items: []Message{}}
	if input.marksAfter != nil {
		marks, position, more, err := loadViewerMarkChanges(
			queryContext, transaction, access.TenantID, access.ActorID, conversationID, *input.marksAfter,
		)
		if err != nil {
			return ChangesPage{}, err
		}
		page.ViewerMarks, page.marksPosition, page.HasMore = marks, position, more
	} else if page.marksPosition, err = loadViewerMarksPosition(
		queryContext, transaction, access.TenantID, access.ActorID, conversationID,
	); err != nil {
		return ChangesPage{}, err
	}
	if input.AfterSeq == current ||
		input.AfterSeq > current || current-input.AfterSeq > maximumChangesBehind {
		page.ResetRequired = input.AfterSeq != current
		if err := transaction.Commit(queryContext); err != nil {
			return ChangesPage{}, fmt.Errorf("commit idle conversation changes: %w", err)
		}
		return page, nil
	}
	rows, err := transaction.Query(
		queryContext,
		messageSelect+`
WHERE message.tenant_id = $1
  AND message.conversation_id = $2
  AND message.change_seq > $3
  AND message.change_seq <= $4
  AND `+notHiddenByViewer("message", "$6")+`
ORDER BY message.change_seq, message.id
LIMIT $5`,
		access.TenantID,
		conversationID,
		input.AfterSeq,
		current,
		input.Limit+1,
		access.ActorID,
	)
	if err != nil {
		return ChangesPage{}, fmt.Errorf("query conversation changes: %w", err)
	}
	items, err := collectMessages(rows, input.Limit+1, "scan conversation change")
	if err != nil {
		return ChangesPage{}, err
	}
	if len(items) > input.Limit {
		// Each watermark value names one message change, so the next call
		// resumes exactly after the last returned change.
		items = items[:input.Limit]
		page.HasMore = true
		page.ActivitySeq = items[len(items)-1].ChangeSeq
	}
	if len(items) > 0 {
		if err := repository.loadMessagePageExtras(
			queryContext, transaction, access, conversationID, items,
		); err != nil {
			return ChangesPage{}, err
		}
		unread, err := loadViewerUnreadState(queryContext, transaction, access, conversationID)
		if err != nil {
			return ChangesPage{}, err
		}
		page.UnreadComputed = true
		page.UnreadCount, page.UnreadCountCapped = unread.Count, unread.Capped
		page.ReadState = unread.ReadState
		// MSG-SYNC-05A: a reaction by another member is itself a change of
		// the reacted message, so the indicator rides on non-idle pages.
		unseen, err := loadViewerUnseenReactions(
			queryContext, transaction, access.TenantID, conversationID, access.ActorID,
		)
		if err != nil {
			return ChangesPage{}, err
		}
		page.UnseenReactionCount, page.UnseenReactionMessageID = unseen.Count, unseen.MessageID
		page.UnseenReactionKey, page.UnseenReactionActor = unseen.Key, unseen.Actor
	}
	page.Items = items
	if err := transaction.Commit(queryContext); err != nil {
		return ChangesPage{}, fmt.Errorf("commit conversation changes: %w", err)
	}
	return page, nil
}

// GetMessageContext loads up to input.Before older and input.After newer
// messages around a message of the readable conversation, newest-first.
// MSG-SYNC-04: a target the viewer deleted for themselves is not found and
// hidden neighbours are skipped.
func (repository *PostgresRepository) GetMessageContext(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input MessageContextInput,
) (messageContextResult, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return messageContextResult{}, fmt.Errorf("begin message context: %w", err)
	}
	defer rollback(transaction)
	access, _, err = repository.authorizeConversationRead(
		queryContext, transaction, access, conversationID,
	)
	if err != nil {
		return messageContextResult{}, err
	}
	var targetSequence int64
	if err := transaction.QueryRow(
		queryContext,
		`SELECT message.sequence
FROM tutorhub.messages AS message
WHERE message.tenant_id = $1 AND message.conversation_id = $2 AND message.id = $3
  AND `+notHiddenByViewer("message", "$4"),
		access.TenantID, conversationID, messageID, access.ActorID,
	).Scan(&targetSequence); errors.Is(err, pgx.ErrNoRows) {
		return messageContextResult{}, ErrMessageNotFound
	} else if err != nil {
		return messageContextResult{}, fmt.Errorf("resolve context message: %w", err)
	}
	newerRows, err := transaction.Query(
		queryContext,
		messageSelect+`
WHERE message.tenant_id = $1
  AND message.conversation_id = $2
  AND message.sequence >= $3
  AND `+notHiddenByViewer("message", "$5")+`
ORDER BY message.sequence ASC
LIMIT $4`,
		access.TenantID, conversationID, targetSequence, input.After+2, access.ActorID,
	)
	if err != nil {
		return messageContextResult{}, fmt.Errorf("query newer context messages: %w", err)
	}
	newer, err := collectMessages(newerRows, input.After+2, "scan newer context message")
	if err != nil {
		return messageContextResult{}, err
	}
	olderRows, err := transaction.Query(
		queryContext,
		messageSelect+`
WHERE message.tenant_id = $1
  AND message.conversation_id = $2
  AND message.sequence < $3
  AND `+notHiddenByViewer("message", "$5")+`
ORDER BY message.sequence DESC
LIMIT $4`,
		access.TenantID, conversationID, targetSequence, input.Before+1, access.ActorID,
	)
	if err != nil {
		return messageContextResult{}, fmt.Errorf("query older context messages: %w", err)
	}
	older, err := collectMessages(olderRows, input.Before+1, "scan older context message")
	if err != nil {
		return messageContextResult{}, err
	}
	result := messageContextResult{
		HasNewer: len(newer) > input.After+1,
		HasOlder: len(older) > input.Before,
	}
	if result.HasNewer {
		newer = newer[:input.After+1]
	}
	if result.HasOlder {
		older = older[:input.Before]
	}
	items := make([]Message, 0, len(newer)+len(older))
	for index := len(newer) - 1; index >= 0; index-- {
		items = append(items, newer[index])
	}
	items = append(items, older...)
	if err := repository.loadMessagePageExtras(
		queryContext, transaction, access, conversationID, items,
	); err != nil {
		return messageContextResult{}, err
	}
	if input.lavieShareDetail != nil {
		if err := loadLavieShareDetail(queryContext, transaction, access, conversationID, messageID, input.lavieShareDetail); err != nil {
			return messageContextResult{}, err
		}
	}
	if err := transaction.Commit(queryContext); err != nil {
		return messageContextResult{}, fmt.Errorf("commit message context: %w", err)
	}
	result.Items = items
	return result, nil
}
