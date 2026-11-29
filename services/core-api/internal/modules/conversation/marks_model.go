package conversation

import (
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-04 (ADR-0048 v2 §5): cross-device personal marks backed by
// tutorhub.message_user_marks. A mark belongs to one viewer: it never moves
// the shared activity watermark, never changes unread counts, is never
// projected to another member and is never logged.

const (
	// maximumViewerMarkBatch bounds PUT .../viewer-marks message_ids.
	maximumViewerMarkBatch = 100
	// maximumViewerMarkChanges bounds viewer_marks of one GET /changes.
	maximumViewerMarkChanges = 100
	defaultStarredListLimit  = 20
	maximumStarredListLimit  = 50
	// maximumMarksCursorLength matches the OpenAPI maxLength of marks and
	// starred-list cursors.
	maximumMarksCursorLength = 512
	viewerMarkRateLimit      = 120
	viewerMarkRateWindow     = time.Minute

	actorViewerMarkRateQuota featurecontrol.QuotaKey = "actor_viewer_marks_per_minute"

	// ReplyReferenceHidden: the viewer deleted the original for themselves.
	ReplyReferenceHidden ReplyReferenceState = "hidden"
)

// MessageViewerMarks is projected on an active message while the viewer
// starred it. Hidden messages never reach a read page, so no hidden flag
// exists here.
type MessageViewerMarks struct {
	Starred   bool      `json:"starred"`
	StarredAt time.Time `json:"starred_at"`
}

// ViewerMessageMark is the viewer's current mark of one message.
type ViewerMessageMark struct {
	MessageID uuid.UUID  `json:"message_id"`
	Starred   bool       `json:"starred"`
	StarredAt *time.Time `json:"starred_at,omitempty"`
	Hidden    bool       `json:"hidden"`
}

// UpdateViewerMarksInput stars/unstars and hides/unhides 1..100 messages.
// A nil flag leaves that mark unchanged; hiding always clears the star.
type UpdateViewerMarksInput struct {
	MessageIDs []uuid.UUID
	Starred    *bool
	Hidden     *bool
}

// ViewerMarksUpdate lists the requested messages' marks after the change,
// in request order, and the viewer's marks cursor after it.
type ViewerMarksUpdate struct {
	Items       []ViewerMessageMark `json:"items"`
	MarksCursor string              `json:"marks_cursor"`
}

type viewerMarksResult struct {
	Items    []ViewerMessageMark
	Position marksPosition
}

// ListStarredMessagesInput pages the viewer's starred messages.
type ListStarredMessagesInput struct {
	Limit  int
	Cursor string
}

// StarredMessage is one entry of the Board's private "My stars" region.
type StarredMessage struct {
	MessageID       uuid.UUID          `json:"message_id"`
	Sequence        int64              `json:"sequence"`
	Author          MessageAuthor      `json:"author"`
	CreatedAt       time.Time          `json:"created_at"`
	StarredAt       time.Time          `json:"starred_at"`
	Kind            MessageContentKind `json:"kind"`
	Excerpt         string             `json:"excerpt"`
	AttachmentCount int                `json:"attachment_count"`
	// Poll is the viewer's live projection of a starred poll message.
	Poll *PollEmbed `json:"poll,omitempty"`
}

// StarredMessagesPage is most recently starred first.
type StarredMessagesPage struct {
	Items      []StarredMessage `json:"items"`
	NextCursor string           `json:"next_cursor,omitempty"`
}

type starredListResult struct {
	Items   []StarredMessage
	HasMore bool
}

// marksPosition is a point in one viewer's (updated_at, message_id) mark
// order of one conversation; the zero value precedes every mark.
type marksPosition struct {
	UpdatedAt int64 // Unix microseconds; 0 before the first mark
	MessageID uuid.UUID
}

func (position marksPosition) zero() bool {
	return position.UpdatedAt == 0 && position.MessageID == uuid.Nil
}

func (position marksPosition) time() time.Time {
	return time.UnixMicro(position.UpdatedAt).UTC()
}

func marksPositionAt(updatedAt time.Time, messageID uuid.UUID) marksPosition {
	return marksPosition{UpdatedAt: updatedAt.UTC().UnixMicro(), MessageID: messageID}
}

// starredCursor is the position after the last returned star in the order
// (starred_at DESC, message_id DESC).
type starredCursor struct {
	StarredAt int64 // Unix microseconds
	MessageID uuid.UUID
}

func dedupeMessageIDs(ids []uuid.UUID) []uuid.UUID {
	seen := make(map[uuid.UUID]struct{}, len(ids))
	unique := make([]uuid.UUID, 0, len(ids))
	for _, id := range ids {
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		unique = append(unique, id)
	}
	return unique
}
