import createClient from "openapi-fetch";
import type { components, paths } from "./generated/schema";
import {
  isLavieAspectRatio,
  isLavieToolResult,
  validLavieAction,
  validLavieMessageProjections,
  readLavieStream,
  type LavieStreamEvent,
} from "./lavieStream";

let currentCSRFToken: string | null = null;

export type HealthResponse = components["schemas"]["HealthResponse"];
export type IdentityLinkRequest = components["schemas"]["IdentityLinkRequest"];
export type OAuthLinkIntentResponse =
  components["schemas"]["LinkIntentResponse"];
/** Preview supported by the Facebook, Google and OIDC account-link screen. */
export type FederatedLinkIntentResponse = OAuthLinkIntentResponse & {
  readonly provider: "facebook" | "google" | "oidc";
};
/** Preview supported by the original Google/OIDC account-link screen. */
export type LinkIntentResponse = FederatedLinkIntentResponse & {
  readonly provider: "google" | "oidc";
};
export type LinkIntentConfirmResponse =
  components["schemas"]["LinkIntentConfirmResponse"];
export type OAuthProvider = components["parameters"]["FederationProvider"];
export type PendingRegistrationPreview =
  components["schemas"]["PendingRegistrationPreview"];
export type PendingRegistrationCompleteRequest =
  components["schemas"]["PendingRegistrationCompleteRequest"];
export type PendingRegistrationResult =
  components["schemas"]["PendingRegistrationResult"];
export type FacebookDeletionStatus =
  components["schemas"]["FacebookDeletionStatus"];
export type EmailSignupStartRequest =
  components["schemas"]["EmailSignupStartRequest"];
export type EmailSignupCompleteRequest =
  components["schemas"]["EmailSignupCompleteRequest"];
export type AuthSignupChallengeResponse =
  components["schemas"]["AuthSignupChallengeResponse"];
export type PasswordLoginRequest =
  components["schemas"]["PasswordLoginRequest"];
export type AuthAuthenticatedResponse =
  components["schemas"]["AuthAuthenticatedResponse"];
export type NativeAuthenticationResponse =
  components["schemas"]["NativeAuthenticationResponse"];
export type EmailCodeLoginStartRequest =
  components["schemas"]["EmailCodeLoginStartRequest"];
export type EmailCodeLoginVerifyRequest =
  components["schemas"]["EmailCodeLoginVerifyRequest"];
export type PhoneStartRequest = components["schemas"]["PhoneStartRequest"];
export type PhoneVerifyRequest = components["schemas"]["PhoneVerifyRequest"];
export type PhoneChallengeResponse =
  components["schemas"]["PhoneChallengeResponse"];
export type PhoneSummary = components["schemas"]["PhoneSummary"];
export type MyPhoneResponse = components["schemas"]["MyPhoneResponse"];
export type PasswordRecoveryStartRequest =
  components["schemas"]["PasswordRecoveryStartRequest"];
export type PasswordRecoveryCompleteRequest =
  components["schemas"]["PasswordRecoveryCompleteRequest"];
export type PasswordRecoveryResponse =
  components["schemas"]["PasswordRecoveryResponse"];
export type MyPasswordStatusResponse =
  components["schemas"]["MyPasswordStatusResponse"];
export type MyPasswordUpdateRequest =
  components["schemas"]["MyPasswordUpdateRequest"];
export type MyPasswordUpdateResponse =
  components["schemas"]["MyPasswordUpdateResponse"];
export type AccountSecurityResponse =
  components["schemas"]["MySecurityResponse"];
/** Security response supported by existing AUTH-08 clients. */
export type MySecurityResponse = Omit<
  AccountSecurityResponse,
  "reauth_methods"
> & {
  readonly reauth_methods: readonly Exclude<
    AccountSecurityResponse["reauth_methods"][number],
    "totp"
  >[];
};
export type MFAStateResponse = components["schemas"]["MFAStateResponse"];
export type MFAVerifyRequest = components["schemas"]["MFAVerifyRequest"];
export type MFAVerifyResponse = components["schemas"]["MFAVerifyResponse"];
export type TOTPEnrollmentResponse =
  components["schemas"]["TOTPEnrollmentResponse"];
export type RecoveryCodesResponse =
  components["schemas"]["RecoveryCodesResponse"];
export type MyLoginMethodsResponse =
  components["schemas"]["MyLoginMethodsResponse"];
export type MySession = components["schemas"]["MySession"];
export type MySessionsResponse = components["schemas"]["MySessionsResponse"];
export type ReauthenticateRequest =
  components["schemas"]["ReauthenticateRequest"];
export type ReauthenticateResponse =
  components["schemas"]["ReauthenticateResponse"];
// Each options response is freshly parsed JSON. The browser WebAuthn parsers
// accept mutable arrays for credential descriptors, transports and algorithms.
type BrowserPasskeyOptions<T> = {
  -readonly [K in keyof T]: BrowserPasskeyOptions<T[K]>;
};
export type PasskeyRequestOptions = BrowserPasskeyOptions<
  components["schemas"]["PasskeyRequestOptions"]
>;
export type PasskeyCreationOptions = BrowserPasskeyOptions<
  components["schemas"]["PasskeyCreationOptions"]
>;
export type PasskeyAssertion = components["schemas"]["PasskeyAssertion"];
export type PasskeyAttestation = components["schemas"]["PasskeyAttestation"];
export type PasskeyAssertionVerifyRequest =
  components["schemas"]["PasskeyAssertionVerifyRequest"];
export type PasskeyRegistrationVerifyRequest =
  components["schemas"]["PasskeyRegistrationVerifyRequest"];
export type PasskeyLabelRequest = components["schemas"]["PasskeyLabelRequest"];
export type MyPasskey = components["schemas"]["MyPasskey"];
export type MyPasskeysResponse = components["schemas"]["MyPasskeysResponse"];
export type RevokeOtherSessionsResponse =
  components["schemas"]["RevokeOtherSessionsResponse"];
export type AuthProvidersResponse =
  components["schemas"]["AuthProvidersResponse"];
export type AuthIdentifierDiscoverRequest =
  components["schemas"]["AuthIdentifierDiscoverRequest"];
export type AuthIdentifierDiscoverResponse =
  components["schemas"]["AuthIdentifierDiscoverResponse"];
export type SSOConnection = components["schemas"]["SSOConnection"];
export type SSODomain = components["schemas"]["SSODomain"];
export type SSOChallenge = components["schemas"]["SSOChallenge"];
export type SSOConnectionList = components["schemas"]["SSOConnectionList"];
export type SSODomainList = components["schemas"]["SSODomainList"];
export type CreateSSOConnectionRequest =
  components["schemas"]["CreateSSOConnectionRequest"];
export type UpdateSSOConnectionRequest =
  components["schemas"]["UpdateSSOConnectionRequest"];
export type CreateSSODomainRequest =
  components["schemas"]["CreateSSODomainRequest"];
export type CurrentUser = components["schemas"]["MeResponse"];
export type CSRFResponse = components["schemas"]["CSRFResponse"];
export type LogoutResponse = components["schemas"]["LogoutResponse"];
export type UserProfile = components["schemas"]["User"];
export type ProfileResponse = components["schemas"]["ProfileResponse"];
export type ProfileUpdateRequest =
  components["schemas"]["ProfileUpdateRequest"];
export type ExternalIdentity = components["schemas"]["ExternalIdentity"];
export type IdentityListResponse =
  components["schemas"]["IdentityListResponse"];
export type IdentityLinkResponse =
  components["schemas"]["IdentityLinkResponse"];
export type CreateTenantRequest = components["schemas"]["CreateTenantRequest"];
export type TenantStatus = components["schemas"]["TenantStatus"];
export type TenantMembership = components["schemas"]["TenantMembership"];
export type Tenant = components["schemas"]["Tenant"];
export type TenantListResponse = components["schemas"]["TenantListResponse"];
export type FeatureCapability = components["schemas"]["FeatureCapability"];
export type QuotaCapability = components["schemas"]["QuotaCapability"];
export type OperationCapability = components["schemas"]["OperationCapability"];
export type TenantFeatureCapabilities =
  components["schemas"]["TenantFeatureCapabilities"];
export type TenantQuotaCapabilities =
  components["schemas"]["TenantQuotaCapabilities"];
export type TenantOperationCapabilities =
  components["schemas"]["TenantOperationCapabilities"];
export type TenantCapabilities = components["schemas"]["TenantCapabilities"];
export type PrivateAlphaEnrollmentResponse =
  components["schemas"]["PrivateAlphaEnrollmentResponse"];
export type UpdatePrivateAlphaEnrollmentRequest =
  components["schemas"]["UpdatePrivateAlphaEnrollmentRequest"];
export type HomeRecentFile = components["schemas"]["HomeRecentFile"];
export type HomeRecentFilePage = components["schemas"]["HomeRecentFilePage"];
export type AuthorizedSearchResultKind =
  components["schemas"]["AuthorizedSearchResultKind"];
export type AuthorizedSearchResult =
  components["schemas"]["AuthorizedSearchResult"];
export type AuthorizedSearchPage =
  components["schemas"]["AuthorizedSearchPage"];
export type TenantFeatureControlValues =
  components["schemas"]["TenantFeatureControlValues"];
export type TenantQuotaControlValues =
  components["schemas"]["TenantQuotaControlValues"];
export type UpdateTenantFeatureControlsRequest =
  components["schemas"]["UpdateTenantFeatureControlsRequest"];
export type ContentFileStatus = components["schemas"]["ContentFileStatus"];
export type ContentFile = components["schemas"]["ContentFile"];
export type ContentFileViewerAccess =
  components["schemas"]["ContentFileViewerAccess"];
export type ContentFilePage = components["schemas"]["ContentFilePage"];
export type CreateFileUploadIntentRequest =
  components["schemas"]["CreateFileUploadIntentRequest"];
export type FinalizeFileUploadRequest =
  components["schemas"]["FinalizeFileUploadRequest"];
export type IssueFileUploadCapabilityRequest =
  components["schemas"]["IssueFileUploadCapabilityRequest"];
export type FileUploadCapability =
  components["schemas"]["FileUploadCapability"];
export type FileDownloadCapability =
  components["schemas"]["FileDownloadCapability"];
export type ContentFileOwnerKind =
  components["schemas"]["ContentFileOwnerKind"];
export type ContentFileRejectionReason =
  components["schemas"]["ContentFileRejectionReason"];
export type RoomDocumentMediaType =
  components["schemas"]["RoomDocumentMediaType"];
export type StudyNoteEntry = components["schemas"]["StudyNoteEntry"];
export type RoomStudyNote = components["schemas"]["RoomStudyNote"];
export type PutRoomStudyNoteRequest =
  components["schemas"]["PutRoomStudyNoteRequest"];
export type SaveRoomChatAttachmentRequest =
  components["schemas"]["SaveRoomChatAttachmentRequest"];
export type RoomDocument = components["schemas"]["RoomDocument"];
export type RoomDocumentViewerAccess =
  components["schemas"]["RoomDocumentViewerAccess"];
export type RoomDocumentLibraryViewerAccess =
  components["schemas"]["RoomDocumentLibraryViewerAccess"];
export type RoomDocumentPage = components["schemas"]["RoomDocumentPage"];
export type CreateRoomDocumentUploadIntentRequest =
  components["schemas"]["CreateRoomDocumentUploadIntentRequest"];
export type RoomDocumentViewCapability =
  components["schemas"]["RoomDocumentViewCapability"];
export type UpdateRoomDocumentRequest =
  components["schemas"]["UpdateRoomDocumentRequest"];
export type CreateFileMultipartUploadRequest =
  components["schemas"]["CreateFileMultipartUploadRequest"];
export type AbortFileMultipartUploadRequest =
  components["schemas"]["AbortFileMultipartUploadRequest"];
export type FileMultipartUpload = components["schemas"]["FileMultipartUpload"];
export type IssueFileMultipartPartCapabilityRequest =
  components["schemas"]["IssueFileMultipartPartCapabilityRequest"];
export type FileMultipartPartCapability =
  components["schemas"]["FileMultipartPartCapability"];
export type CompleteFileMultipartUploadRequest =
  components["schemas"]["CompleteFileMultipartUploadRequest"];
export type CompleteFileMultipartUploadResult =
  components["schemas"]["CompleteFileMultipartUploadResult"];
export type ConversationKind = components["schemas"]["ConversationKind"];
export type ConversationParticipant =
  components["schemas"]["ConversationParticipant"];
export type ConversationViewerAccess =
  components["schemas"]["ConversationViewerAccess"];
export type Conversation = components["schemas"]["Conversation"];
export type ConversationPage = components["schemas"]["ConversationPage"];
export type CreateDirectConversationRequest =
  components["schemas"]["CreateDirectConversationRequest"];
export type MessageState = components["schemas"]["MessageState"];
export type MessageAuthor = components["schemas"]["MessageAuthor"];
export type ActiveMessage = components["schemas"]["ActiveMessage"];
export type DeletedMessage = components["schemas"]["DeletedMessage"];
export type Message = components["schemas"]["Message"];
export type MessageReadState = components["schemas"]["MessageReadState"];
export type MessagePage = components["schemas"]["MessagePage"];
/** MSG-SYNC-01 (ADR-0048 v2 §2): reply-by-ID, moderation and delta sync. */
export type MessageDeletionKind = components["schemas"]["MessageDeletionKind"];
export type MessageContentKind = components["schemas"]["MessageContentKind"];
export type MessageReplyReference =
  components["schemas"]["MessageReplyReference"];
export type ConversationLastMessage =
  components["schemas"]["ConversationLastMessage"];
export type ConversationChangesPage =
  components["schemas"]["ConversationChangesPage"];
export type MessageContextWindow =
  components["schemas"]["MessageContextWindow"];
/** MSG-SYNC-02 (ADR-0048 v2 §3): Zalo tap-accumulating reactions. */
export type MessageReactionKey = components["schemas"]["MessageReactionKey"];
export type MessageReactionCounts =
  components["schemas"]["MessageReactionCounts"];
export type MessageViewerReactionCounts =
  components["schemas"]["MessageViewerReactionCounts"];
export type MessageViewerReactions =
  components["schemas"]["MessageViewerReactions"];
export type MessageReactionsSummary =
  components["schemas"]["MessageReactionsSummary"];
export type AddMessageReactionRequest =
  components["schemas"]["AddMessageReactionRequest"];
export type ClearMessageReactionRequest =
  components["schemas"]["ClearMessageReactionRequest"];
export type MessageReactionMutationRequest =
  components["schemas"]["MessageReactionMutationRequest"];
export type MessageReactorItem = components["schemas"]["MessageReactorItem"];
export type MessageReactionListPage =
  components["schemas"]["MessageReactionListPage"];
/** MSG-SYNC-03 (ADR-0048 v2 §4): server polls and shared pins. */
export type PollEmbedInput = components["schemas"]["PollEmbedInput"];
export type PollVoterVisibility = components["schemas"]["PollVoterVisibility"];
export type PollState = components["schemas"]["PollState"];
export type PollCloseReason = components["schemas"]["PollCloseReason"];
export type PollOption = components["schemas"]["PollOption"];
export type PollViewerState = components["schemas"]["PollViewerState"];
export type PollTally = components["schemas"]["PollTally"];
export type PollEmbed = components["schemas"]["PollEmbed"];
export type PollVoteRequest = components["schemas"]["PollVoteRequest"];
export type AddPollOptionRequest =
  components["schemas"]["AddPollOptionRequest"];
export type PollVoter = components["schemas"]["PollVoter"];
export type PollVotersPage = components["schemas"]["PollVotersPage"];
export type ConversationPollItem =
  components["schemas"]["ConversationPollItem"];
export type ConversationPollsPage =
  components["schemas"]["ConversationPollsPage"];
export type MessagePinInfo = components["schemas"]["MessagePinInfo"];
export type SetMessagePinRequest =
  components["schemas"]["SetMessagePinRequest"];
export type MessagePinResult = components["schemas"]["MessagePinResult"];
export type PinnedMessageItem = components["schemas"]["PinnedMessageItem"];
export type ConversationPinsPage =
  components["schemas"]["ConversationPinsPage"];
/** MSG-SYNC-04 (ADR-0048 v2 §5): the viewer's cross-device personal marks. */
export type MessageViewerMarks = components["schemas"]["MessageViewerMarks"];
export type ViewerMessageMarkItem =
  components["schemas"]["ViewerMessageMarkItem"];
export type UpdateConversationViewerMarksRequest =
  components["schemas"]["UpdateConversationViewerMarksRequest"];
export type UpdateConversationViewerMarksResponse =
  components["schemas"]["UpdateConversationViewerMarksResponse"];
export type StarredMessageItem = components["schemas"]["StarredMessageItem"];
export type StarredMessagesPage = components["schemas"]["StarredMessagesPage"];
export type SendMessageRequest = components["schemas"]["SendMessageRequest"];
export type EditMessageRequest = components["schemas"]["EditMessageRequest"];
export type DeleteMessageRequest =
  components["schemas"]["DeleteMessageRequest"];
export type MarkConversationReadRequest =
  components["schemas"]["MarkConversationReadRequest"];
export type MessageAttachmentKind =
  components["schemas"]["MessageAttachmentKind"];
export type MessageAttachment = components["schemas"]["MessageAttachment"];
/** MSG-STICKER-01 (ADR-0047): curated sticker catalog and sticker embeds. */
export type StickerPackCatalog = components["schemas"]["StickerPackCatalog"];
export type StickerPack = components["schemas"]["StickerPack"];
export type Sticker = components["schemas"]["Sticker"];
export type StickerAsset = components["schemas"]["StickerAsset"];
export type StickerLabels = components["schemas"]["StickerLabels"];
export type StickerEmbed = components["schemas"]["StickerEmbed"];
export type StickerEmbedInput = components["schemas"]["StickerEmbedInput"];
export type UpdateRoomConversationSettingsRequest =
  components["schemas"]["UpdateRoomConversationSettingsRequest"];
/** MSG-SYNC-05A (ADR-0048 v2 §6): class pin setting and unseen reactions. */
export type UpdateClassConversationSettingsRequest =
  components["schemas"]["UpdateClassConversationSettingsRequest"];
export type UpdateConversationNicknameRequest =
  components["schemas"]["UpdateConversationNicknameRequest"];
export type MarkConversationReactionsReadResponse =
  components["schemas"]["MarkConversationReactionsReadResponse"];
/** MSG-UX-POLISH-01 (ADR-0053): presence, room metadata, media counts. */
export type ConversationPeerPresence =
  components["schemas"]["ConversationPeerPresence"];
export type ConversationPeerPresenceStatus = ConversationPeerPresence["status"];
export type ConversationSharedMediaCounts =
  components["schemas"]["ConversationSharedMediaCounts"];
export type ConversationPresenceState =
  components["schemas"]["ConversationPresenceState"];
export type UpdateConversationPresenceRequest =
  components["schemas"]["UpdateConversationPresenceRequest"];

/**
 * MSG-UX-POLISH-01: `afterSequence` is the viewer's local delete-history
 * watermark; the detail's shared media counts only cover newer messages.
 */
export interface GetConversationOptions extends APIRequestOptions {
  afterSequence?: number;
}
type UploadConversationAttachmentBody =
  components["schemas"]["UploadConversationAttachmentRequest"];

/** ADR-0042 upload input; the server sniffs bytes and derives the type. */
export interface UploadConversationAttachmentInput {
  clientAttachmentID: string;
  file: Blob;
  fileName: string;
  widthPx?: number;
  heightPx?: number;
}
export type Notification = components["schemas"]["Notification"];
export type NotificationPage = components["schemas"]["NotificationPage"];
export type NotificationUnreadCount =
  components["schemas"]["NotificationUnreadCount"];
export type NotificationPreference =
  components["schemas"]["NotificationPreference"];
export type UpdateNotificationPreferenceRequest =
  components["schemas"]["UpdateNotificationPreferenceRequest"];
export type CalendarItem = components["schemas"]["CalendarItem"];
export type CalendarItemStatus = components["schemas"]["CalendarItemStatus"];
export type CalendarSourceType = components["schemas"]["CalendarSourceType"];
export type CalendarItemListResponse =
  components["schemas"]["CalendarItemListResponse"];
export type CalendarDisplayPreference =
  components["schemas"]["CalendarDisplayPreference"];
export type UpdateCalendarDisplayPreferenceRequest =
  components["schemas"]["UpdateCalendarDisplayPreferenceRequest"];
export type CalendarWorkingSchedule =
  components["schemas"]["CalendarWorkingSchedule"];
export type UpdateCalendarWorkingScheduleRequest =
  components["schemas"]["UpdateCalendarWorkingScheduleRequest"];
export type CalendarAvailabilityQueryRequest =
  components["schemas"]["CalendarAvailabilityQueryRequest"];
export type CalendarAvailabilityQueryResponse =
  components["schemas"]["CalendarAvailabilityQueryResponse"];
export type CalendarAvailabilityParticipantReference =
  components["schemas"]["CalendarAvailabilityParticipantReference"];
export type CalendarAvailabilityStatus =
  components["schemas"]["CalendarAvailabilityStatus"];
export type CalendarParticipantAvailability =
  components["schemas"]["CalendarParticipantAvailability"];
export type CalendarSuggestedTime =
  components["schemas"]["CalendarSuggestedTime"];
export type MarkAllNotificationsReadResponse =
  components["schemas"]["MarkAllNotificationsReadResponse"];
export type AuditAction = components["schemas"]["AuditAction"];
export type AuditOutcome = components["schemas"]["AuditOutcome"];
export type AuditActor = components["schemas"]["AuditActor"];
export type AuditResource = components["schemas"]["AuditResource"];
export type AuditEvent = components["schemas"]["AuditEvent"];
export type AuditEventPage = components["schemas"]["AuditEventPage"];
export type MembershipInvitationStatus =
  components["schemas"]["MembershipInvitationStatus"];
export type InvitableOrganizationRole =
  components["schemas"]["InvitableOrganizationRole"];
export type MembershipInvitation =
  components["schemas"]["MembershipInvitation"];
export type MembershipInvitationListResponse =
  components["schemas"]["MembershipInvitationListResponse"];
export type CreateMembershipInvitationRequest =
  components["schemas"]["CreateMembershipInvitationRequest"];
export type CreateMembershipInvitationResponse =
  components["schemas"]["CreateMembershipInvitationResponse"];
export type MembershipInvitationTokenRequest =
  components["schemas"]["MembershipInvitationTokenRequest"];
