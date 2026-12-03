package featurecontrol

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

func TestFeatureControlMigrationKeepsTypedNormalizedAndHashedStorage(t *testing.T) {
	t.Parallel()

	contents, err := os.ReadFile(filepath.Join(
		"..", "..", "..", "migrations", "000012_tenant_feature_controls.up.sql",
	))
	if err != nil {
		t.Fatalf("read feature control migration: %v", err)
	}
	sql := string(contents)
	for _, required := range []string{
		"tenant_feature_control_revisions",
		"tenant_feature_overrides",
		"tenant_quota_overrides",
		"tenant_quota_windows",
		"rate_limit_windows",
		"octet_length(bucket_hash) = 32",
		"membership_invitations",
		"class_management",
		"class_invite_links",
		"invite_creations_per_hour",
	} {
		if !strings.Contains(sql, required) {
			t.Fatalf("migration is missing %q", required)
		}
	}
	if strings.Contains(sql, "ip_address") || strings.Contains(sql, "remote_addr") {
		t.Fatal("rate-limit migration must not persist raw client addresses")
	}
}

func TestWhiteboardFeatureQuotaMigrationIsForwardOnlyAndBounded(t *testing.T) {
	t.Parallel()

	migrations := filepath.Join("..", "..", "..", "migrations")
	upContents, err := os.ReadFile(filepath.Join(
		migrations, "000041_whiteboard_feature_quota_controls.up.sql",
	))
	if err != nil {
		t.Fatalf("read whiteboard feature quota migration: %v", err)
	}
	downContents, err := os.ReadFile(filepath.Join(
		migrations, "000041_whiteboard_feature_quota_controls.down.sql",
	))
	if err != nil {
		t.Fatalf("read whiteboard feature quota rollback: %v", err)
	}
	up := string(upContents)
	down := string(downContents)
	for _, required := range []string{
		"classroom_whiteboards",
		"whiteboard_documents_per_tenant",
		"whiteboard_connections_per_tenant",
		"whiteboard_storage_bytes_per_tenant",
		"whiteboard_operations_per_minute",
		"limit_value BETWEEN 1 AND 100",
		"limit_value BETWEEN 1 AND 10737418240",
		"limit_value BETWEEN 1 AND 60000",
	} {
		if !strings.Contains(up, required) {
			t.Fatalf("whiteboard feature quota migration is missing %q", required)
		}
	}
	if strings.Contains(strings.ToUpper(up), "DELETE FROM") {
		t.Fatal("forward whiteboard feature quota migration must not delete data")
	}
	for _, forbidden := range []string{
		"document_content", "provider_credential", "user_id", "access_token",
	} {
		if strings.Contains(strings.ToLower(up), forbidden) {
			t.Fatalf("whiteboard feature quota migration contains forbidden field %q", forbidden)
		}
	}
	for _, required := range []string{
		"DELETE FROM tutorhub.tenant_feature_overrides",
		"DELETE FROM tutorhub.tenant_quota_overrides",
		"classroom_whiteboards",
		"whiteboard_operations_per_minute",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("whiteboard feature quota rollback is missing %q", required)
		}
	}
}

