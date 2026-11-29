package conversation

import (
	"context"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-03 (ADR-0048 v2 §4) unit coverage: migration 000063, poll input
// normalization and accent folding, the \x00embed:poll\x00 fingerprint
// domain, the reader projection matrix (D2/D3/D7), identity-free cursors,
// the vote rate limit, service validation, JSON shapes and source guards
// (P4-08 lock order, no audit/outbox, logsafe).

type fakePollRepository struct {
	voteInput     PollVoteInput
	voteCalls     int
	optionInput   AddPollOptionInput
	optionCalls   int
	closeCalls    int
	embed         PollEmbed
	err           error
	votersInput   ListPollVotersInput
	votersCursor  *pollVoterCursor
	votersResult  pollVoterListResult
	votersCalls   int
	listInput     ListPollsInput
	listCursor    pollListCursor
	listResult    pollListResult
	listCalls     int
	pinInput      PinMessageInput
	pinResult     MessagePinResult
	pinCalls      int
	pins          ConversationPins
	pinsCalls     int
	lastMessageID uuid.UUID
}

func (repository *fakeRepository) VotePoll(
	_ context.Context, _ AccessContext, _, messageID uuid.UUID, input PollVoteInput,
) (PollEmbed, error) {
	repository.polls.voteCalls++
	repository.polls.voteInput = input
	repository.polls.lastMessageID = messageID
	return repository.polls.embed, repository.polls.err
}

func (repository *fakeRepository) AddPollOption(
	_ context.Context, _ AccessContext, _, _ uuid.UUID, input AddPollOptionInput,
) (PollEmbed, error) {
	repository.polls.optionCalls++
	repository.polls.optionInput = input
	return repository.polls.embed, repository.polls.err
}

func (repository *fakeRepository) ClosePoll(
	_ context.Context, _ AccessContext, _, _ uuid.UUID,
) (PollEmbed, error) {
	repository.polls.closeCalls++
	return repository.polls.embed, repository.polls.err
}

func (repository *fakeRepository) ListPollVoters(
	_ context.Context, _ AccessContext, _, _ uuid.UUID, input ListPollVotersInput, cursor *pollVoterCursor,
) (pollVoterListResult, error) {
	repository.polls.votersCalls++
	repository.polls.votersInput = input
	repository.polls.votersCursor = cursor
	return repository.polls.votersResult, repository.polls.err
}

func (repository *fakeRepository) ListPolls(
	_ context.Context, _ AccessContext, _ uuid.UUID, input ListPollsInput, cursor pollListCursor,
) (pollListResult, error) {
	repository.polls.listCalls++
	repository.polls.listInput = input
	repository.polls.listCursor = cursor
	return repository.polls.listResult, repository.polls.err
}

func (repository *fakeRepository) SetMessagePin(
	_ context.Context, _ AccessContext, _, _ uuid.UUID, input PinMessageInput,
) (MessagePinResult, error) {
	repository.polls.pinCalls++
	repository.polls.pinInput = input
	return repository.polls.pinResult, repository.polls.err
}

func (repository *fakeRepository) ListPins(
	_ context.Context, _ AccessContext, _ uuid.UUID,
) (ConversationPins, error) {
	repository.polls.pinsCalls++
	return repository.polls.pins, repository.polls.err
}

func TestMessagePollMigrationCreatesExactTablesAndRefusingRollback(t *testing.T) {
	t.Parallel()
	up := readMigration(t, "000063_message_polls_and_pins.up.sql")
	normalized := strings.Join(strings.Fields(up), " ")
	for _, required := range []string{
		"DROP CONSTRAINT message_embeds_kind_valid",
		"kind = 'poll' AND target_user_id IS NULL AND media_space_id IS NULL AND sticker_id IS NULL",
		"kind = 'sticker' AND sticker_id IS NOT NULL AND target_user_id IS NULL AND media_space_id IS NULL",
		"CREATE TABLE tutorhub.message_polls",
		"CONSTRAINT message_polls_pk PRIMARY KEY (tenant_id, message_id)",
		"FOREIGN KEY (tenant_id, message_id) REFERENCES tutorhub.message_embeds (tenant_id, message_id) ON DELETE CASCADE",
		"CONSTRAINT message_polls_message_fk FOREIGN KEY (tenant_id, conversation_id, message_id) REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE",
		"CONSTRAINT message_polls_creator_fk FOREIGN KEY (tenant_id, created_by_user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)",
		"char_length(question) BETWEEN 1 AND 200",
		"CHECK (voter_visibility IN ('public', 'moderators', 'anonymous'))",
		"closes_at >= created_at + interval '5 minutes' AND closes_at <= created_at + interval '30 days'",
		"state = 'closed' AND closed_at IS NOT NULL AND closed_by_user_id IS NOT NULL AND close_reason IN ('manual', 'message_recalled')",
		"CREATE TABLE tutorhub.message_poll_options",
		"PRIMARY KEY (tenant_id, message_id, option_index)",
		"CONSTRAINT message_poll_options_label_unique UNIQUE (tenant_id, message_id, label_key)",
		"CHECK (option_index BETWEEN 0 AND 9)",
		"char_length(label) BETWEEN 1 AND 120 AND position(E'\\n' IN label) = 0 AND position(E'\\r' IN label) = 0",
		"CREATE TABLE tutorhub.message_poll_votes",
		"option_indexes smallint[] NOT NULL",
		"PRIMARY KEY (tenant_id, message_id, voter_user_id)",
		"cardinality(option_indexes) <= 10",
		"option_indexes <@ '{0,1,2,3,4,5,6,7,8,9}'::smallint[]",
		"CREATE TABLE tutorhub.message_pins",
		"PRIMARY KEY (tenant_id, conversation_id, message_id)",
		"unpin_reason IN ('manual', 'message_recalled')",
		"CREATE INDEX message_pins_active_idx ON tutorhub.message_pins (tenant_id, conversation_id, pinned_at DESC) WHERE state = 'pinned'",
		"REVOKE ALL ON tutorhub.message_polls FROM PUBLIC",
		"REVOKE ALL ON tutorhub.message_poll_options FROM PUBLIC",
		"REVOKE ALL ON tutorhub.message_poll_votes FROM PUBLIC",
		"REVOKE ALL ON tutorhub.message_pins FROM PUBLIC",
	} {
		if !strings.Contains(normalized, required) {
			t.Fatalf("000063 up migration is missing %q", required)
		}
	}
	upper := strings.ToUpper(up)
	for _, forbidden := range []string{
		"GRANT ", "TUTORHUB_RUNTIME", "TRUNCATE", "DELETE FROM", "AUDIT_EVENTS", "OUTBOX_EVENTS",
		"CREATE FUNCTION",
	} {
		if strings.Contains(upper, forbidden) {
			t.Fatalf("000063 up migration must not contain %q", forbidden)
		}
	}

	down := strings.Join(strings.Fields(readMigration(t, "000063_message_polls_and_pins.down.sql")), " ")
	for _, required := range []string{
		"IN SHARE ROW EXCLUSIVE MODE",
		"SELECT 1 FROM tutorhub.message_embeds WHERE kind = 'poll'",
		"SELECT 1 FROM tutorhub.message_pins WHERE state = 'pinned'",
		"USING ERRCODE = 'restrict_violation'",
		"DROP TABLE tutorhub.message_pins",
		"DROP TABLE tutorhub.message_poll_votes",
		"DROP TABLE tutorhub.message_poll_options",
		"DROP TABLE tutorhub.message_polls",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("000063 down migration is missing %q", required)
		}
	}
	guard := strings.Index(down, "RAISE EXCEPTION")
	firstDrop := strings.Index(down, "DROP ")
	votes := strings.Index(down, "DROP TABLE tutorhub.message_poll_votes")
	polls := strings.Index(down, "DROP TABLE tutorhub.message_polls")
	restored := strings.LastIndex(down, "ADD CONSTRAINT message_embeds_kind_valid")
	if guard < 0 || firstDrop < guard || votes > polls || restored < polls {
		t.Fatal("rollback must refuse first, drop children before polls, then restore the embed kinds")
	}
	if strings.Contains(down[restored:], "'poll'") ||
		strings.Contains(strings.ToUpper(down), "DELETE FROM") || strings.Contains(down, "GRANT ") {
		t.Fatal("rollback must restore the three-kind constraint without deleting rows or granting")
	}
}

