package lavie

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type ClassDocument struct {
	FileID       uuid.UUID `json:"file_id"`
	DisplayName  string    `json:"display_name"`
	SizeBytes    int64     `json:"size_bytes"`
	PageCount    *int      `json:"page_count"`
	IndexedPages int       `json:"indexed_pages"`
	UpdatedAt    time.Time `json:"updated_at"`
}

type ClassDocumentPage struct {
	Number int    `json:"page_number"`
	Text   string `json:"text"`
}

func (p *ClassDocumentPage) UnmarshalJSON(raw []byte) error {
	var fields struct {
		Number int     `json:"page_number"`
		Text   *string `json:"text"`
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if err := d.Decode(&fields); err != nil {
		return err
	}
	if fields.Text == nil {
		return ErrInvalid
	}
	*p = ClassDocumentPage{Number: fields.Number, Text: *fields.Text}
	return nil
}

type RunDocument struct {
	FileID uuid.UUID           `json:"file_id"`
	Pages  []ClassDocumentPage `json:"pages,omitempty"`
}

const readyClassPDF = `f.tenant_id=$1 AND f.class_id=$2 AND f.owner_kind='class' AND f.deleted_at IS NULL
 AND f.status='ready' AND f.stored_media_type='application/pdf' AND btrim(f.storage_version_id)<>''`

func (s *Store) ListClassDocuments(ctx context.Context, a Actor, classID uuid.UUID) ([]ClassDocument, error) {
	items := []ClassDocument{}
	err := s.scoped(ctx, a, target{class: &classID}, func(ctx context.Context, tx pgx.Tx, role string) error {
		if _, err := classroomAt(ctx, tx, a, role, classID); err != nil {
			return err
		}
		rows, err := tx.Query(ctx, `SELECT f.id,f.display_name,f.stored_size_bytes,f.page_count,
		 (SELECT count(*) FROM tutorhub.lavie_class_document_pages p WHERE p.tenant_id=f.tenant_id AND p.class_id=f.class_id
		  AND p.file_id=f.id AND p.storage_version_id=f.storage_version_id AND p.page_number<=f.page_count),f.updated_at
		 FROM tutorhub.content_files f WHERE `+readyClassPDF+` ORDER BY f.display_name,f.id`, a.Tenant, classID)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var d ClassDocument
			if e := rows.Scan(&d.FileID, &d.DisplayName, &d.SizeBytes, &d.PageCount, &d.IndexedPages, &d.UpdatedAt); e != nil {
				return e
			}
			items = append(items, d)
		}
		return rows.Err()
	})
	return items, err
}

func validatePages(pages []ClassDocumentPage, perPage, maxBytes int) bool {
	seen := make(map[int]bool, len(pages))
	for _, p := range pages {
		maxBytes -= len(p.Text)
		if p.Number < 1 || p.Number > 300 || seen[p.Number] || maxBytes < 0 || !validClassText(p.Text, perPage) {
			return false
		}
		seen[p.Number] = true
	}
	return true
}

func (s *Store) PutClassDocumentPages(ctx context.Context, a Actor, classID, fileID uuid.UUID, pages []ClassDocumentPage) error {
	if len(pages) == 0 || len(pages) > 150 || !validatePages(pages, 16384, 600<<10) {
		return ErrInvalid
	}
	return s.scoped(ctx, a, target{class: &classID}, func(ctx context.Context, tx pgx.Tx, role string) error {
		c, e := classroomAt(ctx, tx, a, role, classID)
		if e != nil {
			return e
		}
		if c.Role != "staff" {
			return ErrForbidden
		}
		var version string
		var count *int
		e = tx.QueryRow(ctx, "SELECT f.storage_version_id,f.page_count FROM tutorhub.content_files f WHERE "+readyClassPDF+" AND f.id=$3 FOR SHARE OF f", a.Tenant, classID, fileID).Scan(&version, &count)
		if errors.Is(e, pgx.ErrNoRows) {
			return ErrMissing
		}
		if e != nil {
			return e
		}
		numbers := make([]int32, 0, len(pages))
		texts := make([]string, 0, len(pages))
		for _, p := range pages {
			if count == nil || p.Number > *count {
				return ErrInvalid
			}
			numbers = append(numbers, int32(p.Number))
			texts = append(texts, p.Text)
		}
		_, e = tx.Exec(ctx, `INSERT INTO tutorhub.lavie_class_document_pages(tenant_id,class_id,file_id,storage_version_id,page_number,content,indexed_by_user_id)
		 SELECT $1,$2,$3,$4,page_number,content,$7 FROM unnest($5::integer[],$6::text[]) AS incoming(page_number,content) ORDER BY page_number
		 ON CONFLICT(tenant_id,class_id,file_id,page_number) DO UPDATE SET storage_version_id=excluded.storage_version_id,content=excluded.content,
		 indexed_by_user_id=excluded.indexed_by_user_id,updated_at=clock_timestamp()`, a.Tenant, classID, fileID, version, numbers, texts, a.User)
		return e
	})
}

