package conversation

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-UX-POLISH-01 (ADR-0053, migration 000073): presence storage, the
// direct-chat peer projection and viewer-scoped shared media counts. Like
// every message path (P4-08) nothing here writes audit_events or
// outbox_events, and nothing is logged.

// presenceTouchSQL records activity for an active member: one row per
// (tenant, member), written at most once per presenceWriteInterval and
// never while the member does not share presence (data minimization). The
// membership/user join keeps a departed or disabled member from writing.
const presenceTouchSQL = `INSERT INTO tutorhub.member_presence AS presence (
    tenant_id, user_id, last_active_at, share_presence, updated_at
)
SELECT member.tenant_id, member.user_id, now(), true, now()
FROM tutorhub.memberships AS member
JOIN tutorhub.users AS person
  ON person.id = member.user_id
WHERE member.tenant_id = $1
  AND member.user_id = $2
  AND member.status = 'active'
  AND person.status = 'active'
ON CONFLICT (tenant_id, user_id)
DO UPDATE SET
    last_active_at = EXCLUDED.last_active_at,
    updated_at = greatest(EXCLUDED.updated_at, presence.updated_at)
WHERE presence.share_presence
  AND presence.last_active_at < EXCLUDED.last_active_at - interval '60 seconds'`

// RecordPresence is the foreground heartbeat: it reauthorizes the viewer,
// applies the throttled write and returns the viewer's sharing choice.
func (repository *PostgresRepository) RecordPresence(
	ctx context.Context,
	access AccessContext,
) (PresenceState, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return PresenceState{}, fmt.Errorf("begin presence heartbeat: %w", err)
	}
	defer rollback(transaction)
	access, err = repository.requirePresenceScope(queryContext, transaction, access)
	if err != nil {
		return PresenceState{}, err
	}
	if _, err := transaction.Exec(
		queryContext, presenceTouchSQL, access.TenantID, access.ActorID,
	); err != nil {
		return PresenceState{}, fmt.Errorf("record presence: %w", err)
	}
	state, err := loadPresenceState(queryContext, transaction, access)
	if err != nil {
		return PresenceState{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return PresenceState{}, fmt.Errorf("commit presence heartbeat: %w", err)
	}
	return state, nil
}

// UpdatePresence stores the viewer's sharing choice. Turning sharing on
// also records activity now, so the member reads as online right away.
func (repository *PostgresRepository) UpdatePresence(
	ctx context.Context,
	access AccessContext,
	share bool,
) (PresenceState, error) {
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return PresenceState{}, fmt.Errorf("begin presence settings: %w", err)
	}
	defer rollback(transaction)
	access, err = repository.requirePresenceScope(queryContext, transaction, access)
	if err != nil {
		return PresenceState{}, err
	}
	if _, err := transaction.Exec(
		queryContext,
		`INSERT INTO tutorhub.member_presence AS presence (
    tenant_id, user_id, last_active_at, share_presence, updated_at
)
VALUES ($1, $2, now(), $3, now())
ON CONFLICT (tenant_id, user_id)
DO UPDATE SET
    share_presence = EXCLUDED.share_presence,
    last_active_at = CASE
        WHEN EXCLUDED.share_presence THEN EXCLUDED.last_active_at
        ELSE presence.last_active_at
    END,
    updated_at = greatest(EXCLUDED.updated_at, presence.updated_at)
WHERE presence.share_presence IS DISTINCT FROM EXCLUDED.share_presence`,
		access.TenantID,
		access.ActorID,
		share,
	); err != nil {
		return PresenceState{}, fmt.Errorf("store presence settings: %w", err)
	}
	state, err := loadPresenceState(queryContext, transaction, access)
	if err != nil {
		return PresenceState{}, err
	}
	if err := transaction.Commit(queryContext); err != nil {
		return PresenceState{}, fmt.Errorf("commit presence settings: %w", err)
	}
	return state, nil
}

// TouchPresence is the send/read piggyback: one throttled statement in its
// own short transaction, after the message work already committed.
func (repository *PostgresRepository) TouchPresence(
	ctx context.Context,
	access AccessContext,
) error {
	if access.TenantID == uuid.Nil || access.ActorID == uuid.Nil {
		return ErrAccessDenied
	}
	queryContext, cancel := context.WithTimeout(ctx, repository.queryTimeout)
	defer cancel()
	transaction, err := repository.database.Begin(queryContext)
	if err != nil {
		return fmt.Errorf("begin presence touch: %w", err)
	}
	defer rollback(transaction)
	if _, err := transaction.Exec(
		queryContext, presenceTouchSQL, access.TenantID, access.ActorID,
	); err != nil {
		return fmt.Errorf("touch presence: %w", err)
	}
	if err := transaction.Commit(queryContext); err != nil {
		return fmt.Errorf("commit presence touch: %w", err)
	}
	return nil
}

