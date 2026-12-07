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

// MSG-SYNC-01 (ADR-0048 v2 §2) against PostgreSQL: reply-by-ID with a
// read-time projection that never leaks a recalled original, author recall
// inside 24 hours vs. moderator removal, the activity_seq/change_seq delta,
// context windows, last_message and the 000061 constraints.
func TestPostgresMessageSyncReplyRecallModerationAndDelta(t *testing.T) {
	migrationURL := requireConversationEnvironment(t, "DATABASE_MIGRATION_URL")
	requireP408WritableIntegrationDatabase(t, migrationURL)
	poolURL := requireConversationEnvironment(t, "DATABASE_POOL_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 180*time.Second)
	defer cancel()
	if err := migrationrunner.Up(ctx, migrationURL); err != nil {
		t.Fatalf("apply message sync migrations: %v", err)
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

	classResult, err := service.CreateClass(ctx, owner, fixture.classID)
	if err != nil {
		t.Fatalf("create class conversation: %v", err)
	}
	class := classResult.Conversation
	if ownerView, err := service.Get(ctx, owner, class.ID, GetInput{}); err != nil ||
		!ownerView.ViewerAccess.CanModerateMessages {
		t.Fatalf("class owner view=%+v err=%v, want can_moderate_messages", ownerView.ViewerAccess, err)
	}
	if studentView, err := service.Get(ctx, student, class.ID, GetInput{}); err != nil ||
		studentView.ViewerAccess.CanModerateMessages {
		t.Fatalf("student view=%+v err=%v, want no moderation", studentView.ViewerAccess, err)
	}

	send := func(access AccessContext, conversationID uuid.UUID, content string, replyTo *uuid.UUID) Message {
		t.Helper()
		sent, err := service.SendMessage(ctx, access, conversationID, SendMessageInput{
			ClientMessageID: uuid.New(), Content: content, ReplyToMessageID: replyTo,
		})
		if err != nil || !sent.Created {
			t.Fatalf("send %q: result=%+v err=%v", content, sent, err)
		}
		return sent.Message
	}
	original := send(student, class.ID, "Bài 3 em làm *đúng* chưa ạ?", nil)
	baseline, err := service.ListMessages(ctx, student, class.ID, MessageListInput{})
	if err != nil || baseline.ActivitySeq != original.ChangeSeq || original.ChangeSeq < 1 {
		t.Fatalf("baseline watermark=%d change_seq=%d err=%v", baseline.ActivitySeq, original.ChangeSeq, err)
	}
	if idle, err := service.ListChanges(ctx, student, class.ID, ChangesInput{AfterSeq: baseline.ActivitySeq}); err != nil ||
		len(idle.Items) != 0 || idle.ResetRequired || idle.UnreadComputed || idle.ActivitySeq != baseline.ActivitySeq {
		t.Fatalf("idle changes=%+v err=%v", idle, err)
	}
	if ahead, err := service.ListChanges(ctx, student, class.ID, ChangesInput{AfterSeq: baseline.ActivitySeq + 1}); err != nil ||
		!ahead.ResetRequired || len(ahead.Items) != 0 {
		t.Fatalf("ahead changes=%+v err=%v", ahead, err)
	}

	// Reply-by-ID: content carries no quote, the projection names the target.
	replyInput := SendMessageInput{
		ClientMessageID: uuid.New(), Content: "Đúng rồi em", ReplyToMessageID: &original.ID,
	}
	reply, err := service.SendMessage(ctx, owner, class.ID, replyInput)
	if err != nil || reply.Message.ReplyTo == nil ||
		reply.Message.ReplyTo.State != ReplyReferenceActive ||
		reply.Message.ReplyTo.Excerpt == nil || *reply.Message.ReplyTo.Excerpt != "Bài 3 em làm *đúng* chưa ạ?" ||
		reply.Message.ReplyTo.Author == nil || reply.Message.ReplyTo.Author.UserID != fixture.studentID {
		t.Fatalf("reply=%+v err=%v", reply.Message.ReplyTo, err)
	}
	if replay, err := service.SendMessage(ctx, owner, class.ID, replyInput); err != nil ||
		replay.Created || replay.Message.ID != reply.Message.ID {
		t.Fatalf("reply replay=%+v err=%v", replay, err)
	}
	changedTarget := replyInput
	changedTarget.ReplyToMessageID = nil
	if _, err := service.SendMessage(ctx, owner, class.ID, changedTarget); !errors.Is(err, ErrIdempotencyConflict) {
		t.Fatalf("reply without target replay error=%v, want idempotency conflict", err)
	}
	unknown := uuid.New()
	if _, err := service.SendMessage(ctx, owner, class.ID, SendMessageInput{
		ClientMessageID: uuid.New(), Content: "?", ReplyToMessageID: &unknown,
	}); !errors.Is(err, ErrReplyTargetUnavailable) {
		t.Fatalf("unknown reply target error=%v", err)
	}
	directResult, err := service.CreateDirect(ctx, owner, fixture.studentEmail)
	if err != nil {
		t.Fatalf("create direct: %v", err)
	}
	direct := directResult.Conversation
	directMessage := send(owner, direct.ID, "Tin riêng", nil)
	if _, err := service.SendMessage(ctx, owner, class.ID, SendMessageInput{
		ClientMessageID: uuid.New(), Content: "?", ReplyToMessageID: &directMessage.ID,
	}); !errors.Is(err, ErrReplyTargetUnavailable) {
		t.Fatalf("cross-conversation reply error=%v", err)
	}

	// Author recall inside 24 hours: the reply's projection keeps zero
	// characters of the recalled original.
	var updatedBefore time.Time
	if err := migrationPool.QueryRow(ctx, `SELECT updated_at FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2`,
		fixture.tenantID, class.ID).Scan(&updatedBefore); err != nil {
		t.Fatalf("read conversation order: %v", err)
	}
	recalled, err := service.DeleteMessage(ctx, student, class.ID, original.ID, DeleteMessageInput{ExpectedVersion: 1})
	if err != nil || recalled.DeletionKind == nil || *recalled.DeletionKind != DeletionKindRecalled ||
		recalled.Content != nil || recalled.ChangeSeq <= reply.Message.ChangeSeq {
		t.Fatalf("recall=%+v err=%v", recalled, err)
	}
	var updatedAfter time.Time
	if err := migrationPool.QueryRow(ctx, `SELECT updated_at FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2`,
		fixture.tenantID, class.ID).Scan(&updatedAfter); err != nil || !updatedAfter.Equal(updatedBefore) {
		t.Fatalf("recall moved conversation order %v -> %v err=%v", updatedBefore, updatedAfter, err)
	}
	for _, item := range mustListMessages(t, ctx, service, owner, class.ID) {
		if item.ID == reply.Message.ID {
			if item.ReplyTo == nil || item.ReplyTo.State != ReplyReferenceRecalled ||
				item.ReplyTo.Excerpt != nil || item.ReplyTo.Author != nil || item.ReplyTo.Kind != nil {
				t.Fatalf("recalled reply projection leaks %+v", item.ReplyTo)
			}
		}
	}
	if _, err := service.SendMessage(ctx, owner, class.ID, SendMessageInput{
		ClientMessageID: uuid.New(), Content: "?", ReplyToMessageID: &original.ID,
	}); !errors.Is(err, ErrReplyTargetUnavailable) {
		t.Fatalf("reply to recalled target error=%v", err)
	}
	delta, err := service.ListChanges(ctx, student, class.ID, ChangesInput{AfterSeq: baseline.ActivitySeq})
	if err != nil || delta.ResetRequired || len(delta.Items) != 2 || !delta.UnreadComputed ||
		delta.Items[0].ID != reply.Message.ID || delta.Items[1].ID != original.ID ||
		delta.Items[1].DeletionKind == nil || delta.ActivitySeq != recalled.ChangeSeq {
		t.Fatalf("delta=%+v err=%v", delta, err)
	}
	paged, err := service.ListChanges(ctx, student, class.ID, ChangesInput{AfterSeq: baseline.ActivitySeq, Limit: 1})
	if err != nil || !paged.HasMore || len(paged.Items) != 1 || paged.ActivitySeq != paged.Items[0].ChangeSeq {
		t.Fatalf("paged delta=%+v err=%v", paged, err)
	}

	// Moderation: the class owner removes a student's message; a student
	// cannot remove the owner's message; the 24-hour window binds students.
	studentNote := send(student, class.ID, "Nội dung cần gỡ", nil)
	if _, err := service.DeleteMessage(ctx, student, class.ID, reply.Message.ID, DeleteMessageInput{
		ExpectedVersion: 1,
	}); !errors.Is(err, ErrModerationForbidden) {
		t.Fatalf("student removal of owner message error=%v", err)
	}
	moderated, err := service.DeleteMessage(ctx, owner, class.ID, studentNote.ID, DeleteMessageInput{ExpectedVersion: 1})
	if err != nil || moderated.DeletionKind == nil || *moderated.DeletionKind != DeletionKindModerated {
		t.Fatalf("moderation=%+v err=%v", moderated, err)
	}
	var deletedBy uuid.UUID
	if err := migrationPool.QueryRow(ctx, `
SELECT deleted_by_user_id FROM tutorhub.messages WHERE tenant_id = $1 AND id = $2`,
		fixture.tenantID, studentNote.ID).Scan(&deletedBy); err != nil || deletedBy != fixture.ownerID {
		t.Fatalf("moderation accountability=%v err=%v", deletedBy, err)
	}
	if again, err := service.DeleteMessage(ctx, owner, class.ID, studentNote.ID, DeleteMessageInput{ExpectedVersion: 1}); err != nil ||
		again.Version != moderated.Version {
		t.Fatalf("repeated moderation=%+v err=%v", again, err)
	}
	if _, err := migrationPool.Exec(ctx, `
UPDATE tutorhub.messages
SET deletion_kind = 'recalled'
WHERE tenant_id = $1 AND id = $2`, fixture.tenantID, studentNote.ID); err == nil {
		t.Fatal("a recall by someone other than the author must violate messages_deletion_valid")
	}
	stale := send(student, class.ID, "Tin cũ", nil)
	ownerStale := send(owner, class.ID, "Thông báo cũ", nil)
	if _, err := migrationPool.Exec(ctx, `
UPDATE tutorhub.messages
SET created_at = created_at - interval '25 hours'
WHERE tenant_id = $1 AND id = ANY($2::uuid[])`,
		fixture.tenantID, []uuid.UUID{stale.ID, ownerStale.ID}); err != nil {
		t.Fatalf("age messages: %v", err)
	}
	if _, err := service.DeleteMessage(ctx, student, class.ID, stale.ID, DeleteMessageInput{
		ExpectedVersion: 1,
	}); !errors.Is(err, ErrRecallWindowExpired) {
		t.Fatalf("late student recall error=%v", err)
	}
	if late, err := service.DeleteMessage(ctx, owner, class.ID, ownerStale.ID, DeleteMessageInput{ExpectedVersion: 1}); err != nil ||
		late.DeletionKind == nil || *late.DeletionKind != DeletionKindRecalled {
		t.Fatalf("moderator late self recall=%+v err=%v", late, err)
	}
	if _, err := service.DeleteMessage(ctx, student, direct.ID, directMessage.ID, DeleteMessageInput{
		ExpectedVersion: 1,
	}); !errors.Is(err, ErrModerationForbidden) {
		t.Fatalf("direct removal error=%v", err)
	}
	if directView, err := service.Get(ctx, owner, direct.ID, GetInput{}); err != nil || directView.ViewerAccess.CanModerateMessages {
		t.Fatalf("direct moderation view=%+v err=%v", directView.ViewerAccess, err)
	}

	// Context window and last_message.
	window, err := service.GetMessageContext(ctx, student, class.ID, studentNote.ID, MessageContextInput{Before: 1, After: 1})
	if err != nil || window.TargetMessageID != studentNote.ID || len(window.Items) != 3 ||
		window.Items[1].ID != studentNote.ID || !window.HasNewer || window.BeforeCursor == "" ||
		window.Items[0].Sequence <= window.Items[2].Sequence {
		t.Fatalf("context window=%+v err=%v", window, err)
	}
	if _, err := service.GetMessageContext(ctx, student, class.ID, directMessage.ID, MessageContextInput{}); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("foreign context error=%v", err)
	}
	if _, err := service.ListChanges(ctx, outsider, class.ID, ChangesInput{}); err == nil {
		t.Fatal("a non-member must not read conversation changes")
	}
	latest := send(owner, class.ID, "Tin mới nhất", nil)
	view, err := service.Get(ctx, student, class.ID, GetInput{})
	if err != nil || view.LastMessage == nil || view.LastMessage.MessageID != latest.ID ||
		view.LastMessage.Excerpt == nil || *view.LastMessage.Excerpt != "Tin mới nhất" ||
		view.ActivitySeq != latest.ChangeSeq {
		t.Fatalf("last message=%+v activity=%d err=%v", view.LastMessage, view.ActivitySeq, err)
	}
	if _, err := service.DeleteMessage(ctx, owner, class.ID, latest.ID, DeleteMessageInput{ExpectedVersion: 1}); err != nil {
		t.Fatalf("recall latest: %v", err)
	}
	page, err := service.List(ctx, student, ListInput{})
	if err != nil {
		t.Fatalf("list conversations: %v", err)
	}
	for _, item := range page.Items {
		if item.ID == class.ID {
			if item.LastMessage == nil || item.LastMessage.State != MessageStateDeleted ||
				item.LastMessage.Excerpt != nil || item.LastMessage.Kind != nil ||
				item.LastMessage.DeletionKind == nil {
				t.Fatalf("tombstone last message leaks %+v", item.LastMessage)
			}
		}
	}
}
