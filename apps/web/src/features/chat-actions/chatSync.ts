import type { InfiniteData } from "@tanstack/react-query";
import type {
  ConversationChangesPage,
  Message,
  MessageAuthor,
  MessageContentKind,
  MessageContextWindow,
  MessagePage,
  MessageReactionKey,
  MessageReplyReference,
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
  // MSG-SYNC-04: an original the viewer deleted for themselves stays hidden.
  if (item.reply_to.state === "hidden") return item;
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
  /** MSG-SYNC-04: messages this viewer deleted for themselves here. */
  hidden: ReadonlySet<string> = new Set(),
): InfiniteData<MessagePage> {
  if (data.pages.length === 0) return data;
  const byID = new Map(
    changes.items
      .filter((item) => !hidden.has(item.id))
      .map((item) => [item.id, item]),
  );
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
  const fresh = [...byID.values()]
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
          // MSG-SYNC-04: the viewer's private marks position moves with it.
          ...(changes.marks_cursor
            ? { marks_cursor: changes.marks_cursor }
            : {}),
        }
      : {}),
    ...(unread ?? {}),
  }));
  // MSG-SYNC-05B: a non-idle delta carries the author's unseen-reaction
  // indicator; it lives on the newest page like the server's MessagePage.
  const unseen = changeUnseenReactions(changes);
  const first = pages[0];
  if (unseen && first) {
    pages = [withUnseenReactions(first, unseen), ...pages.slice(1)];
  }
  return { ...data, pages };
}

/* ---------- MSG-SYNC-05B/05C: "someone reacted to your message" ---------- */

/** The author's unseen-reaction indicator a projection may carry. */
export interface UnseenReactionFields {
  readonly unseen_reaction_count?: number;
  readonly unseen_reaction_message_id?: string;
  /** MSG-SYNC-05C: the newest unseen reaction (Zalo's list line). */
  readonly unseen_reaction_key?: MessageReactionKey;
  /** MSG-SYNC-05C: who sent it, while still an active member. */
  readonly unseen_reaction_actor?: MessageAuthor;
}

/** The indicator as one value: count, newest message, reaction, reactor. */
export interface UnseenReactionsState {
  readonly count: number;
  readonly messageID?: string;
  readonly key?: MessageReactionKey;
  readonly actor?: MessageAuthor;
}

/**
 * The indicator a projection reports, or null when it reports none (an
 * idle `/changes` page, or a server without MSG-SYNC-05A). The message,
 * reaction and reactor only travel while something is unseen.
 */
export function readUnseenReactions(
  value: UnseenReactionFields | undefined,
): UnseenReactionsState | null {
  const count = value?.unseen_reaction_count;
  if (value === undefined || count === undefined) return null;
  if (count <= 0) return { count: 0 };
  return {
    count,
    ...(value.unseen_reaction_message_id
      ? { messageID: value.unseen_reaction_message_id }
      : {}),
    ...(value.unseen_reaction_key ? { key: value.unseen_reaction_key } : {}),
    ...(value.unseen_reaction_actor
      ? { actor: value.unseen_reaction_actor }
      : {}),
  };
}

/** The indicator a `/changes` page reports (see readUnseenReactions). */
export function changeUnseenReactions(
  changes: UnseenReactionFields & { readonly unread_count?: number },
): UnseenReactionsState | null {
  return readUnseenReactions(changes);
}

/**
 * MSG-SYNC-05C: one string per distinct unseen state, so a thread
 * acknowledges each wave of reactions exactly once.
 */
export function unseenReactionsSignature(
  state: UnseenReactionsState | null,
): string | null {
  if (!state || state.count <= 0) return null;
  return [
    state.count,
    state.messageID ?? "",
    state.key ?? "",
    state.actor?.user_id ?? "",
  ].join("|");
}

/**
 * Sets the indicator on a conversation or message page; the newest message,
 * reaction and reactor are dropped when nothing is unseen. Returns the same
 * object when nothing changes, so caches keep their identity.
 */