func TestCodeWorkspaceFeatureMigrationExtendsAndRestoresFeatureAllowlist(t *testing.T) {
	t.Parallel()

	migrations := filepath.Join("..", "..", "..", "migrations")
	upContents, err := os.ReadFile(filepath.Join(migrations, "000054_code_workspace_collaboration.up.sql"))
	if err != nil {
		t.Fatalf("read code workspace feature migration: %v", err)
	}
	downContents, err := os.ReadFile(filepath.Join(migrations, "000054_code_workspace_collaboration.down.sql"))
	if err != nil {
		t.Fatalf("read code workspace feature rollback: %v", err)
	}
	up := string(upContents)
	down := string(downContents)
	for _, key := range []FeatureKey{FeatureClassroomCodeTool, FeatureClassroomCodeCollaboration} {
		if _, ok := NewDefaultCatalog().FeatureDefinition(key); !ok {
			t.Fatalf("catalog is missing %q", key)
		}
		if !strings.Contains(up, "'"+string(key)+"'") {
			t.Fatalf("feature override allowlist is missing %q", key)
		}
	}
	for _, required := range []string{
		"DROP CONSTRAINT tenant_feature_overrides_key_valid",
		"ADD CONSTRAINT tenant_feature_overrides_key_valid CHECK",
		"'classroom_whiteboards'",
	} {
		if !strings.Contains(up, required) || !strings.Contains(down, required) {
			t.Fatalf("code workspace feature migration pair is missing %q", required)
		}
	}
	if strings.Contains(strings.ToUpper(up), "DELETE FROM") {
		t.Fatal("forward code workspace migration must not delete data")
	}
	if !strings.Contains(down, "DELETE FROM tutorhub.tenant_feature_overrides") {
		t.Fatal("rollback must remove overrides for the withdrawn feature keys")
	}
}

func TestCodeSnippetLibraryFeatureQuotaMigrationExtendsAndRestoresAllowlists(t *testing.T) {
	t.Parallel()

	migrations := filepath.Join("..", "..", "..", "migrations")
	upContents, err := os.ReadFile(filepath.Join(migrations, "000055_code_snippets_and_scratchpads.up.sql"))
	if err != nil {
		t.Fatalf("read code snippet library migration: %v", err)
	}
	downContents, err := os.ReadFile(filepath.Join(migrations, "000055_code_snippets_and_scratchpads.down.sql"))
	if err != nil {
		t.Fatalf("read code snippet library rollback: %v", err)
	}
	up := string(upContents)
	down := string(downContents)
	catalog := NewDefaultCatalog()
	if definition, ok := catalog.FeatureDefinition(FeatureCodeSnippetLibrary); !ok || definition.DefaultEnabled {
		t.Fatalf("code_snippet_library must exist and default off: %+v", definition)
	}
	if !strings.Contains(up, "'"+string(FeatureCodeSnippetLibrary)+"'") {
		t.Fatal("feature override allowlist is missing code_snippet_library")
	}
	for key, bound := range map[QuotaKey]string{
		QuotaCodeSnippetsPerMember:     "limit_value BETWEEN 1 AND 1000)",
		QuotaCodeStorageBytesPerTenant: "limit_value BETWEEN 1 AND 524288000)",
	} {
		definition, ok := catalog.QuotaDefinition(key)
		if !ok {
			t.Fatalf("catalog is missing quota %q", key)
		}
		fragment := "(quota_key = '" + string(key) + "' AND " + bound
		if !strings.Contains(up, fragment) {
			t.Fatalf("quota override bounds are missing %q", fragment)
		}
		if !strings.Contains(bound, strconv.FormatInt(definition.MaximumLimit, 10)) {
			t.Fatalf("migration bound for %q drifted from catalog maximum %d", key, definition.MaximumLimit)
		}
		if strings.Contains(down, "(quota_key = '"+string(key)+"' AND") {
			t.Fatalf("rollback must restore the pre-000055 quota bounds without %q", key)
		}
	}
	// Every previously valid key must survive the forward constraint rewrite.
	for _, key := range QuotaKeys() {
		if key == QuotaLavieDeepRunsPerMemberPerDay || key == QuotaLavieRunsPerMemberPerDay || key == QuotaLavieTokensPerTenantPerMonth || key == QuotaLavieVoiceMinutesPerMemberPerDay || key == QuotaLavieImagesPerMemberPerDay {
			continue // introduced by the Lavie migrations
		}
		if !strings.Contains(up, "'"+string(key)+"'") {
			t.Fatalf("forward quota allowlist dropped %q", key)
		}
	}
	for _, definition := range catalog.Features() {
		if featuresIntroducedAfter000055[definition.Key] {
			continue
		}
		if !strings.Contains(up, "'"+string(definition.Key)+"'") {
			t.Fatalf("forward feature allowlist dropped %q", definition.Key)
		}
	}
	if strings.Contains(strings.ToUpper(up), "DELETE FROM") {
		t.Fatal("forward code snippet library migration must not delete data")
	}
	for _, required := range []string{
		"DELETE FROM tutorhub.tenant_feature_overrides",
		"WHERE feature_key = 'code_snippet_library'",
		"DELETE FROM tutorhub.tenant_quota_overrides",
		"'code_snippets_per_member', 'code_storage_bytes_per_tenant'",
		"'classroom_code_collaboration'",
		"'whiteboard_operations_per_minute'",
	} {
		if !strings.Contains(down, required) {
			t.Fatalf("code snippet library rollback is missing %q", required)
		}
	}
	featureAllowlist := strings.SplitN(strings.SplitN(down, "ADD CONSTRAINT tenant_feature_overrides_key_valid", 2)[1], ");", 2)[0]
	if strings.Contains(featureAllowlist, "code_snippet_library") {
		t.Fatal("rollback must restore the exact 000054 feature allowlist")
	}
}

