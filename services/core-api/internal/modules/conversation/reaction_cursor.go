package conversation

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"strings"

	"github.com/google/uuid"
)

const (
	reactionCursorPrefix = "threactv1_"
	// maximumReactionCursorSkip bounds the OFFSET a forged cursor can ask for.
	maximumReactionCursorSkip = 10000
)

// reactionCursor is the position after the last returned reactor in the
// order (total DESC, last_tapped_at DESC, user_id ASC). It never carries a
// user ID, so a page boundary on a former member cannot reveal who they
// were: Skip counts the reactors already returned that share exactly the
// boundary (Total, LastTapped) pair.
type reactionCursor struct {
	Total      int
	LastTapped int64 // Unix microseconds
	Skip       int
}

type reactionCursorPayload struct {
	Total      int    `json:"total"`
	LastTapped int64  `json:"last_tapped_us"`
	Skip       int    `json:"skip"`
	ScopeHash  string `json:"scope_hash"`
}

func encodeReactionCursor(
	tenantID, messageID uuid.UUID,
	key *ReactionKey,
	cursor reactionCursor,
) (string, error) {
	if tenantID == uuid.Nil || messageID == uuid.Nil ||
		cursor.Total < 1 || cursor.Total > maximumReactionTaps ||
		cursor.LastTapped <= 0 || cursor.Skip < 0 || cursor.Skip > maximumReactionCursorSkip {
		return "", ErrInvalidInput
	}
	contents, err := json.Marshal(reactionCursorPayload{
		Total:      cursor.Total,
		LastTapped: cursor.LastTapped,
		Skip:       cursor.Skip,
		ScopeHash:  reactionCursorScopeHash(tenantID, messageID, key),
	})
	if err != nil {
		return "", err
	}
	return reactionCursorPrefix + base64.RawURLEncoding.EncodeToString(contents), nil
}

// decodeReactionCursor returns (cursor, present, error). A cursor is bound to
// its tenant, message and reaction_key filter.
func decodeReactionCursor(
	tenantID, messageID uuid.UUID,
	key *ReactionKey,
	value string,
) (reactionCursor, bool, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return reactionCursor{}, false, nil
	}
	if tenantID == uuid.Nil || messageID == uuid.Nil ||
		len(value) > maximumCursorLength ||
		!strings.HasPrefix(value, reactionCursorPrefix) {
		return reactionCursor{}, false, ErrInvalidInput
	}
	contents, err := base64.RawURLEncoding.DecodeString(
		strings.TrimPrefix(value, reactionCursorPrefix),
	)
	if err != nil {
		return reactionCursor{}, false, ErrInvalidInput
	}
	decoder := json.NewDecoder(strings.NewReader(string(contents)))
	decoder.DisallowUnknownFields()
	var payload reactionCursorPayload
	if err := decoder.Decode(&payload); err != nil {
		return reactionCursor{}, false, ErrInvalidInput
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return reactionCursor{}, false, ErrInvalidInput
	}
	if payload.Total < 1 || payload.Total > maximumReactionTaps ||
		payload.LastTapped <= 0 || payload.Skip < 0 || payload.Skip > maximumReactionCursorSkip ||
		payload.ScopeHash != reactionCursorScopeHash(tenantID, messageID, key) {
		return reactionCursor{}, false, ErrInvalidInput
	}
	return reactionCursor{
		Total: payload.Total, LastTapped: payload.LastTapped, Skip: payload.Skip,
	}, true, nil
}

func reactionCursorScopeHash(tenantID, messageID uuid.UUID, key *ReactionKey) string {
	filter := ""
	if key != nil {
		filter = string(*key)
	}
	digest := sha256.Sum256([]byte(
		"reactions\x00" + tenantID.String() + "\x00" + messageID.String() + "\x00" + filter,
	))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}
