package conversation

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

const (
	KindDirect Kind = "direct"
	KindClass  Kind = "class"
	KindRoom   Kind = "room"

	defaultListLimit    = 30
	maximumListLimit    = 100
	maximumCursorLength = 1024
)

var (
	ErrInvalidInput        = errors.New("invalid conversation input")
	ErrAccessDenied        = errors.New("conversation access denied")
	ErrNotFound            = errors.New("conversation not found")
	ErrUnavailable         = errors.New("conversation target unavailable")
	ErrReadOnly            = errors.New("conversation is read only")
	ErrIdempotencyConflict = errors.New("message idempotency conflict")
	ErrVersionConflict     = errors.New("message version conflict")
	// ErrMessageNotEditable rejects edits of server-authored card messages.
	ErrMessageNotEditable = errors.New("message is not editable")
	// ErrEmbedUnavailable conceals why a contact card or instant class cannot
	// be shared or opened (unknown, not visible, not owned, ended).
	ErrEmbedUnavailable = errors.New("message embed unavailable")
	// ErrReplyTargetUnavailable rejects a reply to a message that is not an
	// active message of the same conversation (MSG-SYNC-01).
	ErrReplyTargetUnavailable = errors.New("reply target unavailable")
	// ErrRecallWindowExpired rejects an author recall more than 24 hours after
	// the message was sent by a viewer without moderator authority (D1).
	ErrRecallWindowExpired = errors.New("message recall window expired")
	// ErrModerationForbidden rejects removing another member's message
	// without conversation moderator authority (D5, D12).
	ErrModerationForbidden = errors.New("message moderation forbidden")
	// ErrMessageNotFound names a message outside the readable conversation.
	ErrMessageNotFound = errors.New("message not found")
)

type Kind string

type AccessContext struct {
	TenantID          uuid.UUID
	ActorID           uuid.UUID
	MembershipActive  bool
	OrganizationRoles []policy.OrganizationRole
}

type Participant struct {
	UserID      uuid.UUID `json:"user_id"`
	DisplayName string    `json:"display_name"`
	AvatarURL   *string   `json:"avatar_url,omitempty"`
}

type ViewerAccess struct {
	CanPostMessages bool `json:"can_post_messages"`
	// CanModerateChat is true only on an open room conversation for the class
	// teacher/owner/organization admin, the StudyMeeting owner, or a live
	// host/co-host of the active RoomInstance (ADR-0042).
	CanModerateChat bool `json:"can_moderate_chat"`
	// CanUploadAttachments requires current posting authority on the
	// conversation and a configured attachment data plane.
	CanUploadAttachments bool `json:"can_upload_attachments"`
	// CanModerateMessages (MSG-SYNC-01) allows removing other members'
	// messages and recalling own messages without the 24-hour window: never
	// in direct conversations; class owner, co-teacher, teaching assistant or
	// organization admin of a non-archived class; room moderators.
	CanModerateMessages bool `json:"can_moderate_messages"`
	// CanReactMessages (MSG-SYNC-02, D7) follows the conversation write gate
	// (direct members active, class not archived, room open and the viewer
	// live) but stays true while a room host has paused participant chat.
	CanReactMessages bool `json:"can_react_messages"`
	// CanPinMessages (MSG-SYNC-03, D5): both members of a direct
	// conversation that can post; only moderators that can post in class and
	// room conversations.
	CanPinMessages bool `json:"can_pin_messages"`
	// CanCreatePolls (MSG-SYNC-03, D3/D4): every member that can post in a
	// class or room conversation; never in direct conversations.
	CanCreatePolls bool `json:"can_create_polls"`
	// CanManagePinSettings (MSG-SYNC-05A) allows toggling allow_member_pins:
	// exactly CanModerateMessages on class conversations, never elsewhere.
	CanManagePinSettings bool `json:"can_manage_pin_settings"`
}

