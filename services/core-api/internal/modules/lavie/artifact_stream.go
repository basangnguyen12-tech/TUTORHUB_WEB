// Tệp artifact_stream.go tách và lưu trữ các phiên bản sản phẩm tương tác (Artifacts: HTML, SVG, mã nguồn, trắc nghiệm) từ luồng trả lời.
package lavie

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

var errArtifactBlocked = errors.New("artifact output blocked")

// Source arrives here only after raw output moderation. Keep the transcript
// and the approved source in separate buffers with independently enforced caps.
type artifactOutput struct {
	ctx          context.Context
	run          pendingRun
	output       *moderatedOutput
	header       artifactHeader
	draft        *artifactDraft
	body         strings.Builder
	bodyTail     string
	seq, started int
	overflow     bool
	proseTail    string
	tailFull     bool
	degraded     bool
}

func artifactToken(key string, version int) string {
	return "[[artifact:" + key + "@" + strconv.Itoa(version) + "]]"
}

func (a *artifactOutput) textBudget() int {
	// A bounded Markdown fallback near 64 KiB must leave space for every
	// possible subsequent reference, even a 64-character key at v2147483647.
	const maxReference = len("\n[[artifact:@]]\n") + 64 + 10
	return max(0, artifactMessageLimit-len(a.output.out.Text)-(4-a.started)*maxReference)
}

func (a *artifactOutput) Text(text string) error {
	if a.tailFull {
		return nil
	}
	text = a.proseTail + text
	part := utf8Prefix(text, a.textBudget())
	remaining := text[len(part):]
	a.proseTail = strings.Clone(utf8Prefix(remaining, artifactMessageLimit-len(a.output.out.Text)-len(part)))
	a.tailFull = len(remaining) > len(a.proseTail)
	return a.output.emitText(part)
}

// Retain the end of a long explanation until the parser knows how many
// references actually need space. A plain answer can use the full 64 KiB.
func (a *artifactOutput) finishProse(budget int) error {
	part := utf8Prefix(a.proseTail, max(0, budget))
	a.proseTail = ""
	a.tailFull = false
	return a.output.emitText(part)
}

func (a *artifactOutput) Fallback(language, body string) error {
	a.degraded = true
	return a.output.emitText(artifactFallback(language, body, a.textBudget()))
}

func (a *artifactOutput) Start(h artifactHeader) error {
	m := a.output
	v, err := m.svc.check(a.ctx, h.Title, m.actor.PrivateValues)
	if err != nil {
		return err
	}
	if v.Blocked {
		block(m.out, m.actor.Locale, v.Category)
		return errArtifactBlocked
	}
	draft, err := m.svc.beginArtifact(a.ctx, m.actor, a.run.ThreadID, a.run.Assistant.ID, h)
	if err != nil {
		return err
	}
	a.draft, a.header, a.seq, a.overflow = draft, h, 0, false
	a.body.Reset()
	a.bodyTail = ""
	a.started++
	if err := a.finishProse(a.textBudget() - len(artifactToken(h.Key, draft.Version)) - 2); err != nil {
		return err
	}
	if m.out.TTFT == 0 {
		m.out.TTFT = max(1, time.Since(m.start).Milliseconds())
	}
	return emitArtifactStarted(m.emit, ArtifactVersionSummary{ArtifactID: draft.ID, Version: draft.Version, Key: h.Key, Type: h.Type, Title: h.Title, Language: h.Language})
}

func (a *artifactOutput) Body(text string) error {
	// A tag or neighbouring prose can change a moderator's interpretation.
	// Check the exact source window as well when it differs from the raw batch.
	checked := a.bodyTail + text
	if checked != a.output.checkedBatch {
		v, err := a.output.svc.check(a.ctx, checked, a.output.actor.PrivateValues)
		if err != nil {
			return err
		}
		if v.Blocked {
			block(a.output.out, a.output.actor.Locale, v.Category)
			return errArtifactBlocked
		}
	}
	a.bodyTail = moderationTail(checked)
	if a.overflow {
		return nil
	}
	part := utf8Prefix(text, artifactContentLimit-a.body.Len())
	a.overflow = len(part) != len(text)
	if part == "" {
		return nil
	}
	a.body.WriteString(part)
	a.seq++
	return a.output.emit("artifact.delta", map[string]any{"artifact_id": a.draft.ID, "seq": a.seq, "text": part})
}

func (a *artifactOutput) End(closed bool) error {
	draft := a.draft
	a.draft = nil
	body := a.body.String()
	a.body.Reset()
	o := a.output.out
	valid := closed && !a.overflow && o.Status != "blocked" && (a.header.Type != "quiz" || validArtifactQuiz(body))
	reference := "\n" + artifactToken(a.header.Key, draft.Version) + "\n"
	if o.Status == "blocked" {
		reference = ""
	}
	if err := draft.complete(a.ctx, body, valid, o.Text+reference, o.Summary); err != nil {
		return err
	}
	// The reference is durable even if the following write loses the client.
	o.Text += reference
	v := ArtifactVersionSummary{ArtifactID: draft.ID, Key: a.header.Key, Version: draft.Version, Bytes: len(body), SHA256: fmt.Sprintf("%x", sha256.Sum256([]byte(body))), Valid: valid}
	if err := emitArtifactCompleted(a.output.emit, v); err != nil {
		return err
	}
	if reference == "" {
		return nil
	}
	a.output.seq++
	return a.output.emit("text.delta", map[string]any{"seq": a.output.seq, "text": reference})
}

func emitArtifactStarted(emit Emit, v ArtifactVersionSummary) error {
	data := map[string]any{"artifact_id": v.ArtifactID, "key": v.Key, "type": v.Type, "title": v.Title, "version": v.Version}
	if v.Language != "" {
		data["language"] = v.Language
	}
	return emit("artifact.started", data)
}

func emitArtifactCompleted(emit Emit, v ArtifactVersionSummary) error {
	return emit("artifact.completed", map[string]any{"artifact_id": v.ArtifactID, "key": v.Key, "version": v.Version, "bytes": v.Bytes, "sha256": v.SHA256, "valid": v.Valid})
}
