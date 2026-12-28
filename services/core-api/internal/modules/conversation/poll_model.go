package conversation

import (
	"encoding/binary"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"
)

// MSG-SYNC-03 (ADR-0048 v2 §4, D2–D8): Zalo-parity polls and shared pins.
// Questions, labels and choices are protected content: they are never
// logged and never part of an error message.

const (
	// EmbedKindPoll marks a poll message; its lifecycle lives in
	// tutorhub.message_polls and is projected through Message.Poll.
	EmbedKindPoll EmbedKind = "poll"
	// MessageContentPoll names a poll in reply_to and last_message.
	MessageContentPoll MessageContentKind = "poll"

	PollVoterVisibilityPublic     PollVoterVisibility = "public"
	PollVoterVisibilityModerators PollVoterVisibility = "moderators"
	PollVoterVisibilityAnonymous  PollVoterVisibility = "anonymous"

	PollStateOpen   PollState = "open"
	PollStateClosed PollState = "closed"

	PollCloseManual          PollCloseReason = "manual"
	PollCloseMessageRecalled PollCloseReason = "message_recalled"
	// PollCloseDeadline is projected (never stored) once closes_at passed.
	PollCloseDeadline PollCloseReason = "deadline"

	minimumPollOptions        = 2
	MaximumPollOptions        = 10
	maximumPollQuestionRunes  = 200
	maximumPollOptionRunes    = 120
	maximumPollLabelKeyRunes  = 480
	minimumPollDeadline       = 5 * time.Minute
	maximumPollDeadline       = 30 * 24 * time.Hour
	maximumConversationPins   = 10
	pollVoteRateLimit         = 60
	pollVoteRateWindow        = time.Minute
	defaultPollVoterListLimit = 30
	maximumPollVoterListLimit = 100
	defaultPollListLimit      = 20
	maximumPollListLimit      = 50
)

var (
	// ErrPollForbidden rejects a poll in a direct conversation (D4).
	ErrPollForbidden = errors.New("poll creation forbidden")
	// ErrMessageNotAPoll names a poll action on a message without a poll.
	ErrMessageNotAPoll = errors.New("message is not a poll")
	// ErrPollClosed rejects votes and options after close or the deadline.
	ErrPollClosed = errors.New("poll closed")
	// ErrPollOptionDuplicate rejects an option equal to another after
	// accent and case folding.
	ErrPollOptionDuplicate = errors.New("poll option duplicate")
	// ErrPollOptionLimitReached rejects an eleventh option.
	ErrPollOptionLimitReached = errors.New("poll option limit reached")
	// ErrPollOptionsLocked rejects a member option when the poll does not
	// allow it and the actor is neither its creator nor a moderator.
	ErrPollOptionsLocked = errors.New("poll options locked")
	// ErrPollCloseForbidden rejects closing another member's poll without
	// moderator authority (D3).
	ErrPollCloseForbidden = errors.New("poll close forbidden")
	// ErrPollVotersHidden conceals voter identities (anonymous polls,
	// moderators-only polls, results hidden until voted).
	ErrPollVotersHidden = errors.New("poll voters hidden")
	// ErrPinForbidden rejects pinning without can_pin_messages (D5).
	ErrPinForbidden = errors.New("message pin forbidden")
	// ErrPinLimitReached rejects an eleventh active pin.
	ErrPinLimitReached = errors.New("conversation pin limit reached")
)

type PollVoterVisibility string

type PollState string

type PollCloseReason string

// ValidPollVoterVisibility reports whether visibility is stored as is.
func ValidPollVoterVisibility(visibility PollVoterVisibility) bool {
	switch visibility {
	case PollVoterVisibilityPublic, PollVoterVisibilityModerators, PollVoterVisibilityAnonymous:
		return true
	default:
		return false
	}
}

