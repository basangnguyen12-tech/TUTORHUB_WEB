package conversation

import (
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-05A (ADR-0048 v2 §6, migration 000065): the class student-pin
// switch (D5 extension) and the author unseen-reaction indicator (D10
// extension).

const (
	// maximumUnseenReactionCount caps the indicator; the probe reads at most
	// this many of the viewer's messages.
	maximumUnseenReactionCount = 99

	reactionReadRateLimit                              = 120
	reactionReadRateWindow                             = time.Minute
	actorReactionReadRateQuota featurecontrol.QuotaKey = "actor_reaction_reads_per_minute"
)

var (
	// ErrKindMismatch rejects a kind-specific setting on another kind of
	// conversation (class settings on a direct or room conversation).
	ErrKindMismatch = errors.New("conversation kind mismatch")
	// ErrPinSettingsForbidden rejects changing allow_member_pins without
	// class moderator authority.
	ErrPinSettingsForbidden = errors.New("pin settings forbidden")
)

// ClassSettingsInput replaces the class conversation settings.
type ClassSettingsInput struct {
	AllowMemberPins bool
}

// ReactionReadState is the viewer's monotonic "reactions seen" watermark
// right after acknowledging; nothing newer is unseen at that instant.
type ReactionReadState struct {
	SeenAt              time.Time `json:"seen_at"`
	UnseenReactionCount int       `json:"unseen_reaction_count"`
}

// unseenReactions is the bounded indicator of one conversation.
type unseenReactions struct {
	Count     int
	MessageID *uuid.UUID
	// MSG-SYNC-05C (Zalo third list line): the newest unseen reaction among
	// the counted messages and who sent it. Key is set whenever Count > 0;
	// Actor only while the reactor's membership and user are active
	// (ADR-0040), otherwise the client names nobody.
	Key   *ReactionKey
	Actor *MessageAuthor
}
