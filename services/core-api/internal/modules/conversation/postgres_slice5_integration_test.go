//go:build integration

package conversation

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-SYNC-05A (ADR-0048 v2 §6) against PostgreSQL: the class student-pin
// switch (authority, kind/read-only/forbidden errors, idempotency, pin and
// pin_on_create under the switch, no shared watermark), the author
// unseen-reaction indicator (own messages only, self reactions ignored,
// hidden messages dropped, the 99 cap source, newest message, message and
// change pages, monotonic acknowledgement that works in archived classes
// without touching unread state), the 000065 constraints and the runtime
// role's zero-DELETE boundary.
func TestPostgresClassPinSettingsAndUnseenReactions(t *testing.T) {
	migrationURL := requireConversationEnvironment(t, "DATABASE_MIGRATION_URL")
	requireP408WritableIntegrationDatabase(t, migrationURL)
	poolURL := requireConversationEnvironment(t, "DATABASE_POOL_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 180*time.Second)
	defer cancel()
	if err := migrationrunner.Up(ctx, migrationURL); err != nil {
		t.Fatalf("apply slice 5 migrations: %v", err)
	}
	migrationPool := openConversationPool(t, ctx, migrationURL)
	defer migrationPool.Close()
	apiPool := openConversationPool(t, ctx, poolURL)
	defer apiPool.Close()
	fixture := seedConversationFixture(t, ctx, migrationPool)
	service := newComposerIntegrationService(t, apiPool, false)
	owner := integrationAccess(fixture.tenantID, fixture.ownerID, policy.OrganizationRoleTeacher)
	student := integrationAccess(fixture.tenantID, fixture.studentID, policy.OrganizationRoleStudent)
	outsider := integrationAccess(fixture.tenantID, fixture.thirdID, policy.OrganizationRoleStudent)
	foreign := integrationAccess(fixture.foreignTenantID, fixture.foreignOwnerID, policy.OrganizationRoleTeacher)

	classResult, err := service.CreateClass(ctx, owner, fixture.classID)
	if err != nil {
		t.Fatalf("create class conversation: %v", err)
	}
	class := classResult.Conversation
	if class.AllowMemberPins == nil || *class.AllowMemberPins || !class.ViewerAccess.CanManagePinSettings ||
		!class.ViewerAccess.CanPinMessages || class.UnseenReactionCount == nil || *class.UnseenReactionCount != 0 {
		t.Fatalf("created class projection=%+v", class)
	}
	studentView, err := service.Get(ctx, student, class.ID, GetInput{})
	if err != nil || studentView.AllowMemberPins == nil || *studentView.AllowMemberPins ||
		studentView.ViewerAccess.CanManagePinSettings || studentView.ViewerAccess.CanPinMessages {
		t.Fatalf("student class projection=%+v err=%v", studentView.ViewerAccess, err)
	}
	send := func(access AccessContext, content string) Message {
		t.Helper()
		result, err := service.SendMessage(ctx, access, class.ID, SendMessageInput{
			ClientMessageID: uuid.New(), Content: content,
		})
		if err != nil {
			t.Fatalf("send %q: %v", content, err)
		}
		return result.Message
	}
	studentMessage := send(student, "Em hỏi bài 3")
	if _, err := service.SetMessagePin(ctx, student, class.ID, studentMessage.ID, PinMessageInput{Pinned: true}); !errors.Is(err, ErrPinForbidden) {
		t.Fatalf("student pin before the switch err=%v", err)
	}
	pollInput := func() SendMessageInput {
		return SendMessageInput{ClientMessageID: uuid.New(), Embed: &MessageEmbedInput{
			Kind: EmbedKindPoll, Poll: &PollEmbedInput{
				Question: "Học nhóm tối nay?", Options: []string{"Có", "Không"}, PinOnCreate: true,
			},
		}}
	}
	if _, err := service.SendMessage(ctx, student, class.ID, pollInput()); !errors.Is(err, ErrPinForbidden) {
		t.Fatalf("student pin_on_create before the switch err=%v", err)
	}

	// Authority and kind errors; outsiders learn nothing.
	if _, err := service.UpdateClassSettings(ctx, student, class.ID, ClassSettingsInput{AllowMemberPins: true}); !errors.Is(err, ErrPinSettingsForbidden) {
		t.Fatalf("student settings err=%v", err)
	}
	if _, err := service.UpdateClassSettings(ctx, outsider, class.ID, ClassSettingsInput{AllowMemberPins: true}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("unenrolled member settings err=%v", err)
	}
	if _, err := service.UpdateClassSettings(ctx, foreign, class.ID, ClassSettingsInput{AllowMemberPins: true}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("foreign tenant settings err=%v", err)
	}
	directResult, err := service.CreateDirect(ctx, owner, fixture.studentEmail)
	if err != nil {
		t.Fatalf("create direct conversation: %v", err)
	}
	direct := directResult.Conversation
	if direct.AllowMemberPins != nil || direct.ViewerAccess.CanManagePinSettings || direct.UnseenReactionCount == nil {
		t.Fatalf("direct projection=%+v", direct)
	}
	if _, err := service.UpdateClassSettings(ctx, owner, direct.ID, ClassSettingsInput{AllowMemberPins: true}); !errors.Is(err, ErrKindMismatch) {
		t.Fatalf("direct settings err=%v", err)
	}
	if _, err := service.UpdateClassSettings(ctx, outsider, direct.ID, ClassSettingsInput{AllowMemberPins: true}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("direct outsider settings err=%v", err)
	}
	if _, err := service.MarkReactionsRead(ctx, outsider, direct.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("direct outsider reads err=%v", err)
	}
	if _, err := service.MarkReactionsRead(ctx, outsider, class.ID); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("unenrolled member reads err=%v", err)
	}

	// The switch: idempotent, no shared watermark, students pin and unpin.
	before := listSlice5Page(t, ctx, service, owner, class.ID)
	enabled, err := service.UpdateClassSettings(ctx, owner, class.ID, ClassSettingsInput{AllowMemberPins: true})
	if err != nil || enabled.AllowMemberPins == nil || !*enabled.AllowMemberPins ||
		enabled.LastMessage == nil || enabled.UnseenReactionCount == nil ||
		enabled.ActivitySeq != before.ActivitySeq {
		t.Fatalf("enable switch=%+v err=%v", enabled, err)
	}
	readSettings := func() (bool, time.Time, uuid.UUID) {
		t.Helper()
		var allowed bool
		var updatedAt time.Time
		var updatedBy uuid.UUID
		if err := migrationPool.QueryRow(ctx, `
SELECT allow_member_pins, updated_at, updated_by_user_id
FROM tutorhub.class_conversation_settings
WHERE tenant_id = $1 AND conversation_id = $2`, fixture.tenantID, class.ID,
		).Scan(&allowed, &updatedAt, &updatedBy); err != nil {
			t.Fatalf("read class settings row: %v", err)
		}
		return allowed, updatedAt, updatedBy
	}
	allowed, firstUpdatedAt, updatedBy := readSettings()
	if !allowed || updatedBy != fixture.ownerID {
		t.Fatalf("settings row allowed=%v by=%s", allowed, updatedBy)
	}
	if _, err := service.UpdateClassSettings(ctx, owner, class.ID, ClassSettingsInput{AllowMemberPins: true}); err != nil {
		t.Fatalf("idempotent enable: %v", err)
	}
	if _, againUpdatedAt, _ := readSettings(); !againUpdatedAt.Equal(firstUpdatedAt) {
		t.Fatalf("idempotent enable moved updated_at %s -> %s", firstUpdatedAt, againUpdatedAt)
	}
	studentView, err = service.Get(ctx, student, class.ID, GetInput{})
	if err != nil || !studentView.ViewerAccess.CanPinMessages || studentView.ViewerAccess.CanManagePinSettings ||
		studentView.AllowMemberPins == nil || !*studentView.AllowMemberPins {
		t.Fatalf("student projection with the switch=%+v err=%v", studentView.ViewerAccess, err)
	}
	if listed, err := service.List(ctx, student, ListInput{}); err != nil {
		t.Fatalf("student list: %v", err)
	} else {
		found := false
		for _, item := range listed.Items {
			if item.ID == class.ID {
				found = item.ViewerAccess.CanPinMessages && item.AllowMemberPins != nil && *item.AllowMemberPins
			}
		}
		if !found {
			t.Fatalf("student list projection misses the switch: %+v", listed.Items)
		}
	}
	if pinned, err := service.SetMessagePin(ctx, student, class.ID, studentMessage.ID, PinMessageInput{Pinned: true}); err != nil || pinned.Pinned == nil {
		t.Fatalf("student pin with the switch=%+v err=%v", pinned, err)
	}
	if unpinned, err := service.SetMessagePin(ctx, student, class.ID, studentMessage.ID, PinMessageInput{Pinned: false}); err != nil || unpinned.Pinned != nil {
		t.Fatalf("student unpin with the switch=%+v err=%v", unpinned, err)
	}
	studentPoll, err := service.SendMessage(ctx, student, class.ID, pollInput())
	if err != nil || studentPoll.Message.Pinned == nil {
		t.Fatalf("student pin_on_create with the switch=%+v err=%v", studentPoll.Message.Pinned, err)
	}
	if _, err := service.UpdateClassSettings(ctx, owner, class.ID, ClassSettingsInput{AllowMemberPins: false}); err != nil {
		t.Fatalf("disable switch: %v", err)
	}
	if _, err := service.SetMessagePin(ctx, student, class.ID, studentMessage.ID, PinMessageInput{Pinned: true}); !errors.Is(err, ErrPinForbidden) {
		t.Fatalf("student pin after disabling err=%v", err)
	}

	// Unseen reactions on the owner's own messages.
	first := send(owner, "Bài 1 của cô")
	second := send(owner, "Bài 2 của cô")
	react := func(access AccessContext, messageID uuid.UUID, key ReactionKey) {
		t.Helper()
		if _, err := service.ApplyReactionMutation(ctx, access, class.ID, messageID, ReactionMutationInput{
			ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: key, Taps: 1,
		}); err != nil {
			t.Fatalf("react: %v", err)
		}
	}
	unseenOf := func(access AccessContext) (int, *uuid.UUID) {
		t.Helper()
		item, err := service.Get(ctx, access, class.ID, GetInput{})
		if err != nil || item.UnseenReactionCount == nil {
			t.Fatalf("get unseen=%+v err=%v", item.UnseenReactionCount, err)
		}
		return *item.UnseenReactionCount, item.UnseenReactionMessageID
	}
	// MSG-SYNC-05C: the newest unseen reaction and its (active) reactor.
	var studentName string
	if err := migrationPool.QueryRow(ctx,
		`SELECT display_name FROM tutorhub.users WHERE id = $1`, fixture.studentID,
	).Scan(&studentName); err != nil {
		t.Fatalf("read student display name: %v", err)
	}
	expectLatest := func(label string, key *ReactionKey, actor *MessageAuthor, want ReactionKey) {
		t.Helper()
		if key == nil || *key != want || actor == nil || actor.UserID != fixture.studentID ||
			actor.DisplayName != studentName {
			t.Fatalf("%s: latest key=%v actor=%+v, want %q by the student", label, key, actor, want)
		}
	}
	latestOf := func(access AccessContext) (*ReactionKey, *MessageAuthor) {
		t.Helper()
		item, err := service.Get(ctx, access, class.ID, GetInput{})
		if err != nil {
			t.Fatalf("get latest unseen reaction: %v", err)
		}
		return item.UnseenReactionKey, item.UnseenReactionActor
	}
	react(owner, second.ID, ReactionLove)
	react(owner, studentMessage.ID, ReactionLike)
	if count, newest := unseenOf(owner); count != 0 || newest != nil {
		t.Fatalf("self reactions must never count: count=%d newest=%v", count, newest)
	}
	if key, actor := latestOf(owner); key != nil || actor != nil {
		t.Fatalf("self reactions must never name a reaction: key=%v actor=%+v", key, actor)
	}
	baseline := listSlice5Page(t, ctx, service, owner, class.ID)
	react(student, first.ID, ReactionLike)
	if count, newest := unseenOf(owner); count != 1 || newest == nil || *newest != first.ID {
		t.Fatalf("one unseen: count=%d newest=%v", count, newest)
	}
	key, actor := latestOf(owner)
	expectLatest("one unseen", key, actor, ReactionLike)
	if count, _ := unseenOf(student); count != 1 {
		t.Fatalf("owner's reaction on the student's message: student count=%d", count)
	}
	if key, actor := latestOf(student); key == nil || *key != ReactionLike || actor == nil || actor.UserID != fixture.ownerID {
		t.Fatalf("student's latest unseen: key=%v actor=%+v", key, actor)
	}
	react(student, second.ID, ReactionHaha)
	page := listSlice5Page(t, ctx, service, owner, class.ID)
	if page.UnseenReactionCount != 2 || page.UnseenReactionMessageID == nil || *page.UnseenReactionMessageID != second.ID {
		t.Fatalf("message page unseen=%d newest=%v", page.UnseenReactionCount, page.UnseenReactionMessageID)
	}
	expectLatest("message page", page.UnseenReactionKey, page.UnseenReactionActor, ReactionHaha)
	delta, err := service.ListChanges(ctx, owner, class.ID, ChangesInput{AfterSeq: baseline.ActivitySeq})
	if err != nil || !delta.UnreadComputed || delta.UnseenReactionCount != 2 ||
		delta.UnseenReactionMessageID == nil || *delta.UnseenReactionMessageID != second.ID {
		t.Fatalf("non-idle changes unseen=%d newest=%v err=%v", delta.UnseenReactionCount, delta.UnseenReactionMessageID, err)
	}
	expectLatest("non-idle changes", delta.UnseenReactionKey, delta.UnseenReactionActor, ReactionHaha)
	// A newer tap on the older message names that tap, not the newer message.
	react(student, first.ID, ReactionSad)
	key, actor = latestOf(owner)
	expectLatest("newest tap wins", key, actor, ReactionSad)
	delta, err = service.ListChanges(ctx, owner, class.ID, ChangesInput{AfterSeq: delta.ActivitySeq})
	if err != nil || !delta.UnreadComputed {
		t.Fatalf("changes after a newer tap: %+v err=%v", delta, err)
	}
	expectLatest("changes after a newer tap", delta.UnseenReactionKey, delta.UnseenReactionActor, ReactionSad)
	idle, err := service.ListChanges(ctx, owner, class.ID, ChangesInput{AfterSeq: delta.ActivitySeq})
	if err != nil || idle.UnreadComputed || idle.UnseenReactionCount != 0 ||
		idle.UnseenReactionKey != nil || idle.UnseenReactionActor != nil {
		t.Fatalf("idle changes must not compute the indicator: %+v err=%v", idle, err)
	}
	hide := true
	if _, err := service.UpdateViewerMarks(ctx, owner, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{second.ID}, Hidden: &hide,
	}); err != nil {
		t.Fatalf("hide second: %v", err)
	}
	if count, newest := unseenOf(owner); count != 1 || newest == nil || *newest != first.ID {
		t.Fatalf("hidden messages must not count: count=%d newest=%v", count, newest)
	}
	key, actor = latestOf(owner)
	expectLatest("hidden messages never name a reaction", key, actor, ReactionSad)

	// Acknowledging: monotonic, private, no shared or unread side effects.
	studentUnreadBefore := listSlice5Page(t, ctx, service, student, class.ID).UnreadCount
	var activityBefore int64
	var updatedBefore time.Time
	if err := migrationPool.QueryRow(ctx, `
SELECT activity_seq, updated_at FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2`,
		fixture.tenantID, class.ID,
	).Scan(&activityBefore, &updatedBefore); err != nil {
		t.Fatalf("read conversation watermark: %v", err)
	}
	acknowledged, err := service.MarkReactionsRead(ctx, owner, class.ID)
	if err != nil || acknowledged.UnseenReactionCount != 0 || acknowledged.SeenAt.IsZero() {
		t.Fatalf("acknowledge=%+v err=%v", acknowledged, err)
	}
	if count, newest := unseenOf(owner); count != 0 || newest != nil {
		t.Fatalf("after acknowledging count=%d newest=%v", count, newest)
	}
	if key, actor := latestOf(owner); key != nil || actor != nil {
		t.Fatalf("after acknowledging key=%v actor=%+v", key, actor)
	}
	var activityAfter int64
	var updatedAfter time.Time
	if err := migrationPool.QueryRow(ctx, `
SELECT activity_seq, updated_at FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2`,
		fixture.tenantID, class.ID,
	).Scan(&activityAfter, &updatedAfter); err != nil {
		t.Fatalf("reread conversation watermark: %v", err)
	}
	if activityAfter != activityBefore || !updatedAfter.Equal(updatedBefore) {
		t.Fatalf("acknowledging moved activity_seq %d->%d or updated_at", activityBefore, activityAfter)
	}
	if unread := listSlice5Page(t, ctx, service, student, class.ID).UnreadCount; unread != studentUnreadBefore {
		t.Fatalf("acknowledging changed another member's unread %d->%d", studentUnreadBefore, unread)
	}
	if count, _ := unseenOf(student); count != 1 {
		t.Fatalf("acknowledging is per viewer: student count=%d", count)
	}
	again, err := service.MarkReactionsRead(ctx, owner, class.ID)
	if err != nil || again.SeenAt.Before(acknowledged.SeenAt) {
		t.Fatalf("acknowledging moved backwards %s -> %s err=%v", acknowledged.SeenAt, again.SeenAt, err)
	}
	react(student, first.ID, ReactionWow)
	if count, newest := unseenOf(owner); count != 1 || newest == nil || *newest != first.ID {
		t.Fatalf("a newer reaction is unseen again: count=%d newest=%v", count, newest)
	}
	key, actor = latestOf(owner)
	expectLatest("a newer reaction after acknowledging", key, actor, ReactionWow)

	// Archived classes stay acknowledgeable but read only for settings.
	if _, err := migrationPool.Exec(ctx, `
UPDATE tutorhub.classes
SET archived_from_status = status, status = 'archived', archived_at = now(),
    version = version + 1, updated_at = now()
WHERE tenant_id = $1 AND id = $2`, fixture.tenantID, fixture.classID,
	); err != nil {
		t.Fatalf("archive class: %v", err)
	}
	if _, err := service.UpdateClassSettings(ctx, owner, class.ID, ClassSettingsInput{AllowMemberPins: true}); !errors.Is(err, ErrReadOnly) {
		t.Fatalf("archived class settings err=%v", err)
	}
	if _, err := service.UpdateClassSettings(ctx, student, class.ID, ClassSettingsInput{AllowMemberPins: true}); !errors.Is(err, ErrReadOnly) {
		t.Fatalf("archived class student settings err=%v", err)
	}
	if _, err := service.MarkReactionsRead(ctx, owner, class.ID); err != nil {
		t.Fatalf("archived class acknowledge: %v", err)
	}
	archivedView, err := service.Get(ctx, owner, class.ID, GetInput{})
	if err != nil || archivedView.ViewerAccess.CanManagePinSettings || archivedView.ViewerAccess.CanPinMessages ||
		archivedView.UnseenReactionCount == nil || *archivedView.UnseenReactionCount != 0 {
		t.Fatalf("archived projection=%+v err=%v", archivedView, err)
	}

	// 000065 constraints.
	var constraintError *pgconn.PgError
	_, err = migrationPool.Exec(ctx, `
INSERT INTO tutorhub.conversation_reaction_reads (tenant_id, conversation_id, user_id, seen_at, updated_at)
VALUES ($1, $2, $3, now(), now() - interval '1 second')`, fixture.tenantID, class.ID, fixture.thirdID)
	if !errors.As(err, &constraintError) || constraintError.Code != "23514" {
		t.Fatalf("seen_at after updated_at err=%v", err)
	}
	_, err = migrationPool.Exec(ctx, `
INSERT INTO tutorhub.class_conversation_settings (tenant_id, conversation_id, updated_by_user_id)
VALUES ($1, $2, $3)`, fixture.foreignTenantID, class.ID, fixture.foreignOwnerID)
	if !errors.As(err, &constraintError) || constraintError.Code != "23503" {
		t.Fatalf("cross-tenant settings row err=%v", err)
	}

	assertSlice5RuntimeRoleCannotDelete(t, ctx, migrationURL)
}

