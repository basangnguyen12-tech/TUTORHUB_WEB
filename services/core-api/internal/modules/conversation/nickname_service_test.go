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

// MSG-NICKNAME-01 unit coverage: migration 000074, nickname normalization,
// service validation and rate limit, the optional JSON field and source
// guards (no audit/outbox/logging, no row removal).

type fakeNicknameRepository struct {
	calls          int
	conversationID uuid.UUID
	input          NicknameInput
	result         Conversation
	err            error
}

func (repository *fakeRepository) UpdateNickname(
	_ context.Context, _ AccessContext, conversationID uuid.UUID, input NicknameInput,
) (Conversation, error) {
	repository.nickname.calls++
	repository.nickname.conversationID = conversationID
	repository.nickname.input = input
	return repository.nickname.result, repository.nickname.err
}

func TestConversationNicknameMigrationCreatesExactTableAndRefusingRollback(t *testing.T) {
	t.Parallel()
	up := strings.Join(strings.Fields(readMigration(t, "000074_conversation_nicknames.up.sql")), " ")
	for _, required := range []string{
		"CREATE TABLE tutorhub.conversation_nicknames",
		"tenant_id uuid NOT NULL", "conversation_id uuid NOT NULL", "user_id uuid NOT NULL",
		"nickname text,",
		"updated_at timestamptz NOT NULL DEFAULT now()",
		"CONSTRAINT conversation_nicknames_pk PRIMARY KEY (tenant_id, conversation_id, user_id)",
		"FOREIGN KEY (tenant_id, conversation_id, user_id) REFERENCES tutorhub.conversation_members (tenant_id, conversation_id, user_id) ON DELETE CASCADE",
		"char_length(nickname) BETWEEN 1 AND 40",
		"nickname = btrim(nickname)",
		"nickname !~ '[[:cntrl:]]'",
		"REVOKE ALL ON TABLE tutorhub.conversation_nicknames FROM PUBLIC;",
	} {
		if !strings.Contains(up, required) {
			t.Fatalf("000074 up is missing %q", required)
		}
	}
	for _, forbidden := range []string{"GRANT ", "DELETE FROM", "TRUNCATE", "audit_events", "outbox_events"} {
		if strings.Contains(up, forbidden) {
			t.Fatalf("000074 up must not contain %q", forbidden)
		}
	}
	down := strings.Join(strings.Fields(readMigration(t, "000074_conversation_nicknames.down.sql")), " ")
	for _, required := range []string{
		"LOCK TABLE tutorhub.conversation_nicknames IN SHARE ROW EXCLUSIVE MODE",
		"WHERE nickname IS NOT NULL",
		"ERRCODE = 'restrict_violation'",
		"DROP TABLE tutorhub.conversation_nicknames;",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("000074 down is missing %q", required)
		}
	}
}

func TestNormalizeNicknameTrimsLimitsAndRejectsControls(t *testing.T) {
	t.Parallel()
	text := func(value string) *string { return &value }
	for _, blank := range []*string{nil, text(""), text("   "), text("\t\n")} {
		got, err := normalizeNickname(blank)
		if err != nil || got != nil {
			t.Fatalf("blank %v normalized to %v err=%v", blank, got, err)
		}
	}
	for input, want := range map[string]string{
		"  Cô My  ":                               "Cô My",
		"Bạn thân 👩‍👩‍👧":                          "Bạn thân 👩‍👩‍👧",
		strings.Repeat("ắ", maximumNicknameRunes): strings.Repeat("ắ", maximumNicknameRunes),
	} {
		got, err := normalizeNickname(text(input))
		if err != nil || got == nil || *got != want {
			t.Fatalf("normalize %q = %v err=%v", input, got, err)
		}
	}
	for _, invalid := range []string{
		strings.Repeat("a", maximumNicknameRunes+1),
		"My\u0000", "My\u0007bell", "line\nbreak", "\u202eyM", "My\u2066x",
		string([]byte{0xff, 0xfe}),
	} {
		if got, err := normalizeNickname(text(invalid)); !errors.Is(err, ErrInvalidInput) || got != nil {
			t.Fatalf("invalid %q normalized to %v err=%v", invalid, got, err)
		}
	}
}

