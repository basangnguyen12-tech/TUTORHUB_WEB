package conversation

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// MSG-SYNC-01 (ADR-0048 v2 §2) unit coverage: migration 000061, the reply
// fingerprint domain, service validation, JSON shapes and source guards.

func TestMessageSyncMigrationAddsReplyModerationAndWatermark(t *testing.T) {
	t.Parallel()
	up := readMigration(t, "000061_message_reply_moderation_and_sync.up.sql")
	normalized := strings.Join(strings.Fields(up), " ")
	for _, required := range []string{
		"ADD COLUMN reply_to_message_id uuid",
		"ADD COLUMN deletion_kind text",
		"ADD COLUMN deleted_by_user_id uuid",
		"ADD COLUMN change_seq bigint NOT NULL DEFAULT 0",
		"SET change_seq = sequence",
		"deletion_kind = CASE WHEN state = 'deleted' THEN 'recalled' END",
		"deleted_by_user_id = CASE WHEN state = 'deleted' THEN author_user_id END",
		"ADD CONSTRAINT messages_reply_to_fk FOREIGN KEY (tenant_id, conversation_id, reply_to_message_id) REFERENCES tutorhub.messages (tenant_id, conversation_id, id)",
		"CHECK (reply_to_message_id IS NULL OR reply_to_message_id <> id)",
		"ADD CONSTRAINT messages_deleted_by_membership_fk FOREIGN KEY (tenant_id, deleted_by_user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)",
		"(state = 'active' AND deletion_kind IS NULL AND deleted_by_user_id IS NULL)",
		"deletion_kind IN ('recalled', 'moderated')",
		"AND deleted_by_user_id IS NOT NULL",
		"(deletion_kind <> 'recalled' OR deleted_by_user_id = author_user_id)",
		"CHECK (change_seq >= 0)",
		"VALIDATE CONSTRAINT messages_reply_to_fk",
		"VALIDATE CONSTRAINT messages_deleted_by_membership_fk",
		"CREATE INDEX messages_change_seq_idx ON tutorhub.messages (tenant_id, conversation_id, change_seq) WHERE change_seq > 0",
		"CREATE INDEX messages_reply_to_idx ON tutorhub.messages (tenant_id, conversation_id, reply_to_message_id) WHERE reply_to_message_id IS NOT NULL",
		"ADD COLUMN activity_seq bigint NOT NULL DEFAULT 0",
		"CHECK (activity_seq >= 0)",
		"SET activity_seq = COALESCE((",
		"REVOKE ALL ON tutorhub.messages FROM PUBLIC",
		"REVOKE ALL ON tutorhub.conversations FROM PUBLIC",
	} {
		if !strings.Contains(normalized, required) {
			t.Fatalf("000061 up migration is missing %q", required)
		}
	}
	upper := strings.ToUpper(up)
	for _, forbidden := range []string{
		"GRANT ", "DELETE FROM", "TRUNCATE", "AUDIT_EVENTS", "OUTBOX_EVENTS", "TUTORHUB_RUNTIME",
	} {
		if strings.Contains(upper, forbidden) {
			t.Fatalf("000061 up migration must not contain %q", forbidden)
		}
	}
	// The backfill must precede the constraint it would otherwise violate.
	backfill := strings.Index(normalized, "SET change_seq = sequence")
	constraint := strings.Index(normalized, "ADD CONSTRAINT messages_deletion_valid")
	if backfill < 0 || constraint < backfill {
		t.Fatal("historical tombstones must be backfilled before messages_deletion_valid")
	}

	down := strings.Join(strings.Fields(readMigration(t, "000061_message_reply_moderation_and_sync.down.sql")), " ")
	for _, required := range []string{
		"LOCK TABLE tutorhub.conversations, tutorhub.messages IN SHARE ROW EXCLUSIVE MODE",
		"WHERE reply_to_message_id IS NOT NULL OR deletion_kind = 'moderated'",
		"USING ERRCODE = 'restrict_violation'",
		"DROP CONSTRAINT conversations_activity_seq_nonnegative",
		"DROP COLUMN activity_seq",
		"DROP INDEX tutorhub.messages_reply_to_idx",
		"DROP INDEX tutorhub.messages_change_seq_idx",
		"DROP CONSTRAINT messages_change_seq_nonnegative",
		"DROP CONSTRAINT messages_deletion_valid",
		"DROP CONSTRAINT messages_deleted_by_membership_fk",
		"DROP CONSTRAINT messages_reply_to_not_self",
		"DROP CONSTRAINT messages_reply_to_fk",
		"DROP COLUMN change_seq",
		"DROP COLUMN deleted_by_user_id",
		"DROP COLUMN deletion_kind",
		"DROP COLUMN reply_to_message_id",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("000061 down migration is missing %q", required)
		}
	}
	guard := strings.Index(down, "RAISE EXCEPTION")
	firstDrop := strings.Index(down, "DROP ")
	constraints := strings.Index(down, "DROP CONSTRAINT messages_reply_to_fk")
	columns := strings.Index(down, "DROP COLUMN reply_to_message_id")
	if guard < 0 || firstDrop < guard || constraints > columns {
		t.Fatal("rollback must refuse before dropping, and drop constraints before columns")
	}
	if strings.Contains(strings.ToUpper(down), "DELETE FROM") || strings.Contains(down, "GRANT ") {
		t.Fatal("rollback must never delete messages or hardcode runtime grants")
	}
}

