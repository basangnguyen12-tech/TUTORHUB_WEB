//go:build integration

package lavie

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

// Test each blocker independently. The fixtures and the rejected DDL use
// savepoints, so no migration ledger is marked dirty by an expected failure.
func testClassroomRollback(t *testing.T, ctx context.Context, tx pgx.Tx, tenant, user, thread, assistant uuid.UUID) {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", "000069_lavie_classroom.down.sql"))
	if err != nil {
		t.Fatal(err)
	}
	down := strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(string(raw)), "BEGIN;"), "COMMIT;")
	args := pgx.NamedArgs{"tenant": tenant, "user": user, "thread": thread, "assistant": assistant, "class": uuid.New(), "file": uuid.New(), "conversation": uuid.New(), "message": uuid.New()}
	for _, q := range []string{
		`INSERT INTO tutorhub.classes(id,tenant_id,owner_user_id,code,title,timezone,status)
		  VALUES(@class,@tenant,@user,'LAVIE','Lớp','UTC','active')`,
		`INSERT INTO tutorhub.content_files(id,tenant_id,class_id,creator_user_id,client_request_id,request_fingerprint,
		  object_key,display_name,declared_media_type,expected_size_bytes,expected_checksum_sha256,upload_expires_at)
		  VALUES(@file,@tenant,@class,@user,gen_random_uuid(),decode(repeat('00',32),'hex'),
		  'tenants/' || @tenant::uuid || '/files/' || @file::uuid || '/original','a.pdf','application/pdf',1,decode(repeat('00',32),'hex'),now()+interval '1 day')`,
		`INSERT INTO tutorhub.conversations(id,tenant_id,kind,class_id,created_by_user_id)
		  VALUES(@conversation,@tenant,'class',@class,@user)`,
		`INSERT INTO tutorhub.messages(id,tenant_id,conversation_id,author_user_id,client_message_id,sequence,request_fingerprint,content)
		  VALUES(@message,@tenant,@conversation,@user,gen_random_uuid(),1,decode(repeat('00',32),'hex'),'A')`,
	} {
		if _, err := tx.Exec(ctx, q, args); err != nil {
			t.Fatal(err)
		}
	}
	for _, tc := range []struct{ name, setup string }{
		{"bound thread", `UPDATE tutorhub.lavie_threads SET class_id=@class WHERE id=@thread`},
		{"policy", `INSERT INTO tutorhub.lavie_class_policies(tenant_id,class_id,updated_by_user_id) VALUES(@tenant,@class,@user)`},
		{"page", `INSERT INTO tutorhub.lavie_class_document_pages(tenant_id,class_id,file_id,page_number,storage_version_id,content,indexed_by_user_id) VALUES(@tenant,@class,@file,1,'1','A',@user)`},
		{"citation", `INSERT INTO tutorhub.lavie_message_citations(tenant_id,owner_user_id,thread_id,message_id,class_id,file_id,page_number) VALUES(@tenant,@user,@thread,@assistant,@class,@file,1)`},
		{"embed", `INSERT INTO tutorhub.message_embeds(tenant_id,conversation_id,message_id,kind) VALUES(@tenant,@conversation,@message,'lavie_share')`},
		{"snapshot", `INSERT INTO tutorhub.lavie_message_shares(tenant_id,conversation_id,message_id,shared_by_user_id,share_kind,title,mode,question_text,answer_text) VALUES(@tenant,@conversation,@message,@user,'turn','A','tutor','Q','A')`},
	} {
		t.Run("restrict "+tc.name, func(t *testing.T) {
			sp, err := tx.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer sp.Rollback(ctx)
			if _, err := sp.Exec(ctx, tc.setup, args); err != nil {
				t.Fatal(err)
			}
			_, err = sp.Exec(ctx, down)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.Code != "23001" {
				t.Fatalf("expected restrict_violation, got %v", err)
			}
		})
	}
}
