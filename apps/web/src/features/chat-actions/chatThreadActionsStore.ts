import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  CHAT_THREAD_STATE_STORAGE_PREFIX,
  clearChatThreadStateStorage,
  registerPrivateSessionMemoryCleanup,
} from "../../app/session";
import { CHAT_POLL_MAX_OPTIONS } from "./chatPoll";
import {
  CHAT_REACTION_MAX_TAPS,
  isChatReactionKey,
  type ChatMessageReaction,
  type ChatReactionKey,
} from "./chatReactions";

export { CHAT_THREAD_STATE_STORAGE_PREFIX };

/**
 * MSG-ACTIONS-ZALO-01: per-(tenant, user, conversation) message interactions
 * that the Core API does not carry yet — the viewer's reactions, pinned,
 * starred and "deleted for me" messages, and poll votes. Only message IDs and
 * small enums are stored, never message content. The empty state is never
 * written, and sign-out clears every key (see `session.tsx`).
 *
 * Key: `tutorhub:chat-thread-state:v1:<tenant>:<user>:<conversation>`; the
 * prefix is owned by `session.tsx` so sign-out can clear it.
 */
const STORAGE_VERSION = "v1";

export const CHAT_THREAD_LIMITS = Object.freeze({
  hidden: 500,
  pinned: 200,
  pollVotes: 200,
  reactions: 500,
  starred: 500,
});

const idPattern = /^[A-Za-z0-9-]{1,64}$/;

export interface ChatThreadState {
  /** The viewer's own reactions per message (Zalo: every tap counts). */
  readonly reactions: Readonly<Record<string, ChatMessageReaction>>;
  /** Pinned message IDs, most recently pinned first. */
  readonly pinned: readonly string[];
  /** Starred message IDs, most recently starred first. */
  readonly starred: readonly string[];
  /** Messages the viewer deleted on their side only. */
  readonly hidden: readonly string[];
  /** The viewer's chosen option indexes per poll message. */
  readonly pollVotes: Readonly<Record<string, readonly number[]>>;
}

export const emptyChatThreadState: ChatThreadState = Object.freeze({
  hidden: Object.freeze([]) as readonly string[],
  pinned: Object.freeze([]) as readonly string[],
  pollVotes: Object.freeze({}),
  reactions: Object.freeze({}),
  starred: Object.freeze([]) as readonly string[],
});

export function isChatMessageID(value: unknown): value is string {
  return typeof value === "string" && idPattern.test(value);
}

export function chatThreadStateKey(
  tenantID: string,
  userID: string,
  conversationID: string,
) {
  return `${CHAT_THREAD_STATE_STORAGE_PREFIX}${STORAGE_VERSION}:${tenantID}:${userID}:${conversationID}`;
}

function idList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(isChatMessageID))].slice(0, limit);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanVotes(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  const votes = [
    ...new Set(
      value.filter(
        (item): item is number =>
          Number.isInteger(item) && item >= 0 && item < CHAT_POLL_MAX_OPTIONS,
      ),
    ),
  ].sort((left, right) => left - right);
  return votes.length > 0 ? votes : null;
}

/**
 * One message's stored reactions. Before MSG-REACT-ZALO-02 a message kept a
 * single reaction key; that reads back as one tap of it.
 */
function cleanReaction(value: unknown): ChatMessageReaction | null {
  if (isChatReactionKey(value)) return { counts: { [value]: 1 }, last: value };
  if (!isRecord(value) || !isRecord(value.counts)) return null;
  const counts: Partial<Record<ChatReactionKey, number>> = {};
  let total = 0;
  for (const [key, raw] of Object.entries(value.counts)) {
    if (!isChatReactionKey(key) || !Number.isInteger(raw)) continue;
    const count = Math.min(raw as number, CHAT_REACTION_MAX_TAPS - total);
    if (count <= 0) continue;
    counts[key] = count;
    total += count;
  }
  const kept = Object.keys(counts).filter(isChatReactionKey);
  if (kept.length === 0) return null;
  const last =
    isChatReactionKey(value.last) && value.last in counts
      ? value.last
      : (kept[0] as ChatReactionKey);
  return { counts, last };
}

