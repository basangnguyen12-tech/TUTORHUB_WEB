//go:build integration

package lavie

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

func TestLavieAttachmentPostgres(t *testing.T) {
	dsn := os.Getenv("DATABASE_MIGRATION_URL")
	if dsn == "" {
		t.Skip("requires disposable PostgreSQL 17")
	}
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil || cfg.Host != "localhost" && !net.ParseIP(cfg.Host).IsLoopback() {
		t.Fatal("expected disposable loopback database")
	}
	ctx := t.Context()
	if err := migrationrunner.Up(ctx, dsn); err != nil {
		t.Fatal(err)
	}
	db, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal("opening disposable database")
	}
	defer db.Close()
	exec := func(t *testing.T, q string, args ...any) {
		t.Helper()
		if _, e := db.Exec(ctx, q, args...); e != nil {
			t.Fatal(e)
		}
	}
	tenant, otherTenant, user, otherUser := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	actor := Actor{Tenant: tenant, User: user}
	outsiders := []Actor{{Tenant: tenant, User: otherUser}, {Tenant: otherTenant, User: user}}
	for _, id := range []uuid.UUID{tenant, otherTenant} {
		exec(t, "INSERT INTO tutorhub.tenants(id,slug,name,locale,timezone,status) VALUES($1,$2,'Attachment test','vi','UTC','active')", id, "att-"+id.String())
	}
	for _, id := range []uuid.UUID{user, otherUser} {
		exec(t, "INSERT INTO tutorhub.users(id,email,display_name,locale,timezone,status) VALUES($1,$2,'Test','vi','UTC','active')", id, id.String()+"@example.test")
	}
	for _, a := range append([]Actor{actor}, outsiders...) {
		exec(t, "INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'student','active',now())", a.Tenant, a.User)
	}
	for _, id := range []uuid.UUID{tenant, otherTenant} {
		exec(t, "INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES ($1,'lavie_ai',true,$2)", id, user)
	}
	defer func() {
		for _, table := range []string{"lavie_attachments", "lavie_threads", "tenant_quota_windows", "tenant_quota_overrides", "tenant_feature_overrides", "memberships"} {
			exec(t, "DELETE FROM tutorhub."+table+" WHERE tenant_id IN ($1,$2)", tenant, otherTenant)
		}
		exec(t, "DELETE FROM tutorhub.tenants WHERE id IN ($1,$2)", tenant, otherTenant)
		exec(t, "DELETE FROM tutorhub.users WHERE id IN ($1,$2)", user, otherUser)
	}()
	fc, err := featurecontrol.NewPostgresRepository(db, 8*time.Second, policy.NewEngine(), featurecontrol.NewDefaultCatalog())
	if err != nil {
		t.Fatal(err)
	}
	store := NewStore(db, fc, fc, 8*time.Second)
	s := NewAttachmentService(store, "test", nil)
	data := pngFixture(t, 7)
	in := AttachmentIntentInput{ClientAttachmentID: uuid.New(), Kind: "image", DisplayName: "name.png", DeclaredMediaType: "image/png", ExpectedSizeBytes: int64(len(data)), ChecksumSHA256: fixtureAttachment("image", "image/png", data).digest}
	// Concurrent retries serialize under the same write lock as the tenant
	// rate quota. Exactly one quota unit is charged.
	type result struct {
		out AttachmentIntent
		err error
	}
	replies := make(chan result, 4)
	var wg sync.WaitGroup
	for range 4 {
		wg.Add(1)
		go func() { defer wg.Done(); out, e := s.CreateAttachmentIntent(ctx, actor, in); replies <- result{out, e} }()
	}
	wg.Wait()
	close(replies)
	var id uuid.UUID
	for reply := range replies {
		if reply.err != nil {
			t.Fatal("concurrent intent", reply.err)
		}
		if id != uuid.Nil && reply.out.Attachment.ID != id {
			t.Fatal("replay created another resource")
		}
		id = reply.out.Attachment.ID
		if reply.out.Upload.Method != "PUT" || reply.out.Upload.RequiredHeaders["X-Active-Tenant-ID"] != tenant.String() {
			t.Fatal("unexpected local capability")
		}
	}
	var used int
	if err := db.QueryRow(ctx, "SELECT sum(used_count) FROM tutorhub.tenant_quota_windows WHERE tenant_id=$1 AND quota_key='file_upload_intents_per_hour'", tenant).Scan(&used); err != nil || used != 1 {
		t.Fatal("replay quota", used, err)
	}
	change := in
	change.ChecksumSHA256 = strings.Repeat("0", 64)
	if _, e := s.CreateAttachmentIntent(ctx, actor, change); !errors.Is(e, ErrConflict) {
		t.Fatal("changed replay", e)
	}
	final := AttachmentFinalizeInput{ExpectedVersion: 1}
	missing := func(err error) bool { return errors.Is(err, ErrMissing) || errors.Is(err, pgx.ErrNoRows) }
	for _, other := range outsiders {
		if _, e := s.FinalizeAttachment(ctx, other, id, final); !missing(e) {
			t.Fatal("foreign finalize", e)
		}
		if _, e := s.IssueAttachmentDownload(ctx, other, id); !missing(e) {
			t.Fatal("foreign download", e)
		}
		if e := s.UploadAttachmentBytes(ctx, other, id, bytes.NewReader(data)); !missing(e) {
			t.Fatal("foreign local upload", e)
		}
	}
	if e := s.UploadAttachmentBytes(ctx, actor, id, bytes.NewReader(data)); e != nil {
		t.Fatal(e)
	}
	if e := s.UploadAttachmentBytes(ctx, actor, id, bytes.NewReader(data)); e != nil {
		t.Fatal("upload replay", e)
	}
	if e := s.UploadAttachmentBytes(ctx, actor, id, bytes.NewReader(make([]byte, len(data)))); !errors.Is(e, ErrConflict) {
		t.Fatal("replaced uploaded snapshot", e)
	}
	ready, e := s.FinalizeAttachment(ctx, actor, id, final)
	if e != nil || ready.Status != "ready" || ready.WidthPx == nil || *ready.WidthPx != 7 {
		t.Fatal("finalize", ready, e)
	}
	if replay, e := s.FinalizeAttachment(ctx, actor, id, final); e != nil || replay.Version != ready.Version {
		t.Fatal("finalize replay", e)
	}
	if replay, e := s.CreateAttachmentIntent(ctx, actor, in); e != nil || replay.Attachment.ID != id || replay.Attachment.Status != "ready" {
		t.Fatal("lost intent response after finalize", e)
	}
	cap, e := s.IssueAttachmentDownload(ctx, actor, id)
	if e != nil {
		t.Fatal(e)
	}
	u, e := url.Parse(cap.URL)
	if e != nil {
		t.Fatal("invalid download URL")
	}
	token := u.Query().Get("cap")
	out, media, e := s.AttachmentContent(ctx, actor, id, token)
	if e != nil || !bytes.Equal(data, out) || media != "image/png" {
		t.Fatal("read", e)
	}
	exp := strconv.FormatInt(time.Now().Add(-time.Second).Unix(), 10)
	if _, _, e = s.AttachmentContent(ctx, actor, id, exp+"."+s.signature(actor, id, exp)); !missing(e) {
		t.Fatal("expired capability", e)
	}
	if _, _, e = s.AttachmentContent(ctx, outsiders[0], id, token); !missing(e) {
		t.Fatal("transferred capability", e)
	}

	exec(t, "UPDATE tutorhub.lavie_attachments SET updated_at=now()-interval '25 hours' WHERE tenant_id=$1 AND id=$2", tenant, id)
	if _, e := s.IssueAttachmentDownload(ctx, actor, id); !missing(e) {
		t.Fatal("expired ready object", e)
	}
	for _, env := range []string{"production", "staging"} {
		prod := NewAttachmentService(store, env, nil)
		if _, e := prod.CreateAttachmentIntent(ctx, actor, in); !errors.Is(e, ErrStorageUnavailable) {
			t.Fatal("absent storage", env, e)
		}
		if _, _, e := prod.AttachmentContent(ctx, actor, id, token); !errors.Is(e, ErrStorageUnavailable) {
			t.Fatal("development content leak", env, e)
		}
	}
	t.Run("rejects invalid immutable bytes", func(t *testing.T) {
		for _, tc := range []struct {
			data                    []byte
			kind, media, name, code string
		}{
			{pngWithMetadata(t), "image", "image/png", "input.png", "exif_metadata_present"}, {pdfFixture(51, ""), "pdf", "application/pdf", "input.pdf", "page_limit_exceeded"},
			{pdfFixture(1, "8 0 obj << /S /JavaScript >> endobj"), "pdf", "application/pdf", "input.pdf", "pdf_active_content"},
		} {
			in := AttachmentIntentInput{ClientAttachmentID: uuid.New(), Kind: tc.kind, DeclaredMediaType: tc.media, DisplayName: tc.name, ExpectedSizeBytes: int64(len(tc.data)), ChecksumSHA256: fixtureAttachment(tc.kind, tc.media, tc.data).digest}
			it, e := s.CreateAttachmentIntent(ctx, actor, in)
			if e != nil {
				t.Fatal(e)
			}
			if e = s.UploadAttachmentBytes(ctx, actor, it.Attachment.ID, bytes.NewReader(tc.data)); e != nil {
				t.Fatal(e)
			}
			_, e = s.FinalizeAttachment(ctx, actor, it.Attachment.ID, final)
			expectAttachmentCode(t, e, tc.code)
			var wiped bool
			if err := db.QueryRow(ctx, "SELECT status='rejected' AND inline_bytes IS NULL FROM tutorhub.lavie_attachments WHERE tenant_id=$1 AND id=$2", tenant, it.Attachment.ID).Scan(&wiped); err != nil || !wiped {
				t.Fatal("rejected bytes retained", err)
			}
		}
	})
	t.Run("B2 version and hidden thread", func(t *testing.T) {
		objects := &attachmentFixtureStore{data: data, latest: "first"}
		b2 := NewAttachmentService(store, "production", objects)
		in.ClientAttachmentID = uuid.New()
		op, e := b2.CreateAttachmentIntent(ctx, actor, in)
		if e != nil {
			t.Fatal(e)
		}
		id := op.Attachment.ID
		if !strings.HasPrefix(objects.key, "lavie/") || strings.Contains(objects.key, in.DisplayName) || op.Upload.RequiredHeaders["X-Active-Tenant-ID"] != "" {
			t.Fatal("B2 upload metadata")
		}
		if e = b2.UploadAttachmentBytes(ctx, actor, id, bytes.NewReader(data)); !missing(e) {
			t.Fatal("production raw upload", e)
		}
		if _, e = b2.FinalizeAttachment(ctx, actor, id, final); e != nil || objects.read != "first" {
			t.Fatal("exact-version verification", e)
		}
		objects.latest = "replacement"
		if _, e = b2.IssueAttachmentDownload(ctx, actor, id); e != nil || objects.download != "first" {
			t.Fatal("mutable download", e)
		}
		thread, msg := uuid.New(), uuid.New()
		exec(t, "INSERT INTO tutorhub.lavie_threads(id,tenant_id,owner_user_id) VALUES($1,$2,$3)", thread, tenant, user)
		exec(t, "INSERT INTO tutorhub.lavie_messages(id,tenant_id,owner_user_id,thread_id,role,status,mode) VALUES ($1,$2,$3,$4,'user','complete','tutor')", msg, tenant, user, thread)
		exec(t, "UPDATE tutorhub.lavie_attachments SET status='attached',thread_id=$1,message_id=$2 WHERE id=$3", thread, msg, id)
		out, e := b2.ReadImage(ctx, actor, id)
		if e != nil || !bytes.Equal(data, out) || objects.read != "first" {
			t.Fatal("mutable vision read", e)
		}
		exec(t, "UPDATE tutorhub.lavie_threads SET hidden_at=now() WHERE id=$1", thread)
		if _, e := b2.IssueAttachmentDownload(ctx, actor, id); !missing(e) {
			t.Fatal("hidden thread", e)
		}
	})
	t.Run("flags and quota", func(t *testing.T) {
		exec(t, "INSERT INTO tutorhub.tenant_quota_overrides(tenant_id,quota_key,limit_value,updated_by) VALUES ($1,'file_upload_intents_per_hour',1,$2)", tenant, user)
		in.ClientAttachmentID = uuid.New()
		if _, e := s.CreateAttachmentIntent(ctx, actor, in); e == nil {
			t.Fatal("exceeded tenant quota")
		} else if _, ok := RetryAfter(e); !ok {
			t.Fatal(e)
		}
		exec(t, "INSERT INTO tutorhub.tenant_feature_overrides(tenant_id,feature_key,enabled,updated_by) VALUES ($1,'file_uploads',false,$2)", tenant, user)
		if _, e := s.CreateAttachmentIntent(ctx, actor, in); !errors.Is(e, featurecontrol.ErrFeatureDisabled) {
			t.Fatal("disabled file uploads", e)
		}
	})
}