// PollEmbedInput is a poll a sender asks the server to create. Defaults
// (allow_multiple true, voter_visibility public) are applied by the HTTP
// layer before the request fingerprint is computed.
type PollEmbedInput struct {
	Question              string
	Options               []string
	AllowMultiple         bool
	VoterVisibility       PollVoterVisibility
	HideResultsUntilVoted bool
	AllowMemberOptions    bool
	ClosesAt              *time.Time
	PinOnCreate           bool
}

// PollOption is one choice; AddedByMember marks an option added after the
// poll was created.
type PollOption struct {
	Index         int    `json:"index"`
	Label         string `json:"label"`
	AddedByMember bool   `json:"added_by_member"`
}

// PollViewerState is what the reader may do with the poll right now.
type PollViewerState struct {
	CanVote       bool `json:"can_vote"`
	CanAddOption  bool `json:"can_add_option"`
	CanClose      bool `json:"can_close"`
	CanViewVoters bool `json:"can_view_voters"`
	HasVoted      bool `json:"has_voted"`
}

// PollTally carries per-option counts only while Visible.
type PollTally struct {
	Visible bool  `json:"visible"`
	Counts  []int `json:"counts,omitempty"`
	Voters  int   `json:"voters"`
	Mine    []int `json:"mine"`
}

// PollEmbed is the reader-specific projection of a poll on an active
// message; tombstones never expose it.
type PollEmbed struct {
	Kind                  EmbedKind           `json:"kind"`
	Available             bool                `json:"available"`
	Question              string              `json:"question"`
	Options               []PollOption        `json:"options"`
	AllowMultiple         bool                `json:"allow_multiple"`
	VoterVisibility       PollVoterVisibility `json:"voter_visibility"`
	HideResultsUntilVoted bool                `json:"hide_results_until_voted"`
	AllowMemberOptions    bool                `json:"allow_member_options"`
	ClosesAt              *time.Time          `json:"closes_at,omitempty"`
	RemainingSeconds      *int64              `json:"remaining_seconds,omitempty"`
	State                 PollState           `json:"state"`
	CloseReason           *PollCloseReason    `json:"close_reason,omitempty"`
	Viewer                PollViewerState     `json:"viewer"`
	Tally                 PollTally           `json:"tally"`
}

// PollVoteInput replaces the viewer's choices; an empty list retracts.
type PollVoteInput struct {
	OptionIndexes []int
}

// AddPollOptionInput is one member option; labelKey is set by the service.
type AddPollOptionInput struct {
	Label    string
	labelKey string
}

// ListPollVotersInput filters and pages the "N người bình chọn" sheet.
type ListPollVotersInput struct {
	OptionIndex *int
	Limit       int
	Cursor      string
}

// PollVoter is one member on the voters sheet; identity only while active
// (ADR-0040).
type PollVoter struct {
	ActiveMember  bool       `json:"active_member"`
	UserID        *uuid.UUID `json:"user_id,omitempty"`
	DisplayName   *string    `json:"display_name,omitempty"`
	AvatarURL     *string    `json:"avatar_url,omitempty"`
	OptionIndexes []int      `json:"option_indexes"`
	VotedAt       time.Time  `json:"voted_at"`
}

// PollVotersPage pins the viewer first (first page only, never in Items).
type PollVotersPage struct {
	Viewer     *PollVoter  `json:"viewer,omitempty"`
	Items      []PollVoter `json:"items"`
	NextCursor string      `json:"next_cursor,omitempty"`
}

type pollVoterListResult struct {
	Viewer  *PollVoter
	Items   []PollVoter
	HasMore bool
	Next    pollVoterCursor
}

// ListPollsInput pages the board tab "Bình chọn".
type ListPollsInput struct {
	Limit  int
	Cursor string
}

// ConversationPollItem is one poll of the shared board.
type ConversationPollItem struct {
	MessageID uuid.UUID     `json:"message_id"`
	Sequence  int64         `json:"sequence"`
	Author    MessageAuthor `json:"author"`
	CreatedAt time.Time     `json:"created_at"`
	Poll      PollEmbed     `json:"poll"`
}

