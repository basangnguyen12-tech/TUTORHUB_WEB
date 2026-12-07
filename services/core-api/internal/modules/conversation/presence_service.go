package conversation

import (
	"context"
	"fmt"
)

// RecordPresence is the foreground heartbeat (at most 30 per actor per
// minute). The repository writes last_active_at at most once a minute and
// only while the viewer shares presence; the response is the viewer's own
// configuration, never anyone else's activity.
func (service *Service) RecordPresence(
	ctx context.Context,
	access AccessContext,
) (PresenceState, error) {
	if service == nil {
		return PresenceState{}, fmt.Errorf("record presence: service is unavailable")
	}
	if !validAccess(access) {
		return PresenceState{}, ErrAccessDenied
	}
	if err := service.presenceUpdates.allow(access.TenantID, access.ActorID); err != nil {
		return PresenceState{}, err
	}
	state, err := service.repository.RecordPresence(ctx, access)
	if err != nil {
		return PresenceState{}, err
	}
	// The heartbeat already wrote; a send right after it need not touch.
	_ = service.presenceTouches.allow(access.TenantID, access.ActorID)
	return withHeartbeatCadence(state), nil
}

// UpdatePresence turns the viewer's activity sharing on or off. Turning it
// off also hides every other member's status from the viewer
// (reciprocity, applied when conversations are projected).
func (service *Service) UpdatePresence(
	ctx context.Context,
	access AccessContext,
	input PresenceSettingsInput,
) (PresenceState, error) {
	if service == nil {
		return PresenceState{}, fmt.Errorf("update presence: service is unavailable")
	}
	if !validAccess(access) {
		return PresenceState{}, ErrAccessDenied
	}
	if err := service.presenceUpdates.allow(access.TenantID, access.ActorID); err != nil {
		return PresenceState{}, err
	}
	state, err := service.repository.UpdatePresence(ctx, access, input.SharePresence)
	if err != nil {
		return PresenceState{}, err
	}
	return withHeartbeatCadence(state), nil
}

// touchPresence piggybacks a successful send or read: at most one database
// attempt per actor per minute in this process, in its own short
// transaction after the message work committed. Failures are ignored and
// never logged, so presence can neither fail nor slow a message.
func (service *Service) touchPresence(ctx context.Context, access AccessContext) {
	if service == nil || service.presenceTouches == nil {
		return
	}
	if service.presenceTouches.allow(access.TenantID, access.ActorID) != nil {
		return
	}
	_ = service.repository.TouchPresence(ctx, access)
}

func withHeartbeatCadence(state PresenceState) PresenceState {
	state.HeartbeatAfterMS = PresenceHeartbeatInterval.Milliseconds()
	return state
}