func TestSendFingerprintKeepsHistoryAndSeparatesReplyDomain(t *testing.T) {
	t.Parallel()
	attachment := uuid.MustParse("00000000-0000-4000-8000-000000000001")
	target := uuid.MustParse("6f0f5ab8-48c4-4b56-9a91-0f8d0a47e0e1")
	text := SendMessageInput{Content: "Xin chào"}
	if sendRequestFingerprint(text) != sha256.Sum256([]byte("Xin chào")) {
		t.Fatal("a text send without a reply must keep the historical fingerprint")
	}
	files := SendMessageInput{Content: "Bài", AttachmentIDs: []uuid.UUID{attachment}}
	if sendRequestFingerprint(files) != messageRequestFingerprint("Bài", files.AttachmentIDs) {
		t.Fatal("an attachment send without a reply must keep the historical fingerprint")
	}
	replied := text
	replied.ReplyToMessageID = &target
	want := append([]byte("Xin chào"), 0)
	want = append(want, "reply"...)
	want = append(want, 0)
	want = append(want, target[:]...)
	if sendRequestFingerprint(replied) != sha256.Sum256(want) {
		t.Fatal(`a reply must append \x00reply\x00 and the 16-byte target`)
	}
	other := uuid.New()
	otherReply := text
	otherReply.ReplyToMessageID = &other
	sticker := SendMessageInput{Embed: &MessageEmbedInput{Kind: EmbedKindSticker, StickerID: "noto:1f600"}}
	stickerReply := sticker
	stickerReply.ReplyToMessageID = &target
	fingerprints := map[[32]byte]string{}
	for name, input := range map[string]SendMessageInput{
		"text": text, "reply": replied, "other reply": otherReply,
		"sticker": sticker, "sticker reply": stickerReply, "files": files,
	} {
		value := sendRequestFingerprint(input)
		if previous, ok := fingerprints[value]; ok {
			t.Fatalf("%s and %s share a fingerprint", name, previous)
		}
		fingerprints[value] = name
	}
}

