import {
  APIRequestError,
  type ActiveMessage,
  type Conversation,
  type MessageAttachment,
  type SendMessageRequest,
} from "@tutorhub/api-client";
import { conversationSearchText } from "../../app/conversationNickname";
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

/* ---------- MSG-SYNC-05B (ADR-0048 v2 §6): multi-message forward ---------- */

/** At most 20 messages go in one forward (Zalo/Telegram-style batch). */
export const CHAT_FORWARD_MAX_MESSAGES = 20;
/** The optional note sent after the batch. */
export const CHAT_FORWARD_NOTE_MAX = 500;

/** One message of a forward, with what the dialog previews for it. */
export interface ChatForwardItem {
  readonly id: string;
  readonly authorName: string;
  /** One-line plain-text preview. */
  readonly excerpt: string;
  readonly payload: ChatForwardPayload;
}

/** A selected message the forward may take. */
export interface ChatForwardCandidate {
  readonly authorName: string;
  /** The message body without the quote of a reply. */
  readonly body: string;
  readonly excerpt: string;
  readonly message: ActiveMessage;
}

export interface ChatForwardSelection {
  readonly items: readonly ChatForwardItem[];
  /** Selected messages that cannot be forwarded (polls, instant classes…). */
  readonly skippedCount: number;
  /** More than CHAT_FORWARD_MAX_MESSAGES forwardable messages. */
  readonly overLimit: boolean;
}

/**
 * What a multi-select forward sends: the forwardable messages oldest first
 * (sequence ASC), so the story reads in order where it lands. Polls, the
 * historical `::: poll`, instant classes and cards that are gone are
 * counted as skipped instead.
 */
export function buildChatForwardSelection(
  candidates: readonly ChatForwardCandidate[],
): ChatForwardSelection {
  const ordered = [...candidates].sort(
    (left, right) => left.message.sequence - right.message.sequence,
  );
  const items: ChatForwardItem[] = [];
  let skippedCount = 0;
  for (const candidate of ordered) {
    const payload = chatForwardPayload(candidate.message, candidate.body);
    if (!payload) {
      skippedCount += 1;
      continue;
    }
    items.push({
      authorName: candidate.authorName,
      excerpt: candidate.excerpt,
      id: candidate.message.id,
      payload,
    });
  }
  return {
    items,
    overLimit: items.length > CHAT_FORWARD_MAX_MESSAGES,
    skippedCount,
  };
}

export interface ChatForwardTarget {
  /** Why this conversation cannot take the forward, when it cannot. */
  blocked: "attachments" | null;
  conversation: Conversation;
}

function isSinglePayload(
  value: ChatForwardPayload | readonly ChatForwardPayload[],
): value is ChatForwardPayload {
  return !Array.isArray(value);
}

/**
 * Conversations the viewer may post in, newest first and matching the
 * search. Files need the target's upload permission; without it the row is
 * listed but blocked, so the viewer sees why it cannot be picked. With
 * several payloads (MSG-SYNC-05B), one file anywhere in the batch is enough
 * to block a conversation that takes no files.
 */
export function chatForwardTargets(
  conversations: readonly Conversation[],
  payloads: ChatForwardPayload | readonly ChatForwardPayload[],
  query: string,
): ChatForwardTarget[] {
  const batch = isSinglePayload(payloads) ? [payloads] : payloads;
  const hasFiles = batch.some((payload) => payload.attachments.length > 0);
  const folded = foldSearchText(query);
  const seen = new Set<string>();
  const targets: ChatForwardTarget[] = [];
  for (const conversation of conversations) {
    if (seen.has(conversation.id)) continue;
    seen.add(conversation.id);
    if (conversation.viewer_access.can_post_messages !== true) continue;
    if (
      folded &&
      !foldSearchText(conversationSearchText(conversation)).includes(folded)
    ) {
      continue;
    }
    targets.push({
      blocked:
        hasFiles && conversation.viewer_access.can_upload_attachments !== true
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
