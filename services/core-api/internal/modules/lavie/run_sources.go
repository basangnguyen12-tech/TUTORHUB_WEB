package lavie

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

var ErrMessageUnavailable = errors.New("quoted message unavailable")

type QuoteRef struct {
	ConversationID uuid.UUID `json:"conversation_id"`
	MessageID      uuid.UUID `json:"message_id"`
}

type MessageQuote struct {
	QuoteRef
	Kind    string `json:"kind"`
	Excerpt string `json:"excerpt"`
}

type QuoteSource struct{ Kind, Text, AuthorName string }
type QuoteReader interface {
	ReadQuote(context.Context, Actor, QuoteRef) (QuoteSource, error)
}

func (s *Service) snapshotQuote(ctx context.Context, a Actor, ref *QuoteRef) (*MessageQuote, error) {
	if ref == nil {
		return nil, nil
	}
	if s.quotes == nil {
		return nil, ErrUnavailable
	}
	source, err := s.quotes.ReadQuote(ctx, a, *ref)
	if err != nil {
		return nil, err
	}
	if source.Kind != "text" && source.Kind != "code" || !utf8.ValidString(source.Text) || strings.ContainsRune(source.Text, 0) {
		return nil, ErrMessageUnavailable
	}
	scrub := newScrubber(append(slices.Clone(a.PrivateValues), source.AuthorName, a.User.String(), a.Tenant.String()))
	text := utf8Prefix(scrub.clean(source.Text), 16<<10)
	if strings.TrimSpace(text) == "" {
		return nil, ErrMessageUnavailable
	}
	return &MessageQuote{QuoteRef: *ref, Kind: source.Kind, Excerpt: text}, nil
}

type sourceRow struct {
	id              uuid.UUID
	kind            string
	parent, message *uuid.UUID
	page            *int
	pageCount       *int
}