func TestUpdateNicknameValidatesNormalizesAndRateLimits(t *testing.T) {
	t.Parallel()
	repository := &fakeRepository{}
	conversationID := uuid.New()
	nickname := "Cô My"
	repository.nickname.result = Conversation{
		ID: conversationID, Kind: KindDirect, ViewerNickname: &nickname,
		ViewerAccess: ViewerAccess{CanPostMessages: true},
	}
	service, err := NewService(repository)
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()
	raw := "  Cô My "
	if _, err := service.UpdateNickname(ctx, AccessContext{}, conversationID, NicknameInput{Nickname: &raw}); !errors.Is(err, ErrAccessDenied) {
		t.Fatalf("invalid access err=%v", err)
	}
	access := testAccess(uuid.New())
	if _, err := service.UpdateNickname(ctx, access, uuid.Nil, NicknameInput{Nickname: &raw}); !errors.Is(err, ErrNotFound) {
		t.Fatalf("nil conversation err=%v", err)
	}
	tooLong := strings.Repeat("x", maximumNicknameRunes+1)
	if _, err := service.UpdateNickname(ctx, access, conversationID, NicknameInput{Nickname: &tooLong}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("too long err=%v", err)
	}
	if repository.nickname.calls != 0 {
		t.Fatalf("rejected input reached the repository %d times", repository.nickname.calls)
	}
	item, err := service.UpdateNickname(ctx, access, conversationID, NicknameInput{Nickname: &raw})
	if err != nil || item.ViewerNickname == nil || *item.ViewerNickname != "Cô My" ||
		repository.nickname.calls != 1 || repository.nickname.conversationID != conversationID ||
		repository.nickname.input.Nickname == nil || *repository.nickname.input.Nickname != "Cô My" {
		t.Fatalf("update item=%+v err=%v fake=%+v", item, err, repository.nickname)
	}
	blank := "   "
	if _, err := service.UpdateNickname(ctx, access, conversationID, NicknameInput{Nickname: &blank}); err != nil ||
		repository.nickname.input.Nickname != nil {
		t.Fatalf("blank must clear: err=%v input=%+v", err, repository.nickname.input)
	}
	repositoryError := errors.New("nickname store failed")
	repository.nickname.err = repositoryError
	if _, err := service.UpdateNickname(ctx, access, conversationID, NicknameInput{}); !errors.Is(err, repositoryError) {
		t.Fatalf("repository error surfaced as %v", err)
	}

	limited, err := NewService(&fakeRepository{})
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 7, 2, 0, 0, 0, time.UTC)
	limited.nicknameUpdates.now = func() time.Time { return now }
	for range nicknameRateLimit {
		if _, err := limited.UpdateNickname(ctx, access, conversationID, NicknameInput{}); err != nil {
			t.Fatalf("update within quota: %v", err)
		}
	}
	var quota *featurecontrol.QuotaExceededError
	if _, err := limited.UpdateNickname(ctx, access, conversationID, NicknameInput{}); !errors.As(err, &quota) ||
		quota.Quota != actorNicknameRateQuota {
		t.Fatalf("over quota err=%v", err)
	}
	if _, err := limited.UpdateNickname(ctx, testAccess(access.TenantID), conversationID, NicknameInput{}); err != nil {
		t.Fatalf("other actor: %v", err)
	}
}

func TestViewerNicknameSerializesOnlyWhenSet(t *testing.T) {
	t.Parallel()
	plain, err := json.Marshal(Conversation{ID: uuid.New(), Kind: KindDirect, Participants: []Participant{}})
	if err != nil || strings.Contains(string(plain), "viewer_nickname") {
		t.Fatalf("unset nickname serialized: %s err=%v", plain, err)
	}
	nickname := "Cô My"
	named, err := json.Marshal(Conversation{
		ID: uuid.New(), Kind: KindDirect, Participants: []Participant{}, ViewerNickname: &nickname,
	})
	if err != nil || !strings.Contains(string(named), `"viewer_nickname":"Cô My"`) {
		t.Fatalf("nickname not serialized: %s err=%v", named, err)
	}
}

func TestNicknameRepositoryKeepsP408BoundaryAndViewerScope(t *testing.T) {
	t.Parallel()
	source := readP408RepositorySource(t, "postgres_nickname_repository.go")
	for _, forbidden := range []string{
		"audit.", "outbox.", "slog.", "log.", "fmt.Print", "DELETE FROM", "TRUNCATE", "activity_seq",
	} {
		if strings.Contains(source, forbidden) {
			t.Fatalf("nickname repository must not use %q", forbidden)
		}
	}
	for _, required := range []string{
		"nickname.tenant_id = $1",
		"nickname.user_id = $2",
		"nickname.nickname IS NOT NULL",
		"items[index].Kind == KindDirect",
		"kind != KindDirect",
		"ErrNicknameDirectOnly",
		"SET nickname = NULL",
		"WHERE nickname.nickname IS DISTINCT FROM EXCLUDED.nickname",
		"featurecontrol.FeatureConversations",
	} {
		if !strings.Contains(source, required) {
			t.Fatalf("nickname repository is missing %q", required)
		}
	}
	projections := readP408RepositorySource(t, "postgres_class_settings_repository.go")
	if !strings.Contains(projections, "applyViewerNicknames(ctx, transaction, access, items)") {
		t.Fatal("every conversation projection must apply the viewer nickname")
	}
	service := readP408RepositorySource(t, "nickname_service.go")
	for _, forbidden := range []string{"slog.", "log.", "fmt.Print"} {
		if strings.Contains(service, forbidden) {
			t.Fatalf("nickname service must not log (%q)", forbidden)
		}
	}
}
