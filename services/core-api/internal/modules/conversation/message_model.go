package conversation

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation/stickers"
)

const (
	MessageStateActive  MessageState = "active"
	MessageStateDeleted MessageState = "deleted"

	defaultMessageListLimit    = 50
	maximumMessageListLimit    = 100
	maximumMessageCursorLength = 1024
	maximumMessageCharacters   = 4000
	maximumMessageBytes        = 16 * 1024
	maximumUnreadCount         = 100
	actorMessageRateLimit      = 60

	// MSG-SYNC-01 (ADR-0048 v2 §2).
	DeletionKindRecalled  DeletionKind = "recalled"
	DeletionKindModerated DeletionKind = "moderated"

	// messageRecallWindow bounds an author recall without moderator
	// authority (D1).
	messageRecallWindow = 24 * time.Hour
	// maximumMessageExcerptRunes bounds reply_to and last_message excerpts.
	maximumMessageExcerptRunes = 240
	defaultChangesLimit        = 100
	maximumChangesLimit        = 100
	// maximumChangesBehind makes a client that fell further behind reload
	// its newest page instead of merging a long delta.
	maximumChangesBehind = 500
	changesPollAfterMS   = 4000
	defaultContextWindow = 20
	maximumContextWindow = 50
)

// DeletionKind tells an author recall from a moderator removal.
type DeletionKind string

// MessageContentKind names what an active message carries.
type MessageContentKind string

const (
	MessageContentText       MessageContentKind = "text"
	MessageContentAttachment MessageContentKind = "attachment"
)

// ReplyReferenceState is the read-time state of a reply's original.
type ReplyReferenceState string

const (
	ReplyReferenceActive    ReplyReferenceState = "active"
	ReplyReferenceRecalled  ReplyReferenceState = "recalled"
	ReplyReferenceModerated ReplyReferenceState = "moderated"
)

// MessageReplyReference is resolved for each read. A recalled or moderated
// original exposes only its ID and state: zero characters of the former
// content or author.
type MessageReplyReference struct {
	MessageID       uuid.UUID           `json:"message_id"`
	State           ReplyReferenceState `json:"state"`
	Author          *MessageAuthor      `json:"author,omitempty"`
	Kind            *MessageContentKind `json:"kind,omitempty"`
	Excerpt         *string             `json:"excerpt,omitempty"`
	AttachmentCount *int                `json:"attachment_count,omitempty"`
}

// ConversationLastMessage is the server-projected newest message preview.
// A tombstone carries only its state and deletion kind.
type ConversationLastMessage struct {
	MessageID    uuid.UUID           `json:"message_id"`
	Sequence     int64               `json:"sequence"`
	Author       MessageAuthor       `json:"author"`
	State        MessageState        `json:"state"`
	DeletionKind *DeletionKind       `json:"deletion_kind,omitempty"`
	Kind         *MessageContentKind `json:"kind,omitempty"`
	Excerpt      *string             `json:"excerpt,omitempty"`
	CreatedAt    time.Time           `json:"created_at"`
}

type MessageState string

type MessageAuthor struct {
	UserID      uuid.UUID `json:"user_id"`
	DisplayName string    `json:"display_name"`
	AvatarURL   *string   `json:"avatar_url,omitempty"`
}

type Message struct {
	ID              uuid.UUID     `json:"id"`
	ConversationID  uuid.UUID     `json:"conversation_id"`
	Sequence        int64         `json:"sequence"`
	ClientMessageID uuid.UUID     `json:"client_message_id"`
	Author          MessageAuthor `json:"author"`
	Content         *string       `json:"content,omitempty"`
	State           MessageState  `json:"state"`
	Version         int64         `json:"version"`
	CreatedAt       time.Time     `json:"created_at"`
	UpdatedAt       time.Time     `json:"updated_at"`
	EditedAt        *time.Time    `json:"edited_at,omitempty"`
	DeletedAt       *time.Time    `json:"deleted_at,omitempty"`
	// Attachments is non-nil (possibly empty) for active messages and nil for
	// tombstones, whose public projection never exposes attachments.
	Attachments *[]MessageAttachment `json:"attachments,omitempty"`
	// Embed is the reader-specific projection of a server-authored card on an
	// active message; tombstones never expose it.
	Embed *MessageEmbed `json:"embed,omitempty"`
	// ReplyTo is the read-time projection of the original of an active reply.
	ReplyTo *MessageReplyReference `json:"reply_to,omitempty"`
	// Reactions is the reader's projection of an active message's reactions
	// (MSG-SYNC-02); nil when no member has a reaction and on tombstones.
	Reactions *MessageReactionsSummary `json:"reactions,omitempty"`
	// Poll is the reader's projection of an active poll message
	// (MSG-SYNC-03); tombstones never expose it.
	Poll       *PollEmbed                `json:"poll,omitempty"`
	LavieShare *LavieMessageShareSummary `json:"lavie_share,omitempty"`
	// Pinned is set while an active message is pinned (MSG-SYNC-03).
	Pinned *MessagePinInfo `json:"pinned,omitempty"`
	// ViewerMarks is set while the reader starred an active message
	// (MSG-SYNC-04); another member's marks are never projected.
	ViewerMarks *MessageViewerMarks `json:"viewer_marks,omitempty"`
	// DeletionKind is set only on tombstones.
	DeletionKind *DeletionKind `json:"deletion_kind,omitempty"`
	// ChangeSeq is the activity_seq of the message's latest shared change.
	ChangeSeq int64 `json:"change_seq"`

	// replyToMessageID is the immutable stored reference; it is projected
	// only through ReplyTo.
	replyToMessageID uuid.NullUUID
}

