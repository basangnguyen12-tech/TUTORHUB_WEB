package conversation

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"regexp"
	"strings"
	"testing"

	"github.com/google/uuid"
)

// MSG-SYNC-02 (ADR-0048 v2 §3) unit coverage: migration 000062, the
// reaction fingerprint domain, service validation, the identity-free list
// cursor, JSON shapes and source guards (P4-08 lock order, logsafe).

func TestMessageReactionMigrationCreatesExactTablesAndMaintenanceFunction(t *testing.T) {
	t.Parallel()
	up := readMigration(t, "000062_message_reactions.up.sql")
	normalized := strings.Join(strings.Fields(up), " ")
	for _, required := range []string{
		"CREATE TABLE tutorhub.message_reactions",
		"PRIMARY KEY (tenant_id, message_id, user_id, reaction_key)",
		"FOREIGN KEY (tenant_id, conversation_id, message_id) REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE",
		"CONSTRAINT message_reactions_member_fk FOREIGN KEY (tenant_id, user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)",
		"CHECK (reaction_key IN ('like', 'love', 'haha', 'wow', 'sad', 'angry'))",
		"tap_count smallint NOT NULL",
		"CHECK (tap_count BETWEEN 0 AND 99)",
		"CHECK (first_reacted_at <= last_tapped_at AND last_tapped_at <= updated_at)",
		"CREATE INDEX message_reactions_message_idx ON tutorhub.message_reactions (tenant_id, conversation_id, message_id) WHERE tap_count > 0",
		"CREATE INDEX message_reactions_list_idx ON tutorhub.message_reactions (tenant_id, message_id, last_tapped_at DESC, user_id) WHERE tap_count > 0",
		"CREATE TABLE tutorhub.message_reaction_mutations",
		"PRIMARY KEY (tenant_id, actor_user_id, client_mutation_id)",
		"operation = 'add' AND reaction_key IN ('like', 'love', 'haha', 'wow', 'sad', 'angry') AND taps BETWEEN 1 AND 99",
		"OR (operation = 'clear' AND reaction_key IS NULL AND taps IS NULL)",
		"CHECK (octet_length(request_fingerprint) = 32)",
		"CREATE INDEX message_reaction_mutations_rate_idx ON tutorhub.message_reaction_mutations (tenant_id, actor_user_id, created_at DESC)",
		"CREATE FUNCTION tutorhub.prune_message_reaction_mutations( p_before timestamptz, p_batch_limit integer )",
		"SECURITY DEFINER",
		"SET search_path = pg_catalog, tutorhub",
		"interval '7 days'",
		"FOR UPDATE SKIP LOCKED",
		"REVOKE ALL ON FUNCTION tutorhub.prune_message_reaction_mutations(timestamptz, integer) FROM PUBLIC",
		"REVOKE ALL ON tutorhub.message_reactions FROM PUBLIC",
		"REVOKE ALL ON tutorhub.message_reaction_mutations FROM PUBLIC",
	} {
		if !strings.Contains(normalized, required) {
			t.Fatalf("000062 up migration is missing %q", required)
		}
	}
	upper := strings.ToUpper(up)
	for _, forbidden := range []string{
		"GRANT ", "TUTORHUB_RUNTIME", "TRUNCATE", "AUDIT_EVENTS", "OUTBOX_EVENTS",
	} {
		if strings.Contains(upper, forbidden) {
			t.Fatalf("000062 up migration must not contain %q", forbidden)
		}
	}
	// The only DELETE is the bounded ledger retention inside the
	// maintenance function; reactions themselves are never deleted.
	functionStart := strings.Index(up, "CREATE FUNCTION tutorhub.prune_message_reaction_mutations")
	functionEnd := strings.Index(up, "$$;")
	deletes := regexp.MustCompile(`(?i)DELETE FROM`).FindAllStringIndex(up, -1)
	if len(deletes) != 1 || deletes[0][0] < functionStart || deletes[0][0] > functionEnd ||
		!strings.Contains(up[deletes[0][0]:functionEnd], "tutorhub.message_reaction_mutations") {
		t.Fatal("000062 may delete only ledger rows inside prune_message_reaction_mutations")
	}

	down := strings.Join(strings.Fields(readMigration(t, "000062_message_reactions.down.sql")), " ")
	for _, required := range []string{
		"LOCK TABLE tutorhub.message_reactions, tutorhub.message_reaction_mutations IN SHARE ROW EXCLUSIVE MODE",
		"SELECT 1 FROM tutorhub.message_reactions WHERE tap_count > 0",
		"USING ERRCODE = 'restrict_violation'",
		"DROP FUNCTION tutorhub.prune_message_reaction_mutations(timestamptz, integer)",
		"DROP TABLE tutorhub.message_reaction_mutations",
		"DROP TABLE tutorhub.message_reactions",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("000062 down migration is missing %q", required)
		}
	}
	guard := strings.Index(down, "RAISE EXCEPTION")
	firstDrop := strings.Index(down, "DROP ")
	function := strings.Index(down, "DROP FUNCTION")
	reactions := strings.Index(down, "DROP TABLE tutorhub.message_reactions")
	if guard < 0 || firstDrop < guard || function > reactions {
		t.Fatal("rollback must refuse before dropping and drop the function before the tables")
	}
	if strings.Contains(strings.ToUpper(down), "DELETE FROM") || strings.Contains(down, "GRANT ") {
		t.Fatal("rollback must never delete reactions or hardcode runtime grants")
	}
}