/** Parses stored state defensively; anything malformed is dropped. */
export function parseChatThreadState(raw: string | null): ChatThreadState {
  if (!raw) return emptyChatThreadState;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return emptyChatThreadState;
  }
  if (!isRecord(value)) return emptyChatThreadState;
  const reactions: Record<string, ChatMessageReaction> = {};
  if (isRecord(value.reactions)) {
    for (const [id, raw] of Object.entries(value.reactions)) {
      if (Object.keys(reactions).length >= CHAT_THREAD_LIMITS.reactions) break;
      const reaction = cleanReaction(raw);
      if (isChatMessageID(id) && reaction) reactions[id] = reaction;
    }
  }
  const pollVotes: Record<string, number[]> = {};
  if (isRecord(value.pollVotes)) {
    for (const [id, votes] of Object.entries(value.pollVotes)) {
      if (Object.keys(pollVotes).length >= CHAT_THREAD_LIMITS.pollVotes) break;
      const clean = cleanVotes(votes);
      if (isChatMessageID(id) && clean) pollVotes[id] = clean;
    }
  }
  return {
    hidden: idList(value.hidden, CHAT_THREAD_LIMITS.hidden),
    pinned: idList(value.pinned, CHAT_THREAD_LIMITS.pinned),
    pollVotes,
    reactions,
    starred: idList(value.starred, CHAT_THREAD_LIMITS.starred),
  };
}

export function isEmptyChatThreadState(state: ChatThreadState) {
  return (
    state.hidden.length === 0 &&
    state.pinned.length === 0 &&
    state.starred.length === 0 &&
    Object.keys(state.reactions).length === 0 &&
    Object.keys(state.pollVotes).length === 0
  );
}

/* ---------- Pure reducers ---------- */

function front(list: readonly string[], id: string, limit: number) {
  return [id, ...list.filter((item) => item !== id)].slice(0, limit);
}

export function chatReactionTaps(reaction: ChatMessageReaction | undefined) {
  if (!reaction) return 0;
  return Object.values(reaction.counts).reduce(
    (sum, count) => sum + (count ?? 0),
    0,
  );
}

/**
 * Zalo: every tap adds one more of that reaction, and the last one sent is
 * what the quick button sends next. Taps past the cap are ignored.
 */
export function addChatReaction(
  state: ChatThreadState,
  messageID: string,
  key: ChatReactionKey,
): ChatThreadState {
  if (!isChatMessageID(messageID) || !isChatReactionKey(key)) return state;
  const current = state.reactions[messageID];
  if (
    !current &&
    Object.keys(state.reactions).length >= CHAT_THREAD_LIMITS.reactions
  ) {
    return state;
  }
  if (chatReactionTaps(current) >= CHAT_REACTION_MAX_TAPS) return state;
  return {
    ...state,
    reactions: {
      ...state.reactions,
      [messageID]: {
        counts: {
          ...current?.counts,
          [key]: (current?.counts[key] ?? 0) + 1,
        },
        last: key,
      },
    },
  };
}

/** Zalo's ✕ in the reaction bar: takes back every reaction of the viewer. */
export function clearChatReaction(
  state: ChatThreadState,
  messageID: string,
): ChatThreadState {
  if (!(messageID in state.reactions)) return state;
  const reactions = { ...state.reactions };
  delete reactions[messageID];
  return { ...state, reactions };
}

export function toggleChatPinned(
  state: ChatThreadState,
  messageID: string,
): ChatThreadState {
  if (!isChatMessageID(messageID)) return state;
  return {
    ...state,
    pinned: state.pinned.includes(messageID)
      ? state.pinned.filter((id) => id !== messageID)
      : front(state.pinned, messageID, CHAT_THREAD_LIMITS.pinned),
  };
}

export function setChatPinned(
  state: ChatThreadState,
  messageID: string,
  pinned: boolean,
): ChatThreadState {
  return state.pinned.includes(messageID) === pinned
    ? state
    : toggleChatPinned(state, messageID);
}