func TestNormalizePollInputFoldsAndBoundsEveryField(t *testing.T) {
	t.Parallel()
	closesAt := time.Date(2026, 12, 1, 10, 0, 0, 123456789, time.FixedZone("ICT", 7*3600))
	poll, err := normalizePollInput(PollEmbedInput{
		Question: "  Đi đâu cuối tuần?  ",
		Options:  []string{" Đà Lạt ", "Vũng Tàu"},
		ClosesAt: &closesAt, AllowMultiple: true,
	})
	if err != nil {
		t.Fatal(err)
	}
	if poll.Question != "Đi đâu cuối tuần?" || poll.Options[0] != "Đà Lạt" ||
		poll.VoterVisibility != PollVoterVisibilityPublic || !poll.AllowMultiple {
		t.Fatalf("normalized=%+v", poll)
	}
	if poll.ClosesAt == nil || poll.ClosesAt.Location() != time.UTC ||
		poll.ClosesAt.Nanosecond() != 123456000 {
		t.Fatalf("closes_at=%v, want UTC microseconds", poll.ClosesAt)
	}
	// NFD input is stored as NFC.
	decomposed, err := normalizePollInput(PollEmbedInput{
		Question: "Hà Nội?", Options: []string{"Có", "Không"},
	})
	if err != nil || decomposed.Question != "Hà Nội?" {
		t.Fatalf("nfc=%q err=%v", decomposed.Question, err)
	}
	for name, input := range map[string]PollEmbedInput{
		"empty question":   {Question: "  ", Options: []string{"a", "b"}},
		"newline question": {Question: "a\nb", Options: []string{"a", "b"}},
		"tab question":     {Question: "a\tb", Options: []string{"a", "b"}},
		"long question":    {Question: strings.Repeat("ă", 201), Options: []string{"a", "b"}},
		"one option":       {Question: "q", Options: []string{"a"}},
		"eleven options":   {Question: "q", Options: strings.Split("a b c d e f g h i j k", " ")},
		"empty option":     {Question: "q", Options: []string{"a", " "}},
		"long option":      {Question: "q", Options: []string{"a", strings.Repeat("b", 121)}},
		"cr option":        {Question: "q", Options: []string{"a", "b\rc"}},
		"bad visibility":   {Question: "q", Options: []string{"a", "b"}, VoterVisibility: "teachers"},
		"invalid utf8":     {Question: "\xff", Options: []string{"a", "b"}},
		"marks only":       {Question: "q", Options: []string{"a", "́"}},
	} {
		if _, err := normalizePollInput(input); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("%s err=%v, want invalid input", name, err)
		}
	}
	if _, err := normalizePollInput(PollEmbedInput{
		Question: "q", Options: []string{"Đà Lạt", "da  LAT"},
	}); !errors.Is(err, ErrPollOptionDuplicate) {
		t.Fatalf("folded duplicate err=%v", err)
	}
	if _, err := normalizePollInput(PollEmbedInput{
		Question: "q", Options: []string{"a", "b"}, VoterVisibility: PollVoterVisibilityModerators,
	}); err != nil {
		t.Fatalf("moderators stays allowed by the API: %v", err)
	}
}