func TestReactionFingerprintSeparatesEveryDeltaField(t *testing.T) {
	t.Parallel()
	conversationID := uuid.MustParse("6f0f5ab8-48c4-4b56-9a91-0f8d0a47e0e1")
	messageID := uuid.MustParse("00000000-0000-4000-8000-000000000001")
	mutationID := uuid.New()
	add := ReactionMutationInput{
		ClientMutationID: mutationID, Operation: ReactionOperationAdd,
		ReactionKey: ReactionLove, Taps: 3,
	}
	base := reactionRequestFingerprint(conversationID, messageID, add)
	variants := map[string][32]byte{
		"conversation": reactionRequestFingerprint(uuid.New(), messageID, add),
		"message":      reactionRequestFingerprint(conversationID, uuid.New(), add),
		"key": reactionRequestFingerprint(conversationID, messageID, ReactionMutationInput{
			ClientMutationID: mutationID, Operation: ReactionOperationAdd, ReactionKey: ReactionLike, Taps: 3,
		}),
		"taps": reactionRequestFingerprint(conversationID, messageID, ReactionMutationInput{
			ClientMutationID: mutationID, Operation: ReactionOperationAdd, ReactionKey: ReactionLove, Taps: 4,
		}),
		"clear": reactionRequestFingerprint(conversationID, messageID, ReactionMutationInput{
			ClientMutationID: mutationID, Operation: ReactionOperationClear,
		}),
	}
	for name, fingerprint := range variants {
		if fingerprint == base {
			t.Fatalf("fingerprint ignores the %s", name)
		}
	}
	// The client mutation ID is the ledger key, not part of the payload.
	again := add
	again.ClientMutationID = uuid.New()
	if reactionRequestFingerprint(conversationID, messageID, again) != base {
		t.Fatal("fingerprint must cover the delta, not the idempotency key")
	}
}

