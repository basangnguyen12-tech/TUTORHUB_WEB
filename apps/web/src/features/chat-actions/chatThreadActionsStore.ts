import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  CHAT_THREAD_STATE_STORAGE_PREFIX,
  clearChatThreadStateStorage,
  registerPrivateSessionMemoryCleanup,
} from "../../app/session";

export { CHAT_THREAD_STATE_STORAGE_PREFIX };

/**
 * MSG-ACTIONS-ZALO-01: per-(tenant, user, conversation) message interactions
 * that the Core API does not carry yet — starred and "deleted for me"
 * messages. Only message IDs are stored, never message content. The empty
 * state is never written, and sign-out clears every key (see `session.tsx`).
 *
 * MSG-SYNC-02 (ADR-0048 v2 §12): reactions are server-synced now. A stored
 * `reactions` field of an older build is ignored on read and dropped on the
 * next write; it is never uploaded.
 *
 * MSG-SYNC-03 (ADR-0048 v2 D11): pins and poll votes are shared server state
 * now. A stored `pinned` or `pollVotes` field of an older build is never
 * uploaded: it is removed from storage on first read, and a non-empty
 * `pinned` list raises a one-time notice ("pins kept only on this device
 * were removed"). Only `starred` and `hidden` remain until MSG-SYNC-04.
 *
 * Key: `tutorhub:chat-thread-state:v1:<tenant>:<user>:<conversation>`; the
 * prefix is owned by `session.tsx` so sign-out can clear it.
 */
const STORAGE_VERSION = "v1";

export const CHAT_THREAD_LIMITS = Object.freeze({
  hidden: 500,
  starred: 500,
});

const idPattern = /^[A-Za-z0-9-]{1,64}$/;

export interface ChatThreadState {
  /** Starred message IDs, most recently starred first. */
  readonly starred: readonly string[];
  /** Messages the viewer deleted on their side only. */
  readonly hidden: readonly string[];
}

export const emptyChatThreadState: ChatThreadState = Object.freeze({
  hidden: Object.freeze([]) as readonly string[],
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

function parseRecord(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

/** Parses stored state defensively; anything malformed is dropped. */
export function parseChatThreadState(raw: string | null): ChatThreadState {
  const value = parseRecord(raw);
  if (!value) return emptyChatThreadState;
  const state = {
    hidden: idList(value.hidden, CHAT_THREAD_LIMITS.hidden),
    starred: idList(value.starred, CHAT_THREAD_LIMITS.starred),
  };
  return isEmptyChatThreadState(state) ? emptyChatThreadState : state;
}

/**
 * MSG-SYNC-03 (D11): whether stored state still carries fields of an older
 * build (`pinned`, `pollVotes`, `reactions`) and whether it held local pins.
 */
export function legacyChatThreadFields(raw: string | null): {
  readonly hadPins: boolean;
  readonly stale: boolean;
} {
  const value = parseRecord(raw);
  if (!value) return { hadPins: false, stale: false };
  return {
    hadPins: idList(value.pinned, Number.POSITIVE_INFINITY).length > 0,
    stale: "pinned" in value || "pollVotes" in value || "reactions" in value,
  };
}

export function isEmptyChatThreadState(state: ChatThreadState) {
  return state.hidden.length === 0 && state.starred.length === 0;
}

/* ---------- Pure reducers ---------- */

function front(list: readonly string[], id: string, limit: number) {
  return [id, ...list.filter((item) => item !== id)].slice(0, limit);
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

/** Drops the stars of messages that no longer exist (recalled). */
export function forgetChatMessages(
  state: ChatThreadState,
  messageIDs: readonly string[],
): ChatThreadState {
  const drop = new Set(messageIDs);
  if (!state.starred.some((id) => drop.has(id))) return state;
  return {
    ...state,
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
        JSON.stringify({ hidden: state.hidden, starred: state.starred }),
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
/** MSG-SYNC-03 (D11): keys whose device-only pins were just removed. */
const legacyPinNotices = new Set<string>();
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
  legacyPinNotices.clear();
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

/**
 * Reads one key into memory. Fields of an older build are removed from
 * storage right away (D11), and removed local pins queue a one-time notice.
 */
function loadChatThreadState(key: string): ChatThreadState {
  const storage = safeChatThreadStorage();
  let raw: string | null;
  try {
    raw = storage?.getItem(key) ?? null;
  } catch {
    raw = null;
  }
  const state = parseChatThreadState(raw);
  const legacy = legacyChatThreadFields(raw);
  if (legacy.stale) {
    writeChatThreadState(storage, key, state);
    if (legacy.hadPins) legacyPinNotices.add(key);
  }
  return state;
}

export function getChatThreadState(key: string | null): ChatThreadState {
  if (!key) return emptyChatThreadState;
  const cached = memory.get(key);
  if (cached) return cached;
  const state = loadChatThreadState(key);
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

/** MSG-SYNC-03 (D11): whether a removed-pins notice waits for this key. */
export function hasLegacyPinNotice(key: string | null): boolean {
  if (!key) return false;
  // Loading the key is what detects (and removes) device-only pins.
  getChatThreadState(key);
  return legacyPinNotices.has(key);
}

export function dismissLegacyPinNotice(key: string | null) {
  if (key && legacyPinNotices.delete(key)) emit();
}

/** Test helper: forget the in-memory copies (storage is untouched). */
export function resetChatThreadMemoryForTests() {
  memory.clear();
  legacyPinNotices.clear();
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
  const legacyPinsRemoved = useSyncExternalStore(
    subscribe,
    () => hasLegacyPinNotice(key),
    () => false,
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
      /** MSG-SYNC-03 (D11): device-only pins of an older build were removed. */
      legacyPinsRemoved,
      dismissLegacyPinsNotice: () => dismissLegacyPinNotice(key),
      forget: (ids: readonly string[]) =>
        update((current) => forgetChatMessages(current, ids)),
      hide: (ids: readonly string[]) =>
        update((current) => hideChatMessages(current, ids)),
      isStarred: (id: string) => state.starred.includes(id),
      star: (ids: readonly string[]) =>
        update((current) => starChatMessages(current, ids)),
      toggleStarred: (id: string) =>
        update((current) => toggleChatStarred(current, id)),
      unhide: (ids: readonly string[]) =>
        update((current) => unhideChatMessages(current, ids)),
    }),
    [key, legacyPinsRemoved, state, update],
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
