import { APIRequestError, type TenantCapabilities } from "@tutorhub/api-client";
import {
  Button,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
  StatusBadge,
  TextField,
} from "@tutorhub/ui";
import {
  CalendarDays,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type ComponentType,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  readTenantFeatureControlDraft,
  removeTenantFeatureControlDraft,
  writeTenantFeatureControlDraft,
  type TenantFeatureControlDraft,
} from "../app/clientDrafts";
import {
  tenantFeatureKeys as featureKeys,
  tenantQuotaKeys as quotaKeys,
  type TenantFeatureKey as FeatureKey,
  type TenantQuotaKey as QuotaKey,
} from "../app/featureControlCatalog";
import { useI18n, type TranslationKey } from "../app/i18n";
import {
  useTenantCapabilities,
  useUpdateTenantFeatureControls,
} from "../app/tenantCapabilities";
import { LavieMark } from "./LavieMark";
import { ClassroomIcon } from "./SidebarNavIcons";

const featureLabelKeys: Record<FeatureKey, TranslationKey> = {
  lavie_ai: "capabilities.featureLavieAI",
  lavie_voice: "capabilities.featureLavieVoice",
  lavie_image_generation: "capabilities.featureLavieImageGeneration",
  lavie_student_full_solutions: "capabilities.featureLavieStudentFullSolutions",
  availability_polls: "capabilities.featureAvailabilityPolls",
  class_invite_links: "capabilities.featureClassInviteLinks",
  class_session_scheduling: "capabilities.featureClassSessionScheduling",
  class_session_recurrence: "capabilities.featureClassSessionRecurrence",
  class_management: "capabilities.featureClassManagement",
  conversations: "capabilities.featureConversations",
  file_uploads: "capabilities.featureFileUploads",
  classroom_media_rooms: "capabilities.featureClassroomMediaRooms",
  classroom_whiteboards: "capabilities.featureClassroomWhiteboards",
  classroom_code_tool: "capabilities.featureClassroomCodeTool",
  classroom_code_collaboration:
    "capabilities.featureClassroomCodeCollaboration",
  code_snippet_library: "capabilities.featureCodeSnippetLibrary",
  classroom_files_tool: "capabilities.featureClassroomFilesTool",
  classroom_pdf_collaboration: "capabilities.featureClassroomPdfCollaboration",
  chat_stickers: "capabilities.featureChatStickers",
  instant_study_rooms: "capabilities.featureInstantStudyRooms",
  in_app_notifications: "capabilities.featureInAppNotifications",
  membership_invitations: "capabilities.featureMembershipInvitations",
};

const quotaLabelKeys: Record<QuotaKey, TranslationKey> = {
  lavie_runs_per_member_per_day: "capabilities.quotaLavieDailyRuns",
  lavie_deep_runs_per_member_per_day: "capabilities.quotaLavieDailyDeepRuns",
  lavie_voice_minutes_per_member_per_day:
    "capabilities.quotaLavieDailyVoiceMinutes",
  lavie_images_per_member_per_day: "capabilities.quotaLavieDailyImages",
  lavie_tokens_per_tenant_per_month: "capabilities.quotaLavieMonthlyTokens",
  active_availability_polls: "capabilities.quotaActiveAvailabilityPolls",
  active_classes: "capabilities.quotaActiveClasses",
  active_study_meetings: "capabilities.quotaActiveStudyMeetings",
  invite_creations_per_hour: "capabilities.quotaInviteCreations",
  availability_poll_range_days: "capabilities.quotaAvailabilityPollRangeDays",
  availability_poll_slots: "capabilities.quotaAvailabilityPollSlots",
  availability_poll_participants:
    "capabilities.quotaAvailabilityPollParticipants",
  availability_poll_creations_per_hour:
    "capabilities.quotaAvailabilityPollCreations",
  availability_poll_capability_creations_per_hour:
    "capabilities.quotaAvailabilityPollCapabilityCreations",
  study_meeting_creations_per_hour: "capabilities.quotaStudyMeetingCreations",
  messages_per_tenant: "capabilities.quotaMessages",
  message_sends_per_hour: "capabilities.quotaMessageSends",
  files_per_tenant: "capabilities.quotaFiles",
  file_bytes_per_tenant: "capabilities.quotaFileBytes",
  single_file_bytes: "capabilities.quotaSingleFileBytes",
  file_upload_intents_per_hour: "capabilities.quotaFileUploadIntents",
  active_media_spaces: "capabilities.quotaActiveMediaSpaces",
  media_participants_per_space: "capabilities.quotaMediaParticipantsPerSpace",
  active_media_participants: "capabilities.quotaActiveMediaParticipants",
  media_space_starts_per_hour: "capabilities.quotaMediaSpaceStarts",
  whiteboard_connections_per_tenant: "capabilities.quotaWhiteboardConnections",
  whiteboard_documents_per_tenant: "capabilities.quotaWhiteboardDocuments",
  whiteboard_operations_per_minute: "capabilities.quotaWhiteboardOperations",
  whiteboard_storage_bytes_per_tenant:
    "capabilities.quotaWhiteboardStorageBytes",
  code_snippets_per_member: "capabilities.quotaCodeSnippetsPerMember",
  code_storage_bytes_per_tenant: "capabilities.quotaCodeStorageBytes",
  members: "capabilities.quotaMembers",
};