func TestApplyReactionMutationValidatesBeforeTheRepository(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	access := testAccess(uuid.New())
	conversationID, messageID := uuid.New(), uuid.New()
	invalid := []ReactionMutationInput{
		{Operation: ReactionOperationAdd, ReactionKey: ReactionLike, Taps: 1},
		{ClientMutationID: uuid.New(), Operation: "toggle"},
		{ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: "thumbs", Taps: 1},
		{ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLike, Taps: 0},
		{ClientMutationID: uuid.New(), Operation: ReactionOperationAdd, ReactionKey: ReactionLike, Taps: 100},
		{ClientMutationID: uuid.New(), Operation: ReactionOperationClear, ReactionKey: ReactionLike},
		{ClientMutationID: uuid.New(), Operation: ReactionOperationClear, Taps: 1},
	}
	for _, input := range invalid {
		if _, err := service.ApplyReactionMutation(
			context.Background(), access, conversationID, messageID, input,
		); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("input %+v err=%v, want ErrInvalidInput", input, err)
		}
	}
	if _, err := service.ApplyReactionMutation(
		context.Background(), access, conversationID, uuid.Nil,
		ReactionMutationInput{ClientMutationID: uuid.New(), Operation: ReactionOperationClear},
	); !errors.Is(err, ErrMessageNotFound) {
		t.Fatalf("nil message err=%v", err)
	}
	if _, err := service.ApplyReactionMutation(
		context.Background(), AccessContext{}, conversationID, messageID,
		ReactionMutationInput{ClientMutationID: uuid.New(), Operation: ReactionOperationClear},
	); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	if repository.reactionCalls != 0 {
		t.Fatalf("invalid mutations reached the repository %d times", repository.reactionCalls)
	}

	input := ReactionMutationInput{
		ClientMutationID: uuid.New(), Operation: ReactionOperationAdd,
		ReactionKey: ReactionHaha, Taps: 99,
	}
	summary, err := service.ApplyReactionMutation(
		context.Background(), access, conversationID, messageID, input,
	)
	if err != nil {
		t.Fatal(err)
	}
	if repository.reactionInput != input || summary.Counts == nil || summary.Mine.Counts == nil {
		t.Fatalf("forwarded=%+v summary=%+v", repository.reactionInput, summary)
	}
	body, err := json.Marshal(summary)
	if err != nil {
		t.Fatal(err)
	}
	if string(body) != `{"counts":{},"total":0,"mine":{"counts":{}}}` {
		t.Fatalf("empty summary body=%s", body)
	}

	repository.reactionError = ErrMessageDeleted
	if _, err := service.ApplyReactionMutation(
		context.Background(), access, conversationID, messageID, input,
	); !errors.Is(err, ErrMessageDeleted) {
		t.Fatalf("repository error err=%v", err)
	}
}

func TestListMessageReactionsBoundsFilterAndPinsViewerOnFirstPage(t *testing.T) {
	t.Parallel()
	viewerID := uuid.New()
	viewer := &MessageReactor{ActiveMember: true, UserID: &viewerID, Total: 2,
		Counts: ReactionCounts{ReactionLove: 2}}
	repository := &fakeRepository{reactorResult: reactionListResult{
		Viewer:  viewer,
		Items:   []MessageReactor{{ActiveMember: false, Total: 3, Counts: ReactionCounts{ReactionLove: 3}}},
		HasMore: true,
		Next:    reactionCursor{Total: 3, LastTapped: 1_900_000_000_000_000, Skip: 1},
	}}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	access := testAccess(uuid.New())
	conversationID, messageID := uuid.New(), uuid.New()
	bad := ReactionKey("thumbs")
	for _, input := range []ListReactionsInput{
		{Limit: -1}, {Limit: 101}, {ReactionKey: &bad}, {Cursor: "thmsgv1_not-a-reaction-cursor"},
	} {
		if _, err := service.ListMessageReactions(
			context.Background(), access, conversationID, messageID, input,
		); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("input %+v err=%v", input, err)
		}
	}
	if repository.reactorCalls != 0 {
		t.Fatal("invalid list input reached the repository")
	}

	love := ReactionLove
	first, err := service.ListMessageReactions(
		context.Background(), access, conversationID, messageID, ListReactionsInput{ReactionKey: &love},
	)
	if err != nil {
		t.Fatal(err)
	}
	if repository.reactorInput.Limit != defaultReactionListLimit || repository.reactorCursor != nil {
		t.Fatalf("default list input=%+v cursor=%v", repository.reactorInput, repository.reactorCursor)
	}
	if first.Viewer != viewer || first.NextCursor == "" || len(first.Items) != 1 {
		t.Fatalf("first page=%+v", first)
	}
	body, err := json.Marshal(first)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(string(body), `"user_id"`) != 1 || strings.Contains(string(body), "display_name\":\"\"") {
		t.Fatalf("former member identity leaked: %s", body)
	}

	second, err := service.ListMessageReactions(
		context.Background(), access, conversationID, messageID,
		ListReactionsInput{ReactionKey: &love, Cursor: first.NextCursor, Limit: 10},
	)
	if err != nil {
		t.Fatal(err)
	}
	if second.Viewer != nil {
		t.Fatal("the viewer row is pinned on the first page only")
	}
	if repository.reactorCursor == nil || *repository.reactorCursor != repository.reactorResult.Next {
		t.Fatalf("decoded cursor=%+v", repository.reactorCursor)
	}
	// The cursor is bound to its reaction_key filter and message.
	if _, err := service.ListMessageReactions(
		context.Background(), access, conversationID, messageID,
		ListReactionsInput{Cursor: first.NextCursor},
	); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("cross-filter cursor err=%v", err)
	}
	if _, err := service.ListMessageReactions(
		context.Background(), access, conversationID, uuid.New(),
		ListReactionsInput{ReactionKey: &love, Cursor: first.NextCursor},
	); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("cross-message cursor err=%v", err)
	}
}