func TestPollLabelKeyFoldsVietnameseAccentsCaseAndSpaces(t *testing.T) {
	t.Parallel()
	for input, want := range map[string]string{
		"Đà Lạt":   "da lat",
		"ĐÀ   LẠT": "da lat",
		"Dà Lạt": "da lat",
		"Vũng Tàu": "vung tau",
		"Phở  bò ": "pho bo",
		"Ưu tiên":  "uu tien",
	} {
		if got := pollLabelKey(input); got != want {
			t.Fatalf("pollLabelKey(%q)=%q, want %q", input, got, want)
		}
	}
	if pollLabelKey("Thứ Hai") == pollLabelKey("Thứ Ba") {
		t.Fatal("different options must keep different keys")
	}
}

func TestPollFingerprintSeparatesEverySettingAndKeepsOtherDomains(t *testing.T) {
	t.Parallel()
	closesAt := time.Date(2026, 12, 1, 3, 0, 0, 0, time.UTC)
	later := closesAt.Add(time.Microsecond)
	base := PollEmbedInput{
		Question: "Đi đâu?", Options: []string{"Đà Lạt", "Vũng Tàu"}, AllowMultiple: true,
		VoterVisibility: PollVoterVisibilityPublic,
	}
	send := func(poll PollEmbedInput) [32]byte {
		return sendRequestFingerprint(SendMessageInput{Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &poll}})
	}
	variants := map[string]PollEmbedInput{"base": base}
	mutate := func(name string, change func(*PollEmbedInput)) {
		value := base
		value.Options = append([]string(nil), base.Options...)
		change(&value)
		variants[name] = value
	}
	mutate("question", func(poll *PollEmbedInput) { poll.Question = "Đi đâu nhỉ?" })
	mutate("option", func(poll *PollEmbedInput) { poll.Options[1] = "Nha Trang" })
	mutate("option order", func(poll *PollEmbedInput) { poll.Options = []string{"Vũng Tàu", "Đà Lạt"} })
	mutate("option boundary", func(poll *PollEmbedInput) { poll.Options = []string{"Đà LạtV", "ũng Tàu"} })
	mutate("extra option", func(poll *PollEmbedInput) { poll.Options = append(poll.Options, "Huế") })
	mutate("single", func(poll *PollEmbedInput) { poll.AllowMultiple = false })
	mutate("anonymous", func(poll *PollEmbedInput) { poll.VoterVisibility = PollVoterVisibilityAnonymous })
	mutate("hide", func(poll *PollEmbedInput) { poll.HideResultsUntilVoted = true })
	mutate("member options", func(poll *PollEmbedInput) { poll.AllowMemberOptions = true })
	mutate("pin", func(poll *PollEmbedInput) { poll.PinOnCreate = true })
	mutate("deadline", func(poll *PollEmbedInput) { poll.ClosesAt = &closesAt })
	mutate("later deadline", func(poll *PollEmbedInput) { poll.ClosesAt = &later })
	seen := map[[32]byte]string{}
	for name, poll := range variants {
		value := send(poll)
		if previous, ok := seen[value]; ok {
			t.Fatalf("%s and %s share a fingerprint", name, previous)
		}
		seen[value] = name
	}
	for name, other := range map[string]SendMessageInput{
		"empty":   {},
		"text":    {Content: "Đi đâu?"},
		"sticker": {Embed: &MessageEmbedInput{Kind: EmbedKindSticker, StickerID: "noto:1f600"}},
	} {
		if sendRequestFingerprint(other) == send(base) {
			t.Fatalf("poll fingerprint collides with %s", name)
		}
	}
	payload := sendRequestPayload(SendMessageInput{Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &base}})
	if !strings.HasPrefix(string(payload), "\x00embed:poll\x00") {
		t.Fatalf("poll payload must start with the \\x00embed:poll\\x00 domain")
	}
	// A reply keeps the generic \x00reply\x00 suffix.
	target := uuid.New()
	replied := sendRequestFingerprint(SendMessageInput{
		Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &base}, ReplyToMessageID: &target,
	})
	if replied == send(base) {
		t.Fatal("a poll reply must differ from the same poll without reply")
	}
}

