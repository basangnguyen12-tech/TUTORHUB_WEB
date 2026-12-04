package lavie

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/platform/ownertime"
)

var ErrProposalAlreadyDecided = errors.New("Lavie proposal already decided")

type ConfirmActionInput struct {
	Payload json.RawMessage `json:"payload,omitempty"`
}

type ActionProposal struct {
	ID               uuid.UUID     `json:"id"`
	Kind             string        `json:"kind"`
	TargetClassID    uuid.UUID     `json:"target_class_id"`
	Payload          ActionPayload `json:"payload"`
	MessageOffset    int           `json:"message_offset"`
	Status           string        `json:"status"`
	ResultResourceID *uuid.UUID    `json:"result_resource_id,omitempty"`
	DecidedAt        *time.Time    `json:"decided_at,omitempty"`
	Version          int           `json:"version"`
}

type ActionPayload struct {
	Title       string   `json:"title,omitempty"`
	Content     string   `json:"content,omitempty"`
	PinOnCreate bool     `json:"pin_on_create,omitempty"`
	Question    string   `json:"question,omitempty"`
	Options     []string `json:"options,omitempty"`
	StartsAt    string   `json:"starts_at,omitempty"`
	EndsAt      string   `json:"ends_at,omitempty"`
	Timezone    string   `json:"timezone,omitempty"`
}

// Reject duplicate, differently cased, null and cross-kind fields as well
// as trailing JSON. All objects in this protocol are flat.
func exactObject(raw []byte, dst any, keys ...string) error {
	if len(raw) > 8192 || !utf8.Valid(raw) || !json.Valid(raw) {
		return ErrInvalid
	}
	fields := make(map[string]bool, len(keys))
	for _, k := range keys {
		fields[k] = true
	}
	scan := json.NewDecoder(bytes.NewReader(raw))
	if token, err := scan.Token(); err != nil || token != json.Delim('{') {
		return ErrInvalid
	}
	for scan.More() {
		token, err := scan.Token()
		k, ok := token.(string)
		if err != nil || !ok || !fields[k] {
			return ErrInvalid
		}
		delete(fields, k)
		var value json.RawMessage
		// Strict provider schemas represent omitted schedule days as null.
		if scan.Decode(&value) != nil || k != "days" && bytes.Equal(value, []byte("null")) {
			return ErrInvalid
		}
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if dec.Decode(dst) != nil {
		return ErrInvalid
	}
	return nil
}

func parseAction(kind string, raw []byte, model bool, scrub scrubber) (ActionPayload, string, string, error) {
	var in struct {
		ActionPayload
		Class string `json:"class_id"`
	}
	var fields []string
	switch kind {
	case "class_announcement":
		fields = []string{"title", "content", "pin_on_create"}
	case "class_poll":
		fields = []string{"question", "options", "pin_on_create"}
	case "class_session":
		fields = []string{"title", "starts_at", "ends_at", "timezone"}
	default:
		return ActionPayload{}, "", "", ErrInvalid
	}
	if model {
		fields = append(fields, "class_id")
	}
	invalid := func() (ActionPayload, string, string, error) { return ActionPayload{}, "", "", ErrInvalid }
	if exactObject(raw, &in, fields...) != nil || model && in.Class == "" {
		return invalid()
	}
	p := in.ActionPayload
	var texts []string
	clean := func(v *string, max int) bool {
		*v = strings.TrimSpace(scrub.clean(*v))
		texts = append(texts, *v)
		return validText(*v, max) && validClassText(*v, max*4)
	}
	switch kind {
	case "class_announcement":
		var keys map[string]json.RawMessage
		if json.Unmarshal(raw, &keys) != nil || keys["title"] != nil && !clean(&p.Title, 120) || !clean(&p.Content, 3000) {
			return invalid()
		}
	case "class_poll":
		if !clean(&p.Question, 200) || len(p.Options) < 2 || len(p.Options) > 10 {
			return invalid()
		}
		seen := map[string]bool{}
		for i := range p.Options {
			if !clean(&p.Options[i], 120) {
				return invalid()
			}
			key := strings.ToLower(p.Options[i])
			if seen[key] {
				return invalid()
			}
			seen[key] = true
		}
	case "class_session":
		if !clean(&p.Title, 120) || p.Timezone == "" || len(p.Timezone) > 100 || strings.EqualFold(p.Timezone, "Local") {
			return invalid()
		}
		loc, err := time.LoadLocation(p.Timezone)
		if err != nil {
			return invalid()
		}
		parse := func(v string) (time.Time, bool) {
			t, e := time.Parse(time.RFC3339Nano, v)
			_, off := t.Zone()
			_, local := t.In(loc).Zone()
			return t, e == nil && !t.IsZero() && off == local
		}
		start, ok := parse(p.StartsAt)
		end, okEnd := parse(p.EndsAt)
		if !ok || !okEnd || !end.After(start) || end.Sub(start) > 24*time.Hour {
			return invalid()
		}
	}
	// PostgreSQL jsonb text adds spaces after separators. Reserve room even
	// when every optional field and all ten choices are present.
	b, err := json.Marshal(p)
	if err != nil || len(b) > 8192-64 {
		return invalid()
	}
	return p, in.Class, strings.Join(texts, "\n"), nil
}

func (s *Service) moderateAction(ctx context.Context, a Actor, text string) error {
	result, err := s.check(ctx, text, a.PrivateValues)
	if err != nil {
		return ErrUnavailable
	}
	if result.Blocked {
		return ErrLearningBlocked
	}
	return nil
}

func (s *Service) prepareAction(ctx context.Context, a Actor, kind, raw string, aliases map[string]uuid.UUID) (ActionProposal, error) {
	p, alias, text, err := parseAction(kind, []byte(raw), true, newScrubber(a.PrivateValues))
	if err != nil {
		return ActionProposal{}, err
	}
	id := aliases[alias]
	if id == uuid.Nil {
		return ActionProposal{}, ErrMissing
	}
	err = s.scoped(ctx, a, target{}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if err := checkSkillExam(ctx, tx, a, role); err != nil {
			return err
		}
		_, err := skillMember(ctx, tx, a, id)
		return err
	})
	if err != nil {
		return ActionProposal{}, err
	}
	if err = s.moderateAction(ctx, a, text); err != nil {
		if errors.Is(err, ErrLearningBlocked) {
			return ActionProposal{}, ErrInvalid
		}
		return ActionProposal{}, err
	}
	return ActionProposal{ID: uuid.New(), Kind: kind, TargetClassID: id, Payload: p, Status: "pending", Version: 1}, nil
}