export function toggleChatStarred(
  state: ChatThreadState,
  messageID: string,
): ChatThreadState {
  if (!isChatMessageID(messageID)) return state;
  return {
    ...state,
    starred: state.starred.includes(messageID)
      ? state.starred.filter((id) => id !== messageID)
      : front(state.starred, messageID, CHAT_THREAD_LIMITS.starred),
  };
}

/** Stars every message (already starred ones keep their place). */
export function starChatMessages(
  state: ChatThreadState,
  messageIDs: readonly string[],
): ChatThreadState {
  const fresh = messageIDs.filter(
    (id) => isChatMessageID(id) && !state.starred.includes(id),
  );
  if (fresh.length === 0) return state;
  return {
    ...state,
    starred: [...new Set([...fresh.reverse(), ...state.starred])].slice(
      0,
      CHAT_THREAD_LIMITS.starred,
    ),
  };
}

export function hideChatMessages(
  state: ChatThreadState,
  messageIDs: readonly string[],
): ChatThreadState {
  const fresh = messageIDs.filter(
    (id) => isChatMessageID(id) && !state.hidden.includes(id),
  );
  if (fresh.length === 0) return state;
  return {
    ...state,
    hidden: [...fresh, ...state.hidden].slice(0, CHAT_THREAD_LIMITS.hidden),
  };
}

export function unhideChatMessages(
  state: ChatThreadState,
  messageIDs: readonly string[],
): ChatThreadState {
  const drop = new Set(messageIDs);
  return state.hidden.some((id) => drop.has(id))
    ? { ...state, hidden: state.hidden.filter((id) => !drop.has(id)) }
    : state;
}

/** Records the viewer's poll choice; an empty choice withdraws the vote. */
export function setChatPollVote(
  state: ChatThreadState,
  messageID: string,
  optionIndexes: readonly number[],
): ChatThreadState {
  if (!isChatMessageID(messageID)) return state;
  const votes = cleanVotes(optionIndexes);
  const pollVotes: Record<string, readonly number[]> = { ...state.pollVotes };
  if (!votes) {
    if (!(messageID in pollVotes)) return state;
    delete pollVotes[messageID];
  } else {
    if (
      !(messageID in pollVotes) &&
      Object.keys(pollVotes).length >= CHAT_THREAD_LIMITS.pollVotes
    ) {
      return state;
    }
    pollVotes[messageID] = votes;
  }
  return { ...state, pollVotes };
}

/** Drops every trace of messages that no longer exist (recalled). */
export function forgetChatMessages(
  state: ChatThreadState,
  messageIDs: readonly string[],
): ChatThreadState {
  const drop = new Set(messageIDs);
  const touches =
    state.pinned.some((id) => drop.has(id)) ||
    state.starred.some((id) => drop.has(id)) ||
    messageIDs.some((id) => id in state.reactions || id in state.pollVotes);
  if (!touches) return state;
  const reactions = { ...state.reactions };
  const pollVotes: Record<string, readonly number[]> = { ...state.pollVotes };
  for (const id of messageIDs) {
    delete reactions[id];
    delete pollVotes[id];
  }
  return {
    ...state,
    pinned: state.pinned.filter((id) => !drop.has(id)),
    pollVotes,
    reactions,
    starred: state.starred.filter((id) => !drop.has(id)),
  };
}

/* ---------- Storage ---------- */

export function safeChatThreadStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readChatThreadState(
  storage: Storage | null,
  key: string,
): ChatThreadState {
  if (!storage) return emptyChatThreadState;
  try {
    return parseChatThreadState(storage.getItem(key));
  } catch {
    return emptyChatThreadState;
  }
}

export function writeChatThreadState(
  storage: Storage | null,
  key: string,
  state: ChatThreadState,
) {
  if (!storage) return;
  try {
    if (isEmptyChatThreadState(state)) {
      storage.removeItem(key);
    } else {
      storage.setItem(
        key,
        JSON.stringify({
          hidden: state.hidden,
          pinned: state.pinned,
          pollVotes: state.pollVotes,
          reactions: state.reactions,
          starred: state.starred,
        }),
      );
    }
  } catch {
    // Storage may be full or blocked; the in-memory copy still applies.
  }
}