// EmbedKind names a server-authored card (MSG-COMPOSER-TOOLS-01).
type EmbedKind string

const (
	EmbedKindContactCard  EmbedKind = "contact_card"
	EmbedKindInstantClass EmbedKind = "instant_class"
	// EmbedKindSticker names an entry of the embedded sticker catalog
	// (MSG-STICKER-01, ADR-0047).
	EmbedKindSticker EmbedKind = "sticker"
)

// MessageEmbedInput is the card a sender asks the server to attach; exactly
// one identifier is set for its kind.
type MessageEmbedInput struct {
	Kind         EmbedKind
	UserID       uuid.UUID
	MediaSpaceID uuid.UUID
	StickerID    string
	// Poll is set only for EmbedKindPoll (MSG-SYNC-03).
	Poll       *PollEmbedInput
	lavieShare *lavieShareSend
}

// MessageEmbed is resolved for each reader at read time. A contact card
// exposes only the member's display name and ID, and only while the member
// is still active; an instant class exposes its title, window and status; a
// sticker exposes its catalog labels and same-origin asset URLs unless it was
// removed from the catalog.
type MessageEmbed struct {
	Kind EmbedKind `json:"kind"`
	// contact_card and sticker
	Available   *bool      `json:"available,omitempty"`
	UserID      *uuid.UUID `json:"user_id,omitempty"`
	DisplayName *string    `json:"display_name,omitempty"`
	AvatarURL   *string    `json:"avatar_url,omitempty"`
	// instant_class
	MediaSpaceID     *uuid.UUID `json:"media_space_id,omitempty"`
	Title            *string    `json:"title,omitempty"`
	Status           *string    `json:"status,omitempty"`
	EndsAt           *time.Time `json:"ends_at,omitempty"`
	RemainingSeconds *int64     `json:"remaining_seconds,omitempty"`
	ViewerCanJoin    *bool      `json:"viewer_can_join,omitempty"`
	// sticker (only while available)
	StickerID *string                 `json:"sticker_id,omitempty"`
	PackID    *string                 `json:"pack_id,omitempty"`
	Labels    *stickers.LocalizedText `json:"labels,omitempty"`
	Asset     *stickers.Asset         `json:"asset,omitempty"`
}

type MessageListInput struct {
	Limit  int
	Cursor string
}

type MessageReadState struct {
	LastReadMessageID uuid.UUID `json:"last_read_message_id"`
	LastReadSequence  int64     `json:"last_read_sequence"`
	UpdatedAt         time.Time `json:"updated_at"`
}

type MessagePage struct {
	Items             []Message         `json:"items"`
	NextCursor        string            `json:"next_cursor,omitempty"`
	UnreadCount       int               `json:"unread_count"`
	UnreadCountCapped bool              `json:"unread_count_capped"`
	ReadState         *MessageReadState `json:"read_state"`
	// ActivitySeq is read before the page, so GET /changes after it misses
	// nothing (a concurrent change may arrive twice and is upserted).
	ActivitySeq int64 `json:"activity_seq"`
	// MarksCursor is the viewer's private marks position read before the
	// page (MSG-SYNC-04); pass it as marks_after.
	MarksCursor string `json:"marks_cursor,omitempty"`
	// MSG-SYNC-05A: the viewer's bounded unseen-reaction indicator.
	UnseenReactionCount     int        `json:"unseen_reaction_count"`
	UnseenReactionMessageID *uuid.UUID `json:"unseen_reaction_message_id,omitempty"`
	// MSG-SYNC-05C: the newest unseen reaction and its active reactor.
	UnseenReactionKey   *ReactionKey   `json:"unseen_reaction_key,omitempty"`
	UnseenReactionActor *MessageAuthor `json:"unseen_reaction_actor,omitempty"`
}

// ChangesInput asks for shared changes after a watermark and, with
// MarksAfter (MSG-SYNC-04), the viewer's own mark changes after a cursor.
type ChangesInput struct {
	AfterSeq   int64
	Limit      int
	MarksAfter string

	// marksAfter is MarksAfter decoded by the service; nil when absent.
	marksAfter *marksPosition
}

