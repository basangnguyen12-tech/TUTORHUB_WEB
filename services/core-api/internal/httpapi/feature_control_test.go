package httpapi

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"

	"github.com/google/uuid"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/platform/tenancy"
)

type recordingFeatureControlWriter struct {
	featurecontrol.ServiceAPI
	writes []featurecontrol.PutOverridesInput
}

func (writer *recordingFeatureControlWriter) PutOverrides(_ context.Context, _ tenancy.Context, input featurecontrol.PutOverridesInput) (featurecontrol.Capabilities, error) {
	writer.writes = append(writer.writes, input)
	return featurecontrol.Capabilities{}, featurecontrol.ErrVersionConflict
}

func TestFeatureControlPUTRequiresAllLavieSettingsBeforeWrite(t *testing.T) {
	tenant := uuid.New()
	writer := &recordingFeatureControlWriter{}
	handler := NewHandlerWithOptions(config.Config{Environment: "test", WebOrigin: "http://localhost:5173"}, slog.New(slog.NewTextHandler(io.Discard, nil)), Options{
		Identity: classIdentityService(tenant, uuid.New(), nil), FeatureControls: writer,
	})
	features, quotas := map[string]bool{}, map[string]int64{}
	catalog := featurecontrol.NewDefaultCatalog()
	for _, def := range catalog.Features() {
		features[string(def.Key)] = def.DefaultEnabled
	}
	for _, def := range catalog.Quotas() {
		quotas[string(def.Key)] = def.DefaultLimit
	}
	send := func(want int) {
		t.Helper()
		body, err := json.Marshal(map[string]any{"expected_version": 0, "features": features, "quotas": quotas})
		if err != nil {
			t.Fatal(err)
		}
		response := performClassMutation(handler, http.MethodPut, "/api/v1/tenants/"+tenant.String()+"/feature-controls", string(body))
		if response.Code != want || (want == http.StatusBadRequest && !strings.Contains(response.Body.String(), "feature_control_invalid")) {
			t.Fatalf("feature control PUT returned %d: %s", response.Code, response.Body.String())
		}
	}
	// Every individual omission must fail before replace-all, even when the
	// remaining values are valid. This includes the previously accepted client.
	for _, key := range []string{"lavie_ai", "lavie_student_full_solutions", "lavie_voice", "lavie_image_generation"} {
		old := features[key]
		delete(features, key)
		send(http.StatusBadRequest)
		features[key] = old
	}
	for _, key := range []string{"lavie_runs_per_member_per_day", "lavie_deep_runs_per_member_per_day", "lavie_tokens_per_tenant_per_month", "lavie_voice_minutes_per_member_per_day", "lavie_images_per_member_per_day"} {
		old := quotas[key]
		delete(quotas, key)
		send(http.StatusBadRequest)
		quotas[key] = old
	}
	// A previously deployed client sends several old controls and none of the
	// Lavie controls. Preserve tenant overrides by rejecting that whole body.
	for key := range features {
		if strings.HasPrefix(key, "lavie_") {
			delete(features, key)
		}
	}
	for key := range quotas {
		if strings.HasPrefix(key, "lavie_") {
			delete(quotas, key)
		}
	}
	send(http.StatusBadRequest)
	if len(writer.writes) != 0 {
		t.Fatal("an incomplete control snapshot reached the service")
	}
	features["lavie_image_generation"] = true
	features["lavie_voice"] = true
	features["lavie_ai"] = true
	features["lavie_student_full_solutions"] = false
	quotas["lavie_images_per_member_per_day"] = 9
	quotas["lavie_voice_minutes_per_member_per_day"] = 17
	quotas["lavie_runs_per_member_per_day"] = 99
	quotas["lavie_deep_runs_per_member_per_day"] = 7
	quotas["lavie_tokens_per_tenant_per_month"] = 12345
	send(http.StatusConflict)
	if len(writer.writes) != 1 || len(writer.writes[0].FeatureOverrides) != len(features) || len(writer.writes[0].QuotaOverrides) != len(quotas) {
		t.Fatal("complete snapshot did not propagate all controls")
	}
	for _, v := range writer.writes[0].FeatureOverrides {
		if v.Enabled != features[string(v.Key)] {
			t.Fatalf("wrong configured value for %s", v.Key)
		}
	}
	for _, v := range writer.writes[0].QuotaOverrides {
		if v.Limit != quotas[string(v.Key)] {
			t.Fatalf("wrong configured value for %s", v.Key)
		}
	}
}

