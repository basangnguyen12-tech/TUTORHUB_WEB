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

// MSG-SYNC-03 (ADR-0048 v2 §4) against PostgreSQL: atomic poll + pin on
// send, D2–D8 authority, votes and retraction without DELETE, folded
// duplicate options, closing, the watermark without list order or version
// changes, the voters sheet, the 10-pin cap, recall unpinning/closing, D4
// (no direct polls) and the 000063 constraints.
func TestPostgresMessagePollsAndPinsLifecycle(t *testing.T) {
	migrationURL := requireConversationEnvironment(t, "DATABASE_MIGRATION_URL")
	requireP408WritableIntegrationDatabase(t, migrationURL)
	poolURL := requireConversationEnvironment(t, "DATABASE_POOL_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 180*time.Second)
	defer cancel()
	if err := migrationrunner.Up(ctx, migrationURL); err != nil {
		t.Fatalf("apply message poll migrations: %v", err)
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
	ownerView, err := service.Get(ctx, owner, class.ID, GetInput{})
	if err != nil || !ownerView.ViewerAccess.CanCreatePolls || !ownerView.ViewerAccess.CanPinMessages {
		t.Fatalf("owner view=%+v err=%v", ownerView.ViewerAccess, err)
	}
	studentView, err := service.Get(ctx, student, class.ID, GetInput{})
	if err != nil || !studentView.ViewerAccess.CanCreatePolls || studentView.ViewerAccess.CanPinMessages {
		t.Fatalf("student view=%+v err=%v, want polls without pins (D3/D5)", studentView.ViewerAccess, err)
	}

	sendPoll := func(access AccessContext, poll PollEmbedInput) (MessageMutationResult, error) {
		return service.SendMessage(ctx, access, class.ID, SendMessageInput{
			ClientMessageID: uuid.New(), Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &poll},
		})
	}
	// A student cannot pin on create; nothing is created.
	if _, err := sendPoll(student, PollEmbedInput{
		Question: "Ôn bài nào?", Options: []string{"Bài 1", "Bài 2"}, PinOnCreate: true,
	}); !errors.Is(err, ErrPinForbidden) {
		t.Fatalf("student pin_on_create err=%v", err)
	}
	if _, err := sendPoll(owner, PollEmbedInput{
		Question: "Q", Options: []string{"a", "b"},
		ClosesAt: func() *time.Time { value := time.Now().Add(time.Minute); return &value }(),
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("deadline under 5 minutes err=%v", err)
	}
	baseline, err := service.ListMessages(ctx, owner, class.ID, MessageListInput{})
	if err != nil {
		t.Fatal(err)
	}
	created, err := sendPoll(owner, PollEmbedInput{
		Question: "Đi đâu cuối tuần?", Options: []string{"Đà Lạt", "Vũng Tàu"},
		AllowMultiple: false, VoterVisibility: PollVoterVisibilityPublic,
		HideResultsUntilVoted: true, PinOnCreate: true,
	})
	if err != nil {
		t.Fatalf("send poll: %v", err)
	}
	pollMessage := created.Message
	if pollMessage.Poll == nil || pollMessage.Embed != nil || pollMessage.Pinned == nil ||
		pollMessage.Pinned.PinnedBy == nil || pollMessage.Pinned.PinnedBy.UserID != fixture.ownerID ||
		len(pollMessage.Poll.Options) != 2 || !pollMessage.Poll.Tally.Visible {
		t.Fatalf("created poll=%+v pinned=%+v", pollMessage.Poll, pollMessage.Pinned)
	}
	if _, err := service.EditMessage(ctx, owner, class.ID, pollMessage.ID, EditMessageInput{
		Content: "x", ExpectedVersion: pollMessage.Version,
	}); !errors.Is(err, ErrMessageNotEditable) {
		t.Fatalf("edit poll err=%v", err)
	}
	listed, err := service.List(ctx, owner, ListInput{})
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range listed.Items {
		if item.ID == class.ID && (item.LastMessage == nil || item.LastMessage.Kind == nil ||
			*item.LastMessage.Kind != MessageContentPoll || item.LastMessage.Excerpt == nil ||
			*item.LastMessage.Excerpt != "Đi đâu cuối tuần?") {
			t.Fatalf("last message=%+v", item.LastMessage)
		}
	}

	// hide_results_until_voted: a student sees no counts and no voters yet.
	beforeVote := findMessage(t, mustListMessages(t, ctx, service, student, class.ID), pollMessage.ID)
	if beforeVote.Poll == nil || beforeVote.Poll.Tally.Visible || beforeVote.Poll.Tally.Counts != nil ||
		!beforeVote.Poll.Viewer.CanVote || beforeVote.Poll.Viewer.CanClose {
		t.Fatalf("student poll before vote=%+v", beforeVote.Poll)
	}
	if _, err := service.ListPollVoters(ctx, student, class.ID, pollMessage.ID, ListPollVotersInput{}); !errors.Is(err, ErrPollVotersHidden) {
		t.Fatalf("voters before vote err=%v", err)
	}
	if _, err := service.VotePoll(ctx, student, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{0, 1}}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("two choices on a single-choice poll err=%v", err)
	}
	if _, err := service.VotePoll(ctx, student, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{5}}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("unknown option err=%v", err)
	}
	voted, err := service.VotePoll(ctx, student, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{1}})
	if err != nil || !voted.Tally.Visible || voted.Tally.Counts[1] != 1 || voted.Tally.Voters != 1 ||
		len(voted.Tally.Mine) != 1 || voted.Tally.Mine[0] != 1 || !voted.Viewer.CanViewVoters {
		t.Fatalf("vote=%+v err=%v", voted, err)
	}
	changes, err := service.ListChanges(ctx, owner, class.ID, ChangesInput{AfterSeq: baseline.ActivitySeq})
	if err != nil {
		t.Fatal(err)
	}
	changed := findMessage(t, changes.Items, pollMessage.ID)
	if changed.Version != pollMessage.Version || changed.Poll == nil || changed.Poll.Tally.Counts[1] != 1 {
		t.Fatalf("vote delta=%+v", changed)
	}
	again, err := service.ListMessages(ctx, owner, class.ID, MessageListInput{})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.VotePoll(ctx, student, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{1}}); err != nil {
		t.Fatal(err)
	}
	if after, err := service.ListMessages(ctx, owner, class.ID, MessageListInput{}); err != nil || after.ActivitySeq != again.ActivitySeq {
		t.Fatalf("a repeated vote advanced the watermark err=%v", err)
	}
	if _, err := service.VotePoll(ctx, third, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{0}}); err != nil {
		t.Fatal(err)
	}
	voters, err := service.ListPollVoters(ctx, owner, class.ID, pollMessage.ID, ListPollVotersInput{Limit: 1})
	if err != nil || voters.Viewer != nil || len(voters.Items) != 1 || voters.NextCursor == "" ||
		voters.Items[0].UserID == nil || *voters.Items[0].UserID != fixture.thirdID {
		t.Fatalf("voters page=%+v err=%v", voters, err)
	}
	next, err := service.ListPollVoters(ctx, owner, class.ID, pollMessage.ID, ListPollVotersInput{Limit: 1, Cursor: voters.NextCursor})
	if err != nil || len(next.Items) != 1 || *next.Items[0].UserID != fixture.studentID || next.NextCursor != "" {
		t.Fatalf("second voters page=%+v err=%v", next, err)
	}
	option := 1
	filtered, err := service.ListPollVoters(ctx, student, class.ID, pollMessage.ID, ListPollVotersInput{OptionIndex: &option})
	if err != nil || filtered.Viewer == nil || len(filtered.Items) != 0 {
		t.Fatalf("filtered voters=%+v err=%v", filtered, err)
	}
	retracted, err := service.VotePoll(ctx, student, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{}})
	if err != nil || retracted.Viewer.HasVoted || retracted.Tally.Voters != 1 {
		t.Fatalf("retract=%+v err=%v", retracted, err)
	}
	var emptyVotes int
	if err := migrationPool.QueryRow(ctx, `
SELECT count(*) FROM tutorhub.message_poll_votes
WHERE tenant_id = $1 AND message_id = $2 AND voter_user_id = $3 AND cardinality(option_indexes) = 0`,
		fixture.tenantID, pollMessage.ID, fixture.studentID).Scan(&emptyVotes); err != nil || emptyVotes != 1 {
		t.Fatalf("retracted rows=%d err=%v, want one '{}' vote", emptyVotes, err)
	}

	// Member options: locked for students (D8), duplicates folded.
	if _, err := service.AddPollOption(ctx, student, class.ID, pollMessage.ID, AddPollOptionInput{Label: "Huế"}); !errors.Is(err, ErrPollOptionsLocked) {
		t.Fatalf("student option err=%v", err)
	}
	// The creator re-adding an initial option (folded) is a no-op replay.
	if same, err := service.AddPollOption(ctx, owner, class.ID, pollMessage.ID, AddPollOptionInput{Label: "da  LAT"}); err != nil || len(same.Options) != 2 {
		t.Fatalf("folded replay=%+v err=%v", same, err)
	}
	withOption, err := service.AddPollOption(ctx, owner, class.ID, pollMessage.ID, AddPollOptionInput{Label: "Huế"})
	if err != nil || len(withOption.Options) != 3 || !withOption.Options[2].AddedByMember || withOption.Options[2].Index != 2 {
		t.Fatalf("owner option=%+v err=%v", withOption, err)
	}
	if replay, err := service.AddPollOption(ctx, owner, class.ID, pollMessage.ID, AddPollOptionInput{Label: "HUẾ"}); err != nil || len(replay.Options) != 3 {
		t.Fatalf("option replay=%+v err=%v", replay, err)
	}

	// Closing: never by another student; idempotent for the owner.
	if _, err := service.ClosePoll(ctx, third, class.ID, pollMessage.ID); !errors.Is(err, ErrPollCloseForbidden) {
		t.Fatalf("student close err=%v", err)
	}
	closed, err := service.ClosePoll(ctx, owner, class.ID, pollMessage.ID)
	if err != nil || closed.State != PollStateClosed || closed.CloseReason == nil || *closed.CloseReason != PollCloseManual {
		t.Fatalf("close=%+v err=%v", closed, err)
	}
	if _, err := service.ClosePoll(ctx, owner, class.ID, pollMessage.ID); err != nil {
		t.Fatalf("repeated close: %v", err)
	}
	if _, err := service.VotePoll(ctx, student, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{0}}); !errors.Is(err, ErrPollClosed) {
		t.Fatalf("vote after close err=%v", err)
	}
	board, err := service.ListPolls(ctx, student, class.ID, ListPollsInput{})
	if err != nil || len(board.Items) != 1 || board.Items[0].Poll.State != PollStateClosed || !board.Items[0].Poll.Tally.Visible {
		t.Fatalf("board polls=%+v err=%v", board, err)
	}

	// Pins: students cannot pin (D5); the cap is 10 active pins.
	text, err := service.SendMessage(ctx, student, class.ID, SendMessageInput{ClientMessageID: uuid.New(), Content: "Em hỏi bài"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.SetMessagePin(ctx, student, class.ID, text.Message.ID, PinMessageInput{Pinned: true}); !errors.Is(err, ErrPinForbidden) {
		t.Fatalf("student pin err=%v", err)
	}
	for index := 0; index < maximumConversationPins-1; index++ {
		message, err := service.SendMessage(ctx, owner, class.ID, SendMessageInput{ClientMessageID: uuid.New(), Content: "Thông báo"})
		if err != nil {
			t.Fatal(err)
		}
		if result, err := service.SetMessagePin(ctx, owner, class.ID, message.Message.ID, PinMessageInput{Pinned: true}); err != nil || result.Pinned == nil {
			t.Fatalf("pin %d=%+v err=%v", index, result, err)
		}
	}
	if _, err := service.SetMessagePin(ctx, owner, class.ID, text.Message.ID, PinMessageInput{Pinned: true}); !errors.Is(err, ErrPinLimitReached) {
		t.Fatalf("eleventh pin err=%v", err)
	}
	pins, err := service.ListPins(ctx, student, class.ID)
	if err != nil || len(pins.Items) != maximumConversationPins || pins.Items[len(pins.Items)-1].MessageID != pollMessage.ID ||
		pins.Items[len(pins.Items)-1].Kind != MessageContentPoll {
		t.Fatalf("pins=%+v err=%v", pins, err)
	}

	// Recalling the pinned poll frees its slot and closes it for good.
	current := findMessage(t, mustListMessages(t, ctx, service, owner, class.ID), pollMessage.ID)
	if _, err := service.DeleteMessage(ctx, owner, class.ID, pollMessage.ID, DeleteMessageInput{ExpectedVersion: current.Version}); err != nil {
		t.Fatalf("recall poll: %v", err)
	}
	var pinState, unpinReason, pollReason string
	if err := migrationPool.QueryRow(ctx, `
SELECT pin.state, pin.unpin_reason, poll.close_reason
FROM tutorhub.message_pins AS pin
JOIN tutorhub.message_polls AS poll
  ON poll.tenant_id = pin.tenant_id AND poll.message_id = pin.message_id
WHERE pin.tenant_id = $1 AND pin.message_id = $2`,
		fixture.tenantID, pollMessage.ID).Scan(&pinState, &unpinReason, &pollReason); err != nil ||
		pinState != "unpinned" || unpinReason != "message_recalled" || pollReason != "manual" {
		t.Fatalf("recalled pin=%s/%s poll=%s err=%v", pinState, unpinReason, pollReason, err)
	}
	if result, err := service.SetMessagePin(ctx, owner, class.ID, text.Message.ID, PinMessageInput{Pinned: true}); err != nil || result.Pinned == nil {
		t.Fatalf("pin after recall freed a slot=%+v err=%v", result, err)
	}
	if _, err := service.VotePoll(ctx, student, class.ID, pollMessage.ID, PollVoteInput{OptionIndexes: []int{0}}); !errors.Is(err, ErrMessageDeleted) {
		t.Fatalf("vote on recalled poll err=%v", err)
	}
	if _, err := service.ListPollVoters(ctx, owner, class.ID, pollMessage.ID, ListPollVotersInput{}); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("voters of recalled poll err=%v", err)
	}
	if board, err := service.ListPolls(ctx, owner, class.ID, ListPollsInput{}); err != nil || len(board.Items) != 0 {
		t.Fatalf("board after recall=%+v err=%v", board, err)
	}
	if recalled := findMessage(t, mustListMessages(t, ctx, service, owner, class.ID), pollMessage.ID); recalled.Poll != nil || recalled.Pinned != nil {
		t.Fatalf("tombstone exposes poll or pin: %+v", recalled)
	}

	// An open poll closes with message_recalled when recalled by its author.
	openPoll, err := sendPoll(student, PollEmbedInput{
		Question: "Mai học gì?", Options: []string{"Toán", "Văn"}, AllowMemberOptions: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	// allow_member_options: another member adds options; a folded label
	// added by someone else is a duplicate.
	if _, err := service.AddPollOption(ctx, third, class.ID, openPoll.Message.ID, AddPollOptionInput{Label: "toan"}); !errors.Is(err, ErrPollOptionDuplicate) {
		t.Fatalf("folded duplicate err=%v", err)
	}
	if member, err := service.AddPollOption(ctx, third, class.ID, openPoll.Message.ID, AddPollOptionInput{Label: "Tiếng Anh"}); err != nil ||
		len(member.Options) != 3 || !member.Options[2].AddedByMember {
		t.Fatalf("member option=%+v err=%v", member, err)
	}
	if _, err := service.DeleteMessage(ctx, student, class.ID, openPoll.Message.ID, DeleteMessageInput{ExpectedVersion: openPoll.Message.Version}); err != nil {
		t.Fatal(err)
	}
	var reason string
	if err := migrationPool.QueryRow(ctx, `
SELECT close_reason FROM tutorhub.message_polls WHERE tenant_id = $1 AND message_id = $2`,
		fixture.tenantID, openPoll.Message.ID).Scan(&reason); err != nil || reason != "message_recalled" {
		t.Fatalf("recalled open poll reason=%q err=%v", reason, err)
	}

	// D4: no polls in direct conversations; both peers pin.
	directResult, err := service.CreateDirect(ctx, owner, fixture.studentEmail)
	if err != nil {
		t.Fatalf("create direct: %v", err)
	}
	direct := directResult.Conversation
	if direct.ViewerAccess.CanCreatePolls || !direct.ViewerAccess.CanPinMessages {
		t.Fatalf("direct access=%+v", direct.ViewerAccess)
	}
	poll := PollEmbedInput{Question: "Q", Options: []string{"a", "b"}}
	if _, err := service.SendMessage(ctx, owner, direct.ID, SendMessageInput{
		ClientMessageID: uuid.New(), Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &poll},
	}); !errors.Is(err, ErrPollForbidden) {
		t.Fatalf("direct poll err=%v", err)
	}
	directText, err := service.SendMessage(ctx, owner, direct.ID, SendMessageInput{ClientMessageID: uuid.New(), Content: "Hẹn mai"})
	if err != nil {
		t.Fatal(err)
	}
	if result, err := service.SetMessagePin(ctx, student, direct.ID, directText.Message.ID, PinMessageInput{Pinned: true}); err != nil || result.Pinned == nil {
		t.Fatalf("direct peer pin=%+v err=%v", result, err)
	}
	if result, err := service.SetMessagePin(ctx, owner, direct.ID, directText.Message.ID, PinMessageInput{Pinned: false}); err != nil || result.Pinned != nil {
		t.Fatalf("direct unpin=%+v err=%v", result, err)
	}

	// Constraints hold even for the migration owner.
	for name, statement := range map[string]string{
		"bad visibility": `INSERT INTO tutorhub.message_polls (tenant_id, conversation_id, message_id, created_by_user_id, question, allow_multiple, voter_visibility, hide_results_until_voted, allow_member_options, created_at, updated_at) VALUES ($1, $2, $3, $4, 'q', true, 'teachers', false, false, now(), now())`,
		"index 10":       `INSERT INTO tutorhub.message_poll_votes (tenant_id, conversation_id, message_id, voter_user_id, option_indexes, first_voted_at, updated_at) VALUES ($1, $2, $3, $4, '{10}', now(), now())`,
		"unpin reason":   `INSERT INTO tutorhub.message_pins (tenant_id, conversation_id, message_id, state, pinned_by_user_id, pinned_at, unpinned_by_user_id, unpin_reason, created_at, updated_at) VALUES ($1, $2, $3, 'unpinned', $4, now(), $4, 'expired', now(), now())`,
		"embed poll ref": `UPDATE tutorhub.message_embeds SET target_user_id = $4 WHERE tenant_id = $1 AND conversation_id = $2 AND message_id = $3`,
	} {
		if _, err := migrationPool.Exec(ctx, statement,
			fixture.tenantID, class.ID, pollMessage.ID, fixture.ownerID); err == nil {
			t.Fatalf("%s must violate the 000063 constraints", name)
		}
	}
}

func findMessage(t *testing.T, items []Message, messageID uuid.UUID) Message {
	t.Helper()
	for _, item := range items {
		if item.ID == messageID {
			return item
		}
	}
	t.Fatalf("message %s is missing", messageID)
	return Message{}
}
