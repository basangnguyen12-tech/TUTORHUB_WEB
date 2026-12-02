package lavie

import (
	"bytes"
	"encoding/json"
	"errors"
	"strings"
	"unicode/utf8"
)

type artifactQuiz struct {
	title, description string
	questions          []artifactQuizQuestion
}

type artifactQuizQuestion struct {
	id, kind, prompt, explanation string
	options                       []artifactQuizOption
	correct, accepted             []string
}

type artifactQuizOption struct {
	id, text string
}

var errQuizSchema = errors.New("invalid quiz schema")

// Go's default struct decoding matches keys case-insensitively and keeps the
// last duplicate. An artifact must have one interpretation on every client.
func decodeQuizFields(data []byte, fields map[string]any) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	if token, err := dec.Token(); err != nil || token != json.Delim('{') {
		return errQuizSchema
	}
	for dec.More() {
		key, err := dec.Token()
		if err != nil {
			return errQuizSchema
		}
		name, ok := key.(string)
		target, known := fields[name]
		if !ok || !known {
			return errQuizSchema
		}
		delete(fields, name)
		var raw json.RawMessage
		if dec.Decode(&raw) != nil || bytes.Equal(raw, []byte("null")) || json.Unmarshal(raw, target) != nil {
			return errQuizSchema
		}
	}
	_, err := dec.Token()
	return err
}

func (q *artifactQuiz) UnmarshalJSON(data []byte) error {
	return decodeQuizFields(data, map[string]any{
		"title": &q.title, "description": &q.description, "questions": &q.questions,
	})
}

func (q *artifactQuizQuestion) UnmarshalJSON(data []byte) error {
	return decodeQuizFields(data, map[string]any{
		"id": &q.id, "kind": &q.kind, "prompt": &q.prompt, "options": &q.options,
		"correct_option_ids": &q.correct, "accepted_answers": &q.accepted, "explanation": &q.explanation,
	})
}

func (o *artifactQuizOption) UnmarshalJSON(data []byte) error {
	return decodeQuizFields(data, map[string]any{"id": &o.id, "text": &o.text})
}

func validArtifactQuiz(content string) bool {
	var q artifactQuiz
	if len(content) > artifactContentLimit || !utf8.ValidString(content) ||
		json.Unmarshal([]byte(content), &q) != nil || !quizText(q.title) || strings.IndexByte(q.description, 0) >= 0 ||
		len(q.questions) < 1 || len(q.questions) > 30 {
		return false
	}
	seen := map[string]bool{}
	for _, question := range q.questions {
		if !quizText(question.id) || seen[question.id] || !quizText(question.prompt) ||
			strings.IndexByte(question.explanation, 0) >= 0 || !question.validAnswers() {
			return false
		}
		seen[question.id] = true
	}
	return true
}

func quizText(s string) bool {
	return strings.TrimSpace(s) != "" && strings.IndexByte(s, 0) < 0
}

func (q artifactQuizQuestion) validAnswers() bool {
	switch q.kind {
	case "short_answer":
		if q.options != nil || q.correct != nil || len(q.accepted) == 0 {
			return false
		}
		for _, s := range q.accepted {
			if !quizText(s) {
				return false
			}
		}
		return true
	case "single_choice":
		if len(q.correct) != 1 {
			return false
		}
	case "multiple_choice":
	default:
		return false
	}
	if q.accepted != nil || len(q.options) < 2 || len(q.options) > 8 || len(q.correct) == 0 {
		return false
	}
	ids := make(map[string]bool, len(q.options))
	for _, o := range q.options {
		if !quizText(o.id) || !quizText(o.text) || ids[o.id] {
			return false
		}
		ids[o.id] = true
	}
	for _, id := range q.correct {
		if !ids[id] {
			return false
		}
		delete(ids, id)
	}
	return true
}
