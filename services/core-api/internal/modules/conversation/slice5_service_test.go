package conversation

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
)

// MSG-SYNC-05A (ADR-0048 v2 §6) unit coverage: migration 000065, the class
// student-pin projection, service validation and the actor rate limit,
// JSON shapes of the optional fields, and source guards (P4-08 lock order,
// no audit/outbox/logging, no shared watermark, the unseen predicate).

type fakeSlice5Repository struct {
	settingsInput  ClassSettingsInput
	settingsID     uuid.UUID
	settingsResult Conversation
	settingsCalls  int
	readsID        uuid.UUID
	readsResult    ReactionReadState
	readsCalls     int
	err            error
}

func (repository *fakeRepository) UpdateClassSettings(
	_ context.Context, _ AccessContext, conversationID uuid.UUID, input ClassSettingsInput,
) (Conversation, error) {
	repository.slice5.settingsCalls++
	repository.slice5.settingsID = conversationID
	repository.slice5.settingsInput = input
	return repository.slice5.settingsResult, repository.slice5.err
}

func (repository *fakeRepository) MarkReactionsRead(
	_ context.Context, _ AccessContext, conversationID uuid.UUID,
) (ReactionReadState, error) {
	repository.slice5.readsCalls++
	repository.slice5.readsID = conversationID
	return repository.slice5.readsResult, repository.slice5.err
}

func TestClassPinsAndReactionSeenMigrationCreatesExactTablesAndRefusingRollback(t *testing.T) {
	t.Parallel()
	up := readMigration(t, "000065_class_pins_and_reaction_seen.up.sql")
	normalized := strings.Join(strings.Fields(up), " ")
	for _, required := range []string{
		"CREATE TABLE tutorhub.class_conversation_settings",
		"allow_member_pins boolean NOT NULL DEFAULT false",
		"updated_by_user_id uuid NOT NULL",
		"updated_at timestamptz NOT NULL DEFAULT now()",
		"CONSTRAINT class_conversation_settings_pk PRIMARY KEY (tenant_id, conversation_id)",
		"CONSTRAINT class_conversation_settings_conversation_fk FOREIGN KEY (tenant_id, conversation_id) REFERENCES tutorhub.conversations (tenant_id, id) ON DELETE CASCADE",
		"CONSTRAINT class_conversation_settings_updater_membership_fk FOREIGN KEY (tenant_id, updated_by_user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)",
		"CREATE TABLE tutorhub.conversation_reaction_reads",
		"user_id uuid NOT NULL", "seen_at timestamptz NOT NULL", "updated_at timestamptz NOT NULL",
		"CONSTRAINT conversation_reaction_reads_pk PRIMARY KEY (tenant_id, conversation_id, user_id)",
		"CONSTRAINT conversation_reaction_reads_conversation_fk FOREIGN KEY (tenant_id, conversation_id) REFERENCES tutorhub.conversations (tenant_id, id) ON DELETE CASCADE",
		"CONSTRAINT conversation_reaction_reads_member_fk FOREIGN KEY (tenant_id, user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)",
		"CONSTRAINT conversation_reaction_reads_time_order CHECK (seen_at <= updated_at)",
		"CREATE INDEX messages_author_active_idx ON tutorhub.messages (tenant_id, conversation_id, author_user_id, sequence DESC) WHERE state = 'active'",
		"CREATE INDEX message_reactions_tapped_idx ON tutorhub.message_reactions (tenant_id, conversation_id, message_id, last_tapped_at DESC) WHERE tap_count > 0",
		"REVOKE ALL ON TABLE tutorhub.class_conversation_settings, tutorhub.conversation_reaction_reads FROM PUBLIC",
	} {
		if !strings.Contains(normalized, required) {
			t.Fatalf("000065 up migration is missing %q", required)
		}
	}
	upper := strings.ToUpper(up)
	for _, forbidden := range []string{
		"GRANT ", "TUTORHUB_RUNTIME", "TRUNCATE", "DELETE FROM", "AUDIT_EVENTS", "OUTBOX_EVENTS",
		"CREATE FUNCTION", "ALTER TABLE TUTORHUB.CONVERSATIONS", "MESSAGE_RECEIPTS",
	} {
		if strings.Contains(upper, forbidden) {
			t.Fatalf("000065 up migration must not contain %q", forbidden)
		}
	}

	down := strings.Join(strings.Fields(readMigration(t, "000065_class_pins_and_reaction_seen.down.sql")), " ")
	for _, required := range []string{
		"LOCK TABLE tutorhub.class_conversation_settings, tutorhub.conversation_reaction_reads IN SHARE ROW EXCLUSIVE MODE",
		"IF EXISTS (SELECT 1 FROM tutorhub.class_conversation_settings WHERE allow_member_pins) THEN",
		"IF EXISTS (SELECT 1 FROM tutorhub.conversation_reaction_reads) THEN",
		"USING ERRCODE = 'restrict_violation'",
		"DROP INDEX tutorhub.message_reactions_tapped_idx",
		"DROP INDEX tutorhub.messages_author_active_idx",
		"DROP TABLE tutorhub.conversation_reaction_reads",
		"DROP TABLE tutorhub.class_conversation_settings",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("000065 down migration is missing %q", required)
		}
	}
	lock := strings.Index(down, "LOCK TABLE")
	guard := strings.Index(down, "RAISE EXCEPTION")
	ordered := []int{
		strings.LastIndex(down, "RAISE EXCEPTION"),
		strings.Index(down, "DROP INDEX tutorhub.message_reactions_tapped_idx"),
		strings.Index(down, "DROP INDEX tutorhub.messages_author_active_idx"),
		strings.Index(down, "DROP TABLE tutorhub.conversation_reaction_reads"),
		strings.Index(down, "DROP TABLE tutorhub.class_conversation_settings"),
	}
	if lock < 0 || guard < lock {
		t.Fatal("rollback must lock both tables before checking them")
	}
	for index := 1; index < len(ordered); index++ {
		if ordered[index] < ordered[index-1] {
			t.Fatal("rollback must refuse first, then drop indexes and tables in reverse order")
		}
	}
	if strings.Contains(strings.ToUpper(down), "DELETE FROM") || strings.Contains(down, "GRANT ") {
		t.Fatal("rollback must not delete rows or grant privileges")
	}
}