func TestServiceValidatesReplyChangesAndContextInputs(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatalf("create service: %v", err)
	}
	ctx := context.Background()
	access := testAccess(uuid.New())
	conversationID := uuid.New()

	nilTarget := uuid.Nil
	if _, err := service.SendMessage(ctx, access, conversationID, SendMessageInput{
		ClientMessageID: uuid.New(), Content: "Trả lời", ReplyToMessageID: &nilTarget,
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("nil reply target error=%v", err)
	}
	target := uuid.New()
	if _, err := service.SendMessage(ctx, access, conversationID, SendMessageInput{
		ClientMessageID: uuid.New(), Content: "  Trả lời  ", ReplyToMessageID: &target,
	}); err != nil {
		t.Fatalf("reply send: %v", err)
	}
	if repository.sendInput.ReplyToMessageID == nil || *repository.sendInput.ReplyToMessageID != target ||
		repository.sendInput.ReplyToMessageID == &target || repository.sendInput.Content != "Trả lời" {
		t.Fatalf("normalized reply input=%+v", repository.sendInput)
	}

	for _, input := range []ChangesInput{{AfterSeq: -1}, {Limit: -1}, {Limit: maximumChangesLimit + 1}} {
		if _, err := service.ListChanges(ctx, access, conversationID, input); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("changes input %+v error=%v", input, err)
		}
	}
	if _, err := service.ListChanges(ctx, access, uuid.Nil, ChangesInput{}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("nil conversation changes error=%v", err)
	}
	page, err := service.ListChanges(ctx, access, conversationID, ChangesInput{AfterSeq: 7})
	if err != nil || repository.changesInput.Limit != defaultChangesLimit ||
		repository.changesInput.AfterSeq != 7 || page.PollAfterMS != changesPollAfterMS || page.Items == nil {
		t.Fatalf("changes page=%+v input=%+v err=%v", page, repository.changesInput, err)
	}

	for _, input := range []MessageContextInput{
		{Before: -1}, {After: -1}, {Before: maximumContextWindow + 1}, {After: maximumContextWindow + 1},
	} {
		if _, err := service.GetMessageContext(ctx, access, conversationID, uuid.New(), input); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("context input %+v error=%v", input, err)
		}
	}
	if _, err := service.GetMessageContext(ctx, access, conversationID, uuid.Nil, MessageContextInput{}); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("nil context message error=%v", err)
	}
	repository.contextResult = messageContextResult{
		Items:    []Message{{ID: uuid.New(), Sequence: 9}, {ID: target, Sequence: 8}},
		HasOlder: true,
		HasNewer: true,
	}
	window, err := service.GetMessageContext(ctx, access, conversationID, target, MessageContextInput{Before: 1, After: 1})
	if err != nil || window.TargetMessageID != target || !window.HasNewer || window.BeforeCursor == "" {
		t.Fatalf("context window=%+v err=%v", window, err)
	}
	cursor, err := decodeMessageCursor(access.TenantID, conversationID, window.BeforeCursor)
	if err != nil || cursor.BeforeSequence != 8 {
		t.Fatalf("before cursor=%+v err=%v", cursor, err)
	}
	repository.contextResult.HasOlder = false
	if window, err := service.GetMessageContext(ctx, access, conversationID, target, MessageContextInput{}); err != nil ||
		window.BeforeCursor != "" {
		t.Fatalf("window reaching the first message=%+v err=%v", window, err)
	}
}

