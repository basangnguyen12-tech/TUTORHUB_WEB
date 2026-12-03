//go:build integration

package lavie

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func classroomFixture(t *testing.T, owner *pgxpool.Pool, svc *Service, student, staff, foreign Actor) {
	t.Helper()
	ctx := t.Context()
	class, second, file := uuid.New(), uuid.New(), uuid.New()
	exec := func(q string, args ...any) {
		t.Helper()
		if _, err := owner.Exec(ctx, q, args...); err != nil {
			t.Fatal(err)
		}
	}
	exec(`INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone)
	 VALUES($1,$3,$4,'PRIMARY','Primary','active','Asia/Ho_Chi_Minh'),($2,$3,$4,'SECOND','Second','active','Asia/Ho_Chi_Minh')`, class, second, student.Tenant, staff.User)
	defer func() {
		exec("DELETE FROM tutorhub.lavie_threads WHERE tenant_id=$1 AND class_id IN ($2,$3)", student.Tenant, class, second)
		exec("DELETE FROM tutorhub.content_files WHERE tenant_id=$1 AND id=$2", student.Tenant, file)
		exec("DELETE FROM tutorhub.classes WHERE tenant_id=$1 AND id IN ($2,$3)", student.Tenant, class, second)
	}()
	exec(`INSERT INTO tutorhub.class_enrollments(tenant_id,class_id,user_id,enrolled_by,class_role,status,joined_at)
	 VALUES($1,$2,$3,$4,'student','active',now()),($1,$5,$3,$4,'teaching_assistant','active',now())`, student.Tenant, class, student.User, staff.User, second)
	exec(`INSERT INTO tutorhub.content_files(id,tenant_id,owner_kind,class_id,creator_user_id,client_request_id,request_fingerprint,object_key,display_name,
	 declared_media_type,expected_size_bytes,expected_checksum_sha256,status,upload_expires_at,stored_size_bytes,stored_media_type,stored_checksum_sha256,
	 storage_etag,storage_version_id,uploaded_at,processing_at,ready_at,page_count,first_page_aspect)
	 SELECT $3,$1,'class',$2,$4,gen_random_uuid(),digest,'tenants/'||$1::uuid||'/files/'||$3::uuid||'/original','Physics.pdf','application/pdf',8,
	  digest,'ready',now()+interval '1 hour',8,'application/pdf',digest,'etag','version-1',now(),now(),now(),3,0.7
	  FROM (SELECT decode(repeat('a1',32),'hex') AS digest) proof`, student.Tenant, class, file, staff.User)
	allow := true
	until := time.Now().Add(time.Hour)
	in := ClassPolicyInput{AllowFullSolutions: &allow, ExamLockMode: "locked", ExamLockUntil: &until, CustomInstructions: "Question first. Contact owner@example.org"}
	if _, e := svc.UpdateClassPolicy(ctx, student, class, 1, in); !errors.Is(e, ErrForbidden) {
		t.Fatal("student set policy", e)
	}
	if _, e := svc.ClassPolicy(ctx, foreign, class); !errors.Is(e, ErrMissing) {
		t.Fatal("foreign class", e)
	}
	stored, e := svc.UpdateClassPolicy(ctx, staff, class, 1, in)
	if e != nil || stored.Version != 2 || stored.CustomInstructions == nil || strings.Contains(*stored.CustomInstructions, "@") {
		t.Fatal("redacted policy", e)
	}
	if _, e = svc.UpdateClassPolicy(ctx, staff, class, 1, in); !errors.Is(e, ErrPolicyVersion) {
		t.Fatal("stale policy", e)
	}
	if seen, e := svc.ClassPolicy(ctx, student, class); e != nil || seen.CustomInstructions != nil {
		t.Fatal("student read guidance", e)
	}
	// Even staff in a second class are subject to their active student lock.
	for _, scope := range []*uuid.UUID{nil, &class, &second} {
		req := RunInput{Action: "send", Mode: "tutor", Key: uuid.New(), Text: "Hi", ClassID: scope}
		e := svc.Run(ctx, student, req, func(string, any) error { return nil })
		if _, ok := ExamRetryAfter(e); !ok || !errors.Is(e, ErrExamLocked) {
			t.Fatal("lock missed run", e)
		}
	}
	if u, e := svc.Usage(ctx, student); e != nil || u.ActiveExamLock == nil || u.ActiveExamLock.ClassID != class || u.ActiveExamLock.RemainingSeconds <= 0 {
		t.Fatal("exam usage", e)
	}
	if u, e := svc.Usage(ctx, staff); e != nil || u.ActiveExamLock != nil {
		t.Fatal("staff inherited exam", e)
	}
	in.ExamLockMode = "hints_only"
	if _, e := svc.UpdateClassPolicy(ctx, staff, class, 2, in); e != nil {
		t.Fatal(e)
	}
	solve := RunInput{Action: "send", Mode: "solve", Key: uuid.New(), Text: "solve this"}
	if e := svc.Run(ctx, student, solve, func(string, any) error { return nil }); !errors.Is(e, ErrClassSolveDisabled) {
		t.Fatal("free solve", e)
	}
	past := time.Now().Add(-time.Minute)
	in.ExamLockUntil = &past
	if _, e := svc.UpdateClassPolicy(ctx, staff, class, 3, in); e != nil {
		t.Fatal(e)
	}
	if u, e := svc.Usage(ctx, student); e != nil || u.ActiveExamLock != nil {
		t.Fatal("expired exam", e)
	}
	pages := []ClassDocumentPage{{1, "Introduction"}, {2, "Physics friction"}}
	if e := svc.PutClassDocumentPages(ctx, student, class, file, pages); !errors.Is(e, ErrForbidden) {
		t.Fatal("student indexed", e)
	}
	if e := svc.PutClassDocumentPages(ctx, staff, class, file, pages); e != nil {
		t.Fatal(e)
	}
	if e := svc.PutClassDocumentPages(ctx, staff, second, file, pages); !errors.Is(e, ErrMissing) {
		t.Fatal("wrong class file", e)
	}
	if e := svc.PutClassDocumentPages(ctx, staff, class, file, []ClassDocumentPage{{4, "Wrong"}}); !errors.Is(e, ErrInvalid) {
		t.Fatal("bad page", e)
	}
	var thread uuid.UUID
	req := RunInput{ClassID: &class, Action: "send", Mode: "tutor", Key: uuid.New(), Text: "#class-doc friction", ClassDocuments: []RunDocument{{FileID: file}}}
	emit := func(event string, data any) error {
		if event == "run.started" {
			thread = data.(map[string]any)["thread_id"].(uuid.UUID)
		}
		return nil
	}
	checkAnswer := func(page int) {
		t.Helper()
		if err := svc.Run(ctx, student, req, emit); err != nil {
			t.Fatal(err)
		}
		d, err := svc.Detail(ctx, student, thread)
		if err != nil || len(d.Messages) < 2 || d.Thread.ClassID == nil || *d.Thread.ClassID != class {
			t.Fatal("detail", err)
		}
		m := d.Messages[len(d.Messages)-1]
		if len(m.Citations) != 1 || m.Citations[0].FileID != file || m.Citations[0].Page != page || m.Citations[0].MessageOffset == nil ||
			*m.Citations[0].MessageOffset != strings.Index(m.Content, "[[cite:"+file.String()) {
			t.Fatal("verified citation", m.Citations)
		}
	}
	checkAnswer(2)
	req.Thread = &thread
	req.ClassID = nil
	req.Key = uuid.New()
	req.ClassDocuments[0].Pages = []ClassDocumentPage{{3, "Current run only"}}
	checkAnswer(3)
	if docs, e := svc.ListClassDocuments(ctx, student, class); e != nil || len(docs) != 1 || docs[0].IndexedPages != 2 {
		t.Fatal("student changed index", e)
	}
	// Revalidate even if an in-memory candidate is stale or incorrectly
	// scoped. The database is authoritative at settlement, including on cancel.
	detail, err := svc.Detail(ctx, student, thread)
	if err != nil {
		t.Fatal(err)
	}
	revoked := detail.Messages[len(detail.Messages)-1]
	tryInvalid := func(id uuid.UUID, page int, version string) {
		t.Helper()
		r := pendingRun{ThreadID: thread, ClassID: &class, Assistant: revoked, Documents: []documentSource{{file: id, page: page, version: version}}}
		o := outcome{Status: "interrupted", Text: "Trích [[cite:" + id.String() + "#p" + strconv.Itoa(page) + "]]"}
		if e := svc.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error { return storeCitations(ctx, tx, student, r, o) }); e != nil {
			t.Fatal(e)
		}
	}
	tryInvalid(uuid.New(), 1, "version-1")
	tryInvalid(file, 4, "version-1")
	tryInvalid(file, 2, "stale-version")
	exec("UPDATE tutorhub.content_files SET class_id=$1 WHERE tenant_id=$2 AND id=$3", second, student.Tenant, file)
	tryInvalid(file, 2, "version-1")
	exec("UPDATE tutorhub.content_files SET class_id=$1 WHERE tenant_id=$2 AND id=$3", class, student.Tenant, file)
	foreignClass, foreignFile := uuid.New(), uuid.New()
	exec(`INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,status,timezone)
	 VALUES($1,$2,$3,'FOREIGN','Foreign','active','Asia/Ho_Chi_Minh')`, foreignClass, foreign.Tenant, foreign.User)
	defer exec("DELETE FROM tutorhub.classes WHERE id=$1", foreignClass)
	exec(`INSERT INTO tutorhub.content_files(id,tenant_id,owner_kind,class_id,creator_user_id,client_request_id,request_fingerprint,object_key,display_name,
	 declared_media_type,expected_size_bytes,expected_checksum_sha256,status,upload_expires_at,stored_size_bytes,stored_media_type,stored_checksum_sha256,
	 storage_etag,storage_version_id,uploaded_at,processing_at,ready_at,page_count,first_page_aspect)
	 SELECT $2,$3,'class',$4,$5,gen_random_uuid(),request_fingerprint,'tenants/'||$3::uuid||'/files/'||$2::uuid||'/original',display_name,
	  declared_media_type,expected_size_bytes,expected_checksum_sha256,status,now()+interval '1 hour',stored_size_bytes,stored_media_type,stored_checksum_sha256,
	  storage_etag,storage_version_id,now(),now(),now(),page_count,first_page_aspect FROM tutorhub.content_files WHERE id=$1`, file, foreignFile, foreign.Tenant, foreignClass, foreign.User)
	defer exec("DELETE FROM tutorhub.content_files WHERE id=$1", foreignFile)
	tryInvalid(foreignFile, 2, "version-1")
	var total int
	if err := owner.QueryRow(ctx, "SELECT count(*) FROM tutorhub.lavie_message_citations WHERE tenant_id=$1 AND message_id=$2", student.Tenant, revoked.ID).Scan(&total); err != nil || total != 1 {
		t.Fatal("invalid citation reached storage", total, err)
	}
	exec("UPDATE tutorhub.content_files SET storage_version_id='version-2' WHERE tenant_id=$1 AND id=$2", student.Tenant, file)
	if docs, e := svc.ListClassDocuments(ctx, student, class); e != nil || docs[0].IndexedPages != 0 {
		t.Fatal("stale page index", e)
	}
	exec("UPDATE tutorhub.class_enrollments SET status='suspended',suspended_at=now(),updated_at=now() WHERE class_id=$1 AND user_id=$2", class, student.User)
	if _, e := svc.Detail(ctx, student, thread); e != nil {
		t.Fatal("lost owned history", e)
	}
	if e := svc.Run(ctx, student, req, emit); !errors.Is(e, ErrMissing) {
		t.Fatal("replay after suspension", e)
	}
	if e := svc.Hide(ctx, student, thread); e != nil {
		t.Fatal("hide old thread", e)
	}
}
