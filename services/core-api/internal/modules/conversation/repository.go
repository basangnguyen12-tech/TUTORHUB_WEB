package conversation

import (
	"context"

	"github.com/google/uuid"
)

type Repository interface {
	List(context.Context, AccessContext, ListInput, listCursor) ([]Conversation, bool, error)
	Get(context.Context, AccessContext, uuid.UUID, GetInput) (Conversation, error)
	CreateDirect(context.Context, AccessContext, string) (CreateResult, error)
	CreateDirectFromContactCard(context.Context, AccessContext, uuid.UUID) (CreateResult, error)
	CreateClass(context.Context, AccessContext, uuid.UUID) (CreateResult, error)
	CreateRoom(context.Context, AccessContext, uuid.UUID) (CreateResult, error)
	ListMessages(context.Context, AccessContext, uuid.UUID, MessageListInput, messageCursor) (messageRepositoryPage, error)
	ListChanges(context.Context, AccessContext, uuid.UUID, ChangesInput) (ChangesPage, error)
	GetMessageContext(context.Context, AccessContext, uuid.UUID, uuid.UUID, MessageContextInput) (messageContextResult, error)
	SendMessage(context.Context, AccessContext, uuid.UUID, SendMessageInput) (MessageMutationResult, error)
	EditMessage(context.Context, AccessContext, uuid.UUID, uuid.UUID, EditMessageInput) (Message, error)
	// DeleteMessage also returns object-storage keys of attachments that were
	// tombstoned in the same transaction, for best-effort deletion after commit.
	DeleteMessage(context.Context, AccessContext, uuid.UUID, uuid.UUID, DeleteMessageInput) (Message, []string, error)
	MarkRead(context.Context, AccessContext, uuid.UUID, uuid.UUID) (MessageReadState, error)
	// MSG-SYNC-02 reactions.
	ApplyReactionMutation(context.Context, AccessContext, uuid.UUID, uuid.UUID, ReactionMutationInput) (MessageReactionsSummary, error)
	ListMessageReactions(context.Context, AccessContext, uuid.UUID, uuid.UUID, ListReactionsInput, *reactionCursor) (reactionListResult, error)
	// MSG-SYNC-03 polls and shared pins.
	VotePoll(context.Context, AccessContext, uuid.UUID, uuid.UUID, PollVoteInput) (PollEmbed, error)
	AddPollOption(context.Context, AccessContext, uuid.UUID, uuid.UUID, AddPollOptionInput) (PollEmbed, error)
	ClosePoll(context.Context, AccessContext, uuid.UUID, uuid.UUID) (PollEmbed, error)
	ListPollVoters(context.Context, AccessContext, uuid.UUID, uuid.UUID, ListPollVotersInput, *pollVoterCursor) (pollVoterListResult, error)
	ListPolls(context.Context, AccessContext, uuid.UUID, ListPollsInput, pollListCursor) (pollListResult, error)
	SetMessagePin(context.Context, AccessContext, uuid.UUID, uuid.UUID, PinMessageInput) (MessagePinResult, error)
	ListPins(context.Context, AccessContext, uuid.UUID) (ConversationPins, error)
	// MSG-SYNC-04 personal marks.
	UpdateViewerMarks(context.Context, AccessContext, uuid.UUID, UpdateViewerMarksInput) (viewerMarksResult, error)
	ListStarredMessages(context.Context, AccessContext, uuid.UUID, ListStarredMessagesInput, *starredCursor) (starredListResult, error)
	UpdateRoomSettings(context.Context, AccessContext, uuid.UUID, RoomSettingsInput) (Conversation, error)
	// MSG-SYNC-05A class pin setting and unseen reactions.
	UpdateClassSettings(context.Context, AccessContext, uuid.UUID, ClassSettingsInput) (Conversation, error)
	MarkReactionsRead(context.Context, AccessContext, uuid.UUID) (ReactionReadState, error)
	FindAttachmentReplay(context.Context, AccessContext, uuid.UUID, uuid.UUID, []byte) (MessageAttachment, bool, error)
	CreateAttachment(context.Context, AccessContext, uuid.UUID, attachmentRecord) (MessageAttachment, bool, []string, error)
	ReadAttachment(context.Context, AccessContext, uuid.UUID, uuid.UUID) (storedAttachment, error)
	AuthorizeStickerCatalog(context.Context, AccessContext) error
	// MSG-UX-POLISH-01 (ADR-0053 §1) presence: the foreground heartbeat, the
	// sharing switch and the best-effort send/read piggyback.
	RecordPresence(context.Context, AccessContext) (PresenceState, error)
	UpdatePresence(context.Context, AccessContext, bool) (PresenceState, error)
	TouchPresence(context.Context, AccessContext) error
	// MSG-NICKNAME-01 viewer-private nickname of a direct conversation.
	UpdateNickname(context.Context, AccessContext, uuid.UUID, NicknameInput) (Conversation, error)
}
