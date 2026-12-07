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

// MSG-UX-POLISH-01 (ADR-0053) unit coverage: migration 000073, the coarse
// reciprocal presence projection, service validation, rate limit and the
// send/read piggyback throttle, JSON shapes of the new optional fields and
// source guards (no audit/outbox/logging, no raw timestamps, write throttle).

type fakePresenceRepository struct {
	recordCalls int
	updateCalls int
	updateShare bool
	touchCalls  int
	state       PresenceState
	err         error
	touchErr    error
}

func (repository *fakeRepository) RecordPresence(
	_ context.Context, _ AccessContext,
) (PresenceState, error) {
	repository.presence.recordCalls++
	return repository.presence.state, repository.presence.err
}

func (repository *fakeRepository) UpdatePresence(
	_ context.Context, _ AccessContext, share bool,
) (PresenceState, error) {
	repository.presence.updateCalls++
	repository.presence.updateShare = share
	return repository.presence.state, repository.presence.err
}

func (repository *fakeRepository) TouchPresence(_ context.Context, _ AccessContext) error {
	repository.presence.touchCalls++
	return repository.presence.touchErr
}

func TestMemberPresenceMigrationCreatesExactTableAndRefusingRollback(t *testing.T) {
	t.Parallel()
	up := readMigration(t, "000073_member_presence_and_conversation_ux.up.sql")
	normalized := strings.Join(strings.Fields(up), " ")
	for _, required := range []string{
		"CREATE TABLE tutorhub.member_presence",
		"tenant_id uuid NOT NULL", "user_id uuid NOT NULL",
		"last_active_at timestamptz NOT NULL",
		"share_presence boolean NOT NULL DEFAULT true",
		"updated_at timestamptz NOT NULL DEFAULT now()",
		"CONSTRAINT member_presence_pk PRIMARY KEY (tenant_id, user_id)",
		"CONSTRAINT member_presence_membership_fk FOREIGN KEY (tenant_id, user_id) REFERENCES tutorhub.memberships (tenant_id, user_id) ON DELETE CASCADE",
		"CONSTRAINT member_presence_time_order CHECK (last_active_at <= updated_at)",
		"REVOKE ALL ON TABLE tutorhub.member_presence FROM PUBLIC",
	} {
		if !strings.Contains(normalized, required) {
			t.Fatalf("000073 up migration is missing %q", required)
		}
	}
	upper := strings.ToUpper(up)
	for _, forbidden := range []string{
		"GRANT ", "TUTORHUB_RUNTIME", "TRUNCATE", "DELETE FROM", "AUDIT_EVENTS", "OUTBOX_EVENTS",
		"CREATE FUNCTION", "CREATE TRIGGER", "ALTER TABLE TUTORHUB.CONVERSATIONS",
	} {
		if strings.Contains(upper, forbidden) {
			t.Fatalf("000073 up migration must not contain %q", forbidden)
		}
	}
	down := strings.Join(strings.Fields(readMigration(t, "000073_member_presence_and_conversation_ux.down.sql")), " ")
	for _, required := range []string{
		"LOCK TABLE tutorhub.member_presence IN SHARE ROW EXCLUSIVE MODE",
		"IF EXISTS (SELECT 1 FROM tutorhub.member_presence WHERE NOT share_presence) THEN",
		"ERRCODE = 'restrict_violation'",
		"DROP TABLE tutorhub.member_presence",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("000073 down migration is missing %q", required)
		}
	}
}

func TestProjectPeerPresenceIsCoarseAndReciprocal(t *testing.T) {
	t.Parallel()
	minutes := func(value int) *int { return &value }
	for _, test := range []struct {
		name                string
		viewer, peer, known bool
		inactive            time.Duration
		want                PeerPresence
	}{
		{"viewer opted out", false, true, true, 0, PeerPresence{Status: PresenceHidden}},
		{"peer opted out", true, false, true, 0, PeerPresence{Status: PresenceHidden}},
		{"viewer opted out, peer unknown", false, false, false, 0, PeerPresence{Status: PresenceHidden}},
		{"no peer data", true, false, false, 0, PeerPresence{Status: PresenceOffline}},
		{"clock skew", true, true, true, -time.Minute, PeerPresence{Status: PresenceOnline}},
		{"just now", true, true, true, 0, PeerPresence{Status: PresenceOnline}},
		{"online edge", true, true, true, 180 * time.Second, PeerPresence{Status: PresenceOnline}},
		{"recent 3m", true, true, true, 181 * time.Second, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(5)}},
		{"recent 9m", true, true, true, 9*time.Minute + 59*time.Second, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(5)}},
		{"recent 10m", true, true, true, 10 * time.Minute, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(10)}},
		{"recent 16m", true, true, true, 16 * time.Minute, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(15)}},
		{"recent 45m", true, true, true, 45 * time.Minute, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(30)}},
		{"recent 1h59", true, true, true, 119 * time.Minute, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(60)}},
		{"recent 23h59", true, true, true, 24*time.Hour - time.Second, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(1380)}},
		{"day edge", true, true, true, 24 * time.Hour, PeerPresence{Status: PresenceRecent, InactiveMinutes: minutes(1380)}},
		{"older than a day", true, true, true, 24*time.Hour + time.Second, PeerPresence{Status: PresenceOffline}},
	} {
		got := projectPeerPresence(test.viewer, test.peer, test.known, test.inactive)
		if got.Status != test.want.Status ||
			(got.InactiveMinutes == nil) != (test.want.InactiveMinutes == nil) ||
			(got.InactiveMinutes != nil && *got.InactiveMinutes != *test.want.InactiveMinutes) {
			t.Fatalf("%s: got %+v (%v), want %+v", test.name, got, got.InactiveMinutes, test.want)
		}
	}
}

