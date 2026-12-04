package httpapi

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/calendar"
	"github.com/tutorhub-v2/core-api/internal/modules/classroom"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/platform/tenancy"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

type lavieDomains struct {
	calendar   calendar.ServiceAPI
	classes    classroom.ServiceAPI
	chats      conversation.ServiceAPI
	authorizer policy.Authorizer
	controls   featurecontrol.Enforcer
	timeout    time.Duration
}

func NewLavieDomains(cal calendar.ServiceAPI, classes classroom.ServiceAPI, chats conversation.ServiceAPI, auth policy.Authorizer, controls featurecontrol.Enforcer, timeout time.Duration) lavie.LearningDomains {
	return &lavieDomains{cal, classes, chats, auth, controls, timeout}
}

func classActor(a lavie.Actor) classroom.AccessContext {
	return classroom.AccessContext{TenantID: a.Tenant, ActorID: a.User, MembershipActive: true, OrganizationRoles: []policy.OrganizationRole{policy.OrganizationRole(a.OrganizationRole)}}
}
func chatActor(a lavie.Actor) conversation.AccessContext {
	return conversation.AccessContext{TenantID: a.Tenant, ActorID: a.User, MembershipActive: true, OrganizationRoles: []policy.OrganizationRole{policy.OrganizationRole(a.OrganizationRole)}}
}

func activeParticipant(c classroom.Class, user uuid.UUID) bool {
	v := c.ViewerAccess
	return c.Status == classroom.ClassStatusActive && (c.OwnerUserID == user || v.EnrollmentStatus != nil && *v.EnrollmentStatus == classroom.EnrollmentStatusActive && v.ClassRole != nil)
}

func (d *lavieDomains) Classes(ctx context.Context, a lavie.Actor) (out []lavie.SkillClass, err error) {
	active := classroom.ClassStatusActive
	input := classroom.ListClassesInput{Status: &active, Limit: 30}
	for {
		page, e := d.classes.List(ctx, classActor(a), input)
		if e != nil {
			return nil, domainError(e)
		}
		for _, c := range page.Items {
			if !activeParticipant(c, a.User) {
				continue
			}
			role := "staff"
			if c.OwnerUserID != a.User && *c.ViewerAccess.ClassRole == policy.ClassRoleStudent {
				role = string(policy.ClassRoleStudent)
			}
			out = append(out, lavie.SkillClass{ID: c.ID, Code: c.Code, Title: c.Title, Role: role})
			if len(out) == 30 {
				return out, nil
			}
		}
		if page.NextCursor == "" {
			return out, nil
		}
		input.Cursor = page.NextCursor
	}
}

func (d *lavieDomains) Schedule(ctx context.Context, a lavie.Actor, from, to time.Time) (out []lavie.ScheduleEntry, err error) {
	scope := tenancy.Context{TenantID: a.Tenant, ActorID: a.User}
	in := calendar.ListInput{From: from.Format(time.RFC3339Nano), To: to.Format(time.RFC3339Nano), ViewerTimezone: "UTC", Statuses: []string{"scheduled"}, Limit: 30}
	// Calendar currently returns only class sessions. A personal item
	// with no class relies on Calendar's own viewer projection.
	participants := map[uuid.UUID]bool{uuid.Nil: true}
	codes := map[uuid.UUID]string{}
	for {
		page, e := d.calendar.ListItems(ctx, scope, in)
		if e != nil {
			return nil, domainError(e)
		}
		for _, item := range page.Items {
			if item.StartsAt.Before(from) || !item.ViewerCapabilities.CanView {
				continue
			}
			if _, ok := participants[item.ClassID]; !ok {
				// ServiceAPI.Get delegates to AuthorizeClass(ActionClassView).
				c, e := d.classes.Get(ctx, classActor(a), item.ClassID)
				if e != nil {
					return nil, domainError(e)
				}
				participants[item.ClassID] = activeParticipant(c, a.User)
				codes[item.ClassID] = c.Code
			}
			if !participants[item.ClassID] {
				continue
			}
			out = append(out, lavie.ScheduleEntry{ClassID: item.ClassID, Title: item.Title, ClassTitle: item.ClassTitle, ClassCode: codes[item.ClassID], StartsAt: item.StartsAt, EndsAt: item.EndsAt})
			if len(out) == 20 {
				return out, nil
			}
		}
		if page.NextCursor == "" {
			return out, nil
		}
		in.Cursor = page.NextCursor
	}
}

// Never call CreateClass on the read path. It may create a conversation
// and append an audit event even if there are no pins or polls.
func (d *lavieDomains) Board(ctx context.Context, a lavie.Actor, classID uuid.UUID) ([]lavie.BoardEntry, error) {
	c, e := d.classes.Get(ctx, classActor(a), classID)
	if e != nil {
		return nil, domainError(e)
	}
	if !activeParticipant(c, a.User) {
		return nil, lavie.ErrForbidden
	}
	access := chatActor(a)
	kind := conversation.KindClass
	in := conversation.ListInput{Kind: &kind}
	for {
		page, e := d.chats.List(ctx, access, in)
		if e != nil {
			return nil, domainError(e)
		}
		for _, chat := range page.Items {
			if chat.ClassID != nil && *chat.ClassID == classID {
				return d.boardItems(ctx, access, chat.ID)
			}
		}
		if page.NextCursor == "" {
			return nil, nil
		}
		in.Cursor = page.NextCursor
	}
}