func TestSendMessageNormalizesPollsBeforeTheRepository(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	access := testAccess(uuid.New())
	poll := PollEmbedInput{Question: " Q ", Options: []string{"a", "b"}, AllowMultiple: true}
	if _, err := service.SendMessage(context.Background(), access, uuid.New(), SendMessageInput{
		ClientMessageID: uuid.New(), Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &poll},
	}); err != nil {
		t.Fatal(err)
	}
	sent := repository.sendInput.Embed
	if sent == nil || sent.Poll == nil || sent.Poll.Question != "Q" ||
		sent.Poll.VoterVisibility != PollVoterVisibilityPublic || poll.Question != " Q " {
		t.Fatalf("normalized send=%+v caller=%+v", sent, poll)
	}
	calls := repository.sendInput
	for name, embed := range map[string]MessageEmbedInput{
		"missing poll":   {Kind: EmbedKindPoll},
		"poll with user": {Kind: EmbedKindPoll, UserID: uuid.New(), Poll: &poll},
		"sticker + poll": {Kind: EmbedKindSticker, StickerID: "noto:1f600", Poll: &poll},
		"bad poll":       {Kind: EmbedKindPoll, Poll: &PollEmbedInput{Question: "q"}},
	} {
		input := embed
		if _, err := service.SendMessage(context.Background(), access, uuid.New(), SendMessageInput{
			ClientMessageID: uuid.New(), Embed: &input,
		}); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("%s err=%v, want invalid input", name, err)
		}
	}
	if _, err := service.SendMessage(context.Background(), access, uuid.New(), SendMessageInput{
		ClientMessageID: uuid.New(), Content: "caption", Embed: &MessageEmbedInput{Kind: EmbedKindPoll, Poll: &poll},
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("poll with caption err=%v", err)
	}
	if repository.sendInput.ClientMessageID != calls.ClientMessageID {
		t.Fatal("invalid polls reached the repository")
	}
}

func pollTestRecord(creator uuid.UUID) pollRecord {
	return pollRecord{
		messageID: uuid.New(), creatorID: creator, question: "Q", allowMultiple: true,
		visibility: PollVoterVisibilityPublic, state: PollStateOpen, createdAt: time.Now(),
		options: []PollOption{{Index: 0, Label: "A"}, {Index: 1, Label: "B"}},
		counts:  []int{3, 1}, voters: 4, mine: []int{},
	}
}

func TestProjectPollAppliesVisibilityAndAuthorityMatrix(t *testing.T) {
	t.Parallel()
	creator, student, teacher := uuid.New(), uuid.New(), uuid.New()
	studentView := pollViewer{actorID: student, canReact: true, canPost: true}
	teacherView := pollViewer{actorID: teacher, canReact: true, canPost: true, canModerate: true, moderatorRole: true}
	creatorView := pollViewer{actorID: creator, canReact: true, canPost: true}

	open := pollTestRecord(creator)
	embed := projectPoll(open, studentView)
	if embed.Kind != EmbedKindPoll || !embed.Available || embed.State != PollStateOpen ||
		!embed.Viewer.CanVote || embed.Viewer.CanAddOption || embed.Viewer.CanClose ||
		!embed.Viewer.CanViewVoters || embed.Viewer.HasVoted || !embed.Tally.Visible ||
		len(embed.Tally.Counts) != 2 || embed.Tally.Voters != 4 || embed.CloseReason != nil {
		t.Fatalf("student on public poll=%+v", embed)
	}
	if teacher := projectPoll(open, teacherView); !teacher.Viewer.CanClose || !teacher.Viewer.CanAddOption {
		t.Fatalf("teacher=%+v", teacher.Viewer)
	}
	if own := projectPoll(open, creatorView); !own.Viewer.CanClose || !own.Viewer.CanAddOption {
		t.Fatalf("creator=%+v", own.Viewer)
	}

	// D7: paused posting keeps voting; adding options needs posting.
	paused := projectPoll(open, pollViewer{actorID: student, canReact: true})
	if !paused.Viewer.CanVote || paused.Viewer.CanAddOption {
		t.Fatalf("paused room viewer=%+v", paused.Viewer)
	}
	members := open
	members.allowMemberOptions = true
	if !projectPoll(members, studentView).Viewer.CanAddOption {
		t.Fatal("allow_member_options must let members add options")
	}
	full := members
	for index := 2; index < MaximumPollOptions; index++ {
		full.options = append(full.options, PollOption{Index: index, Label: "x"})
	}
	if projectPoll(full, teacherView).Viewer.CanAddOption {
		t.Fatal("a poll with 10 options accepts no more")
	}

	hidden := open
	hidden.hideResultsUntilVoted = true
	if view := projectPoll(hidden, studentView); view.Tally.Visible || view.Tally.Counts != nil ||
		view.Viewer.CanViewVoters || view.Tally.Voters != 4 {
		t.Fatalf("hidden before vote=%+v", view.Tally)
	}
	voted := hidden
	voted.mine = []int{1}
	if view := projectPoll(voted, studentView); !view.Tally.Visible || !view.Viewer.HasVoted ||
		len(view.Tally.Mine) != 1 || view.Tally.Mine[0] != 1 {
		t.Fatalf("hidden after vote=%+v", view)
	}
	if !projectPoll(hidden, creatorView).Tally.Visible || !projectPoll(hidden, teacherView).Tally.Visible {
		t.Fatal("creators and moderators always see results")
	}

	moderators := open
	moderators.visibility = PollVoterVisibilityModerators
	if projectPoll(moderators, studentView).Viewer.CanViewVoters ||
		!projectPoll(moderators, teacherView).Viewer.CanViewVoters ||
		!projectPoll(moderators, pollViewer{actorID: teacher, moderatorRole: true}).Viewer.CanViewVoters {
		t.Fatal("moderators-only voters are visible to moderators only (also on archived classes)")
	}
	anonymous := open
	anonymous.visibility = PollVoterVisibilityAnonymous
	if view := projectPoll(anonymous, teacherView); view.Viewer.CanViewVoters || !view.Tally.Visible {
		t.Fatalf("anonymous=%+v", view)
	}

	deadline := time.Now().Add(time.Hour).UTC()
	remaining := int64(3600)
	timed := open
	timed.closesAt, timed.remainingSeconds = &deadline, &remaining
	if view := projectPoll(timed, studentView); view.RemainingSeconds == nil || *view.RemainingSeconds != 3600 ||
		view.ClosesAt == nil {
		t.Fatalf("timed=%+v", view)
	}
	expired := timed
	expired.expired = true
	if view := projectPoll(expired, teacherView); view.State != PollStateClosed || view.CloseReason == nil ||
		*view.CloseReason != PollCloseDeadline || view.RemainingSeconds != nil ||
		view.Viewer.CanVote || view.Viewer.CanClose || view.Viewer.CanAddOption {
		t.Fatalf("expired=%+v", view)
	}
	recalled := open
	recalled.state = PollStateClosed
	reason := PollCloseMessageRecalled
	recalled.closeReason = &reason
	if view := projectPoll(recalled, studentView); view.State != PollStateClosed ||
		*view.CloseReason != PollCloseMessageRecalled {
		t.Fatalf("closed=%+v", view)
	}
	hiddenClosed := recalled
	hiddenClosed.hideResultsUntilVoted = true
	if !projectPoll(hiddenClosed, studentView).Tally.Visible {
		t.Fatal("a closed poll shows its results to everyone")
	}
}