// featuresIntroducedAfter000055 lists catalog keys whose override allowlist
// entry is added by a later forward migration.
var featuresIntroducedAfter000055 = map[FeatureKey]bool{
	FeatureLavieAI:                   true,
	FeatureLavieStudentFullSolutions: true,
	FeatureLavieVoice:                true,
	FeatureLavieImageGeneration:      true,
	FeatureClassroomFilesTool:        true,
	FeatureClassroomPDFCollaboration: true,
	FeatureChatStickers:              true,
}

// featuresIntroducedAfter000056 lists catalog keys added by 000057 or later.
var featuresIntroducedAfter000056 = map[FeatureKey]bool{
	FeatureLavieAI:                   true,
	FeatureLavieStudentFullSolutions: true,
	FeatureLavieVoice:                true,
	FeatureLavieImageGeneration:      true,
	FeatureClassroomPDFCollaboration: true,
	FeatureChatStickers:              true,
}

// featuresIntroducedAfter000057 lists catalog keys added by 000058 or later.
var featuresIntroducedAfter000057 = map[FeatureKey]bool{
	FeatureLavieAI:                   true,
	FeatureLavieStudentFullSolutions: true,
	FeatureLavieVoice:                true,
	FeatureLavieImageGeneration:      true,
	FeatureChatStickers:              true,
}

func TestClassroomFilesToolFeatureMigrationExtendsAndRestoresAllowlist(t *testing.T) {
	t.Parallel()

	migrations := filepath.Join("..", "..", "..", "migrations")
	upContents, err := os.ReadFile(filepath.Join(migrations, "000056_classroom_files_and_ready_verifier.up.sql"))
	if err != nil {
		t.Fatalf("read classroom files migration: %v", err)
	}
	downContents, err := os.ReadFile(filepath.Join(migrations, "000056_classroom_files_and_ready_verifier.down.sql"))
	if err != nil {
		t.Fatalf("read classroom files rollback: %v", err)
	}
	previousContents, err := os.ReadFile(filepath.Join(migrations, "000055_code_snippets_and_scratchpads.up.sql"))
	if err != nil {
		t.Fatalf("read previous feature allowlist migration: %v", err)
	}
	up := string(upContents)
	down := string(downContents)
	catalog := NewDefaultCatalog()
	if definition, ok := catalog.FeatureDefinition(FeatureClassroomFilesTool); !ok || definition.DefaultEnabled {
		t.Fatalf("classroom_files_tool must exist and default off: %+v", definition)
	}
	upAllowlist := featureAllowlistBlock(t, up)
	for _, definition := range catalog.Features() {
		if featuresIntroducedAfter000056[definition.Key] {
			continue
		}
		if !strings.Contains(upAllowlist, "'"+string(definition.Key)+"'") {
			t.Fatalf("forward feature allowlist dropped %q", definition.Key)
		}
	}
	if strings.Contains(strings.ToUpper(up), "DELETE FROM") {
		t.Fatal("forward classroom files migration must not delete data")
	}
	if !strings.Contains(down, "DELETE FROM tutorhub.tenant_feature_overrides") ||
		!strings.Contains(down, "WHERE feature_key = 'classroom_files_tool'") {
		t.Fatal("rollback must remove overrides for classroom_files_tool")
	}
	restored := normalizeSQLWhitespace(featureAllowlistBlock(t, down))
	previous := normalizeSQLWhitespace(featureAllowlistBlock(t, string(previousContents)))
	if restored != previous {
		t.Fatalf("rollback must restore the exact 000055 feature allowlist:\n got %s\nwant %s", restored, previous)
	}
	if strings.Contains(restored, "classroom_files_tool") {
		t.Fatal("rollback allowlist must not keep classroom_files_tool")
	}
	if expected := strings.Replace(
		previous, "'code_snippet_library'", "'code_snippet_library', 'classroom_files_tool'", 1,
	); normalizeSQLWhitespace(upAllowlist) != expected {
		t.Fatalf("forward allowlist must equal 000055 plus classroom_files_tool:\n got %s\nwant %s",
			normalizeSQLWhitespace(upAllowlist), expected)
	}
}

