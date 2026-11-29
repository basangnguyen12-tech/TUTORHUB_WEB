package conversation

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-03 (ADR-0048 v2 §4): poll votes, member options, closing, the
// voters sheet, the shared board and pins. The repository authorizes every
// mutation under the P4-08 lock order; this layer validates input first.

const actorPollVoteRateQuota featurecontrol.QuotaKey = "actor_poll_votes_per_minute"

// VotePoll replaces the viewer's choices on an open poll (D7: allowed while
// room posting is paused). An empty list retracts the vote.
func (service *Service) VotePoll(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input PollVoteInput,
) (PollEmbed, error) {
	if service == nil {
		return PollEmbed{}, fmt.Errorf("vote poll: service is unavailable")
	}
	if err := requirePollTarget(access, conversationID, messageID); err != nil {
		return PollEmbed{}, err
	}
	choices, err := normalizePollVote(input.OptionIndexes)
	if err != nil {
		return PollEmbed{}, err
	}
	if err := service.pollVotes.allow(access.TenantID, access.ActorID); err != nil {
		return PollEmbed{}, err
	}
	return service.repository.VotePoll(
		ctx, access, conversationID, messageID, PollVoteInput{OptionIndexes: choices},
	)
}

// AddPollOption appends one member option (allow_member_options, creator
// or moderator).
func (service *Service) AddPollOption(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input AddPollOptionInput,
) (PollEmbed, error) {
	if service == nil {
		return PollEmbed{}, fmt.Errorf("add poll option: service is unavailable")
	}
	if err := requirePollTarget(access, conversationID, messageID); err != nil {
		return PollEmbed{}, err
	}
	label, key, err := normalizePollOption(input.Label)
	if err != nil {
		return PollEmbed{}, err
	}
	return service.repository.AddPollOption(
		ctx, access, conversationID, messageID, AddPollOptionInput{Label: label, labelKey: key},
	)
}

// ClosePoll closes a poll for good (creator or moderator, D3); closing a
// closed or expired poll changes nothing.
func (service *Service) ClosePoll(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
) (PollEmbed, error) {
	if service == nil {
		return PollEmbed{}, fmt.Errorf("close poll: service is unavailable")
	}
	if err := requirePollTarget(access, conversationID, messageID); err != nil {
		return PollEmbed{}, err
	}
	return service.repository.ClosePoll(ctx, access, conversationID, messageID)
}

// ListPollVoters pages who voted, subject to voter_visibility.
func (service *Service) ListPollVoters(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input ListPollVotersInput,
) (PollVotersPage, error) {
	if service == nil {
		return PollVotersPage{}, fmt.Errorf("list poll voters: service is unavailable")
	}
	if err := requirePollTarget(access, conversationID, messageID); err != nil {
		return PollVotersPage{}, err
	}
	if input.Limit == 0 {
		input.Limit = defaultPollVoterListLimit
	}
	if input.Limit < 1 || input.Limit > maximumPollVoterListLimit {
		return PollVotersPage{}, ErrInvalidInput
	}
	if input.OptionIndex != nil {
		if *input.OptionIndex < 0 || *input.OptionIndex >= MaximumPollOptions {
			return PollVotersPage{}, ErrInvalidInput
		}
		optionIndex := *input.OptionIndex
		input.OptionIndex = &optionIndex
	}
	input.Cursor = strings.TrimSpace(input.Cursor)
	cursor, hasCursor, err := decodePollVoterCursor(
		access.TenantID, messageID, input.OptionIndex, input.Cursor,
	)
	if err != nil {
		return PollVotersPage{}, err
	}
	var position *pollVoterCursor
	if hasCursor {
		position = &cursor
	}
	result, err := service.repository.ListPollVoters(
		ctx, access, conversationID, messageID, input, position,
	)
	if err != nil {
		return PollVotersPage{}, err
	}
	page := PollVotersPage{Items: result.Items}
	if page.Items == nil {
		page.Items = []PollVoter{}
	}
	if !hasCursor {
		page.Viewer = result.Viewer
	}
	if result.HasMore && len(page.Items) > 0 {
		page.NextCursor, err = encodePollVoterCursor(
			access.TenantID, messageID, input.OptionIndex, result.Next,
		)
		if err != nil {
			return PollVotersPage{}, err
		}
	}
	return page, nil
}