type ControlDomain = "administration" | "classroom" | "collaboration" | "lavie";

/**
 * MGMT-UI-REDESIGN-01: where each switch and limit lives. Both maps cover
 * the whole catalog, so a new key cannot compile until it has a place here
 * and can never go missing from the form.
 */
const featureDomains: Record<FeatureKey, ControlDomain> = {
  lavie_ai: "lavie",
  lavie_voice: "lavie",
  lavie_image_generation: "lavie",
  lavie_student_full_solutions: "lavie",
  class_management: "classroom",
  classroom_media_rooms: "classroom",
  instant_study_rooms: "classroom",
  classroom_whiteboards: "classroom",
  classroom_code_tool: "classroom",
  classroom_code_collaboration: "classroom",
  code_snippet_library: "classroom",
  classroom_files_tool: "classroom",
  classroom_pdf_collaboration: "classroom",
  class_session_scheduling: "collaboration",
  class_session_recurrence: "collaboration",
  availability_polls: "collaboration",
  conversations: "collaboration",
  chat_stickers: "collaboration",
  file_uploads: "collaboration",
  in_app_notifications: "collaboration",
  membership_invitations: "administration",
  class_invite_links: "administration",
};

const quotaDomains: Record<QuotaKey, ControlDomain> = {
  lavie_runs_per_member_per_day: "lavie",
  lavie_deep_runs_per_member_per_day: "lavie",
  lavie_voice_minutes_per_member_per_day: "lavie",
  lavie_images_per_member_per_day: "lavie",
  lavie_tokens_per_tenant_per_month: "lavie",
  active_classes: "classroom",
  active_media_spaces: "classroom",
  media_participants_per_space: "classroom",
  active_media_participants: "classroom",
  media_space_starts_per_hour: "classroom",
  whiteboard_documents_per_tenant: "classroom",
  whiteboard_connections_per_tenant: "classroom",
  whiteboard_storage_bytes_per_tenant: "classroom",
  whiteboard_operations_per_minute: "classroom",
  code_snippets_per_member: "classroom",
  code_storage_bytes_per_tenant: "classroom",
  active_availability_polls: "collaboration",
  availability_poll_range_days: "collaboration",
  availability_poll_slots: "collaboration",
  availability_poll_participants: "collaboration",
  availability_poll_creations_per_hour: "collaboration",
  availability_poll_capability_creations_per_hour: "collaboration",
  active_study_meetings: "collaboration",
  study_meeting_creations_per_hour: "collaboration",
  messages_per_tenant: "collaboration",
  message_sends_per_hour: "collaboration",
  files_per_tenant: "collaboration",
  file_bytes_per_tenant: "collaboration",
  single_file_bytes: "collaboration",
  file_upload_intents_per_hour: "collaboration",
  members: "administration",
  invite_creations_per_hour: "administration",
};