func TestReactionCursorCarriesNoUserIdentity(t *testing.T) {
	t.Parallel()
	tenantID, messageID := uuid.New(), uuid.New()
	cursor := reactionCursor{Total: 99, LastTapped: 1_900_000_000_123_456, Skip: 2}
	encoded, err := encodeReactionCursor(tenantID, messageID, nil, cursor)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(encoded, reactionCursorPrefix))
	if err != nil {
		t.Fatal(err)
	}
	var fields map[string]any
	if err := json.Unmarshal(raw, &fields); err != nil {
		t.Fatal(err)
	}
	for name := range fields {
		if !map[string]bool{"total": true, "last_tapped_us": true, "skip": true, "scope_hash": true}[name] {
			t.Fatalf("cursor carries unexpected field %q", name)
		}
	}
	decoded, ok, err := decodeReactionCursor(tenantID, messageID, nil, encoded)
	if err != nil || !ok || decoded != cursor {
		t.Fatalf("round trip=%+v ok=%v err=%v", decoded, ok, err)
	}
	for _, invalid := range []reactionCursor{
		{Total: 0, LastTapped: 1}, {Total: 100, LastTapped: 1},
		{Total: 1, LastTapped: 0}, {Total: 1, LastTapped: 1, Skip: -1},
		{Total: 1, LastTapped: 1, Skip: maximumReactionCursorSkip + 1},
	} {
		if _, err := encodeReactionCursor(tenantID, messageID, nil, invalid); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("cursor %+v err=%v", invalid, err)
		}
	}
	if _, _, err := decodeReactionCursor(uuid.New(), messageID, nil, encoded); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("cross-tenant cursor err=%v", err)
	}
}

func TestReactionJSONIsCanonicalAndOmitsEmptyProjections(t *testing.T) {
	t.Parallel()
	last := ReactionLove
	applied := 2
	summary := MessageReactionsSummary{
		Counts:      ReactionCounts{ReactionAngry: 1, ReactionLike: 5, ReactionLove: 2, ReactionSad: 0},
		Total:       8,
		Mine:        ViewerReactions{Counts: ReactionCounts{ReactionLove: 2}, Last: &last},
		AppliedTaps: &applied,
	}
	body, err := json.Marshal(summary)
	if err != nil {
		t.Fatal(err)
	}
	if string(body) != `{"counts":{"like":5,"love":2,"angry":1},"total":8,"mine":{"counts":{"love":2},"last":"love"},"applied_taps":2}` {
		t.Fatalf("summary body=%s", body)
	}
	message, err := json.Marshal(Message{ID: uuid.New(), State: MessageStateActive})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(message), "reactions") {
		t.Fatalf("message without reactions serialized them: %s", message)
	}
	access, err := json.Marshal(ViewerAccess{CanReactMessages: true})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(access), `"can_react_messages":true`) {
		t.Fatalf("viewer access=%s", access)
	}
	former, err := json.Marshal(MessageReactor{Total: 1, Counts: ReactionCounts{ReactionWow: 1}})
	if err != nil {
		t.Fatal(err)
	}
	if string(former) != `{"active_member":false,"total":1,"counts":{"wow":1}}` {
		t.Fatalf("former member body=%s", former)
	}
}