func TestClassPinSettingsProjectionWidensPinningOnlyForActivePosters(t *testing.T) {
	t.Parallel()
	active, archived := "active", "archived"
	for _, test := range []struct {
		name       string
		status     *string
		access     ViewerAccess
		allow      bool
		wantPin    bool
		wantManage bool
	}{
		{
			name: "moderator manages and pins", status: &active, allow: false,
			access:  ViewerAccess{CanPostMessages: true, CanModerateMessages: true, CanPinMessages: true},
			wantPin: true, wantManage: true,
		},
		{
			name: "student without the switch", status: &active, allow: false,
			access:  ViewerAccess{CanPostMessages: true},
			wantPin: false, wantManage: false,
		},
		{
			name: "student with the switch", status: &active, allow: true,
			access:  ViewerAccess{CanPostMessages: true},
			wantPin: true, wantManage: false,
		},
		{
			name: "member who cannot post", status: &active, allow: true,
			access:  ViewerAccess{},
			wantPin: false, wantManage: false,
		},
		{
			name: "archived class stays read only", status: &archived, allow: true,
			access:  ViewerAccess{CanPostMessages: true},
			wantPin: false, wantManage: false,
		},
	} {
		item := Conversation{Kind: KindClass, ClassStatus: test.status, ViewerAccess: test.access}
		projectClassPinSettings(&item, test.allow)
		if item.AllowMemberPins == nil || *item.AllowMemberPins != test.allow ||
			item.ViewerAccess.CanPinMessages != test.wantPin ||
			item.ViewerAccess.CanManagePinSettings != test.wantManage {
			t.Fatalf("%s: projection=%+v allow=%v", test.name, item.ViewerAccess, item.AllowMemberPins)
		}
	}
}