const actionProposalsSQL = `(SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
 'id',p.id,'kind',p.kind,'target_class_id',p.target_class_id,'payload',p.payload,'message_offset',p.message_offset,
 'status',p.status,'result_resource_id',p.result_resource_id,'decided_at',p.decided_at,'version',p.version)) ORDER BY p.message_offset)
 FROM tutorhub.lavie_action_proposals p WHERE p.tenant_id=m.tenant_id AND p.owner_user_id=m.owner_user_id
 AND p.thread_id=m.thread_id AND p.message_id=m.id AND m.status='complete')`

func insertActions(ctx context.Context, tx pgx.Tx, a Actor, threadID, messageID uuid.UUID, proposals []ActionProposal) error {
	if len(proposals) > 3 {
		return ErrInvalid
	}
	for _, p := range proposals {
		_, err := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_action_proposals
   (id,tenant_id,owner_user_id,thread_id,message_id,kind,target_class_id,payload,message_offset)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, p.ID, a.Tenant, a.User, threadID, messageID, p.Kind, p.TargetClassID, p.Payload, p.MessageOffset)
		if err != nil {
			return err
		}
	}
	return nil
}

const visibleAction = ` FROM tutorhub.lavie_action_proposals p
 JOIN tutorhub.lavie_threads t ON t.tenant_id=p.tenant_id AND t.owner_user_id=p.owner_user_id AND t.id=p.thread_id
 WHERE p.tenant_id=$1 AND p.owner_user_id=$2 AND p.id=$3 AND t.hidden_at IS NULL`
const actionCols = `p.id,p.kind,p.target_class_id,p.payload,p.message_offset,p.status,p.result_resource_id,p.decided_at,p.version`

