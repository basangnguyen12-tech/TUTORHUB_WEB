//go:build integration

package conversation

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/tutorhub-v2/core-api/internal/platform/migrationrunner"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// MSG-NICKNAME-01 (ADR-0054, migration 000074) against PostgreSQL:
// viewer-private direct nicknames, cross-viewer/cross-tenant isolation,
// direct-only 409 enforcement, zero audit/outbox/activity_seq side-effects,
// NULL clearing without DELETE, shape constraints, and exact runtime ACL.
func TestPostgresConversationNicknamesAndRuntimeBoundary(t *testing.T) {
	migrationURL := requireConversationEnvironment(t, "DATABASE_MIGRATION_URL")
	requireP408WritableIntegrationDatabase(t, migrationURL)
	poolURL := requireConversationEnvironment(t, "DATABASE_POOL_URL")
	ctx, cancel := context.WithTimeout(context.Background(), 180*time.Second)
	defer cancel()
	if err := migrationrunner.Up(ctx, migrationURL); err != nil {
		t.Fatalf("apply nickname migrations: %v", err)
	}
	migrationPool := openConversationPool(t, ctx, migrationURL)
	defer migrationPool.Close()
	apiPool := openConversationPool(t, ctx, poolURL)
	defer apiPool.Close()

	fixture := seedConversationFixture(t, ctx, migrationPool)
	service := newComposerIntegrationService(t, apiPool, false)
	owner := integrationAccess(fixture.tenantID, fixture.ownerID, policy.OrganizationRoleTeacher)
	student := integrationAccess(fixture.tenantID, fixture.studentID, policy.OrganizationRoleStudent)
	outsider := integrationAccess(fixture.tenantID, fixture.thirdID, policy.OrganizationRoleStudent)
	foreign := integrationAccess(fixture.foreignTenantID, fixture.foreignOwnerID, policy.OrganizationRoleTeacher)

	directResult, err := service.CreateDirect(ctx, owner, fixture.studentEmail)
	if err != nil {
		t.Fatalf("create direct conversation: %v", err)
	}
	direct := directResult.Conversation
	classResult, err := service.CreateClass(ctx, owner, fixture.classID)
	if err != nil {
		t.Fatalf("create class conversation: %v", err)
	}
	class := classResult.Conversation

	var auditBefore, outboxBefore int
	var activityBefore int64
	if err := migrationPool.QueryRow(ctx, `
SELECT
    (SELECT count(*) FROM tutorhub.audit_events WHERE tenant_id = $1),
    (SELECT count(*) FROM tutorhub.outbox_events WHERE tenant_id = $1),
    (SELECT activity_seq FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2)`,
		fixture.tenantID, direct.ID,
	).Scan(&auditBefore, &outboxBefore, &activityBefore); err != nil {
		t.Fatalf("snapshot pre-nickname counters: %v", err)
	}

	// Set owner's private nickname ("Minh Anh (Toán 9A)").
	label := "  Minh Anh (Toán 9A)  "
	updated, err := service.UpdateNickname(ctx, owner, direct.ID, NicknameInput{Nickname: &label})
	if err != nil {
		t.Fatalf("set owner nickname: %v", err)
	}
	if updated.ViewerNickname == nil || *updated.ViewerNickname != "Minh Anh (Toán 9A)" {
		t.Fatalf("owner updated viewer_nickname=%v", updated.ViewerNickname)
	}

	// Owner Get + List see the nickname; peer student Get + List never learn it exists.
	ownerGet, err := service.Get(ctx, owner, direct.ID, GetInput{})
	if err != nil || ownerGet.ViewerNickname == nil || *ownerGet.ViewerNickname != "Minh Anh (Toán 9A)" {
		t.Fatalf("owner Get viewer_nickname=%v err=%v", ownerGet.ViewerNickname, err)
	}
	ownerList, err := service.List(ctx, owner, ListInput{})
	if err != nil {
		t.Fatalf("owner List: %v", err)
	}
	foundOwnerDirect := false
	for _, item := range ownerList.Items {
		if item.ID == direct.ID {
			foundOwnerDirect = true
			if item.ViewerNickname == nil || *item.ViewerNickname != "Minh Anh (Toán 9A)" {
				t.Fatalf("owner List item viewer_nickname=%v", item.ViewerNickname)
			}
		}
	}
	if !foundOwnerDirect {
		t.Fatal("owner List missing direct conversation")
	}

	studentGet, err := service.Get(ctx, student, direct.ID, GetInput{})
	if err != nil || studentGet.ViewerNickname != nil {
		t.Fatalf("student Get leaked viewer_nickname=%v err=%v", studentGet.ViewerNickname, err)
	}
	studentList, err := service.List(ctx, student, ListInput{})
	if err != nil {
		t.Fatalf("student List: %v", err)
	}
	for _, item := range studentList.Items {
		if item.ViewerNickname != nil {
			t.Fatalf("student List leaked viewer_nickname=%v on %s", item.ViewerNickname, item.ID)
		}
	}

	// Student can set an independent nickname on the same conversation.
	studentLabel := "Thầy Chủ Nhiệm"
	studentUpdated, err := service.UpdateNickname(ctx, student, direct.ID, NicknameInput{Nickname: &studentLabel})
	if err != nil || studentUpdated.ViewerNickname == nil || *studentUpdated.ViewerNickname != studentLabel {
		t.Fatalf("student set nickname=%v err=%v", studentUpdated.ViewerNickname, err)
	}
	ownerAgain, err := service.Get(ctx, owner, direct.ID, GetInput{})
	if err != nil || ownerAgain.ViewerNickname == nil || *ownerAgain.ViewerNickname != "Minh Anh (Toán 9A)" {
		t.Fatalf("owner nickname overwritten=%v err=%v", ownerAgain.ViewerNickname, err)
	}

	// Class conversations, non-members, and foreign tenants are rejected cleanly.
	if _, err := service.UpdateNickname(ctx, owner, class.ID, NicknameInput{Nickname: &studentLabel}); !errors.Is(err, ErrNicknameDirectOnly) {
		t.Fatalf("class conversation nickname err=%v, want ErrNicknameDirectOnly", err)
	}
	if _, err := service.UpdateNickname(ctx, outsider, direct.ID, NicknameInput{Nickname: &studentLabel}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("outsider nickname err=%v, want ErrNotFound", err)
	}
	if _, err := service.UpdateNickname(ctx, foreign, direct.ID, NicknameInput{Nickname: &studentLabel}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("foreign nickname err=%v, want ErrNotFound", err)
	}

	// Clearing sets nickname = NULL without deleting rows, touching audit/outbox, or advancing activity_seq.
	cleared, err := service.UpdateNickname(ctx, owner, direct.ID, NicknameInput{Nickname: nil})
	if err != nil || cleared.ViewerNickname != nil {
		t.Fatalf("clear owner nickname=%v err=%v", cleared.ViewerNickname, err)
	}
	_, err = service.UpdateNickname(ctx, student, direct.ID, NicknameInput{Nickname: nil})
	if err != nil {
		t.Fatalf("clear student nickname: %v", err)
	}

	var auditAfter, outboxAfter, nullRows int
	var activityAfter int64
	if err := migrationPool.QueryRow(ctx, `
SELECT
    (SELECT count(*) FROM tutorhub.audit_events WHERE tenant_id = $1),
    (SELECT count(*) FROM tutorhub.outbox_events WHERE tenant_id = $1),
    (SELECT activity_seq FROM tutorhub.conversations WHERE tenant_id = $1 AND id = $2),
    (SELECT count(*) FROM tutorhub.conversation_nicknames WHERE tenant_id = $1 AND conversation_id = $2 AND nickname IS NULL)`,
		fixture.tenantID, direct.ID,
	).Scan(&auditAfter, &outboxAfter, &activityAfter, &nullRows); err != nil {
		t.Fatalf("snapshot post-nickname counters: %v", err)
	}
	if auditAfter != auditBefore || outboxAfter != outboxBefore || activityAfter != activityBefore || nullRows != 2 {
		t.Fatalf(
			"side-effect invariant violated: audit %d->%d outbox %d->%d activity %d->%d nullRows=%d",
			auditBefore, auditAfter, outboxBefore, outboxAfter, activityBefore, activityAfter, nullRows,
		)
	}

	assertNicknameRuntimeRoleBoundary(t, ctx, migrationURL, fixture.tenantID, direct.ID, fixture.ownerID)
}