const controlDomains: readonly {
  icon: ComponentType<{ "aria-hidden"?: "true" }>;
  id: ControlDomain;
  labelKey: TranslationKey;
  tone: "amber" | "emerald" | "indigo" | "sky";
}[] = [
  {
    icon: LavieMark,
    id: "lavie",
    labelKey: "capabilities.domainLavie",
    tone: "indigo",
  },
  {
    icon: ClassroomIcon,
    id: "classroom",
    labelKey: "capabilities.domainClassroom",
    tone: "emerald",
  },
  {
    icon: CalendarDays,
    id: "collaboration",
    labelKey: "capabilities.domainCollaboration",
    tone: "sky",
  },
  {
    icon: ShieldCheck,
    id: "administration",
    labelKey: "capabilities.domainAdministration",
    tone: "amber",
  },
];

/** Limits counted in bytes read as MB or GB next to their raw value. */
const byteQuotas: ReadonlySet<QuotaKey> = new Set([
  "code_storage_bytes_per_tenant",
  "file_bytes_per_tenant",
  "single_file_bytes",
  "whiteboard_storage_bytes_per_tenant",
]);

const BYTE_UNITS = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"];

function formatBytes(bytes: number, locale: string) {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    style: "unit",
    unit: BYTE_UNITS[unit],
    unitDisplay: "short",
  }).format(value);
}

function formatQuota(key: QuotaKey, value: number, locale: string) {
  return byteQuotas.has(key)
    ? formatBytes(value, locale)
    : new Intl.NumberFormat(locale).format(value);
}

type ControlsDraft = TenantFeatureControlDraft;

function configuredFeature(capabilities: TenantCapabilities, key: FeatureKey) {
  const entry = capabilities.features[key];
  return entry?.configured_enabled ?? entry?.enabled ?? false;
}

function configuredQuota(capabilities: TenantCapabilities, key: QuotaKey) {
  const entry = capabilities.quotas[key];
  return entry?.configured_limit ?? entry?.limit ?? 1;
}