// ConversationPollsPage is newest-first.
type ConversationPollsPage struct {
	Items      []ConversationPollItem `json:"items"`
	NextCursor string                 `json:"next_cursor,omitempty"`
}

type pollListResult struct {
	Items   []ConversationPollItem
	HasMore bool
}

// MessagePinInfo is projected on pinned active messages. PinnedBy is set
// only while the member who pinned is active (ADR-0040).
type MessagePinInfo struct {
	PinnedAt time.Time      `json:"pinned_at"`
	PinnedBy *MessageAuthor `json:"pinned_by,omitempty"`
}

// PinMessageInput pins (true) or unpins (false) idempotently.
type PinMessageInput struct {
	Pinned bool
}

// MessagePinResult is the message's pin state after the request.
type MessagePinResult struct {
	MessageID uuid.UUID       `json:"message_id"`
	Pinned    *MessagePinInfo `json:"pinned,omitempty"`
}

// PinnedMessage is one pinned message with enough metadata for the banner
// and the board even when the message is not loaded in the thread.
type PinnedMessage struct {
	MessageID       uuid.UUID          `json:"message_id"`
	Sequence        int64              `json:"sequence"`
	Author          MessageAuthor      `json:"author"`
	Kind            MessageContentKind `json:"kind"`
	Excerpt         string             `json:"excerpt"`
	AttachmentCount int                `json:"attachment_count"`
	CreatedAt       time.Time          `json:"created_at"`
	PinnedAt        time.Time          `json:"pinned_at"`
	PinnedBy        *MessageAuthor     `json:"pinned_by,omitempty"`
}

// ConversationPins lists at most 10 pins, newest pin first.
type ConversationPins struct {
	Items []PinnedMessage `json:"items"`
}

// normalizePollInput validates a new poll and returns its canonical form
// (NFC text, folded-unique options, UTC microsecond deadline).
func normalizePollInput(input PollEmbedInput) (PollEmbedInput, error) {
	question, err := normalizePollText(input.Question, maximumPollQuestionRunes)
	if err != nil {
		return PollEmbedInput{}, err
	}
	if len(input.Options) < minimumPollOptions || len(input.Options) > MaximumPollOptions {
		return PollEmbedInput{}, ErrInvalidInput
	}
	options := make([]string, 0, len(input.Options))
	keys := make(map[string]struct{}, len(input.Options))
	for _, raw := range input.Options {
		label, key, err := normalizePollOption(raw)
		if err != nil {
			return PollEmbedInput{}, err
		}
		if _, duplicate := keys[key]; duplicate {
			return PollEmbedInput{}, ErrPollOptionDuplicate
		}
		keys[key] = struct{}{}
		options = append(options, label)
	}
	visibility := input.VoterVisibility
	if visibility == "" {
		visibility = PollVoterVisibilityPublic
	}
	if !ValidPollVoterVisibility(visibility) {
		return PollEmbedInput{}, ErrInvalidInput
	}
	normalized := PollEmbedInput{
		Question:              question,
		Options:               options,
		AllowMultiple:         input.AllowMultiple,
		VoterVisibility:       visibility,
		HideResultsUntilVoted: input.HideResultsUntilVoted,
		AllowMemberOptions:    input.AllowMemberOptions,
		PinOnCreate:           input.PinOnCreate,
	}
	if input.ClosesAt != nil {
		if input.ClosesAt.IsZero() {
			return PollEmbedInput{}, ErrInvalidInput
		}
		closesAt := input.ClosesAt.UTC().Truncate(time.Microsecond)
		normalized.ClosesAt = &closesAt
	}
	return normalized, nil
}

// normalizePollOption returns the stored label and its duplicate key.
func normalizePollOption(raw string) (string, string, error) {
	label, err := normalizePollText(raw, maximumPollOptionRunes)
	if err != nil {
		return "", "", err
	}
	key := pollLabelKey(label)
	if key == "" || utf8.RuneCountInString(key) > maximumPollLabelKeyRunes {
		return "", "", ErrInvalidInput
	}
	return label, key, nil
}

