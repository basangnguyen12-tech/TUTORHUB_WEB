import type { InfiniteData } from "@tanstack/react-query";
import type {
  ConversationChangesPage,
  Message,
  MessageContextWindow,
  MessagePage,
} from "@tutorhub/api-client";

/**
 * MSG-SYNC-01 (ADR-0048 v2 §2): pure helpers behind the delta poller, the
 * 24-hour recall rule and the deep-history context view.
 */

/** Regular members recall their own messages within 24 hours (D1). */
export const RECALL_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Foreground cadence: 4 s while active, then 8 s, then 15 s when idle. */
export const CHAT_SYNC_ACTIVE_MS = 4_000;
export const CHAT_SYNC_WARM_MS = 8_000;
export const CHAT_SYNC_IDLE_MS = 15_000;
/** "Active" means a change or an interaction within the last 2 minutes. */
export const CHAT_SYNC_ACTIVE_WINDOW_MS = 2 * 60 * 1000;
export const CHAT_SYNC_WARM_WINDOW_MS = 5 * 60 * 1000;

/** The next poll delay, never faster than the server's poll_after_ms. */
export function chatSyncDelay(
  lastActivityAt: number,
  now: number,
  pollAfterMs = 0,
): number {
  const quiet = Math.max(0, now - lastActivityAt);
  const adaptive =
    quiet < CHAT_SYNC_ACTIVE_WINDOW_MS
      ? CHAT_SYNC_ACTIVE_MS
      : quiet < CHAT_SYNC_WARM_WINDOW_MS
        ? CHAT_SYNC_WARM_MS
        : CHAT_SYNC_IDLE_MS;
  return Math.max(adaptive, pollAfterMs);
}

/**
 * Who may recall or remove a message, mirroring the server: authors within
 * 24 hours (moderators without a limit) and moderators for anyone else's.
 */
export function messageRemovalKind(input: {
  canModerate: boolean;
  canPost: boolean;
  createdAt: string;
  now: number;
  own: boolean;
}): "recall" | "remove" | null {
  if (input.own) {
    if (!input.canPost) return null;
    if (input.canModerate) return "recall";
    const created = Date.parse(input.createdAt);
    return Number.isFinite(created) && input.now - created <= RECALL_WINDOW_MS
      ? "recall"
      : null;
  }
  return input.canModerate ? "remove" : null;
}

/** The server's reply excerpt is the first 240 characters of the markup. */
const REPLY_EXCERPT_CHARACTERS = 240;

/**
 * A delta carries the changed original, not the replies quoting it (their
 * change_seq does not move), so loaded replies are re-projected here the
 * way the server would at read time: a recalled or moderated original
 * keeps only its state (zero characters of content or author), an edited
 * one its current author and excerpt.
 */
export function reprojectReply(
  item: Message,
  changed: ReadonlyMap<string, Message>,
): Message {
  if (item.state !== "active" || !item.reply_to) return item;
  const original = changed.get(item.reply_to.message_id);
  if (!original) return item;
  if (original.state === "deleted") {
    return {
      ...item,
      reply_to: {
        message_id: original.id,
        state:
          original.deletion_kind === "moderated" ? "moderated" : "recalled",
      },
    };
  }
  if (item.reply_to.state !== "active") return item;
  return {
    ...item,
    reply_to: {
      ...item.reply_to,
      author: original.author,
      excerpt: [...original.content]
        .slice(0, REPLY_EXCERPT_CHARACTERS)
        .join(""),
    },
  };
}

function newestSequence(data: InfiniteData<MessagePage>): number {
  let newest = 0;
  for (const page of data.pages) {
    for (const item of page.items) newest = Math.max(newest, item.sequence);
  }
  return newest;
}

/**
 * Upserts a delta into the loaded newest-first pages: known messages are
 * replaced in place, messages newer than the newest loaded one are prepended
 * to the first page, and anything inside or below the loaded window that is
 * not loaded is left to the next page load. The watermark and, when the
 * delta carries it, the viewer's unread state move to the first page.
 */
export function mergeConversationChanges(
  data: InfiniteData<MessagePage>,
  changes: ConversationChangesPage,
): InfiniteData<MessagePage> {
  if (data.pages.length === 0) return data;
  const byID = new Map(changes.items.map((item) => [item.id, item]));
  const newest = newestSequence(data);
  const known = new Set<string>();
  let pages = data.pages.map((page) => ({
    ...page,
    items: page.items.map((item) => {
      const changed = byID.get(item.id);
      if (!changed) return reprojectReply(item, byID);
      known.add(item.id);
      return changed;
    }),
  }));
  const fresh = changes.items
    .filter((item) => !known.has(item.id) && item.sequence > newest)
    .sort((left, right) => right.sequence - left.sequence);
  const unread =
    changes.unread_count !== undefined
      ? {
          read_state: changes.read_state ?? null,
          unread_count: changes.unread_count,
          unread_count_capped: changes.unread_count_capped ?? false,
        }
      : null;
  pages = pages.map((page, index) => ({
    ...page,
    ...(index === 0
      ? {
          activity_seq: Math.max(page.activity_seq ?? 0, changes.activity_seq),
          items: [...fresh, ...page.items],
        }
      : {}),
    ...(unread ?? {}),
  }));
  return { ...data, pages };
}

/** Replaces messages of a context window that a delta changed. */
export function mergeContextWindowChanges(
  window: MessageContextWindow,
  items: readonly Message[],
): MessageContextWindow {
  const byID = new Map(items.map((item) => [item.id, item]));
  let changed = false;
  const next = window.items.map((item) => {
    const updated = byID.get(item.id) ?? reprojectReply(item, byID);
    if (updated === item) return item;
    changed = true;
    return updated;
  });
  return changed ? { ...window, items: next } : window;
}

/** Replaces one message wherever a context window holds it. */
export function upsertContextWindowMessage(
  window: MessageContextWindow,
  message: Message,
): MessageContextWindow {
  return mergeContextWindowChanges(window, [message]);
}
