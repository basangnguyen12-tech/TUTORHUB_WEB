package conversation

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-04 (ADR-0048 v2 §5) unit coverage: migration 000064, identity-
// free cursors, batch validation and dedupe, the actor rate limit, JSON
// shapes, the hidden reply state and source guards (no shared watermark,
// no audit/outbox, no logging, every read path drops hidden messages).

type fakeMarksRepository struct {
	updateInput   UpdateViewerMarksInput
	updateResult  viewerMarksResult
	updateCalls   int
	starredInput  ListStarredMessagesInput
	starredCursor *starredCursor
	starredResult starredListResult
	starredCalls  int
	err           error
}

func (repository *fakeRepository) UpdateViewerMarks(
	_ context.Context, _ AccessContext, _ uuid.UUID, input UpdateViewerMarksInput,
) (viewerMarksResult, error) {
	repository.marks.updateCalls++
	repository.marks.updateInput = input
	return repository.marks.updateResult, repository.marks.err
}

func (repository *fakeRepository) ListStarredMessages(
	_ context.Context, _ AccessContext, _ uuid.UUID, input ListStarredMessagesInput, cursor *starredCursor,
) (starredListResult, error) {
	repository.marks.starredCalls++
	repository.marks.starredInput = input
	repository.marks.starredCursor = cursor
	return repository.marks.starredResult, repository.marks.err
}

func TestMessageUserMarksMigrationCreatesExactTableAndRefusingRollback(t *testing.T) {
	t.Parallel()
	up := readMigration(t, "000064_message_user_marks.up.sql")
	normalized := strings.Join(strings.Fields(up), " ")
	for _, required := range []string{
		"CREATE TABLE tutorhub.message_user_marks",
		"tenant_id uuid NOT NULL", "user_id uuid NOT NULL",
		"conversation_id uuid NOT NULL", "message_id uuid NOT NULL",
		"starred boolean NOT NULL DEFAULT false", "starred_at timestamptz,",
		"hidden boolean NOT NULL DEFAULT false", "hidden_at timestamptz,",
		"created_at timestamptz NOT NULL", "updated_at timestamptz NOT NULL",
		"CONSTRAINT message_user_marks_pk PRIMARY KEY (tenant_id, user_id, message_id)",
		"CONSTRAINT message_user_marks_message_fk FOREIGN KEY (tenant_id, conversation_id, message_id) REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE",
		"CONSTRAINT message_user_marks_member_fk FOREIGN KEY (tenant_id, user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)",
		"CONSTRAINT message_user_marks_starred_valid CHECK ( (starred AND starred_at IS NOT NULL) OR (NOT starred AND starred_at IS NULL) )",
		"CONSTRAINT message_user_marks_hidden_valid CHECK ( (hidden AND hidden_at IS NOT NULL) OR (NOT hidden AND hidden_at IS NULL) )",
		"CONSTRAINT message_user_marks_exclusive_hidden CHECK (NOT (hidden AND starred))",
		"CONSTRAINT message_user_marks_time_order CHECK (created_at <= updated_at)",
		"CREATE INDEX message_user_marks_sync_idx ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, updated_at, message_id)",
		"CREATE INDEX message_user_marks_starred_idx ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, starred_at DESC, message_id DESC) WHERE starred",
		"CREATE INDEX message_user_marks_hidden_idx ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, message_id) WHERE hidden",
		"REVOKE ALL ON TABLE tutorhub.message_user_marks FROM PUBLIC",
	} {
		if !strings.Contains(normalized, required) {
			t.Fatalf("000064 up migration is missing %q", required)
		}
	}
	upper := strings.ToUpper(up)
	for _, forbidden := range []string{
		"GRANT ", "TUTORHUB_RUNTIME", "TRUNCATE", "DELETE FROM", "AUDIT_EVENTS", "OUTBOX_EVENTS",
		"CREATE FUNCTION", "ACTIVITY_SEQ", "CHANGE_SEQ",
	} {
		if strings.Contains(upper, forbidden) {
			t.Fatalf("000064 up migration must not contain %q", forbidden)
		}
	}

	down := strings.Join(strings.Fields(readMigration(t, "000064_message_user_marks.down.sql")), " ")
	for _, required := range []string{
		"LOCK TABLE tutorhub.message_user_marks IN SHARE ROW EXCLUSIVE MODE",
		"IF EXISTS (SELECT 1 FROM tutorhub.message_user_marks WHERE starred OR hidden) THEN",
		"USING ERRCODE = 'restrict_violation'",
		"DROP TABLE tutorhub.message_user_marks",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("000064 down migration is missing %q", required)
		}
	}
	guard := strings.Index(down, "RAISE EXCEPTION")
	drop := strings.Index(down, "DROP TABLE tutorhub.message_user_marks")
	if guard < 0 || drop < guard {
		t.Fatal("rollback must refuse while marks exist before dropping the table")
	}
	if strings.Contains(strings.ToUpper(down), "DELETE FROM") || strings.Contains(down, "GRANT ") {
		t.Fatal("rollback must not delete marks or grant privileges")
	}
}