function controlsDraft(capabilities: TenantCapabilities): ControlsDraft {
  return {
    base: {
      tenantID: capabilities.tenant_id,
      version: capabilities.version,
    },
    features: {
      lavie_ai: configuredFeature(capabilities, "lavie_ai"),
      lavie_voice: configuredFeature(capabilities, "lavie_voice"),
      lavie_image_generation: configuredFeature(
        capabilities,
        "lavie_image_generation",
      ),
      lavie_student_full_solutions: configuredFeature(
        capabilities,
        "lavie_student_full_solutions",
      ),
      availability_polls: configuredFeature(capabilities, "availability_polls"),
      class_invite_links: configuredFeature(capabilities, "class_invite_links"),
      class_session_scheduling: configuredFeature(
        capabilities,
        "class_session_scheduling",
      ),
      class_session_recurrence: configuredFeature(
        capabilities,
        "class_session_recurrence",
      ),
      class_management: configuredFeature(capabilities, "class_management"),
      conversations: configuredFeature(capabilities, "conversations"),
      file_uploads: configuredFeature(capabilities, "file_uploads"),
      classroom_media_rooms: configuredFeature(
        capabilities,
        "classroom_media_rooms",
      ),
      classroom_whiteboards: configuredFeature(
        capabilities,
        "classroom_whiteboards",
      ),
      classroom_code_tool: configuredFeature(
        capabilities,
        "classroom_code_tool",
      ),
      classroom_code_collaboration: configuredFeature(
        capabilities,
        "classroom_code_collaboration",
      ),
      code_snippet_library: configuredFeature(
        capabilities,
        "code_snippet_library",
      ),
      classroom_files_tool: configuredFeature(
        capabilities,
        "classroom_files_tool",
      ),
      classroom_pdf_collaboration: configuredFeature(
        capabilities,
        "classroom_pdf_collaboration",
      ),
      chat_stickers: configuredFeature(capabilities, "chat_stickers"),
      instant_study_rooms: configuredFeature(
        capabilities,
        "instant_study_rooms",
      ),
      in_app_notifications: configuredFeature(
        capabilities,
        "in_app_notifications",
      ),
      membership_invitations: configuredFeature(
        capabilities,
        "membership_invitations",
      ),
    },
    quotas: {
      lavie_runs_per_member_per_day: String(
        configuredQuota(capabilities, "lavie_runs_per_member_per_day"),
      ),
      lavie_deep_runs_per_member_per_day: String(
        configuredQuota(capabilities, "lavie_deep_runs_per_member_per_day"),
      ),
      lavie_voice_minutes_per_member_per_day: String(
        configuredQuota(capabilities, "lavie_voice_minutes_per_member_per_day"),
      ),
      lavie_images_per_member_per_day: String(
        configuredQuota(capabilities, "lavie_images_per_member_per_day"),
      ),
      lavie_tokens_per_tenant_per_month: String(
        configuredQuota(capabilities, "lavie_tokens_per_tenant_per_month"),
      ),
      active_availability_polls: String(
        configuredQuota(capabilities, "active_availability_polls"),
      ),
      active_classes: String(configuredQuota(capabilities, "active_classes")),
      active_study_meetings: String(
        configuredQuota(capabilities, "active_study_meetings"),
      ),
      invite_creations_per_hour: String(
        configuredQuota(capabilities, "invite_creations_per_hour"),
      ),
      availability_poll_range_days: String(
        configuredQuota(capabilities, "availability_poll_range_days"),
      ),
      availability_poll_slots: String(
        configuredQuota(capabilities, "availability_poll_slots"),
      ),
      availability_poll_participants: String(
        configuredQuota(capabilities, "availability_poll_participants"),
      ),
      availability_poll_creations_per_hour: String(
        configuredQuota(capabilities, "availability_poll_creations_per_hour"),
      ),
      availability_poll_capability_creations_per_hour: String(
        configuredQuota(
          capabilities,
          "availability_poll_capability_creations_per_hour",
        ),
      ),
      study_meeting_creations_per_hour: String(
        configuredQuota(capabilities, "study_meeting_creations_per_hour"),
      ),
      messages_per_tenant: String(
        configuredQuota(capabilities, "messages_per_tenant"),
      ),
      message_sends_per_hour: String(
        configuredQuota(capabilities, "message_sends_per_hour"),
      ),
      files_per_tenant: String(
        configuredQuota(capabilities, "files_per_tenant"),
      ),
      file_bytes_per_tenant: String(
        configuredQuota(capabilities, "file_bytes_per_tenant"),
      ),
      single_file_bytes: String(
        configuredQuota(capabilities, "single_file_bytes"),
      ),
      file_upload_intents_per_hour: String(
        configuredQuota(capabilities, "file_upload_intents_per_hour"),
      ),
      active_media_spaces: String(
        configuredQuota(capabilities, "active_media_spaces"),
      ),
      media_participants_per_space: String(
        configuredQuota(capabilities, "media_participants_per_space"),
      ),
      active_media_participants: String(
        configuredQuota(capabilities, "active_media_participants"),
      ),
      media_space_starts_per_hour: String(
        configuredQuota(capabilities, "media_space_starts_per_hour"),
      ),
      whiteboard_connections_per_tenant: String(
        configuredQuota(capabilities, "whiteboard_connections_per_tenant"),
      ),
      whiteboard_documents_per_tenant: String(
        configuredQuota(capabilities, "whiteboard_documents_per_tenant"),
      ),
      whiteboard_operations_per_minute: String(
        configuredQuota(capabilities, "whiteboard_operations_per_minute"),
      ),
      whiteboard_storage_bytes_per_tenant: String(
        configuredQuota(capabilities, "whiteboard_storage_bytes_per_tenant"),
      ),
      code_snippets_per_member: String(
        configuredQuota(capabilities, "code_snippets_per_member"),
      ),
      code_storage_bytes_per_tenant: String(
        configuredQuota(capabilities, "code_storage_bytes_per_tenant"),
      ),
      members: String(configuredQuota(capabilities, "members")),
    },
  };
}

function draftChanged(draft: ControlsDraft, capabilities: TenantCapabilities) {
  return (
    featureKeys.some(
      (key) => draft.features[key] !== configuredFeature(capabilities, key),
    ) ||
    quotaKeys.some(
      (key) => Number(draft.quotas[key]) !== configuredQuota(capabilities, key),
    )
  );
}

function isForbidden(error: Error | null) {
  return error instanceof APIRequestError && error.status === 403;
}

function isConflict(error: Error | null) {
  return error instanceof APIRequestError && error.status === 409;
}