func TestPresenceServiceValidatesRateLimitsAndReportsCadence(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	repository.presence.state = PresenceState{SharePresence: false}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	if _, err := service.RecordPresence(ctx, AccessContext{}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	if _, err := service.UpdatePresence(ctx, AccessContext{}, PresenceSettingsInput{}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	access := testAccess(uuid.New())
	state, err := service.RecordPresence(ctx, access)
	if err != nil || state.SharePresence || state.HeartbeatAfterMS != 60_000 ||
		repository.presence.recordCalls != 1 {
		t.Fatalf("heartbeat state=%+v err=%v calls=%d", state, err, repository.presence.recordCalls)
	}
	repository.presence.state = PresenceState{SharePresence: true}
	state, err = service.UpdatePresence(ctx, access, PresenceSettingsInput{SharePresence: true})
	if err != nil || !state.SharePresence || state.HeartbeatAfterMS != 60_000 ||
		!repository.presence.updateShare || repository.presence.updateCalls != 1 {
		t.Fatalf("update state=%+v err=%v", state, err)
	}
	repositoryError := errors.New("presence store failed")
	repository.presence.err = repositoryError
	if _, err := service.RecordPresence(ctx, access); !errors.Is(err, repositoryError) {
		t.Fatalf("repository error surfaced as %v", err)
	}

	limited, err := NewService(&fakeRepository{})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 7, 2, 0, 0, 0, time.UTC)
	limited.presenceUpdates.now = func() time.Time { return now }
	for range presenceRateLimit {
		if _, err := limited.RecordPresence(ctx, access); err != nil {
			t.Fatalf("heartbeat within quota: %v", err)
		}
	}
	var quota *featurecontrol.QuotaExceededError
	if _, err := limited.UpdatePresence(ctx, access, PresenceSettingsInput{}); !errors.As(err, &quota) ||
		quota.Quota != actorPresenceRateQuota {
		t.Fatalf("over quota err=%v", err)
	}
	// Another actor keeps their own budget.
	if _, err := limited.RecordPresence(ctx, testAccess(access.TenantID)); err != nil {
		t.Fatalf("other actor: %v", err)
	}
}

func TestSendAndReadPiggybackPresenceAtMostOncePerMinute(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 7, 2, 0, 0, 0, time.UTC)
	service.presenceTouches.now = func() time.Time { return now }
	ctx := context.Background()
	access := testAccess(uuid.New())
	send := func() {
		t.Helper()
		if _, err := service.SendMessage(ctx, access, uuid.New(), SendMessageInput{
			ClientMessageID: uuid.New(), Content: "xin chào",
		}); err != nil {
			t.Fatal(err)
		}
	}
	send()
	send()
	if _, err := service.MarkRead(ctx, access, uuid.New(), uuid.New()); err != nil {
		t.Fatal(err)
	}
	if repository.presence.touchCalls != 1 {
		t.Fatalf("touches within a minute=%d, want 1", repository.presence.touchCalls)
	}
	now = now.Add(61 * time.Second)
	repository.presence.touchErr = errors.New("presence unavailable")
	if _, err := service.MarkRead(ctx, access, uuid.New(), uuid.New()); err != nil {
		t.Fatalf("a failed touch must not fail the read: %v", err)
	}
	if repository.presence.touchCalls != 2 {
		t.Fatalf("touches after a minute=%d, want 2", repository.presence.touchCalls)
	}
	// A failed send never counts as activity.
	now = now.Add(61 * time.Second)
	repository.sendError = ErrReadOnly
	if _, err := service.SendMessage(ctx, access, uuid.New(), SendMessageInput{
		ClientMessageID: uuid.New(), Content: "xin chào",
	}); !errors.Is(err, ErrReadOnly) {
		t.Fatalf("send err=%v", err)
	}
	if repository.presence.touchCalls != 2 {
		t.Fatalf("a failed send touched presence (%d)", repository.presence.touchCalls)
	}
	// A heartbeat spends the piggyback budget of the same minute.
	repository.sendError = nil
	if _, err := service.RecordPresence(ctx, access); err != nil {
		t.Fatal(err)
	}
	send()
	if repository.presence.touchCalls != 2 {
		t.Fatalf("send right after a heartbeat touched presence (%d)", repository.presence.touchCalls)
	}
}