// normalizePollText is single-line NFC text of 1..maximum runes without
// control characters (the database rejects CR/LF and untrimmed values).
func normalizePollText(value string, maximum int) (string, error) {
	if !utf8.ValidString(value) {
		return "", ErrInvalidInput
	}
	value = strings.TrimSpace(norm.NFC.String(value))
	if value == "" || utf8.RuneCountInString(value) > maximum {
		return "", ErrInvalidInput
	}
	for _, r := range value {
		if unicode.IsControl(r) || r == ' ' || r == ' ' {
			return "", ErrInvalidInput
		}
	}
	return value, nil
}

// pollLabelKey folds Vietnamese accents and case ("Đà Lạt" == "da lat"):
// NFD, drop combining marks, đ -> d, lower case, collapse whitespace.
func pollLabelKey(label string) string {
	var builder strings.Builder
	pendingSpace := false
	for _, r := range norm.NFD.String(label) {
		if unicode.Is(unicode.Mn, r) {
			continue
		}
		if unicode.IsSpace(r) {
			pendingSpace = builder.Len() > 0
			continue
		}
		if r == 'đ' || r == 'Đ' {
			r = 'd'
		}
		if pendingSpace {
			builder.WriteByte(' ')
			pendingSpace = false
		}
		builder.WriteRune(unicode.ToLower(r))
	}
	return norm.NFC.String(builder.String())
}

// normalizePollVote sorts choices and rejects duplicates and indexes
// outside 0..9; the option count and allow_multiple are checked under the
// poll row lock.
func normalizePollVote(values []int) ([]int, error) {
	if len(values) > MaximumPollOptions {
		return nil, ErrInvalidInput
	}
	normalized := append([]int{}, values...)
	slices.Sort(normalized)
	for index, value := range normalized {
		if value < 0 || value >= MaximumPollOptions ||
			(index > 0 && normalized[index-1] == value) {
			return nil, ErrInvalidInput
		}
	}
	return normalized, nil
}

// pollRequestPayload is the \x00embed:poll\x00 fingerprint domain: every
// stored setting, every option and pin_on_create, length-prefixed so no two
// polls share a payload.
func pollRequestPayload(poll PollEmbedInput) []byte {
	payload := make([]byte, 0, 64+len(poll.Question)+len(poll.Options)*32)
	payload = append(payload, 0)
	payload = append(payload, "embed:"...)
	payload = append(payload, EmbedKindPoll...)
	payload = append(payload, 0)
	payload = appendPollText(payload, poll.Question)
	payload = append(payload, byte(len(poll.Options)))
	for _, option := range poll.Options {
		payload = appendPollText(payload, option)
	}
	var flags byte
	for bit, enabled := range []bool{
		poll.AllowMultiple, poll.HideResultsUntilVoted, poll.AllowMemberOptions, poll.PinOnCreate,
	} {
		if enabled {
			flags |= 1 << bit
		}
	}
	payload = append(payload, flags)
	payload = append(payload, byte(len(poll.VoterVisibility)))
	payload = append(payload, poll.VoterVisibility...)
	if poll.ClosesAt == nil {
		return append(payload, 0)
	}
	payload = append(payload, 1)
	return binary.BigEndian.AppendUint64(payload, uint64(poll.ClosesAt.UnixMicro()))
}

func appendPollText(payload []byte, value string) []byte {
	payload = binary.BigEndian.AppendUint16(payload, uint16(len(value)))
	return append(payload, value...)
}

// pollRecord is one stored poll with its tallies, read in a single
// statement batch before the reader-specific projection.
type pollRecord struct {
	messageID             uuid.UUID
	creatorID             uuid.UUID
	question              string
	allowMultiple         bool
	visibility            PollVoterVisibility
	hideResultsUntilVoted bool
	allowMemberOptions    bool
	closesAt              *time.Time
	state                 PollState
	closeReason           *PollCloseReason
	createdAt             time.Time
	expired               bool
	remainingSeconds      *int64
	options               []PollOption
	counts                []int
	voters                int
	mine                  []int
}