func (d *lavieDomains) boardItems(ctx context.Context, a conversation.AccessContext, id uuid.UUID) (out []lavie.BoardEntry, err error) {
	pins, e := d.chats.ListPins(ctx, a, id)
	if e != nil {
		return nil, domainError(e)
	}
	for _, p := range pins.Items {
		if p.Kind == conversation.MessageContentText {
			out = append(out, lavie.BoardEntry{Kind: "pin", Content: p.Excerpt})
		}
		if len(out) == 10 {
			break
		}
	}
	in := conversation.ListPollsInput{Limit: 20}
	count := 0
	for {
		page, e := d.chats.ListPolls(ctx, a, id, in)
		if e != nil {
			return nil, domainError(e)
		}
		for _, item := range page.Items {
			p := item.Poll
			if !p.Available || p.State != conversation.PollStateOpen {
				continue
			}
			entry := lavie.BoardEntry{Kind: "poll", Content: p.Question}
			for _, opt := range p.Options {
				entry.Options = append(entry.Options, opt.Label)
			}
			if p.Tally.Visible {
				entry.TotalVotes = &p.Tally.Voters
			}
			out = append(out, entry)
			count++
			if count == 10 {
				return out, nil
			}
		}
		if page.NextCursor == "" {
			return out, nil
		}
		in.Cursor = page.NextCursor
	}
}

// pgx.Tx.Begin opens a savepoint. Domain services retain their normal
// authorization, audit and quota checks, while the outer decision owns
// the only commit. A refused pin rolls back the text and any new chat.
func (d *lavieDomains) Apply(ctx context.Context, tx pgx.Tx, a lavie.Actor, p lavie.ActionProposal) (uuid.UUID, error) {
	data := p.Payload
	if p.Kind == "class_session" {
		repo := classroom.NewPostgresRepository(tx, d.timeout, d.authorizer, d.controls)
		classes, err := classroom.NewService(repo, d.authorizer)
		if err != nil {
			return uuid.Nil, err
		}
		sessions, err := classroom.NewSessionService(repo, classes)
		if err != nil {
			return uuid.Nil, err
		}
		item, err := sessions.CreateSession(ctx, classActor(a), p.TargetClassID, classroom.CreateSessionInput{Title: data.Title, StartsAt: data.StartsAt, EndsAt: data.EndsAt, Timezone: data.Timezone})
		return item.ID, domainError(err)
	}
	repo, err := conversation.NewPostgresRepository(tx, d.timeout, d.authorizer, d.controls)
	if err != nil {
		return uuid.Nil, err
	}
	chats, err := conversation.NewService(repo)
	if err != nil {
		return uuid.Nil, err
	}
	actor := chatActor(a)
	chat, err := chats.CreateClass(ctx, actor, p.TargetClassID)
	if err != nil {
		return uuid.Nil, domainError(err)
	}
	id := chat.Conversation.ID
	send := conversation.SendMessageInput{ClientMessageID: p.ID}
	switch p.Kind {
	case "class_announcement":
		send.Content = data.Content
		if data.Title != "" {
			send.Content = data.Title + "\n\n" + send.Content
		}
	case "class_poll":
		send.Embed = &conversation.MessageEmbedInput{Kind: conversation.EmbedKindPoll, Poll: &conversation.PollEmbedInput{Question: data.Question, Options: data.Options, VoterVisibility: conversation.PollVoterVisibilityAnonymous, PinOnCreate: data.PinOnCreate}}
	default:
		return uuid.Nil, lavie.ErrInvalid
	}
	result, err := chats.SendMessage(ctx, actor, id, send)
	if err != nil {
		return uuid.Nil, domainError(err)
	}
	if p.Kind == "class_announcement" && data.PinOnCreate {
		if _, err = chats.SetMessagePin(ctx, actor, id, result.Message.ID, conversation.PinMessageInput{Pinned: true}); err != nil {
			return uuid.Nil, domainError(err)
		}
	}
	return result.Message.ID, nil
}

func domainError(err error) error {
	switch {
	case errors.Is(err, classroom.ErrClassAccessDenied), errors.Is(err, classroom.ErrSessionAccessDenied), errors.Is(err, classroom.ErrClassNotFound),
		errors.Is(err, conversation.ErrAccessDenied), errors.Is(err, conversation.ErrPinForbidden), errors.Is(err, conversation.ErrReadOnly), errors.Is(err, conversation.ErrNotFound), errors.Is(err, calendar.ErrAccessDenied):
		return lavie.ErrForbidden
	case errors.Is(err, classroom.ErrSessionScheduleConflict), errors.Is(err, conversation.ErrPinLimitReached), errors.Is(err, conversation.ErrIdempotencyConflict):
		return lavie.ErrConflict
	case errors.Is(err, conversation.ErrInvalidInput), errors.Is(err, classroom.ErrInvalidSessionInput), errors.Is(err, classroom.ErrInvalidSessionRange),
		errors.Is(err, classroom.ErrInvalidSessionTimezone), errors.Is(err, classroom.ErrSessionDSTGap), errors.Is(err, classroom.ErrSessionTimezoneOffsetMismatch):
		return lavie.ErrInvalid
	}
	return err
}