func TestMarksCursorsAreScopedOpaqueAndIdentityFree(t *testing.T) {
	t.Parallel()
	tenantID, conversationID, messageID := uuid.New(), uuid.New(), uuid.New()
	actorID := uuid.New()
	updated := time.Date(2026, 11, 29, 8, 0, 0, 123456000, time.UTC)

	zero, err := encodeMarksCursor(tenantID, conversationID, marksPosition{})
	if err != nil || !strings.HasPrefix(zero, marksCursorPrefix) {
		t.Fatalf("zero cursor=%q err=%v", zero, err)
	}
	position, present, err := decodeMarksCursor(tenantID, conversationID, zero)
	if err != nil || !present || !position.zero() {
		t.Fatalf("zero position=%+v present=%v err=%v", position, present, err)
	}
	cursor, err := encodeMarksCursor(tenantID, conversationID, marksPositionAt(updated, messageID))
	if err != nil {
		t.Fatal(err)
	}
	if len(cursor) > maximumMarksCursorLength || strings.Contains(cursor, actorID.String()) {
		t.Fatalf("cursor too long or carries a user id: %q", cursor)
	}
	position, present, err = decodeMarksCursor(tenantID, conversationID, " "+cursor+" ")
	if err != nil || !present || !position.time().Equal(updated) || position.MessageID != messageID {
		t.Fatalf("decoded=%+v present=%v err=%v", position, present, err)
	}
	if _, present, err := decodeMarksCursor(tenantID, conversationID, ""); err != nil || present {
		t.Fatalf("absent cursor present=%v err=%v", present, err)
	}
	for name, value := range map[string]string{
		"other conversation": func() string {
			value, _ := encodeMarksCursor(tenantID, uuid.New(), marksPositionAt(updated, messageID))
			return value
		}(),
		"other tenant": func() string {
			value, _ := encodeMarksCursor(uuid.New(), conversationID, marksPositionAt(updated, messageID))
			return value
		}(),
		"starred prefix": strings.Replace(cursor, marksCursorPrefix, starredCursorPrefix, 1),
		"garbage":        marksCursorPrefix + "!!!",
		"too long":       marksCursorPrefix + strings.Repeat("a", maximumMarksCursorLength),
	} {
		if _, _, err := decodeMarksCursor(tenantID, conversationID, value); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("%s cursor err=%v", name, err)
		}
	}
	if _, err := encodeMarksCursor(tenantID, conversationID, marksPosition{UpdatedAt: 1}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("half-zero position err=%v", err)
	}

	stars, err := encodeStarredCursor(tenantID, conversationID, starredCursor{
		StarredAt: updated.UnixMicro(), MessageID: messageID,
	})
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := decodeStarredCursor(tenantID, conversationID, stars)
	if err != nil || decoded == nil || decoded.StarredAt != updated.UnixMicro() || decoded.MessageID != messageID {
		t.Fatalf("starred cursor=%+v err=%v", decoded, err)
	}
	if decoded, err := decodeStarredCursor(tenantID, conversationID, ""); err != nil || decoded != nil {
		t.Fatalf("absent starred cursor=%+v err=%v", decoded, err)
	}
	if _, err := decodeStarredCursor(tenantID, uuid.New(), stars); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("foreign starred cursor err=%v", err)
	}
	if _, err := decodeStarredCursor(tenantID, conversationID, cursor); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("marks cursor used as starred cursor err=%v", err)
	}
}