func TestClassSettingsServiceValidatesScopeAndDecorates(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	access := testAccess(uuid.New())
	conversationID := uuid.New()
	if _, err := service.UpdateClassSettings(ctx, AccessContext{}, conversationID, ClassSettingsInput{}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	if _, err := service.UpdateClassSettings(ctx, access, uuid.Nil, ClassSettingsInput{}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("nil conversation err=%v", err)
	}
	if repository.slice5.settingsCalls != 0 {
		t.Fatalf("invalid requests reached the repository %d times", repository.slice5.settingsCalls)
	}
	allow := true
	repository.slice5.settingsResult = Conversation{
		ID: conversationID, Kind: KindClass, AllowMemberPins: &allow,
		ViewerAccess: ViewerAccess{CanPostMessages: true, CanManagePinSettings: true},
	}
	item, err := service.UpdateClassSettings(ctx, access, conversationID, ClassSettingsInput{AllowMemberPins: true})
	if err != nil || repository.slice5.settingsID != conversationID || !repository.slice5.settingsInput.AllowMemberPins ||
		item.AllowMemberPins == nil || !*item.AllowMemberPins || item.ViewerAccess.CanUploadAttachments {
		t.Fatalf("update item=%+v input=%+v err=%v", item, repository.slice5.settingsInput, err)
	}
	for _, repositoryError := range []error{ErrPinSettingsForbidden, ErrKindMismatch, ErrReadOnly, ErrNotFound} {
		repository.slice5.err = repositoryError
		if _, err := service.UpdateClassSettings(ctx, access, conversationID, ClassSettingsInput{}); !errors.Is(err, repositoryError) {
			t.Fatalf("repository error %v surfaced as %v", repositoryError, err)
		}
	}
}

func TestMarkReactionsReadServiceValidatesAndRateLimitsPerActor(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	access := testAccess(uuid.New())
	conversationID := uuid.New()
	if _, err := service.MarkReactionsRead(ctx, AccessContext{}, conversationID); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	if _, err := service.MarkReactionsRead(ctx, access, uuid.Nil); !errors.Is(err, ErrNotFound) {
		t.Fatalf("nil conversation err=%v", err)
	}
	seenAt := time.Date(2026, 11, 30, 2, 0, 0, 123456000, time.UTC)
	repository.slice5.readsResult = ReactionReadState{SeenAt: seenAt, UnseenReactionCount: 7}
	state, err := service.MarkReactionsRead(ctx, access, conversationID)
	if err != nil || !state.SeenAt.Equal(seenAt) || state.UnseenReactionCount != 0 ||
		repository.slice5.readsID != conversationID {
		t.Fatalf("acknowledge state=%+v err=%v", state, err)
	}

	limited, err := NewService(&fakeRepository{})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 11, 30, 2, 0, 0, 0, time.UTC)
	limited.reactionReads.now = func() time.Time { return now }
	if limited.reactionReads.limit != reactionReadRateLimit || limited.reactionReads.window != time.Minute {
		t.Fatalf("limiter=%d/%s", limited.reactionReads.limit, limited.reactionReads.window)
	}
	for range reactionReadRateLimit {
		if _, err := limited.MarkReactionsRead(ctx, access, uuid.New()); err != nil {
			t.Fatal(err)
		}
	}
	_, err = limited.MarkReactionsRead(ctx, access, uuid.New())
	var quota *featurecontrol.QuotaExceededError
	if !errors.As(err, &quota) || quota.Quota != actorReactionReadRateQuota || quota.RetryAfter < time.Second {
		t.Fatalf("over the limit err=%v quota=%+v", err, quota)
	}
	if _, err := limited.MarkReactionsRead(ctx, testAccess(access.TenantID), uuid.New()); err != nil {
		t.Fatalf("another actor must not share the window: %v", err)
	}
}

