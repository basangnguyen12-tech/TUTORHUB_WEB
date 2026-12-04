package lavie

import (
	"context"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
)

// Scan before output moderation so a rejected suggestion cannot block its
// neighbours. Keep only a delimiter prefix and a bounded, never streamed body.
type metadataStream struct {
	tail, close string
	body        strings.Builder
	oversized   bool
	count       int
}

var actionReference = regexp.MustCompile(`\[\[action:[0-9a-fA-F-]{36}\]\]`)
var metadataNames = []string{"lavie-action", "lavie-mistake", "lavie-suggestions"}
var actionHeader = regexp.MustCompile(`^<lavie-action[ \t\r\n]+kind="(class_announcement|class_poll|class_session)"[ \t\r\n]*>$`)

func (p *metadataStream) append(s string) {
	if p.body.Len()+len(s) > 16384 {
		p.oversized = true
	}
	if !p.oversized {
		p.body.WriteString(s)
	}
}

func (p *metadataStream) feed(text string, final bool, prose func(string) error, block func(string, string) error) error {
	text = p.tail + text
	p.tail = ""
	for text != "" {
		if p.close != "" {
			i := strings.Index(text, p.close)
			if i < 0 {
				n := delimiterTail(text, p.close)
				p.append(text[:len(text)-n])
				p.tail = strings.Clone(text[len(text)-n:])
				break
			}
			p.append(text[:i])
			text = text[i+len(p.close):]
			p.count++
			if !p.oversized && p.count <= 16 {
				if err := block(p.close, p.body.String()); err != nil {
					return err
				}
			}
			p.close = ""
			p.body.Reset()
			p.oversized = false
			continue
		}
		pos, keep := len(text), 0
		var marker string
		for _, name := range metadataNames {
			for _, prefix := range []string{"<" + name, "</" + name + ">"} {
				if i := strings.Index(text, prefix); i >= 0 && i < pos {
					pos, marker = i, prefix
				}
				keep = max(keep, delimiterTail(text, prefix))
			}
		}
		if marker == "" {
			if final && keep < len("<lavie-") {
				keep = 0
			}
			p.tail = strings.Clone(text[len(text)-keep:])
			text = text[:len(text)-keep]
			if text != "" {
				return prose(text)
			}
			break
		}
		if pos > 0 {
			if err := prose(text[:pos]); err != nil {
				return err
			}
		}
		text = text[pos+len(marker):]
		if !strings.HasPrefix(marker, "</") {
			p.close = "</" + marker[1:] + ">"
			p.append(marker)
		}
	}
	return nil
}

func delimiterTail(text, marker string) int {
	for n := min(len(text), len(marker)-1); n > 0; n-- {
		if strings.HasSuffix(text, marker[:n]) {
			return n
		}
	}
	return 0
}

func (m *moderatedOutput) metadata(ctx context.Context, close, raw string) error {
	if m.out.Status == "blocked" || m.parser == nil || m.parser.mode != artifactProse {
		return nil
	}
	head, body, ok := strings.Cut(raw, ">")
	if !ok || strings.Contains(body, "<lavie-") {
		return nil
	}
	head += ">"
	switch close {
	case "</lavie-suggestions>":
		if head != "<lavie-suggestions>" {
			return nil
		}
		var values []json.RawMessage
		if json.Unmarshal([]byte(body), &values) != nil {
			return nil
		}
		scrub := newScrubber(m.actor.PrivateValues)
		for _, item := range values[:min(3, len(values))] {
			if len(m.out.suggestions) == 3 {
				break
			}
			var q string
			if json.Unmarshal(item, &q) != nil || !validText(q, 120) {
				continue
			}
			q = strings.TrimSpace(scrub.clean(q))
			if !validText(q, 120) {
				continue
			}
			verdict, err := m.svc.check(ctx, q, m.actor.PrivateValues)
			if err == nil && !verdict.Blocked {
				m.out.suggestions = append(m.out.suggestions, q)
			}
		}
	case "</lavie-mistake>":
		if head != "<lavie-mistake>" || m.mode != "tutor" || len(m.out.mistakes) >= 2 {
			return nil
		}
		var input MistakeInput
		if exactObject([]byte(body), &input, "subject", "topic", "prompt_summary", "mistake_summary", "correction_hint") != nil {
			return nil
		}
		clean, err := m.svc.cleanMistake(ctx, m.actor, input)
		if errors.Is(err, ErrInvalid) || errors.Is(err, ErrLearningBlocked) {
			return nil
		}
		if err != nil {
			return err
		}
		for _, old := range m.out.mistakes {
			if old.Topic == clean.Topic {
				return nil
			}
		}
		m.out.mistakes = append(m.out.mistakes, clean)
	case "</lavie-action>":
		match := actionHeader.FindStringSubmatch(head)
		if match == nil || len(m.out.actions) >= 3 || len(body) > 8192 {
			return nil
		}
		action, err := m.svc.prepareAction(ctx, m.actor, match[1], body, m.out.aliases)
		if errors.Is(err, ErrInvalid) || errors.Is(err, ErrMissing) || errors.Is(err, ErrForbidden) {
			return nil
		}
		if err != nil {
			return err
		}
		// Release pending citation and artifact prefixes before measuring bytes.
		if err = m.parser.Feed(m.citations.tail); err != nil {
			return err
		}
		m.citations.tail = ""
		if err = m.parser.Finish(); err != nil {
			return err
		}
		a, ok := m.parser.sink.(*artifactOutput)
		if !ok || a.proseTail != "" || a.tailFull {
			return nil
		}
		token := "\n[[action:" + action.ID.String() + "]]\n"
		if len(token) > a.textBudget() {
			return nil
		}
		action.MessageOffset = len(m.out.Text)
		m.out.actions = append(m.out.actions, action)
		return m.emitText(token)
	}
	return nil
}

func (m *moderatedOutput) filter(ctx context.Context, text string, final bool) error {
	p := &m.proseMetadata
	handle := func(close, raw string) error { return m.metadata(ctx, close, raw) }
	if m.kind == "reasoning" {
		p = &m.reasoningMetadata
		handle = func(string, string) error { return nil }
	}
	return p.feed(text, final, func(part string) error {
		if m.out.Status == "blocked" {
			return nil
		}
		return m.moderate(ctx, part)
	}, handle)
}
