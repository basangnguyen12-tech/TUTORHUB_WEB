package conversation

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"strings"

	"github.com/google/uuid"
)

// MSG-SYNC-04 cursors. Neither embeds a user ID: the scope is the tenant
// and conversation, and every query that consumes a cursor is already
// limited to the authenticated viewer's own marks, so a cursor copied to
// another member only positions that member's own marks.

const (
	marksCursorPrefix   = "thmarksv1_"
	starredCursorPrefix = "thstarsv1_"
)

type marksCursorPayload struct {
	UpdatedAt int64  `json:"updated_us"`
	MessageID string `json:"message_id"`
	ScopeHash string `json:"scope_hash"`
}

// encodeMarksCursor always yields a cursor, the zero position included, so
// a client can pass marks_after from its very first page.
func encodeMarksCursor(tenantID, conversationID uuid.UUID, position marksPosition) (string, error) {
	if tenantID == uuid.Nil || conversationID == uuid.Nil || position.UpdatedAt < 0 ||
		(position.UpdatedAt == 0) != (position.MessageID == uuid.Nil) {
		return "", ErrInvalidInput
	}
	contents, err := json.Marshal(marksCursorPayload{
		UpdatedAt: position.UpdatedAt,
		MessageID: position.MessageID.String(),
		ScopeHash: marksCursorScopeHash(tenantID, conversationID),
	})
	if err != nil {
		return "", err
	}
	return marksCursorPrefix + base64.RawURLEncoding.EncodeToString(contents), nil
}

// decodeMarksCursor returns (position, present, error); a cursor of another
// tenant or conversation, or a malformed one, is invalid input.
func decodeMarksCursor(tenantID, conversationID uuid.UUID, value string) (marksPosition, bool, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return marksPosition{}, false, nil
	}
	var payload marksCursorPayload
	if tenantID == uuid.Nil || conversationID == uuid.Nil || len(value) > maximumMarksCursorLength ||
		!decodeScopedCursor(value, marksCursorPrefix, &payload) {
		return marksPosition{}, false, ErrInvalidInput
	}
	messageID, err := uuid.Parse(payload.MessageID)
	if err != nil || messageID.String() != payload.MessageID || payload.UpdatedAt < 0 ||
		(payload.UpdatedAt == 0) != (messageID == uuid.Nil) ||
		payload.ScopeHash != marksCursorScopeHash(tenantID, conversationID) {
		return marksPosition{}, false, ErrInvalidInput
	}
	return marksPosition{UpdatedAt: payload.UpdatedAt, MessageID: messageID}, true, nil
}

func marksCursorScopeHash(tenantID, conversationID uuid.UUID) string {
	digest := sha256.Sum256([]byte(
		"viewer_marks\x00" + tenantID.String() + "\x00" + conversationID.String(),
	))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}

type starredCursorPayload struct {
	StarredAt int64  `json:"starred_us"`
	MessageID string `json:"message_id"`
	ScopeHash string `json:"scope_hash"`
}

func encodeStarredCursor(tenantID, conversationID uuid.UUID, cursor starredCursor) (string, error) {
	if tenantID == uuid.Nil || conversationID == uuid.Nil || cursor.StarredAt <= 0 ||
		cursor.MessageID == uuid.Nil {
		return "", ErrInvalidInput
	}
	contents, err := json.Marshal(starredCursorPayload{
		StarredAt: cursor.StarredAt,
		MessageID: cursor.MessageID.String(),
		ScopeHash: starredCursorScopeHash(tenantID, conversationID),
	})
	if err != nil {
		return "", err
	}
	return starredCursorPrefix + base64.RawURLEncoding.EncodeToString(contents), nil
}

func decodeStarredCursor(tenantID, conversationID uuid.UUID, value string) (*starredCursor, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return nil, nil
	}
	var payload starredCursorPayload
	if tenantID == uuid.Nil || conversationID == uuid.Nil || len(value) > maximumMarksCursorLength ||
		!decodeScopedCursor(value, starredCursorPrefix, &payload) {
		return nil, ErrInvalidInput
	}
	messageID, err := uuid.Parse(payload.MessageID)
	if err != nil || messageID == uuid.Nil || messageID.String() != payload.MessageID ||
		payload.StarredAt <= 0 || payload.ScopeHash != starredCursorScopeHash(tenantID, conversationID) {
		return nil, ErrInvalidInput
	}
	return &starredCursor{StarredAt: payload.StarredAt, MessageID: messageID}, nil
}

func starredCursorScopeHash(tenantID, conversationID uuid.UUID) string {
	digest := sha256.Sum256([]byte(
		"starred_messages\x00" + tenantID.String() + "\x00" + conversationID.String(),
	))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}