type Conversation struct {
	ID               uuid.UUID     `json:"id"`
	TenantID         uuid.UUID     `json:"-"`
	Kind             Kind          `json:"kind"`
	ClassID          *uuid.UUID    `json:"class_id,omitempty"`
	ClassStatus      *string       `json:"class_status,omitempty"`
	MediaSpaceID     *uuid.UUID    `json:"media_space_id,omitempty"`
	MediaSpaceStatus *string       `json:"media_space_status,omitempty"`
	Title            string        `json:"title"`
	Participants     []Participant `json:"participants"`
	ViewerAccess     ViewerAccess  `json:"viewer_access"`
	// ParticipantChatEnabled is the room host posting switch; it is always
	// true for direct and class conversations.
	ParticipantChatEnabled bool `json:"participant_chat_enabled"`
	UnreadCount            int  `json:"unread_count"`
	UnreadCountCapped      bool `json:"unread_count_capped"`
	// ActivitySeq is the MSG-SYNC-01 shared-change watermark.
	ActivitySeq int64 `json:"activity_seq"`
	// LastMessage is the newest message preview (list and detail only).
	LastMessage *ConversationLastMessage `json:"last_message,omitempty"`
	// AllowMemberPins (MSG-SYNC-05A) is the class student-pin switch; it is
	// present only on class conversations.
	AllowMemberPins *bool `json:"allow_member_pins,omitempty"`
	// UnseenReactionCount (MSG-SYNC-05A) is present only when computed for
	// this response, so a projection that skips it never reports a false 0.
	UnseenReactionCount     *int       `json:"unseen_reaction_count,omitempty"`
	UnseenReactionMessageID *uuid.UUID `json:"unseen_reaction_message_id,omitempty"`
	// UnseenReactionKey and UnseenReactionActor (MSG-SYNC-05C) name the
	// newest unseen reaction for Zalo's "<emoji> <name>" list line; both are
	// absent when nothing is unseen, the actor also while the reactor is no
	// longer an active member.
	UnseenReactionKey   *ReactionKey   `json:"unseen_reaction_key,omitempty"`
	UnseenReactionActor *MessageAuthor `json:"unseen_reaction_actor,omitempty"`
	// PeerPresence (MSG-UX-POLISH-01, ADR-0053 §1) is the coarse activity
	// status of the other member of a direct conversation. It is absent on
	// class and room conversations and whenever either member is no longer
	// an active member with an active account (ADR-0040).
	PeerPresence *PeerPresence `json:"peer_presence,omitempty"`
	// MediaSpaceSourceKind, RoomSessionAt and RoomEndedAt (ADR-0053 §2) are
	// present only on room conversations; RoomEndedAt only once the room
	// ended or was cancelled.
	MediaSpaceSourceKind *string    `json:"media_space_source_kind,omitempty"`
	RoomSessionAt        *time.Time `json:"room_session_at,omitempty"`
	RoomEndedAt          *time.Time `json:"room_ended_at,omitempty"`
	// SharedMediaCounts (ADR-0053 §3) is computed only on single
	// conversation detail reads, never on list pages.
	SharedMediaCounts *SharedMediaCounts `json:"shared_media_counts,omitempty"`
	// ViewerNickname (MSG-NICKNAME-01) is the private nickname the viewer
	// gave the other member of a direct conversation. Only the viewer who set
	// it ever receives it; it is absent on class and room conversations.
	ViewerNickname *string `json:"viewer_nickname,omitempty"`
	// PeerAvatarURL (MSG-USER-AVATAR-01, ADR-0058) is the versioned
	// same-origin avatar URL of the other member of a direct conversation
	// while both membership and account are active.
	PeerAvatarURL *string   `json:"peer_avatar_url,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`

	// roomSourceModerator records durable source moderation authority found
	// while projecting a room row; it is never serialized.
	roomSourceModerator bool
	// messageModeratorRole (MSG-SYNC-03) is the reading authority of class
	// teachers and room moderators regardless of the archive/open state; it
	// lets them see moderators-only poll voters. Never serialized.
	messageModeratorRole bool
	// directPeerID and directPeerActive name the other member of a direct
	// conversation for the presence projection. Never serialized.
	directPeerID     uuid.UUID
	directPeerActive bool
}

type ListInput struct {
	Kind   *Kind
	Limit  int
	Cursor string
}

type Page struct {
	Items      []Conversation `json:"items"`
	NextCursor string         `json:"next_cursor,omitempty"`
}

type CreateResult struct {
	Conversation Conversation
	Created      bool
}