export type MembershipInvitationPreview =
  components["schemas"]["MembershipInvitationPreview"];
export type MembershipInvitationAcceptResponse =
  components["schemas"]["MembershipInvitationAcceptResponse"];
type GeneratedUpdateTenantRequest =
  components["schemas"]["UpdateTenantRequest"];
export type UpdateTenantRequest = GeneratedUpdateTenantRequest &
  (
    | Required<Pick<GeneratedUpdateTenantRequest, "name">>
    | Required<Pick<GeneratedUpdateTenantRequest, "slug">>
    | Required<Pick<GeneratedUpdateTenantRequest, "locale">>
    | Required<Pick<GeneratedUpdateTenantRequest, "timezone">>
  );
export type ArchiveTenantRequest =
  components["schemas"]["ArchiveTenantRequest"];
export type SwitchActiveTenantRequest =
  components["schemas"]["SwitchActiveTenantRequest"];
export type ClassroomClass = components["schemas"]["Class"];
export type ClassStatus = components["schemas"]["ClassStatus"];
export type ClassListResponse = components["schemas"]["ClassListResponse"];
export type CreateClassRequest = components["schemas"]["CreateClassRequest"];
type GeneratedUpdateClassRequest = components["schemas"]["UpdateClassRequest"];
export type UpdateClassRequest = GeneratedUpdateClassRequest &
  (
    | Required<Pick<GeneratedUpdateClassRequest, "code">>
    | Required<Pick<GeneratedUpdateClassRequest, "title">>
    | Required<Pick<GeneratedUpdateClassRequest, "description">>
    | Required<Pick<GeneratedUpdateClassRequest, "timezone">>
    | Required<Pick<GeneratedUpdateClassRequest, "status">>
  );
export type ClassVersionRequest = components["schemas"]["ClassVersionRequest"];
export type TransferClassOwnershipRequest =
  components["schemas"]["TransferClassOwnershipRequest"];
export type ClassEnrollmentStatus =
  components["schemas"]["ClassEnrollmentStatus"];
export type ClassEnrollmentRole = components["schemas"]["ClassEnrollmentRole"];
export type ClassViewerAccess = components["schemas"]["ClassViewerAccess"];
export type ClassSessionStatus = components["schemas"]["ClassSessionStatus"];
export type ClassSessionViewerAccess =
  components["schemas"]["ClassSessionViewerAccess"];
export type ClassSession = components["schemas"]["ClassSession"];
export type ClassSessionListResponse =
  components["schemas"]["ClassSessionListResponse"];
export type CreateClassSessionRequest =
  components["schemas"]["CreateClassSessionRequest"];
type GeneratedUpdateClassSessionRequest =
  components["schemas"]["UpdateClassSessionRequest"];
export type UpdateClassSessionRequest = GeneratedUpdateClassSessionRequest &
  (
    | Required<Pick<GeneratedUpdateClassSessionRequest, "title">>
    | Required<Pick<GeneratedUpdateClassSessionRequest, "description">>
    | Required<Pick<GeneratedUpdateClassSessionRequest, "starts_at">>
    | Required<Pick<GeneratedUpdateClassSessionRequest, "ends_at">>
    | Required<Pick<GeneratedUpdateClassSessionRequest, "timezone">>
  );
export type CancelClassSessionRequest =
  components["schemas"]["CancelClassSessionRequest"];
export type SessionParticipationRole =
  components["schemas"]["SessionParticipationRole"];
export type SessionParticipationBusinessRole =
  components["schemas"]["SessionParticipationBusinessRole"];
export type SessionRSVPState = components["schemas"]["SessionRSVPState"];
export type SessionSelfRSVPState =
  components["schemas"]["SessionSelfRSVPState"];
export type SessionAudienceViewerAccess =
  components["schemas"]["SessionAudienceViewerAccess"];
export type SessionAudienceAttendee =
  components["schemas"]["SessionAudienceAttendee"];
export type SessionAudienceExternalAttendee =
  components["schemas"]["SessionAudienceExternalAttendee"];
export type SessionAudience = components["schemas"]["SessionAudience"];
export type ReplaceSessionAudienceRequest =
  components["schemas"]["ReplaceSessionAudienceRequest"];
export type ReplaceSessionAudienceExternalAttendeeRequest =
  components["schemas"]["ReplaceSessionAudienceExternalAttendeeRequest"];
export type ReplaceSessionAudienceResponse =
  components["schemas"]["ReplaceSessionAudienceResponse"];
export type TransferSessionOrganizerRequest =
  components["schemas"]["TransferSessionOrganizerRequest"];
export type TransferSessionOrganizerResponse =
  components["schemas"]["TransferSessionOrganizerResponse"];
export type RespondToClassSessionRequest =
  components["schemas"]["RespondToClassSessionRequest"];
export type SelfRSVPResponse = components["schemas"]["SelfRSVPResponse"];
export type ResolveExternalCalendarRSVPRequest =
  components["schemas"]["ResolveExternalCalendarRSVPRequest"];
export type RespondExternalCalendarRSVPRequest =
  components["schemas"]["RespondExternalCalendarRSVPRequest"];
export type ExternalCalendarRSVPProjection =
  components["schemas"]["ExternalCalendarRSVPProjection"];
export type ExternalCalendarRSVPMutationResponse =
  components["schemas"]["ExternalCalendarRSVPMutationResponse"];
export type AvailabilityPollAnswerState =
  components["schemas"]["AvailabilityPollAnswerState"];
export type AvailabilityPollAnswerInput =
  components["schemas"]["AvailabilityPollAnswerInput"];
export type AvailabilityPollAnswer =
  components["schemas"]["AvailabilityPollAnswer"];
export type AvailabilityPollAggregateBucket =
  components["schemas"]["AvailabilityPollAggregateBucket"];
export type AvailabilityPollStatus =
  components["schemas"]["AvailabilityPollStatus"];
export type AvailabilityPoll = components["schemas"]["AvailabilityPoll"];
export type AvailabilityPollCapability =
  components["schemas"]["AvailabilityPollCapability"];
export type AvailabilityPollCapabilityScope =
  components["schemas"]["AvailabilityPollCapabilityScope"];
export type AvailabilityPollCapabilitySecret =
  components["schemas"]["AvailabilityPollCapabilitySecret"];
export type AvailabilityPollListResponse =
  components["schemas"]["AvailabilityPollListResponse"];
export type AvailabilityPollMutationResponse =
  components["schemas"]["AvailabilityPollMutationResponse"];
export type AvailabilityPollOutcomeReference =
  components["schemas"]["AvailabilityPollOutcomeReference"];
export type AvailabilityPollOutcomeType =
  components["schemas"]["AvailabilityPollOutcomeType"];
export type AvailabilityPollParticipant =
  components["schemas"]["AvailabilityPollParticipant"];
export type AvailabilityPollParticipantInput =
  components["schemas"]["AvailabilityPollParticipantInput"];
export type AvailabilityPollParticipantKind =
  components["schemas"]["AvailabilityPollParticipantKind"];
export type AvailabilityPollParticipantStatus =
  components["schemas"]["AvailabilityPollParticipantStatus"];
export type AvailabilityPollRankedSlot =
  components["schemas"]["AvailabilityPollRankedSlot"];
export type AvailabilityPollResponseProjection =
  components["schemas"]["AvailabilityPollResponseProjection"];
export type AvailabilityPollResponseActorType =
  components["schemas"]["AvailabilityPollResponseActorType"];
export type AvailabilityPollIndividualResponse =
  components["schemas"]["AvailabilityPollIndividualResponse"];
export type AvailabilityPollIndividualResponsePage =
  components["schemas"]["AvailabilityPollIndividualResponsePage"];
export type AvailabilityPollShareMode =
  components["schemas"]["AvailabilityPollShareMode"];
export type AvailabilityPollSlot =
  components["schemas"]["AvailabilityPollSlot"];
export type AvailabilityPollSlotInput =
  components["schemas"]["AvailabilityPollSlotInput"];
export type AvailabilityPollSummary =
  components["schemas"]["AvailabilityPollSummary"];
export type AvailabilityPollVersionRequest =
  components["schemas"]["AvailabilityPollVersionRequest"];
export type AvailabilityPollViewerCapabilities =
  components["schemas"]["AvailabilityPollViewerCapabilities"];
export type CreateAvailabilityPollRequest =
  components["schemas"]["CreateAvailabilityPollRequest"];
export type UpdateAvailabilityPollRequest =
  components["schemas"]["UpdateAvailabilityPollRequest"];
export type CancelAvailabilityPollRequest =
  components["schemas"]["CancelAvailabilityPollRequest"];
export type ReopenAvailabilityPollRequest =
  components["schemas"]["ReopenAvailabilityPollRequest"];
export type RespondAvailabilityPollRequest =
  components["schemas"]["RespondAvailabilityPollRequest"];
export type CreateAvailabilityPollCapabilityRequest =
  components["schemas"]["CreateAvailabilityPollCapabilityRequest"];
export type RevokeAvailabilityPollCapabilityRequest =
  components["schemas"]["RevokeAvailabilityPollCapabilityRequest"];
export type FinalizeAvailabilityPollRequest =
  components["schemas"]["FinalizeAvailabilityPollRequest"];
export type PublicAvailabilityPoll =
  components["schemas"]["PublicAvailabilityPoll"];
export type PublicAvailabilityPollExchange =
  components["schemas"]["PublicAvailabilityPollExchange"];
export type PublicAvailabilityPollMutationResponse =
  components["schemas"]["PublicAvailabilityPollMutationResponse"];
export type ResolvePublicAvailabilityPollRequest =
  components["schemas"]["ResolvePublicAvailabilityPollRequest"];
export type RespondPublicAvailabilityPollRequest =
  components["schemas"]["RespondPublicAvailabilityPollRequest"];
export type StudyMeeting = components["schemas"]["StudyMeeting"];
export type StudyMeetingStatus = components["schemas"]["StudyMeetingStatus"];
export type StudyMeetingListResponse =
  components["schemas"]["StudyMeetingListResponse"];
export type CreateStudyMeetingRequest =
  components["schemas"]["CreateStudyMeetingRequest"];
export type UpdateStudyMeetingRequest =
  components["schemas"]["UpdateStudyMeetingRequest"];
export type CancelStudyMeetingRequest =
  components["schemas"]["CancelStudyMeetingRequest"];
export type ClassSessionMediaSpaceSource =
  components["schemas"]["ClassSessionMediaSpaceSource"];
export type ClassSessionOccurrenceMediaSpaceSource =
  components["schemas"]["ClassSessionOccurrenceMediaSpaceSource"];
export type StudyMeetingMediaSpaceSource =
  components["schemas"]["StudyMeetingMediaSpaceSource"];
export type InstantMediaSpaceSourceInput =
  components["schemas"]["InstantMediaSpaceSourceInput"];
export type MediaSpaceSource = components["schemas"]["MediaSpaceSource"];
export type CreateMediaSpaceSourceInput =
  components["schemas"]["CreateMediaSpaceSourceInput"];
export type MediaSpaceStatus = components["schemas"]["MediaSpaceStatus"];
export type MediaRoomInstanceStatus =
  components["schemas"]["MediaRoomInstanceStatus"];
export type MediaRoomInstance = components["schemas"]["MediaRoomInstance"];
export type MediaSpaceViewerOperations =
  components["schemas"]["MediaSpaceViewerOperations"];
export type MediaSpace = components["schemas"]["MediaSpace"];
export type WhiteboardCapability =
  components["schemas"]["WhiteboardCapability"];
export type WhiteboardStatus = components["schemas"]["WhiteboardStatus"];
export type WhiteboardViewerCapabilities =
  components["schemas"]["WhiteboardViewerCapabilities"];
export type WhiteboardDocument = components["schemas"]["WhiteboardDocument"];
export type WhiteboardToolProjection =
  components["schemas"]["WhiteboardToolProjection"];
export type CreateWhiteboardRequest =
  components["schemas"]["CreateWhiteboardRequest"];
export type WhiteboardTransitionRequest =
  components["schemas"]["WhiteboardTransitionRequest"];
export type WhiteboardGrantExchangeRequest =
  components["schemas"]["WhiteboardGrantExchangeRequest"];
export type WhiteboardGrantCredential =
  components["schemas"]["WhiteboardGrantCredential"];
export type CodeWorkspaceViewerCapabilities =
  components["schemas"]["CodeWorkspaceViewerCapabilities"];
export type CodeWorkspace = components["schemas"]["CodeWorkspace"];
export type CodeWorkspaceEditorGrant =
  components["schemas"]["CodeWorkspaceEditorGrant"];
export type CodeWorkspaceProjection =
  components["schemas"]["CodeWorkspaceProjection"];
export type CreateCodeWorkspaceRequest =
  components["schemas"]["CreateCodeWorkspaceRequest"];
export type CodeWorkspaceActorGrantRequest =
  components["schemas"]["CodeWorkspaceActorGrantRequest"];
export type PdfPresentationViewerCapabilities =
  components["schemas"]["PdfPresentationViewerCapabilities"];
export type PdfPresentationDocument =
  components["schemas"]["PdfPresentationDocument"];
export type PdfPresentation = components["schemas"]["PdfPresentation"];
export type PdfAnnotatorGrant = components["schemas"]["PdfAnnotatorGrant"];
export type PdfPresentationProjection =
  components["schemas"]["PdfPresentationProjection"];
export type PresentPdfDocumentRequest =
  components["schemas"]["PresentPdfDocumentRequest"];
export type PdfPresentationActorGrantRequest =
  components["schemas"]["PdfPresentationActorGrantRequest"];
export type CodeLanguage = components["schemas"]["CodeLanguage"];
export type CodeSnippetVisibility =
  components["schemas"]["CodeSnippetVisibility"];
export type CodeSnippetViewerCapabilities =
  components["schemas"]["CodeSnippetViewerCapabilities"];
export type CodeSnippetSummary = components["schemas"]["CodeSnippetSummary"];
export type CodeSnippet = components["schemas"]["CodeSnippet"];
export type CodeSnippetList = components["schemas"]["CodeSnippetList"];
export type CreateCodeSnippetRequest =
  components["schemas"]["CreateCodeSnippetRequest"];
export type UpdateCodeSnippetRequest =
  components["schemas"]["UpdateCodeSnippetRequest"];
export type CodeScratchpadFile = components["schemas"]["CodeScratchpadFile"];
export type CodeScratchpad = components["schemas"]["CodeScratchpad"];
export type CodeScratchpadProjection =
  components["schemas"]["CodeScratchpadProjection"];
export type PutCodeScratchpadRequest =
  components["schemas"]["PutCodeScratchpadRequest"];
export type CodeSharedScratchpadSummary =
  components["schemas"]["CodeSharedScratchpadSummary"];
export type CodeSharedScratchpad =
  components["schemas"]["CodeSharedScratchpad"];
export type CodeSharedScratchpadList =
  components["schemas"]["CodeSharedScratchpadList"];

export interface CodeSnippetListQuery {
  scope: CodeSnippetVisibility;
  classID?: string;
  language?: CodeLanguage;
  query?: string;
  cursor?: string;
  limit?: number;
}
export type CreateMediaSpaceRequest =
  components["schemas"]["CreateMediaSpaceRequest"];
export type MediaSpaceTransitionRequest =
  components["schemas"]["MediaSpaceTransitionRequest"];
export type RecoverMediaSpaceRequest =
  components["schemas"]["RecoverMediaSpaceRequest"];
export type MediaParticipantKey = components["schemas"]["MediaParticipantKey"];
export type MediaParticipantConnectionState =
  components["schemas"]["MediaParticipantConnectionState"];
export type MediaParticipantModerationOperations =
  components["schemas"]["MediaParticipantModerationOperations"];
export type MediaParticipant = components["schemas"]["MediaParticipant"];
export type MediaRaisedHand = components["schemas"]["MediaRaisedHand"];
export type MediaReaction = components["schemas"]["MediaReaction"];
export type MediaReactionCluster =
  components["schemas"]["MediaReactionCluster"];
export type MediaSignalViewerOperations =
  components["schemas"]["MediaSignalViewerOperations"];
export type MediaParticipantSnapshot =
  components["schemas"]["MediaParticipantSnapshot"];
export type MediaSignalKind = components["schemas"]["MediaSignalKind"];
export type MediaSignalMutationRequest =
  components["schemas"]["MediaSignalMutationRequest"];
export type MediaProviderEffectStatus =
  components["schemas"]["MediaProviderEffectStatus"];
export type MediaRequiredProviderEffectStatus =
  components["schemas"]["MediaRequiredProviderEffectStatus"];
export type MediaSpaceLockRequest =
  components["schemas"]["MediaSpaceLockRequest"];
export type MediaSpaceLockResult =
  components["schemas"]["MediaSpaceLockResult"];
export type MediaParticipantRoleRequest =
  components["schemas"]["MediaParticipantRoleRequest"];
export type MediaParticipantModerationRequest =
  components["schemas"]["MediaParticipantModerationRequest"];
export type MediaParticipantModerationResult =
  components["schemas"]["MediaParticipantModerationResult"];
export type MediaModerationResult =
  components["schemas"]["MediaModerationResult"];
export type MediaProviderConvergenceProblem =
  components["schemas"]["MediaProviderConvergenceProblem"];
export type MediaInstanceRole = components["schemas"]["MediaInstanceRole"];
export type MediaJoinAttemptRequest =
  components["schemas"]["MediaJoinAttemptRequest"];
export type MediaJoinAttemptStatus =
  components["schemas"]["MediaJoinAttemptStatus"];
export type MediaJoinAttempt = components["schemas"]["MediaJoinAttempt"];
export type MediaJoinAttemptCancelRequest =
  components["schemas"]["MediaJoinAttemptCancelRequest"];
export type MediaAdmissionStatus =
  components["schemas"]["MediaAdmissionStatus"];
export type MediaAdmission = components["schemas"]["MediaAdmission"];
export type MediaAdmissionQueue = components["schemas"]["MediaAdmissionQueue"];
export type MediaAdmissionMutationRequest =
  components["schemas"]["MediaAdmissionMutationRequest"];
export type MediaSpaceMemberStatus =
  components["schemas"]["MediaSpaceMemberStatus"];
export type MediaSpaceMember = components["schemas"]["MediaSpaceMember"];
export type MediaSpaceMemberList =
  components["schemas"]["MediaSpaceMemberList"];
export type MediaSpaceMemberInviteRequest =
  components["schemas"]["MediaSpaceMemberInviteRequest"];
export type MediaSpaceMemberMutationRequest =
  components["schemas"]["MediaSpaceMemberMutationRequest"];
export type MediaInstanceCredentialRequest =
  components["schemas"]["MediaInstanceCredentialRequest"];
export type MediaInstanceCredential =
  components["schemas"]["MediaInstanceCredential"];
export type MediaDiagnosticRequest =
  components["schemas"]["MediaDiagnosticRequest"];
export type MediaDiagnosticStage =
  components["schemas"]["MediaDiagnosticStage"];
export type MediaDiagnosticOutcome =
  components["schemas"]["MediaDiagnosticOutcome"];
export type MediaDiagnosticErrorCode =
  components["schemas"]["MediaDiagnosticErrorCode"];
export type MediaDiagnosticNetworkQuality =
  components["schemas"]["MediaDiagnosticNetworkQuality"];
export type MediaDiagnosticMediaPath =
  components["schemas"]["MediaDiagnosticMediaPath"];
export type MediaDiagnosticExportRequest =
  components["schemas"]["MediaDiagnosticExportRequest"];
export type MediaDiagnosticExport =
  components["schemas"]["MediaDiagnosticExport"];
export type MediaDiagnosticMetrics =
  components["schemas"]["MediaDiagnosticMetrics"];
export type ClassSessionRecurrenceRule =
  components["schemas"]["ClassSessionRecurrenceRule"];
export type ClassSessionSeries = components["schemas"]["ClassSessionSeries"];
export type CreateClassSessionSeriesRequest =
  components["schemas"]["CreateClassSessionSeriesRequest"];
export type ClassSessionOccurrenceMutationRequest =
  components["schemas"]["ClassSessionOccurrenceMutationRequest"];
export type ClassSessionSeriesMutationResponse =
  components["schemas"]["ClassSessionSeriesMutationResponse"];
export type ClassSessionSeriesScopePreview =
  components["schemas"]["ClassSessionSeriesScopePreview"];
export type ClassEnrollment = components["schemas"]["ClassEnrollment"];
export type CreateClassEnrollmentRequest =
  components["schemas"]["CreateClassEnrollmentRequest"];
export type ClassInviteCodeStatus =
  components["schemas"]["ClassInviteCodeStatus"];
export type ClassInviteCode = components["schemas"]["ClassInviteCode"];
export type ClassInviteCodeListResponse =
  components["schemas"]["ClassInviteCodeListResponse"];
export type CreateClassInviteCodeRequest =
  components["schemas"]["CreateClassInviteCodeRequest"];
export type CreateClassInviteCodeResponse =
  components["schemas"]["CreateClassInviteCodeResponse"];
export type ClassInvitationTokenRequest =
  components["schemas"]["ClassInvitationTokenRequest"];
export type JoinClassInvitationResponse =
  components["schemas"]["JoinClassInvitationResponse"];
export type ClassRosterUser = components["schemas"]["ClassRosterUser"];
export type ClassRosterOwner = components["schemas"]["ClassRosterOwner"];
export type ClassRosterMember = components["schemas"]["ClassRosterMember"];
export type ClassRosterPage = components["schemas"]["ClassRosterPage"];
export type ClassRosterMutationResponse =
  components["schemas"]["ClassRosterMutationResponse"];
export type UpdateClassRosterRoleRequest =
  components["schemas"]["UpdateClassRosterRoleRequest"];
export type ClassRosterBulkAction =
  components["schemas"]["ClassRosterBulkAction"];
export type ClassRosterBulkRequest =
  components["schemas"]["ClassRosterBulkRequest"];
export type ClassRosterBulkResponse =
  components["schemas"]["ClassRosterBulkResponse"];
