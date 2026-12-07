import { APIRequestError, type Conversation } from "@tutorhub/api-client";
import type { TranslationKey } from "./i18n";

/**
 * MSG-NICKNAME-01: the private nickname ("Biệt danh") a viewer gives the
 * other member of a direct conversation. The server stores it per viewer and
 * returns it only to that viewer as `viewer_nickname`; `title` stays the
 * member's own name.
 */
export const NICKNAME_MAX_LENGTH = 40;

type NicknameSource = Pick<Conversation, "kind" | "title" | "viewer_nickname">;

/** The name to show for a conversation: the viewer's nickname, if any. */
export function conversationDisplayTitle(conversation: NicknameSource): string {
  return conversation.kind === "direct" && conversation.viewer_nickname
    ? conversation.viewer_nickname
    : conversation.title;
}

/** The member's own name, only when a nickname currently replaces it. */
export function conversationOriginalTitle(
  conversation: NicknameSource,
): string | null {
  return conversation.kind === "direct" && conversation.viewer_nickname
    ? conversation.title
    : null;
}

/** Text search matches both the nickname and the member's own name. */
export function conversationSearchText(conversation: NicknameSource): string {
  const nickname =
    conversation.kind === "direct" ? conversation.viewer_nickname : undefined;
  return nickname ? `${nickname} ${conversation.title}` : conversation.title;
}

/** Unicode code points, the unit the server limits (`maxLength` is not). */
export function nicknameLength(value: string): number {
  return Array.from(value.trim()).length;
}

/**
 * What saving `value` should send: `null` clears (blank, or the member's own
 * name), `undefined` means nothing changes, otherwise the trimmed nickname.
 */
export function nicknameChange(
  value: string,
  conversation: NicknameSource,
): string | null | undefined {
  const trimmed = value.trim();
  const next =
    trimmed === "" || trimmed === conversation.title ? null : trimmed;
  const current = conversation.viewer_nickname ?? null;
  return next === current ? undefined : next;
}

/** Problem codes the nickname dialog explains. */
export function nicknameErrorKey(error: unknown): TranslationKey {
  if (error instanceof APIRequestError) {
    const code = error.problem?.code;
    if (error.status === 429) return "conversationInfo.nicknameRateLimited";
    if (code === "feature_disabled" || error.status === 503) {
      return "conversations.cardErrorFeatureOff";
    }
    if (code === "conversation_nickname_direct_only") {
      return "conversationInfo.nicknameDirectOnly";
    }
    if (error.status === 400) return "conversationInfo.nicknameInvalid";
    if (error.status === 403) return "conversations.cardErrorForbidden";
    if (error.status === 404) return "conversationInfo.nicknameUnavailable";
  }
  return "conversationInfo.nicknameSaveFailed";
}
