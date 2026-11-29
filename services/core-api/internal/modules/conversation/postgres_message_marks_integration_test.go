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
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-SYNC-04 (ADR-0048 v2 §5) against PostgreSQL: star/unstar and
// "delete for me"/Undo without DELETE, the private marks_after delta (even
// when the shared watermark is idle), the starred list with a live poll,
// every read path dropping the viewer's hidden messages (pages, context,
// changes, pins, polls, last_message, unread, reply_to = hidden), isolation
// from other members, tombstone rules and the 000064 constraints.
func TestPostgresMessageUserMarksLifecycle(t *testing.T) {
	migrationURL := requireConversationEnvironment(t, "DATABASE_MIGRATION_URL")
	requireP408WritableIntegrationDatabase(t, migrationURL)
	poolURL := requireConversationEnvironment(t, "DATABASE_POOL_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 180*time.Second)
	defer cancel()
	if err := migrationrunner.Up(ctx, migrationURL); err != nil {
		t.Fatalf("apply message mark migrations: %v", err)
	}
	migrationPool := openConversationPool(t, ctx, migrationURL)
	defer migrationPool.Close()
	apiPool := openConversationPool(t, ctx, poolURL)
	defer apiPool.Close()
	fixture := seedConversationFixture(t, ctx, migrationPool)
	service := newComposerIntegrationService(t, apiPool, false)
	owner := integrationAccess(fixture.tenantID, fixture.ownerID, policy.OrganizationRoleTeacher)
	student := integrationAccess(fixture.tenantID, fixture.studentID, policy.OrganizationRoleStudent)
	yes, no := true, false

	classResult, err := service.CreateClass(ctx, owner, fixture.classID)
	if err != nil {
		t.Fatalf("create class conversation: %v", err)
	}
	class := classResult.Conversation
	send := func(access AccessContext, content string, replyTo *uuid.UUID) Message {
		t.Helper()
		result, err := service.SendMessage(ctx, access, class.ID, SendMessageInput{
			ClientMessageID: uuid.New(), Content: content, ReplyToMessageID: replyTo,
		})
		if err != nil {
			t.Fatalf("send %q: %v", content, err)
		}
		return result.Message
	}
	first := send(owner, "Bài 1 của cô", nil)
	second := send(owner, "Bài 2 của cô", nil)
	reply := send(student, "Em trả lời bài 2", &second.ID)
	pollResult, err := service.SendMessage(ctx, owner, class.ID, SendMessageInput{
		ClientMessageID: uuid.New(),
		Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &PollEmbedInput{
			Question: "Học bù thứ Bảy?", Options: []string{"Có", "Không"}, PinOnCreate: true,
		}},
	})
	if err != nil {
		t.Fatalf("send poll: %v", err)
	}
	poll := pollResult.Message
	latest := send(owner, "Tin mới nhất", nil)

	baseline, err := service.ListMessages(ctx, student, class.ID, MessageListInput{})
	if err != nil || baseline.MarksCursor == "" || baseline.UnreadCount != 4 {
		t.Fatalf("baseline page cursor=%q unread=%d err=%v", baseline.MarksCursor, baseline.UnreadCount, err)
	}
	activityBefore := baseline.ActivitySeq

	// Star two messages and the poll; the projection, the starred list and
	// the private delta follow, while nothing shared moves.
	starred, err := service.UpdateViewerMarks(ctx, student, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{first.ID, poll.ID, first.ID}, Starred: &yes,
	})
	if err != nil || len(starred.Items) != 2 || !starred.Items[0].Starred || starred.Items[0].StarredAt == nil {
		t.Fatalf("star batch=%+v err=%v", starred, err)
	}
	firstStarredAt := *starred.Items[0].StarredAt
	if replay, err := service.UpdateViewerMarks(ctx, student, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{first.ID}, Starred: &yes,
	}); err != nil || !replay.Items[0].StarredAt.Equal(firstStarredAt) || replay.MarksCursor != starred.MarksCursor {
		t.Fatalf("idempotent star=%+v err=%v (starred_at and cursor must not move)", replay, err)
	}
	studentPage := mustListMessages(t, ctx, service, student, class.ID)
	if marks := findMessage(t, studentPage, first.ID).ViewerMarks; marks == nil || !marks.Starred {
		t.Fatalf("student star projection=%+v", marks)
	}
	if marks := findMessage(t, mustListMessages(t, ctx, service, owner, class.ID), first.ID).ViewerMarks; marks != nil {
		t.Fatalf("another member sees the student's star: %+v", marks)
	}
	stars, err := service.ListStarredMessages(ctx, student, class.ID, ListStarredMessagesInput{Limit: 1})
	if err != nil || len(stars.Items) != 1 || stars.NextCursor == "" {
		t.Fatalf("starred page 1=%+v err=%v", stars, err)
	}
	more, err := service.ListStarredMessages(ctx, student, class.ID, ListStarredMessagesInput{Cursor: stars.NextCursor})
	if err != nil || len(more.Items) != 1 || more.Items[0].MessageID == stars.Items[0].MessageID {
		t.Fatalf("starred page 2=%+v err=%v", more, err)
	}
	var starredPoll *StarredMessage
	for _, item := range append(stars.Items, more.Items...) {
		if item.MessageID == poll.ID {
			copied := item
			starredPoll = &copied
		}
	}
	if starredPoll == nil || starredPoll.Kind != MessageContentPoll || starredPoll.Poll == nil ||
		!starredPoll.Poll.Viewer.CanVote || starredPoll.Excerpt != "Học bù thứ Bảy?" {
		t.Fatalf("starred poll=%+v", starredPoll)
	}
	if ownerStars, err := service.ListStarredMessages(ctx, owner, class.ID, ListStarredMessagesInput{}); err != nil ||
		len(ownerStars.Items) != 0 {
		t.Fatalf("owner starred list=%+v err=%v", ownerStars, err)
	}

	// Another device of the student: an idle shared watermark still carries
	// the mark delta, and marks never advance activity_seq.
	idle, err := service.ListChanges(ctx, student, class.ID, ChangesInput{
		AfterSeq: activityBefore, MarksAfter: baseline.MarksCursor,
	})
	if err != nil || idle.ActivitySeq != activityBefore || len(idle.Items) != 0 || len(idle.ViewerMarks) != 2 ||
		idle.MarksCursor == "" || idle.HasMore {
		t.Fatalf("idle marks delta=%+v err=%v", idle, err)
	}
	if again, err := service.ListChanges(ctx, student, class.ID, ChangesInput{
		AfterSeq: activityBefore, MarksAfter: idle.MarksCursor,
	}); err != nil || len(again.ViewerMarks) != 0 || again.MarksCursor != idle.MarksCursor {
		t.Fatalf("caught-up marks delta=%+v err=%v", again, err)
	}
	if ownerDelta, err := service.ListChanges(ctx, owner, class.ID, ChangesInput{
		AfterSeq: activityBefore, MarksAfter: baseline.MarksCursor,
	}); err != nil || len(ownerDelta.ViewerMarks) != 0 {
		t.Fatalf("owner sees the student's marks: %+v err=%v", ownerDelta, err)
	}

	// "Delete for me" on the replied original, the pinned poll and the
	// newest message: they vanish from every read of the student only.
	hidden, err := service.UpdateViewerMarks(ctx, student, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{second.ID, poll.ID, latest.ID}, Hidden: &yes,
	})
	if err != nil || len(hidden.Items) != 3 {
		t.Fatalf("hide batch=%+v err=%v", hidden, err)
	}
	for _, item := range hidden.Items {
		if !item.Hidden || item.Starred || item.StarredAt != nil {
			t.Fatalf("hiding must clear the star: %+v", item)
		}
	}
	page, err := service.ListMessages(ctx, student, class.ID, MessageListInput{})
	if err != nil {
		t.Fatal(err)
	}
	if page.ActivitySeq != activityBefore {
		t.Fatalf("marks moved activity_seq %d -> %d", activityBefore, page.ActivitySeq)
	}
	for _, item := range page.Items {
		if item.ID == second.ID || item.ID == poll.ID || item.ID == latest.ID {
			t.Fatalf("hidden message %s is still listed", item.ID)
		}
	}
	quoted := findMessage(t, page.Items, reply.ID)
	if quoted.ReplyTo == nil || quoted.ReplyTo.State != ReplyReferenceHidden || quoted.ReplyTo.Author != nil ||
		quoted.ReplyTo.Excerpt != nil || quoted.ReplyTo.Kind != nil || quoted.ReplyTo.AttachmentCount != nil {
		t.Fatalf("reply to a hidden original=%+v", quoted.ReplyTo)
	}
	if page.UnreadCount != 1 {
		t.Fatalf("unread after hiding=%d, want only the remaining unread message", page.UnreadCount)
	}
	if ownerQuote := findMessage(t, mustListMessages(t, ctx, service, owner, class.ID), reply.ID).ReplyTo; ownerQuote == nil ||
		ownerQuote.State != ReplyReferenceActive || ownerQuote.Excerpt == nil {
		t.Fatalf("owner reply projection=%+v", ownerQuote)
	}
	if _, err := service.GetMessageContext(ctx, student, class.ID, second.ID, MessageContextInput{Before: 5, After: 5}); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("context on a hidden target err=%v", err)
	}
	window, err := service.GetMessageContext(ctx, student, class.ID, first.ID, MessageContextInput{Before: 5, After: 5})
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range window.Items {
		if item.ID == second.ID || item.ID == poll.ID || item.ID == latest.ID {
			t.Fatalf("context window lists hidden message %s", item.ID)
		}
	}
	if pins, err := service.ListPins(ctx, student, class.ID); err != nil || len(pins.Items) != 0 {
		t.Fatalf("student pins=%+v err=%v", pins, err)
	}
	if pins, err := service.ListPins(ctx, owner, class.ID); err != nil || len(pins.Items) != 1 {
		t.Fatalf("owner pins=%+v err=%v", pins, err)
	}
	if board, err := service.ListPolls(ctx, student, class.ID, ListPollsInput{}); err != nil || len(board.Items) != 0 {
		t.Fatalf("student polls=%+v err=%v", board, err)
	}
	conversations, err := service.List(ctx, student, ListInput{})
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range conversations.Items {
		if item.ID != class.ID {
			continue
		}
		if item.LastMessage == nil || item.LastMessage.MessageID != reply.ID {
			t.Fatalf("student last_message=%+v, want the newest visible message", item.LastMessage)
		}
		if item.UnreadCount != 1 {
			t.Fatalf("student list unread=%d", item.UnreadCount)
		}
	}
	if stars, err := service.ListStarredMessages(ctx, student, class.ID, ListStarredMessagesInput{}); err != nil ||
		len(stars.Items) != 1 || stars.Items[0].MessageID != first.ID {
		t.Fatalf("starred after hiding=%+v err=%v", stars, err)
	}

	// A shared change on a hidden message is not delivered to the student.
	if _, err := service.ApplyReactionMutation(ctx, owner, class.ID, latest.ID, ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLove, Taps: 1,
	}); err != nil {
		t.Fatalf("owner reaction: %v", err)
	}
	delta, err := service.ListChanges(ctx, student, class.ID, ChangesInput{
		AfterSeq: activityBefore, MarksAfter: idle.MarksCursor,
	})
	if err != nil || delta.ActivitySeq <= activityBefore || len(delta.ViewerMarks) != 3 {
		t.Fatalf("delta after reaction=%+v err=%v", delta, err)
	}
	for _, item := range delta.Items {
		if item.ID == latest.ID {
			t.Fatal("a hidden message reached the student through GET /changes")
		}
	}

	// Undo restores everything for the student.
	if _, err := service.UpdateViewerMarks(ctx, student, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{second.ID, poll.ID, latest.ID}, Hidden: &no,
	}); err != nil {
		t.Fatalf("undo: %v", err)
	}
	restored := mustListMessages(t, ctx, service, student, class.ID)
	findMessage(t, restored, latest.ID)
	if quote := findMessage(t, restored, reply.ID).ReplyTo; quote == nil || quote.State != ReplyReferenceActive {
		t.Fatalf("restored reply projection=%+v", quote)
	}
	if pins, err := service.ListPins(ctx, student, class.ID); err != nil || len(pins.Items) != 1 {
		t.Fatalf("restored pins=%+v err=%v", pins, err)
	}

	// Tombstones: starring one is a conflict, hiding one is allowed; other
	// conversations' messages are not found.
	recalled, err := service.DeleteMessage(ctx, owner, class.ID, first.ID, DeleteMessageInput{ExpectedVersion: first.Version})
	if err != nil {
		t.Fatalf("recall: %v", err)
	}
	if _, err := service.UpdateViewerMarks(ctx, student, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{recalled.ID}, Starred: &yes,
	}); !errors.Is(err, ErrMessageDeleted) {
		t.Fatalf("star a tombstone err=%v", err)
	}
	if _, err := service.UpdateViewerMarks(ctx, student, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{recalled.ID}, Hidden: &yes,
	}); err != nil {
		t.Fatalf("hide a tombstone: %v", err)
	}
	if stars, err := service.ListStarredMessages(ctx, student, class.ID, ListStarredMessagesInput{}); err != nil ||
		len(stars.Items) != 0 {
		t.Fatalf("starred after recall=%+v err=%v", stars, err)
	}
	directResult, err := service.CreateDirect(ctx, owner, fixture.studentEmail)
	if err != nil {
		t.Fatal(err)
	}
	foreign, err := service.SendMessage(ctx, owner, directResult.Conversation.ID, SendMessageInput{
		ClientMessageID: uuid.New(), Content: "Tin riêng",
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.UpdateViewerMarks(ctx, student, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{reply.ID, foreign.Message.ID}, Starred: &yes,
	}); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("cross-conversation mark err=%v", err)
	}
	outsider := integrationAccess(fixture.tenantID, fixture.thirdID, policy.OrganizationRoleStudent)
	if _, err := service.UpdateViewerMarks(ctx, outsider, class.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{reply.ID}, Starred: &yes,
	}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("non-member class mark err=%v", err)
	}
	if _, err := service.UpdateViewerMarks(ctx, outsider, directResult.Conversation.ID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{foreign.Message.ID}, Starred: &yes,
	}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("non-participant direct mark err=%v", err)
	}

	// The runtime role can never delete marks; constraints hold even for the
	// migration owner.
	if aclPoolURL := strings.TrimSpace(os.Getenv("DATABASE_CONVERSATION_ACL_TEST_URL")); aclPoolURL != "" {
		if strings.EqualFold(strings.TrimSpace(os.Getenv("CONVERSATION_ACL_TEST_BOOTSTRAP")), "true") &&
			strings.EqualFold(strings.TrimSpace(os.Getenv("CI")), "true") {
			requireConversationACLBootstrapDatabase(t, migrationURL)
			provisionConversationACLTestRole(t, ctx, migrationPool)
		}
		runtimePool := openConversationPool(t, ctx, aclPoolURL)
		defer runtimePool.Close()
		if _, err := runtimePool.Exec(ctx, `DELETE FROM tutorhub.message_user_marks WHERE tenant_id = $1`, fixture.tenantID); err == nil {
			t.Fatal("the runtime role must not delete personal marks")
		}
	}
	for name, statement := range map[string]string{
		"star without time":  `UPDATE tutorhub.message_user_marks SET starred = true, starred_at = NULL WHERE tenant_id = $1 AND user_id = $2 AND message_id = $3`,
		"hidden and starred": `UPDATE tutorhub.message_user_marks SET starred = true, starred_at = now(), hidden = true, hidden_at = now() WHERE tenant_id = $1 AND user_id = $2 AND message_id = $3`,
		"time order":         `UPDATE tutorhub.message_user_marks SET updated_at = created_at - interval '1 second' WHERE tenant_id = $1 AND user_id = $2 AND message_id = $3`,
	} {
		if _, err := migrationPool.Exec(ctx, statement, fixture.tenantID, fixture.studentID, second.ID); err == nil {
			t.Fatalf("%s must violate the 000064 constraints", name)
		}
	}
}