type attachmentFixtureStore struct {
	data                        []byte
	key, latest, read, download string
}

func (s *attachmentFixtureStore) PresignUpload(_ context.Context, in objectstorage.UploadPresignInput) (objectstorage.PresignedRequest, error) {
	s.key = in.Key
	return objectstorage.PresignedRequest{URL: "https://example.invalid/upload", Method: http.MethodPut, SignedHeader: http.Header{"Content-Type": []string{in.ContentType}}}, nil
}
func (s *attachmentFixtureStore) PresignDownload(_ context.Context, in objectstorage.DownloadPresignInput) (objectstorage.PresignedRequest, error) {
	s.download = in.VersionID
	return objectstorage.PresignedRequest{URL: "https://example.invalid/download", Method: http.MethodGet}, nil
}
func (s *attachmentFixtureStore) Head(ctx context.Context, key string) (objectstorage.Metadata, error) {
	return s.HeadVersion(ctx, key, s.latest)
}
func (s *attachmentFixtureStore) HeadVersion(_ context.Context, key, version string) (objectstorage.Metadata, error) {
	if key != s.key {
		return objectstorage.Metadata{}, objectstorage.ErrObjectNotFound
	}
	return objectstorage.Metadata{ContentLength: int64(len(s.data)), ContentType: "image/png", VersionID: version}, nil
}
func (s *attachmentFixtureStore) GetVersion(_ context.Context, key, version string) (objectstorage.Object, error) {
	s.read = version
	if key != s.key || version != "first" {
		return objectstorage.Object{}, objectstorage.ErrObjectNotFound
	}
	return objectstorage.Object{ContentLength: int64(len(s.data)), ContentType: "image/png", VersionID: version, Body: io.NopCloser(bytes.NewReader(s.data))}, nil
}