func TestPollJSONShapes(t *testing.T) {
	t.Parallel()
	creator := uuid.New()
	body, err := json.Marshal(projectPoll(pollTestRecord(creator), pollViewer{actorID: creator, canReact: true, canPost: true}))
	if err != nil {
		t.Fatal(err)
	}
	if string(body) != `{"kind":"poll","available":true,"question":"Q","options":[{"index":0,"label":"A","added_by_member":false},{"index":1,"label":"B","added_by_member":false}],"allow_multiple":true,"voter_visibility":"public","hide_results_until_voted":false,"allow_member_options":false,"state":"open","viewer":{"can_vote":true,"can_add_option":true,"can_close":true,"can_view_voters":true,"has_voted":false},"tally":{"visible":true,"counts":[3,1],"voters":4,"mine":[]}}` {
		t.Fatalf("poll body=%s", body)
	}
	message, err := json.Marshal(Message{ID: uuid.New(), State: MessageStateActive})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(message), `"poll"`) || strings.Contains(string(message), `"pinned"`) {
		t.Fatalf("message without poll or pin serialized them: %s", message)
	}
	pinned, err := json.Marshal(MessagePinResult{MessageID: creator})
	if err != nil || string(pinned) != `{"message_id":"`+creator.String()+`"}` {
		t.Fatalf("unpinned result=%s err=%v", pinned, err)
	}
	info, err := json.Marshal(MessagePinInfo{PinnedAt: time.Date(2026, 11, 29, 1, 2, 3, 0, time.UTC)})
	if err != nil || string(info) != `{"pinned_at":"2026-11-29T01:02:03Z"}` {
		t.Fatalf("pin of a former member=%s err=%v", info, err)
	}
	access, err := json.Marshal(ViewerAccess{CanPinMessages: true, CanCreatePolls: true})
	if err != nil || !strings.Contains(string(access), `"can_pin_messages":true`) ||
		!strings.Contains(string(access), `"can_create_polls":true`) {
		t.Fatalf("viewer access=%s err=%v", access, err)
	}
	former, err := json.Marshal(PollVoter{OptionIndexes: []int{2}, VotedAt: time.Date(2026, 11, 29, 0, 0, 0, 0, time.UTC)})
	if err != nil || string(former) != `{"active_member":false,"option_indexes":[2],"voted_at":"2026-11-29T00:00:00Z"}` {
		t.Fatalf("former voter=%s err=%v", former, err)
	}
}

func TestPollCursorsAreScopedAndIdentityFree(t *testing.T) {
	t.Parallel()
	tenantID, messageID, conversationID := uuid.New(), uuid.New(), uuid.New()
	option := 2
	encoded, err := encodePollVoterCursor(tenantID, messageID, &option, pollVoterCursor{VotedAt: 1_700_000_000_000_000, Skip: 3})
	if err != nil || !strings.HasPrefix(encoded, pollVoterCursorPrefix) {
		t.Fatalf("cursor=%q err=%v", encoded, err)
	}
	decoded, present, err := decodePollVoterCursor(tenantID, messageID, &option, encoded)
	if err != nil || !present || decoded.VotedAt != 1_700_000_000_000_000 || decoded.Skip != 3 {
		t.Fatalf("decoded=%+v present=%v err=%v", decoded, present, err)
	}
	other := 1
	for name, decode := range map[string]func() error{
		"other filter":  func() error { _, _, err := decodePollVoterCursor(tenantID, messageID, &other, encoded); return err },
		"no filter":     func() error { _, _, err := decodePollVoterCursor(tenantID, messageID, nil, encoded); return err },
		"other message": func() error { _, _, err := decodePollVoterCursor(tenantID, uuid.New(), &option, encoded); return err },
		"other tenant":  func() error { _, _, err := decodePollVoterCursor(uuid.New(), messageID, &option, encoded); return err },
		"reaction prefix": func() error {
			_, _, err := decodePollVoterCursor(tenantID, messageID, &option, "threactv1_"+strings.TrimPrefix(encoded, pollVoterCursorPrefix))
			return err
		},
	} {
		if err := decode(); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("%s err=%v", name, err)
		}
	}
	if _, err := encodePollVoterCursor(tenantID, messageID, nil, pollVoterCursor{VotedAt: 1, Skip: maximumPollVoterCursorSkip + 1}); err == nil {
		t.Fatal("an unbounded skip must be rejected")
	}
	if strings.Contains(encoded, messageID.String()) {
		t.Fatal("cursor must not carry identifiers")
	}
	list, err := encodePollListCursor(tenantID, conversationID, pollListCursor{BeforeSequence: 42})
	if err != nil {
		t.Fatal(err)
	}
	if cursor, err := decodePollListCursor(tenantID, conversationID, list); err != nil || cursor.BeforeSequence != 42 {
		t.Fatalf("list cursor=%+v err=%v", cursor, err)
	}
	if _, err := decodePollListCursor(tenantID, uuid.New(), list); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("list cursor of another conversation err=%v", err)
	}
	if _, err := decodeMessageCursor(tenantID, conversationID, list); !errors.Is(err, ErrInvalidInput) {
		t.Fatal("a poll list cursor must not page messages")
	}
}