func scanAction(row pgx.Row) (p ActionProposal, err error) {
	err = row.Scan(&p.ID, &p.Kind, &p.TargetClassID, &p.Payload, &p.MessageOffset, &p.Status, &p.ResultResourceID, &p.DecidedAt, &p.Version)
	if errors.Is(err, pgx.ErrNoRows) {
		err = ErrMissing
	}
	return
}

func (s *Service) ConfirmAction(ctx context.Context, a Actor, id uuid.UUID, in ConfirmActionInput) (ActionProposal, error) {
	// Moderate outside all row and advisory locks. Pending proposals are
	// immutable. The decision transaction reloads the winner on a race.
	var p ActionProposal
	err := s.scoped(ctx, a, target{proposal: &id}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if err := checkSkillExam(ctx, tx, a, role); err != nil {
			return err
		}
		var e error
		p, e = scanAction(tx.QueryRow(ctx, "SELECT "+actionCols+visibleAction+" FOR UPDATE OF p", a.Tenant, a.User, id))
		return e
	})
	if err != nil {
		return ActionProposal{}, err
	}
	if p.Status == "confirmed" {
		return p, nil
	}
	if p.Status != "pending" {
		return ActionProposal{}, ErrProposalAlreadyDecided
	}
	raw := in.Payload
	if raw == nil {
		raw, err = json.Marshal(p.Payload)
		if err != nil {
			return ActionProposal{}, err
		}
	}
	payload, _, text, err := parseAction(p.Kind, raw, false, newScrubber(a.PrivateValues))
	if err != nil {
		return ActionProposal{}, err
	}
	if err = s.moderateAction(ctx, a, text); err != nil {
		return ActionProposal{}, err
	}
	return s.decideAction(ctx, a, id, &payload)
}

func (s *Service) DismissAction(ctx context.Context, a Actor, id uuid.UUID) (ActionProposal, error) {
	return s.decideAction(ctx, a, id, nil)
}

func (s *Service) decideAction(ctx context.Context, a Actor, id uuid.UUID, edit *ActionPayload) (out ActionProposal, err error) {
	err = s.scoped(ctx, a, target{proposal: &id, decide: true}, func(ctx context.Context, tx pgx.Tx, role string) error {
		// The exclusive tenant feature lock also serializes with policy
		// publication (which takes its shared counterpart in scoped).
		if e := checkSkillExam(ctx, tx, a, role); e != nil {
			return e
		}
		p, e := scanAction(tx.QueryRow(ctx, "SELECT "+actionCols+visibleAction+" FOR UPDATE OF p FOR SHARE OF t", a.Tenant, a.User, id))
		if e != nil {
			return e
		}
		status := "dismissed"
		if edit != nil {
			status = "confirmed"
		}
		if p.Status == status {
			out = p
			return nil
		}
		if p.Status != "pending" {
			return ErrProposalAlreadyDecided
		}
		if edit != nil {
			if s.domains == nil {
				return ErrUnavailable
			}
			// Preserve the scheduler's owner-time-before-class lock order.
			if p.Kind == "class_session" {
				if e := ownertime.AcquireLocks(ctx, tx, a.Tenant, []uuid.UUID{a.User}); e != nil {
					return e
				}
			}
			c, e := skillMember(ctx, tx, a, p.TargetClassID)
			if errors.Is(e, ErrMissing) {
				return ErrForbidden
			}
			if e != nil {
				return e
			}
			if p.Kind == "class_session" && c.Role != "staff" {
				return ErrForbidden
			}
			a.OrganizationRole = role
			p.Payload = *edit
			resource, e := s.domains.Apply(ctx, tx, a, p)
			if e != nil {
				return e
			}
			if resource == uuid.Nil {
				return ErrUnavailable
			}
			p.ResultResourceID = &resource
		}
		out, e = scanAction(tx.QueryRow(ctx, `UPDATE tutorhub.lavie_action_proposals p
   SET status=$4,payload=$5,result_resource_id=$6,decided_at=clock_timestamp(),updated_at=clock_timestamp(),version=version+1
   WHERE tenant_id=$1 AND owner_user_id=$2 AND id=$3 AND status='pending' RETURNING `+actionCols, a.Tenant, a.User, id, status, p.Payload, p.ResultResourceID))
		return e
	})
	if err != nil {
		return ActionProposal{}, err
	}
	return out, nil
}