export function TenantFeatureControlsPanel({
  actorID,
  capabilities: capabilitiesQuery,
  tenantID,
}: {
  actorID: string;
  capabilities: ReturnType<typeof useTenantCapabilities>;
  tenantID: string;
}) {
  const { language, t } = useI18n();
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [language],
  );

  if (capabilitiesQuery.isPending) {
    return (
      <section className="ws-card ws-card--state" data-tone="sky">
        <SkeletonGroup label={t("capabilities.loading")}>
          <Skeleton height={28} width="46%" />
          <Skeleton height={92} />
          <Skeleton height={160} />
        </SkeletonGroup>
      </section>
    );
  }

  if (capabilitiesQuery.isError || !capabilitiesQuery.data) {
    const State = isForbidden(capabilitiesQuery.error)
      ? ForbiddenState
      : ErrorState;
    return (
      <section className="ws-card ws-card--state" data-tone="sky">
        <State
          actions={
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void capabilitiesQuery.refetch()}
              size="sm"
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          }
          description={
            isForbidden(capabilitiesQuery.error)
              ? t("capabilities.forbiddenDescription")
              : t("capabilities.errorDescription")
          }
          title={
            isForbidden(capabilitiesQuery.error)
              ? t("capabilities.forbiddenTitle")
              : t("capabilities.errorTitle")
          }
        />
      </section>
    );
  }

  const capabilities = capabilitiesQuery.data;
  if (capabilities.tenant_id !== tenantID) {
    return null;
  }

  const renderUsage = (key: QuotaKey) => (
    <QuotaUsage
      dateFormatter={dateFormatter}
      quota={capabilities.quotas[key]}
      quotaKey={key}
    />
  );

  return (
    <section
      aria-labelledby="tenant-controls-title"
      className="ws-card"
      data-tone="sky"
    >
      <div className="ws-card__header">
        <span aria-hidden="true" className="ws-badge">
          <SlidersHorizontal />
        </span>
        <div>
          <h2 id="tenant-controls-title">{t("capabilities.title")}</h2>
          <p>{t("capabilities.description")}</p>
        </div>
      </div>

      <div className="ws-card__body">
        {capabilitiesQuery.isFetching && (
          <p className="ws-muted" role="status">
            {t("capabilities.refreshing")}
          </p>
        )}

        {capabilities.can_manage_overrides ? (
          <TenantFeatureControlsForm
            actorID={actorID}
            capabilities={capabilities}
            key={`${actorID}:${tenantID}`}
            onReload={() => capabilitiesQuery.refetch()}
            renderUsage={renderUsage}
          />
        ) : (
          <>
            <p className="ws-notice">{t("capabilities.readonlyDescription")}</p>
            {controlDomains.map((domain) => (
              <ControlDomainGroup
                capabilities={capabilities}
                domain={domain}
                key={domain.id}
                renderFeature={(key) => {
                  const enabled = capabilities.features[key]?.enabled === true;
                  return (
                    <div className="ws-flag" data-on={enabled || undefined}>
                      <span>{t(featureLabelKeys[key])}</span>
                      <StatusBadge tone={enabled ? "success" : "neutral"}>
                        {enabled
                          ? t("capabilities.enabled")
                          : t("capabilities.disabled")}
                      </StatusBadge>
                    </div>
                  );
                }}
                renderQuota={(key) =>
                  capabilities.quotas[key] && (
                    <>
                      <span className="ws-quota__label">
                        {t(quotaLabelKeys[key])}
                      </span>
                      {renderUsage(key)}
                    </>
                  )
                }
              />
            ))}
          </>
        )}
      </div>
    </section>
  );
}