export function withUnseenReactions<T extends UnseenReactionFields>(
  value: T,
  next: UnseenReactionsState,
): T {
  const count = Math.max(0, next.count);
  const id = count > 0 ? next.messageID : undefined;
  const key = count > 0 ? next.key : undefined;
  const actor = count > 0 ? next.actor : undefined;
  if (
    value.unseen_reaction_count === count &&
    value.unseen_reaction_message_id === id &&
    value.unseen_reaction_key === key &&
    value.unseen_reaction_actor?.user_id === actor?.user_id &&
    value.unseen_reaction_actor?.display_name === actor?.display_name
  ) {
    return value;
  }
  const {
    unseen_reaction_actor: _actor,
    unseen_reaction_key: _key,
    unseen_reaction_message_id: _id,
    ...rest
  } = value;
  void _actor;
  void _key;
  void _id;
  return {
    ...rest,
    unseen_reaction_count: count,
    ...(id ? { unseen_reaction_message_id: id } : {}),
    ...(key ? { unseen_reaction_key: key } : {}),
    ...(actor ? { unseen_reaction_actor: actor } : {}),
  } as T;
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

/* ---------- MSG-SYNC-04: the viewer's own stars and "delete for me" ---------- */

/**
 * The reply projection the server would give an original at read time: an
 * active original carries its current author, kind and excerpt; a recalled
 * or moderated one only its state.
 */
export function replyReferenceFor(original: Message): MessageReplyReference {
  if (original.state === "deleted") {
    return {
      message_id: original.id,
      state: original.deletion_kind === "moderated" ? "moderated" : "recalled",
    };
  }
  const kind: MessageContentKind = original.poll
    ? "poll"
    : original.embed
      ? original.embed.kind
      : !original.content.trim() && (original.attachments?.length ?? 0) > 0
        ? "attachment"
        : "text";
  return {
    attachment_count: original.attachments?.length ?? 0,
    author: original.author,
    excerpt: [...(original.poll?.question ?? original.content)]
      .slice(0, REPLY_EXCERPT_CHARACTERS)
      .join(""),
    kind,
    message_id: original.id,
    state: "active",
  };
}

/** Sets (an ISO time) or clears (null) the viewer's star on an active message. */
export function projectViewerStar(
  item: Message,
  starredAt: string | null,
): Message {
  if (item.state !== "active") return item;
  const { viewer_marks: previous, ...rest } = item;
  if (starredAt === null) return previous ? rest : item;
  if (previous?.starred_at === starredAt) return item;
  return { ...rest, viewer_marks: { starred: true, starred_at: starredAt } };
}

/** A reply quoting a message the viewer deleted for themselves shows only that. */
function hideReplyTo(item: Message, ids: ReadonlySet<string>): Message {
  if (
    item.state !== "active" ||
    !item.reply_to ||
    !ids.has(item.reply_to.message_id) ||
    item.reply_to.state === "hidden"
  ) {
    return item;
  }
  return {
    ...item,
    reply_to: { message_id: item.reply_to.message_id, state: "hidden" },
  };
}

/** A reply whose original came back gets the original's projection again. */
function unhideReplyTo(
  item: Message,
  originals: ReadonlyMap<string, Message>,
): Message {
  if (item.state !== "active" || item.reply_to?.state !== "hidden") return item;
  const original = originals.get(item.reply_to.message_id);
  return original ? { ...item, reply_to: replyReferenceFor(original) } : item;
}

/**
 * Removes messages the viewer deleted for themselves from the loaded pages
 * and re-projects the replies quoting them; returns what was removed so an
 * Undo can put it back without reloading the thread.
 */
export function hideMessagesInPages(
  data: InfiniteData<MessagePage>,
  ids: ReadonlySet<string>,
): { data: InfiniteData<MessagePage>; removed: Message[] } {
  const removed: Message[] = [];
  const pages = data.pages.map((page) => ({
    ...page,
    items: page.items.flatMap((item) => {
      if (ids.has(item.id)) {
        removed.push(item);
        return [];
      }
      return [hideReplyTo(item, ids)];
    }),
  }));
  return { data: { ...data, pages }, removed };
}

/** The same for a deep-history context window. */
export function hideMessagesInWindow(
  window: MessageContextWindow,
  ids: ReadonlySet<string>,
): MessageContextWindow {
  return {
    ...window,
    items: window.items.flatMap((item) =>
      ids.has(item.id) ? [] : [hideReplyTo(item, ids)],
    ),
  };
}

function insertBySequence(
  items: readonly Message[],
  message: Message,
): Message[] {
  const next = [...items];
  const index = next.findIndex((item) => item.sequence < message.sequence);
  next.splice(index < 0 ? next.length : index, 0, message);
  return next;
}

/**
 * Undo of "delete for me": puts messages back at their sequence in the
 * loaded newest-first pages (newer than everything goes to the first page;
 * older than the oldest loaded page while more history exists is left to
 * that later page load) and restores the replies quoting them. Messages
 * already listed are left alone.
 */
export function restoreMessagesInPages(
  data: InfiniteData<MessagePage>,
  messages: readonly Message[],
): InfiniteData<MessagePage> {
  if (data.pages.length === 0 || messages.length === 0) return data;
  const listed = new Set(
    data.pages.flatMap((page) => page.items.map((item) => item.id)),
  );
  const originals = new Map(messages.map((item) => [item.id, item]));
  const pages = data.pages.map((page) => ({
    ...page,
    items: page.items.map((item) => unhideReplyTo(item, originals)),
  }));
  const last = pages.length - 1;
  for (const message of messages) {
    if (listed.has(message.id)) continue;
    let target = pages.findIndex((page) =>
      page.items.some((item) => item.sequence < message.sequence),
    );
    if (target < 0) {
      // Older than everything loaded: only the last page may take it, and
      // only when no older history remains to be loaded.
      if (pages[last]?.next_cursor) continue;
      target = last;
    }
    const page = pages[target];
    if (!page) continue;
    pages[target] = { ...page, items: insertBySequence(page.items, message) };
  }
  return { ...data, pages };
}

/** Undo inside a context window: only messages within its range return. */
export function restoreMessagesInWindow(
  window: MessageContextWindow,
  messages: readonly Message[],
): MessageContextWindow {
  if (window.items.length === 0 || messages.length === 0) return window;
  const sequences = window.items.map((item) => item.sequence);
  const newest = Math.max(...sequences);
  const oldest = Math.min(...sequences);
  const listed = new Set(window.items.map((item) => item.id));
  const originals = new Map(messages.map((item) => [item.id, item]));
  let items = window.items.map((item) => unhideReplyTo(item, originals));
  for (const message of messages) {
    if (
      listed.has(message.id) ||
      message.sequence > newest ||
      message.sequence < oldest
    ) {
      continue;
    }
    items = insertBySequence(items, message);
  }
  return { ...window, items };
}