type ServiceAPI interface {
	List(context.Context, AccessContext, ListInput) (Page, error)
	Get(context.Context, AccessContext, uuid.UUID, GetInput) (Conversation, error)
	CreateDirect(context.Context, AccessContext, string) (CreateResult, error)
	CreateDirectFromContactCard(context.Context, AccessContext, uuid.UUID) (CreateResult, error)
	CreateClass(context.Context, AccessContext, uuid.UUID) (CreateResult, error)
	CreateRoom(context.Context, AccessContext, uuid.UUID) (CreateResult, error)
	ListMessages(context.Context, AccessContext, uuid.UUID, MessageListInput) (MessagePage, error)
	ListChanges(context.Context, AccessContext, uuid.UUID, ChangesInput) (ChangesPage, error)
	GetMessageContext(context.Context, AccessContext, uuid.UUID, uuid.UUID, MessageContextInput) (MessageContextWindow, error)
	SendMessage(context.Context, AccessContext, uuid.UUID, SendMessageInput) (MessageMutationResult, error)
	EditMessage(context.Context, AccessContext, uuid.UUID, uuid.UUID, EditMessageInput) (Message, error)
	DeleteMessage(context.Context, AccessContext, uuid.UUID, uuid.UUID, DeleteMessageInput) (Message, error)
	MarkRead(context.Context, AccessContext, uuid.UUID, uuid.UUID) (MessageReadState, error)
	ApplyReactionMutation(context.Context, AccessContext, uuid.UUID, uuid.UUID, ReactionMutationInput) (MessageReactionsSummary, error)
	ListMessageReactions(context.Context, AccessContext, uuid.UUID, uuid.UUID, ListReactionsInput) (MessageReactionListPage, error)
	// MSG-SYNC-03 polls and shared pins.
	VotePoll(context.Context, AccessContext, uuid.UUID, uuid.UUID, PollVoteInput) (PollEmbed, error)
	AddPollOption(context.Context, AccessContext, uuid.UUID, uuid.UUID, AddPollOptionInput) (PollEmbed, error)
	ClosePoll(context.Context, AccessContext, uuid.UUID, uuid.UUID) (PollEmbed, error)
	ListPollVoters(context.Context, AccessContext, uuid.UUID, uuid.UUID, ListPollVotersInput) (PollVotersPage, error)
	ListPolls(context.Context, AccessContext, uuid.UUID, ListPollsInput) (ConversationPollsPage, error)
	SetMessagePin(context.Context, AccessContext, uuid.UUID, uuid.UUID, PinMessageInput) (MessagePinResult, error)
	ListPins(context.Context, AccessContext, uuid.UUID) (ConversationPins, error)
	// MSG-SYNC-04 personal marks.
	UpdateViewerMarks(context.Context, AccessContext, uuid.UUID, UpdateViewerMarksInput) (ViewerMarksUpdate, error)
	ListStarredMessages(context.Context, AccessContext, uuid.UUID, ListStarredMessagesInput) (StarredMessagesPage, error)
	UpdateRoomSettings(context.Context, AccessContext, uuid.UUID, RoomSettingsInput) (Conversation, error)
	// MSG-SYNC-05A class pin setting and unseen reactions.
	UpdateClassSettings(context.Context, AccessContext, uuid.UUID, ClassSettingsInput) (Conversation, error)
	MarkReactionsRead(context.Context, AccessContext, uuid.UUID) (ReactionReadState, error)
	UploadAttachment(context.Context, AccessContext, uuid.UUID, UploadAttachmentInput) (AttachmentUploadResult, error)
	ReadAttachmentContent(context.Context, AccessContext, uuid.UUID, uuid.UUID) (AttachmentContent, error)
	ListStickerPacks(context.Context, AccessContext) (StickerPacks, error)
	// MSG-UX-POLISH-01 (ADR-0053 §1) direct-chat presence of the viewer.
	RecordPresence(context.Context, AccessContext) (PresenceState, error)
	UpdatePresence(context.Context, AccessContext, PresenceSettingsInput) (PresenceState, error)
	// MSG-NICKNAME-01 viewer-private nickname of a direct conversation.
	UpdateNickname(context.Context, AccessContext, uuid.UUID, NicknameInput) (Conversation, error)
}
