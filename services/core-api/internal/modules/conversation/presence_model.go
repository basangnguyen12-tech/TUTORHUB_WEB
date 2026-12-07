package conversation

import (
	"time"

	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-UX-POLISH-01 (ADR-0053 §1, migration 000073): privacy-safe presence on
// direct conversations. The server keeps one last_active_at per (tenant,
// member), writes it at most once a minute and only ever serializes a coarse
// status plus a rounded bucket, so a client can never reconstruct a member's
// exact activity timeline.

// PresenceStatus is the coarse activity status projected on a direct
// conversation.
type PresenceStatus string

const (
	PresenceOnline  PresenceStatus = "online"
	PresenceRecent  PresenceStatus = "recent"
	PresenceOffline PresenceStatus = "offline"
	// PresenceHidden means the viewer or the peer does not share presence
	// (reciprocity): nothing about the peer's activity is revealed.
	PresenceHidden PresenceStatus = "hidden"
)

const (
	// presenceOnlineWindow is how long after the last recorded activity a
	// member still reads as online. Heartbeats arrive every minute and
	// writes are throttled to one per minute, so a member who keeps the
	// page open is written at least every two minutes; 180 seconds absorbs
	// that cadence plus network jitter without flicker.
	presenceOnlineWindow = 180 * time.Second
	// presenceRecentWindow bounds "active N minutes/hours ago". Older
	// activity reads as offline without any time, so a student's absence
	// over several days is never exposed.
	presenceRecentWindow = 24 * time.Hour
	// presenceWriteInterval is the database write throttle per member.
	presenceWriteInterval = time.Minute
	// PresenceHeartbeatInterval is the foreground heartbeat cadence the
	// server asks clients to keep (heartbeat_after_ms).
	PresenceHeartbeatInterval = time.Minute

	presenceRateLimit                              = 30
	presenceRateWindow                             = time.Minute
	actorPresenceRateQuota featurecontrol.QuotaKey = "actor_presence_updates_per_minute"
)

// PeerPresence is the projection of the other direct member's activity.
type PeerPresence struct {
	Status PresenceStatus `json:"status"`
	// InactiveMinutes is present only with PresenceRecent: 5, 10, 15 or 30
	// minutes, then whole hours expressed in minutes (60..1380).
	InactiveMinutes *int `json:"inactive_minutes,omitempty"`
}

// PresenceState is the viewer's own presence configuration.
type PresenceState struct {
	SharePresence bool `json:"share_presence"`
	// HeartbeatAfterMS is the server-tunable foreground heartbeat cadence.
	HeartbeatAfterMS int64 `json:"heartbeat_after_ms"`
}

// PresenceSettingsInput turns the viewer's activity sharing on or off.
type PresenceSettingsInput struct {
	SharePresence bool
}

// GetInput refines a single conversation detail read.
type GetInput struct {
	// AfterSequence is the viewer's local "delete chat history" watermark:
	// shared media counts only cover messages above it.
	AfterSequence int64
}

// SharedMediaCounts are the viewer's exact counts of shared photos and
// files (ADR-0053 §3).
type SharedMediaCounts struct {
	Images int64 `json:"images"`
	Files  int64 `json:"files"`
}

// projectPeerPresence turns a peer's stored activity into the coarse,
// reciprocal projection. inactive is measured by the database clock.
func projectPeerPresence(
	viewerShares, peerShares, peerKnown bool,
	inactive time.Duration,
) PeerPresence {
	if !viewerShares || (peerKnown && !peerShares) {
		return PeerPresence{Status: PresenceHidden}
	}
	if !peerKnown {
		return PeerPresence{Status: PresenceOffline}
	}
	if inactive < 0 {
		inactive = 0
	}
	switch {
	case inactive <= presenceOnlineWindow:
		return PeerPresence{Status: PresenceOnline}
	case inactive <= presenceRecentWindow:
		minutes := presenceInactiveBucket(inactive)
		return PeerPresence{Status: PresenceRecent, InactiveMinutes: &minutes}
	default:
		return PeerPresence{Status: PresenceOffline}
	}
}

// presenceInactiveBucket rounds down to 5, 10, 15 or 30 minutes, then to
// whole hours (at most 23).
func presenceInactiveBucket(inactive time.Duration) int {
	minutes := int(inactive / time.Minute)
	switch {
	case minutes < 10:
		return 5
	case minutes < 15:
		return 10
	case minutes < 30:
		return 15
	case minutes < 60:
		return 30
	}
	hours := min(minutes/60, 23)
	return hours * 60
}
