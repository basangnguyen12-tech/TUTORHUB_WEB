package lavie

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// LearningDomains projects only fields a skill can use. Apply runs inside
// the proposal decision transaction, including all domain mutations.
type LearningDomains interface {
	Schedule(context.Context, Actor, time.Time, time.Time) ([]ScheduleEntry, error)
	Classes(context.Context, Actor) ([]SkillClass, error)
	Board(context.Context, Actor, uuid.UUID) ([]BoardEntry, error)
	Apply(context.Context, pgx.Tx, Actor, ActionProposal) (uuid.UUID, error)
}
type ScheduleEntry struct {
	ClassID                      uuid.UUID
	Title, ClassTitle, ClassCode string
	StartsAt, EndsAt             time.Time
}
type SkillClass struct {
	ID                uuid.UUID
	Code, Title, Role string
}
type BoardEntry struct {
	Kind, Content string
	Options       []string
	TotalVotes    *int
}

func (s *Service) WithLearningDomains(d LearningDomains) *Service { s.domains = d; return s }

type SkillExecution struct {
	Skill     string `json:"skill"`
	Status    string `json:"status"`
	ItemCount int    `json:"item_count"`
}

func checkSkillExam(ctx context.Context, tx pgx.Tx, a Actor, role string) error {
	lock, err := activeExam(ctx, tx, a, role)
	if err != nil {
		return err
	}
	if lock != nil && lock.Mode == "locked" {
		return lockedError{lock.RemainingSeconds}
	}
	return nil
}

// Organization-wide class visibility alone never qualifies for a skill.
func skillMember(ctx context.Context, tx pgx.Tx, a Actor, id uuid.UUID) (Classroom, error) {
	return classroomAt(ctx, tx, a, "", id)
}

func classAlias(ids map[string]uuid.UUID, id uuid.UUID) string {
	for alias, v := range ids {
		if v == id {
			return alias
		}
	}
	alias := fmt.Sprintf("class%d", len(ids)+1)
	ids[alias] = id
	return alias
}

func (s *Service) executeSkill(ctx context.Context, a Actor, name, args string, aliases map[string]uuid.UUID) (SkillExecution, string, error) {
	summary := SkillExecution{Skill: name, Status: "denied"}
	items := []map[string]any{}
	scrub := newScrubber(a.PrivateValues)
	clean := func(v string) string { return utf8Prefix(scrub.clean(v), 600) }
	var days = 7
	var classID uuid.UUID
	valid := false
	switch name {
	case "list_upcoming_schedule":
		var in struct {
			Days int `json:"days"`
		}
		in.Days = days
		valid = exactObject([]byte(args), &in, "days") == nil && in.Days >= 1 && in.Days <= 30
		days = in.Days
	case "list_my_classes":
		valid = exactObject([]byte(args), &struct{}{}) == nil
	case "list_class_pins_and_polls":
		var in struct {
			Class string `json:"class_id"`
		}
		valid = exactObject([]byte(args), &in, "class_id") == nil
		classID = aliases[in.Class]
		valid = valid && classID != uuid.Nil
	default:
		return summary, "", ErrInvalid
	}
	wrap := func() (SkillExecution, string, error) {
		b, _ := json.Marshal(items) // HTML escaping prevents closing the untrusted frame.
		return summary, `<untrusted_content source="skill_result" skill="` + name + `">` + string(b) + "</untrusted_content>", nil
	}
	if !valid {
		return wrap()
	}
	err := s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, role string) error {
		a.OrganizationRole = role
		if err := checkSkillExam(ctx, tx, a, role); err != nil {
			return err
		}
		if classID != uuid.Nil {
			_, err := skillMember(ctx, tx, a, classID)
			return err
		}
		return nil
	})
	if errors.Is(err, ErrMissing) || errors.Is(err, ErrForbidden) {
		return wrap()
	}
	if err != nil {
		return summary, "", err
	}
	if s.domains == nil {
		summary.Status = "failed"
		return wrap()
	}
	switch name {
	case "list_upcoming_schedule":
		now := time.Now().UTC()
		var entries []ScheduleEntry
		entries, err = s.domains.Schedule(ctx, a, now, now.AddDate(0, 0, days))
		for _, e := range entries {
			v := map[string]any{"title": clean(e.Title), "starts_at": e.StartsAt, "ends_at": e.EndsAt}
			if e.ClassID != uuid.Nil {
				v["class_id"] = classAlias(aliases, e.ClassID)
				v["class_title"] = clean(e.ClassTitle)
				v["class_code"] = clean(e.ClassCode)
			}
			items = append(items, v)
			if len(items) == 20 {
				break
			}
		}
	case "list_my_classes":
		var classes []SkillClass
		classes, err = s.domains.Classes(ctx, a)
		for _, c := range classes {
			items = append(items, map[string]any{"class_id": classAlias(aliases, c.ID), "title": clean(c.Title), "code": clean(c.Code), "role": c.Role})
			if len(items) == 30 {
				break
			}
		}
	case "list_class_pins_and_polls":
		var board []BoardEntry
		board, err = s.domains.Board(ctx, a, classID)
		for _, e := range board {
			v := map[string]any{"kind": e.Kind, "content": clean(e.Content)}
			if e.Kind == "poll" {
				labels := make([]string, len(e.Options))
				for i, label := range e.Options {
					labels[i] = clean(label)
				}
				v["options"] = labels
				if e.TotalVotes != nil {
					v["total_votes"] = *e.TotalVotes
				}
			}
			items = append(items, v)
		}
	}
	if err != nil {
		items = items[:0]
		summary.Status = "failed"
		if errors.Is(err, ErrForbidden) || errors.Is(err, ErrMissing) {
			summary.Status = "denied"
		}
	} else {
		summary.Status = "completed"
		summary.ItemCount = len(items)
	}
	return wrap()
}
