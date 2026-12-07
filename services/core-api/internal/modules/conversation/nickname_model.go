package conversation

import (
	"errors"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-NICKNAME-01 (migration 000074): the private nickname a viewer gives
// the other member of a direct conversation. It is stored per (tenant,
// conversation, viewer), projected only to that viewer as
// Conversation.viewer_nickname, never logged and never written to audit or
// outbox payloads.

const (
	// maximumNicknameRunes matches conversation_nicknames_shape.
	maximumNicknameRunes = 40

	nicknameRateLimit                              = 30
	nicknameRateWindow                             = time.Minute
	actorNicknameRateQuota featurecontrol.QuotaKey = "actor_conversation_nicknames_per_minute"
)

// ErrNicknameDirectOnly rejects a nickname on a class or room conversation.
var ErrNicknameDirectOnly = errors.New("conversation nickname applies to direct conversations only")

// NicknameInput replaces the viewer's nickname; nil or blank clears it.
type NicknameInput struct {
	Nickname *string
}

// normalizeNickname trims surrounding white space and validates the result:
// 1..40 Unicode code points, no control characters and no bidirectional
// overrides (which could make a nickname impersonate another name). Emoji
// joiners stay allowed. A blank value means "clear" and returns nil.
func normalizeNickname(value *string) (*string, error) {
	if value == nil {
		return nil, nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil, nil
	}
	if !utf8.ValidString(trimmed) || utf8.RuneCountInString(trimmed) > maximumNicknameRunes {
		return nil, ErrInvalidInput
	}
	for _, character := range trimmed {
		if unicode.IsControl(character) || isBidiControl(character) {
			return nil, ErrInvalidInput
		}
	}
	return &trimmed, nil
}

// isBidiControl reports the explicit directional embeddings, overrides and
// isolates (U+202A..U+202E, U+2066..U+2069).
func isBidiControl(character rune) bool {
	return (character >= '‪' && character <= '‮') ||
		(character >= '⁦' && character <= '⁩')
}