// requirePresenceScope is the active member gate plus the conversations
// feature switch: presence only exists as part of Messages.
func (repository *PostgresRepository) requirePresenceScope(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
) (AccessContext, error) {
	access, err := repository.requireActiveScope(ctx, transaction, access)
	if err != nil {
		return AccessContext{}, err
	}
	if err := repository.controls.RequireFeature(
		ctx, transaction, access.TenantID, featurecontrol.FeatureConversations,
	); err != nil {
		return AccessContext{}, err
	}
	return access, nil
}

func loadPresenceState(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
) (PresenceState, error) {
	state := PresenceState{SharePresence: true}
	err := transaction.QueryRow(
		ctx,
		`SELECT share_presence
FROM tutorhub.member_presence
WHERE tenant_id = $1 AND user_id = $2`,
		access.TenantID,
		access.ActorID,
	).Scan(&state.SharePresence)
	if errors.Is(err, pgx.ErrNoRows) {
		return PresenceState{SharePresence: true}, nil
	}
	if err != nil {
		return PresenceState{}, fmt.Errorf("load presence settings: %w", err)
	}
	return state, nil
}

// applyPeerPresence projects the coarse status of the other member of
// every direct conversation on the page with one query. A peer that is no
// longer an active member (or whose account is not active) gets no
// projection at all (ADR-0040); reciprocity hides the status whenever the
// viewer or the peer does not share.
func applyPeerPresence(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	items []Conversation,
) error {
	peers := make([]uuid.UUID, 0, len(items)+1)
	for index := range items {
		item := &items[index]
		item.PeerPresence = nil
		if item.Kind == KindDirect && item.directPeerActive && item.directPeerID != uuid.Nil {
			peers = append(peers, item.directPeerID)
		}
	}
	if len(peers) == 0 {
		return nil
	}
	rows, err := transaction.Query(
		ctx,
		`SELECT
    presence.user_id,
    presence.share_presence,
    greatest(0, floor(extract(epoch FROM now() - presence.last_active_at)))::bigint
FROM tutorhub.member_presence AS presence
JOIN tutorhub.memberships AS member
  ON member.tenant_id = presence.tenant_id
 AND member.user_id = presence.user_id
JOIN tutorhub.users AS person
  ON person.id = presence.user_id
WHERE presence.tenant_id = $1
  AND presence.user_id = ANY($2::uuid[])
  AND member.status = 'active'
  AND person.status = 'active'`,
		access.TenantID,
		append(peers, access.ActorID),
	)
	if err != nil {
		return fmt.Errorf("query peer presence: %w", err)
	}
	defer rows.Close()
	type storedPresence struct {
		share    bool
		inactive time.Duration
	}
	stored := make(map[uuid.UUID]storedPresence, len(peers)+1)
	for rows.Next() {
		var userID uuid.UUID
		var share bool
		var inactiveSeconds int64
		if err := rows.Scan(&userID, &share, &inactiveSeconds); err != nil {
			return fmt.Errorf("scan peer presence: %w", err)
		}
		stored[userID] = storedPresence{
			share: share, inactive: time.Duration(inactiveSeconds) * time.Second,
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("iterate peer presence: %w", err)
	}
	viewer, viewerKnown := stored[access.ActorID]
	viewerShares := !viewerKnown || viewer.share
	for index := range items {
		item := &items[index]
		if item.Kind != KindDirect || !item.directPeerActive || item.directPeerID == uuid.Nil {
			continue
		}
		peer, peerKnown := stored[item.directPeerID]
		projection := projectPeerPresence(viewerShares, peer.share, peerKnown, peer.inactive)
		item.PeerPresence = &projection
	}
	return nil
}

// applySharedMediaCounts counts the photos and files the viewer can still
// see in the conversation: attached files of active messages above the
// viewer's delete-history watermark that the viewer did not hide.
func applySharedMediaCounts(
	ctx context.Context,
	transaction pgx.Tx,
	access AccessContext,
	item *Conversation,
	afterSequence int64,
) error {
	var counts SharedMediaCounts
	if err := transaction.QueryRow(
		ctx,
		`SELECT
    count(*) FILTER (WHERE attachment.kind = 'image'),
    count(*) FILTER (WHERE attachment.kind <> 'image')
FROM tutorhub.message_attachments AS attachment
JOIN tutorhub.messages AS message
  ON message.tenant_id = attachment.tenant_id
 AND message.conversation_id = attachment.conversation_id
 AND message.id = attachment.message_id
WHERE attachment.tenant_id = $1
  AND attachment.conversation_id = $2
  AND attachment.state = 'attached'
  AND message.state = 'active'
  AND message.sequence > $3
  AND NOT EXISTS (
      SELECT 1
      FROM tutorhub.message_user_marks AS viewer_mark
      WHERE viewer_mark.tenant_id = message.tenant_id
        AND viewer_mark.user_id = $4
        AND viewer_mark.conversation_id = message.conversation_id
        AND viewer_mark.message_id = message.id
        AND viewer_mark.hidden
  )`,
		access.TenantID,
		item.ID,
		afterSequence,
		access.ActorID,
	).Scan(&counts.Images, &counts.Files); err != nil {
		return fmt.Errorf("count shared conversation media: %w", err)
	}
	item.SharedMediaCounts = &counts
	return nil
}