/*
 * In-memory copy per key: the source of truth for this tab (so blocked
 * storage still works and snapshots stay referentially stable), refreshed
 * from `storage` events of other tabs and wiped on sign-out.
 */
const memory = new Map<string, ChatThreadState>();
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  for (const listener of [...listeners]) listener();
}

// Sign-out: drop the stored keys first, so a re-render triggered by `emit`
// cannot read the old state back into memory before `session.tsx` gets to
// its own storage sweep.
registerPrivateSessionMemoryCleanup(() => {
  clearChatThreadStateStorage();
  memory.clear();
  emit();
});

function onStorage(event: StorageEvent) {
  if (event.key === null) {
    memory.clear();
    emit();
  } else if (event.key.startsWith(CHAT_THREAD_STATE_STORAGE_PREFIX)) {
    memory.delete(event.key);
    emit();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getVersion() {
  return version;
}

export function getChatThreadState(key: string | null): ChatThreadState {
  if (!key) return emptyChatThreadState;
  const cached = memory.get(key);
  if (cached) return cached;
  const state = readChatThreadState(safeChatThreadStorage(), key);
  memory.set(key, state);
  return state;
}

export function updateChatThreadState(
  key: string | null,
  change: (current: ChatThreadState) => ChatThreadState,
): ChatThreadState {
  const current = getChatThreadState(key);
  if (!key) return current;
  const next = change(current);
  if (next === current) return current;
  memory.set(key, next);
  writeChatThreadState(safeChatThreadStorage(), key, next);
  emit();
  return next;
}

/** Test helper: forget the in-memory copies (storage is untouched). */
export function resetChatThreadMemoryForTests() {
  memory.clear();
  emit();
}

/**
 * The viewer's interactions with one conversation, plus updaters. Every hook
 * instance of the same key sees the same state.
 */
export function useChatThreadActions(
  tenantID: string | undefined,
  userID: string | undefined,
  conversationID: string | undefined,
) {
  const key =
    tenantID && userID && conversationID
      ? chatThreadStateKey(tenantID, userID, conversationID)
      : null;
  const state = useSyncExternalStore(
    subscribe,
    () => getChatThreadState(key),
    () => emptyChatThreadState,
  );
  const update = useCallback(
    (change: (current: ChatThreadState) => ChatThreadState) =>
      updateChatThreadState(key, change),
    [key],
  );
  return useMemo(
    () => ({
      state,
      update,
      forget: (ids: readonly string[]) =>
        update((current) => forgetChatMessages(current, ids)),
      hide: (ids: readonly string[]) =>
        update((current) => hideChatMessages(current, ids)),
      isPinned: (id: string) => state.pinned.includes(id),
      isStarred: (id: string) => state.starred.includes(id),
      react: (id: string, reaction: ChatReactionKey) =>
        update((current) => addChatReaction(current, id, reaction)),
      unreact: (id: string) =>
        update((current) => clearChatReaction(current, id)),
      setPinned: (id: string, pinned: boolean) =>
        update((current) => setChatPinned(current, id, pinned)),
      star: (ids: readonly string[]) =>
        update((current) => starChatMessages(current, ids)),
      togglePinned: (id: string) =>
        update((current) => toggleChatPinned(current, id)),
      toggleStarred: (id: string) =>
        update((current) => toggleChatStarred(current, id)),
      unhide: (ids: readonly string[]) =>
        update((current) => unhideChatMessages(current, ids)),
      vote: (id: string, options: readonly number[]) =>
        update((current) => setChatPollVote(current, id, options)),
    }),
    [state, update],
  );
}

/**
 * Hidden ("deleted for me") message IDs of any conversation of the viewer,
 * for list previews. Re-renders when any thread state changes.
 */
export function useChatHiddenMessages(
  tenantID: string | undefined,
  userID: string | undefined,
) {
  const current = useSyncExternalStore(subscribe, getVersion, getVersion);
  return useCallback(
    (conversationID: string): ReadonlySet<string> => {
      void current;
      if (!tenantID || !userID) return new Set();
      return new Set(
        getChatThreadState(chatThreadStateKey(tenantID, userID, conversationID))
          .hidden,
      );
    },
    [current, tenantID, userID],
  );
}