func validRunDocuments(docs []RunDocument) bool {
	if len(docs) > 3 {
		return false
	}
	seen := make(map[uuid.UUID]bool, len(docs))
	remaining := 200 << 10
	for _, d := range docs {
		if d.FileID == uuid.Nil || seen[d.FileID] || d.Pages != nil && len(d.Pages) == 0 || len(d.Pages) > 300 || !validatePages(d.Pages, 200<<10, remaining) {
			return false
		}
		seen[d.FileID] = true
		for _, p := range d.Pages {
			remaining -= len(p.Text)
		}
	}
	return true
}

type documentSource struct {
	alias, file uuid.UUID
	title, text string
	page        int
	version     string
}

// Aliases are scoped to a single run. Provider input never contains internal
// document IDs. Student extracts are confined to this in-memory request.
func documentSources(ctx context.Context, tx pgx.Tx, a Actor, classID *uuid.UUID, docs []RunDocument, question string) ([]documentSource, error) {
	if len(docs) == 0 {
		return nil, nil
	}
	if classID == nil {
		return nil, ErrInvalid
	}
	var sources []documentSource
	var terms []string
	for _, word := range strings.Fields(strings.ToLower(question)) {
		word = strings.Trim(word, ".,?!:;()[]\"'")
		if word != "" && !slices.Contains(terms, word) {
			terms = append(terms, word)
		}
		if len(terms) == 32 {
			break
		}
	}
	for _, d := range docs {
		var title, version string
		var count *int
		err := tx.QueryRow(ctx, "SELECT f.display_name,f.storage_version_id,f.page_count FROM tutorhub.content_files f WHERE "+readyClassPDF+" AND f.id=$3", a.Tenant, *classID, d.FileID).Scan(&title, &version, &count)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrMissing
		}
		if err != nil {
			return nil, err
		}
		alias := uuid.New()
		pages := d.Pages
		if len(pages) == 0 {
			// Only the current version's staff-confirmed text is eligible.
			rows, err := tx.Query(ctx, `WITH ranked AS (
			 SELECT p.page_number,p.content,(SELECT count(*) FROM unnest($5::text[]) term WHERE strpos(lower(p.content),term)>0) AS score FROM tutorhub.lavie_class_document_pages p
			 JOIN tutorhub.content_files f ON f.tenant_id=p.tenant_id AND f.class_id=p.class_id AND f.id=p.file_id AND f.storage_version_id=p.storage_version_id
			 WHERE `+readyClassPDF+` AND f.id=$3 AND p.storage_version_id=$4 AND p.page_number<=f.page_count AND btrim(p.content)<>''
			 ), bounded AS (SELECT *,sum(octet_length(content)+128) OVER
			 (ORDER BY score DESC,page_number ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS preceding_size FROM ranked)
			 SELECT page_number,content FROM bounded WHERE coalesce(preceding_size,0)<$6 ORDER BY score DESC,page_number`, a.Tenant, *classID, d.FileID, version, terms, contextBudget)
			if err != nil {
				return nil, err
			}
			pages, err = pgx.CollectRows(rows, pgx.RowToStructByPos[ClassDocumentPage])
			if err != nil {
				return nil, err
			}
		}
		for _, p := range pages {
			if count == nil || p.Number > *count {
				return nil, ErrInvalid
			}
			sources = append(sources, documentSource{alias, d.FileID, title, p.Text, p.Number, version})
		}
	}
	// Rank literal question terms across all selected documents. Precompute
	// scores once and retain document/page order to break ties.
	type scored struct {
		source documentSource
		score  int
	}
	ranked := make([]scored, len(sources))
	for i, p := range sources {
		ranked[i].source = p
		body := strings.ToLower(p.text)
		for _, term := range terms {
			if strings.Contains(body, term) {
				ranked[i].score++
			}
		}
	}
	slices.SortStableFunc(ranked, func(a, b scored) int { return b.score - a.score })
	total := 0
	sources = sources[:0]
	for _, p := range ranked {
		if total >= contextBudget {
			break
		}
		if strings.TrimSpace(p.source.text) == "" {
			continue
		}
		total += len(p.source.text) + 128
		sources = append(sources, p.source)
	}
	return sources, nil
}
