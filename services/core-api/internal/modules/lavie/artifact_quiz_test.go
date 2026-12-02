package lavie

import (
	"strconv"
	"strings"
	"testing"
)

func TestArtifactQuizSchema(t *testing.T) {
	const single = `{"id":"one","kind":"single_choice","prompt":"A or B?","options":[{"id":"a","text":"A"},{"id":"b","text":"B"}],"correct_option_ids":["a"]}`
	const multi = `{"id":"many","kind":"multiple_choice","prompt":"Pick two","options":[{"id":"a","text":"A"},{"id":"b","text":"B"}],"correct_option_ids":["a","b"],"explanation":"Both."}`
	const short = `{"id":"short","kind":"short_answer","prompt":"2+2","accepted_answers":["4","four"]}`
	wrap := func(qs ...string) string {
		return `{"title":"Quiz","description":"Practice","questions":[` + strings.Join(qs, ",") + `]}`
	}
	if !validArtifactQuiz(wrap(single, multi, short)) {
		t.Fatal("valid multi-kind quiz rejected")
	}
	var questions []string
	for i := range 31 {
		questions = append(questions, strings.Replace(short, `"short"`, strconv.Quote(strconv.Itoa(i)), 1))
	}
	if !validArtifactQuiz(wrap(questions[:30]...)) || validArtifactQuiz(wrap(questions...)) {
		t.Fatal("30 question boundary")
	}
	for name, content := range map[string]string{
		"empty": wrap(), "empty title": strings.Replace(wrap(short), `"Quiz"`, `" "`, 1),
		"duplicate question id": wrap(single, single),
		"duplicate option id":   wrap(strings.Replace(single, `"id":"b"`, `"id":"a"`, 1)),
		"missing option":        wrap(strings.Replace(single, `["a"]`, `["c"]`, 1)),
		"no correct choices":    wrap(strings.Replace(single, `["a"]`, "[]", 1)),
		"duplicate correct":     wrap(strings.Replace(multi, `["a","b"]`, `["a","a"]`, 1)),
		"single two correct":    wrap(strings.Replace(multi, "multiple_choice", "single_choice", 1)),
		"one option":            wrap(strings.Replace(single, `,{"id":"b","text":"B"}`, "", 1)),
		"unknown field":         wrap(strings.Replace(short, `"id":`, `"extra":true,"id":`, 1)),
		"nested unknown":        wrap(strings.Replace(single, `"text":"A"`, `"text":"A","extra":true`, 1)),
		"case alias":            strings.Replace(wrap(short), `"title"`, `"TITLE"`, 1),
		"duplicate key":         strings.Replace(wrap(short), `"title":`, `"title":"Old","title":`, 1),
		"escaped duplicate key": strings.Replace(wrap(short), `"title":`, `"ti\u0074le":"Old","title":`, 1),
		"null optional":         strings.Replace(wrap(short), `"Practice"`, "null", 1),
		"NUL description":       strings.Replace(wrap(short), "Practice", `Prac\u0000tice`, 1),
		"NUL explanation":       strings.Replace(wrap(multi), "Both.", `Both.\u0000`, 1),
		"null item":             wrap(strings.Replace(short, `["4","four"]`, "[null]", 1)),
		"empty accepted":        wrap(strings.Replace(short, `["4","four"]`, "[]", 1)),
		"blank answer":          wrap(strings.Replace(short, `"four"`, `" "`, 1)),
		"choices with accepted": wrap(strings.Replace(single, `"id":"one"`, `"accepted_answers":[],"id":"one"`, 1)),
		"short with options":    wrap(strings.Replace(short, `"id":"short"`, `"options":[],"id":"short"`, 1)),
		"bad kind":              wrap(strings.Replace(short, "short_answer", "essay", 1)),
		"wrong shape":           `["Quiz"]`, "trailing": wrap(short) + "{}",
		"bad UTF-8": strings.Replace(wrap(short), "Quiz", "\xff", 1),
		"oversize":  strings.Replace(wrap(short), "Quiz", strings.Repeat("x", artifactContentLimit), 1),
	} {
		t.Run(name, func(t *testing.T) {
			if validArtifactQuiz(content) {
				t.Fatal("accepted malformed schema")
			}
		})
	}
}