export interface ListClassesInput {
  cursor?: string;
  limit?: number;
  status?: ClassStatus;
}
export interface ListClassFilesInput {
  cursor?: string;
  limit?: number;
}
export interface ListRoomDocumentsInput {
  cursor?: string;
  limit?: number;
}
export interface ListHomeRecentFilesInput {
  limit?: number;
}
export interface SearchAuthorizedResourcesInput {
  q: string;
  limit?: number;
}
export interface ListClassSessionsInput {
  range_start: string;
  range_end: string;
  cursor?: string;
  limit?: number;
}
export interface ListClassRosterInput {
  cursor?: string;
  limit?: number;
  search?: string;
  status?: ClassEnrollmentStatus;
}
export interface ListAuditEventsInput {
  occurredFrom?: string;
  occurredTo?: string;
  action?: AuditAction;
  resourceType?: string;
  resourceID?: string;
  outcome?: AuditOutcome;
  limit?: number;
  cursor?: string;
}
export interface ListNotificationsInput {
  cursor?: string;
  limit?: number;
  unreadOnly?: boolean;
}
export interface ListConversationsInput {
  cursor?: string;
  kind?: ConversationKind;
  limit?: number;
}
export interface ListConversationMessagesInput {
  cursor?: string;
  limit?: number;
}
/**
 * MSG-SYNC-01: `after_seq` is the last covered `activity_seq`. MSG-SYNC-04:
 * `marks_after` is the viewer's private marks cursor (`marks_cursor`).
 */
export interface ListConversationChangesInput {
  after_seq: number;
  limit?: number;
  marks_after?: string;
}
/** MSG-SYNC-01: older/newer neighbours around a target message (0..50). */
export interface GetConversationMessageContextInput {
  after?: number;
  before?: number;
}
/** MSG-SYNC-02: one page of the "who reacted" sheet (limit 1..100). */
export interface ListConversationMessageReactionsInput {
  cursor?: string;
  limit?: number;
  reaction_key?: MessageReactionKey;
}
/** MSG-SYNC-03: one page of the poll voters sheet (limit 1..100). */
export interface ListConversationPollVotersInput {
  cursor?: string;
  limit?: number;
  option_index?: number;
}
/** MSG-SYNC-03: one page of the board polls tab (limit 1..50). */
export interface ListConversationPollsInput {
  cursor?: string;
  limit?: number;
}
/** MSG-SYNC-04: one page of the viewer's starred messages (limit 1..50). */
export interface ListConversationViewerMarksInput {
  cursor?: string;
  limit?: number;
}
export interface ListCalendarItemsInput {
  from: string;
  to: string;
  viewer_timezone: string;
  types?: readonly CalendarSourceType[];
  class_ids?: readonly string[];
  statuses?: readonly CalendarItemStatus[];
  search?: string;
  cursor?: string;
  limit?: number;
}
export interface ListAvailabilityPollsInput {
  limit?: number;
  status?: AvailabilityPollStatus;
}
export interface ListAvailabilityPollIndividualResponsesInput {
  cursor?: string;
  limit?: number;
}
export interface ListStudyMeetingsInput {
  from?: string;
  limit?: number;
  to?: string;
}
export type MediaTokenResponse = components["schemas"]["MediaTokenResponse"];
export type MediaEventRequest = components["schemas"]["MediaEventRequest"];
export type Problem = components["schemas"]["Problem"];

export class APIRequestError extends Error {
  readonly status: number;
  readonly problem?: Problem;
  readonly retryAfterSeconds?: number;

  constructor(status: number, problem?: Problem, retryAfterSeconds?: number) {
    super(
      problem?.detail ?? problem?.title ?? `Core API phản hồi HTTP ${status}.`,
    );
    this.name = "APIRequestError";
    this.status = status;
    this.problem = problem;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface APIRequestOptions {
  baseUrl?: string;
  signal?: AbortSignal;
  fetch?: (request: Request) => Promise<Response>;
}

export type HealthRequestOptions = APIRequestOptions;

export function createTutorHubClient(options: APIRequestOptions = {}) {
  const baseUrl = resolveBaseUrl(options.baseUrl ?? "/api");

  return createClient<paths>({
    baseUrl,
    credentials: "include",
    fetch: createNormalizedFetch(baseUrl, options.fetch),
  });
}

export function getLoginURL(
  returnTo = "/app/home",
  options: Pick<APIRequestOptions, "baseUrl"> = {},
): string {
  const baseUrl = resolveBaseUrl(options.baseUrl ?? "/api");
  const loginURL = normalizeOverlappingPath(
    new URL(`${baseUrl}/api/v1/auth/login`),
    baseUrl,
  );
  loginURL.searchParams.set("return_to", returnTo);
  return loginURL.toString();
}

export function buildOAuthStartURL(
  provider: OAuthProvider,
  input: {
    returnTo?: string;
    intent?: "login" | "reauth";
    loginHint?: string;
    domain?: string;
  } = {},
  options: Pick<APIRequestOptions, "baseUrl"> = {},
): string {
  const baseUrl = resolveBaseUrl(options.baseUrl ?? "/api");
  const startURL = normalizeOverlappingPath(
    new URL(
      `${baseUrl}/api/v1/auth/oauth/${encodeURIComponent(provider)}/start`,
    ),
    baseUrl,
  );
  startURL.searchParams.set("return_to", input.returnTo ?? "/app/home");
  startURL.searchParams.set("intent", input.intent ?? "login");
  if (input.loginHint) startURL.searchParams.set("login_hint", input.loginHint);
  if (input.domain) startURL.searchParams.set("domain", input.domain);
  return startURL.toString();
}

export async function getHealth(
  options: HealthRequestOptions = {},
): Promise<HealthResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/health",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  if (!response.ok || data === undefined) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }

  return data;
}

export async function getAuthProviders(
  options: APIRequestOptions = {},
): Promise<AuthProvidersResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/auth/providers",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData<AuthProvidersResponse>(
    data as AuthProvidersResponse | undefined,
    error,
    response,
  );
}

export async function discoverAuthIdentifier(
  input: AuthIdentifierDiscoverRequest,
  options: APIRequestOptions = {},
): Promise<AuthIdentifierDiscoverResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/identifier/discover",
    {
      // Browsers own Origin/Sec-Fetch-Site. Do not synthesize a trusted origin
      // from the API URL (which can differ from the application's origin).
      params: { header: { Origin: globalThis.location?.origin ?? "null" } },
      headers: { Accept: "application/json" },
      body: input,
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<AuthIdentifierDiscoverResponse>(data, error, response);
}

function preAuthRequestOptions(options: APIRequestOptions) {
  return {
    params: { header: { Origin: globalThis.location?.origin ?? "null" } },
    headers: { Accept: "application/json" },
    signal: options.signal,
    cache: "no-store" as const,
    referrerPolicy: "no-referrer" as const,
  };
}

export async function getPendingRegistration(
  options: APIRequestOptions = {},
): Promise<PendingRegistrationPreview> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/auth/pending-registration",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<PendingRegistrationPreview>(data, error, response);
}

export async function startPendingRegistration(
  input: EmailSignupStartRequest,
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/pending-registration/start",
    { ...preAuthRequestOptions(options), body: input },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function resendPendingRegistration(
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/pending-registration/resend",
    { ...preAuthRequestOptions(options), body: {} },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function completePendingRegistration(
  input: PendingRegistrationCompleteRequest,
  options: APIRequestOptions = {},
): Promise<PendingRegistrationResult> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/pending-registration/complete",
    { ...preAuthRequestOptions(options), body: input },
  );
  const result = requireData<PendingRegistrationResult>(data, error, response);
  if (result.status === "authenticated") currentCSRFToken = null;
  return result;
}

export async function cancelPendingRegistration(
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/pending-registration/cancel",
    { ...preAuthRequestOptions(options), body: {} },
  );
  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

export async function getFacebookDeletionStatus(
  confirmationCode: string,
  options: APIRequestOptions = {},
): Promise<FacebookDeletionStatus> {
  if (!/^[0-9a-f]{32}$/.test(confirmationCode)) {
    throw new TypeError("Invalid deletion confirmation code.");
  }
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/auth/oauth/facebook/data-deletion/{code}",
    {
      params: { path: { code: confirmationCode } },
      headers: { Accept: "application/json" },
      credentials: "omit",
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<FacebookDeletionStatus>(data, error, response);
}

export async function startEmailSignup(
  input: EmailSignupStartRequest,
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/signup/email/start",
    { ...preAuthRequestOptions(options), body: input },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function resendAuthChallenge(
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/challenges/resend",
    { ...preAuthRequestOptions(options), body: {} },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function completeEmailSignup(
  input: EmailSignupCompleteRequest,
  options: APIRequestOptions = {},
): Promise<AuthAuthenticatedResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/signup/email/complete",
    { ...preAuthRequestOptions(options), body: input },
  );
  const result = requireData<AuthAuthenticatedResponse>(data, error, response);
  currentCSRFToken = null;
  return result;
}

export async function loginWithPassword(
  input: PasswordLoginRequest,
  options: APIRequestOptions = {},
): Promise<NativeAuthenticationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/password/login",
    { ...preAuthRequestOptions(options), body: input },
  );
  const result = requireData<NativeAuthenticationResponse>(
    data as NativeAuthenticationResponse | undefined,
    error,
    response,
  );
  if (result.status === "authenticated") currentCSRFToken = null;
  return result;
}

export async function startEmailCodeLogin(
  input: EmailCodeLoginStartRequest,
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/email-code/start",
    { ...preAuthRequestOptions(options), body: input },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function verifyEmailCodeLogin(
  input: EmailCodeLoginVerifyRequest,
  options: APIRequestOptions = {},
): Promise<NativeAuthenticationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/email-code/verify",
    { ...preAuthRequestOptions(options), body: input },
  );
  const result = requireData<NativeAuthenticationResponse>(
    data as NativeAuthenticationResponse | undefined,
    error,
    response,
  );
  if (result.status === "authenticated") currentCSRFToken = null;
  return result;
}

export async function startPhoneLogin(
  input: PhoneStartRequest,
  options: APIRequestOptions = {},
): Promise<PhoneChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/phone/start",
    { ...preAuthRequestOptions(options), body: input },
  );
  return requireData<PhoneChallengeResponse>(data, error, response);
}

export async function verifyPhoneLogin(
  input: PhoneVerifyRequest,
  options: APIRequestOptions = {},
): Promise<NativeAuthenticationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/phone/verify",
    { ...preAuthRequestOptions(options), body: input },
  );
  const result = requireData<NativeAuthenticationResponse>(
    data as NativeAuthenticationResponse | undefined,
    error,
    response,
  );
  if (result.status === "authenticated") currentCSRFToken = null;
  return result;
}

export async function getMyPhone(
  options: APIRequestOptions = {},
): Promise<MyPhoneResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/phone",
    {
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    },
  );
  return requireData<MyPhoneResponse>(data, error, response);
}

// Settings mutations require a freshly issued token tied to the current session.
async function phoneMutationOptions(options: APIRequestOptions) {
  const { csrf_token } = await rotateCSRFToken(options);
  return securityMutationOptions(csrf_token, options);
}

export async function startMyPhone(
  input: PhoneStartRequest,
  options: APIRequestOptions = {},
): Promise<PhoneChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/phone/start",
    { ...(await phoneMutationOptions(options)), body: input },
  );
  return requireData<PhoneChallengeResponse>(data, error, response);
}

export async function resendMyPhoneChallenge(
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/challenges/resend",
    { ...(await phoneMutationOptions(options)), body: {} },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function verifyMyPhone(
  input: PhoneVerifyRequest,
  options: APIRequestOptions = {},
): Promise<MyPhoneResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/phone/verify",
    { ...(await phoneMutationOptions(options)), body: input },
  );
  return requireData<MyPhoneResponse>(data, error, response);
}

export async function removeMyPhone(
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/me/phone",
    await phoneMutationOptions(options),
  );
  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
  currentCSRFToken = null;
}

export async function startPasswordRecovery(
  input: PasswordRecoveryStartRequest,
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/password/recovery/start",
    { ...preAuthRequestOptions(options), body: input },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function completePasswordRecovery(
  input: PasswordRecoveryCompleteRequest,
  options: APIRequestOptions = {},
): Promise<PasswordRecoveryResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/password/recovery/complete",
    { ...preAuthRequestOptions(options), body: input },
  );
  const result = requireData<PasswordRecoveryResponse>(
    data as PasswordRecoveryResponse | undefined,
    error,
    response,
  );
  if (result.status === "password_reset") currentCSRFToken = null;
  return result;
}

export async function getMyPasswordStatus(
  options: APIRequestOptions = {},
): Promise<MyPasswordStatusResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/password",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData<MyPasswordStatusResponse>(data, error, response);
}

export async function updateMyPassword(
  input: MyPasswordUpdateRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MyPasswordUpdateResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/password",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  const result = requireData<MyPasswordUpdateResponse>(data, error, response);
  currentCSRFToken = null;
  return result;
}

export async function getMySecurity(
  options: APIRequestOptions = {},
): Promise<AccountSecurityResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/security",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<AccountSecurityResponse>(
    data as AccountSecurityResponse | undefined,
    error,
    response,
  );
}

export async function listMyLoginMethods(
  options: APIRequestOptions = {},
): Promise<MyLoginMethodsResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/login-methods",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<MyLoginMethodsResponse>(
    data as MyLoginMethodsResponse | undefined,
    error,
    response,
  );
}

export async function listMySessions(
  options: APIRequestOptions = {},
): Promise<MySessionsResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/sessions",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<MySessionsResponse>(
    data as MySessionsResponse | undefined,
    error,
    response,
  );
}

function securityMutationOptions(
  csrfToken: string,
  options: APIRequestOptions,
) {
  return {
    params: {
      header: {
        "X-CSRF-Token": csrfToken,
        Origin: globalThis.location?.origin ?? "null",
      },
    },
    headers: { Accept: "application/json" },
    signal: options.signal,
    cache: "no-store" as const,
    referrerPolicy: "no-referrer" as const,
  };
}

export async function startPasskeyAssertion(
  options: APIRequestOptions = {},
): Promise<PasskeyRequestOptions> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/passkeys/assertion/options",
    { ...preAuthRequestOptions(options), body: {} },
  );
  return requireData<PasskeyRequestOptions>(
    data as PasskeyRequestOptions | undefined,
    error,
    response,
  );
}

export async function verifyPasskeyAssertion(
  input: PasskeyAssertionVerifyRequest,
  options: APIRequestOptions = {},
): Promise<NativeAuthenticationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/passkeys/assertion/verify",
    { ...preAuthRequestOptions(options), body: input },
  );
  const result = requireData<NativeAuthenticationResponse>(
    data as NativeAuthenticationResponse | undefined,
    error,
    response,
  );
  if (result.status === "authenticated") currentCSRFToken = null;
  return result;
}

export async function getPendingMFA(
  options: APIRequestOptions = {},
): Promise<MFAStateResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/auth/mfa",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<MFAStateResponse>(
    data as MFAStateResponse | undefined,
    error,
    response,
  );
}

export async function startMFAPasskey(
  options: APIRequestOptions = {},
): Promise<PasskeyRequestOptions> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/mfa/passkey/options",
    {
      ...preAuthRequestOptions(options),
      body: {},
    },
  );
  return requireData<PasskeyRequestOptions>(
    data as PasskeyRequestOptions | undefined,
    error,
    response,
  );
}

export async function verifyMFA(
  input: MFAVerifyRequest,
  options: APIRequestOptions = {},
): Promise<MFAVerifyResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/mfa/verify",
    {
      ...preAuthRequestOptions(options),
      body: input,
    },
  );
  const result = requireData<MFAVerifyResponse>(data, error, response);
  currentCSRFToken = null;
  return result;
}

export async function enrollTOTP(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<TOTPEnrollmentResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/mfa/totp/enroll",
    {
      ...securityMutationOptions(csrfToken, options),
      body: {},
    },
  );
  return requireData<TOTPEnrollmentResponse>(data, error, response);
}

export async function confirmTOTP(
  code: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RecoveryCodesResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/mfa/totp/confirm",
    {
      ...securityMutationOptions(csrfToken, options),
      body: { code },
    },
  );
  const result = requireData<RecoveryCodesResponse>(
    data as RecoveryCodesResponse | undefined,
    error,
    response,
  );
  currentCSRFToken = null;
  return result;
}

export async function disableTOTP(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/me/mfa/totp",
    securityMutationOptions(csrfToken, options),
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function regenerateRecoveryCodes(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RecoveryCodesResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/mfa/recovery-codes",
    {
      ...securityMutationOptions(csrfToken, options),
      body: {},
    },
  );
  return requireData<RecoveryCodesResponse>(
    data as RecoveryCodesResponse | undefined,
    error,
    response,
  );
}

export async function startPasskeyReauthentication(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PasskeyRequestOptions> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/reauth/passkey/options",
    { ...securityMutationOptions(csrfToken, options), body: {} },
  );
  return requireData<PasskeyRequestOptions>(
    data as PasskeyRequestOptions | undefined,
    error,
    response,
  );
}

export async function listMyPasskeys(
  options: APIRequestOptions = {},
): Promise<MyPasskeysResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/passkeys",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<MyPasskeysResponse>(
    data as MyPasskeysResponse | undefined,
    error,
    response,
  );
}

export async function startPasskeyRegistration(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PasskeyCreationOptions> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/passkeys/registration/options",
    { ...securityMutationOptions(csrfToken, options), body: {} },
  );
  return requireData<PasskeyCreationOptions>(
    data as PasskeyCreationOptions | undefined,
    error,
    response,
  );
}

export async function verifyPasskeyRegistration(
  input: PasskeyRegistrationVerifyRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MyPasskey> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/passkeys/registration/verify",
    { ...securityMutationOptions(csrfToken, options), body: input },
  );
  return requireData<MyPasskey>(data as MyPasskey | undefined, error, response);
}

export async function renameMyPasskey(
  passkeyID: string,
  input: PasskeyLabelRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MyPasskey> {
  const request = securityMutationOptions(csrfToken, options);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/me/passkeys/{passkey_id}",
    {
      ...request,
      params: { ...request.params, path: { passkey_id: passkeyID } },
      body: input,
    },
  );
  return requireData<MyPasskey>(data as MyPasskey | undefined, error, response);
}

export async function revokeMyPasskey(
  passkeyID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const request = securityMutationOptions(csrfToken, options);
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/me/passkeys/{passkey_id}",
    {
      ...request,
      params: { ...request.params, path: { passkey_id: passkeyID } },
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function startReauthEmailCode(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AuthSignupChallengeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/reauth/email-code/start",
    {
      ...securityMutationOptions(csrfToken, options),
      body: {},
    },
  );
  return requireData<AuthSignupChallengeResponse>(data, error, response);
}

export async function reauthenticate(
  input: ReauthenticateRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ReauthenticateResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/reauth",
    {
      ...securityMutationOptions(csrfToken, options),
      body: input,
    },
  );
  const result = requireData<ReauthenticateResponse>(data, error, response);
  currentCSRFToken = null;
  return result;
}

export async function revokeMySession(
  sessionID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const requestOptions = securityMutationOptions(csrfToken, options);
  const { error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/sessions/{session_id}/revoke",
    {
      ...requestOptions,
      params: { ...requestOptions.params, path: { session_id: sessionID } },
      body: {},
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function revokeOtherSessions(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RevokeOtherSessionsResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/sessions/revoke-others",
    {
      ...securityMutationOptions(csrfToken, options),
      body: {},
    },
  );
  return requireData<RevokeOtherSessionsResponse>(data, error, response);
}

export async function getCurrentUser(
  options: APIRequestOptions = {},
): Promise<CurrentUser> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CurrentUser>(
    data as CurrentUser | undefined,
    error,
    response,
  );
}

export async function getProfile(
  options: APIRequestOptions = {},
): Promise<ProfileResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/profile",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ProfileResponse>(
    data as ProfileResponse | undefined,
    error,
    response,
  );
}

export async function updateProfile(
  input: ProfileUpdateRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ProfileResponse> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/me/profile",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ProfileResponse>(
    data as ProfileResponse | undefined,
    error,
    response,
  );
}

export async function uploadMyAvatar(
  file: Blob,
  fileName: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ProfileResponse> {
  const form = new FormData();
  form.append("file", file, fileName);
  type UploadAvatarBody = NonNullable<
    paths["/api/v1/me/avatar"]["put"]["requestBody"]
  >["content"]["multipart/form-data"];
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/me/avatar",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: form as unknown as UploadAvatarBody,
      bodySerializer: (body) => body as unknown as FormData,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ProfileResponse>(
    data as ProfileResponse | undefined,
    error,
    response,
  );
}

export async function deleteMyAvatar(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ProfileResponse> {
  const { data, error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/me/avatar",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ProfileResponse>(
    data as ProfileResponse | undefined,
    error,
    response,
  );
}

export async function listIdentities(
  options: APIRequestOptions = {},
): Promise<IdentityListResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/me/identities",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<IdentityListResponse>(
    data as IdentityListResponse | undefined,
    error,
    response,
  );
}

export async function beginIdentityLink(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<IdentityLinkResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/identities/link",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<IdentityLinkResponse>(
    data as IdentityLinkResponse | undefined,
    error,
    response,
  );
}

export async function linkIdentity(
  input: IdentityLinkRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<IdentityLinkResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/me/identities/link",
    { ...securityMutationOptions(csrfToken, options), body: input },
  );
  return requireData<IdentityLinkResponse>(
    data as IdentityLinkResponse | undefined,
    error,
    response,
  );
}

export async function getLinkIntent(
  options: APIRequestOptions = {},
): Promise<LinkIntentResponse> {
  const preview = await getOAuthLinkIntent(options);
  const { provider } = preview;
  if (provider !== "google" && provider !== "oidc") {
    throw new Error("The account-link screen does not support this provider.");
  }
  return { ...preview, provider };
}

export async function getFederatedLinkIntent(
  options: APIRequestOptions = {},
): Promise<FederatedLinkIntentResponse> {
  const preview = await getOAuthLinkIntent(options);
  const { provider } = preview;
  if (provider !== "facebook" && provider !== "google" && provider !== "oidc") {
    throw new Error("The account-link screen does not support this provider.");
  }
  return { ...preview, provider };
}

/** Read the masked preview for every provider supported by the API. */
export async function getOAuthLinkIntent(
  options: APIRequestOptions = {},
): Promise<OAuthLinkIntentResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/auth/link-intent",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    },
  );
  return requireData<OAuthLinkIntentResponse>(data, error, response);
}

export async function confirmLinkIntent(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LinkIntentConfirmResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/link-intent/confirm",
    {
      ...securityMutationOptions(csrfToken, options),
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          Origin: globalThis.location?.origin ?? "null",
        },
      },
      body: {},
    },
  );
  const result = requireData<LinkIntentConfirmResponse>(data, error, response);
  currentCSRFToken = null;
  return result;
}