func TestMapTenantCapabilitiesProjectsEveryCatalogFeatureAndQuota(t *testing.T) {
	t.Parallel()

	catalog := featurecontrol.NewDefaultCatalog()
	capabilities := featurecontrol.Capabilities{TenantID: uuid.New(), Version: 1}
	for _, definition := range catalog.Features() {
		capabilities.Features = append(capabilities.Features, featurecontrol.FeatureCapability{
			EffectiveFeature: featurecontrol.EffectiveFeature{Key: definition.Key, Enabled: true},
		})
	}
	for _, definition := range catalog.Quotas() {
		capabilities.Quotas = append(capabilities.Quotas, featurecontrol.QuotaCapability{
			EffectiveQuota: featurecontrol.EffectiveQuota{Key: definition.Key, Limit: definition.DefaultLimit},
		})
	}

	response, err := mapTenantCapabilities(capabilities)
	if err != nil {
		t.Fatalf("map tenant capabilities: %v", err)
	}
	rawFeatures, err := json.Marshal(response.Features)
	if err != nil {
		t.Fatalf("marshal projected features: %v", err)
	}
	var projectedFeatures map[string]any
	if err := json.Unmarshal(rawFeatures, &projectedFeatures); err != nil {
		t.Fatalf("unmarshal projected features: %v", err)
	}
	for _, definition := range catalog.Features() {
		if _, ok := projectedFeatures[string(definition.Key)]; !ok {
			t.Fatalf("catalog feature %q is missing from HTTP capabilities response", definition.Key)
		}
	}
	if len(projectedFeatures) != len(catalog.Features()) {
		t.Fatalf("projected features count = %d, catalog = %d", len(projectedFeatures), len(catalog.Features()))
	}

	rawQuotas, err := json.Marshal(response.Quotas)
	if err != nil {
		t.Fatalf("marshal projected quotas: %v", err)
	}
	var projectedQuotas map[string]any
	if err := json.Unmarshal(rawQuotas, &projectedQuotas); err != nil {
		t.Fatalf("unmarshal projected quotas: %v", err)
	}
	for _, definition := range catalog.Quotas() {
		if _, ok := projectedQuotas[string(definition.Key)]; !ok {
			t.Fatalf("catalog quota %q is missing from HTTP capabilities response", definition.Key)
		}
	}
	if len(projectedQuotas) != len(catalog.Quotas()) {
		t.Fatalf("projected quotas count = %d, catalog = %d", len(projectedQuotas), len(catalog.Quotas()))
	}
}