func TestClassroomPDFCollaborationFeatureMigrationExtendsAndRestoresAllowlist(t *testing.T) {
	t.Parallel()

	migrations := filepath.Join("..", "..", "..", "migrations")
	upContents, err := os.ReadFile(filepath.Join(migrations, "000057_pdf_presentations_and_annotations.up.sql"))
	if err != nil {
		t.Fatalf("read PDF collaboration migration: %v", err)
	}
	downContents, err := os.ReadFile(filepath.Join(migrations, "000057_pdf_presentations_and_annotations.down.sql"))
	if err != nil {
		t.Fatalf("read PDF collaboration rollback: %v", err)
	}
	previousContents, err := os.ReadFile(filepath.Join(migrations, "000056_classroom_files_and_ready_verifier.up.sql"))
	if err != nil {
		t.Fatalf("read previous feature allowlist migration: %v", err)
	}
	up := string(upContents)
	down := string(downContents)
	catalog := NewDefaultCatalog()
	if definition, ok := catalog.FeatureDefinition(FeatureClassroomPDFCollaboration); !ok || definition.DefaultEnabled {
		t.Fatalf("classroom_pdf_collaboration must exist and default off: %+v", definition)
	}
	upAllowlist := featureAllowlistBlock(t, up)
	for _, definition := range catalog.Features() {
		if featuresIntroducedAfter000057[definition.Key] {
			continue
		}
		if !strings.Contains(upAllowlist, "'"+string(definition.Key)+"'") {
			t.Fatalf("forward feature allowlist dropped %q", definition.Key)
		}
	}
	if strings.Contains(strings.ToUpper(up), "DELETE FROM") {
		t.Fatal("forward PDF collaboration migration must not delete data")
	}
	if !strings.Contains(down, "DELETE FROM tutorhub.tenant_feature_overrides") ||
		!strings.Contains(down, "WHERE feature_key = 'classroom_pdf_collaboration'") {
		t.Fatal("rollback must remove overrides for classroom_pdf_collaboration")
	}
	restored := normalizeSQLWhitespace(featureAllowlistBlock(t, down))
	previous := normalizeSQLWhitespace(featureAllowlistBlock(t, string(previousContents)))
	if restored != previous {
		t.Fatalf("rollback must restore the exact 000056 feature allowlist:\n got %s\nwant %s", restored, previous)
	}
	if strings.Contains(restored, "classroom_pdf_collaboration") {
		t.Fatal("rollback allowlist must not keep classroom_pdf_collaboration")
	}
	if expected := strings.Replace(
		previous, "'classroom_files_tool'", "'classroom_files_tool', 'classroom_pdf_collaboration'", 1,
	); normalizeSQLWhitespace(upAllowlist) != expected {
		t.Fatalf("forward allowlist must equal 000056 plus classroom_pdf_collaboration:\n got %s\nwant %s",
			normalizeSQLWhitespace(upAllowlist), expected)
	}
}