func TestActorRateLimiterBoundsVotesPerActor(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 11, 29, 8, 0, 0, 0, time.UTC)
	limiter := newActorRateLimiter(3, time.Minute, actorPollVoteRateQuota)
	limiter.now = func() time.Time { return now }
	tenantID, actorID := uuid.New(), uuid.New()
	for range 3 {
		if err := limiter.allow(tenantID, actorID); err != nil {
			t.Fatal(err)
		}
		now = now.Add(10 * time.Second)
	}
	err := limiter.allow(tenantID, actorID)
	var quota *featurecontrol.QuotaExceededError
	if !errors.As(err, &quota) || !errors.Is(err, featurecontrol.ErrQuotaExceeded) ||
		quota.RetryAfter != 30*time.Second || quota.Quota != actorPollVoteRateQuota || quota.Limit != 3 {
		t.Fatalf("fourth vote err=%v quota=%+v", err, quota)
	}
	if err := limiter.allow(tenantID, uuid.New()); err != nil {
		t.Fatalf("another actor is independent: %v", err)
	}
	now = now.Add(31 * time.Second)
	if err := limiter.allow(tenantID, actorID); err != nil {
		t.Fatalf("the window slides: %v", err)
	}
}

func TestPollServiceValidatesBeforeTheRepository(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	access := testAccess(uuid.New())
	conversationID, messageID := uuid.New(), uuid.New()

	for _, choices := range [][]int{{-1}, {10}, {1, 1}, {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0}} {
		if _, err := service.VotePoll(ctx, access, conversationID, messageID, PollVoteInput{OptionIndexes: choices}); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("vote %v err=%v", choices, err)
		}
	}
	if _, err := service.VotePoll(ctx, access, conversationID, uuid.Nil, PollVoteInput{}); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("nil message err=%v", err)
	}
	if _, err := service.VotePoll(ctx, access, uuid.Nil, messageID, PollVoteInput{}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("nil conversation err=%v", err)
	}
	if _, err := service.VotePoll(ctx, AccessContext{}, conversationID, messageID, PollVoteInput{}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	if repository.polls.voteCalls != 0 {
		t.Fatal("invalid votes reached the repository")
	}
	if _, err := service.VotePoll(ctx, access, conversationID, messageID, PollVoteInput{OptionIndexes: []int{3, 1}}); err != nil {
		t.Fatal(err)
	}
	if got := repository.polls.voteInput.OptionIndexes; len(got) != 2 || got[0] != 1 || got[1] != 3 {
		t.Fatalf("vote choices=%v, want sorted", got)
	}
	if _, err := service.VotePoll(ctx, access, conversationID, messageID, PollVoteInput{OptionIndexes: []int{}}); err != nil ||
		repository.polls.voteInput.OptionIndexes == nil {
		t.Fatalf("retraction err=%v input=%+v", err, repository.polls.voteInput)
	}
	// The 60-per-minute window trips on the 61st request of one actor.
	limited := &fakeRepository{}
	limitedService, _ := NewService(limited)
	for range pollVoteRateLimit {
		if _, err := limitedService.VotePoll(ctx, access, conversationID, messageID, PollVoteInput{OptionIndexes: []int{0}}); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := limitedService.VotePoll(ctx, access, conversationID, messageID, PollVoteInput{OptionIndexes: []int{0}}); !errors.Is(err, featurecontrol.ErrQuotaExceeded) ||
		limited.polls.voteCalls != pollVoteRateLimit {
		t.Fatalf("61st vote err=%v calls=%d", err, limited.polls.voteCalls)
	}

	if _, err := service.AddPollOption(ctx, access, conversationID, messageID, AddPollOptionInput{Label: "a\nb"}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("multi-line option err=%v", err)
	}
	if _, err := service.AddPollOption(ctx, access, conversationID, messageID, AddPollOptionInput{Label: "  ĐÀ Lạt "}); err != nil {
		t.Fatal(err)
	}
	if option := repository.polls.optionInput; option.Label != "ĐÀ Lạt" || option.labelKey != "da lat" {
		t.Fatalf("option input=%+v", option)
	}
	if _, err := service.ClosePoll(ctx, access, conversationID, messageID); err != nil || repository.polls.closeCalls != 1 {
		t.Fatalf("close err=%v", err)
	}

	for name, input := range map[string]ListPollVotersInput{
		"limit":       {Limit: 101},
		"negative":    {Limit: -1},
		"option":      {OptionIndex: func() *int { value := 10; return &value }()},
		"bad cursor":  {Cursor: "thpollvv1_nope"},
		"foreign cur": {Cursor: "thmsgv1_x"},
	} {
		if _, err := service.ListPollVoters(ctx, access, conversationID, messageID, input); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("%s voters err=%v", name, err)
		}
	}
	voted := time.Date(2026, 11, 29, 0, 0, 0, 0, time.UTC)
	viewerID := access.ActorID
	repository.polls.votersResult = pollVoterListResult{
		Viewer:  &PollVoter{ActiveMember: true, UserID: &viewerID, OptionIndexes: []int{0}, VotedAt: voted},
		Items:   []PollVoter{{OptionIndexes: []int{1}, VotedAt: voted}},
		HasMore: true, Next: pollVoterCursor{VotedAt: voted.UnixMicro(), Skip: 1},
	}
	first, err := service.ListPollVoters(ctx, access, conversationID, messageID, ListPollVotersInput{})
	if err != nil || first.Viewer == nil || first.NextCursor == "" || repository.polls.votersInput.Limit != defaultPollVoterListLimit {
		t.Fatalf("first voters page=%+v err=%v", first, err)
	}
	second, err := service.ListPollVoters(ctx, access, conversationID, messageID, ListPollVotersInput{Cursor: first.NextCursor})
	if err != nil || second.Viewer != nil || repository.polls.votersCursor == nil || repository.polls.votersCursor.Skip != 1 {
		t.Fatalf("second voters page=%+v err=%v", second, err)
	}

	if _, err := service.ListPolls(ctx, access, conversationID, ListPollsInput{Limit: maximumPollListLimit + 1}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("poll list limit err=%v", err)
	}
	repository.polls.listResult = pollListResult{Items: []ConversationPollItem{{MessageID: messageID, Sequence: 9}}, HasMore: true}
	page, err := service.ListPolls(ctx, access, conversationID, ListPollsInput{})
	if err != nil || page.NextCursor == "" || repository.polls.listInput.Limit != defaultPollListLimit {
		t.Fatalf("poll list=%+v err=%v", page, err)
	}
	if _, err := service.ListPolls(ctx, access, conversationID, ListPollsInput{Cursor: page.NextCursor}); err != nil ||
		repository.polls.listCursor.BeforeSequence != 9 {
		t.Fatalf("poll list cursor=%+v err=%v", repository.polls.listCursor, err)
	}

	if _, err := service.SetMessagePin(ctx, access, conversationID, messageID, PinMessageInput{Pinned: true}); err != nil ||
		!repository.polls.pinInput.Pinned {
		t.Fatalf("pin err=%v input=%+v", err, repository.polls.pinInput)
	}
	pins, err := service.ListPins(ctx, access, conversationID)
	if err != nil || pins.Items == nil {
		t.Fatalf("pins=%+v err=%v, want an empty array", pins, err)
	}
	repository.polls.err = ErrPollVotersHidden
	if _, err := service.ListPollVoters(ctx, access, conversationID, messageID, ListPollVotersInput{}); !errors.Is(err, ErrPollVotersHidden) {
		t.Fatalf("repository errors pass through: %v", err)
	}
}