func TestViewerMarksServiceValidatesBatchBeforeTheRepository(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	access := testAccess(uuid.New())
	conversationID := uuid.New()
	yes, no := true, false
	one := uuid.New()
	tooMany := make([]uuid.UUID, maximumViewerMarkBatch+1)
	for index := range tooMany {
		tooMany[index] = uuid.New()
	}
	for name, input := range map[string]UpdateViewerMarksInput{
		"empty":          {Starred: &yes},
		"too many":       {MessageIDs: tooMany, Hidden: &yes},
		"no flag":        {MessageIDs: []uuid.UUID{one}},
		"star and hide":  {MessageIDs: []uuid.UUID{one}, Starred: &yes, Hidden: &yes},
		"nil message id": {MessageIDs: []uuid.UUID{uuid.Nil}, Hidden: &yes},
	} {
		_, err := service.UpdateViewerMarks(ctx, access, conversationID, input)
		want := ErrInvalidInput
		if name == "nil message id" {
			want = ErrMessageNotFound
		}
		if !errors.Is(err, want) {
			t.Fatalf("%s err=%v, want %v", name, err, want)
		}
	}
	if _, err := service.UpdateViewerMarks(ctx, access, uuid.Nil, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{one}, Hidden: &yes,
	}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("nil conversation err=%v", err)
	}
	if _, err := service.UpdateViewerMarks(ctx, AccessContext{}, conversationID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{one}, Hidden: &yes,
	}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	if repository.marks.updateCalls != 0 {
		t.Fatalf("invalid batches reached the repository %d times", repository.marks.updateCalls)
	}

	// Unstar plus hide-false (Undo) is allowed; duplicates collapse in order.
	two := uuid.New()
	starredAt := time.Date(2026, 11, 29, 8, 0, 0, 0, time.UTC)
	repository.marks.updateResult = viewerMarksResult{
		Items: []ViewerMessageMark{
			{MessageID: two, Starred: true, StarredAt: &starredAt},
			{MessageID: one, Starred: true, StarredAt: &starredAt},
		},
		Position: marksPositionAt(starredAt, two),
	}
	update, err := service.UpdateViewerMarks(ctx, access, conversationID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{two, one, two}, Starred: &yes, Hidden: &no,
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := repository.marks.updateInput.MessageIDs; len(got) != 2 || got[0] != two || got[1] != one {
		t.Fatalf("deduped ids=%v", got)
	}
	position, present, err := decodeMarksCursor(access.TenantID, conversationID, update.MarksCursor)
	if err != nil || !present || position.MessageID != two || len(update.Items) != 2 {
		t.Fatalf("update=%+v position=%+v err=%v", update, position, err)
	}
	repository.marks.err = ErrMessageDeleted
	if _, err := service.UpdateViewerMarks(ctx, access, conversationID, UpdateViewerMarksInput{
		MessageIDs: []uuid.UUID{one}, Starred: &yes,
	}); !errors.Is(err, ErrMessageDeleted) {
		t.Fatalf("repository error err=%v", err)
	}
}

func TestViewerMarksRateLimitIsPerActor(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 11, 29, 8, 0, 0, 0, time.UTC)
	service.viewerMarks.now = func() time.Time { return now }
	if service.viewerMarks.limit != viewerMarkRateLimit || service.viewerMarks.window != time.Minute {
		t.Fatalf("limiter=%d/%s", service.viewerMarks.limit, service.viewerMarks.window)
	}
	access := testAccess(uuid.New())
	hide := true
	input := UpdateViewerMarksInput{MessageIDs: []uuid.UUID{uuid.New()}, Hidden: &hide}
	for range viewerMarkRateLimit {
		if _, err := service.UpdateViewerMarks(context.Background(), access, uuid.New(), input); err != nil {
			t.Fatal(err)
		}
	}
	_, err = service.UpdateViewerMarks(context.Background(), access, uuid.New(), input)
	var quota *featurecontrol.QuotaExceededError
	if !errors.As(err, &quota) || quota.Quota != actorViewerMarkRateQuota || quota.RetryAfter < time.Second {
		t.Fatalf("over the limit err=%v quota=%+v", err, quota)
	}
	if repository.marks.updateCalls != viewerMarkRateLimit {
		t.Fatalf("repository calls=%d", repository.marks.updateCalls)
	}
}