/** Used, limit, what is left and when it resets, under one meter. */
function QuotaUsage({
  dateFormatter,
  quota,
  quotaKey,
}: {
  dateFormatter: Intl.DateTimeFormat;
  quota: TenantCapabilities["quotas"][QuotaKey] | undefined;
  quotaKey: QuotaKey;
}) {
  const { language, t } = useI18n();
  if (!quota) return null;
  const format = (value: number) =>
    formatQuota(quotaKey, value, language === "vi" ? "vi-VN" : "en-US");
  return (
    <div className="ws-quota__usage">
      {/* Below 80% reads as fine, above it as a warning, full as a stop. */}
      <meter
        aria-label={t(quotaLabelKeys[quotaKey])}
        high={quota.limit * 0.999}
        low={quota.limit * 0.8}
        max={quota.limit}
        optimum={0}
        value={Math.min(quota.used, quota.limit)}
      />
      <strong>
        {t("capabilities.quotaUsage", {
          limit: format(quota.limit),
          used: format(quota.used),
        })}
      </strong>
      <span>
        {t("capabilities.quotaRemaining", {
          remaining: format(quota.remaining),
        })}
      </span>
      {quota.reset_at && (
        <small>
          {t("capabilities.quotaReset", {
            date: dateFormatter.format(new Date(quota.reset_at)),
          })}
        </small>
      )}
    </div>
  );
}

/**
 * One product area: its switches, then its limits. A `fieldset` while the
 * controls can be edited, so saving disables every input at once.
 */
function ControlDomainGroup({
  capabilities,
  disabled,
  domain,
  renderFeature,
  renderQuota,
}: {
  capabilities: TenantCapabilities;
  /** Left out for the read-only view. */
  disabled?: boolean;
  domain: (typeof controlDomains)[number];
  renderFeature: (key: FeatureKey) => ReactNode;
  renderQuota: (key: QuotaKey) => ReactNode;
}) {
  const { t } = useI18n();
  const headingID = useId();
  const Icon = domain.icon;
  const features = featureKeys.filter(
    (key) => featureDomains[key] === domain.id,
  );
  const quotas = quotaKeys.filter((key) => quotaDomains[key] === domain.id);
  const content = (
    <>
      <div className="ws-domain__header">
        <span aria-hidden="true" className="ws-domain__icon">
          <Icon aria-hidden="true" />
        </span>
        <h3 id={headingID}>{t(domain.labelKey)}</h3>
        <span className="ws-domain__count">
          {t("capabilities.domainEnabled", {
            enabled: features.filter(
              (key) => capabilities.features[key]?.enabled === true,
            ).length,
            total: features.length,
          })}
        </span>
      </div>
      <div
        aria-label={t("capabilities.featuresLegend")}
        className="ws-domain__features"
        role="group"
      >
        {features.map((key) => (
          <div className="ws-domain__cell" key={key}>
            {renderFeature(key)}
          </div>
        ))}
      </div>
      <div
        aria-label={t("capabilities.quotasLegend")}
        className="ws-domain__quotas"
        role="group"
      >
        {quotas.map((key) => (
          <div className="ws-quota" key={key}>
            {renderQuota(key)}
          </div>
        ))}
      </div>
    </>
  );
  return disabled === undefined ? (
    <div
      aria-labelledby={headingID}
      className="ws-domain"
      data-tone={domain.tone}
      role="group"
    >
      {content}
    </div>
  ) : (
    <fieldset
      aria-labelledby={headingID}
      className="ws-domain"
      data-tone={domain.tone}
      disabled={disabled}
    >
      {content}
    </fieldset>
  );
}

