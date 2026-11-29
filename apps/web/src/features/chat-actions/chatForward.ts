import {
  APIRequestError,
  type ActiveMessage,
  type Conversation,
  type MessageAttachment,
  type SendMessageRequest,
} from "@tutorhub/api-client";
import { foldSearchText } from "../../app/conversationPreferences";
import { parseChatPoll } from "./chatPoll";

/**
 * MSG-FORWARD-01: what a forward sends. A copy of the message body (without
 * the quote of a reply), its attachments, or its shareable card.
 */
export interface ChatForwardPayload {
  attachments: readonly MessageAttachment[];
  content: string;
  embed?: NonNullable<SendMessageRequest["embed"]>;
}

/**
 * Builds the forward payload, or null when nothing in the message can be
 * forwarded. An instant class is an invitation tied to the conversation it
 * was shared in (its readers become space members), so it is never copied.
 * MSG-SYNC-03 (D6): neither is a poll — a server poll belongs to its
 * conversation's members, and a historical `::: poll` text would arrive as
 * a dead copy. An unavailable sticker or contact has nothing left to share.
 */
export function chatForwardPayload(
  message: ActiveMessage,
  body: string,
): ChatForwardPayload | null {
  if (message.poll || parseChatPoll(message.content) || parseChatPoll(body)) {
    return null;
  }
  const embed = message.embed;
  if (embed) {
    if (embed.kind === "sticker" && embed.available && embed.sticker_id) {
      return {
        attachments: [],
        content: "",
        embed: { kind: "sticker", sticker_id: embed.sticker_id },
      };
    }
    if (embed.kind === "contact_card" && embed.available && embed.user_id) {
      return {
        attachments: [],
        content: "",
        embed: { kind: "contact_card", user_id: embed.user_id },
      };
    }
    return null;
  }
  const attachments = message.attachments ?? [];
  const content = body.trim() ? body : "";
  if (!content && attachments.length === 0) return null;
  return { attachments, content };
}

export interface ChatForwardTarget {
  /** Why this conversation cannot take the forward, when it cannot. */
  blocked: "attachments" | null;
  conversation: Conversation;
}

/**
 * Conversations the viewer may post in, newest first and matching the
 * search. Files need the target's upload permission; without it the row is
 * listed but blocked, so the viewer sees why it cannot be picked.
 */
export function chatForwardTargets(
  conversations: readonly Conversation[],
  payload: ChatForwardPayload,
  query: string,
): ChatForwardTarget[] {
  const folded = foldSearchText(query);
  const seen = new Set<string>();
  const targets: ChatForwardTarget[] = [];
  for (const conversation of conversations) {
    if (seen.has(conversation.id)) continue;
    seen.add(conversation.id);
    if (conversation.viewer_access.can_post_messages !== true) continue;
    if (folded && !foldSearchText(conversation.title).includes(folded)) {
      continue;
    }
    targets.push({
      blocked:
        payload.attachments.length > 0 &&
        conversation.viewer_access.can_upload_attachments !== true
          ? "attachments"
          : null,
      conversation,
    });
  }
  return targets;
}

export type ChatForwardErrorKey =
  | "chatActions.forwardErrorFeatureOff"
  | "chatActions.forwardErrorForbidden"
  | "chatActions.forwardErrorGeneric"
  | "chatActions.forwardErrorRateLimited"
  | "chatActions.forwardErrorUnavailable";

export function chatForwardErrorKey(error: unknown): ChatForwardErrorKey {
  if (error instanceof APIRequestError) {
    const code = error.problem?.code;
    // Feature controls answer 403 feature_disabled; check the code first.
    if (code === "feature_disabled" || error.status === 503) {
      return "chatActions.forwardErrorFeatureOff";
    }
    if (
      code === "message_embed_unavailable" ||
      error.status === 404 ||
      error.status === 409
    ) {
      return "chatActions.forwardErrorUnavailable";
    }
    if (error.status === 403) return "chatActions.forwardErrorForbidden";
    if (error.status === 429) return "chatActions.forwardErrorRateLimited";
  }
  return "chatActions.forwardErrorGeneric";
}