func TestGetForwardsWatermarkAndRejectsNegativeSequence(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	access := testAccess(uuid.New())
	if _, err := service.Get(context.Background(), access, uuid.New(), GetInput{AfterSequence: -1}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("negative watermark err=%v", err)
	}
	if _, err := service.Get(context.Background(), access, uuid.New(), GetInput{AfterSequence: 41}); err != nil ||
		repository.getInput.AfterSequence != 41 {
		t.Fatalf("watermark=%d err=%v", repository.getInput.AfterSequence, err)
	}
}

func TestConversationUXFieldsSerializeOnlyWhenProjected(t *testing.T) {
	t.Parallel()
	base := Conversation{
		ID: uuid.New(), Kind: KindDirect, Title: "An", Participants: []Participant{},
		directPeerID: uuid.New(), directPeerActive: true,
	}
	encoded, err := json.Marshal(base)
	if err != nil {
		t.Fatal(err)
	}
	for _, absent := range []string{
		"peer_presence", "media_space_source_kind", "room_session_at", "room_ended_at",
		"shared_media_counts", "directPeer", "last_active",
	} {
		if strings.Contains(string(encoded), absent) {
			t.Fatalf("unprojected conversation serialized %q: %s", absent, encoded)
		}
	}
	minutes := 30
	sessionAt := time.Date(2026, 12, 5, 1, 0, 0, 0, time.UTC)
	sourceKind := "class_session"
	base.PeerPresence = &PeerPresence{Status: PresenceRecent, InactiveMinutes: &minutes}
	base.MediaSpaceSourceKind = &sourceKind
	base.RoomSessionAt = &sessionAt
	base.SharedMediaCounts = &SharedMediaCounts{Images: 3, Files: 2}
	encoded, err = json.Marshal(base)
	if err != nil {
		t.Fatal(err)
	}
	for _, required := range []string{
		`"peer_presence":{"status":"recent","inactive_minutes":30}`,
		`"media_space_source_kind":"class_session"`,
		`"room_session_at":"2026-12-05T01:00:00Z"`,
		`"shared_media_counts":{"images":3,"files":2}`,
	} {
		if !strings.Contains(string(encoded), required) {
			t.Fatalf("conversation JSON is missing %s: %s", required, encoded)
		}
	}
}

func TestPresenceRepositoryKeepsP408BoundaryAndNeverSerializesTimestamps(t *testing.T) {
	t.Parallel()
	source := readP408RepositorySource(t, "postgres_presence_repository.go")
	for _, forbidden := range []string{
		"audit.", "outbox.", "slog.", "log.", "fmt.Print",
		"DELETE FROM", "TRUNCATE",
	} {
		if strings.Contains(source, forbidden) {
			t.Fatalf("presence repository must not use %q", forbidden)
		}
	}
	for _, required := range []string{
		"presence.last_active_at < EXCLUDED.last_active_at - interval '60 seconds'",
		"WHERE presence.share_presence",
		"member.status = 'active'",
		"person.status = 'active'",
		"presence.tenant_id = $1",
		"viewer_mark.hidden",
		"attachment.state = 'attached'",
		"message.state = 'active'",
		"message.sequence > $3",
		"extract(epoch FROM now() - presence.last_active_at)",
	} {
		if !strings.Contains(source, required) {
			t.Fatalf("presence repository is missing %q", required)
		}
	}
	model := readP408RepositorySource(t, "presence_model.go")
	if strings.Contains(model, "time.Time `json") {
		t.Fatal("presence projection must never serialize a raw timestamp")
	}
	repository := readP408RepositorySource(t, "postgres_repository.go")
	for _, required := range []string{
		"LEFT JOIN tutorhub.class_sessions AS room_session",
		"room_session.id = room_space.source_class_session_id",
		"room_session.starts_at,",
		"study_meeting.starts_at,",
		"room_space.opened_at,",
		"room_space.created_at",
		"applySharedMediaCounts(",
	} {
		if !strings.Contains(repository, required) {
			t.Fatalf("conversation projection is missing %q", required)
		}
	}
	if strings.Count(repository, "LEFT JOIN tutorhub.class_sessions AS room_session") != 2 {
		t.Fatal("list and detail projections must both join the room's class session")
	}
	list := repository[strings.Index(repository, "func (repository *PostgresRepository) List("):strings.Index(repository, "func (repository *PostgresRepository) Get(")]
	if strings.Contains(list, "applySharedMediaCounts") {
		t.Fatal("list pages must not count shared media")
	}
}
