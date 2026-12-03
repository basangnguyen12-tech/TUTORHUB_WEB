import type { TenantCapabilities } from "@tutorhub/api-client";

export type TenantFeatureKey = keyof TenantCapabilities["features"];
export type TenantQuotaKey = keyof TenantCapabilities["quotas"];

export const tenantFeatureKeys = [
  "lavie_ai",
  "lavie_voice",
  "lavie_image_generation",
  "lavie_student_full_solutions",
  "membership_invitations",
  "class_management",
  "class_invite_links",
  "class_session_scheduling",
  "class_session_recurrence",
  "conversations",
  "file_uploads",
  "classroom_media_rooms",
  "instant_study_rooms",
  "classroom_whiteboards",
  "classroom_code_tool",
  "classroom_code_collaboration",
  "code_snippet_library",
  "classroom_files_tool",
  "classroom_pdf_collaboration",
  "chat_stickers",
  "in_app_notifications",
  "availability_polls",
] as const satisfies readonly TenantFeatureKey[];

export const tenantQuotaKeys = [
  "lavie_runs_per_member_per_day",
  "lavie_deep_runs_per_member_per_day",
  "lavie_voice_minutes_per_member_per_day",
  "lavie_images_per_member_per_day",
  "lavie_tokens_per_tenant_per_month",
  "members",
  "active_classes",
  "invite_creations_per_hour",
  "active_availability_polls",
  "availability_poll_range_days",
  "availability_poll_slots",
  "availability_poll_participants",
  "availability_poll_creations_per_hour",
  "availability_poll_capability_creations_per_hour",
  "active_study_meetings",
  "study_meeting_creations_per_hour",
  "messages_per_tenant",
  "message_sends_per_hour",
  "files_per_tenant",
  "file_bytes_per_tenant",
  "single_file_bytes",
  "file_upload_intents_per_hour",
  "active_media_spaces",
  "media_participants_per_space",
  "active_media_participants",
  "media_space_starts_per_hour",
  "whiteboard_documents_per_tenant",
  "whiteboard_connections_per_tenant",
  "whiteboard_storage_bytes_per_tenant",
  "whiteboard_operations_per_minute",
  "code_snippets_per_member",
  "code_storage_bytes_per_tenant",
] as const satisfies readonly TenantQuotaKey[];

type MissingFeatureKey = Exclude<
  TenantFeatureKey,
  (typeof tenantFeatureKeys)[number]
>;
type MissingQuotaKey = Exclude<
  TenantQuotaKey,
  (typeof tenantQuotaKeys)[number]
>;
void (true satisfies [MissingFeatureKey] extends [never] ? true : never);
void (true satisfies [MissingQuotaKey] extends [never] ? true : never);
