package main

import (
	"errors"
	"net"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

// The fixture lives in a single rolled-back transaction on the migrated PG17 test database.
func TestLavieQuoteConversationPostgres(t *testing.T) {
	dsn := os.Getenv("DATABASE_MIGRATION_URL")
	if dsn == "" {
		t.Skip("requires disposable PostgreSQL")
	}
	cfg, err := pgx.ParseConfig(dsn)
	if err != nil || (cfg.Host != "localhost" && !net.ParseIP(cfg.Host).IsLoopback()) {
		t.Skip("requires loopback PostgreSQL")
	}
	ctx := t.Context()
	conn, err := pgx.ConnectConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close(ctx)
	tx, err := conn.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := tx.Exec(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	tenant, author, peer, outsider := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	exec("INSERT INTO tutorhub.tenants(id,slug,name,locale,timezone,status) VALUES($1,$2,'Quote test','vi','UTC','active')", tenant, "lv-"+tenant.String())
	for _, id := range []uuid.UUID{author, peer, outsider} {
		exec("INSERT INTO tutorhub.users(id,email,display_name,locale,timezone,status) VALUES($1,$2,'Fixture Author','vi','UTC','active')", id, id.String()+"@example.test")
		exec("INSERT INTO tutorhub.memberships(tenant_id,user_id,role,status,joined_at) VALUES($1,$2,'student','active',now())", tenant, id)
	}
	ref := lavie.QuoteRef{ConversationID: uuid.New(), MessageID: uuid.New()}
	exec(`INSERT INTO tutorhub.conversations(id,tenant_id,kind,direct_user_low_id,direct_user_high_id,created_by_user_id)
		VALUES($1,$2,'direct',least($3::uuid,$4::uuid),greatest($3::uuid,$4::uuid),$3)`, ref.ConversationID, tenant, author, peer)
	exec(`INSERT INTO tutorhub.messages(id,tenant_id,conversation_id,author_user_id,client_message_id,sequence,request_fingerprint,content)
		VALUES($1,$2,$3,$4,gen_random_uuid(),1,decode(repeat('ab',32),'hex'),$5)`, ref.MessageID, tenant, ref.ConversationID, author, "```go\nvar n = 1\n```")
	controls, err := featurecontrol.NewPostgresRepository(tx, 5*time.Second, policy.NewEngine(), featurecontrol.NewDefaultCatalog())
	if err != nil {
		t.Fatal(err)
	}
	repo, err := conversation.NewPostgresRepository(tx, 5*time.Second, policy.NewEngine(), controls)
	if err != nil {
		t.Fatal(err)
	}
	service, err := conversation.NewService(repo)
	if err != nil {
		t.Fatal(err)
	}
	reader := conversationQuotes{service}
	read := func(id uuid.UUID) (lavie.QuoteSource, error) {
		return reader.ReadQuote(ctx, lavie.Actor{User: id, Tenant: tenant, OrganizationRole: "student"}, ref)
	}
	if quote, err := read(peer); err != nil || quote.Kind != "code" || quote.Text != "var n = 1" || quote.AuthorName != "Fixture Author" {
		t.Fatalf("active quote: %+v %v", quote, err)
	}
	if _, err := read(outsider); !errors.Is(err, lavie.ErrMissing) {
		t.Fatalf("inaccessible conversation: %v", err)
	}
	exec(`INSERT INTO tutorhub.message_user_marks(tenant_id,user_id,conversation_id,message_id,hidden,hidden_at,created_at,updated_at)
		VALUES($1,$2,$3,$4,true,now(),now(),now())`, tenant, peer, ref.ConversationID, ref.MessageID)
	if _, err := read(peer); !errors.Is(err, lavie.ErrMissing) {
		t.Fatalf("hidden message: %v", err)
	}
	for _, kind := range []string{"recalled", "moderated"} {
		exec("UPDATE tutorhub.messages SET state='deleted',content=NULL,deleted_at=now(),updated_at=now(),deleted_by_user_id=$2,deletion_kind=$3,version=version+1 WHERE id=$1", ref.MessageID, author, kind)
		if _, err := read(author); !errors.Is(err, lavie.ErrMessageUnavailable) {
			t.Fatalf("%s message: %v", kind, err)
		}
	}
}

func TestFeatureControlGuardrailsOmitFeaturesThatAreNotForcedOff(t *testing.T) {
	t.Parallel()

	configuration := config.FeatureControlConfig{
		DisableClassManagement:                        true,
		EnableClassroomMediaRooms:                     true,
		EnableInstantStudyRooms:                       true,
		EnableClassroomWhiteboards:                    true,
		EnableClassroomCodeCollaboration:              true,
		EnableCodeSnippetLibrary:                      true,
		EnableClassroomFilesTool:                      true,
		EnableClassroomPDFCollaboration:               true,
		MaxMembers:                                    10_000,
		MaxActiveClasses:                              1_000,
		MaxInviteCreationsPerHour:                     10_000,
		MaxActiveAvailabilityPolls:                    200,
		MaxAvailabilityPollRangeDays:                  90,
		MaxAvailabilityPollSlots:                      1_000,
		MaxAvailabilityPollParticipants:               500,
		MaxAvailabilityPollCreationsPerHour:           200,
		MaxAvailabilityPollCapabilityCreationsPerHour: 1_000,
		MaxActiveStudyMeetings:                        200,
		MaxStudyMeetingCreationsPerHour:               200,
		MaxMessagesPerTenant:                          10_000_000,
		MaxMessageSendsPerHour:                        100_000,
		MaxFilesPerTenant:                             1_000_000,
		MaxFileBytesPerTenant:                         1_099_511_627_776,
		MaxSingleFileBytes:                            5_368_709_120,
		MaxFileUploadIntentsPerHour:                   100_000,
		MaxActiveMediaSpaces:                          100,
		MaxMediaParticipantsPerSpace:                  50,
		MaxActiveMediaParticipants:                    500,
		MaxMediaSpaceStartsPerHour:                    200,
		MaxWhiteboardDocumentsPerTenant:               100,
		MaxWhiteboardConnectionsPerTenant:             100,
		MaxWhiteboardStorageBytesPerTenant:            10_737_418_240,
		MaxWhiteboardOperationsPerMinute:              60_000,
	}
	guardrails := featureControlGuardrails(configuration)

	if len(guardrails.ForcedOffFeatures) != 4 || !guardrails.ForcedOffFeatures[featurecontrol.FeatureLavieAI] ||
		!guardrails.ForcedOffFeatures[featurecontrol.FeatureClassManagement] {
		t.Fatalf("unexpected forced-off feature map: %+v", guardrails.ForcedOffFeatures)
	}
	if !guardrails.ForcedOffFeatures[featurecontrol.FeatureInAppNotifications] {
		t.Fatalf("notification visibility must fail closed by default: %+v", guardrails.ForcedOffFeatures)
	}
	if !guardrails.ForcedOffFeatures[featurecontrol.FeatureClassSessionRecurrence] {
		t.Fatalf("recurrence visibility must fail closed by default: %+v", guardrails.ForcedOffFeatures)
	}
	if _, err := featurecontrol.NewCatalog(guardrails); err != nil {
		t.Fatalf("valid runtime configuration must initialize the catalog: %v", err)
	}
}

func TestFeatureControlGuardrailsForceOffClassSessionScheduling(t *testing.T) {
	t.Parallel()

	guardrails := featureControlGuardrails(config.FeatureControlConfig{
		DisableClassSessionScheduling:                 true,
		EnableLavieAI:                                 true,
		EnableClassSessionRecurrence:                  true,
		EnableInAppNotifications:                      true,
		EnableClassroomMediaRooms:                     true,
		EnableInstantStudyRooms:                       true,
		EnableClassroomWhiteboards:                    true,
		EnableClassroomCodeCollaboration:              true,
		EnableCodeSnippetLibrary:                      true,
		EnableClassroomFilesTool:                      true,
		EnableClassroomPDFCollaboration:               true,
		MaxMembers:                                    10_000,
		MaxActiveClasses:                              1_000,
		MaxInviteCreationsPerHour:                     10_000,
		MaxActiveAvailabilityPolls:                    200,
		MaxAvailabilityPollRangeDays:                  90,
		MaxAvailabilityPollSlots:                      1_000,
		MaxAvailabilityPollParticipants:               500,
		MaxAvailabilityPollCreationsPerHour:           200,
		MaxAvailabilityPollCapabilityCreationsPerHour: 1_000,
		MaxActiveStudyMeetings:                        200,
		MaxStudyMeetingCreationsPerHour:               200,
		MaxMessagesPerTenant:                          10_000_000,
		MaxMessageSendsPerHour:                        100_000,
		MaxFilesPerTenant:                             1_000_000,
		MaxFileBytesPerTenant:                         1_099_511_627_776,
		MaxSingleFileBytes:                            5_368_709_120,
		MaxFileUploadIntentsPerHour:                   100_000,
	})

	if len(guardrails.ForcedOffFeatures) != 1 ||
		!guardrails.ForcedOffFeatures[featurecontrol.FeatureClassSessionScheduling] {
		t.Fatalf(
			"class session scheduling kill-switch was not mapped exactly: %+v",
			guardrails.ForcedOffFeatures,
		)
	}
}

func TestFeatureControlGuardrailsForceOffConversations(t *testing.T) {
	t.Parallel()

	guardrails := featureControlGuardrails(config.FeatureControlConfig{
		DisableConversations:                          true,
		EnableLavieAI:                                 true,
		EnableClassSessionRecurrence:                  true,
		EnableInAppNotifications:                      true,
		EnableClassroomMediaRooms:                     true,
		EnableInstantStudyRooms:                       true,
		EnableClassroomWhiteboards:                    true,
		EnableClassroomCodeCollaboration:              true,
		EnableCodeSnippetLibrary:                      true,
		EnableClassroomFilesTool:                      true,
		EnableClassroomPDFCollaboration:               true,
		MaxMembers:                                    10_000,
		MaxActiveClasses:                              1_000,
		MaxInviteCreationsPerHour:                     10_000,
		MaxActiveAvailabilityPolls:                    200,
		MaxAvailabilityPollRangeDays:                  90,
		MaxAvailabilityPollSlots:                      1_000,
		MaxAvailabilityPollParticipants:               500,
		MaxAvailabilityPollCreationsPerHour:           200,
		MaxAvailabilityPollCapabilityCreationsPerHour: 1_000,
		MaxActiveStudyMeetings:                        200,
		MaxStudyMeetingCreationsPerHour:               200,
		MaxMessagesPerTenant:                          10_000_000,
		MaxMessageSendsPerHour:                        100_000,
		MaxFilesPerTenant:                             1_000_000,
		MaxFileBytesPerTenant:                         1_099_511_627_776,
		MaxSingleFileBytes:                            5_368_709_120,
		MaxFileUploadIntentsPerHour:                   100_000,
	})

	if len(guardrails.ForcedOffFeatures) != 1 ||
		!guardrails.ForcedOffFeatures[featurecontrol.FeatureConversations] {
		t.Fatalf("conversation kill-switch was not mapped exactly: %+v", guardrails.ForcedOffFeatures)
	}
}

func TestFeatureControlGuardrailsForceOffMediaAndApplyCeilings(t *testing.T) {
	t.Parallel()

	guardrails := featureControlGuardrails(config.FeatureControlConfig{
		EnableLavieAI:                    true,
		EnableClassSessionRecurrence:     true,
		EnableInAppNotifications:         true,
		EnableClassroomWhiteboards:       true,
		EnableClassroomCodeCollaboration: true,
		EnableCodeSnippetLibrary:         true,
		EnableClassroomFilesTool:         true,
		EnableClassroomPDFCollaboration:  true,
		MaxActiveMediaSpaces:             80,
		MaxMediaParticipantsPerSpace:     40,
		MaxActiveMediaParticipants:       400,
		MaxMediaSpaceStartsPerHour:       150,
	})
	if len(guardrails.ForcedOffFeatures) != 2 ||
		!guardrails.ForcedOffFeatures[featurecontrol.FeatureClassroomMediaRooms] ||
		!guardrails.ForcedOffFeatures[featurecontrol.FeatureInstantStudyRooms] {
		t.Fatalf("media features must fail closed: %+v", guardrails.ForcedOffFeatures)
	}
	wantCeilings := map[featurecontrol.QuotaKey]int64{
		featurecontrol.QuotaActiveMediaSpaces:         80,
		featurecontrol.QuotaMediaParticipantsPerSpace: 40,
		featurecontrol.QuotaActiveMediaParticipants:   400,
		featurecontrol.QuotaMediaSpaceStartsPerHour:   150,
	}
	for key, want := range wantCeilings {
		if got := guardrails.QuotaCeilings[key]; got != want {
			t.Fatalf("media quota ceiling %q = %d, want %d", key, got, want)
		}
	}

	enabled := featureControlGuardrails(config.FeatureControlConfig{
		EnableClassSessionRecurrence:     true,
		EnableInAppNotifications:         true,
		EnableClassroomMediaRooms:        true,
		EnableInstantStudyRooms:          true,
		EnableClassroomWhiteboards:       true,
		EnableClassroomCodeCollaboration: true,
		EnableCodeSnippetLibrary:         true,
		EnableClassroomFilesTool:         true,
		EnableClassroomPDFCollaboration:  true,
	})
	if enabled.ForcedOffFeatures[featurecontrol.FeatureClassroomMediaRooms] ||
		enabled.ForcedOffFeatures[featurecontrol.FeatureInstantStudyRooms] {
		t.Fatalf("explicitly enabled media guardrails were forced off: %+v", enabled.ForcedOffFeatures)
	}
}

func TestFeatureControlGuardrailsForceOffClassroomWhiteboards(t *testing.T) {
	t.Parallel()

	guardrails := featureControlGuardrails(config.FeatureControlConfig{
		EnableLavieAI:                    true,
		EnableClassSessionRecurrence:     true,
		EnableInAppNotifications:         true,
		EnableClassroomMediaRooms:        true,
		EnableInstantStudyRooms:          true,
		EnableClassroomWhiteboards:       false,
		EnableClassroomCodeCollaboration: true,
		EnableCodeSnippetLibrary:         true,
		EnableClassroomFilesTool:         true,
		EnableClassroomPDFCollaboration:  true,
	})
	if len(guardrails.ForcedOffFeatures) != 1 ||
		!guardrails.ForcedOffFeatures[featurecontrol.FeatureClassroomWhiteboards] {
		t.Fatalf("whiteboard deployment force-off was not mapped exactly: %+v", guardrails.ForcedOffFeatures)
	}
}

func TestFeatureControlGuardrailsMapClassroomCodeKillSwitches(t *testing.T) {
	t.Parallel()

	defaults := featureControlGuardrails(config.FeatureControlConfig{})
	if defaults.ForcedOffFeatures[featurecontrol.FeatureClassroomCodeTool] {
		t.Fatalf("personal code tool must stay on by default: %+v", defaults.ForcedOffFeatures)
	}
	if !defaults.ForcedOffFeatures[featurecontrol.FeatureClassroomCodeCollaboration] {
		t.Fatalf("shared code collaboration must be force-off by default: %+v", defaults.ForcedOffFeatures)
	}

	disabled := featureControlGuardrails(config.FeatureControlConfig{
		DisableClassroomCodeTool:         true,
		EnableClassroomCodeCollaboration: true,
		EnableCodeSnippetLibrary:         true,
		EnableClassroomFilesTool:         true,
		EnableClassroomPDFCollaboration:  true,
	})
	if !disabled.ForcedOffFeatures[featurecontrol.FeatureClassroomCodeTool] ||
		disabled.ForcedOffFeatures[featurecontrol.FeatureClassroomCodeCollaboration] {
		t.Fatalf("code kill-switches were not mapped exactly: %+v", disabled.ForcedOffFeatures)
	}
}

func TestFeatureControlGuardrailsMapWhiteboardCanaryTenantAllowlist(t *testing.T) {
	t.Parallel()

	firstTenantID := uuid.MustParse("10000000-0000-4000-8000-000000000001")
	configuration := config.FeatureControlConfig{
		EnableClassSessionRecurrence:       true,
		EnableInAppNotifications:           true,
		EnableClassroomMediaRooms:          true,
		EnableInstantStudyRooms:            true,
		EnableClassroomWhiteboards:         true,
		EnableClassroomCodeCollaboration:   true,
		EnableCodeSnippetLibrary:           true,
		EnableClassroomFilesTool:           true,
		EnableClassroomPDFCollaboration:    true,
		ClassroomWhiteboardCanaryTenantIDs: []uuid.UUID{firstTenantID},
	}
	guardrails := featureControlGuardrails(configuration)
	allowlist := guardrails.TenantAllowlists[featurecontrol.FeatureClassroomWhiteboards]
	if len(allowlist) != 1 || allowlist[0] != firstTenantID {
		t.Fatalf("whiteboard canary allowlist was not mapped exactly: %v", allowlist)
	}
	wantCeilings := map[featurecontrol.QuotaKey]int64{
		featurecontrol.QuotaWhiteboardDocumentsPerTenant:    2,
		featurecontrol.QuotaWhiteboardConnectionsPerTenant:  10,
		featurecontrol.QuotaWhiteboardStorageBytesPerTenant: 64 * 1024 * 1024,
		featurecontrol.QuotaWhiteboardOperationsPerMinute:   600,
	}
	for key, want := range wantCeilings {
		ceilings := guardrails.TenantQuotaCeilings[key]
		if len(ceilings) != 1 || ceilings[firstTenantID] != want {
			t.Fatalf("whiteboard canary quota %q = %v, want exact tenant ceiling %d", key, ceilings, want)
		}
	}

	configuration.ClassroomWhiteboardCanaryTenantIDs[0] = uuid.MustParse(
		"10000000-0000-4000-8000-000000000003",
	)
	if allowlist[0] != firstTenantID {
		t.Fatalf("runtime guardrails retained caller-owned allowlist storage: %v", allowlist)
	}
	if guardrails.TenantQuotaCeilings[featurecontrol.QuotaWhiteboardDocumentsPerTenant][firstTenantID] != 2 {
		t.Fatal("runtime guardrails retained caller-owned quota tenant identity")
	}
}

func TestFeatureControlGuardrailsMapP520ExactTwoRampQuotaCeilings(t *testing.T) {
	t.Parallel()

	firstTenantID := uuid.MustParse("10000000-0000-4000-8000-000000000001")
	secondTenantID := uuid.MustParse("10000000-0000-4000-8000-000000000002")
	configuration := config.FeatureControlConfig{
		EnableClassSessionRecurrence:       true,
		EnableInAppNotifications:           true,
		EnableClassroomMediaRooms:          true,
		EnableInstantStudyRooms:            true,
		EnableClassroomWhiteboards:         true,
		EnableClassroomCodeCollaboration:   true,
		EnableCodeSnippetLibrary:           true,
		EnableClassroomFilesTool:           true,
		EnableClassroomPDFCollaboration:    true,
		EnableClassroomWhiteboardRamp:      true,
		ClassroomWhiteboardCanaryTenantIDs: []uuid.UUID{firstTenantID, secondTenantID},
	}
	guardrails := featureControlGuardrails(configuration)
	allowlist := guardrails.TenantAllowlists[featurecontrol.FeatureClassroomWhiteboards]
	if len(allowlist) != 2 ||
		allowlist[0] != firstTenantID ||
		allowlist[1] != secondTenantID {
		t.Fatalf("whiteboard ramp allowlist was not mapped exactly: %v", allowlist)
	}
	wantCeilings := map[featurecontrol.QuotaKey]int64{
		featurecontrol.QuotaWhiteboardDocumentsPerTenant:    2,
		featurecontrol.QuotaWhiteboardConnectionsPerTenant:  10,
		featurecontrol.QuotaWhiteboardStorageBytesPerTenant: 64 * 1024 * 1024,
		featurecontrol.QuotaWhiteboardOperationsPerMinute:   600,
	}
	for key, want := range wantCeilings {
		ceilings := guardrails.TenantQuotaCeilings[key]
		if len(ceilings) != 2 ||
			ceilings[firstTenantID] != want ||
			ceilings[secondTenantID] != want {
			t.Fatalf("whiteboard ramp quota %q = %v, want exact-two ceiling %d", key, ceilings, want)
		}
	}

	configuration.ClassroomWhiteboardCanaryTenantIDs[0] = uuid.MustParse(
		"10000000-0000-4000-8000-000000000003",
	)
	if allowlist[0] != firstTenantID ||
		guardrails.TenantQuotaCeilings[featurecontrol.QuotaWhiteboardDocumentsPerTenant][firstTenantID] != 2 {
		t.Fatal("runtime ramp guardrails retained caller-owned tenant storage")
	}
}

func TestFeatureControlGuardrailsLiftCanaryQuotaClampInWhiteboardRollout(t *testing.T) {
	t.Parallel()

	firstTenantID := uuid.MustParse("10000000-0000-4000-8000-000000000001")
	secondTenantID := uuid.MustParse("10000000-0000-4000-8000-000000000002")
	allowlisted := featureControlGuardrails(config.FeatureControlConfig{
		EnableClassroomWhiteboards:         true,
		EnableClassroomWhiteboardRollout:   true,
		ClassroomWhiteboardCanaryTenantIDs: []uuid.UUID{firstTenantID, secondTenantID},
		MaxWhiteboardDocumentsPerTenant:    100,
	})
	if len(allowlisted.TenantQuotaCeilings) != 0 {
		t.Fatalf("rollout mode must lift low canary quota clamps: %+v", allowlisted.TenantQuotaCeilings)
	}
	if len(allowlisted.TenantAllowlists[featurecontrol.FeatureClassroomWhiteboards]) != 2 {
		t.Fatalf("rollout mode with explicit tenant IDs must preserve allowlist: %+v", allowlisted.TenantAllowlists)
	}

	perTenant := featureControlGuardrails(config.FeatureControlConfig{
		EnableClassroomWhiteboards:       true,
		EnableClassroomWhiteboardRollout: true,
		MaxWhiteboardDocumentsPerTenant:  100,
	})
	if _, guarded := perTenant.TenantAllowlists[featurecontrol.FeatureClassroomWhiteboards]; guarded {
		t.Fatalf("rollout mode with empty allowlist must defer to tenant overrides: %+v", perTenant.TenantAllowlists)
	}
}

func TestAvailabilityPollFeatureFailsClosedWithoutProtectedData(t *testing.T) {
	t.Parallel()

	configuration := featureControlsWithRuntimePrerequisites(
		config.FeatureControlConfig{DisableAvailabilityPolls: false},
		false,
		true,
	)
	if !configuration.DisableAvailabilityPolls {
		t.Fatal("availability polls must be forced off when their protected-data runtime is absent")
	}
	configured := featureControlsWithRuntimePrerequisites(
		config.FeatureControlConfig{DisableAvailabilityPolls: false},
		true,
		true,
	)
	if configured.DisableAvailabilityPolls {
		t.Fatal("configured protected data must not force the availability feature off")
	}
}

func TestFileUploadFeatureFailsClosedWithoutObjectStorage(t *testing.T) {
	t.Parallel()

	configuration := featureControlsWithRuntimePrerequisites(
		config.FeatureControlConfig{},
		true,
		false,
	)
	if !configuration.DisableFileUploads {
		t.Fatal("file uploads must be forced off when object storage is absent")
	}
	configured := featureControlsWithRuntimePrerequisites(
		config.FeatureControlConfig{},
		true,
		true,
	)
	if configured.DisableFileUploads {
		t.Fatal("configured object storage must not force file uploads off")
	}
}

func TestFeatureControlGuardrailsForceOffClassroomFilesToolByDefault(t *testing.T) {
	t.Parallel()

	defaults := featureControlGuardrails(config.FeatureControlConfig{})
	if !defaults.ForcedOffFeatures[featurecontrol.FeatureClassroomFilesTool] {
		t.Fatalf("classroom files tool must be force-off by default: %+v", defaults.ForcedOffFeatures)
	}
	enabled := featureControlGuardrails(config.FeatureControlConfig{EnableClassroomFilesTool: true})
	if enabled.ForcedOffFeatures[featurecontrol.FeatureClassroomFilesTool] {
		t.Fatalf("explicitly enabled classroom files tool was forced off: %+v", enabled.ForcedOffFeatures)
	}
}

func TestFeatureControlGuardrailsForceOffClassroomPDFCollaborationByDefault(t *testing.T) {
	t.Parallel()

	defaults := featureControlGuardrails(config.FeatureControlConfig{})
	if !defaults.ForcedOffFeatures[featurecontrol.FeatureClassroomPDFCollaboration] {
		t.Fatalf("classroom PDF collaboration must be force-off by default: %+v", defaults.ForcedOffFeatures)
	}
	enabled := featureControlGuardrails(config.FeatureControlConfig{EnableClassroomPDFCollaboration: true})
	if enabled.ForcedOffFeatures[featurecontrol.FeatureClassroomPDFCollaboration] {
		t.Fatalf("explicitly enabled classroom PDF collaboration was forced off: %+v", enabled.ForcedOffFeatures)
	}
}