func TestSlice5OptionalFieldsSerializeOnlyWhenComputed(t *testing.T) {
	t.Parallel()
	messageID := uuid.New()
	var plain map[string]any
	raw, err := json.Marshal(Conversation{Kind: KindDirect, Participants: []Participant{}})
	if err != nil || json.Unmarshal(raw, &plain) != nil {
		t.Fatalf("marshal direct: %v", err)
	}
	for _, absent := range []string{"allow_member_pins", "unseen_reaction_count", "unseen_reaction_message_id"} {
		if _, ok := plain[absent]; ok {
			t.Fatalf("uncomputed %q must be omitted: %s", absent, raw)
		}
	}
	if access, ok := plain["viewer_access"].(map[string]any); !ok || access["can_manage_pin_settings"] != false {
		t.Fatalf("viewer_access must always carry can_manage_pin_settings: %s", raw)
	}
	allow, zero, three := false, 0, 3
	raw, _ = json.Marshal(Conversation{Kind: KindClass, AllowMemberPins: &allow, UnseenReactionCount: &zero})
	if !strings.Contains(string(raw), `"allow_member_pins":false`) ||
		!strings.Contains(string(raw), `"unseen_reaction_count":0`) ||
		strings.Contains(string(raw), "unseen_reaction_message_id") {
		t.Fatalf("class with nothing unseen=%s", raw)
	}
	raw, _ = json.Marshal(Conversation{UnseenReactionCount: &three, UnseenReactionMessageID: &messageID})
	if !strings.Contains(string(raw), `"unseen_reaction_count":3`) ||
		!strings.Contains(string(raw), `"unseen_reaction_message_id":"`+messageID.String()+`"`) {
		t.Fatalf("unseen projection=%s", raw)
	}

	raw, _ = json.Marshal(MessagePage{Items: []Message{}})
	if !strings.Contains(string(raw), `"unseen_reaction_count":0`) ||
		strings.Contains(string(raw), "unseen_reaction_message_id") {
		t.Fatalf("message page=%s", raw)
	}

	idle, _ := json.Marshal(ChangesPage{ActivitySeq: 4, UnseenReactionCount: 2})
	if strings.Contains(string(idle), "unseen_reaction") {
		t.Fatalf("idle changes must omit the indicator: %s", idle)
	}
	busy, _ := json.Marshal(ChangesPage{
		ActivitySeq: 5, UnreadComputed: true, UnseenReactionCount: 2, UnseenReactionMessageID: &messageID,
	})
	if !strings.Contains(string(busy), `"unseen_reaction_count":2`) ||
		!strings.Contains(string(busy), `"unseen_reaction_message_id":"`+messageID.String()+`"`) ||
		!strings.Contains(string(busy), `"unread_count":0`) {
		t.Fatalf("non-idle changes=%s", busy)
	}
	quiet, _ := json.Marshal(ChangesPage{ActivitySeq: 6, UnreadComputed: true})
	if !strings.Contains(string(quiet), `"unseen_reaction_count":0`) ||
		strings.Contains(string(quiet), "unseen_reaction_message_id") {
		t.Fatalf("non-idle changes without unseen=%s", quiet)
	}

	state, _ := json.Marshal(ReactionReadState{SeenAt: time.Date(2026, 11, 30, 2, 0, 0, 0, time.UTC)})
	if string(state) != `{"seen_at":"2026-11-30T02:00:00Z","unseen_reaction_count":0}` {
		t.Fatalf("reaction read state=%s", state)
	}
}

// MSG-SYNC-05C: Zalo's "<emoji> <name>" list line rides on the same three
// projections, only while something is unseen.
func TestSlice5CUnseenReactionKeyAndActorSerialize(t *testing.T) {
	t.Parallel()
	messageID, reactorID := uuid.New(), uuid.New()
	haha := ReactionHaha
	actor := &MessageAuthor{UserID: reactorID, DisplayName: "Nguyễn Minh Anh"}
	wantKey := `"unseen_reaction_key":"haha"`
	wantActor := `"unseen_reaction_actor":{"user_id":"` + reactorID.String() +
		`","display_name":"Nguyễn Minh Anh"}`
	one := 1
	for name, value := range map[string]any{
		"conversation": Conversation{
			UnseenReactionCount: &one, UnseenReactionMessageID: &messageID,
			UnseenReactionKey: &haha, UnseenReactionActor: actor,
		},
		"message page": MessagePage{
			Items: []Message{}, UnseenReactionCount: 1, UnseenReactionMessageID: &messageID,
			UnseenReactionKey: &haha, UnseenReactionActor: actor,
		},
		"changes page": ChangesPage{
			ActivitySeq: 7, UnreadComputed: true, UnseenReactionCount: 1,
			UnseenReactionMessageID: &messageID, UnseenReactionKey: &haha, UnseenReactionActor: actor,
		},
	} {
		raw, err := json.Marshal(value)
		if err != nil || !strings.Contains(string(raw), wantKey) || !strings.Contains(string(raw), wantActor) {
			t.Fatalf("%s must carry the newest reaction and reactor: %s err=%v", name, raw, err)
		}
	}
	for name, value := range map[string]any{
		"conversation": Conversation{UnseenReactionCount: new(int)},
		"message page": MessagePage{Items: []Message{}},
		"changes page": ChangesPage{ActivitySeq: 8, UnreadComputed: true},
		"idle changes": ChangesPage{ActivitySeq: 9, UnseenReactionKey: &haha, UnseenReactionActor: actor},
	} {
		raw, _ := json.Marshal(value)
		if strings.Contains(string(raw), "unseen_reaction_key") ||
			strings.Contains(string(raw), "unseen_reaction_actor") {
			t.Fatalf("%s without an unseen reaction must omit key and actor: %s", name, raw)
		}
	}
}