func featureAllowlistBlock(t *testing.T, sql string) string {
	t.Helper()
	marker := "ADD CONSTRAINT tenant_feature_overrides_key_valid CHECK ("
	start := strings.Index(sql, marker)
	if start < 0 {
		t.Fatal("migration is missing the feature override allowlist constraint")
	}
	rest := sql[start+len(marker):]
	end := strings.Index(rest, ");")
	if end < 0 {
		t.Fatal("feature override allowlist constraint is not terminated")
	}
	return rest[:end]
}

func normalizeSQLWhitespace(value string) string {
	return strings.Join(strings.Fields(value), " ")
}

func TestChatStickersFeatureMigrationExtendsAndRestoresAllowlist(t *testing.T) {
	t.Parallel()

	migrations := filepath.Join("..", "..", "..", "migrations")
	upContents, err := os.ReadFile(filepath.Join(migrations, "000060_message_embed_stickers.up.sql"))
	if err != nil {
		t.Fatalf("read chat stickers migration: %v", err)
	}
	downContents, err := os.ReadFile(filepath.Join(migrations, "000060_message_embed_stickers.down.sql"))
	if err != nil {
		t.Fatalf("read chat stickers rollback: %v", err)
	}
	previousContents, err := os.ReadFile(filepath.Join(migrations, "000057_pdf_presentations_and_annotations.up.sql"))
	if err != nil {
		t.Fatalf("read previous feature allowlist migration: %v", err)
	}
	up := string(upContents)
	down := string(downContents)
	catalog := NewDefaultCatalog()
	if definition, ok := catalog.FeatureDefinition(FeatureChatStickers); !ok || !definition.DefaultEnabled {
		t.Fatalf("chat_stickers must exist and default on (ADR-0047): %+v", definition)
	}
	upAllowlist := featureAllowlistBlock(t, up)
	for _, definition := range catalog.Features() {
		if definition.Key == FeatureLavieAI || definition.Key == FeatureLavieStudentFullSolutions || definition.Key == FeatureLavieVoice || definition.Key == FeatureLavieImageGeneration {
			continue // introduced by the Lavie migrations
		}
		if !strings.Contains(upAllowlist, "'"+string(definition.Key)+"'") {
			t.Fatalf("forward feature allowlist dropped %q", definition.Key)
		}
	}
	if strings.Contains(strings.ToUpper(up), "DELETE FROM") {
		t.Fatal("forward chat stickers migration must not delete data")
	}
	if !strings.Contains(down, "DELETE FROM tutorhub.tenant_feature_overrides") ||
		!strings.Contains(down, "WHERE feature_key = 'chat_stickers'") {
		t.Fatal("rollback must remove overrides for chat_stickers")
	}
	restored := normalizeSQLWhitespace(featureAllowlistBlock(t, down))
	previous := normalizeSQLWhitespace(featureAllowlistBlock(t, string(previousContents)))
	if restored != previous {
		t.Fatalf("rollback must restore the exact 000057 feature allowlist:\n got %s\nwant %s", restored, previous)
	}
	if expected := strings.Replace(
		previous, "'classroom_pdf_collaboration'", "'classroom_pdf_collaboration', 'chat_stickers'", 1,
	); normalizeSQLWhitespace(upAllowlist) != expected {
		t.Fatalf("forward allowlist must equal 000057 plus chat_stickers:\n got %s\nwant %s",
			normalizeSQLWhitespace(upAllowlist), expected)
	}
}