// ChangesPage is the delta of messages with change_seq in
// (after_seq, ActivitySeq]. Unread state is computed only when items exist.
type ChangesPage struct {
	ActivitySeq       int64
	Items             []Message
	HasMore           bool
	ResetRequired     bool
	UnreadComputed    bool
	UnreadCount       int
	UnreadCountCapped bool
	ReadState         *MessageReadState
	PollAfterMS       int
	// MSG-SYNC-04: the viewer's mark changes after marks_after (oldest
	// first) and the encoded position this page covers.
	ViewerMarks []ViewerMessageMark
	MarksCursor string
	// MSG-SYNC-05A: the viewer's unseen-reaction indicator, computed with
	// the unread state (UnreadComputed) only.
	UnseenReactionCount     int
	UnseenReactionMessageID *uuid.UUID
	// MSG-SYNC-05C: the newest unseen reaction and its active reactor.
	UnseenReactionKey   *ReactionKey
	UnseenReactionActor *MessageAuthor

	marksPosition marksPosition
}

// MarshalJSON omits unread state on idle responses and writes read_state as
// an object or null whenever unread_count is present.
func (page ChangesPage) MarshalJSON() ([]byte, error) {
	items := page.Items
	if items == nil {
		items = []Message{}
	}
	type changesBody struct {
		ActivitySeq   int64               `json:"activity_seq"`
		Items         []Message           `json:"items"`
		HasMore       bool                `json:"has_more"`
		ResetRequired bool                `json:"reset_required"`
		PollAfterMS   int                 `json:"poll_after_ms"`
		ViewerMarks   []ViewerMessageMark `json:"viewer_marks,omitempty"`
		MarksCursor   string              `json:"marks_cursor,omitempty"`
	}
	body := changesBody{
		ActivitySeq: page.ActivitySeq, Items: items, HasMore: page.HasMore,
		ResetRequired: page.ResetRequired, PollAfterMS: page.PollAfterMS,
		ViewerMarks: page.ViewerMarks, MarksCursor: page.MarksCursor,
	}
	if !page.UnreadComputed {
		return json.Marshal(body)
	}
	return json.Marshal(struct {
		changesBody
		UnreadCount             int               `json:"unread_count"`
		UnreadCountCapped       bool              `json:"unread_count_capped"`
		ReadState               *MessageReadState `json:"read_state"`
		UnseenReactionCount     int               `json:"unseen_reaction_count"`
		UnseenReactionMessageID *uuid.UUID        `json:"unseen_reaction_message_id,omitempty"`
		UnseenReactionKey       *ReactionKey      `json:"unseen_reaction_key,omitempty"`
		UnseenReactionActor     *MessageAuthor    `json:"unseen_reaction_actor,omitempty"`
	}{
		body, page.UnreadCount, page.UnreadCountCapped, page.ReadState,
		page.UnseenReactionCount, page.UnseenReactionMessageID,
		page.UnseenReactionKey, page.UnseenReactionActor,
	})
}

// MessageContextInput bounds the neighbours around a target (0..50 each).
type MessageContextInput struct {
	Before           int
	After            int
	lavieShareDetail *LavieMessageShareDetail
}

// MessageContextWindow is newest-first like MessagePage.
type MessageContextWindow struct {
	TargetMessageID uuid.UUID `json:"target_message_id"`
	Items           []Message `json:"items"`
	BeforeCursor    string    `json:"before_cursor,omitempty"`
	HasNewer        bool      `json:"has_newer"`
}

type messageContextResult struct {
	Items    []Message
	HasOlder bool
	HasNewer bool
}

type SendMessageInput struct {
	ClientMessageID uuid.UUID
	Content         string
	// AttachmentIDs are staged uploads owned by the actor in this
	// conversation; content may be empty only when at least one is present.
	AttachmentIDs []uuid.UUID
	// Embed is a server-validated card; such a message has empty content and
	// no attachments.
	Embed *MessageEmbedInput
	// ReplyToMessageID names an active message of the same conversation
	// (MSG-SYNC-01); it is immutable after the send.
	ReplyToMessageID *uuid.UUID
}

type EditMessageInput struct {
	Content         string
	ExpectedVersion int64
}

type DeleteMessageInput struct {
	ExpectedVersion int64
}

type MessageMutationResult struct {
	Message Message
	Created bool
}

type messageRepositoryPage struct {
	Items             []Message
	HasMore           bool
	UnreadCount       int
	UnreadCountCapped bool
	ReadState         *MessageReadState
	ActivitySeq       int64
	// MarksPosition is the viewer's marks position read before the page.
	MarksPosition marksPosition
	// UnseenReactions is the viewer's indicator read with the page.
	UnseenReactions unseenReactions
}