func assertNicknameRuntimeRoleBoundary(
	t *testing.T,
	ctx context.Context,
	migrationURL string,
	tenantID, conversationID, userID uuid.UUID,
) {
	t.Helper()
	aclURL := strings.TrimSpace(os.Getenv("DATABASE_CONVERSATION_ACL_TEST_URL"))
	if aclURL == "" {
		t.Log("DATABASE_CONVERSATION_ACL_TEST_URL is not configured; skipping runtime nickname ACL probe")
		return
	}
	if strings.EqualFold(strings.TrimSpace(os.Getenv("CONVERSATION_ACL_TEST_BOOTSTRAP")), "true") {
		if !strings.EqualFold(strings.TrimSpace(os.Getenv("CI")), "true") {
			t.Fatal("conversation ACL test bootstrap is restricted to CI")
		}
		requireConversationACLBootstrapDatabase(t, migrationURL)
		migrationPool := openConversationPool(t, ctx, migrationURL)
		provisionConversationACLTestRole(t, ctx, migrationPool)
		migrationPool.Close()
	}
	aclPool := openConversationPool(t, ctx, aclURL)
	defer aclPool.Close()

	// Allowed: runtime role can UPDATE (nickname, updated_at) and SELECT.
	tx, err := aclPool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin allowed runtime nickname tx: %v", err)
	}
	if _, err := tx.Exec(ctx, `
UPDATE tutorhub.conversation_nicknames
SET nickname = 'Runtime Allowed', updated_at = clock_timestamp()
WHERE tenant_id = $1 AND conversation_id = $2 AND user_id = $3`,
		tenantID, conversationID, userID,
	); err != nil {
		_ = tx.Rollback(context.Background())
		t.Fatalf("runtime role could not update (nickname, updated_at): %v", err)
	}
	_ = tx.Rollback(context.Background())

	// Denied: runtime role cannot DELETE or mutate identity columns.
	for _, statement := range []string{
		`DELETE FROM tutorhub.conversation_nicknames WHERE tenant_id = $1`,
		`UPDATE tutorhub.conversation_nicknames SET user_id = user_id WHERE tenant_id = $1`,
		`UPDATE tutorhub.conversation_nicknames SET conversation_id = conversation_id WHERE tenant_id = $1`,
	} {
		deniedTx, err := aclPool.Begin(ctx)
		if err != nil {
			t.Fatalf("begin denied runtime nickname tx: %v", err)
		}
		_, err = deniedTx.Exec(ctx, statement, tenantID)
		_ = deniedTx.Rollback(context.Background())
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "42501" {
			t.Fatalf("runtime role was not denied %q: %v", statement, err)
		}
	}
}