func TestSlice5CLatestUnseenReactionNamesOnlyActiveReactors(t *testing.T) {
	t.Parallel()
	reactorID := uuid.New()
	valid := uuid.NullUUID{UUID: reactorID, Valid: true}
	name := sql.NullString{String: "Trần Minh Anh", Valid: true}
	for _, key := range ReactionKeys {
		got, actor := latestUnseenReaction(sql.NullString{String: string(key), Valid: true}, valid, true, name)
		if got == nil || *got != key || actor == nil || actor.UserID != reactorID || actor.DisplayName != name.String {
			t.Fatalf("active reactor with %q: key=%v actor=%+v", key, got, actor)
		}
	}
	love := sql.NullString{String: "love", Valid: true}
	for label, input := range map[string]struct {
		id     uuid.NullUUID
		active bool
		name   sql.NullString
	}{
		"inactive member":   {valid, false, name},
		"missing user":      {uuid.NullUUID{}, false, sql.NullString{}},
		"blank name":        {valid, true, sql.NullString{String: "  ", Valid: true}},
		"null name":         {valid, true, sql.NullString{}},
		"active without id": {uuid.NullUUID{}, true, name},
	} {
		got, actor := latestUnseenReaction(love, input.id, input.active, input.name)
		if got == nil || *got != ReactionLove || actor != nil {
			t.Fatalf("%s: key=%v actor=%+v (the actor must be omitted)", label, got, actor)
		}
	}
	for _, key := range []sql.NullString{{}, {String: "party", Valid: true}} {
		if got, actor := latestUnseenReaction(key, valid, true, name); got != nil || actor != nil {
			t.Fatalf("unknown key %+v: key=%v actor=%+v", key, got, actor)
		}
	}
}