function TenantFeatureControlsForm({
  actorID,
  capabilities,
  onReload,
  renderUsage,
}: {
  actorID: string;
  capabilities: TenantCapabilities;
  onReload: () => Promise<unknown>;
  renderUsage: (key: QuotaKey) => ReactNode;
}) {
  const { language, t } = useI18n();
  const fieldID = useId();
  const updateControls = useUpdateTenantFeatureControls();
  const draftScope = useMemo(
    () => ({ actorID, tenantID: capabilities.tenant_id }),
    [actorID, capabilities.tenant_id],
  );
  const [draftOverride, setDraftOverride] = useState<ControlsDraft | null>(() =>
    readTenantFeatureControlDraft(draftScope),
  );
  const [quotaErrors, setQuotaErrors] = useState<
    Partial<Record<QuotaKey, string>>
  >({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const draft =
    draftOverride?.base.tenantID === capabilities.tenant_id &&
    draftChanged(draftOverride, capabilities)
      ? draftOverride
      : controlsDraft(capabilities);
  const changed = draftChanged(draft, capabilities);

  useEffect(() => {
    if (draftOverride && draftChanged(draftOverride, capabilities)) {
      writeTenantFeatureControlDraft(draftScope, draftOverride);
      return;
    }
    removeTenantFeatureControlDraft(draftScope);
  }, [capabilities, draftOverride, draftScope]);

  const updateFeature = (key: FeatureKey, enabled: boolean) => {
    setDraftOverride((current) => {
      const source =
        current?.base.tenantID === capabilities.tenant_id &&
        draftChanged(current, capabilities)
          ? current
          : controlsDraft(capabilities);
      return {
        ...source,
        features: { ...source.features, [key]: enabled },
      };
    });
    setFeedback(null);
    updateControls.reset();
  };

  const updateQuota = (key: QuotaKey, value: string) => {
    setDraftOverride((current) => {
      const source =
        current?.base.tenantID === capabilities.tenant_id &&
        draftChanged(current, capabilities)
          ? current
          : controlsDraft(capabilities);
      return {
        ...source,
        quotas: { ...source.quotas, [key]: value },
      };
    });
    setQuotaErrors((current) => ({ ...current, [key]: undefined }));
    setFeedback(null);
    updateControls.reset();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Partial<Record<QuotaKey, string>> = {};
    const quotas = {
      lavie_runs_per_member_per_day: Number(
        draft.quotas.lavie_runs_per_member_per_day,
      ),
      lavie_deep_runs_per_member_per_day: Number(
        draft.quotas.lavie_deep_runs_per_member_per_day,
      ),
      lavie_voice_minutes_per_member_per_day: Number(
        draft.quotas.lavie_voice_minutes_per_member_per_day,
      ),
      lavie_images_per_member_per_day: Number(
        draft.quotas.lavie_images_per_member_per_day,
      ),
      lavie_tokens_per_tenant_per_month: Number(
        draft.quotas.lavie_tokens_per_tenant_per_month,
      ),
      active_availability_polls: Number(draft.quotas.active_availability_polls),
      active_classes: Number(draft.quotas.active_classes),
      active_study_meetings: Number(draft.quotas.active_study_meetings),
      invite_creations_per_hour: Number(draft.quotas.invite_creations_per_hour),
      members: Number(draft.quotas.members),
      availability_poll_range_days: Number(
        draft.quotas.availability_poll_range_days,
      ),
      availability_poll_slots: Number(draft.quotas.availability_poll_slots),
      availability_poll_participants: Number(
        draft.quotas.availability_poll_participants,
      ),
      availability_poll_creations_per_hour: Number(
        draft.quotas.availability_poll_creations_per_hour,
      ),
      availability_poll_capability_creations_per_hour: Number(
        draft.quotas.availability_poll_capability_creations_per_hour,
      ),
      study_meeting_creations_per_hour: Number(
        draft.quotas.study_meeting_creations_per_hour,
      ),
      messages_per_tenant: Number(draft.quotas.messages_per_tenant),
      message_sends_per_hour: Number(draft.quotas.message_sends_per_hour),
      files_per_tenant: Number(draft.quotas.files_per_tenant),
      file_bytes_per_tenant: Number(draft.quotas.file_bytes_per_tenant),
      single_file_bytes: Number(draft.quotas.single_file_bytes),
      file_upload_intents_per_hour: Number(
        draft.quotas.file_upload_intents_per_hour,
      ),
      active_media_spaces: Number(draft.quotas.active_media_spaces),
      media_participants_per_space: Number(
        draft.quotas.media_participants_per_space,
      ),
      active_media_participants: Number(draft.quotas.active_media_participants),
      media_space_starts_per_hour: Number(
        draft.quotas.media_space_starts_per_hour,
      ),
      whiteboard_connections_per_tenant: Number(
        draft.quotas.whiteboard_connections_per_tenant,
      ),
      whiteboard_documents_per_tenant: Number(
        draft.quotas.whiteboard_documents_per_tenant,
      ),
      whiteboard_operations_per_minute: Number(
        draft.quotas.whiteboard_operations_per_minute,
      ),
      whiteboard_storage_bytes_per_tenant: Number(
        draft.quotas.whiteboard_storage_bytes_per_tenant,
      ),
      code_snippets_per_member: Number(draft.quotas.code_snippets_per_member),
      code_storage_bytes_per_tenant: Number(
        draft.quotas.code_storage_bytes_per_tenant,
      ),
    };
    for (const key of quotaKeys) {
      if (!Number.isSafeInteger(quotas[key]) || quotas[key] < 1) {
        errors[key] = t("capabilities.quotaValidation");
      }
    }
    setQuotaErrors(errors);
    setFeedback(null);
    if (Object.keys(errors).length > 0 || !changed) {
      return;
    }

    updateControls.mutate(
      {
        tenantID: capabilities.tenant_id,
        input: {
          expected_version: draft.base.version,
          features: draft.features,
          quotas,
        },
      },
      {
        onSuccess: () => {
          removeTenantFeatureControlDraft(draftScope);
          setDraftOverride(null);
          setFeedback(t("capabilities.updateSuccess"));
        },
      },
    );
  };

  const reload = async () => {
    await onReload();
    removeTenantFeatureControlDraft(draftScope);
    setDraftOverride(null);
    setQuotaErrors({});
    setFeedback(null);
    updateControls.reset();
  };

  return (
    <form
      className="ws-controls"
      data-changed={changed || undefined}
      onSubmit={submit}
    >
      {controlDomains.map((domain) => (
        <ControlDomainGroup
          capabilities={capabilities}
          disabled={updateControls.isPending}
          domain={domain}
          key={domain.id}
          renderFeature={(key) => {
            const configured = configuredFeature(capabilities, key);
            // The checkbox is the workspace's choice. A note appears only
            // when what members get right now is something else.
            const note =
              draft.features[key] !== configured
                ? t("capabilities.flagUnsaved")
                : configured && capabilities.features[key]?.enabled !== true
                  ? t("capabilities.flagHeldOff")
                  : null;
            const labelID = `${fieldID}${key}`;
            const noteID = `${labelID}-note`;
            return (
              <label className="ws-toggle">
                <input
                  aria-describedby={note ? noteID : undefined}
                  aria-labelledby={labelID}
                  checked={draft.features[key]}
                  onChange={(event) => updateFeature(key, event.target.checked)}
                  type="checkbox"
                />
                <span id={labelID}>{t(featureLabelKeys[key])}</span>
                {note && <small id={noteID}>{note}</small>}
              </label>
            );
          }}
          renderQuota={(key) => {
            const typed = Number(draft.quotas[key]);
            return (
              <>
                <TextField
                  error={quotaErrors[key]}
                  hint={
                    byteQuotas.has(key) && Number.isFinite(typed) && typed > 0
                      ? `= ${formatBytes(typed, language === "vi" ? "vi-VN" : "en-US")}`
                      : undefined
                  }
                  inputMode="numeric"
                  label={t(quotaLabelKeys[key])}
                  min={1}
                  onChange={(event) => updateQuota(key, event.target.value)}
                  required
                  type="number"
                  value={draft.quotas[key]}
                />
                {renderUsage(key)}
              </>
            );
          }}
        />
      ))}

      {updateControls.isError && (
        <div className="ws-notice ws-notice--danger" role="alert">
          <span>
            {isConflict(updateControls.error)
              ? t("capabilities.updateConflict")
              : isForbidden(updateControls.error)
                ? t("capabilities.updateForbidden")
                : updateControls.error instanceof APIRequestError &&
                    updateControls.error.status === 400
                  ? t("capabilities.updateInvalid")
                  : t("capabilities.updateError")}
          </span>
          {isConflict(updateControls.error) && (
            <Button onClick={() => void reload()} size="sm" variant="secondary">
              {t("capabilities.reloadLatest")}
            </Button>
          )}
        </div>
      )}

      {feedback && (
        <p className="ws-notice ws-notice--success" role="status">
          {feedback}
        </p>
      )}

      <div className="ws-controls__save">
        {changed && !feedback && (
          <p role="status">{t("capabilities.draftSaved")}</p>
        )}
        <Button
          disabled={!changed || updateControls.isPending}
          leadingIcon={<Save />}
          loading={updateControls.isPending}
          loadingLabel={t("capabilities.updating")}
          type="submit"
        >
          {t("capabilities.updateAction")}
        </Button>
      </div>
    </form>
  );
}
