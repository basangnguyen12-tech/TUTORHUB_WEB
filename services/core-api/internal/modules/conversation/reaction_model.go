package conversation

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/json"
	"errors"
	"slices"

	"github.com/google/uuid"
)

// MSG-SYNC-02 (ADR-0048 v2 §3, D7/D9/D10): Zalo tap-accumulating reactions.

// ReactionKey is one of the six Zalo reactions.
type ReactionKey string

const (
	ReactionLike  ReactionKey = "like"
	ReactionLove  ReactionKey = "love"
	ReactionHaha  ReactionKey = "haha"
	ReactionWow   ReactionKey = "wow"
	ReactionSad   ReactionKey = "sad"
	ReactionAngry ReactionKey = "angry"

	// maximumReactionTaps caps one member's taps across all keys of one
	// message (D9). Taps past the cap are clamped, not rejected.
	maximumReactionTaps = 99
	// Rate limit on the insert-only ledger: mutations per actor per window.
	reactionMutationRateLimit = 120
	defaultReactionListLimit  = 30
	maximumReactionListLimit  = 100
)

// ReactionKeys is the canonical Zalo order; it breaks count ties.
var ReactionKeys = []ReactionKey{
	ReactionLike, ReactionLove, ReactionHaha, ReactionWow, ReactionSad, ReactionAngry,
}

var (
	// ErrMessageDeleted rejects reacting to a recalled or moderated message.
	ErrMessageDeleted = errors.New("message deleted")
	// ErrReactionIdempotencyConflict rejects reusing a client_mutation_id
	// for another payload, message or conversation.
	ErrReactionIdempotencyConflict = errors.New("reaction idempotency conflict")
)

// ValidReactionKey reports whether key is one of the six Zalo reactions.
func ValidReactionKey(key ReactionKey) bool {
	return slices.Contains(ReactionKeys, key)
}

func reactionKeyRank(key ReactionKey) int {
	return slices.Index(ReactionKeys, key)
}

// ReactionOperation is a delta: add taps of one key, or clear all of the
// viewer's reactions on a message.
type ReactionOperation string

const (
	ReactionOperationAdd   ReactionOperation = "add"
	ReactionOperationClear ReactionOperation = "clear"
)

// ReactionMutationInput is one idempotent reaction delta.
type ReactionMutationInput struct {
	ClientMutationID uuid.UUID
	Operation        ReactionOperation
	// ReactionKey and Taps are set only for add.
	ReactionKey ReactionKey
	Taps        int
}

// ReactionCounts maps keys to taps. It marshals in canonical order and only
// with positive counts.
type ReactionCounts map[ReactionKey]int

func (counts ReactionCounts) MarshalJSON() ([]byte, error) {
	buffer := []byte{'{'}
	first := true
	for _, key := range ReactionKeys {
		count := counts[key]
		if count <= 0 {
			continue
		}
		if !first {
			buffer = append(buffer, ',')
		}
		first = false
		name, err := json.Marshal(string(key))
		if err != nil {
			return nil, err
		}
		value, err := json.Marshal(count)
		if err != nil {
			return nil, err
		}
		buffer = append(buffer, name...)
		buffer = append(buffer, ':')
		buffer = append(buffer, value...)
	}
	return append(buffer, '}'), nil
}

func (counts ReactionCounts) total() int {
	sum := 0
	for _, count := range counts {
		if count > 0 {
			sum += count
		}
	}
	return sum
}

// ViewerReactions are the reader's own taps; Last is absent without any.
type ViewerReactions struct {
	Counts ReactionCounts `json:"counts"`
	Last   *ReactionKey   `json:"last,omitempty"`
}

// MessageReactionsSummary is the reader-specific projection of a message's
// reactions. Message.Reactions is nil when Total is 0.
type MessageReactionsSummary struct {
	Counts ReactionCounts  `json:"counts"`
	Total  int             `json:"total"`
	Mine   ViewerReactions `json:"mine"`
	// AppliedTaps is set only on a fresh add mutation response.
	AppliedTaps *int `json:"applied_taps,omitempty"`
}

// MessageReactor is one member on the "who reacted" sheet. UserID and
// DisplayName are set only while the member is active (ADR-0040).
type MessageReactor struct {
	ActiveMember bool           `json:"active_member"`
	UserID       *uuid.UUID     `json:"user_id,omitempty"`
	DisplayName  *string        `json:"display_name,omitempty"`
	AvatarURL    *string        `json:"avatar_url,omitempty"`
	Total        int            `json:"total"`
	Counts       ReactionCounts `json:"counts"`
}

// MessageReactionListPage is one page of the "who reacted" sheet; Viewer is
// only on the first page and never repeated in Items.
type MessageReactionListPage struct {
	Viewer     *MessageReactor  `json:"viewer,omitempty"`
	Items      []MessageReactor `json:"items"`
	NextCursor string           `json:"next_cursor,omitempty"`
}

// ListReactionsInput filters and pages the "who reacted" sheet.
type ListReactionsInput struct {
	ReactionKey *ReactionKey
	Limit       int
	Cursor      string
}

type reactionListResult struct {
	Viewer  *MessageReactor
	Items   []MessageReactor
	HasMore bool
	// Next is the position after the last returned item.
	Next reactionCursor
}

// reactionRequestFingerprint binds a client_mutation_id to its exact delta,
// including the conversation and message, in its own domain.
func reactionRequestFingerprint(
	conversationID, messageID uuid.UUID,
	input ReactionMutationInput,
) [32]byte {
	payload := make([]byte, 0, 96)
	payload = append(payload, "tutorhub.message_reaction.v1"...)
	payload = append(payload, 0)
	payload = append(payload, conversationID[:]...)
	payload = append(payload, messageID[:]...)
	payload = append(payload, input.Operation...)
	payload = append(payload, 0)
	if input.Operation == ReactionOperationAdd {
		payload = append(payload, input.ReactionKey...)
		payload = append(payload, 0)
		payload = binary.BigEndian.AppendUint16(payload, uint16(input.Taps))
	}
	return sha256.Sum256(payload)
}

// lastViewerReaction picks the viewer's key with the newest tap; equal tap
// times fall back to the canonical Zalo order.
func lastViewerReaction(candidates map[ReactionKey]int64) *ReactionKey {
	var best ReactionKey
	var bestTime int64
	found := false
	for _, key := range ReactionKeys {
		tapped, ok := candidates[key]
		if !ok {
			continue
		}
		if !found || tapped > bestTime {
			best, bestTime, found = key, tapped, true
		}
	}
	if !found {
		return nil
	}
	return &best
}