// pollViewer is the reader's conversation authority for poll projections.
// moderatorRole is the reading authority of teachers and room moderators
// (also on archived classes and closed rooms); canModerate is the write
// authority used for closing and member options.
type pollViewer struct {
	actorID       uuid.UUID
	canReact      bool
	canPost       bool
	canModerate   bool
	moderatorRole bool
}

func pollViewerFromConversation(actorID uuid.UUID, item Conversation) pollViewer {
	return pollViewer{
		actorID:       actorID,
		canReact:      item.ViewerAccess.CanReactMessages,
		canPost:       item.ViewerAccess.CanPostMessages,
		canModerate:   item.ViewerAccess.CanModerateMessages,
		moderatorRole: item.ViewerAccess.CanModerateMessages || item.messageModeratorRole,
	}
}

func (record pollRecord) closed() bool {
	return record.state == PollStateClosed || record.expired
}

// resultsVisible: counts are hidden by hide_results_until_voted until the
// reader votes, unless the reader created the poll, moderates, or the poll
// is closed (research §4.1).
func (record pollRecord) resultsVisible(viewer pollViewer) bool {
	return !record.hideResultsUntilVoted || len(record.mine) > 0 || record.closed() ||
		record.creatorID == viewer.actorID || viewer.moderatorRole
}

// votersVisible: never for anonymous polls; moderators-only polls only for
// moderators; always behind resultsVisible.
func (record pollRecord) votersVisible(viewer pollViewer) bool {
	if !record.resultsVisible(viewer) {
		return false
	}
	switch record.visibility {
	case PollVoterVisibilityPublic:
		return true
	case PollVoterVisibilityModerators:
		return viewer.moderatorRole
	default:
		return false
	}
}

// projectPoll resolves one poll for one reader.
func projectPoll(record pollRecord, viewer pollViewer) PollEmbed {
	closed := record.closed()
	creator := record.creatorID == viewer.actorID
	embed := PollEmbed{
		Kind:                  EmbedKindPoll,
		Available:             true,
		Question:              record.question,
		Options:               append([]PollOption{}, record.options...),
		AllowMultiple:         record.allowMultiple,
		VoterVisibility:       record.visibility,
		HideResultsUntilVoted: record.hideResultsUntilVoted,
		AllowMemberOptions:    record.allowMemberOptions,
		State:                 PollStateOpen,
		Viewer: PollViewerState{
			CanVote: !closed && viewer.canReact,
			CanAddOption: !closed && viewer.canPost && len(record.options) < MaximumPollOptions &&
				(record.allowMemberOptions || creator || viewer.canModerate),
			CanClose:      !closed && viewer.canReact && (creator || viewer.canModerate),
			CanViewVoters: record.votersVisible(viewer),
			HasVoted:      len(record.mine) > 0,
		},
		Tally: PollTally{
			Visible: record.resultsVisible(viewer),
			Voters:  record.voters,
			Mine:    append([]int{}, record.mine...),
		},
	}
	if record.closesAt != nil {
		closesAt := record.closesAt.UTC()
		embed.ClosesAt = &closesAt
	}
	if closed {
		embed.State = PollStateClosed
		reason := PollCloseDeadline
		if record.state == PollStateClosed && record.closeReason != nil {
			reason = *record.closeReason
		}
		embed.CloseReason = &reason
	} else if record.remainingSeconds != nil {
		remaining := max(*record.remainingSeconds, 0)
		embed.RemainingSeconds = &remaining
	}
	if embed.Tally.Visible {
		counts := make([]int, len(record.options))
		copy(counts, record.counts)
		embed.Tally.Counts = counts
	}
	return embed
}