func TestLavieMigrationPreservesCatalogAndRestoresFeatureAllowlist(t *testing.T) {
	t.Parallel()
	read := func(name string) string {
		t.Helper()
		raw, err := os.ReadFile(filepath.Join("..", "..", "..", "migrations", name))
		if err != nil {
			t.Fatal(err)
		}
		return string(raw)
	}
	up := read("000066_lavie_core.up.sql")
	down := read("000066_lavie_core.down.sql")
	oldFeatures := read("000060_message_embed_stickers.up.sql")
	oldQuotas := read("000055_code_snippets_and_scratchpads.up.sql")
	if normalizeSQLWhitespace(featureAllowlistBlock(t, down)) != normalizeSQLWhitespace(featureAllowlistBlock(t, oldFeatures)) {
		t.Fatal("down must restore the pre-Lavie feature allowlist")
	}
	// Both the key allowlist and numeric bounds must revert atomically.
	marker := "ADD CONSTRAINT tenant_quota_overrides_key_valid CHECK"
	quotaChecks := func(sql string) string {
		t.Helper()
		_, after, ok := strings.Cut(sql, marker)
		if !ok {
			t.Fatal("missing quota checks")
		}
		block, _, ok := strings.Cut(after, ";")
		if !ok {
			t.Fatal("missing quota check terminator")
		}
		return normalizeSQLWhitespace(block)
	}
	if quotaChecks(down) != quotaChecks(oldQuotas) {
		t.Fatal("down must restore the pre-Lavie quota allowlist and limits")
	}
	voiceUp := read("000070_lavie_voice.up.sql")
	voiceDown := read("000070_lavie_voice.down.sql")
	if normalizeSQLWhitespace(featureAllowlistBlock(t, voiceDown)) != normalizeSQLWhitespace(featureAllowlistBlock(t, up)) || quotaChecks(voiceDown) != quotaChecks(up) {
		t.Fatal("voice rollback must restore all 000066 catalog constraints")
	}
	imageUp := read("000071_lavie_tools_and_images.up.sql")
	imageDown := read("000071_lavie_tools_and_images.down.sql")
	if normalizeSQLWhitespace(featureAllowlistBlock(t, imageDown)) != normalizeSQLWhitespace(featureAllowlistBlock(t, voiceUp)) || quotaChecks(imageDown) != quotaChecks(voiceUp) {
		t.Fatal("image rollback must restore all 000070 catalog constraints")
	}
	features := featureAllowlistBlock(t, voiceUp)
	imageFeatures := featureAllowlistBlock(t, imageUp)
	coreFeatures := featureAllowlistBlock(t, up)
	for _, d := range NewDefaultCatalog().Features() {
		key := "'" + string(d.Key) + "'"
		if !strings.Contains(imageFeatures, key) || strings.Contains(features, key) != (d.Key != FeatureLavieImageGeneration) || strings.Contains(coreFeatures, key) != (d.Key != FeatureLavieVoice && d.Key != FeatureLavieImageGeneration) {
			t.Fatalf("missing feature %s", d.Key)
		}
	}
	quotas := quotaChecks(voiceUp)
	imageQuotas := quotaChecks(imageUp)
	coreQuotas := quotaChecks(up)
	for _, d := range NewDefaultCatalog().Quotas() {
		fragment := "quota_key = '" + string(d.Key) + "' AND limit_value BETWEEN " + strconv.FormatInt(d.MinimumLimit, 10) + " AND " + strconv.FormatInt(d.MaximumLimit, 10) + ")"
		if !strings.Contains(imageQuotas, fragment) || strings.Contains(quotas, fragment) != (d.Key != QuotaLavieImagesPerMemberPerDay) || strings.Contains(coreQuotas, fragment) != (d.Key != QuotaLavieVoiceMinutesPerMemberPerDay && d.Key != QuotaLavieImagesPerMemberPerDay) {
			t.Fatalf("missing quota bounds for %s", d.Key)
		}
	}
}