func TestLastViewerReactionPrefersNewestThenZaloOrder(t *testing.T) {
	t.Parallel()
	if lastViewerReaction(nil) != nil {
		t.Fatal("no taps must have no last reaction")
	}
	if got := lastViewerReaction(map[ReactionKey]int64{
		ReactionAngry: 30, ReactionLike: 10, ReactionWow: 20,
	}); got == nil || *got != ReactionAngry {
		t.Fatalf("newest=%v", got)
	}
	if got := lastViewerReaction(map[ReactionKey]int64{
		ReactionSad: 30, ReactionHaha: 30,
	}); got == nil || *got != ReactionHaha {
		t.Fatalf("tie=%v, want haha (canonical order)", got)
	}
}

func TestReactionRepositoryKeepsP408OrderAndMessageBoundary(t *testing.T) {
	t.Parallel()
	source := readP408RepositorySource(t, "postgres_reaction_repository.go")
	for _, forbidden := range []string{
		"audit.", "outbox.", "slog", "log.Print",
		// Errors never interpolate the chosen key or taps.
		"%s", "%v", "%d", "%q",
	} {
		if strings.Contains(source, forbidden) {
			t.Fatalf("reaction repository must not contain %q", forbidden)
		}
	}
	apply := source[strings.Index(source, "func (repository *PostgresRepository) ApplyReactionMutation"):]
	order := []string{
		"authorizeMessageRead(",
		"replayReactionMutation(",
		"featurecontrol.FeatureConversations",
		"authorizeMessageReact(",
		"enforceActorReactionRate(",
		"loadMessageForUpdate(",
		"lockViewerReactions(",
		"insertReactionMutation(",
		"advanceConversationActivity(",
	}
	previous := -1
	for _, step := range order {
		index := strings.Index(apply, step)
		if index < 0 || index < previous {
			t.Fatalf("reaction mutation step %q is missing or out of order", step)
		}
		previous = index
	}
	// The watermark moves only through advanceConversationActivity(nil): no
	// direct conversation update, no message version/updated_at, no receipts.
	if strings.Contains(source, "UPDATE tutorhub.conversations") ||
		strings.Contains(source, "message_receipts") ||
		!strings.Contains(apply, "advanceConversationActivity(\n\t\t\tqueryContext, transaction, access.TenantID, conversationID, nil,\n\t\t)") ||
		!strings.Contains(apply, "UPDATE tutorhub.messages\nSET change_seq = $4\nWHERE tenant_id = $1 AND conversation_id = $2 AND id = $3`") {
		t.Fatal("reactions must not touch list order, message versions or unread state")
	}
	// Row locks only on tables with updatable columns, never the ledger.
	if !strings.Contains(source, "FROM tutorhub.message_reactions\nWHERE tenant_id = $1 AND message_id = $2 AND user_id = $3\nORDER BY reaction_key\nFOR UPDATE") {
		t.Fatal("viewer reaction rows must be locked FOR UPDATE")
	}
	for _, match := range regexp.MustCompile(`(?s)FROM tutorhub\.message_reaction_mutations.*?\x60`).FindAllString(source, -1) {
		if strings.Contains(match, "FOR UPDATE") || strings.Contains(match, "FOR SHARE") {
			t.Fatal("the insert-only ledger can never be row-locked by the runtime role")
		}
	}

	messageSource := readP408RepositorySource(t, "postgres_message_repository.go")
	for _, required := range []string{
		"func (repository *PostgresRepository) authorizeMessageReact(",
		"return repository.authorizeMessageMutation(ctx, transaction, access, conversationID, false)",
		"return repository.authorizeMessageMutation(ctx, transaction, access, conversationID, true)",
		"if row.Kind == KindRoom && enforcePosting {",
	} {
		if !strings.Contains(messageSource, required) {
			t.Fatalf("message authorization is missing %q", required)
		}
	}
	projection := readP408RepositorySource(t, "postgres_repository.go")
	if !strings.Contains(projection, "item.ViewerAccess.CanReactMessages = item.ViewerAccess.CanPostMessages") {
		t.Fatal("can_react_messages must follow the write gate before the room posting switch")
	}
	controls := readP408RepositorySource(t, "postgres_attachment_repository.go")
	if strings.Contains(controls, "CanReactMessages") {
		t.Fatal("the room posting switch must never clear can_react_messages (D7)")
	}
	extras := readP408RepositorySource(t, "postgres_sync_repository.go")
	if !strings.Contains(extras, "return loadMessageReactions(") {
		t.Fatal("message pages, deltas and context windows must project reactions")
	}
}