func TestMapTenantCapabilitiesIncludesAvailabilityPollProfile(t *testing.T) {
	t.Parallel()

	capabilities := featurecontrol.Capabilities{
		TenantID: uuid.New(),
		Version:  7,
		AllowedAction: featurecontrol.AllowedActions{
			ManageControls: true,
		},
	}
	for _, definition := range featurecontrol.NewDefaultCatalog().Features() {
		capabilities.Features = append(capabilities.Features, featurecontrol.FeatureCapability{
			EffectiveFeature:  featurecontrol.EffectiveFeature{Key: definition.Key, Enabled: true},
			ConfiguredEnabled: true,
		})
	}
	for _, definition := range featurecontrol.NewDefaultCatalog().Quotas() {
		capabilities.Quotas = append(capabilities.Quotas, featurecontrol.QuotaCapability{
			EffectiveQuota:  featurecontrol.EffectiveQuota{Key: definition.Key, Limit: definition.DefaultLimit},
			ConfiguredLimit: definition.DefaultLimit,
			Used:            0,
		})
	}

	response, err := mapTenantCapabilities(capabilities)
	if err != nil {
		t.Fatalf("map tenant capabilities: %v", err)
	}
	if !response.Features.AvailabilityPolls.Enabled {
		t.Fatal("availability poll feature is missing from capability projection")
	}
	if !response.Features.Conversations.Enabled || !response.Operations.CreateConversation.Available {
		t.Fatal("conversation feature is missing from capability projection")
	}
	if !response.Features.ClassroomMediaRooms.Enabled || !response.Features.InstantStudyRooms.Enabled {
		t.Fatal("media features are missing from capability projection")
	}
	if response.Quotas.ActiveAvailabilityPolls.Limit != 20 ||
		response.Quotas.AvailabilityPollRangeDays.Limit != 31 ||
		response.Quotas.AvailabilityPollSlots.Limit != 336 ||
		response.Quotas.AvailabilityPollParticipants.Limit != 100 ||
		response.Quotas.AvailabilityPollCreationsPerHour.Limit != 20 ||
		response.Quotas.AvailabilityPollCapabilityCreationsPerHour.Limit != 60 ||
		response.Quotas.ActiveStudyMeetings.Limit != 20 ||
		response.Quotas.StudyMeetingCreationsPerHour.Limit != 20 ||
		response.Quotas.ActiveMediaSpaces.Limit != 10 ||
		response.Quotas.MediaParticipantsPerSpace.Limit != 50 ||
		response.Quotas.ActiveMediaParticipants.Limit != 100 ||
		response.Quotas.MediaSpaceStartsPerHour.Limit != 20 {
		t.Fatalf("unexpected availability poll quota projection: %+v", response.Quotas)
	}
	if !response.Operations.CreateAvailabilityPoll.Available ||
		!response.Operations.CreateAvailabilityPollCapability.Available ||
		!response.Operations.ScheduleStudyMeeting.Available {
		t.Fatalf("unexpected availability poll operation projection: %+v", response.Operations)
	}
}

func TestMapTenantCapabilitiesRejectsIncompleteMediaProfile(t *testing.T) {
	t.Parallel()

	capabilities := featurecontrol.Capabilities{}
	for _, definition := range featurecontrol.NewDefaultCatalog().Features() {
		if definition.Key == featurecontrol.FeatureClassroomMediaRooms {
			continue
		}
		capabilities.Features = append(capabilities.Features, featurecontrol.FeatureCapability{
			EffectiveFeature: featurecontrol.EffectiveFeature{Key: definition.Key, Enabled: definition.DefaultEnabled},
		})
	}
	for _, definition := range featurecontrol.NewDefaultCatalog().Quotas() {
		capabilities.Quotas = append(capabilities.Quotas, featurecontrol.QuotaCapability{
			EffectiveQuota: featurecontrol.EffectiveQuota{Key: definition.Key, Limit: definition.DefaultLimit},
		})
	}
	if _, err := mapTenantCapabilities(capabilities); err == nil {
		t.Fatal("incomplete media capability snapshot unexpectedly mapped")
	}
}

func TestMapTenantCapabilitiesStudyMeetingQuotaReasons(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name       string
		exhausted  featurecontrol.QuotaKey
		wantReason string
	}{
		{
			name:       "active capacity has precedence",
			exhausted:  featurecontrol.QuotaActiveStudyMeetings,
			wantReason: "quota_exhausted",
		},
		{
			name:       "creation window is rate limited",
			exhausted:  featurecontrol.QuotaStudyMeetingCreationsPerHour,
			wantReason: "rate_limited",
		},
	}
	for _, test := range tests {
		test := test
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			capabilities := featurecontrol.Capabilities{}
			for _, definition := range featurecontrol.NewDefaultCatalog().Features() {
				capabilities.Features = append(capabilities.Features, featurecontrol.FeatureCapability{
					EffectiveFeature: featurecontrol.EffectiveFeature{Key: definition.Key, Enabled: true},
				})
			}
			for _, definition := range featurecontrol.NewDefaultCatalog().Quotas() {
				used := int64(0)
				if definition.Key == test.exhausted {
					used = definition.DefaultLimit
				}
				capabilities.Quotas = append(capabilities.Quotas, featurecontrol.QuotaCapability{
					EffectiveQuota: featurecontrol.EffectiveQuota{
						Key: definition.Key, Limit: definition.DefaultLimit,
					},
					Used: used,
				})
			}
			response, err := mapTenantCapabilities(capabilities)
			if err != nil {
				t.Fatalf("map tenant capabilities: %v", err)
			}
			if response.Operations.ScheduleStudyMeeting.Available ||
				response.Operations.ScheduleStudyMeeting.Reason != test.wantReason {
				t.Fatalf("study meeting operation = %+v", response.Operations.ScheduleStudyMeeting)
			}
		})
	}
}