func listSlice5Page(
	t *testing.T,
	ctx context.Context,
	service *Service,
	access AccessContext,
	conversationID uuid.UUID,
) MessagePage {
	t.Helper()
	page, err := service.ListMessages(ctx, access, conversationID, MessageListInput{})
	if err != nil {
		t.Fatalf("list messages: %v", err)
	}
	return page
}

// assertSlice5RuntimeRoleCannotDelete probes the exact runtime role. The
// shared CI DATABASE_POOL_URL may be the owner role, so the probe runs only
// against DATABASE_CONVERSATION_ACL_TEST_URL and inside a rolled-back
// transaction.
func assertSlice5RuntimeRoleCannotDelete(t *testing.T, ctx context.Context, migrationURL string) {
	t.Helper()
	aclURL := strings.TrimSpace(os.Getenv("DATABASE_CONVERSATION_ACL_TEST_URL"))
	if aclURL == "" {
		t.Log("DATABASE_CONVERSATION_ACL_TEST_URL is not configured; skipping the runtime DELETE probe")
		return
	}
	if strings.EqualFold(strings.TrimSpace(os.Getenv("CONVERSATION_ACL_TEST_BOOTSTRAP")), "true") {
		if !strings.EqualFold(strings.TrimSpace(os.Getenv("CI")), "true") {
			t.Fatal("conversation ACL test bootstrap is restricted to CI")
		}
		requireConversationACLBootstrapDatabase(t, migrationURL)
		migrationPool := openConversationPool(t, ctx, migrationURL)
		provisionConversationACLTestRole(t, ctx, migrationPool)
		migrationPool.Close()
	}
	aclPool := openConversationPool(t, ctx, aclURL)
	defer aclPool.Close()
	for _, statement := range []string{
		`DELETE FROM tutorhub.class_conversation_settings WHERE tenant_id = $1`,
		`DELETE FROM tutorhub.conversation_reaction_reads WHERE tenant_id = $1`,
		`UPDATE tutorhub.class_conversation_settings SET conversation_id = conversation_id WHERE tenant_id = $1`,
		`UPDATE tutorhub.conversation_reaction_reads SET user_id = user_id WHERE tenant_id = $1`,
	} {
		transaction, err := aclPool.Begin(ctx)
		if err != nil {
			t.Fatalf("begin runtime ACL probe: %v", err)
		}
		_, err = transaction.Exec(ctx, statement, uuid.New())
		_ = transaction.Rollback(context.Background())
		var privilegeError *pgconn.PgError
		if !errors.As(err, &privilegeError) || privilegeError.Code != "42501" {
			t.Fatalf("runtime role was not denied %q: %v", statement, err)
		}
	}
}