func TestStarredListServicePagesWithIdentityFreeCursor(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	access := testAccess(uuid.New())
	conversationID := uuid.New()
	for _, input := range []ListStarredMessagesInput{
		{Limit: -1}, {Limit: maximumStarredListLimit + 1}, {Cursor: "thstarsv1_bad"},
	} {
		if _, err := service.ListStarredMessages(ctx, access, conversationID, input); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("input %+v err=%v", input, err)
		}
	}
	starredAt := time.Date(2026, 11, 29, 8, 0, 0, 0, time.UTC)
	last := uuid.New()
	repository.marks.starredResult = starredListResult{
		Items:   []StarredMessage{{MessageID: uuid.New(), StarredAt: starredAt.Add(time.Minute)}, {MessageID: last, StarredAt: starredAt}},
		HasMore: true,
	}
	page, err := service.ListStarredMessages(ctx, access, conversationID, ListStarredMessagesInput{})
	if err != nil || repository.marks.starredInput.Limit != defaultStarredListLimit || repository.marks.starredCursor != nil {
		t.Fatalf("page=%+v input=%+v err=%v", page, repository.marks.starredInput, err)
	}
	cursor, err := decodeStarredCursor(access.TenantID, conversationID, page.NextCursor)
	if err != nil || cursor.MessageID != last || cursor.StarredAt != starredAt.UnixMicro() ||
		strings.Contains(page.NextCursor, access.ActorID.String()) {
		t.Fatalf("next cursor=%+v err=%v", cursor, err)
	}
	if _, err := service.ListStarredMessages(ctx, access, conversationID, ListStarredMessagesInput{
		Cursor: page.NextCursor,
	}); err != nil || repository.marks.starredCursor == nil || repository.marks.starredCursor.MessageID != last {
		t.Fatalf("second page cursor=%+v err=%v", repository.marks.starredCursor, err)
	}
	repository.marks.starredResult = starredListResult{}
	if empty, err := service.ListStarredMessages(ctx, access, conversationID, ListStarredMessagesInput{}); err != nil ||
		empty.Items == nil || empty.NextCursor != "" {
		t.Fatalf("empty page=%+v err=%v", empty, err)
	}
}