func TestMessageSyncJSONNeverLeaksTombstoneContent(t *testing.T) {
	t.Parallel()
	idle, err := json.Marshal(ChangesPage{ActivitySeq: 4, PollAfterMS: 4000})
	if err != nil {
		t.Fatal(err)
	}
	if string(idle) != `{"activity_seq":4,"items":[],"has_more":false,"reset_required":false,"poll_after_ms":4000}` {
		t.Fatalf("idle changes json=%s", idle)
	}
	computed, err := json.Marshal(ChangesPage{ActivitySeq: 5, UnreadComputed: true, UnreadCount: 2, PollAfterMS: 4000})
	if err != nil {
		t.Fatal(err)
	}
	for _, required := range []string{`"unread_count":2`, `"unread_count_capped":false`, `"read_state":null`} {
		if !strings.Contains(string(computed), required) {
			t.Fatalf("computed changes json=%s is missing %s", computed, required)
		}
	}

	moderated := DeletionKindModerated
	reference := MessageReplyReference{MessageID: uuid.New(), State: ReplyReferenceModerated}
	tombstone, err := json.Marshal(Message{
		ID: uuid.New(), State: MessageStateDeleted, DeletionKind: &moderated, ChangeSeq: 9,
	})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(tombstone), `"deletion_kind":"moderated"`) ||
		!strings.Contains(string(tombstone), `"change_seq":9`) ||
		strings.Contains(string(tombstone), `"content"`) || strings.Contains(string(tombstone), "replyTo") {
		t.Fatalf("tombstone json=%s", tombstone)
	}
	encoded, err := json.Marshal(reference)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encoded), "excerpt") || strings.Contains(string(encoded), "author") ||
		strings.Contains(string(encoded), "kind") {
		t.Fatalf("moderated reply reference json=%s", encoded)
	}
}

func TestMessageSyncRepositoryKeepsP408BoundaryAndReadTimeProjection(t *testing.T) {
	t.Parallel()
	source := readP408RepositorySource(t, "postgres_sync_repository.go")
	for _, forbidden := range []string{
		"audit.Append", "audit.Metadata", "outbox.Append", "outbox.Metadata",
		"tutorhub.audit_events", "tutorhub.outbox_events",
	} {
		if strings.Contains(source, forbidden) {
			t.Fatalf("MSG-SYNC-01 repository must not emit side effects via %q", forbidden)
		}
	}
	for _, required := range []string{
		"CASE WHEN target.state = 'active' THEN target.author_user_id END",
		"CASE WHEN target.state = 'active' THEN author.display_name END",
		"CASE WHEN target.state = 'active' THEN left(target.content, $4) END",
		"CASE WHEN latest.state = 'active' THEN left(latest.content, $3) END",
		"ORDER BY message.sequence DESC\n    LIMIT 1",
		"AND message.change_seq <= $4",
	} {
		if !strings.Contains(source, required) {
			t.Fatalf("MSG-SYNC-01 projection is missing %q", required)
		}
	}
	listChanges := source[strings.Index(source, "func (repository *PostgresRepository) ListChanges"):]
	idle := strings.Index(listChanges, "input.AfterSeq == current")
	query := strings.Index(listChanges, "messageSelect+")
	if idle < 0 || query < 0 || idle > query {
		t.Fatal("an idle delta must return before any message row is read")
	}
	if !strings.Contains(listChanges, "authorizeConversationRead") ||
		strings.Index(listChanges, "authorizeConversationRead") > idle {
		t.Fatal("every delta call must recheck read access first")
	}

	messages := readP408RepositorySource(t, "postgres_message_repository.go")
	deleteStart := strings.Index(messages, "func (repository *PostgresRepository) DeleteMessage")
	markRead := strings.Index(messages, "func (repository *PostgresRepository) MarkRead")
	if deleteStart < 0 || markRead < deleteStart {
		t.Fatal("DeleteMessage is missing")
	}
	deleteSource := messages[deleteStart:markRead]
	for _, required := range []string{
		"authorizeMessageWrite",
		"messageModerationAuthority",
		"ErrModerationForbidden",
		"ErrRecallWindowExpired",
		"deletion_kind = $4",
		"deleted_by_user_id = $5",
		"change_seq = $6",
	} {
		if !strings.Contains(deleteSource, required) {
			t.Fatalf("DeleteMessage is missing %q", required)
		}
	}
	if strings.Contains(deleteSource, "updated_at = greatest") ||
		strings.Contains(deleteSource, "advanceConversationActivity(\n\t\tqueryContext, transaction, access.TenantID, conversationID, &now,") {
		t.Fatal("a tombstone must not change conversation list order")
	}
	if strings.Contains(messages, "SET reply_to_message_id") {
		t.Fatal("reply_to_message_id is immutable after INSERT")
	}
}