// ListPolls pages the conversation's polls newest-first for the board,
// including closed ones; recalled poll messages are excluded.
func (service *Service) ListPolls(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
	input ListPollsInput,
) (ConversationPollsPage, error) {
	if service == nil {
		return ConversationPollsPage{}, fmt.Errorf("list polls: service is unavailable")
	}
	if !validAccess(access) {
		return ConversationPollsPage{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return ConversationPollsPage{}, ErrNotFound
	}
	if input.Limit == 0 {
		input.Limit = defaultPollListLimit
	}
	if input.Limit < 1 || input.Limit > maximumPollListLimit {
		return ConversationPollsPage{}, ErrInvalidInput
	}
	input.Cursor = strings.TrimSpace(input.Cursor)
	cursor, err := decodePollListCursor(access.TenantID, conversationID, input.Cursor)
	if err != nil {
		return ConversationPollsPage{}, err
	}
	result, err := service.repository.ListPolls(ctx, access, conversationID, input, cursor)
	if err != nil {
		return ConversationPollsPage{}, err
	}
	page := ConversationPollsPage{Items: result.Items}
	if page.Items == nil {
		page.Items = []ConversationPollItem{}
	}
	if result.HasMore && len(page.Items) > 0 {
		page.NextCursor, err = encodePollListCursor(
			access.TenantID, conversationID,
			pollListCursor{BeforeSequence: page.Items[len(page.Items)-1].Sequence},
		)
		if err != nil {
			return ConversationPollsPage{}, err
		}
	}
	return page, nil
}

// SetMessagePin pins or unpins an active message idempotently (D5).
func (service *Service) SetMessagePin(
	ctx context.Context,
	access AccessContext,
	conversationID, messageID uuid.UUID,
	input PinMessageInput,
) (MessagePinResult, error) {
	if service == nil {
		return MessagePinResult{}, fmt.Errorf("set message pin: service is unavailable")
	}
	if err := requirePollTarget(access, conversationID, messageID); err != nil {
		return MessagePinResult{}, err
	}
	return service.repository.SetMessagePin(ctx, access, conversationID, messageID, input)
}

// ListPins returns at most 10 pinned messages, newest pin first.
func (service *Service) ListPins(
	ctx context.Context,
	access AccessContext,
	conversationID uuid.UUID,
) (ConversationPins, error) {
	if service == nil {
		return ConversationPins{}, fmt.Errorf("list pins: service is unavailable")
	}
	if !validAccess(access) {
		return ConversationPins{}, ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return ConversationPins{}, ErrNotFound
	}
	pins, err := service.repository.ListPins(ctx, access, conversationID)
	if err != nil {
		return ConversationPins{}, err
	}
	if pins.Items == nil {
		pins.Items = []PinnedMessage{}
	}
	return pins, nil
}

func requirePollTarget(access AccessContext, conversationID, messageID uuid.UUID) error {
	if !validAccess(access) {
		return ErrAccessDenied
	}
	if conversationID == uuid.Nil {
		return ErrNotFound
	}
	if messageID == uuid.Nil {
		return ErrMessageNotFound
	}
	return nil
}

// actorRateLimiter is an in-process sliding window per (tenant, actor). It
// bounds how fast one member can move the shared activity watermark with
// vote changes; there is no vote ledger table, so the window is per Core
// API instance.
type actorRateLimiter struct {
	mutex   sync.Mutex
	limit   int
	window  time.Duration
	quota   featurecontrol.QuotaKey
	now     func() time.Time
	events  map[actorRateKey][]time.Time
	inserts int
}

type actorRateKey struct {
	tenantID uuid.UUID
	actorID  uuid.UUID
}

const actorRateLimiterSweepEvery = 1024

func newActorRateLimiter(limit int, window time.Duration, quota featurecontrol.QuotaKey) *actorRateLimiter {
	return &actorRateLimiter{
		limit: limit, window: window, quota: quota, now: time.Now,
		events: make(map[actorRateKey][]time.Time),
	}
}

func (limiter *actorRateLimiter) allow(tenantID, actorID uuid.UUID) error {
	if limiter == nil {
		return nil
	}
	limiter.mutex.Lock()
	defer limiter.mutex.Unlock()
	now := limiter.now()
	cutoff := now.Add(-limiter.window)
	key := actorRateKey{tenantID: tenantID, actorID: actorID}
	recent := pruneRateEvents(limiter.events[key], cutoff)
	if len(recent) >= limiter.limit {
		limiter.events[key] = recent
		retryAfter := max(recent[0].Add(limiter.window).Sub(now), time.Second)
		return &featurecontrol.QuotaExceededError{
			Quota:      limiter.quota,
			Limit:      int64(limiter.limit),
			Used:       int64(len(recent)),
			ResetAt:    now.Add(retryAfter),
			RetryAfter: retryAfter,
		}
	}
	limiter.events[key] = append(recent, now)
	limiter.inserts++
	if limiter.inserts%actorRateLimiterSweepEvery == 0 {
		for other, events := range limiter.events {
			if kept := pruneRateEvents(events, cutoff); len(kept) == 0 {
				delete(limiter.events, other)
			} else {
				limiter.events[other] = kept
			}
		}
	}
	return nil
}

// pruneRateEvents keeps the events inside the window (newer than cutoff).
func pruneRateEvents(events []time.Time, cutoff time.Time) []time.Time {
	first := 0
	for first < len(events) && !events[first].After(cutoff) {
		first++
	}
	return events[first:]
}