func TestChangesAndPagesCarryTheViewerMarksCursor(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	access := testAccess(uuid.New())
	conversationID := uuid.New()
	updated := time.Date(2026, 11, 29, 9, 0, 0, 0, time.UTC)
	marked := uuid.New()

	// Without marks_after the repository gets no position and the page
	// names the current one.
	repository.changesPage = ChangesPage{ActivitySeq: 4, marksPosition: marksPositionAt(updated, marked)}
	page, err := service.ListChanges(ctx, access, conversationID, ChangesInput{AfterSeq: 4})
	if err != nil || repository.changesInput.marksAfter != nil {
		t.Fatalf("changes err=%v marksAfter=%+v", err, repository.changesInput.marksAfter)
	}
	position, _, err := decodeMarksCursor(access.TenantID, conversationID, page.MarksCursor)
	if err != nil || position.MessageID != marked {
		t.Fatalf("marks cursor=%q position=%+v err=%v", page.MarksCursor, position, err)
	}
	if _, err := service.ListChanges(ctx, access, conversationID, ChangesInput{
		AfterSeq: 4, MarksAfter: "thmarksv1_x",
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("malformed marks_after err=%v", err)
	}
	foreign, err := encodeMarksCursor(access.TenantID, uuid.New(), marksPosition{})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.ListChanges(ctx, access, conversationID, ChangesInput{
		AfterSeq: 4, MarksAfter: foreign,
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("foreign marks_after err=%v", err)
	}
	if _, err := service.ListChanges(ctx, access, conversationID, ChangesInput{
		AfterSeq: 4, MarksAfter: page.MarksCursor,
	}); err != nil || repository.changesInput.marksAfter == nil ||
		repository.changesInput.marksAfter.MessageID != marked {
		t.Fatalf("marks_after err=%v decoded=%+v", err, repository.changesInput.marksAfter)
	}

	repository.messagePage = messageRepositoryPage{MarksPosition: marksPositionAt(updated, marked)}
	messages, err := service.ListMessages(ctx, access, conversationID, MessageListInput{})
	if err != nil {
		t.Fatal(err)
	}
	if position, _, err := decodeMarksCursor(access.TenantID, conversationID, messages.MarksCursor); err != nil ||
		position.MessageID != marked {
		t.Fatalf("message page marks cursor=%q err=%v", messages.MarksCursor, err)
	}
}

func TestViewerMarksJSONShapes(t *testing.T) {
	t.Parallel()
	starredAt := time.Date(2026, 11, 29, 8, 0, 0, 0, time.UTC)
	hiddenMark, err := json.Marshal(ViewerMessageMark{MessageID: uuid.New(), Hidden: true})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(hiddenMark), "starred_at") ||
		!strings.Contains(string(hiddenMark), `"hidden":true`) || !strings.Contains(string(hiddenMark), `"starred":false`) {
		t.Fatalf("hidden mark json=%s", hiddenMark)
	}
	content := "Bài 3"
	message, err := json.Marshal(Message{
		ID: uuid.New(), State: MessageStateActive, Content: &content,
		ViewerMarks: &MessageViewerMarks{Starred: true, StarredAt: starredAt},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(message), `"viewer_marks":{"starred":true,"starred_at":"2026-11-29T08:00:00Z"}`) {
		t.Fatalf("starred message json=%s", message)
	}
	plain, err := json.Marshal(Message{ID: uuid.New(), State: MessageStateActive, Content: &content})
	if err != nil || strings.Contains(string(plain), "viewer_marks") {
		t.Fatalf("unstarred message json=%s err=%v", plain, err)
	}
	reference, err := json.Marshal(MessageReplyReference{MessageID: uuid.New(), State: ReplyReferenceHidden})
	if err != nil {
		t.Fatal(err)
	}
	for _, forbidden := range []string{"author", "excerpt", "kind", "attachment_count"} {
		if strings.Contains(string(reference), forbidden) {
			t.Fatalf("hidden reply reference leaks %q: %s", forbidden, reference)
		}
	}
	if !strings.Contains(string(reference), `"state":"hidden"`) {
		t.Fatalf("hidden reply reference json=%s", reference)
	}
	delta, err := json.Marshal(ChangesPage{
		ActivitySeq: 4, PollAfterMS: 4000, MarksCursor: "thmarksv1_x",
		ViewerMarks: []ViewerMessageMark{{MessageID: uuid.New(), Starred: true, StarredAt: &starredAt}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(delta), `"viewer_marks":[{`) || !strings.Contains(string(delta), `"marks_cursor":"thmarksv1_x"`) {
		t.Fatalf("delta json=%s", delta)
	}
	update, err := json.Marshal(ViewerMarksUpdate{Items: []ViewerMessageMark{}, MarksCursor: "thmarksv1_x"})
	if err != nil || string(update) != `{"items":[],"marks_cursor":"thmarksv1_x"}` {
		t.Fatalf("update json=%s err=%v", update, err)
	}
}

func TestViewerMarksSourceGuards(t *testing.T) {
	t.Parallel()
	marks := readP408RepositorySource(t, "postgres_marks_repository.go")
	for _, forbidden := range []string{
		"activity_seq", "change_seq", "advanceConversationActivity", "markMessageChanged",
		"UPDATE tutorhub.messages", "UPDATE tutorhub.conversations", "tutorhub.message_receipts",
		"audit.", "outbox.", "audit_events", "outbox_events", "slog.", "log.Print", "logger", "DELETE FROM",
		"FOR UPDATE",
	} {
		if strings.Contains(marks, forbidden) {
			t.Fatalf("marks repository must not contain %q", forbidden)
		}
	}
	for _, required := range []string{
		"authorizeConversationRead",
		"featurecontrol.FeatureConversations",
		"pg_advisory_xact_lock(hashtextextended($1, 0))",
		"clock_timestamp()",
		"ON CONFLICT (tenant_id, user_id, message_id) DO UPDATE SET",
		"ORDER BY mark.starred_at DESC, mark.message_id DESC",
		"AND NOT mark.hidden",
		"AND message.state = 'active'",
		"(updated_at, message_id) > ($4::timestamptz, $5::uuid)",
		"safeMessageStoreError",
	} {
		if !strings.Contains(marks, required) {
			t.Fatalf("marks repository is missing %q", required)
		}
	}
	lock := strings.Index(marks, "pg_advisory_xact_lock")
	clock := strings.Index(marks, "clock_timestamp()")
	upsert := strings.Index(marks, "INSERT INTO tutorhub.message_user_marks")
	if lock < 0 || clock < lock || upsert < clock {
		t.Fatal("marks must lock the viewer before reading the clock and writing")
	}
	for name, required := range map[string][]string{
		"postgres_message_repository.go": {`notHiddenByViewer("message", "$5")`, "loadViewerMarksPosition"},
		"postgres_sync_repository.go": {
			`notHiddenByViewer("message", "$3")`, `notHiddenByViewer("message", "$4")`,
			`notHiddenByViewer("message", "$5")`, `notHiddenByViewer("message", "$6")`,
			"ReplyReferenceHidden", "viewer_mark.hidden", "loadViewerMarkChanges", "loadMessageViewerMarks",
		},
		"postgres_pin_repository.go":  {`notHiddenByViewer("message", "$5")`},
		"postgres_poll_repository.go": {`notHiddenByViewer("message", "$5")`},
		"postgres_repository.go":      {"applyLastMessages(queryContext, transaction, access, items)", "viewer_mark.hidden"},
	} {
		source := readP408RepositorySource(t, name)
		for _, fragment := range required {
			if !strings.Contains(source, fragment) {
				t.Fatalf("%s is missing the hidden-message filter %q", name, fragment)
			}
		}
	}
	if probe := notHiddenByViewer("message", "$9"); !strings.Contains(probe, "viewer_mark.user_id = $9") ||
		!strings.Contains(probe, "viewer_mark.message_id = message.id") || !strings.Contains(probe, "viewer_mark.hidden") {
		t.Fatalf("hidden probe=%s", probe)
	}
}