func TestMapTenantCapabilitiesAvailabilityPollOperationReasons(t *testing.T) {
	t.Parallel()

	capabilities := featurecontrol.Capabilities{}
	for _, definition := range featurecontrol.NewDefaultCatalog().Features() {
		capabilities.Features = append(capabilities.Features, featurecontrol.FeatureCapability{
			EffectiveFeature:  featurecontrol.EffectiveFeature{Key: definition.Key, Enabled: definition.Key != featurecontrol.FeatureAvailabilityPolls},
			ConfiguredEnabled: true,
		})
	}
	for _, definition := range featurecontrol.NewDefaultCatalog().Quotas() {
		used := int64(0)
		if definition.Key == featurecontrol.QuotaActiveAvailabilityPolls {
			used = definition.DefaultLimit
		}
		capabilities.Quotas = append(capabilities.Quotas, featurecontrol.QuotaCapability{
			EffectiveQuota:  featurecontrol.EffectiveQuota{Key: definition.Key, Limit: definition.DefaultLimit},
			ConfiguredLimit: definition.DefaultLimit,
			Used:            used,
		})
	}
	response, err := mapTenantCapabilities(capabilities)
	if err != nil {
		t.Fatalf("map tenant capabilities: %v", err)
	}
	if response.Operations.CreateAvailabilityPoll.Reason != "feature_disabled" ||
		response.Operations.CreateAvailabilityPollCapability.Reason != "feature_disabled" ||
		response.Operations.ScheduleStudyMeeting.Reason != "feature_disabled" {
		t.Fatalf("feature-disabled operation reasons = %+v", response.Operations)
	}
}

func TestMapTenantCapabilitiesRejectsIncompleteAvailabilityPollProfile(t *testing.T) {
	t.Parallel()

	capabilities := featurecontrol.Capabilities{}
	for _, definition := range featurecontrol.NewDefaultCatalog().Features() {
		if definition.Key == featurecontrol.FeatureAvailabilityPolls {
			continue
		}
		capabilities.Features = append(capabilities.Features, featurecontrol.FeatureCapability{
			EffectiveFeature: featurecontrol.EffectiveFeature{Key: definition.Key, Enabled: true},
		})
	}
	if _, err := mapTenantCapabilities(capabilities); err == nil {
		t.Fatal("incomplete availability poll capability snapshot unexpectedly mapped")
	}
}

func TestMapTenantCapabilitiesConversationFeatureReason(t *testing.T) {
	t.Parallel()

	capabilities := featurecontrol.Capabilities{}
	for _, definition := range featurecontrol.NewDefaultCatalog().Features() {
		capabilities.Features = append(capabilities.Features, featurecontrol.FeatureCapability{
			EffectiveFeature: featurecontrol.EffectiveFeature{
				Key: definition.Key, Enabled: definition.Key != featurecontrol.FeatureConversations,
			},
		})
	}
	for _, definition := range featurecontrol.NewDefaultCatalog().Quotas() {
		capabilities.Quotas = append(capabilities.Quotas, featurecontrol.QuotaCapability{
			EffectiveQuota: featurecontrol.EffectiveQuota{Key: definition.Key, Limit: definition.DefaultLimit},
		})
	}
	response, err := mapTenantCapabilities(capabilities)
	if err != nil {
		t.Fatalf("map tenant capabilities: %v", err)
	}
	if response.Operations.CreateConversation.Available ||
		response.Operations.CreateConversation.Reason != "feature_disabled" {
		t.Fatalf("conversation operation = %+v", response.Operations.CreateConversation)
	}
}
