package conversation

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"strconv"
	"strings"

	"github.com/google/uuid"
)

// MSG-SYNC-03 cursors. Neither carries a user ID: a page boundary on a
// former member never reveals who they were.

const (
	pollVoterCursorPrefix = "thpollvv1_"
	pollListCursorPrefix  = "thpollsv1_"
	// maximumPollVoterCursorSkip bounds the OFFSET a forged cursor can ask for.
	maximumPollVoterCursorSkip = 10000
)

// pollVoterCursor is the position after the last returned voter in the
// order (updated_at DESC, voter_user_id ASC): Skip counts the voters
// already returned that share exactly the boundary VotedAt.
type pollVoterCursor struct {
	VotedAt int64 // Unix microseconds
	Skip    int
}

type pollVoterCursorPayload struct {
	VotedAt   int64  `json:"voted_us"`
	Skip      int    `json:"skip"`
	ScopeHash string `json:"scope_hash"`
}

func encodePollVoterCursor(
	tenantID, messageID uuid.UUID,
	optionIndex *int,
	cursor pollVoterCursor,
) (string, error) {
	if tenantID == uuid.Nil || messageID == uuid.Nil || cursor.VotedAt <= 0 ||
		cursor.Skip < 0 || cursor.Skip > maximumPollVoterCursorSkip {
		return "", ErrInvalidInput
	}
	contents, err := json.Marshal(pollVoterCursorPayload{
		VotedAt:   cursor.VotedAt,
		Skip:      cursor.Skip,
		ScopeHash: pollVoterCursorScopeHash(tenantID, messageID, optionIndex),
	})
	if err != nil {
		return "", err
	}
	return pollVoterCursorPrefix + base64.RawURLEncoding.EncodeToString(contents), nil
}

// decodePollVoterCursor returns (cursor, present, error); a cursor is bound
// to its tenant, poll message and option filter.
func decodePollVoterCursor(
	tenantID, messageID uuid.UUID,
	optionIndex *int,
	value string,
) (pollVoterCursor, bool, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return pollVoterCursor{}, false, nil
	}
	var payload pollVoterCursorPayload
	if tenantID == uuid.Nil || messageID == uuid.Nil ||
		!decodeScopedCursor(value, pollVoterCursorPrefix, &payload) {
		return pollVoterCursor{}, false, ErrInvalidInput
	}
	if payload.VotedAt <= 0 || payload.Skip < 0 || payload.Skip > maximumPollVoterCursorSkip ||
		payload.ScopeHash != pollVoterCursorScopeHash(tenantID, messageID, optionIndex) {
		return pollVoterCursor{}, false, ErrInvalidInput
	}
	return pollVoterCursor{VotedAt: payload.VotedAt, Skip: payload.Skip}, true, nil
}

func pollVoterCursorScopeHash(tenantID, messageID uuid.UUID, optionIndex *int) string {
	filter := ""
	if optionIndex != nil {
		filter = strconv.Itoa(*optionIndex)
	}
	digest := sha256.Sum256([]byte(
		"poll_voters\x00" + tenantID.String() + "\x00" + messageID.String() + "\x00" + filter,
	))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}

// pollListCursor pages polls newest-first by message sequence.
type pollListCursor struct {
	BeforeSequence int64
}

type pollListCursorPayload struct {
	BeforeSequence int64  `json:"before_sequence"`
	ScopeHash      string `json:"scope_hash"`
}

func encodePollListCursor(
	tenantID, conversationID uuid.UUID,
	cursor pollListCursor,
) (string, error) {
	if tenantID == uuid.Nil || conversationID == uuid.Nil || cursor.BeforeSequence < 1 {
		return "", ErrInvalidInput
	}
	contents, err := json.Marshal(pollListCursorPayload{
		BeforeSequence: cursor.BeforeSequence,
		ScopeHash:      pollListCursorScopeHash(tenantID, conversationID),
	})
	if err != nil {
		return "", err
	}
	return pollListCursorPrefix + base64.RawURLEncoding.EncodeToString(contents), nil
}

func decodePollListCursor(
	tenantID, conversationID uuid.UUID,
	value string,
) (pollListCursor, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return pollListCursor{}, nil
	}
	var payload pollListCursorPayload
	if tenantID == uuid.Nil || conversationID == uuid.Nil ||
		!decodeScopedCursor(value, pollListCursorPrefix, &payload) {
		return pollListCursor{}, ErrInvalidInput
	}
	if payload.BeforeSequence < 1 ||
		payload.ScopeHash != pollListCursorScopeHash(tenantID, conversationID) {
		return pollListCursor{}, ErrInvalidInput
	}
	return pollListCursor{BeforeSequence: payload.BeforeSequence}, nil
}

func pollListCursorScopeHash(tenantID, conversationID uuid.UUID) string {
	digest := sha256.Sum256([]byte(
		"polls\x00" + tenantID.String() + "\x00" + conversationID.String(),
	))
	return base64.RawURLEncoding.EncodeToString(digest[:])
}

// decodeScopedCursor strictly decodes prefix + base64url(JSON) into target.
func decodeScopedCursor(value, prefix string, target any) bool {
	if len(value) > maximumCursorLength || !strings.HasPrefix(value, prefix) {
		return false
	}
	contents, err := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(value, prefix))
	if err != nil {
		return false
	}
	decoder := json.NewDecoder(strings.NewReader(string(contents)))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return false
	}
	return errors.Is(decoder.Decode(&struct{}{}), io.EOF)
}