func TestSlice5RepositorySourcesKeepLockOrderPrivacyAndWatermarks(t *testing.T) {
	t.Parallel()
	settings := readP408RepositorySource(t, "postgres_class_settings_repository.go")
	reads := readP408RepositorySource(t, "postgres_reaction_reads_repository.go")
	for name, source := range map[string]string{
		"class settings": settings, "reaction reads": reads,
	} {
		for _, forbidden := range []string{
			"audit.", "outbox.", "audit_events", "outbox_events", "slog.", "log.Print", "logger",
			"DELETE FROM", "TRUNCATE", "advanceConversationActivity", "markMessageChanged",
			"UPDATE tutorhub.conversations", "UPDATE tutorhub.messages", "tutorhub.message_receipts",
		} {
			if strings.Contains(source, forbidden) {
				t.Fatalf("%s repository must not contain %q", name, forbidden)
			}
		}
	}

	// UpdateClassSettings: read gate, kind, feature, then the P4-08 class
	// write gate (class -> membership -> enrollment -> conversation lock)
	// and moderator authority before the upsert.
	start := strings.Index(settings, "func (repository *PostgresRepository) UpdateClassSettings")
	if start < 0 {
		t.Fatal("UpdateClassSettings is missing")
	}
	update := settings[start:]
	steps := []string{
		"repository.authorizeMessageRead(",
		"if kind != KindClass {",
		"featurecontrol.FeatureConversations",
		"repository.authorizeMessageWrite(",
		"repository.messageModerationAuthority(",
		"return Conversation{}, ErrPinSettingsForbidden",
		"INSERT INTO tutorhub.class_conversation_settings",
		"repository.finishConversationProjections(",
		"applyLastMessages(queryContext, transaction, access, items)",
	}
	previous := -1
	for _, step := range steps {
		position := strings.Index(update, step)
		if position < 0 || position < previous {
			t.Fatalf("UpdateClassSettings step %q is missing or out of order", step)
		}
		previous = position
	}
	for _, required := range []string{
		"VALUES ($1, $2, $3, $4, clock_timestamp())",
		"WHERE settings.allow_member_pins IS DISTINCT FROM EXCLUDED.allow_member_pins",
		"COALESCE((\n    SELECT allow_member_pins",
		"applyClassConversationSettings(ctx, transaction, access, items)",
		"applyUnseenReactions(ctx, transaction, access.TenantID, access.ActorID, items)",
	} {
		if !strings.Contains(settings, required) {
			t.Fatalf("class settings repository is missing %q", required)
		}
	}

	// The unseen predicate: own active, not hidden, another member's live
	// reaction after seen_at, bounded and newest-first.
	for _, required := range []string{
		"FROM unnest($2::uuid[]) AS target(conversation_id)",
		"LEFT JOIN tutorhub.conversation_reaction_reads AS reads",
		"AND reads.user_id = $3",
		"AND message.author_user_id = $3",
		"AND message.state = 'active'",
		`notHiddenByViewer("message", "$3")`,
		"AND reaction.tap_count > 0",
		"AND reaction.user_id <> $3",
		"AND reaction.last_tapped_at > COALESCE(reads.seen_at, '-infinity'::timestamptz)",
		"ORDER BY message.sequence DESC",
		"LIMIT $4",
		"(array_agg(candidate.id ORDER BY candidate.sequence DESC))[1]",
		// MSG-SYNC-05C: the newest unseen reaction among the counted
		// messages, tenant-scoped, deterministic, named only while active.
		"array_agg(candidate.id ORDER BY candidate.sequence DESC) AS message_ids",
		"FROM unnest(unseen.message_ids) WITH ORDINALITY AS pick(message_id, position)",
		"ON reaction.tenant_id = $1\n     AND reaction.conversation_id = target.conversation_id",
		"AND reaction.user_id <> $3\n     AND reaction.last_tapped_at > COALESCE(reads.seen_at, '-infinity'::timestamptz)",
		"LEFT JOIN tutorhub.memberships AS member\n      ON member.tenant_id = $1",
		"COALESCE(member.status = 'active' AND reactor.status = 'active', false) AS active_member",
		"reaction.last_tapped_at DESC,\n        pick.position ASC,\n        reaction.user_id ASC,\n        reaction.reaction_key ASC",
		"latestUnseenReaction(",
		"maximumUnseenReactionCount",
		"repository.authorizeConversationRead(",
		"featurecontrol.FeatureConversations",
		"seen_at = greatest(reads.seen_at, EXCLUDED.seen_at)",
		"updated_at = greatest(reads.updated_at, EXCLUDED.updated_at)",
		"ON CONFLICT (tenant_id, conversation_id, user_id)",
		"safeMessageStoreError",
	} {
		if !strings.Contains(reads, required) {
			t.Fatalf("reaction reads repository is missing %q", required)
		}
	}
	if strings.Contains(reads, "authorizeMessageWrite") || strings.Contains(reads, "authorizeMessageReact") ||
		strings.Contains(reads, "FOR UPDATE") {
		t.Fatal("acknowledging reactions needs read access only and takes no row lock")
	}

	// requirePinAuthority serves SetMessagePin and pin_on_create alike.
	pins := readP408RepositorySource(t, "postgres_pin_repository.go")
	authority := pins[strings.Index(pins, "func (repository *PostgresRepository) requirePinAuthority"):]
	authority = authority[:strings.Index(authority, "\n}\n")]
	for _, required := range []string{
		"if kind == KindDirect {",
		"repository.messageModerationAuthority(",
		"if kind == KindClass {",
		"classMemberPinsAllowed(ctx, transaction, access.TenantID, conversationID)",
		"return ErrPinForbidden",
	} {
		if !strings.Contains(authority, required) {
			t.Fatalf("requirePinAuthority is missing %q", required)
		}
	}
	polls := readP408RepositorySource(t, "postgres_poll_repository.go")
	if !strings.Contains(polls, "repository.requirePinAuthority(") {
		t.Fatal("pin_on_create must keep using requirePinAuthority")
	}

	// Message pages and non-idle change pages carry the indicator.
	messages := readP408RepositorySource(t, "postgres_message_repository.go")
	sync := readP408RepositorySource(t, "postgres_sync_repository.go")
	if !strings.Contains(messages, "loadViewerUnseenReactions(") {
		t.Fatal("ListMessages must project the unseen-reaction indicator")
	}
	idle := strings.Index(sync, "commit idle conversation changes")
	unseen := strings.Index(sync, "loadViewerUnseenReactions(")
	if idle < 0 || unseen < idle {
		t.Fatal("ListChanges must compute the indicator only on non-idle pages")
	}
	listing := readP408RepositorySource(t, "postgres_repository.go")
	if strings.Count(listing, "repository.finishConversationProjections(") < 5 {
		t.Fatal("List, Get and every create path must finish projections with the Slice 5 fields")
	}
}