export async function cancelLinkIntent(
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/link-intent/cancel",
    { ...preAuthRequestOptions(options), body: {} },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function unlinkIdentity(
  identityID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/me/identities/{identity_id}",
    {
      params: {
        path: { identity_id: identityID },
        header: { "X-CSRF-Token": csrfToken },
      },
      signal: options.signal,
    },
  );

  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

export async function rotateCSRFToken(
  options: APIRequestOptions = {},
): Promise<CSRFResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/auth/csrf",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  const result = requireData<CSRFResponse>(
    data as CSRFResponse | undefined,
    error,
    response,
  );
  currentCSRFToken = result.csrf_token;
  return result;
}

/** Returns the latest CSRF token held only in this JavaScript runtime. */
export function getCurrentCSRFToken(): string | null {
  return currentCSRFToken;
}

export async function logout(
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LogoutResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/auth/logout",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  const result = requireData<LogoutResponse>(
    data as LogoutResponse | undefined,
    error,
    response,
  );
  currentCSRFToken = null;
  return result;
}

export async function createTenant(
  input: CreateTenantRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CurrentUser> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CurrentUser>(
    data as CurrentUser | undefined,
    error,
    response,
  );
}

export async function listTenants(
  options: APIRequestOptions = {},
): Promise<TenantListResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants",
    {
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<TenantListResponse>(
    data as TenantListResponse | undefined,
    error,
    response,
  );
}

export async function getTenant(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<Tenant> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}",
    {
      params: { path: { tenant_id: tenantID } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Tenant>(data as Tenant | undefined, error, response);
}

export { readLavieStream, type LavieStreamEvent } from "./lavieStream";
export type LavieExamLockMode = components["schemas"]["LavieExamLockMode"];
export type LavieActiveExamLock = components["schemas"]["LavieActiveExamLock"];
export type LavieClass = components["schemas"]["LavieClass"];
export type LavieClassList = components["schemas"]["LavieClassList"];
export type LavieClassPolicy = components["schemas"]["LavieClassPolicy"];
export type LavieClassPolicyUpdate =
  components["schemas"]["LavieClassPolicyUpdate"];
export type LavieClassDocument = components["schemas"]["LavieClassDocument"];
export type LavieClassDocumentList =
  components["schemas"]["LavieClassDocumentList"];
export type LavieClassDocumentPages =
  components["schemas"]["LavieClassDocumentPages"];
export type LavieClassDocumentPage =
  components["schemas"]["LavieClassDocumentPage"];
export type LavieRunClassDocument =
  components["schemas"]["LavieRunClassDocument"];
export type LavieMessageCitation =
  components["schemas"]["LavieMessageCitation"];
export type LavieMessageShareRequest =
  components["schemas"]["LavieMessageShareRequest"];
export type LavieMessageShareSummary =
  components["schemas"]["LavieMessageShareSummary"];
export type LavieMessageShareDetail =
  components["schemas"]["LavieMessageShareDetail"];
export type LavieThread = components["schemas"]["LavieThread"];
export type LavieThreadDetail = components["schemas"]["LavieThreadDetail"];
export type LavieThreadList = components["schemas"]["LavieThreadList"];
export type LavieThreadPatch = components["schemas"]["LavieThreadPatch"];
export type LavieMessage = components["schemas"]["LavieMessage"];
export type LavieArtifactType = components["schemas"]["LavieArtifactType"];
export type LavieArtifactVersionSummary =
  components["schemas"]["LavieArtifactVersionSummary"];
export type LavieArtifactVersion =
  components["schemas"]["LavieArtifactVersion"];
export type LavieArtifact = components["schemas"]["LavieArtifact"];
export type LavieArtifactList = components["schemas"]["LavieArtifactList"];
export type LavieGeneratedImage = components["schemas"]["LavieGeneratedImage"];
export type LavieToolExecution = components["schemas"]["LavieToolExecution"];
export type LavieToolResult = components["schemas"]["LavieToolResult"];
export type LavieImageAspectRatio =
  components["schemas"]["LavieImageAspectRatio"];
export type LavieImageGeneration =
  components["schemas"]["LavieImageGeneration"];
export type LavieRunRequest = components["schemas"]["LavieRunRequest"];
export type LavieFeedbackRequest =
  components["schemas"]["LavieFeedbackRequest"];
export type LavieDailyUsage = components["schemas"]["LavieDailyUsage"];
export type LavieTranscriptionInput = Omit<
  components["schemas"]["LavieTranscriptionUpload"],
  "file"
> & { readonly file: Blob };
export type LavieTranscription = components["schemas"]["LavieTranscription"];
export type LavieSpeechRequest = components["schemas"]["LavieSpeechRequest"];
export type LavieVoiceSessionRequest =
  components["schemas"]["LavieVoiceSessionRequest"];
export type LavieVoiceSession = components["schemas"]["LavieVoiceSession"];
export type LavieVoiceSessionCompleteRequest =
  components["schemas"]["LavieVoiceSessionCompleteRequest"];
export type LavieVoiceSessionCompletion =
  components["schemas"]["LavieVoiceSessionCompletion"];
export type LavieMode = components["schemas"]["LavieMode"];
export type LavieModelAlias = components["schemas"]["LavieModelAlias"];
export type LavieAttachment = components["schemas"]["LavieAttachment"];
export type LavieAttachmentKind = components["schemas"]["LavieAttachmentKind"];
export type LavieAttachmentIntentRequest =
  components["schemas"]["LavieAttachmentIntentRequest"];
export type LavieAttachmentIntent =
  components["schemas"]["LavieAttachmentIntent"];
export type LavieAttachmentFinalizeRequest =
  components["schemas"]["LavieAttachmentFinalizeRequest"];
export type LavieUploadCapability =
  components["schemas"]["LavieUploadCapability"];
export type LavieDownloadCapability =
  components["schemas"]["LavieDownloadCapability"];
export type LavieQuoteReference = components["schemas"]["LavieQuoteReference"];
export type LavieMessageQuote = components["schemas"]["LavieMessageQuote"];

function lavieScope(tenantID: string) {
  requireTenantScope(tenantID);
  return { "X-Active-Tenant-ID": tenantID };
}

function lavieWriteScope(tenantID: string, csrfToken: string) {
  if (!csrfToken.trim()) throw new TypeError("A CSRF token is required.");
  return { ...lavieScope(tenantID), "X-CSRF-Token": csrfToken };
}

export async function listLavieClasses(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<LavieClassList> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/classes",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieScope(tenantID),
      },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieClassList | undefined, error, response);
}

