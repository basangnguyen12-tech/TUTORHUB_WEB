//go:build integration

package lavie

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

func visionBranchFixture(t *testing.T, db *pgxpool.Pool, svc *Service, a, other, foreign Actor, files func(bool)) {
	t.Helper()
	ctx := t.Context()
	defer func() {
		if _, err := db.Exec(context.Background(), "DELETE FROM tutorhub.lavie_attachments WHERE tenant_id=$1 AND owner_user_id=$2", a.Tenant, a.User); err != nil {
			t.Error(err)
		}
	}()
	seed := func(kind, media, text string, parent *uuid.UUID, page, count *int) uuid.UUID {
		t.Helper()
		id := uuid.New()
		data := []byte("verified-fixture")
		_, err := db.Exec(ctx, `INSERT INTO tutorhub.lavie_attachments(id,tenant_id,owner_user_id,client_attachment_id,kind,display_name,media_type,size_bytes,expected_checksum_sha256,
		 storage_backend,inline_bytes,status,parent_attachment_id,page_number,page_count,extracted_text,upload_expires_at)
		 VALUES($1,$2,$3,gen_random_uuid(),$4,'private filename',$5,$6,$7,'inline_dev',$8,'ready',$9,$10,$11,$12,now()+interval '1 hour')`,
			id, a.Tenant, a.User, kind, media, len(data), fmt.Sprintf("%x", sha256.Sum256(data)), data, parent, page, count, text)
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	one, two := 1, 2
	pdf := seed("pdf", "application/pdf", "workbook", nil, nil, &one)
	page := seed("pdf_page_image", "image/png", "", &pdf, &one, nil)
	latePage := seed("pdf_page_image", "image/png", "", &pdf, &two, nil)
	ref := QuoteRef{uuid.New(), uuid.New()}
	var quoteReads int
	svc.WithAttachments(NewAttachmentService(svc.Store, "test", nil)).WithQuoteReader(quoteFixture(func(context.Context, Actor, QuoteRef) (QuoteSource, error) {
		quoteReads++
		if quoteReads > 1 {
			return QuoteSource{}, ErrMessageUnavailable
		}
		return QuoteSource{Kind: "code", Text: "Fixture Author asks about code", AuthorName: "Fixture Author"}, nil
	}))
	noop := func(string, any) error { return nil }
	in := RunInput{Action: "send", Mode: "tutor", AttachmentIDs: []uuid.UUID{pdf, latePage}, Key: uuid.New()}
	if e := svc.Run(ctx, a, in, noop); !errors.Is(e, ErrInvalid) {
		t.Fatal("accepted page outside finalized PDF", e)
	}
	in.AttachmentIDs = []uuid.UUID{pdf, page}
	for _, intruder := range []Actor{other, foreign} {
		if e := svc.Run(ctx, intruder, in, noop); !errors.Is(e, ErrMissing) {
			t.Fatal("attachment ownership", e)
		}
	}
	files(false)
	if e := svc.Run(ctx, a, in, noop); !errors.Is(e, featurecontrol.ErrFeatureDisabled) {
		t.Fatal("disabled files", e)
	}
	files(true)
	in.Quote = &ref
	var thread uuid.UUID
	var user, answer Message
	run := func(input RunInput) {
		t.Helper()
		var opened bool
		e := svc.Run(ctx, a, input, func(event string, data any) error {
			if event == "run.started" {
				v := data.(map[string]any)
				thread = v["thread_id"].(uuid.UUID)
				user = v["user_message"].(Message)
				opened = true
			}
			if event == "run.completed" {
				answer = data.(map[string]any)["assistant_message"].(Message)
			}
			return nil
		})
		if e != nil || !opened || answer.Status != "complete" {
			t.Fatal("expected completed run", e)
		}
	}
	run(in)
	original, reply := user, answer
	if len(user.Attachments) != 1 || user.Attachments[0].ID != pdf || user.Quote == nil || strings.Contains(user.Quote.Excerpt, "Fixture Author") || !strings.Contains(answer.Content, "Ảnh: 1") {
		t.Fatal("incorrect original message or vision input")
	}
	repeat := in
	repeat.Quote = nil
	repeat.Key = uuid.New()
	if e := svc.Run(ctx, a, repeat, noop); !errors.Is(e, ErrMissing) {
		t.Fatal("already attached to another question", e)
	}
	note := seed("text", "text/plain", "new reference", nil, nil, nil)
	edit := RunInput{Action: "edit", Mode: "tutor", Thread: &thread, Parent: &original.ID, Text: "revise", Key: uuid.New(), AttachmentIDs: []uuid.UUID{pdf, note}}
	run(edit)
	if len(user.Attachments) != 2 || user.ID == original.ID || !strings.Contains(answer.Content, "Ảnh: 1") || user.Quote != nil {
		t.Fatal("edited question did not clone selected PDF and pages")
	}
	var duplicate, wrongParent int
	if e := db.QueryRow(ctx, `SELECT count(*),count(*) FILTER(WHERE p.message_id<>c.message_id OR c.retention_until<>old.retention_until)
	 FROM tutorhub.lavie_attachments c JOIN tutorhub.lavie_attachments p ON p.id=c.parent_attachment_id JOIN tutorhub.lavie_attachments old ON old.id=$2
	 WHERE c.message_id=$1 AND c.kind='pdf_page_image'`, user.ID, page).Scan(&duplicate, &wrongParent); e != nil || duplicate != 1 || wrongParent != 0 {
		t.Fatal("invalid clone linkage or retention", e)
	}
	edit.Key = uuid.New()
	edit.AttachmentIDs = nil
	run(edit)
	if len(user.Attachments) != 1 || user.Attachments[0].ID == pdf || !strings.Contains(answer.Content, "Ảnh: 1") {
		t.Fatal("omitted IDs must inherit original PDF")
	}
	regen := RunInput{Action: "regenerate", Mode: "tutor", Thread: &thread, Parent: &reply.ID, Key: uuid.New()}
	run(regen)
	if user.ID != original.ID || user.Quote == nil || user.Quote.Excerpt != original.Quote.Excerpt || user.Attachments[0].ID != pdf || quoteReads != 1 || !strings.Contains(answer.Content, "Ảnh: 1") {
		t.Fatal("regenerate lost original branch sources")
	}
	before, e := svc.Usage(ctx, a)
	if e != nil || before.ImagesIn != 4 {
		t.Fatal("image usage across four runs", before.ImagesIn, e)
	}
	run(regen)
	after, e := svc.Usage(ctx, a)
	if e != nil || before.ImagesIn != after.ImagesIn {
		t.Fatal("replay double-counted images", e)
	}
	svc.WithAttachments(nil)
	run(RunInput{Action: "send", Mode: "tutor", Thread: &thread, Text: "text-only follow up", Key: uuid.New()})
}
