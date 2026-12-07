//go:build integration

package conversation

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-SYNC-02 (ADR-0048 v2 §3) against PostgreSQL: tap accumulation with the
// 99-tap clamp, idempotent replay and conflicts on the insert-only ledger,
// clear without DELETE, the activity watermark without list order or
// version changes, the paginated "who reacted" sheet with anonymous former
// members, and tombstones.
func TestPostgresMessageReactionsAccumulateReplayAndPage(t *testing.T) {
	migrationURL := requireConversationEnvironment(t, "DATABASE_MIGRATION_URL")
	requireP408WritableIntegrationDatabase(t, migrationURL)
	poolURL := requireConversationEnvironment(t, "DATABASE_POOL_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 180*time.Second)
	defer cancel()
	if err := migrationrunner.Up(ctx, migrationURL); err != nil {
		t.Fatalf("apply message reaction migrations: %v", err)
	}
	migrationPool := openConversationPool(t, ctx, migrationURL)
	defer migrationPool.Close()
	apiPool := openConversationPool(t, ctx, poolURL)
	defer apiPool.Close()
	fixture := seedConversationFixture(t, ctx, migrationPool)
	if _, err := migrationPool.Exec(ctx, `
INSERT INTO tutorhub.class_enrollments (
    tenant_id, class_id, user_id, class_role, status, enrolled_by, joined_at
)
VALUES ($1, $2, $3, 'student', 'active', $4, now())`,
		fixture.tenantID, fixture.classID, fixture.thirdID, fixture.ownerID,
	); err != nil {
		t.Fatalf("enroll third member: %v", err)
	}
	service := newComposerIntegrationService(t, apiPool, false)
	owner := integrationAccess(fixture.tenantID, fixture.ownerID, policy.OrganizationRoleTeacher)
	student := integrationAccess(fixture.tenantID, fixture.studentID, policy.OrganizationRoleStudent)
	third := integrationAccess(fixture.tenantID, fixture.thirdID, policy.OrganizationRoleStudent)

	classResult, err := service.CreateClass(ctx, owner, fixture.classID)
	if err != nil {
		t.Fatalf("create class conversation: %v", err)
	}
	class := classResult.Conversation
	if view, err := service.Get(ctx, student, class.ID, GetInput{}); err != nil || !view.ViewerAccess.CanReactMessages {
		t.Fatalf("student view=%+v err=%v, want can_react_messages", view.ViewerAccess, err)
	}
	sent, err := service.SendMessage(ctx, owner, class.ID, SendMessageInput{
		ClientMessageID: uuid.New(), Content: "Cả lớp đọc bài 4 nhé",
	})
	if err != nil {
		t.Fatalf("send message: %v", err)
	}
	target := sent.Message
	if target.Reactions != nil {
		t.Fatalf("a fresh message carries no reactions: %+v", target.Reactions)
	}
	var updatedBefore time.Time
	if err := migrationPool.QueryRow(ctx,
		`SELECT updated_at FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2`,
		fixture.tenantID, class.ID).Scan(&updatedBefore); err != nil {
		t.Fatalf("read conversation order: %v", err)
	}
	baseline, err := service.ListMessages(ctx, owner, class.ID, MessageListInput{})
	if err != nil {
		t.Fatalf("baseline list: %v", err)
	}

	react := func(access AccessContext, input ReactionMutationInput) (MessageReactionsSummary, error) {
		return service.ApplyReactionMutation(ctx, access, class.ID, target.ID, input)
	}
	add := ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLike, Taps: 3,
	}
	first, err := react(student, add)
	if err != nil || first.Total != 3 || first.Mine.Counts[ReactionLike] != 3 ||
		first.Mine.Last == nil || *first.Mine.Last != ReactionLike ||
		first.AppliedTaps == nil || *first.AppliedTaps != 3 {
		t.Fatalf("first add=%+v err=%v", first, err)
	}
	replay, err := react(student, add)
	if err != nil || replay.Total != 3 || replay.AppliedTaps != nil {
		t.Fatalf("replay=%+v err=%v, want the current summary without applied_taps", replay, err)
	}
	conflicting := add
	conflicting.Taps = 4
	if _, err := react(student, conflicting); !errors.Is(err, ErrReactionIdempotencyConflict) {
		t.Fatalf("changed payload err=%v, want reaction idempotency conflict", err)
	}

	// The change reaches GET /changes without moving list order, the
	// message version or anyone's unread state.
	changes, err := service.ListChanges(ctx, owner, class.ID, ChangesInput{AfterSeq: baseline.ActivitySeq})
	if err != nil || len(changes.Items) != 1 || changes.Items[0].ID != target.ID ||
		changes.Items[0].Version != target.Version || changes.Items[0].Reactions == nil ||
		changes.Items[0].Reactions.Total != 3 || len(changes.Items[0].Reactions.Mine.Counts) != 0 {
		t.Fatalf("changes after reaction=%+v err=%v", changes, err)
	}
	var updatedAfter time.Time
	if err := migrationPool.QueryRow(ctx,
		`SELECT updated_at FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2`,
		fixture.tenantID, class.ID).Scan(&updatedAfter); err != nil || !updatedAfter.Equal(updatedBefore) {
		t.Fatalf("reaction moved conversation order %v -> %v err=%v", updatedBefore, updatedAfter, err)
	}

	// 99-tap clamp across keys; a capped add changes nothing.
	capped, err := react(student, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLove, Taps: 99,
	})
	if err != nil || capped.AppliedTaps == nil || *capped.AppliedTaps != 96 ||
		capped.Mine.Counts[ReactionLove] != 96 || capped.Total != 99 ||
		capped.Mine.Last == nil || *capped.Mine.Last != ReactionLove {
		t.Fatalf("clamped add=%+v err=%v", capped, err)
	}
	beforeNoop, err := service.ListMessages(ctx, owner, class.ID, MessageListInput{})
	if err != nil {
		t.Fatal(err)
	}
	noop, err := react(student, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionWow, Taps: 1,
	})
	if err != nil || noop.AppliedTaps == nil || *noop.AppliedTaps != 0 || noop.Total != 99 {
		t.Fatalf("capped add=%+v err=%v", noop, err)
	}
	afterNoop, err := service.ListMessages(ctx, owner, class.ID, MessageListInput{})
	if err != nil || afterNoop.ActivitySeq != beforeNoop.ActivitySeq {
		t.Fatalf("a capped add advanced the watermark %d -> %d err=%v",
			beforeNoop.ActivitySeq, afterNoop.ActivitySeq, err)
	}

	if _, err := react(owner, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLove, Taps: 2,
	}); err != nil {
		t.Fatalf("owner add: %v", err)
	}
	if _, err := react(third, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLove, Taps: 5,
	}); err != nil {
		t.Fatalf("third add: %v", err)
	}
	// The third member leaves: still counted, never identified.
	if _, err := migrationPool.Exec(ctx,
		`UPDATE tutorhub.memberships SET status = 'suspended' WHERE tenant_id = $1 AND user_id = $2`,
		fixture.tenantID, fixture.thirdID); err != nil {
		t.Fatalf("suspend third member: %v", err)
	}
	firstPage, err := service.ListMessageReactions(ctx, owner, class.ID, target.ID, ListReactionsInput{Limit: 1})
	if err != nil || firstPage.Viewer == nil || firstPage.Viewer.UserID == nil ||
		*firstPage.Viewer.UserID != fixture.ownerID || firstPage.Viewer.Total != 2 ||
		len(firstPage.Items) != 1 || firstPage.Items[0].UserID == nil ||
		*firstPage.Items[0].UserID != fixture.studentID || firstPage.Items[0].Total != 99 ||
		firstPage.NextCursor == "" {
		t.Fatalf("first reactor page=%+v err=%v", firstPage, err)
	}
	secondPage, err := service.ListMessageReactions(ctx, owner, class.ID, target.ID,
		ListReactionsInput{Limit: 1, Cursor: firstPage.NextCursor})
	if err != nil || secondPage.Viewer != nil || len(secondPage.Items) != 1 ||
		secondPage.Items[0].ActiveMember || secondPage.Items[0].UserID != nil ||
		secondPage.Items[0].DisplayName != nil || secondPage.Items[0].Total != 5 || secondPage.NextCursor != "" {
		t.Fatalf("second reactor page=%+v err=%v", secondPage, err)
	}
	love := ReactionLove
	filtered, err := service.ListMessageReactions(ctx, student, class.ID, target.ID,
		ListReactionsInput{ReactionKey: &love})
	if err != nil || filtered.Viewer == nil || filtered.Viewer.Total != 96 ||
		filtered.Viewer.Counts[ReactionLike] != 0 || len(filtered.Items) != 2 {
		t.Fatalf("love tab=%+v err=%v", filtered, err)
	}

	// Clear zeroes rows (no DELETE) and leaves others' reactions.
	cleared, err := react(student, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationClear,
	})
	if err != nil || len(cleared.Mine.Counts) != 0 || cleared.Mine.Last != nil ||
		cleared.Total != 7 || cleared.AppliedTaps != nil {
		t.Fatalf("clear=%+v err=%v", cleared, err)
	}
	var zeroRows int
	if err := migrationPool.QueryRow(ctx, `
SELECT count(*) FROM tutorhub.message_reactions
WHERE tenant_id = $1 AND message_id = $2 AND user_id = $3 AND tap_count = 0`,
		fixture.tenantID, target.ID, fixture.studentID).Scan(&zeroRows); err != nil || zeroRows != 2 {
		t.Fatalf("cleared rows=%d err=%v, want two zeroed rows", zeroRows, err)
	}
	again, err := react(student, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionHaha, Taps: 1,
	})
	if err != nil || again.Mine.Counts[ReactionHaha] != 1 || again.Total != 8 {
		t.Fatalf("react after clear=%+v err=%v", again, err)
	}

	// Constraints hold even for the migration owner.
	for name, statement := range map[string]string{
		"unknown key": `INSERT INTO tutorhub.message_reactions (tenant_id, conversation_id, message_id, user_id, reaction_key, tap_count, first_reacted_at, last_tapped_at, updated_at) VALUES ($1, $2, $3, $4, 'thumbs', 1, now(), now(), now())`,
		"over cap":    `INSERT INTO tutorhub.message_reactions (tenant_id, conversation_id, message_id, user_id, reaction_key, tap_count, first_reacted_at, last_tapped_at, updated_at) VALUES ($1, $2, $3, $4, 'sad', 100, now(), now(), now())`,
		"clear shape": `INSERT INTO tutorhub.message_reaction_mutations (tenant_id, actor_user_id, client_mutation_id, conversation_id, message_id, operation, reaction_key, taps, request_fingerprint, created_at) VALUES ($1, $4, gen_random_uuid(), $2, $3, 'clear', 'like', NULL, decode(repeat('00', 32), 'hex'), now())`,
	} {
		if _, err := migrationPool.Exec(ctx, statement,
			fixture.tenantID, class.ID, target.ID, fixture.ownerID); err == nil {
			t.Fatalf("%s must violate the 000062 constraints", name)
		}
	}

	// A recalled message accepts no reactions and lists none.
	if _, err := service.DeleteMessage(ctx, owner, class.ID, target.ID,
		DeleteMessageInput{ExpectedVersion: target.Version}); err != nil {
		t.Fatalf("recall target: %v", err)
	}
	if _, err := react(owner, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLike, Taps: 1,
	}); !errors.Is(err, ErrMessageDeleted) {
		t.Fatalf("react to tombstone err=%v", err)
	}
	if _, err := react(student, add); !errors.Is(err, ErrMessageDeleted) {
		t.Fatalf("replay on tombstone err=%v, want message_deleted", err)
	}
	if _, err := service.ListMessageReactions(ctx, owner, class.ID, target.ID, ListReactionsInput{}); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("list tombstone reactions err=%v", err)
	}
	for _, item := range mustListMessages(t, ctx, service, owner, class.ID) {
		if item.ID == target.ID && item.Reactions != nil {
			t.Fatalf("tombstone exposes reactions: %+v", item.Reactions)
		}
	}
	if _, err := react(student, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationClear,
	}); err == nil {
		t.Fatal("unknown message must be rejected")
	}
}