func TestPollAndPinRepositoriesKeepP408OrderAndMessageBoundary(t *testing.T) {
	t.Parallel()
	polls := readP408RepositorySource(t, "postgres_poll_repository.go")
	pins := readP408RepositorySource(t, "postgres_pin_repository.go")
	for name, source := range map[string]string{"poll": polls, "pin": pins} {
		for _, forbidden := range []string{
			"audit.", "outbox.", "audit_events", "outbox_events", "slog", "log.Print",
			"UPDATE tutorhub.conversations", "message_receipts", "version = ",
			// Errors never interpolate questions, labels or choices.
			"%s", "%v", "%d", "%q", "%+v",
		} {
			if strings.Contains(source, forbidden) {
				t.Fatalf("%s repository must not contain %q", name, forbidden)
			}
		}
	}
	prefix := polls[strings.Index(polls, "func (repository *PostgresRepository) beginMessageActionMutation"):]
	prefix = prefix[:strings.Index(prefix, "\n}\n")]
	previous := -1
	for _, step := range []string{
		"authorizeMessageRead(",
		"featurecontrol.FeatureConversations",
		"authorizeMessageWrite(",
		"authorizeMessageReact(",
		"clock_timestamp()",
		"loadMessageForUpdate(",
		"ErrMessageDeleted",
	} {
		index := strings.Index(prefix, step)
		if index < 0 || index < previous {
			t.Fatalf("message action step %q is missing or out of order", step)
		}
		previous = index
	}
	for function, gate := range map[string]string{
		"VotePoll":      "messageID, false,",
		"AddPollOption": "messageID, true,",
		"ClosePoll":     "messageID, false,",
		"SetMessagePin": "messageID, true,",
	} {
		source := polls
		if function == "SetMessagePin" {
			source = pins
		}
		body := source[strings.Index(source, "func (repository *PostgresRepository) "+function+"("):]
		begin := strings.Index(body, "beginMessageActionMutation(")
		if begin < 0 || !strings.Contains(body[begin:begin+200], gate) {
			t.Fatalf("%s must open with beginMessageActionMutation(%s)", function, gate)
		}
		if function != "SetMessagePin" && strings.Index(body, "lockMessagePoll(") < begin {
			t.Fatalf("%s must lock the poll after the conversation and the message", function)
		}
	}
	// Row locks only on message_polls; options and embeds are insert-only.
	if !strings.Contains(polls, "WHERE tenant_id = $1 AND conversation_id = $2 AND message_id = $3\nFOR UPDATE`") {
		t.Fatal("the poll row must be locked FOR UPDATE")
	}
	for _, pattern := range []string{
		`(?s)FROM tutorhub\.message_poll_options[^\x60]*?\x60`,
		`(?s)FROM tutorhub\.message_embeds[^\x60]*?\x60`,
	} {
		for _, match := range regexp.MustCompile(pattern).FindAllString(polls+pins, -1) {
			if strings.Contains(match, "FOR UPDATE") || strings.Contains(match, "FOR SHARE") {
				t.Fatal("insert-only poll options and embeds can never be row-locked by the runtime")
			}
		}
	}
	if !strings.Contains(polls, "advanceConversationActivity(ctx, transaction, tenantID, conversationID, nil)") ||
		!strings.Contains(polls, "UPDATE tutorhub.messages\nSET change_seq = $4\nWHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`") {
		t.Fatal("poll and pin changes move only the watermark and the message change_seq")
	}
	if !strings.Contains(pins, "if pinned >= maximumConversationPins {") ||
		strings.Count(pins, "requirePinCapacity(") < 2 {
		t.Fatal("pins must enforce the 10-pin cap")
	}

	messages := readP408RepositorySource(t, "postgres_message_repository.go")
	deleteSource := messages[strings.Index(messages, "func (repository *PostgresRepository) DeleteMessage"):strings.Index(messages, "func (repository *PostgresRepository) MarkRead")]
	tombstone := strings.Index(deleteSource, "SET content = NULL")
	unpin := strings.Index(deleteSource, "unpinReasonMessageRecalled")
	closePoll := strings.Index(deleteSource, "closeRecalledPoll(")
	commit := strings.Index(deleteSource, "commit message delete")
	if tombstone < 0 || unpin < tombstone || closePoll < unpin || commit < closePoll {
		t.Fatal("DeleteMessage must unpin and close the poll after the tombstone, before commit")
	}
	if !strings.Contains(polls, "close_reason = 'message_recalled'") {
		t.Fatal("a recalled poll closes with close_reason message_recalled")
	}
	sendSource := messages[strings.Index(messages, "func (repository *PostgresRepository) SendMessage"):strings.Index(messages, "func (repository *PostgresRepository) EditMessage")]
	embed := strings.Index(sendSource, "insertMessageEmbed(")
	poll := strings.Index(sendSource, "insertMessagePoll(")
	pin := strings.Index(sendSource, "pinMessage(")
	if embed < 0 || poll < embed || pin < poll {
		t.Fatal("SendMessage must insert the embed, the poll, then pin_on_create in one transaction")
	}
	prepare := polls[strings.Index(polls, "func (repository *PostgresRepository) preparePollEmbed"):]
	prepare = prepare[:strings.Index(prepare, "\n}\n")]
	for _, required := range []string{
		"kind != KindClass && kind != KindRoom", "ErrPollForbidden",
		"minimumPollDeadline", "maximumPollDeadline", "requirePinAuthority(", "requirePinCapacity(",
	} {
		if !strings.Contains(prepare, required) {
			t.Fatalf("preparePollEmbed is missing %q", required)
		}
	}

	extras := readP408RepositorySource(t, "postgres_sync_repository.go")
	for _, required := range []string{
		"repository.loadMessagePolls(", "loadMessagePins(", "return loadMessageReactions(",
		"CASE WHEN target.state = 'active' THEN left(poll.question, $4) END",
		"CASE WHEN latest.state = 'active' THEN left(poll.question, $3) END",
	} {
		if !strings.Contains(extras, required) {
			t.Fatalf("message projections are missing %q", required)
		}
	}
	projection := readP408RepositorySource(t, "postgres_repository.go")
	for _, required := range []string{
		"item.ViewerAccess.CanPinMessages = item.ViewerAccess.CanPostMessages\n",
		"item.ViewerAccess.CanCreatePolls = item.ViewerAccess.CanPostMessages",
		"item.ViewerAccess.CanPinMessages = item.ViewerAccess.CanModerateMessages",
	} {
		if !strings.Contains(projection, required) {
			t.Fatalf("conversation projection is missing %q", required)
		}
	}
	directCase := projection[strings.Index(projection, "case KindDirect:"):strings.Index(projection, "case KindClass:")]
	if strings.Contains(directCase, "CanCreatePolls") {
		t.Fatal("direct conversations never allow polls (D4)")
	}
	controls := readP408RepositorySource(t, "postgres_attachment_repository.go")
	if !strings.Contains(controls, "item.ViewerAccess.CanCreatePolls = item.ViewerAccess.CanPostMessages") ||
		!strings.Contains(controls, "item.ViewerAccess.CanPinMessages = item.ViewerAccess.CanPostMessages &&\n\t\t\titem.ViewerAccess.CanModerateMessages") {
		t.Fatal("room polls and pins must follow the posting switch and moderation")
	}
}