// Select and lock the complete attachment set before changing any row. A PDF
// cloned from the source branch keeps its rendered pages and their parent links.
func bindSources(ctx context.Context, tx pgx.Tx, a Actor, thread, user uuid.UUID, original *uuid.UUID, ids []uuid.UUID) error {
	if len(ids) == 0 && original == nil {
		return nil
	}
	rows, err := tx.Query(ctx, `SELECT id,kind,parent_attachment_id,page_number,page_count,message_id
	FROM tutorhub.lavie_attachments WHERE `+owner+` AND retention_until>now() AND
	((id=ANY($3::uuid[]) AND ((message_id IS NULL AND status='ready' AND updated_at>now()-interval '24 hours') OR (message_id=$4 AND status='attached')))
	OR (message_id=$4 AND status='attached' AND (cardinality($3::uuid[])=0 OR parent_attachment_id=ANY($3::uuid[]))))
	ORDER BY parent_attachment_id NULLS FIRST,id FOR UPDATE`, a.Tenant, a.User, append([]uuid.UUID{}, ids...), original)
	if err != nil {
		return err
	}
	defer rows.Close()
	var selected []sourceRow
	resolved := make(map[uuid.UUID]uuid.UUID)
	kinds := map[uuid.UUID]string{}
	pdfPages := map[uuid.UUID]int{}
	counts := map[string]int{}
	for rows.Next() {
		var row sourceRow
		if err = rows.Scan(&row.id, &row.kind, &row.parent, &row.page, &row.pageCount, &row.message); err != nil {
			return err
		}
		resolved[row.id] = row.id
		if row.message != nil {
			resolved[row.id] = uuid.New()
		}
		kinds[row.id] = row.kind
		if row.kind == "pdf" && row.pageCount != nil {
			pdfPages[row.id] = *row.pageCount
		}
		counts[row.kind]++
		selected = append(selected, row)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	for _, id := range ids {
		if _, ok := resolved[id]; !ok {
			return ErrMissing
		}
	}
	images := counts["image"] + counts["pdf_page_image"]
	if len(selected) > 12 || len(selected)-images > 5 || counts["image"] > 4 || images > maxChatImages {
		return ErrInvalid
	}
	type pageKey struct {
		id   uuid.UUID
		page int
	}
	pages := map[pageKey]bool{}
	for _, row := range selected {
		var newParent *uuid.UUID
		if row.kind == "pdf_page_image" {
			if row.parent == nil || row.page == nil || kinds[*row.parent] != "pdf" || *row.page > pdfPages[*row.parent] {
				return ErrInvalid
			}
			key := pageKey{*row.parent, *row.page}
			if pages[key] {
				return ErrInvalid
			}
			pages[key] = true
			v := resolved[*row.parent]
			newParent = &v
		}
		if row.message == nil {
			_, err = tx.Exec(ctx, `UPDATE tutorhub.lavie_attachments SET thread_id=$4,message_id=$5,parent_attachment_id=$6,status='attached',updated_at=now(),version=version+1 WHERE `+owner+` AND id=$3`, a.Tenant, a.User, row.id, thread, user, newParent)
		} else {
			_, err = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_attachments
			 (id,tenant_id,owner_user_id,thread_id,message_id,parent_attachment_id,client_attachment_id,kind,display_name,media_type,size_bytes,
			  expected_checksum_sha256,width_px,height_px,page_count,page_number,extracted_text,storage_backend,object_key,storage_version_id,inline_bytes,status,upload_expires_at,retention_until)
			 SELECT $4,tenant_id,owner_user_id,$5,$6,$7,gen_random_uuid(),kind,display_name,media_type,size_bytes,expected_checksum_sha256,
			  width_px,height_px,page_count,page_number,extracted_text,storage_backend,object_key,storage_version_id,inline_bytes,'attached',upload_expires_at,retention_until
			 FROM tutorhub.lavie_attachments WHERE `+owner+` AND id=$3`, a.Tenant, a.User, row.id, resolved[row.id], thread, user, newParent)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

func messageTurn(ctx context.Context, tx pgx.Tx, a Actor, thread uuid.UUID, m Message) (turn ChatTurn, names []string, err error) {
	turn = ChatTurn{Role: m.Role, Content: actionReference.ReplaceAllString(m.Content, "[class proposal]")}
	turn.setArtifactReferences(m)
	if m.Quote != nil {
		turn.sources = append(turn.sources, untrustedPart{"quoted_message", m.Quote.Kind, m.Quote.Excerpt})
	}
	if len(m.Attachments) == 0 {
		return turn, nil, nil
	}
	rows, err := tx.Query(ctx, `SELECT id,kind,media_type,coalesce(extracted_text,''),display_name FROM tutorhub.lavie_attachments WHERE `+owner+`
	 AND thread_id=$3 AND message_id=$4 AND status='attached' AND retention_until>now() ORDER BY created_at,parent_attachment_id NULLS FIRST,page_number NULLS FIRST,id`, a.Tenant, a.User, thread, m.ID)
	if err != nil {
		return turn, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var img ChatImage
		var kind, text, name string
		if err = rows.Scan(&img.attachmentID, &kind, &img.MediaType, &text, &name); err != nil {
			return turn, nil, err
		}
		names = append(names, name)
		if kind == "image" || kind == "pdf_page_image" {
			turn.Images = append(turn.Images, img)
		}
		turn.sources = append(turn.sources, untrustedPart{"attachment", kind, text})
	}
	return turn, names, rows.Err()
}

func (s *Store) buildRunContext(ctx context.Context, tx pgx.Tx, a Actor, thread uuid.UUID, path []Message, req ChatRequest, documents ...documentSource) (ChatRequest, string, error) {
	// Walk backwards so an old branch never materializes all of its extracts or
	// image bytes. PrepareChat applies the exact framing and image/token budget.
	var size int
	var images int
	var moderation string
	var checkedFiles, allowFiles bool
	req.PrivateValues = slices.Clone(req.PrivateValues)
	seenNames := map[string]bool{}
	for i := len(path) - 1; i >= 0 && size <= contextBudget; i-- {
		m := path[i]
		failedWithArtifacts := m.Role == "assistant" && m.Status == "failed" && len(m.Artifacts) > 0
		if (m.Role == "user" && i+1 < len(path) && path[i+1].Status == "blocked") || m.Status != "complete" && m.Status != "interrupted" && !failedWithArtifacts {
			continue
		}
		if len(m.Attachments) > 0 {
			if !checkedFiles {
				e := s.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureFileUploads)
				if e != nil && !errors.Is(e, featurecontrol.ErrFeatureDisabled) {
					return ChatRequest{}, "", e
				}
				checkedFiles, allowFiles = true, e == nil
			}
			if !allowFiles {
				if i == len(path)-1 {
					return ChatRequest{}, "", featurecontrol.ErrFeatureDisabled
				}
				m.Attachments = nil
			}
		}
		turn, names, err := messageTurn(ctx, tx, a, thread, m)
		if err != nil {
			return ChatRequest{}, "", err
		}
		if failedWithArtifacts && len(turn.artifacts) == 0 {
			continue
		}
		if i == len(path)-1 {
			if req.RunPython {
				req.dataFiles = pythonDataFiles(m.Attachments)
			}
			// Keep the whole current extract for moderation, including parts
			// beyond the provider's context window.
			var b strings.Builder
			b.WriteString(turn.Content)
			if req.memory != "" {
				turn.sources = append(turn.sources, untrustedPart{source: "learning_memory", text: req.memory})
			}
			turn.documents = documents
			for _, d := range documents {
				b.WriteString("\n")
				b.WriteString(d.text)
				size += len(d.text) + 128
			}
			for _, src := range turn.sources {
				b.WriteString("\n")
				b.WriteString(src.text)
			}
			moderation = b.String()
		}
		for _, name := range names {
			if !seenNames[name] {
				req.PrivateValues = append(req.PrivateValues, name)
				seenNames[name] = true
			}
		}
		req.Input = append(req.Input, turn)
		size += 16 + len(turn.Content)
		keptImages := min(maxChatImages-images, len(turn.Images))
		images += keptImages
		size += keptImages * imageTokens
		for _, src := range turn.sources {
			size += len(src.text) + len(src.source) + len(src.kind) + len(`<untrusted_content source="" kind=""></untrusted_content>`)
		}
	}
	slices.Reverse(req.Input)
	prepared, err := PrepareChat(req)
	if err == nil {
		err = hydrateArtifactContext(ctx, tx, a, thread, prepared)
	}
	return prepared, moderation, err
}

// The browser mounts this ordered list under /data/. Both sides derive names
// from the same owner-scoped attachment order and verified kind/media type.
func pythonDataFiles(attachments []Attachment) []string {
	var names []string
	for _, file := range attachments {
		ext := "txt"
		switch {
		case file.Kind == "spreadsheet":
			ext = "xlsx"
		case file.MediaType == "text/csv":
			ext = "csv"
		case file.MediaType == "application/json":
			ext = "json"
		case file.Kind != "text":
			continue
		}
		names = append(names, fmt.Sprintf("data-%d.%s", len(names)+1, ext))
	}
	return names
}
