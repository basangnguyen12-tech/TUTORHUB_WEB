package lavie

import (
	"context"
	"regexp"
	"strconv"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Citation struct {
	FileID        uuid.UUID `json:"file_id"`
	DisplayName   string    `json:"display_name"`
	Page          int       `json:"page"`
	MessageOffset *int      `json:"message_offset,omitempty"`
}

var citationToken = regexp.MustCompile(`\[\[cite:([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})#p([1-9][0-9]{0,2})\]\]`)

// Match only handles at the start of a citation. A short partial prefix can
// span arbitrary upstream chunks. UUID substitution preserves byte offsets.
type citationStream struct {
	prefixes map[string]string
	tail     string
}

func newCitationStream(pages []documentSource) citationStream {
	c := citationStream{prefixes: make(map[string]string)}
	for _, p := range pages {
		c.prefixes["[[cite:"+p.alias.String()+"#p"] = "[[cite:" + p.file.String() + "#p"
	}
	return c
}
func (c *citationStream) replace(text string) string {
	text = c.tail + text
	c.tail = ""
	keep := 0
	for from, to := range c.prefixes {
		text = strings.ReplaceAll(text, from, to)
		for n := min(len(from)-1, len(text)); n > keep; n-- {
			if strings.HasSuffix(text, from[:n]) {
				keep = n
				break
			}
		}
	}
	c.tail = strings.Clone(text[len(text)-keep:])
	return text[:len(text)-keep]
}

func parseCitations(answer string) []Citation {
	var result []Citation
	for _, m := range citationToken.FindAllStringSubmatchIndex(answer, -1) {
		offset := m[0]
		if offset > 65535 {
			continue
		}
		id, err := uuid.Parse(answer[m[2]:m[3]])
		page, _ := strconv.Atoi(answer[m[4]:m[5]])
		if err == nil && page <= 300 {
			result = append(result, Citation{FileID: id, Page: page, MessageOffset: &offset})
		}
	}
	return result
}

func storeCitations(ctx context.Context, tx pgx.Tx, a Actor, r pendingRun, o outcome) error {
	if r.ClassID == nil || (o.Status != "complete" && o.Status != "interrupted") {
		return nil
	}
	// A citation may only refer to the selected version and a page included
	// as source material for this run. Recheck live metadata during settlement.
	type key struct {
		file uuid.UUID
		page int
	}
	versions := map[key]string{}
	for _, p := range r.Documents {
		versions[key{p.file, p.page}] = p.version
	}
	var ids []uuid.UUID
	var pages, offsets []int32
	var selectedVersions []string
	for _, c := range parseCitations(o.Text) {
		if version, ok := versions[key{c.FileID, c.Page}]; ok {
			ids = append(ids, c.FileID)
			pages = append(pages, int32(c.Page))
			offsets = append(offsets, int32(*c.MessageOffset))
			selectedVersions = append(selectedVersions, version)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	_, err := tx.Exec(ctx, `INSERT INTO tutorhub.lavie_message_citations(tenant_id,class_id,owner_user_id,thread_id,message_id,file_id,page_number,message_offset)
	 SELECT $1,$2,$3,$4,$5,f.id,v.page,v.off FROM
	 unnest($6::uuid[],$7::integer[],$8::integer[],$9::text[]) AS v(file_id,page,off,version)
	 JOIN tutorhub.content_files f ON f.id=v.file_id AND f.storage_version_id=v.version AND v.page BETWEEN 1 AND f.page_count
	 WHERE `+readyClassPDF, a.Tenant, r.ClassID, a.User, r.ThreadID, r.Assistant.ID, ids, pages, offsets, selectedVersions)
	return err
}