export async function getLavieClassPolicy(
  tenantID: string,
  classID: string,
  options: APIRequestOptions = {},
): Promise<LavieClassPolicy> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/classes/{class_id}/policy",
    {
      params: {
        path: { tenant_id: tenantID, class_id: classID },
        header: lavieScope(tenantID),
      },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function updateLavieClassPolicy(
  tenantID: string,
  classID: string,
  input: LavieClassPolicyUpdate,
  version: number,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieClassPolicy> {
  if (!Number.isSafeInteger(version) || version < 1)
    throw new TypeError("Invalid class policy version.");
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/tenants/{tenant_id}/lavie/classes/{class_id}/policy",
    {
      params: {
        path: { tenant_id: tenantID, class_id: classID },
        header: {
          ...lavieWriteScope(tenantID, csrfToken),
          "If-Match": `"${version}"`,
        },
      },
      body: input,
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function listLavieClassDocuments(
  tenantID: string,
  classID: string,
  options: APIRequestOptions = {},
): Promise<LavieClassDocumentList> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/classes/{class_id}/documents",
    {
      params: {
        path: { tenant_id: tenantID, class_id: classID },
        header: lavieScope(tenantID),
      },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(
    data as LavieClassDocumentList | undefined,
    error,
    response,
  );
}

export async function issueLavieClassDocumentView(
  tenantID: string,
  classID: string,
  fileID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RoomDocumentViewCapability> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/classes/{class_id}/documents/{file_id}/view-capability",
    {
      params: {
        path: { tenant_id: tenantID, class_id: classID, file_id: fileID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function putLavieClassDocumentPages(
  tenantID: string,
  classID: string,
  fileID: string,
  input: LavieClassDocumentPages,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/tenants/{tenant_id}/lavie/classes/{class_id}/documents/{file_id}/pages",
    {
      params: {
        path: { tenant_id: tenantID, class_id: classID, file_id: fileID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      signal: options.signal,
      cache: "no-store",
    },
  );
  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

export async function createLavieMessageShare(
  tenantID: string,
  input: LavieMessageShareRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ActiveMessage> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/shares",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as ActiveMessage | undefined, error, response);
}

export async function getLavieMessageShare(
  tenantID: string,
  messageID: string,
  options: APIRequestOptions = {},
): Promise<LavieMessageShareDetail> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/shares/{message_id}",
    {
      params: {
        path: { tenant_id: tenantID, message_id: messageID },
        header: lavieScope(tenantID),
      },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function createLavieAttachmentIntent(
  tenantID: string,
  input: LavieAttachmentIntentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieAttachmentIntent> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/attachments/intents",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function finalizeLavieAttachment(
  tenantID: string,
  attachmentID: string,
  input: LavieAttachmentFinalizeRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieAttachment> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/attachments/{attachment_id}/finalize",
    {
      params: {
        path: { tenant_id: tenantID, attachment_id: attachmentID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function issueLavieAttachmentDownload(
  tenantID: string,
  attachmentID: string,
  options: APIRequestOptions = {},
): Promise<LavieDownloadCapability> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/attachments/{attachment_id}/download-capability",
    {
      params: {
        path: { tenant_id: tenantID, attachment_id: attachmentID },
        header: lavieScope(tenantID),
      },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

function lavieTransferTarget(
  tenantID: string,
  resourceID: string,
  capabilityURL: string,
  path: "upload-bytes" | "content",
  options: APIRequestOptions,
  collection: "attachments" | "images" = "attachments",
) {
  requireTenantScope(tenantID);
  const baseURL = resolveBaseUrl(options.baseUrl ?? "/api");
  const url = new URL(capabilityURL, baseURL);
  const inline = url.origin === new URL(baseURL).origin;
  const expected = `/api/v1/tenants/${encodeURIComponent(tenantID)}/lavie/${collection}/${encodeURIComponent(resourceID)}/${path}`;
  if (
    url.username ||
    url.password ||
    url.hash ||
    (inline ? url.pathname !== expected : url.protocol !== "https:")
  ) {
    throw new TypeError("Invalid Lavie transfer capability.");
  }
  return { url, inline };
}

async function fetchLavieTransfer(
  request: Request,
  inline: boolean,
  options: APIRequestOptions,
) {
  const response = await (options.fetch ?? globalThis.fetch)(request);
  if (!response.ok) {
    const problem: unknown = inline
      ? await response.json().catch(() => undefined)
      : undefined;
    throw new APIRequestError(
      response.status,
      isProblem(problem) ? problem : undefined,
      retryAfterSeconds(response),
    );
  }
  return response;
}

/** Upload the selected blob and return B2's version ID when exposed by CORS. */
export async function uploadLavieAttachmentBytes(
  tenantID: string,
  intent: LavieAttachmentIntent,
  bytes: Blob,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<string | undefined> {
  const { attachment, upload } = intent;
  if (bytes.size !== upload.content_length_bytes || upload.method !== "PUT") {
    throw new TypeError("Invalid Lavie upload size or method.");
  }
  const { url, inline } = lavieTransferTarget(
    tenantID,
    attachment.id,
    upload.url,
    "upload-bytes",
    options,
  );
  const headers = new Headers(upload.required_headers);
  // The browser sets Content-Length from the Blob and Host from the signed URL.
  headers.delete("Content-Length");
  headers.delete("Host");
  if (inline) {
    for (const [name, value] of Object.entries(
      lavieWriteScope(tenantID, csrfToken),
    ))
      headers.set(name, value);
  } else {
    for (const name of [
      "Authorization",
      "Cookie",
      "X-CSRF-Token",
      "X-Active-Tenant-ID",
    ])
      headers.delete(name);
  }
  const response = await fetchLavieTransfer(
    new Request(url, {
      method: "PUT",
      body: bytes,
      headers,
      credentials: inline ? "include" : "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    }),
    inline,
    options,
  );
  return response.headers.get("x-amz-version-id") ?? undefined;
}

/** Read the exact issued URL, preserving its signature or inline capability. */
export async function getLavieAttachmentContent(
  tenantID: string,
  attachmentID: string,
  capability: LavieDownloadCapability,
  options: APIRequestOptions = {},
): Promise<Blob> {
  const { url, inline } = lavieTransferTarget(
    tenantID,
    attachmentID,
    capability.url,
    "content",
    options,
  );
  return (await fetchLavieContent(tenantID, url, inline, options)).blob();
}

function fetchLavieContent(
  tenantID: string,
  url: URL,
  inline: boolean,
  options: APIRequestOptions,
) {
  return fetchLavieTransfer(
    new Request(url, {
      method: "GET",
      headers: inline ? lavieScope(tenantID) : {},
      credentials: inline ? "include" : "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    }),
    inline,
    options,
  );
}

function imageCapabilityTarget(
  tenantID: string,
  imageID: string,
  capability: LavieDownloadCapability,
  options: APIRequestOptions,
) {
  if (
    !capability ||
    capability.method !== "GET" ||
    typeof capability.url !== "string" ||
    !capability.url ||
    typeof capability.expires_at !== "string" ||
    !Number.isFinite(Date.parse(capability.expires_at))
  ) {
    throw new TypeError("Invalid generated image capability.");
  }
  const target = lavieTransferTarget(
    tenantID,
    imageID,
    capability.url,
    "content",
    options,
    "images",
  );
  if (target.inline && !target.url.searchParams.get("cap"))
    throw new TypeError("Missing generated image capability.");
  return target;
}

export async function issueLavieImageDownload(
  tenantID: string,
  imageID: string,
  disposition: "inline" | "attachment" = "inline",
  options: APIRequestOptions = {},
): Promise<LavieDownloadCapability> {
  if (disposition !== "inline" && disposition !== "attachment")
    throw new TypeError("Invalid image disposition.");
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/images/{image_id}/download-capability",
    {
      params: {
        path: { tenant_id: tenantID, image_id: imageID },
        header: lavieScope(tenantID),
        query: { disposition },
      },
      signal: options.signal,
      cache: "no-store",
    },
  );
  const capability = requireData(data, error, response);
  imageCapabilityTarget(tenantID, imageID, capability, options);
  return capability;
}

export async function getLavieImageContent(
  tenantID: string,
  imageID: string,
  capability: LavieDownloadCapability,
  options: APIRequestOptions = {},
): Promise<Blob> {
  const { url, inline } = imageCapabilityTarget(
    tenantID,
    imageID,
    capability,
    options,
  );
  const response = await fetchLavieContent(tenantID, url, inline, options);
  if (
    response.headers
      .get("Content-Type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase() !== "image/png" ||
    Number(response.headers.get("Content-Length")) > 10485760
  ) {
    await response.body?.cancel();
    throw new TypeError("Invalid generated image content.");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new TypeError("Missing generated image content.");
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 10485760) {
        await reader.cancel();
        throw new TypeError("Generated image exceeds its size limit.");
      }
      parts.push(new Uint8Array(value));
    }
  } finally {
    reader.releaseLock();
  }
  const blob = new Blob(parts, { type: "image/png" });
  const signature = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  if (
    ![137, 80, 78, 71, 13, 10, 26, 10].every(
      (byte, index) => signature[index] === byte,
    )
  )
    throw new TypeError("Invalid generated image content.");
  return blob;
}

export type LavieSubject = components["schemas"]["LavieSubject"];
export type LavieMemoryInput = components["schemas"]["LavieMemoryInput"];
export type LavieMemory = components["schemas"]["LavieMemory"];
export type LavieMemoryList = components["schemas"]["LavieMemoryList"];
export type LavieMemoryPreferencesUpdate =
  components["schemas"]["LavieMemoryPreferencesUpdate"];
export type LavieMemoryPatch = components["schemas"]["LavieMemoryPatch"];
export type LavieMemoryClearResult =
  components["schemas"]["LavieMemoryClearResult"];
export type LavieMistakeInput = components["schemas"]["LavieMistakeInput"];
export type LavieMistake = components["schemas"]["LavieMistake"];
export type LavieMistakePage = components["schemas"]["LavieMistakePage"];
export type LavieMistakeReview = components["schemas"]["LavieMistakeReview"];
export type LavieMistakePatch = components["schemas"]["LavieMistakePatch"];
export type LavieSkillExecution = components["schemas"]["LavieSkillExecution"];
export type LavieAnnouncementPayload =
  components["schemas"]["LavieAnnouncementPayload"];
export type LaviePollPayload = components["schemas"]["LaviePollPayload"];
export type LavieSessionPayload = components["schemas"]["LavieSessionPayload"];
export type LavieActionConfirm = components["schemas"]["LavieActionConfirm"];
export type LavieActionPayload = components["schemas"]["LavieActionPayload"];
export type LavieActionProposal = components["schemas"]["LavieActionProposal"];
export type LavieMistakeFilter = NonNullable<
  paths["/api/v1/tenants/{tenant_id}/lavie/mistakes"]["get"]["parameters"]["query"]
>;

function lavieVersionScope(
  tenantID: string,
  csrfToken: string,
  version: number,
) {
  if (!Number.isSafeInteger(version) || version < 1)
    throw new TypeError("Invalid Lavie version.");
  return {
    ...lavieWriteScope(tenantID, csrfToken),
    "If-Match": `"${version}"`,
  };
}

export async function listLavieMemories(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<LavieMemoryList> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/memories",
    {
      params: { path: { tenant_id: tenantID }, header: lavieScope(tenantID) },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieMemoryList | undefined, error, response);
}

export async function createLavieMemory(
  tenantID: string,
  input: LavieMemoryInput,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieMemory> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/memories",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function updateLavieMemoryPreferences(
  tenantID: string,
  input: LavieMemoryPreferencesUpdate,
  version: number,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieMemoryList> {
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/tenants/{tenant_id}/lavie/memories/preferences",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieVersionScope(tenantID, csrfToken, version),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieMemoryList | undefined, error, response);
}

export async function updateLavieMemory(
  tenantID: string,
  memoryID: string,
  input: LavieMemoryPatch,
  version: number,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieMemory> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/tenants/{tenant_id}/lavie/memories/{memory_id}",
    {
      params: {
        path: { tenant_id: tenantID, memory_id: memoryID },
        header: lavieVersionScope(tenantID, csrfToken, version),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function hideLavieMemory(
  tenantID: string,
  memoryID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/tenants/{tenant_id}/lavie/memories/{memory_id}",
    {
      params: {
        path: { tenant_id: tenantID, memory_id: memoryID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function clearLavieMemories(
  tenantID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieMemoryClearResult> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/memories/clear",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function listLavieMistakes(
  tenantID: string,
  query: LavieMistakeFilter = {},
  options: APIRequestOptions = {},
): Promise<LavieMistakePage> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/mistakes",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieScope(tenantID),
        query,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieMistakePage | undefined, error, response);
}

export async function createLavieMistake(
  tenantID: string,
  input: LavieMistakeInput,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieMistake> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/mistakes",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function reviewLavieMistake(
  tenantID: string,
  mistakeID: string,
  input: LavieMistakeReview,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieMistake> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/mistakes/{mistake_id}/review",
    {
      params: {
        path: { tenant_id: tenantID, mistake_id: mistakeID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function updateLavieMistake(
  tenantID: string,
  mistakeID: string,
  input: LavieMistakePatch,
  version: number,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieMistake> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/tenants/{tenant_id}/lavie/mistakes/{mistake_id}",
    {
      params: {
        path: { tenant_id: tenantID, mistake_id: mistakeID },
        header: lavieVersionScope(tenantID, csrfToken, version),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data, error, response);
}

export async function hideLavieMistake(
  tenantID: string,
  mistakeID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/tenants/{tenant_id}/lavie/mistakes/{mistake_id}",
    {
      params: {
        path: { tenant_id: tenantID, mistake_id: mistakeID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function confirmLavieAction(
  tenantID: string,
  proposalID: string,
  input: LavieActionConfirm,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieActionProposal> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/actions/{proposal_id}/confirm",
    {
      params: {
        path: { tenant_id: tenantID, proposal_id: proposalID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  const proposal = requireData(data, error, response);
  if (
    !validLavieAction(proposal) ||
    proposal.id.toLowerCase() !== proposalID.toLowerCase() ||
    proposal.status !== "confirmed"
  )
    throw new TypeError("Invalid Lavie action response.");
  return proposal;
}

export async function dismissLavieAction(
  tenantID: string,
  proposalID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieActionProposal> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/actions/{proposal_id}/dismiss",
    {
      params: {
        path: { tenant_id: tenantID, proposal_id: proposalID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  const proposal = requireData(data, error, response);
  if (
    !validLavieAction(proposal) ||
    proposal.id.toLowerCase() !== proposalID.toLowerCase() ||
    proposal.status !== "dismissed"
  )
    throw new TypeError("Invalid Lavie action response.");
  return proposal;
}
export async function listLavieThreads(
  tenantID: string,
  query: { cursor?: string; limit?: number; q?: string } = {},
  options: APIRequestOptions = {},
): Promise<LavieThreadList> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/threads",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieScope(tenantID),
        query,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieThreadList | undefined, error, response);
}

export async function getLavieThread(
  tenantID: string,
  threadID: string,
  options: APIRequestOptions = {},
): Promise<LavieThreadDetail> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/threads/{thread_id}",
    {
      params: {
        path: { tenant_id: tenantID, thread_id: threadID },
        header: lavieScope(tenantID),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  const detail = requireData(
    data as LavieThreadDetail | undefined,
    error,
    response,
  );
  if (
    Array.isArray(detail.messages) &&
    !detail.messages.every(validLavieMessageProjections)
  )
    throw new TypeError("Invalid Lavie message projection.");
  return detail;
}

export async function listLavieThreadArtifacts(
  tenantID: string,
  threadID: string,
  options: APIRequestOptions = {},
): Promise<LavieArtifactList> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/threads/{thread_id}/artifacts",
    {
      params: {
        path: { tenant_id: tenantID, thread_id: threadID },
        header: lavieScope(tenantID),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieArtifactList | undefined, error, response);
}

export async function getLavieArtifactVersion(
  tenantID: string,
  threadID: string,
  artifactID: string,
  version: number,
  options: APIRequestOptions = {},
): Promise<LavieArtifactVersion> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/threads/{thread_id}/artifacts/{artifact_id}/versions/{version}",
    {
      params: {
        path: {
          tenant_id: tenantID,
          thread_id: threadID,
          artifact_id: artifactID,
          version,
        },
        header: lavieScope(tenantID),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieArtifactVersion | undefined, error, response);
}

export async function updateLavieThread(
  tenantID: string,
  threadID: string,
  input: LavieThreadPatch,
  version: number,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieThread> {
  if (!Number.isSafeInteger(version) || version < 1)
    throw new TypeError("Invalid thread version.");
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/tenants/{tenant_id}/lavie/threads/{thread_id}",
    {
      params: {
        path: { tenant_id: tenantID, thread_id: threadID },
        header: {
          ...lavieWriteScope(tenantID, csrfToken),
          "If-Match": `"${version}"`,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieThread | undefined, error, response);
}

export async function hideLavieThread(
  tenantID: string,
  threadID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/tenants/{tenant_id}/lavie/threads/{thread_id}",
    {
      params: {
        path: { tenant_id: tenantID, thread_id: threadID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function selectLavieBranch(
  tenantID: string,
  threadID: string,
  messageID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieThreadDetail> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/threads/{thread_id}/branch",
    {
      params: {
        path: { tenant_id: tenantID, thread_id: threadID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: { message_id: messageID },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  const detail = requireData(
    data as LavieThreadDetail | undefined,
    error,
    response,
  );
  if (
    Array.isArray(detail.messages) &&
    !detail.messages.every(validLavieMessageProjections)
  )
    throw new TypeError("Invalid Lavie message projection.");
  return detail;
}

export async function startLavieRun(
  tenantID: string,
  input: LavieRunRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AsyncGenerator<LavieStreamEvent>> {
  if (
    input.client_tools !== undefined &&
    (!Array.isArray(input.client_tools) ||
      input.client_tools.length > 1 ||
      input.client_tools.some((name) => name !== "run_python"))
  )
    throw new TypeError("Invalid Lavie client tools.");
  if (
    input.image_generation !== undefined &&
    (!input.image_generation ||
      !isLavieAspectRatio(input.image_generation.aspect_ratio) ||
      Object.keys(input.image_generation).length !== 1)
  )
    throw new TypeError("Invalid Lavie image generation request.");
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/runs",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      headers: { Accept: "text/event-stream" },
      signal: options.signal,
      cache: "no-store",
      parseAs: "stream",
    },
  );
  const stream = requireData(data, error, response);
  if (
    !stream ||
    response.headers
      .get("Content-Type")
      ?.split(";")[0]
      ?.trim()
      .toLowerCase() !== "text/event-stream"
  ) {
    await stream?.cancel();
    throw new Error("Expected a Lavie event stream.");
  }
  return readLavieStream(stream);
}

export async function submitLavieToolResult(
  tenantID: string,
  assistantMessageID: string,
  input: LavieToolResult,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  if (!isLavieToolResult(input))
    throw new TypeError("Invalid Lavie tool result.");
  const { error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/runs/{assistant_message_id}/tool-results",
    {
      params: {
        path: { tenant_id: tenantID, assistant_message_id: assistantMessageID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      signal: options.signal,
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function cancelLavieRun(
  tenantID: string,
  assistantMessageID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/runs/{assistant_message_id}/cancel",
    {
      params: {
        path: { tenant_id: tenantID, assistant_message_id: assistantMessageID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function setLavieFeedback(
  tenantID: string,
  messageID: string,
  input: LavieFeedbackRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/tenants/{tenant_id}/lavie/messages/{message_id}/feedback",
    {
      params: {
        path: { tenant_id: tenantID, message_id: messageID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
}

export async function transcribeLavieAudio(
  tenantID: string,
  input: LavieTranscriptionInput,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieTranscription> {
  const form = new FormData();
  form.append("file", input.file, "clip");
  if (input.duration_ms !== undefined)
    form.append("duration_ms", String(input.duration_ms));
  if (input.locale !== undefined) form.append("locale", input.locale);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/audio/transcriptions",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      // OpenAPI represents binary form parts as strings. Send the actual Blob and
      // let fetch supply the multipart boundary without exposing the original filename.
      body: form as unknown as components["schemas"]["LavieTranscriptionUpload"],
      bodySerializer: () => form,
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    },
  );
  return requireData(data, error, response);
}

export async function synthesizeLavieSpeech(
  tenantID: string,
  input: LavieSpeechRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Blob> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/audio/speech",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      headers: { Accept: "audio/wav" },
      parseAs: "blob",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    },
  );
  return requireData(data, error, response);
}

export async function createLavieVoiceSession(
  tenantID: string,
  input: LavieVoiceSessionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieVoiceSession> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/voice/sessions",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    },
  );
  return requireData(data, error, response);
}

export async function completeLavieVoiceSession(
  tenantID: string,
  sessionID: string,
  input: LavieVoiceSessionCompleteRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<LavieVoiceSessionCompletion> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/lavie/voice/sessions/{session_id}/complete",
    {
      params: {
        path: { tenant_id: tenantID, session_id: sessionID },
        header: lavieWriteScope(tenantID, csrfToken),
      },
      body: input,
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    },
  );
  return requireData(
    data as LavieVoiceSessionCompletion | undefined,
    error,
    response,
  );
}

export async function getLavieUsage(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<LavieDailyUsage> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/lavie/usage",
    {
      params: {
        path: { tenant_id: tenantID },
        header: lavieScope(tenantID),
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    },
  );
  return requireData(data as LavieDailyUsage | undefined, error, response);
}

export async function getTenantCapabilities(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<TenantCapabilities> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/capabilities",
    {
      params: { path: { tenant_id: tenantID } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<TenantCapabilities>(
    data as TenantCapabilities | undefined,
    error,
    response,
  );
}

export async function getPrivateAlphaEnrollment(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<PrivateAlphaEnrollmentResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/private-alpha-enrollment",
    {
      params: { path: { tenant_id: tenantID } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<PrivateAlphaEnrollmentResponse>(
    data as PrivateAlphaEnrollmentResponse | undefined,
    error,
    response,
  );
}

export async function updatePrivateAlphaEnrollment(
  tenantID: string,
  input: UpdatePrivateAlphaEnrollmentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PrivateAlphaEnrollmentResponse> {
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/tenants/{tenant_id}/private-alpha-enrollment",
    {
      params: {
        path: { tenant_id: tenantID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<PrivateAlphaEnrollmentResponse>(
    data as PrivateAlphaEnrollmentResponse | undefined,
    error,
    response,
  );
}
export async function updateTenantFeatureControls(
  tenantID: string,
  input: UpdateTenantFeatureControlsRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<TenantCapabilities> {
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/tenants/{tenant_id}/feature-controls",
    {
      params: {
        path: { tenant_id: tenantID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<TenantCapabilities>(
    data as TenantCapabilities | undefined,
    error,
    response,
  );
}

/*
 * AUTH-12B: school domain SSO administration for the active workspace's
 * `org_admin`. Reads are never cached by the browser; every mutation carries
 * the session CSRF token and the browser Origin, and the server additionally
 * requires a recent authentication (403 `auth_recent_authentication_required`)
 * and the account/administrator MFA policies. The one-time TXT value of an
 * `SSOChallenge` is returned to the caller only and never stored here.
 */

function schoolSSOReadOptions(tenantID: string, options: APIRequestOptions) {
  requireTenantScope(tenantID);
  return {
    params: { path: { tenant_id: tenantID } },
    headers: { Accept: "application/json" },
    signal: options.signal,
    cache: "no-store" as const,
  };
}

function schoolSSOMutationOptions(
  tenantID: string,
  csrfToken: string,
  options: APIRequestOptions,
) {
  requireTenantScope(tenantID);
  return securityMutationOptions(csrfToken, options);
}

export async function listSchoolSSOConnections(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<SSOConnectionList> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/sso-connections",
    schoolSSOReadOptions(tenantID, options),
  );
  return requireData<SSOConnectionList>(
    data as SSOConnectionList | undefined,
    error,
    response,
  );
}

export async function createSchoolSSOConnection(
  tenantID: string,
  input: CreateSSOConnectionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SSOConnection> {
  const request = schoolSSOMutationOptions(tenantID, csrfToken, options);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/sso-connections",
    {
      ...request,
      params: { ...request.params, path: { tenant_id: tenantID } },
      body: input,
    },
  );
  return requireData<SSOConnection>(
    data as SSOConnection | undefined,
    error,
    response,
  );
}

/**
 * PATCH semantics: only the keys present in `input` change. Send
 * `auto_join_role: null` explicitly to require invitations again.
 */
export async function updateSchoolSSOConnection(
  tenantID: string,
  connectionID: string,
  input: UpdateSSOConnectionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SSOConnection> {
  const request = schoolSSOMutationOptions(tenantID, csrfToken, options);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/tenants/{tenant_id}/sso-connections/{connection_id}",
    {
      ...request,
      params: {
        ...request.params,
        path: { tenant_id: tenantID, connection_id: connectionID },
      },
      body: input,
    },
  );
  return requireData<SSOConnection>(
    data as SSOConnection | undefined,
    error,
    response,
  );
}

export async function listSchoolSSODomains(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<SSODomainList> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/sso-domains",
    schoolSSOReadOptions(tenantID, options),
  );
  return requireData<SSODomainList>(
    data as SSODomainList | undefined,
    error,
    response,
  );
}

/** Returns the one-time `_tutorhub-challenge` TXT record to publish. */
export async function createSchoolSSODomain(
  tenantID: string,
  input: CreateSSODomainRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SSOChallenge> {
  const request = schoolSSOMutationOptions(tenantID, csrfToken, options);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/sso-domains",
    {
      ...request,
      params: { ...request.params, path: { tenant_id: tenantID } },
      body: input,
    },
  );
  return requireData<SSOChallenge>(
    data as SSOChallenge | undefined,
    error,
    response,
  );
}

/** Replaces the TXT value of a pending domain; the old value stops working. */
export async function rotateSchoolSSODomain(
  tenantID: string,
  domainID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SSOChallenge> {
  const request = schoolSSOMutationOptions(tenantID, csrfToken, options);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/sso-domains/{domain_id}/rotate",
    {
      ...request,
      params: {
        ...request.params,
        path: { tenant_id: tenantID, domain_id: domainID },
      },
      body: {},
    },
  );
  return requireData<SSOChallenge>(
    data as SSOChallenge | undefined,
    error,
    response,
  );
}

/** 409 `auth_sso_dns_mismatch` while the published TXT record is not found. */
export async function verifySchoolSSODomain(
  tenantID: string,
  domainID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SSODomain> {
  const request = schoolSSOMutationOptions(tenantID, csrfToken, options);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/sso-domains/{domain_id}/verify",
    {
      ...request,
      params: {
        ...request.params,
        path: { tenant_id: tenantID, domain_id: domainID },
      },
      body: {},
    },
  );
  return requireData<SSODomain>(data as SSODomain | undefined, error, response);
}

export async function disableSchoolSSODomain(
  tenantID: string,
  domainID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SSODomain> {
  const request = schoolSSOMutationOptions(tenantID, csrfToken, options);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/sso-domains/{domain_id}/disable",
    {
      ...request,
      params: {
        ...request.params,
        path: { tenant_id: tenantID, domain_id: domainID },
      },
      body: {},
    },
  );
  return requireData<SSODomain>(data as SSODomain | undefined, error, response);
}

export async function listHomeRecentFiles(
  tenantID: string,
  input: ListHomeRecentFilesInput = {},
  options: APIRequestOptions = {},
): Promise<HomeRecentFilePage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/home/recent-files",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<HomeRecentFilePage>(
    data as HomeRecentFilePage | undefined,
    error,
    response,
  );
}

export async function searchAuthorizedResources(
  tenantID: string,
  input: SearchAuthorizedResourcesInput,
  options: APIRequestOptions = {},
): Promise<AuthorizedSearchPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/search",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AuthorizedSearchPage>(
    data as AuthorizedSearchPage | undefined,
    error,
    response,
  );
}

export async function createFileUploadIntent(
  tenantID: string,
  input: CreateFileUploadIntentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ContentFile> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/upload-intents",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ContentFile>(
    data as ContentFile | undefined,
    error,
    response,
  );
}

export async function listClassFiles(
  tenantID: string,
  classID: string,
  input: ListClassFilesInput = {},
  options: APIRequestOptions = {},
): Promise<ContentFilePage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/files",
    {
      params: {
        path: { class_id: classID },
        query: input,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ContentFilePage>(
    data as ContentFilePage | undefined,
    error,
    response,
  );
}

export async function getFileMetadata(
  tenantID: string,
  fileID: string,
  options: APIRequestOptions = {},
): Promise<ContentFile> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/files/{file_id}",
    {
      params: {
        path: { file_id: fileID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ContentFile>(
    data as ContentFile | undefined,
    error,
    response,
  );
}

export async function finalizeFileUpload(
  tenantID: string,
  fileID: string,
  input: FinalizeFileUploadRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ContentFile> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/{file_id}/finalize",
    {
      params: {
        path: { file_id: fileID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ContentFile>(
    data as ContentFile | undefined,
    error,
    response,
  );
}

export async function issueFileUploadCapability(
  tenantID: string,
  fileID: string,
  input: IssueFileUploadCapabilityRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<FileUploadCapability> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/{file_id}/upload-capability",
    {
      params: {
        path: { file_id: fileID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<FileUploadCapability>(
    data as FileUploadCapability | undefined,
    error,
    response,
  );
}

export async function issueFileDownloadCapability(
  tenantID: string,
  fileID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<FileDownloadCapability> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/{file_id}/download-capability",
    {
      params: {
        path: { file_id: fileID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<FileDownloadCapability>(
    data as FileDownloadCapability | undefined,
    error,
    response,
  );
}

// ROOM-TOOLS-FILES-01A (ADR-0045 §2): room Documents tool library. Every call
// is tenant-asserted; view capabilities are short-lived bearer URLs that must
// never be logged, cached, persisted or broadcast by callers.
export async function getRoomStudyNote(
  tenantID: string,
  mediaSpaceID: string,
  fileID: string,
  options: APIRequestOptions = {},
): Promise<RoomStudyNote> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/documents/{file_id}/study-note",
    {
      params: {
        path: { space_id: mediaSpaceID, file_id: fileID },
        header: { "X-TutorHub-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<RoomStudyNote>(
    data as RoomStudyNote | undefined,
    error,
    response,
  );
}

export async function putRoomStudyNote(
  tenantID: string,
  mediaSpaceID: string,
  fileID: string,
  input: PutRoomStudyNoteRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RoomStudyNote> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/media/spaces/{space_id}/documents/{file_id}/study-note",
    {
      params: {
        path: { space_id: mediaSpaceID, file_id: fileID },
        header: { "X-TutorHub-Tenant-ID": tenantID, "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<RoomStudyNote>(
    data as RoomStudyNote | undefined,
    error,
    response,
  );
}

export async function saveRoomChatAttachment(
  tenantID: string,
  mediaSpaceID: string,
  input: SaveRoomChatAttachmentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RoomDocument> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/documents/from-chat-attachment",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: { "X-TutorHub-Tenant-ID": tenantID, "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<RoomDocument>(data, error, response);
}

export async function listRoomDocuments(
  tenantID: string,
  mediaSpaceID: string,
  input: ListRoomDocumentsInput = {},
  options: APIRequestOptions = {},
): Promise<RoomDocumentPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/documents",
    {
      params: {
        path: { space_id: mediaSpaceID },
        query: input,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<RoomDocumentPage>(
    data as RoomDocumentPage | undefined,
    error,
    response,
  );
}

export async function createRoomDocumentUploadIntent(
  tenantID: string,
  mediaSpaceID: string,
  input: CreateRoomDocumentUploadIntentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ContentFile> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/documents/upload-intents",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<ContentFile>(
    data as ContentFile | undefined,
    error,
    response,
  );
}

export async function issueRoomDocumentViewCapability(
  tenantID: string,
  mediaSpaceID: string,
  fileID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RoomDocumentViewCapability> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/documents/{file_id}/view-capabilities",
    {
      params: {
        path: { space_id: mediaSpaceID, file_id: fileID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<RoomDocumentViewCapability>(
    data as RoomDocumentViewCapability | undefined,
    error,
    response,
  );
}

/** Returns the updated document, or null when `deleted: true` soft-deleted it (204). */
export async function updateRoomDocument(
  tenantID: string,
  mediaSpaceID: string,
  fileID: string,
  input: UpdateRoomDocumentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<RoomDocument | null> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/media/spaces/{space_id}/documents/{file_id}",
    {
      params: {
        path: { space_id: mediaSpaceID, file_id: fileID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  if (response.status === 204) {
    return null;
  }
  return requireData<RoomDocument>(
    data as RoomDocument | undefined,
    error,
    response,
  );
}

export async function createFileMultipartUpload(
  tenantID: string,
  fileID: string,
  input: CreateFileMultipartUploadRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<FileMultipartUpload> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/{file_id}/multipart-uploads",
    {
      params: {
        path: { file_id: fileID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<FileMultipartUpload>(
    data as FileMultipartUpload | undefined,
    error,
    response,
  );
}

export async function issueFileMultipartPartCapability(
  tenantID: string,
  fileID: string,
  multipartID: string,
  partNumber: number,
  input: IssueFileMultipartPartCapabilityRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<FileMultipartPartCapability> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/{file_id}/multipart-uploads/{multipart_id}/parts/{part_number}/capability",
    {
      params: {
        path: {
          file_id: fileID,
          multipart_id: multipartID,
          part_number: partNumber,
        },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<FileMultipartPartCapability>(
    data as FileMultipartPartCapability | undefined,
    error,
    response,
  );
}

export async function completeFileMultipartUpload(
  tenantID: string,
  fileID: string,
  multipartID: string,
  input: CompleteFileMultipartUploadRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CompleteFileMultipartUploadResult> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/{file_id}/multipart-uploads/{multipart_id}/complete",
    {
      params: {
        path: { file_id: fileID, multipart_id: multipartID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CompleteFileMultipartUploadResult>(
    data as CompleteFileMultipartUploadResult | undefined,
    error,
    response,
  );
}

export async function abortFileMultipartUpload(
  tenantID: string,
  fileID: string,
  multipartID: string,
  input: AbortFileMultipartUploadRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<FileMultipartUpload> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/files/{file_id}/multipart-uploads/{multipart_id}/abort",
    {
      params: {
        path: { file_id: fileID, multipart_id: multipartID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<FileMultipartUpload>(
    data as FileMultipartUpload | undefined,
    error,
    response,
  );
}

export async function listConversations(
  tenantID: string,
  input: ListConversationsInput = {},
  options: APIRequestOptions = {},
): Promise<ConversationPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ConversationPage>(
    data as ConversationPage | undefined,
    error,
    response,
  );
}

export async function getConversation(
  tenantID: string,
  conversationID: string,
  options: GetConversationOptions = {},
): Promise<Conversation> {
  requireTenantScope(tenantID);
  const afterSequence = options.afterSequence;
  if (
    afterSequence !== undefined &&
    (!Number.isSafeInteger(afterSequence) || afterSequence < 0)
  ) {
    throw new TypeError("afterSequence must be a non-negative integer.");
  }
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}",
    {
      params: {
        path: { conversation_id: conversationID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        // Omitted at 0 so the common request keeps its plain URL.
        query: afterSequence ? { after_sequence: afterSequence } : undefined,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Conversation>(
    data as Conversation | undefined,
    error,
    response,
  );
}

/**
 * MSG-STICKER-01: the active sticker packs of the workspace. The response is
 * privately cacheable for five minutes and revalidated with its ETag by the
 * browser cache; 403 `feature_disabled` means the Sticker tab stays hidden.
 */
export async function listStickerPacks(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<StickerPackCatalog> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/sticker-packs",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<StickerPackCatalog>(
    data as StickerPackCatalog | undefined,
    error,
    response,
  );
}

export async function createDirectConversation(
  tenantID: string,
  input: CreateDirectConversationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Conversation> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/direct",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Conversation>(
    data as Conversation | undefined,
    error,
    response,
  );
}

export async function ensureClassConversation(
  tenantID: string,
  classID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Conversation> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/conversation",
    {
      params: {
        path: { class_id: classID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Conversation>(
    data as Conversation | undefined,
    error,
    response,
  );
}

export async function ensureMediaSpaceConversation(
  tenantID: string,
  mediaSpaceID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Conversation> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/conversation",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Conversation>(
    data as Conversation | undefined,
    error,
    response,
  );
}

export async function listConversationMessages(
  tenantID: string,
  conversationID: string,
  input: ListConversationMessagesInput = {},
  options: APIRequestOptions = {},
): Promise<MessagePage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/messages",
    {
      params: {
        path: { conversation_id: conversationID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MessagePage>(
    data as MessagePage | undefined,
    error,
    response,
  );
}

/** MSG-SYNC-01: shared message changes after a watermark. */
export async function listConversationChanges(
  tenantID: string,
  conversationID: string,
  input: ListConversationChangesInput,
  options: APIRequestOptions = {},
): Promise<ConversationChangesPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/changes",
    {
      params: {
        path: { conversation_id: conversationID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ConversationChangesPage>(
    data as ConversationChangesPage | undefined,
    error,
    response,
  );
}

/** MSG-SYNC-01: a bounded window around one message for deep jumps. */
export async function getConversationMessageContext(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: GetConversationMessageContextInput = {},
  options: APIRequestOptions = {},
): Promise<MessageContextWindow> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/context",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MessageContextWindow>(
    data as MessageContextWindow | undefined,
    error,
    response,
  );
}

/**
 * MSG-SYNC-02: an idempotent reaction delta. `add` adds taps of one key
 * (clamped at 99 per viewer and message, reported as `applied_taps`);
 * `clear` removes every reaction of the viewer. Retries reuse the same
 * `client_mutation_id`.
 */
export async function mutateConversationMessageReactions(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: MessageReactionMutationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MessageReactionsSummary> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/reactions",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MessageReactionsSummary>(
    data as MessageReactionsSummary | undefined,
    error,
    response,
  );
}

/** MSG-SYNC-02: who reacted to a message; the first page carries `viewer`. */
export async function listConversationMessageReactions(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: ListConversationMessageReactionsInput = {},
  options: APIRequestOptions = {},
): Promise<MessageReactionListPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/reactions",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MessageReactionListPage>(
    data as MessageReactionListPage | undefined,
    error,
    response,
  );
}

/**
 * MSG-SYNC-03: replaces the viewer's choices on an open poll (`[]`
 * retracts). Returns the poll as the viewer now sees it, so counts hidden
 * until voting are revealed by the response.
 */
export async function voteConversationPoll(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: PollVoteRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PollEmbed> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/vote",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<PollEmbed>(data as PollEmbed | undefined, error, response);
}

/** MSG-SYNC-03: adds one option; the same label again is a replay. */
export async function addConversationPollOption(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: AddPollOptionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PollEmbed> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/options",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<PollEmbed>(data as PollEmbed | undefined, error, response);
}

/** MSG-SYNC-03: closes a poll for good (idempotent). */
export async function closeConversationPoll(
  tenantID: string,
  conversationID: string,
  messageID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PollEmbed> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/close",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: {},
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<PollEmbed>(data as PollEmbed | undefined, error, response);
}

/** MSG-SYNC-03: who voted; the first page carries `viewer`. */
export async function listConversationPollVoters(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: ListConversationPollVotersInput = {},
  options: APIRequestOptions = {},
): Promise<PollVotersPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/poll/voters",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<PollVotersPage>(
    data as PollVotersPage | undefined,
    error,
    response,
  );
}

/** MSG-SYNC-03: the conversation's polls for the shared board. */
export async function listConversationPolls(
  tenantID: string,
  conversationID: string,
  input: ListConversationPollsInput = {},
  options: APIRequestOptions = {},
): Promise<ConversationPollsPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/polls",
    {
      params: {
        path: { conversation_id: conversationID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ConversationPollsPage>(
    data as ConversationPollsPage | undefined,
    error,
    response,
  );
}

/** MSG-SYNC-03: pins or unpins a message for everyone (idempotent). */
export async function setConversationMessagePin(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: SetMessagePinRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MessagePinResult> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}/pin",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MessagePinResult>(
    data as MessagePinResult | undefined,
    error,
    response,
  );
}

/**
 * MSG-SYNC-04: stars, unstars, hides ("delete for me") or restores 1..100
 * messages for the viewer only; never visible to other members.
 */
export async function updateConversationViewerMarks(
  tenantID: string,
  conversationID: string,
  input: UpdateConversationViewerMarksRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<UpdateConversationViewerMarksResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/conversations/{conversation_id}/viewer-marks",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<UpdateConversationViewerMarksResponse>(
    data as UpdateConversationViewerMarksResponse | undefined,
    error,
    response,
  );
}

/** MSG-SYNC-04: the viewer's starred messages, most recently starred first. */
export async function listConversationViewerMarks(
  tenantID: string,
  conversationID: string,
  input: ListConversationViewerMarksInput = {},
  options: APIRequestOptions = {},
): Promise<StarredMessagesPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/viewer-marks",
    {
      params: {
        path: { conversation_id: conversationID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: { ...input, starred: true },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<StarredMessagesPage>(
    data as StarredMessagesPage | undefined,
    error,
    response,
  );
}

/** MSG-SYNC-03: at most 10 pinned messages, most recently pinned first. */
export async function listConversationPins(
  tenantID: string,
  conversationID: string,
  options: APIRequestOptions = {},
): Promise<ConversationPinsPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/pins",
    {
      params: {
        path: { conversation_id: conversationID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ConversationPinsPage>(
    data as ConversationPinsPage | undefined,
    error,
    response,
  );
}

export async function sendConversationMessage(
  tenantID: string,
  conversationID: string,
  input: SendMessageRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Message> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/{conversation_id}/messages",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Message>(data as Message | undefined, error, response);
}

export async function editConversationMessage(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: EditMessageRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Message> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Message>(data as Message | undefined, error, response);
}

export async function deleteConversationMessage(
  tenantID: string,
  conversationID: string,
  messageID: string,
  input: DeleteMessageRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Message> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/conversations/{conversation_id}/messages/{message_id}",
    {
      params: {
        path: { conversation_id: conversationID, message_id: messageID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Message>(data as Message | undefined, error, response);
}

export async function markConversationRead(
  tenantID: string,
  conversationID: string,
  input: MarkConversationReadRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MessageReadState> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/{conversation_id}/read",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MessageReadState>(
    data as MessageReadState | undefined,
    error,
    response,
  );
}

/** ADR-0042 host posting switch for a room conversation. */
export async function updateRoomConversationSettings(
  tenantID: string,
  conversationID: string,
  input: UpdateRoomConversationSettingsRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Conversation> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/conversations/{conversation_id}/room-settings",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Conversation>(
    data as Conversation | undefined,
    error,
    response,
  );
}

/**
 * MSG-SYNC-05A: lets class moderators allow or forbid every class member
 * who can post to pin messages (`viewer_access.can_manage_pin_settings`).
 */
export async function updateClassConversationSettings(
  tenantID: string,
  conversationID: string,
  input: UpdateClassConversationSettingsRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Conversation> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/conversations/{conversation_id}/class-settings",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Conversation>(
    data as Conversation | undefined,
    error,
    response,
  );
}

/**
 * MSG-NICKNAME-01: sets (or, with `null` or an empty string, clears) the
 * viewer's private nickname for the other member of a direct conversation.
 * The response carries it as `viewer_nickname`; `title` keeps the real name.
 */
export async function updateConversationNickname(
  tenantID: string,
  conversationID: string,
  input: UpdateConversationNicknameRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Conversation> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/conversations/{conversation_id}/nickname",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Conversation>(
    data as Conversation | undefined,
    error,
    response,
  );
}

/**
 * MSG-SYNC-05A: acknowledges reactions on the viewer's own messages so
 * `unseen_reaction_count` clears on every device; never touches unread state.
 */
export async function markConversationReactionsRead(
  tenantID: string,
  conversationID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MarkConversationReactionsReadResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/{conversation_id}/reactions/read",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: {},
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MarkConversationReactionsReadResponse>(
    data as MarkConversationReactionsReadResponse | undefined,
    error,
    response,
  );
}

/**
 * MSG-UX-POLISH-01 (ADR-0053 §1): the foreground presence heartbeat. The
 * body is an empty object; the server picks the activity time, writes it at
 * most once a minute and answers with the viewer's own settings only.
 */
export async function recordConversationPresence(
  tenantID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ConversationPresenceState> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/presence",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: {},
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ConversationPresenceState>(
    data as ConversationPresenceState | undefined,
    error,
    response,
  );
}

/** MSG-UX-POLISH-01: turns the viewer's activity status sharing on or off. */
export async function updateConversationPresence(
  tenantID: string,
  input: UpdateConversationPresenceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ConversationPresenceState> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/conversations/presence",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: { share_presence: input.share_presence },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ConversationPresenceState>(
    data as ConversationPresenceState | undefined,
    error,
    response,
  );
}

/**
 * Stages one attachment with a multipart body. The browser sets the
 * multipart boundary; no token or capability ever enters the URL.
 */
export async function uploadConversationAttachment(
  tenantID: string,
  conversationID: string,
  input: UploadConversationAttachmentInput,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MessageAttachment> {
  requireTenantScope(tenantID);
  const form = new FormData();
  form.append("client_attachment_id", input.clientAttachmentID);
  if (input.widthPx !== undefined && input.heightPx !== undefined) {
    form.append("width_px", String(Math.round(input.widthPx)));
    form.append("height_px", String(Math.round(input.heightPx)));
  }
  form.append("file", input.file, input.fileName);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/conversations/{conversation_id}/attachments",
    {
      params: {
        path: { conversation_id: conversationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      // The generated multipart schema models `file` as a string; the wire
      // body is the FormData above, passed through unchanged.
      body: form as unknown as UploadConversationAttachmentBody,
      bodySerializer: (body) => body as unknown as FormData,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MessageAttachment>(
    data as MessageAttachment | undefined,
    error,
    response,
  );
}

/**
 * Fetches reauthorized attachment bytes with the session cookie and the
 * expected-tenant header. Callers turn the Blob into a revocable object URL.
 */
export async function downloadConversationAttachmentBlob(
  tenantID: string,
  conversationID: string,
  attachmentID: string,
  options: APIRequestOptions = {},
): Promise<Blob> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/conversations/{conversation_id}/attachments/{attachment_id}/content",
    {
      params: {
        path: { conversation_id: conversationID, attachment_id: attachmentID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      parseAs: "blob",
      signal: options.signal,
    },
  );

  return requireData<Blob>(
    data as unknown as Blob | undefined,
    error,
    response,
  );
}

export async function listNotifications(
  tenantID: string,
  input: ListNotificationsInput = {},
  options: APIRequestOptions = {},
): Promise<NotificationPage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/notifications",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
        query: {
          cursor: input.cursor,
          limit: input.limit,
          unread_only: input.unreadOnly,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<NotificationPage>(
    data as NotificationPage | undefined,
    error,
    response,
  );
}

export async function getNotificationUnreadCount(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<NotificationUnreadCount> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/notifications/unread-count",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<NotificationUnreadCount>(
    data as NotificationUnreadCount | undefined,
    error,
    response,
  );
}

export async function markNotificationRead(
  tenantID: string,
  notificationID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Notification> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/notifications/{notification_id}/read",
    {
      params: {
        path: { notification_id: notificationID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Notification>(
    data as Notification | undefined,
    error,
    response,
  );
}

export async function markAllNotificationsRead(
  tenantID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MarkAllNotificationsReadResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/notifications/read-all",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MarkAllNotificationsReadResponse>(
    data as MarkAllNotificationsReadResponse | undefined,
    error,
    response,
  );
}

export async function getNotificationPreference(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<NotificationPreference> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/notification-preferences",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<NotificationPreference>(
    data as NotificationPreference | undefined,
    error,
    response,
  );
}

export async function updateNotificationPreference(
  tenantID: string,
  input: UpdateNotificationPreferenceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<NotificationPreference> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/notification-preferences",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<NotificationPreference>(
    data as NotificationPreference | undefined,
    error,
    response,
  );
}

export async function listCalendarItems(
  tenantID: string,
  input: ListCalendarItemsInput,
  options: APIRequestOptions = {},
): Promise<CalendarItemListResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/items",
    {
      params: {
        query: input,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CalendarItemListResponse>(
    data as CalendarItemListResponse | undefined,
    error,
    response,
  );
}

export async function getCalendarDisplayPreference(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<CalendarDisplayPreference> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/preferences/display",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CalendarDisplayPreference>(
    data as CalendarDisplayPreference | undefined,
    error,
    response,
  );
}

export async function updateCalendarDisplayPreference(
  tenantID: string,
  input: UpdateCalendarDisplayPreferenceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CalendarDisplayPreference> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/calendar/preferences/display",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CalendarDisplayPreference>(
    data as CalendarDisplayPreference | undefined,
    error,
    response,
  );
}

export async function getCalendarWorkingSchedule(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<CalendarWorkingSchedule> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/working-schedule",
    {
      params: {
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CalendarWorkingSchedule>(
    data as CalendarWorkingSchedule | undefined,
    error,
    response,
  );
}

export async function updateCalendarWorkingSchedule(
  tenantID: string,
  input: UpdateCalendarWorkingScheduleRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CalendarWorkingSchedule> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/calendar/working-schedule",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CalendarWorkingSchedule>(
    data as CalendarWorkingSchedule | undefined,
    error,
    response,
  );
}

export async function queryCalendarAvailability(
  tenantID: string,
  input: CalendarAvailabilityQueryRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CalendarAvailabilityQueryResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability/query",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CalendarAvailabilityQueryResponse>(
    data as CalendarAvailabilityQueryResponse | undefined,
    error,
    response,
  );
}

export async function updateTenant(
  tenantID: string,
  input: UpdateTenantRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<Tenant> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/tenants/{tenant_id}",
    {
      params: {
        path: { tenant_id: tenantID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<Tenant>(data as Tenant | undefined, error, response);
}

export async function archiveTenant(
  tenantID: string,
  input: ArchiveTenantRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CurrentUser> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/archive",
    {
      params: {
        path: { tenant_id: tenantID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CurrentUser>(
    data as CurrentUser | undefined,
    error,
    response,
  );
}

export async function listAuditEvents(
  tenantID: string,
  input: ListAuditEventsInput = {},
  options: APIRequestOptions = {},
): Promise<AuditEventPage> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/audit-events",
    {
      params: {
        path: { tenant_id: tenantID },
        query: {
          occurred_from: input.occurredFrom,
          occurred_to: input.occurredTo,
          action: input.action,
          resource_type: input.resourceType,
          resource_id: input.resourceID,
          outcome: input.outcome,
          limit: input.limit,
          cursor: input.cursor,
        },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AuditEventPage>(
    data as AuditEventPage | undefined,
    error,
    response,
  );
}

export async function listMembershipInvitations(
  tenantID: string,
  options: APIRequestOptions = {},
): Promise<MembershipInvitationListResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/tenants/{tenant_id}/invitations",
    {
      params: { path: { tenant_id: tenantID } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MembershipInvitationListResponse>(
    data as MembershipInvitationListResponse | undefined,
    error,
    response,
  );
}

export async function createMembershipInvitation(
  tenantID: string,
  input: CreateMembershipInvitationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CreateMembershipInvitationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/invitations",
    {
      params: {
        path: { tenant_id: tenantID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CreateMembershipInvitationResponse>(
    data as CreateMembershipInvitationResponse | undefined,
    error,
    response,
  );
}

export async function revokeMembershipInvitation(
  tenantID: string,
  invitationID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MembershipInvitation> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/tenants/{tenant_id}/invitations/{invitation_id}/revoke",
    {
      params: {
        path: { tenant_id: tenantID, invitation_id: invitationID },
        header: { "X-CSRF-Token": csrfToken },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MembershipInvitation>(
    data as MembershipInvitation | undefined,
    error,
    response,
  );
}

export async function previewMembershipInvitation(
  input: MembershipInvitationTokenRequest,
  options: APIRequestOptions = {},
): Promise<MembershipInvitationPreview> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/membership-invitations/preview",
    {
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MembershipInvitationPreview>(
    data as MembershipInvitationPreview | undefined,
    error,
    response,
  );
}

export async function acceptMembershipInvitation(
  input: MembershipInvitationTokenRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MembershipInvitationAcceptResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/membership-invitations/accept",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MembershipInvitationAcceptResponse>(
    data as MembershipInvitationAcceptResponse | undefined,
    error,
    response,
  );
}

export async function switchActiveTenant(
  tenantID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CurrentUser> {
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/session/active-tenant",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: { tenant_id: tenantID },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CurrentUser>(
    data as CurrentUser | undefined,
    error,
    response,
  );
}

export async function listClasses(
  input: ListClassesInput = {},
  options: APIRequestOptions = {},
): Promise<ClassListResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes",
    {
      params: { query: input },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassListResponse>(
    data as ClassListResponse | undefined,
    error,
    response,
  );
}

export async function getClass(
  classID: string,
  options: APIRequestOptions = {},
): Promise<ClassroomClass> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}",
    {
      params: { path: { class_id: classID } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassroomClass>(
    data as ClassroomClass | undefined,
    error,
    response,
  );
}

export async function createClass(
  input: CreateClassRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassroomClass> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassroomClass>(
    data as ClassroomClass | undefined,
    error,
    response,
  );
}

export async function updateClass(
  classID: string,
  input: UpdateClassRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassroomClass> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/classes/{class_id}",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassroomClass>(
    data as ClassroomClass | undefined,
    error,
    response,
  );
}

export async function archiveClass(
  classID: string,
  input: ClassVersionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassroomClass> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/archive",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassroomClass>(
    data as ClassroomClass | undefined,
    error,
    response,
  );
}

export async function restoreClass(
  classID: string,
  input: ClassVersionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassroomClass> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/restore",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassroomClass>(
    data as ClassroomClass | undefined,
    error,
    response,
  );
}

export async function transferClassOwnership(
  classID: string,
  input: TransferClassOwnershipRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassroomClass> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/transfer-ownership",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassroomClass>(
    data as ClassroomClass | undefined,
    error,
    response,
  );
}

export async function listClassSessions(
  classID: string,
  input: ListClassSessionsInput,
  options: APIRequestOptions = {},
): Promise<ClassSessionListResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/sessions",
    {
      params: {
        path: { class_id: classID },
        query: input,
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassSessionListResponse>(
    data as ClassSessionListResponse | undefined,
    error,
    response,
  );
}

export async function getClassSession(
  classID: string,
  sessionID: string,
  options: APIRequestOptions = {},
): Promise<ClassSession> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/sessions/{session_id}",
    {
      params: {
        path: { class_id: classID, session_id: sessionID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassSession>(
    data as ClassSession | undefined,
    error,
    response,
  );
}

export async function getClassSessionAudience(
  tenantID: string,
  classID: string,
  sessionID: string,
  options: APIRequestOptions = {},
): Promise<SessionAudience> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/sessions/{session_id}/attendees",
    {
      params: {
        path: { class_id: classID, session_id: sessionID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<SessionAudience>(
    data as SessionAudience | undefined,
    error,
    response,
  );
}

export async function replaceClassSessionAudience(
  tenantID: string,
  classID: string,
  sessionID: string,
  input: ReplaceSessionAudienceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ReplaceSessionAudienceResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/classes/{class_id}/sessions/{session_id}/attendees",
    {
      params: {
        path: { class_id: classID, session_id: sessionID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ReplaceSessionAudienceResponse>(
    data as ReplaceSessionAudienceResponse | undefined,
    error,
    response,
  );
}

export async function transferClassSessionOrganizer(
  tenantID: string,
  classID: string,
  sessionID: string,
  input: TransferSessionOrganizerRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<TransferSessionOrganizerResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/sessions/{session_id}/organizer",
    {
      params: {
        path: { class_id: classID, session_id: sessionID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<TransferSessionOrganizerResponse>(
    data as TransferSessionOrganizerResponse | undefined,
    error,
    response,
  );
}

export async function respondToClassSession(
  tenantID: string,
  classID: string,
  sessionID: string,
  input: RespondToClassSessionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SelfRSVPResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/sessions/{session_id}/responses",
    {
      params: {
        path: { class_id: classID, session_id: sessionID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<SelfRSVPResponse>(
    data as SelfRSVPResponse | undefined,
    error,
    response,
  );
}

export async function getClassSessionSeriesAudience(
  tenantID: string,
  classID: string,
  seriesID: string,
  options: APIRequestOptions = {},
): Promise<SessionAudience> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/session-series/{series_id}/attendees",
    {
      params: {
        path: { class_id: classID, series_id: seriesID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<SessionAudience>(
    data as SessionAudience | undefined,
    error,
    response,
  );
}

export async function replaceClassSessionSeriesAudience(
  tenantID: string,
  classID: string,
  seriesID: string,
  input: ReplaceSessionAudienceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ReplaceSessionAudienceResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/classes/{class_id}/session-series/{series_id}/attendees",
    {
      params: {
        path: { class_id: classID, series_id: seriesID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ReplaceSessionAudienceResponse>(
    data as ReplaceSessionAudienceResponse | undefined,
    error,
    response,
  );
}

export async function transferClassSessionSeriesOrganizer(
  tenantID: string,
  classID: string,
  seriesID: string,
  input: TransferSessionOrganizerRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<TransferSessionOrganizerResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/session-series/{series_id}/organizer",
    {
      params: {
        path: { class_id: classID, series_id: seriesID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<TransferSessionOrganizerResponse>(
    data as TransferSessionOrganizerResponse | undefined,
    error,
    response,
  );
}

export async function respondToClassSessionSeries(
  tenantID: string,
  classID: string,
  seriesID: string,
  input: RespondToClassSessionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SelfRSVPResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/session-series/{series_id}/responses",
    {
      params: {
        path: { class_id: classID, series_id: seriesID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<SelfRSVPResponse>(
    data as SelfRSVPResponse | undefined,
    error,
    response,
  );
}

export async function getClassSessionSeriesOccurrenceAudience(
  tenantID: string,
  classID: string,
  seriesID: string,
  occurrenceKey: string,
  options: APIRequestOptions = {},
): Promise<SessionAudience> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/session-series/{series_id}/occurrences/{occurrence_key}/attendees",
    {
      params: {
        path: {
          class_id: classID,
          series_id: seriesID,
          occurrence_key: occurrenceKey,
        },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<SessionAudience>(
    data as SessionAudience | undefined,
    error,
    response,
  );
}

export async function replaceClassSessionSeriesOccurrenceAudience(
  tenantID: string,
  classID: string,
  seriesID: string,
  occurrenceKey: string,
  input: ReplaceSessionAudienceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ReplaceSessionAudienceResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/classes/{class_id}/session-series/{series_id}/occurrences/{occurrence_key}/attendees",
    {
      params: {
        path: {
          class_id: classID,
          series_id: seriesID,
          occurrence_key: occurrenceKey,
        },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ReplaceSessionAudienceResponse>(
    data as ReplaceSessionAudienceResponse | undefined,
    error,
    response,
  );
}

export async function respondToClassSessionSeriesOccurrence(
  tenantID: string,
  classID: string,
  seriesID: string,
  occurrenceKey: string,
  input: RespondToClassSessionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<SelfRSVPResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/session-series/{series_id}/occurrences/{occurrence_key}/responses",
    {
      params: {
        path: {
          class_id: classID,
          series_id: seriesID,
          occurrence_key: occurrenceKey,
        },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<SelfRSVPResponse>(
    data as SelfRSVPResponse | undefined,
    error,
    response,
  );
}

export async function resolveExternalCalendarRSVP(
  input: ResolveExternalCalendarRSVPRequest,
  options: APIRequestOptions = {},
): Promise<ExternalCalendarRSVPProjection> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/invitations/resolve",
    {
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ExternalCalendarRSVPProjection>(
    data as ExternalCalendarRSVPProjection | undefined,
    error,
    response,
  );
}

export async function respondExternalCalendarRSVP(
  input: RespondExternalCalendarRSVPRequest,
  options: APIRequestOptions = {},
): Promise<ExternalCalendarRSVPMutationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/invitations/respond",
    {
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ExternalCalendarRSVPMutationResponse>(
    data as ExternalCalendarRSVPMutationResponse | undefined,
    error,
    response,
  );
}

export async function listAvailabilityPolls(
  tenantID: string,
  input: ListAvailabilityPollsInput = {},
  options: APIRequestOptions = {},
): Promise<AvailabilityPollListResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/availability-polls",
    {
      params: {
        query: input,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPollListResponse>(
    data as AvailabilityPollListResponse | undefined,
    error,
    response,
  );
}

export async function getAvailabilityPoll(
  tenantID: string,
  pollID: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPoll> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/availability-polls/{poll_id}",
    {
      params: {
        path: { poll_id: pollID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPoll>(
    data as AvailabilityPoll | undefined,
    error,
    response,
  );
}

export async function createAvailabilityPoll(
  tenantID: string,
  input: CreateAvailabilityPollRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPoll> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPoll>(
    data as AvailabilityPoll | undefined,
    error,
    response,
  );
}

export async function updateAvailabilityPoll(
  tenantID: string,
  pollID: string,
  input: UpdateAvailabilityPollRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPoll> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/calendar/availability-polls/{poll_id}",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPoll>(
    data as AvailabilityPoll | undefined,
    error,
    response,
  );
}

export async function openAvailabilityPoll(
  tenantID: string,
  pollID: string,
  input: AvailabilityPollVersionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPoll> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/{poll_id}/open",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPoll>(
    data as AvailabilityPoll | undefined,
    error,
    response,
  );
}

export async function closeAvailabilityPoll(
  tenantID: string,
  pollID: string,
  input: AvailabilityPollVersionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPoll> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/{poll_id}/close",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPoll>(
    data as AvailabilityPoll | undefined,
    error,
    response,
  );
}

export async function reopenAvailabilityPoll(
  tenantID: string,
  pollID: string,
  input: ReopenAvailabilityPollRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPoll> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/{poll_id}/reopen",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPoll>(
    data as AvailabilityPoll | undefined,
    error,
    response,
  );
}

export async function cancelAvailabilityPoll(
  tenantID: string,
  pollID: string,
  input: CancelAvailabilityPollRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPoll> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/{poll_id}/cancel",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPoll>(
    data as AvailabilityPoll | undefined,
    error,
    response,
  );
}

export async function respondToAvailabilityPoll(
  tenantID: string,
  pollID: string,
  input: RespondAvailabilityPollRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPollMutationResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/calendar/availability-polls/{poll_id}/responses/me",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPollMutationResponse>(
    data as AvailabilityPollMutationResponse | undefined,
    error,
    response,
  );
}

export async function listAvailabilityPollIndividualResponses(
  tenantID: string,
  pollID: string,
  input: ListAvailabilityPollIndividualResponsesInput = {},
  options: APIRequestOptions = {},
): Promise<AvailabilityPollIndividualResponsePage> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/availability-polls/{poll_id}/responses",
    {
      params: {
        path: { poll_id: pollID },
        query: input,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPollIndividualResponsePage>(
    data as AvailabilityPollIndividualResponsePage | undefined,
    error,
    response,
  );
}

export async function getAvailabilityPollSummary(
  tenantID: string,
  pollID: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPollSummary> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/availability-polls/{poll_id}/summary",
    {
      params: {
        path: { poll_id: pollID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPollSummary>(
    data as AvailabilityPollSummary | undefined,
    error,
    response,
  );
}

export async function createAvailabilityPollCapability(
  tenantID: string,
  pollID: string,
  input: CreateAvailabilityPollCapabilityRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPollCapabilitySecret> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/{poll_id}/capabilities",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPollCapabilitySecret>(
    data as AvailabilityPollCapabilitySecret | undefined,
    error,
    response,
  );
}

export async function revokeAvailabilityPollCapability(
  tenantID: string,
  pollID: string,
  capabilityID: string,
  input: RevokeAvailabilityPollCapabilityRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPollCapability> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/{poll_id}/capabilities/{capability_id}/revoke",
    {
      params: {
        path: { poll_id: pollID, capability_id: capabilityID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPollCapability>(
    data as AvailabilityPollCapability | undefined,
    error,
    response,
  );
}

export async function finalizeAvailabilityPoll(
  tenantID: string,
  pollID: string,
  input: FinalizeAvailabilityPollRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<AvailabilityPollMutationResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/{poll_id}/finalize",
    {
      params: {
        path: { poll_id: pollID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<AvailabilityPollMutationResponse>(
    data as AvailabilityPollMutationResponse | undefined,
    error,
    response,
  );
}

export async function listStudyMeetings(
  tenantID: string,
  input: ListStudyMeetingsInput = {},
  options: APIRequestOptions = {},
): Promise<StudyMeetingListResponse> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/study-meetings",
    {
      params: {
        query: input,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<StudyMeetingListResponse>(
    data as StudyMeetingListResponse | undefined,
    error,
    response,
  );
}

export async function getStudyMeeting(
  tenantID: string,
  meetingID: string,
  options: APIRequestOptions = {},
): Promise<StudyMeeting> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/calendar/study-meetings/{meeting_id}",
    {
      params: {
        path: { meeting_id: meetingID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<StudyMeeting>(
    data as StudyMeeting | undefined,
    error,
    response,
  );
}

export async function createStudyMeeting(
  tenantID: string,
  input: CreateStudyMeetingRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<StudyMeeting> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/study-meetings",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<StudyMeeting>(
    data as StudyMeeting | undefined,
    error,
    response,
  );
}

export async function updateStudyMeeting(
  tenantID: string,
  meetingID: string,
  input: UpdateStudyMeetingRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<StudyMeeting> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/calendar/study-meetings/{meeting_id}",
    {
      params: {
        path: { meeting_id: meetingID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<StudyMeeting>(
    data as StudyMeeting | undefined,
    error,
    response,
  );
}

export async function cancelStudyMeeting(
  tenantID: string,
  meetingID: string,
  input: CancelStudyMeetingRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<StudyMeeting> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/study-meetings/{meeting_id}/cancel",
    {
      params: {
        path: { meeting_id: meetingID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<StudyMeeting>(
    data as StudyMeeting | undefined,
    error,
    response,
  );
}

export async function resolveWhiteboard(
  tenantID: string,
  mediaSpaceID: string,
  options: APIRequestOptions = {},
): Promise<WhiteboardToolProjection> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/whiteboards",
    {
      params: {
        query: { media_space_id: mediaSpaceID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<WhiteboardToolProjection>(
    data as WhiteboardToolProjection | undefined,
    error,
    response,
  );
}

export async function createWhiteboard(
  tenantID: string,
  input: CreateWhiteboardRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<WhiteboardDocument> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/whiteboards",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<WhiteboardDocument>(
    data as WhiteboardDocument | undefined,
    error,
    response,
  );
}

export async function transitionWhiteboard(
  tenantID: string,
  documentID: string,
  operation: "open" | "suspend" | "resume" | "close",
  input: WhiteboardTransitionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<WhiteboardDocument> {
  requireTenantScope(tenantID);
  const client = createTutorHubClient(options);
  const request = {
    params: {
      path: { document_id: documentID },
      header: {
        "X-CSRF-Token": csrfToken,
        "X-TutorHub-Expected-Tenant-ID": tenantID,
      },
    },
    body: input,
    headers: { Accept: "application/json" },
    signal: options.signal,
  } as const;
  const result =
    operation === "open"
      ? await client.POST("/api/v1/whiteboards/{document_id}/open", request)
      : operation === "suspend"
        ? await client.POST(
            "/api/v1/whiteboards/{document_id}/suspend",
            request,
          )
        : operation === "resume"
          ? await client.POST(
              "/api/v1/whiteboards/{document_id}/resume",
              request,
            )
          : await client.POST(
              "/api/v1/whiteboards/{document_id}/close",
              request,
            );
  return requireData<WhiteboardDocument>(
    result.data as WhiteboardDocument | undefined,
    result.error,
    result.response,
  );
}

export async function exchangeWhiteboardGrant(
  tenantID: string,
  documentID: string,
  input: WhiteboardGrantExchangeRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<WhiteboardGrantCredential> {
  requireTenantScope(tenantID);
  const origin = resolvePublicRequestOrigin(options.baseUrl ?? "/api");
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/whiteboards/{document_id}/grant-exchanges",
    {
      params: {
        path: { document_id: documentID },
        header: {
          Origin: origin,
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<WhiteboardGrantCredential>(
    data as WhiteboardGrantCredential | undefined,
    error,
    response,
  );
}

export async function resolveCodeWorkspace(
  tenantID: string,
  mediaSpaceID: string,
  options: APIRequestOptions = {},
): Promise<CodeWorkspaceProjection> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/code-workspace",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeWorkspaceProjection>(
    data as CodeWorkspaceProjection | undefined,
    error,
    response,
  );
}

export async function createCodeWorkspace(
  tenantID: string,
  mediaSpaceID: string,
  input: CreateCodeWorkspaceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CodeWorkspace> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/code-workspace",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeWorkspace>(
    data as CodeWorkspace | undefined,
    error,
    response,
  );
}

export async function transitionCodeWorkspace(
  tenantID: string,
  workspaceID: string,
  operation: "open" | "suspend" | "resume" | "close",
  input: WhiteboardTransitionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CodeWorkspace> {
  requireTenantScope(tenantID);
  const client = createTutorHubClient(options);
  const request = {
    params: {
      path: { workspace_id: workspaceID },
      header: {
        "X-CSRF-Token": csrfToken,
        "X-TutorHub-Expected-Tenant-ID": tenantID,
      },
    },
    body: input,
    headers: { Accept: "application/json" },
    signal: options.signal,
  } as const;
  const result =
    operation === "open"
      ? await client.POST(
          "/api/v1/code-workspaces/{workspace_id}/open",
          request,
        )
      : operation === "suspend"
        ? await client.POST(
            "/api/v1/code-workspaces/{workspace_id}/suspend",
            request,
          )
        : operation === "resume"
          ? await client.POST(
              "/api/v1/code-workspaces/{workspace_id}/resume",
              request,
            )
          : await client.POST(
              "/api/v1/code-workspaces/{workspace_id}/close",
              request,
            );
  return requireData<CodeWorkspace>(
    result.data as CodeWorkspace | undefined,
    result.error,
    result.response,
  );
}

export async function exchangeCodeWorkspaceGrant(
  tenantID: string,
  workspaceID: string,
  input: WhiteboardGrantExchangeRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<WhiteboardGrantCredential> {
  requireTenantScope(tenantID);
  const origin = resolvePublicRequestOrigin(options.baseUrl ?? "/api");
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/code-workspaces/{workspace_id}/grant-exchanges",
    {
      params: {
        path: { workspace_id: workspaceID },
        header: {
          Origin: origin,
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<WhiteboardGrantCredential>(
    data as WhiteboardGrantCredential | undefined,
    error,
    response,
  );
}

export async function putCodeWorkspaceActorGrant(
  tenantID: string,
  workspaceID: string,
  participantKey: string,
  input: CodeWorkspaceActorGrantRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CodeWorkspaceEditorGrant> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/code-workspaces/{workspace_id}/actor-grants/{participant_key}",
    {
      params: {
        path: { workspace_id: workspaceID, participant_key: participantKey },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeWorkspaceEditorGrant>(
    data as CodeWorkspaceEditorGrant | undefined,
    error,
    response,
  );
}

export async function deleteCodeWorkspaceActorGrant(
  tenantID: string,
  workspaceID: string,
  participantKey: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  requireTenantScope(tenantID);
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/code-workspaces/{workspace_id}/actor-grants/{participant_key}",
    {
      params: {
        path: { workspace_id: workspaceID, participant_key: participantKey },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/problem+json" },
      signal: options.signal,
    },
  );
  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

// ROOM-TOOLS-FILES-02A (ADR-0045 §1, §4 Slice 2): classroom PDF presentation
// and page-scoped annotations. The server re-derives presenter, annotator and
// viewer authority on every call; the browser never chooses a capability.

export async function resolvePdfPresentation(
  tenantID: string,
  mediaSpaceID: string,
  options: APIRequestOptions = {},
): Promise<PdfPresentationProjection> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/pdf-presentation",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<PdfPresentationProjection>(
    data as PdfPresentationProjection | undefined,
    error,
    response,
  );
}

/** One-tap atomic open/switch of the room presentation to a ready document. */
export async function presentPdfDocument(
  tenantID: string,
  mediaSpaceID: string,
  input: PresentPdfDocumentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PdfPresentation> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/pdf-presentation",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<PdfPresentation>(
    data as PdfPresentation | undefined,
    error,
    response,
  );
}

export async function transitionPdfPresentation(
  tenantID: string,
  presentationID: string,
  operation: "suspend" | "resume" | "close",
  input: WhiteboardTransitionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PdfPresentation> {
  requireTenantScope(tenantID);
  const client = createTutorHubClient(options);
  const request = {
    params: {
      path: { presentation_id: presentationID },
      header: {
        "X-CSRF-Token": csrfToken,
        "X-TutorHub-Expected-Tenant-ID": tenantID,
      },
    },
    body: input,
    headers: { Accept: "application/json" },
    signal: options.signal,
  } as const;
  const result =
    operation === "suspend"
      ? await client.POST(
          "/api/v1/pdf-presentations/{presentation_id}/suspend",
          request,
        )
      : operation === "resume"
        ? await client.POST(
            "/api/v1/pdf-presentations/{presentation_id}/resume",
            request,
          )
        : await client.POST(
            "/api/v1/pdf-presentations/{presentation_id}/close",
            request,
          );
  return requireData<PdfPresentation>(
    result.data as PdfPresentation | undefined,
    result.error,
    result.response,
  );
}

export async function exchangePdfPresentationGrant(
  tenantID: string,
  presentationID: string,
  input: WhiteboardGrantExchangeRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<WhiteboardGrantCredential> {
  requireTenantScope(tenantID);
  const origin = resolvePublicRequestOrigin(options.baseUrl ?? "/api");
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/pdf-presentations/{presentation_id}/grant-exchanges",
    {
      params: {
        path: { presentation_id: presentationID },
        header: {
          Origin: origin,
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<WhiteboardGrantCredential>(
    data as WhiteboardGrantCredential | undefined,
    error,
    response,
  );
}

export async function putPdfPresentationActorGrant(
  tenantID: string,
  presentationID: string,
  participantKey: string,
  input: PdfPresentationActorGrantRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<PdfAnnotatorGrant> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/pdf-presentations/{presentation_id}/actor-grants/{participant_key}",
    {
      params: {
        path: {
          presentation_id: presentationID,
          participant_key: participantKey,
        },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<PdfAnnotatorGrant>(
    data as PdfAnnotatorGrant | undefined,
    error,
    response,
  );
}

export async function deletePdfPresentationActorGrant(
  tenantID: string,
  presentationID: string,
  participantKey: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  requireTenantScope(tenantID);
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/pdf-presentations/{presentation_id}/actor-grants/{participant_key}",
    {
      params: {
        path: {
          presentation_id: presentationID,
          participant_key: participantKey,
        },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/problem+json" },
      signal: options.signal,
    },
  );
  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

// ROOM-TOOLS-CODE-03A (ADR-0043 §4 Slice 3): durable snippet library and
// per-room scratchpads. Every call carries the expected tenant; mutations
// also carry the BFF CSRF token. Authorization is decided by the server only.

export async function listCodeSnippets(
  tenantID: string,
  input: CodeSnippetListQuery,
  options: APIRequestOptions = {},
): Promise<CodeSnippetList> {
  requireTenantScope(tenantID);
  if (input.scope === "class" ? !input.classID : input.classID !== undefined) {
    throw new APIRequestError(400);
  }
  const query: {
    scope: CodeSnippetVisibility;
    class_id?: string;
    language?: CodeLanguage;
    q?: string;
    cursor?: string;
    limit?: number;
  } = { scope: input.scope };
  if (input.classID !== undefined) query.class_id = input.classID;
  if (input.language !== undefined) query.language = input.language;
  if (input.query !== undefined && input.query.trim() !== "") {
    query.q = input.query;
  }
  if (input.cursor !== undefined) query.cursor = input.cursor;
  if (input.limit !== undefined) query.limit = input.limit;
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/code-snippets",
    {
      params: {
        query,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeSnippetList>(
    data as CodeSnippetList | undefined,
    error,
    response,
  );
}

export async function createCodeSnippet(
  tenantID: string,
  input: CreateCodeSnippetRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CodeSnippet> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/code-snippets",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeSnippet>(
    data as CodeSnippet | undefined,
    error,
    response,
  );
}

export async function getCodeSnippet(
  tenantID: string,
  snippetID: string,
  options: APIRequestOptions = {},
): Promise<CodeSnippet> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/code-snippets/{snippet_id}",
    {
      params: {
        path: { snippet_id: snippetID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeSnippet>(
    data as CodeSnippet | undefined,
    error,
    response,
  );
}

export async function updateCodeSnippet(
  tenantID: string,
  snippetID: string,
  input: UpdateCodeSnippetRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CodeSnippet> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/code-snippets/{snippet_id}",
    {
      params: {
        path: { snippet_id: snippetID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeSnippet>(
    data as CodeSnippet | undefined,
    error,
    response,
  );
}

export async function deleteCodeSnippet(
  tenantID: string,
  snippetID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  requireTenantScope(tenantID);
  const { error, response } = await createTutorHubClient(options).DELETE(
    "/api/v1/code-snippets/{snippet_id}",
    {
      params: {
        path: { snippet_id: snippetID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      headers: { Accept: "application/problem+json" },
      signal: options.signal,
    },
  );
  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

export async function getCodeScratchpad(
  tenantID: string,
  mediaSpaceID: string,
  options: APIRequestOptions = {},
): Promise<CodeScratchpadProjection> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/code-scratchpad",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeScratchpadProjection>(
    data as CodeScratchpadProjection | undefined,
    error,
    response,
  );
}

export async function putCodeScratchpad(
  tenantID: string,
  mediaSpaceID: string,
  input: PutCodeScratchpadRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CodeScratchpad> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/media/spaces/{space_id}/code-scratchpad",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeScratchpad>(
    data as CodeScratchpad | undefined,
    error,
    response,
  );
}

export async function shareCodeScratchpad(
  tenantID: string,
  mediaSpaceID: string,
  shared: boolean,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CodeScratchpadProjection> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).PUT(
    "/api/v1/media/spaces/{space_id}/code-scratchpad/share",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: { shared },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeScratchpadProjection>(
    data as CodeScratchpadProjection | undefined,
    error,
    response,
  );
}

export async function listSharedCodeScratchpads(
  tenantID: string,
  mediaSpaceID: string,
  options: APIRequestOptions = {},
): Promise<CodeSharedScratchpadList> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/shared-scratchpads",
    {
      params: {
        path: { space_id: mediaSpaceID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeSharedScratchpadList>(
    data as CodeSharedScratchpadList | undefined,
    error,
    response,
  );
}

export async function getSharedCodeScratchpad(
  tenantID: string,
  mediaSpaceID: string,
  scratchpadID: string,
  options: APIRequestOptions = {},
): Promise<CodeSharedScratchpad> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/shared-scratchpads/{scratchpad_id}",
    {
      params: {
        path: { space_id: mediaSpaceID, scratchpad_id: scratchpadID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<CodeSharedScratchpad>(
    data as CodeSharedScratchpad | undefined,
    error,
    response,
  );
}

export async function createMediaSpace(
  tenantID: string,
  input: CreateMediaSpaceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpace> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaSpace>(
    data as MediaSpace | undefined,
    error,
    response,
  );
}

export async function getMediaSpace(
  tenantID: string,
  spaceID: string,
  options: APIRequestOptions = {},
): Promise<MediaSpace> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}",
    {
      params: {
        path: { space_id: spaceID },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaSpace>(
    data as MediaSpace | undefined,
    error,
    response,
  );
}

export async function resolveMediaSpace(
  tenantID: string,
  source: MediaSpaceSource,
  options: APIRequestOptions = {},
): Promise<MediaSpace> {
  requireTenantScope(tenantID);
  const query: {
    kind: "class_session" | "class_session_occurrence" | "study_meeting";
    class_session_id?: string;
    series_id?: string;
    occurrence_key?: string;
    study_meeting_id?: string;
  } =
    source.kind === "class_session"
      ? { kind: source.kind, class_session_id: source.class_session_id }
      : source.kind === "class_session_occurrence"
        ? {
            kind: source.kind,
            series_id: source.series_id,
            occurrence_key: source.occurrence_key,
          }
        : { kind: source.kind, study_meeting_id: source.study_meeting_id };
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/resolve",
    {
      params: {
        query,
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaSpace>(
    data as MediaSpace | undefined,
    error,
    response,
  );
}

export async function recordMediaSpaceDiagnostic(
  tenantID: string,
  spaceID: string,
  input: MediaDiagnosticRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  requireTenantScope(tenantID);
  const { error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/diagnostics",
    {
      params: {
        path: { space_id: spaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      signal: options.signal,
    },
  );
  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

export async function exportMediaDiagnostics(
  tenantID: string,
  input: MediaDiagnosticExportRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaDiagnosticExport> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/diagnostics/export",
    {
      params: {
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaDiagnosticExport>(
    data as MediaDiagnosticExport | undefined,
    error,
    response,
  );
}

export async function listMediaSpaceParticipants(
  tenantID: string,
  spaceID: string,
  roomInstanceID: string,
  expectedSpaceVersion: number,
  expectedRoomInstanceVersion: number,
  options: APIRequestOptions = {},
): Promise<MediaParticipantSnapshot> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/participants",
    {
      params: {
        path: { space_id: spaceID },
        query: {
          room_instance_id: roomInstanceID,
          expected_space_version: expectedSpaceVersion,
          expected_room_instance_version: expectedRoomInstanceVersion,
        },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaParticipantSnapshot>(
    data as MediaParticipantSnapshot | undefined,
    error,
    response,
  );
}

export async function mutateMediaSpaceSignal(
  tenantID: string,
  spaceID: string,
  input: MediaSignalMutationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaParticipantSnapshot> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/signals",
    {
      params: {
        path: { space_id: spaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaParticipantSnapshot>(
    data as MediaParticipantSnapshot | undefined,
    error,
    response,
  );
}

export async function setMediaSpaceLock(
  tenantID: string,
  spaceID: string,
  input: MediaSpaceLockRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpaceLockResult> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/lock",
    {
      params: {
        path: { space_id: spaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaSpaceLockResult>(
    data as MediaSpaceLockResult | undefined,
    error,
    response,
  );
}

export async function changeMediaParticipantRole(
  tenantID: string,
  spaceID: string,
  participantKey: string,
  input: MediaParticipantRoleRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaParticipantModerationResult> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/participants/{participant_key}/role",
    {
      params: {
        path: { space_id: spaceID, participant_key: participantKey },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaParticipantModerationResult>(
    data as MediaParticipantModerationResult | undefined,
    error,
    response,
  );
}

export async function muteMediaParticipantMicrophone(
  tenantID: string,
  spaceID: string,
  participantKey: string,
  input: MediaParticipantModerationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaParticipantModerationResult> {
  return moderateMediaParticipant(
    "mute",
    tenantID,
    spaceID,
    participantKey,
    input,
    csrfToken,
    options,
  );
}

export async function removeMediaParticipant(
  tenantID: string,
  spaceID: string,
  participantKey: string,
  input: MediaParticipantModerationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaParticipantModerationResult> {
  return moderateMediaParticipant(
    "remove",
    tenantID,
    spaceID,
    participantKey,
    input,
    csrfToken,
    options,
  );
}

async function moderateMediaParticipant(
  action: "mute" | "remove",
  tenantID: string,
  spaceID: string,
  participantKey: string,
  input: MediaParticipantModerationRequest,
  csrfToken: string,
  options: APIRequestOptions,
): Promise<MediaParticipantModerationResult> {
  requireTenantScope(tenantID);
  const client = createTutorHubClient(options);
  const request = {
    params: {
      path: { space_id: spaceID, participant_key: participantKey },
      header: {
        "X-CSRF-Token": csrfToken,
        "X-TutorHub-Expected-Tenant-ID": tenantID,
      },
    },
    body: input,
    headers: { Accept: "application/json" },
    signal: options.signal,
  } as const;
  const result =
    action === "mute"
      ? await client.POST(
          "/api/v1/media/spaces/{space_id}/participants/{participant_key}/mute",
          request,
        )
      : await client.POST(
          "/api/v1/media/spaces/{space_id}/participants/{participant_key}/remove",
          request,
        );
  return requireData<MediaParticipantModerationResult>(
    result.data as MediaParticipantModerationResult | undefined,
    result.error,
    result.response,
  );
}

export async function issueMediaSpaceJoinCredential(
  tenantID: string,
  spaceID: string,
  input: MediaInstanceCredentialRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaInstanceCredential> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/join-credentials",
    {
      params: {
        path: { space_id: spaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaInstanceCredential>(
    data as MediaInstanceCredential | undefined,
    error,
    response,
  );
}

export async function createMediaSpaceJoinAttempt(
  tenantID: string,
  spaceID: string,
  input: MediaJoinAttemptRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaJoinAttempt> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/join-attempts",
    {
      params: {
        path: { space_id: spaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaJoinAttempt>(
    data as MediaJoinAttempt | undefined,
    error,
    response,
  );
}

export async function getMediaJoinAttempt(
  tenantID: string,
  spaceID: string,
  joinAttemptID: string,
  roomInstanceID: string,
  expectedSpaceVersion: number,
  expectedRoomInstanceVersion: number,
  options: APIRequestOptions = {},
): Promise<MediaJoinAttempt> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/join-attempts/{join_attempt_id}",
    {
      params: {
        path: {
          space_id: spaceID,
          join_attempt_id: joinAttemptID,
        },
        query: {
          room_instance_id: roomInstanceID,
          expected_space_version: expectedSpaceVersion,
          expected_room_instance_version: expectedRoomInstanceVersion,
        },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaJoinAttempt>(
    data as MediaJoinAttempt | undefined,
    error,
    response,
  );
}

export async function cancelMediaJoinAttempt(
  tenantID: string,
  spaceID: string,
  joinAttemptID: string,
  input: MediaJoinAttemptCancelRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaJoinAttempt> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/join-attempts/{join_attempt_id}/cancel",
    {
      params: {
        path: {
          space_id: spaceID,
          join_attempt_id: joinAttemptID,
        },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaJoinAttempt>(
    data as MediaJoinAttempt | undefined,
    error,
    response,
  );
}

export async function listMediaAdmissions(
  tenantID: string,
  spaceID: string,
  roomInstanceID: string,
  expectedSpaceVersion: number,
  expectedRoomInstanceVersion: number,
  options: APIRequestOptions = {},
): Promise<MediaAdmissionQueue> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/admissions",
    {
      params: {
        path: { space_id: spaceID },
        query: {
          room_instance_id: roomInstanceID,
          expected_space_version: expectedSpaceVersion,
          expected_room_instance_version: expectedRoomInstanceVersion,
          limit: 50,
        },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaAdmissionQueue>(
    data as MediaAdmissionQueue | undefined,
    error,
    response,
  );
}

export async function resolveMediaAdmission(
  action: "admit" | "deny" | "restore",
  tenantID: string,
  spaceID: string,
  admissionID: string,
  input: MediaAdmissionMutationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaAdmission> {
  requireTenantScope(tenantID);
  const client = createTutorHubClient(options);
  const request = {
    params: {
      path: { space_id: spaceID, admission_id: admissionID },
      header: {
        "X-CSRF-Token": csrfToken,
        "X-TutorHub-Expected-Tenant-ID": tenantID,
      },
    },
    body: input,
    headers: { Accept: "application/json" },
    signal: options.signal,
  } as const;
  const result =
    action === "admit"
      ? await client.POST(
          "/api/v1/media/spaces/{space_id}/admissions/{admission_id}/admit",
          request,
        )
      : action === "deny"
        ? await client.POST(
            "/api/v1/media/spaces/{space_id}/admissions/{admission_id}/deny",
            request,
          )
        : await client.POST(
            "/api/v1/media/spaces/{space_id}/admissions/{admission_id}/restore",
            request,
          );
  return requireData<MediaAdmission>(
    result.data as MediaAdmission | undefined,
    result.error,
    result.response,
  );
}

export async function listMediaSpaceMembers(
  tenantID: string,
  spaceID: string,
  expectedSpaceVersion: number,
  options: APIRequestOptions = {},
): Promise<MediaSpaceMemberList> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/media/spaces/{space_id}/members",
    {
      params: {
        path: { space_id: spaceID },
        query: { expected_space_version: expectedSpaceVersion, limit: 50 },
        header: { "X-TutorHub-Expected-Tenant-ID": tenantID },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaSpaceMemberList>(
    data as MediaSpaceMemberList | undefined,
    error,
    response,
  );
}

export async function inviteMediaSpaceMember(
  tenantID: string,
  spaceID: string,
  input: MediaSpaceMemberInviteRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpaceMember> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/members",
    {
      params: {
        path: { space_id: spaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaSpaceMember>(
    data as MediaSpaceMember | undefined,
    error,
    response,
  );
}

export async function mutateMediaSpaceMember(
  action: "revoke" | "restore",
  tenantID: string,
  spaceID: string,
  userID: string,
  input: MediaSpaceMemberMutationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpaceMember> {
  requireTenantScope(tenantID);
  const client = createTutorHubClient(options);
  const request = {
    params: {
      path: { space_id: spaceID, user_id: userID },
      header: {
        "X-CSRF-Token": csrfToken,
        "X-TutorHub-Expected-Tenant-ID": tenantID,
      },
    },
    body: input,
    headers: { Accept: "application/json" },
    signal: options.signal,
  } as const;
  const result =
    action === "revoke"
      ? await client.POST(
          "/api/v1/media/spaces/{space_id}/members/{user_id}/revoke",
          request,
        )
      : await client.POST(
          "/api/v1/media/spaces/{space_id}/members/{user_id}/restore",
          request,
        );
  return requireData<MediaSpaceMember>(
    result.data as MediaSpaceMember | undefined,
    result.error,
    result.response,
  );
}

export async function startMediaSpace(
  tenantID: string,
  spaceID: string,
  input: MediaSpaceTransitionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpace> {
  return transitionMediaSpace(
    "start",
    tenantID,
    spaceID,
    input,
    csrfToken,
    options,
  );
}

export async function endMediaSpace(
  tenantID: string,
  spaceID: string,
  input: MediaSpaceTransitionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpace> {
  return transitionMediaSpace(
    "end",
    tenantID,
    spaceID,
    input,
    csrfToken,
    options,
  );
}

export async function cancelMediaSpace(
  tenantID: string,
  spaceID: string,
  input: MediaSpaceTransitionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpace> {
  return transitionMediaSpace(
    "cancel",
    tenantID,
    spaceID,
    input,
    csrfToken,
    options,
  );
}

export async function recoverMediaSpace(
  tenantID: string,
  spaceID: string,
  input: RecoverMediaSpaceRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaSpace> {
  requireTenantScope(tenantID);
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/media/spaces/{space_id}/recover",
    {
      params: {
        path: { space_id: spaceID },
        header: {
          "X-CSRF-Token": csrfToken,
          "X-TutorHub-Expected-Tenant-ID": tenantID,
        },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<MediaSpace>(
    data as MediaSpace | undefined,
    error,
    response,
  );
}

async function transitionMediaSpace(
  transition: "start" | "end" | "cancel",
  tenantID: string,
  spaceID: string,
  input: MediaSpaceTransitionRequest,
  csrfToken: string,
  options: APIRequestOptions,
): Promise<MediaSpace> {
  requireTenantScope(tenantID);
  const client = createTutorHubClient(options);
  const request = {
    params: {
      path: { space_id: spaceID },
      header: {
        "X-CSRF-Token": csrfToken,
        "X-TutorHub-Expected-Tenant-ID": tenantID,
      },
    },
    body: input,
    headers: { Accept: "application/json" },
    signal: options.signal,
  } as const;
  const result =
    transition === "start"
      ? await client.POST("/api/v1/media/spaces/{space_id}/start", request)
      : transition === "end"
        ? await client.POST("/api/v1/media/spaces/{space_id}/end", request)
        : await client.POST("/api/v1/media/spaces/{space_id}/cancel", request);
  return requireData<MediaSpace>(
    result.data as MediaSpace | undefined,
    result.error,
    result.response,
  );
}

export async function resolvePublicAvailabilityPoll(
  input: ResolvePublicAvailabilityPollRequest,
  options: APIRequestOptions = {},
): Promise<PublicAvailabilityPollExchange> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/resolve",
    {
      params: {
        header: {
          Origin: resolvePublicRequestOrigin(options.baseUrl ?? "/api"),
        },
      },
      body: input,
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
      referrerPolicy: "no-referrer",
      signal: options.signal,
    },
  );

  return requireData<PublicAvailabilityPollExchange>(
    data as PublicAvailabilityPollExchange | undefined,
    error,
    response,
  );
}

export async function respondPublicAvailabilityPoll(
  input: RespondPublicAvailabilityPollRequest,
  options: APIRequestOptions = {},
): Promise<PublicAvailabilityPollMutationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/calendar/availability-polls/respond",
    {
      params: {
        header: {
          Origin: resolvePublicRequestOrigin(options.baseUrl ?? "/api"),
        },
      },
      body: input,
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
      referrerPolicy: "no-referrer",
      signal: options.signal,
    },
  );

  return requireData<PublicAvailabilityPollMutationResponse>(
    data as PublicAvailabilityPollMutationResponse | undefined,
    error,
    response,
  );
}

export async function createClassSession(
  classID: string,
  input: CreateClassSessionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassSession> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/sessions",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassSession>(
    data as ClassSession | undefined,
    error,
    response,
  );
}

export async function updateClassSession(
  classID: string,
  sessionID: string,
  input: UpdateClassSessionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassSession> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/classes/{class_id}/sessions/{session_id}",
    {
      params: {
        path: { class_id: classID, session_id: sessionID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassSession>(
    data as ClassSession | undefined,
    error,
    response,
  );
}

export async function cancelClassSession(
  classID: string,
  sessionID: string,
  input: CancelClassSessionRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassSession> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/sessions/{session_id}/cancel",
    {
      params: {
        path: { class_id: classID, session_id: sessionID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassSession>(
    data as ClassSession | undefined,
    error,
    response,
  );
}

export async function createClassSessionSeries(
  classID: string,
  input: CreateClassSessionSeriesRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassSessionSeries> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/session-series",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<ClassSessionSeries>(
    data as ClassSessionSeries | undefined,
    error,
    response,
  );
}

export async function getClassSessionSeries(
  classID: string,
  seriesID: string,
  options: APIRequestOptions = {},
): Promise<ClassSessionSeries> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/session-series/{series_id}",
    {
      params: { path: { class_id: classID, series_id: seriesID } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<ClassSessionSeries>(
    data as ClassSessionSeries | undefined,
    error,
    response,
  );
}

export async function previewClassSessionSeriesMutation(
  classID: string,
  seriesID: string,
  input: ClassSessionOccurrenceMutationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassSessionSeriesScopePreview> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/session-series/{series_id}/preview",
    {
      params: {
        path: { class_id: classID, series_id: seriesID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<ClassSessionSeriesScopePreview>(
    data as ClassSessionSeriesScopePreview | undefined,
    error,
    response,
  );
}

export async function updateClassSessionSeriesOccurrence(
  classID: string,
  seriesID: string,
  input: ClassSessionOccurrenceMutationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassSessionSeriesMutationResponse> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/classes/{class_id}/session-series/{series_id}/occurrence",
    {
      params: {
        path: { class_id: classID, series_id: seriesID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<ClassSessionSeriesMutationResponse>(
    data as ClassSessionSeriesMutationResponse | undefined,
    error,
    response,
  );
}

export async function cancelClassSessionSeriesOccurrence(
  classID: string,
  seriesID: string,
  input: ClassSessionOccurrenceMutationRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassSessionSeriesMutationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/session-series/{series_id}/occurrence/cancel",
    {
      params: {
        path: { class_id: classID, series_id: seriesID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );
  return requireData<ClassSessionSeriesMutationResponse>(
    data as ClassSessionSeriesMutationResponse | undefined,
    error,
    response,
  );
}

export async function createClassEnrollment(
  classID: string,
  input: CreateClassEnrollmentRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassEnrollment> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/enrollments",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassEnrollment>(
    data as ClassEnrollment | undefined,
    error,
    response,
  );
}

export async function suspendClassEnrollment(
  classID: string,
  userID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassEnrollment> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/enrollments/{user_id}/suspend",
    {
      params: {
        path: { class_id: classID, user_id: userID },
        header: { "X-CSRF-Token": csrfToken },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassEnrollment>(
    data as ClassEnrollment | undefined,
    error,
    response,
  );
}

export async function removeClassEnrollment(
  classID: string,
  userID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassEnrollment> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/enrollments/{user_id}/remove",
    {
      params: {
        path: { class_id: classID, user_id: userID },
        header: { "X-CSRF-Token": csrfToken },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassEnrollment>(
    data as ClassEnrollment | undefined,
    error,
    response,
  );
}

export async function listClassRoster(
  classID: string,
  input: ListClassRosterInput = {},
  options: APIRequestOptions = {},
): Promise<ClassRosterPage> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/roster",
    {
      params: { path: { class_id: classID }, query: input },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassRosterPage>(
    data as ClassRosterPage | undefined,
    error,
    response,
  );
}

export async function updateClassRosterRole(
  classID: string,
  userID: string,
  input: UpdateClassRosterRoleRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassRosterMutationResponse> {
  const { data, error, response } = await createTutorHubClient(options).PATCH(
    "/api/v1/classes/{class_id}/roster/{user_id}",
    {
      params: {
        path: { class_id: classID, user_id: userID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassRosterMutationResponse>(
    data as ClassRosterMutationResponse | undefined,
    error,
    response,
  );
}

export async function bulkMutateClassRoster(
  classID: string,
  input: ClassRosterBulkRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassRosterBulkResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/roster/bulk",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassRosterBulkResponse>(
    data as ClassRosterBulkResponse | undefined,
    error,
    response,
  );
}

export async function listClassInviteCodes(
  classID: string,
  options: APIRequestOptions = {},
): Promise<ClassInviteCodeListResponse> {
  const { data, error, response } = await createTutorHubClient(options).GET(
    "/api/v1/classes/{class_id}/invite-codes",
    {
      params: { path: { class_id: classID } },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassInviteCodeListResponse>(
    data as ClassInviteCodeListResponse | undefined,
    error,
    response,
  );
}

export async function createClassInviteCode(
  classID: string,
  input: CreateClassInviteCodeRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<CreateClassInviteCodeResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/invite-codes",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<CreateClassInviteCodeResponse>(
    data as CreateClassInviteCodeResponse | undefined,
    error,
    response,
  );
}

export async function revokeClassInviteCode(
  classID: string,
  codeID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassInviteCode> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/invite-codes/{code_id}/revoke",
    {
      params: {
        path: { class_id: classID, code_id: codeID },
        header: { "X-CSRF-Token": csrfToken },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassInviteCode>(
    data as ClassInviteCode | undefined,
    error,
    response,
  );
}

export async function joinClassInvitation(
  input: ClassInvitationTokenRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<JoinClassInvitationResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/class-invitations/join",
    {
      params: { header: { "X-CSRF-Token": csrfToken } },
      body: input,
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<JoinClassInvitationResponse>(
    data as JoinClassInvitationResponse | undefined,
    error,
    response,
  );
}

export async function leaveClass(
  classID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<ClassEnrollment> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/leave",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<ClassEnrollment>(
    data as ClassEnrollment | undefined,
    error,
    response,
  );
}

export async function issueClassMediaToken(
  classID: string,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<MediaTokenResponse> {
  const { data, error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/media-token",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      headers: { Accept: "application/json" },
      signal: options.signal,
    },
  );

  return requireData<MediaTokenResponse>(
    data as MediaTokenResponse | undefined,
    error,
    response,
  );
}

export async function recordClassMediaEvent(
  classID: string,
  input: MediaEventRequest,
  csrfToken: string,
  options: APIRequestOptions = {},
): Promise<void> {
  const { error, response } = await createTutorHubClient(options).POST(
    "/api/v1/classes/{class_id}/media-events",
    {
      params: {
        path: { class_id: classID },
        header: { "X-CSRF-Token": csrfToken },
      },
      body: input,
      signal: options.signal,
    },
  );

  if (!response.ok) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }
}

function requireData<T>(
  data: T | undefined,
  error: unknown,
  response: Response,
): T {
  if (!response.ok || data === undefined) {
    throw new APIRequestError(
      response.status,
      isProblem(error) ? error : undefined,
      retryAfterSeconds(response),
    );
  }

  return data;
}

function requireTenantScope(tenantID: string): void {
  if (tenantID.trim() === "") {
    throw new TypeError("An active tenant ID is required.");
  }
}

function retryAfterSeconds(response: Response): number | undefined {
  const value = response.headers.get("Retry-After")?.trim();
  if (value === undefined || !/^\d+$/.test(value)) {
    return undefined;
  }

  const seconds = Number(value);
  return Number.isSafeInteger(seconds) && seconds >= 1 ? seconds : undefined;
}

function isProblem(value: unknown): value is Problem {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.type === "string" &&
    typeof candidate.title === "string" &&
    typeof candidate.status === "number"
  );
}

function resolveBaseUrl(baseUrl: string): string {
  const normalizedBaseUrl = stripTrailingSlashes(baseUrl);

  try {
    return stripTrailingSlashes(new URL(normalizedBaseUrl).toString());
  } catch {
    const runtimeOrigin = globalThis.location?.origin;
    const origin =
      runtimeOrigin && runtimeOrigin !== "null"
        ? runtimeOrigin
        : "http://localhost";

    return stripTrailingSlashes(
      new URL(normalizedBaseUrl, `${origin}/`).toString(),
    );
  }
}

function resolvePublicRequestOrigin(baseUrl: string): string {
  const runtimeOrigin = globalThis.location?.origin;
  if (runtimeOrigin && runtimeOrigin !== "null") {
    return runtimeOrigin;
  }

  return new URL(resolveBaseUrl(baseUrl)).origin;
}

function createNormalizedFetch(
  baseUrl: string,
  fetchImplementation?: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  const execute =
    fetchImplementation ?? ((request: Request) => globalThis.fetch(request));

  return async (request: Request) => {
    const normalizedURL = normalizeOverlappingPath(
      new URL(request.url),
      baseUrl,
    );

    if (normalizedURL.toString() === request.url) {
      return execute(request);
    }

    return execute(await cloneRequestWithURL(request, normalizedURL));
  };
}

async function cloneRequestWithURL(
  request: Request,
  url: URL,
): Promise<Request> {
  const requestInit: RequestInit = {
    method: request.method,
    headers: request.headers,
    credentials: request.credentials,
    mode: request.mode,
    cache: request.cache,
    redirect: request.redirect,
    referrer: request.referrer,
    referrerPolicy: request.referrerPolicy,
    integrity: request.integrity,
    keepalive: request.keepalive,
    signal: request.signal,
  };

  if (
    request.body !== null &&
    request.method !== "GET" &&
    request.method !== "HEAD"
  ) {
    // Keep the rewritten request byte-identical without turning a bounded API
    // payload into a streamed upload, which Chromium rejects over HTTP/1.1.
    requestInit.body = await request.clone().arrayBuffer();
  }

  return new Request(url, requestInit);
}

function normalizeOverlappingPath(requestURL: URL, baseUrl: string): URL {
  const baseURL = new URL(baseUrl);
  if (requestURL.origin !== baseURL.origin) {
    return requestURL;
  }

  const baseSegments = splitPathSegments(baseURL.pathname);
  if (baseSegments.length === 0) {
    return requestURL;
  }

  const requestSegments = splitPathSegments(requestURL.pathname);
  const baseIsPrefix = baseSegments.every(
    (segment, index) => requestSegments[index] === segment,
  );
  if (!baseIsPrefix) {
    return requestURL;
  }

  const remainder = requestSegments.slice(baseSegments.length);
  const maximumOverlap = Math.min(baseSegments.length, remainder.length);
  let overlap = 0;

  for (let length = maximumOverlap; length > 0; length -= 1) {
    const baseSuffix = baseSegments.slice(baseSegments.length - length);
    const requestPrefix = remainder.slice(0, length);
    if (
      baseSuffix.every((segment, index) => segment === requestPrefix[index])
    ) {
      overlap = length;
      break;
    }
  }

  if (overlap === 0) {
    return requestURL;
  }

  const normalizedURL = new URL(requestURL);
  normalizedURL.pathname = `/${[
    ...baseSegments,
    ...remainder.slice(overlap),
  ].join("/")}`;
  return normalizedURL;
}

function splitPathSegments(pathname: string): string[] {
  return pathname.split("/").filter(Boolean);
}

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }

  return value.slice(0, end);
}
