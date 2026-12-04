package lavie

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func TestActionPayloadUsesOneStrictInterpretation(t *testing.T) {
	scrub := newScrubber([]string{"Private Learner"})
	p, alias, text, err := parseAction("class_announcement", []byte(`{"class_id":"current","title":"Notice","content":"Private Learner trial@example.test","pin_on_create":true}`), true, scrub)
	if err != nil || alias != "current" || !p.PinOnCreate || strings.Contains(text, "Private Learner") || strings.Contains(p.Content, "@") {
		t.Fatalf("unexpected scrubbed payload %+v %v", p, err)
	}
	for _, tc := range []struct {
		kind, raw string
		model     bool
	}{
		{"class_announcement", `{"class_id":"other","content":"notice"}`, false},
		{"class_announcement", `{"content":"notice"}`, true},
		{"class_announcement", `{"Content":"notice"}`, false},
		{"class_announcement", `{"content":"first","content":"second"}`, false},
		{"class_announcement", `{"content":"notice","pin_on_create":null}`, false},
		{"class_announcement", `{"content":"notice","question":""}`, false},
		{"class_announcement", `{"content":"notice"} {}`, false},
		{"class_poll", `{"question":"Q","options":["A"," a "]}`, false},
		{"class_poll", `{"question":"Q","options":["A",null]}`, false},
		{"class_poll", `{"question":"Q","options":["a@example.test","b@example.test"]}`, false},
		{"class_session", `{"title":"Class","starts_at":"2030-01-01T01:00:00Z","ends_at":"2030-01-01T02:00:00Z","timezone":"Asia/Ho_Chi_Minh"}`, false},
		{"class_session", `{"title":"Class","starts_at":"2030-01-01T01:00:00Z","ends_at":"2030-01-02T02:00:00Z","timezone":"UTC"}`, false},
	} {
		if _, _, _, err := parseAction(tc.kind, []byte(tc.raw), tc.model, scrub); !errors.Is(err, ErrInvalid) {
			t.Errorf("accepted %s", tc.raw)
		}
	}
}

func TestSkillArgumentsAndRunAliases(t *testing.T) {
	id := uuid.New()
	aliases := map[string]uuid.UUID{"current": id}
	if classAlias(aliases, id) != "current" {
		t.Fatal("thread class alias was replaced")
	}
	other := uuid.New()
	alias := classAlias(aliases, other)
	if alias == other.String() || aliases[alias] != other || classAlias(aliases, other) != alias {
		t.Fatal("unstable alias")
	}
	var days = 7
	var input struct {
		Days int `json:"days"`
	}
	input.Days = days
	if exactObject([]byte(`{"days":null}`), &input, "days") != nil || input.Days != days {
		t.Fatal("strict provider null must keep the default")
	}
	for name, raw := range map[string]string{
		"list_upcoming_schedule":    `{"days":31}`,
		"list_my_classes":           `{"user_id":"other"}`,
		"list_class_pins_and_polls": `{"class_id":"` + id.String() + `"}`,
	} {
		summary, frame, err := (&Service{}).executeSkill(context.Background(), Actor{}, name, raw, aliases)
		if err != nil || summary.Status != "denied" || summary.ItemCount != 0 || frame != `<untrusted_content source="skill_result" skill="`+name+`">[]</untrusted_content>` {
			t.Fatalf("unexpected denial %v %s %v", summary, frame, err)
		}
	}
}
