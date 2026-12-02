package lavie

import (
	"context"
	"html"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// A redaction earlier in the turn can move a reference. Record the ordinal
// of the exact persisted token before redaction, including literal copies.
type contextArtifact struct {
	ArtifactVersionSummary
	ordinal, count int
}

func (turn *ChatTurn) setArtifactReferences(m Message) {
	if m.Status == "failed" {
		turn.Content = ""
	}
	for _, v := range m.Artifacts {
		if !v.Valid || v.MessageOffset == nil {
			continue
		}
		offset := *v.MessageOffset
		token := v.token()
		reference := "\n" + token + "\n"
		if offset < 0 || offset > len(m.Content) || !strings.HasPrefix(m.Content[offset:], reference) {
			continue
		}
		ref := contextArtifact{ArtifactVersionSummary: v, ordinal: strings.Count(m.Content[:offset], token), count: strings.Count(m.Content, token)}
		if m.Status == "failed" {
			turn.Content += reference
			ref.ordinal, ref.count = 0, 1
		}
		turn.artifacts = append(turn.artifacts, ref)
	}
}

func (v contextArtifact) offsetIn(text string) int {
	token := v.token()
	if strings.Count(text, token) != v.count {
		return -1
	}
	from := 0
	for range v.ordinal {
		from += strings.Index(text[from:], token) + len(token)
	}
	offset := from + strings.Index(text[from:], token) - 1
	if offset < 0 || !strings.HasPrefix(text[offset:], "\n"+token+"\n") {
		return -1
	}
	return offset
}

// PrepareChat first selects and redacts the normal branch history, including
// image and instruction costs. Spend only the exact remaining allowance on
// whole artifacts; do not truncate a source file or displace the question.
func hydrateArtifactContext(ctx context.Context, tx pgx.Tx, a Actor, thread uuid.UUID, req ChatRequest) error {
	remaining := contextBudget - int(inputEstimate(req))
	seen := map[uuid.UUID]bool{}
	scrub := newScrubber(append(slices.Clone(req.PrivateValues), a.Tenant.String(), a.User.String()))
	for i := len(req.Input) - 1; i >= 0; i-- {
		turn := &req.Input[i]
		// Replacements proceed from right to left. Resolve offsets against the
		// prepared text, before any injected source can add literal lookalikes.
		original := turn.Content
		for j := len(turn.artifacts) - 1; j >= 0; j-- {
			v := turn.artifacts[j]
			if !v.Valid || seen[v.ArtifactID] {
				continue
			}
			seen[v.ArtifactID] = true
			token := "\n" + v.token() + "\n"
			offset := v.offsetIn(original)
			if v.Bytes > remaining+len(token) || offset < 0 {
				continue
			}
			var content string
			err := tx.QueryRow(ctx, `SELECT content FROM tutorhub.lavie_artifact_versions WHERE tenant_id=$1 AND owner_user_id=$2
				AND thread_id=$3 AND artifact_id=$4 AND version=$5 AND message_id=$6 AND valid`,
				a.Tenant, a.User, thread, v.ArtifactID, v.Version, v.MessageID).Scan(&content)
			if err != nil {
				return err
			}
			header := `<lavie-artifact key="` + v.Key + `" type="` + v.Type + `" title="` + html.EscapeString(scrub.clean(v.Title)) + `"`
			if v.Language != "" {
				header += ` language="` + v.Language + `"`
			}
			frame := `<untrusted_content source="artifact" kind="` + v.Type + `">`
			source := "\n" + frame + header + ">" + neutralizeTags(scrub.clean(content)) + "</lavie-artifact></untrusted_content>\n"
			cost := len(source) - len(token)
			if cost <= remaining {
				turn.Content = turn.Content[:offset] + source + turn.Content[offset+len(token):]
				remaining -= cost
			}
		}
		turn.artifacts = nil
	}
	return nil
}
