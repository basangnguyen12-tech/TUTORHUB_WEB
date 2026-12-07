import type { Conversation } from "@tutorhub/api-client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { conversationSearchText } from "./conversationNickname";

/**
 * MSG-CLASSIN-TEAMS-01: light, per-(tenant, user) preferences of the Messages
 * tab — pinned conversations (Teams "Favorites") and which list sections are
 * collapsed. The default state is never written: storage is only touched after
 * the user pins a conversation or folds a section, an all-default state
 * removes the key again, and sign-out clears every key (see `session.tsx`).
 * Message content and drafts are never stored here.
 *
 * MSG-TEAMS-CODE-ZALO-MENU-01 adds Zalo's row options, still viewer-local
 * and still only IDs, sequence numbers and timestamps (each map ≤ 200):
 * - `muted`: "Tắt thông báo" until a time (ms) or `"forever"`; expired
 *   entries are dropped when read or written;
 * - `markedUnread`: "Đánh dấu chưa đọc", cleared when the conversation opens;
 * - `deleted`: "Xóa cuộc trò chuyện" watermarks `{ deletedAt, lastSequence }`.
 *   The row stays hidden until a newer message arrives (or the viewer opens it
 *   again, `reopened`), and messages up to `lastSequence` stay hidden.
 * Older stored JSON (`{ pinned, collapsed }`) reads back unchanged.
 */
export const CONVERSATION_PREFERENCES_PREFIX = "tutorhub.conversation-prefs:";

export const conversationListSections = [
  "favorites",
  "chats",
  "endedRooms",
] as const;
export type ConversationListSection = (typeof conversationListSections)[number];

/**
 * MSG-UX-POLISH-01 (ADR-0053 §2): sections that start collapsed. Their
 * state is stored inverted (`expanded`), so the default still writes
 * nothing.
 */
export const defaultCollapsedConversationSections = [
  "endedRooms",
] as const satisfies readonly ConversationListSection[];

/** Until when notifications stay off: epoch milliseconds or "forever". */
export type ConversationMute = number | "forever";

export const conversationMuteDurations = [
  "1h",
  "4h",
  "8am",
  "forever",
] as const;
export type ConversationMuteDuration =
  (typeof conversationMuteDurations)[number];

export interface ConversationDeletion {
  /** When the viewer deleted the history (epoch milliseconds). */
  readonly deletedAt: number;
  /** Messages with `sequence <= lastSequence` stay hidden for the viewer. */
  readonly lastSequence: number;
  /** Opened again from Search, New message or a class link. */
  readonly reopened?: true;
}

export interface ConversationPreferences {
  /** Pinned conversation IDs, most recently pinned first. */
  readonly pinned: readonly string[];
  readonly collapsed: readonly ConversationListSection[];
  /** Default-collapsed sections the viewer opened. */
  readonly expanded: readonly ConversationListSection[];
  readonly muted: Readonly<Record<string, ConversationMute>>;
  readonly markedUnread: readonly string[];
  readonly deleted: Readonly<Record<string, ConversationDeletion>>;
}

export const emptyConversationPreferences: ConversationPreferences =
  Object.freeze({
    pinned: Object.freeze([]) as readonly string[],
    collapsed: Object.freeze([]) as readonly ConversationListSection[],
    expanded: Object.freeze([]) as readonly ConversationListSection[],
    muted: Object.freeze({}) as Readonly<Record<string, ConversationMute>>,
    markedUnread: Object.freeze([]) as readonly string[],
    deleted: Object.freeze({}) as Readonly<
      Record<string, ConversationDeletion>
    >,
  });

const maxPinned = 100;
/** Cap of every Zalo map (muted, markedUnread, deleted). */
export const maxConversationPreferenceEntries = 200;
const conversationIDPattern = /^[A-Za-z0-9-]{1,64}$/;
const hourMilliseconds = 3_600_000;
/** A timed mute is at most a day away; anything further is malformed. */
const maxTimedMute = 25 * hourMilliseconds;

function isListSection(value: unknown): value is ConversationListSection {
  return conversationListSections.some((section) => section === value);
}

function isDefaultCollapsed(section: ConversationListSection): boolean {
  return defaultCollapsedConversationSections.some(
    (candidate) => candidate === section,
  );
}

/** Whether a list section is folded, honoring default-collapsed sections. */
export function isConversationSectionCollapsed(
  preferences: Pick<ConversationPreferences, "collapsed" | "expanded">,
  section: ConversationListSection,
): boolean {
  return isDefaultCollapsed(section)
    ? !preferences.expanded.includes(section)
    : preferences.collapsed.includes(section);
}

function isConversationID(value: unknown): value is string {
  return typeof value === "string" && conversationIDPattern.test(value);
}

export function conversationPreferencesKey(tenantID: string, userID: string) {
  return `${CONVERSATION_PREFERENCES_PREFIX}${tenantID}:${userID}`;
}

function isActiveMute(value: unknown, now: number): value is ConversationMute {
  return (
    value === "forever" ||
    (typeof value === "number" &&
      Number.isFinite(value) &&
      value > now &&
      value <= now + maxTimedMute)
  );
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseMuted(value: unknown, now: number) {
  const record = recordOf(value);
  const muted: Record<string, ConversationMute> = {};
  if (!record) return muted;
  const entries = Object.entries(record)
    .filter(
      (entry): entry is [string, ConversationMute] =>
        isConversationID(entry[0]) && isActiveMute(entry[1], now),
    )
    // Keep the longest mutes when over the cap ("forever" first).
    .sort(([, left], [, right]) =>
      left === right
        ? 0
        : left === "forever"
          ? -1
          : right === "forever"
            ? 1
            : right - left,
    )
    .slice(0, maxConversationPreferenceEntries);
  for (const [id, mute] of entries) muted[id] = mute;
  return muted;
}

function parseDeleted(value: unknown) {
  const record = recordOf(value);
  const deleted: Record<string, ConversationDeletion> = {};
  if (!record) return deleted;
  const entries: [string, ConversationDeletion][] = [];
  for (const [id, raw] of Object.entries(record)) {
    const entry = recordOf(raw);
    if (!isConversationID(id) || !entry) continue;
    const { deletedAt, lastSequence, reopened } = entry;
    if (
      typeof deletedAt !== "number" ||
      !Number.isFinite(deletedAt) ||
      deletedAt < 0 ||
      typeof lastSequence !== "number" ||
      !Number.isSafeInteger(lastSequence) ||
      lastSequence < 0
    ) {
      continue;
    }
    entries.push([
      id,
      reopened === true
        ? { deletedAt, lastSequence, reopened: true }
        : { deletedAt, lastSequence },
    ]);
  }
  entries
    .sort(([, left], [, right]) => right.deletedAt - left.deletedAt)
    .slice(0, maxConversationPreferenceEntries)
    .forEach(([id, entry]) => {
      deleted[id] = entry;
    });
  return deleted;
}

/** Parses stored preferences defensively; anything malformed is dropped. */
export function parseConversationPreferences(
  raw: string | null,
  now: number = Date.now(),
): ConversationPreferences {
  if (!raw) {
    return emptyConversationPreferences;
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return emptyConversationPreferences;
  }
  const record = recordOf(value) as {
    pinned?: unknown;
    collapsed?: unknown;
    expanded?: unknown;
    muted?: unknown;
    markedUnread?: unknown;
    deleted?: unknown;
  } | null;
  if (!record) {
    return emptyConversationPreferences;
  }
  const pinned = Array.isArray(record.pinned)
    ? [...new Set(record.pinned.filter(isConversationID))].slice(0, maxPinned)
    : [];
  const collapsed = Array.isArray(record.collapsed)
    ? [
        ...new Set(
          record.collapsed
            .filter(isListSection)
            .filter((section) => !isDefaultCollapsed(section)),
        ),
      ]
    : [];
  const expanded = Array.isArray(record.expanded)
    ? [...new Set(record.expanded.filter(isListSection))].filter(
        isDefaultCollapsed,
      )
    : [];
  const markedUnread = Array.isArray(record.markedUnread)
    ? [...new Set(record.markedUnread.filter(isConversationID))].slice(
        0,
        maxConversationPreferenceEntries,
      )
    : [];
  return {
    pinned,
    collapsed,
    expanded,
    muted: parseMuted(record.muted, now),
    markedUnread,
    deleted: parseDeleted(record.deleted),
  };
}

function isDefaultState(preferences: ConversationPreferences) {
  return (
    preferences.pinned.length === 0 &&
    preferences.collapsed.length === 0 &&
    preferences.expanded.length === 0 &&
    Object.keys(preferences.muted).length === 0 &&
    preferences.markedUnread.length === 0 &&
    Object.keys(preferences.deleted).length === 0
  );
}

export function safeConversationStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readConversationPreferences(
  storage: Storage | null,
  key: string,
  now: number = Date.now(),
): ConversationPreferences {
  if (!storage) {
    return emptyConversationPreferences;
  }
  try {
    return parseConversationPreferences(storage.getItem(key), now);
  } catch {
    return emptyConversationPreferences;
  }
}

/** Drops mutes that have run out (`now >= until`). */
export function pruneConversationPreferences(
  preferences: ConversationPreferences,
  now: number = Date.now(),
): ConversationPreferences {
  const ids = Object.keys(preferences.muted);
  const active = ids.filter((id) => isActiveMute(preferences.muted[id], now));
  if (active.length === ids.length) return preferences;
  const muted: Record<string, ConversationMute> = {};
  for (const id of active)
    muted[id] = preferences.muted[id] as ConversationMute;
  return { ...preferences, muted };
}

/** Persists an explicit user change; the default state removes the key. */
export function writeConversationPreferences(
  storage: Storage | null,
  key: string,
  preferences: ConversationPreferences,
  now: number = Date.now(),
) {
  if (!storage) {
    return;
  }
  const current = pruneConversationPreferences(preferences, now);
  try {
    if (isDefaultState(current)) {
      storage.removeItem(key);
    } else {
      // The original two keys always; the Zalo maps only when non-empty, so
      // older builds and the common case keep the same small JSON.
      storage.setItem(
        key,
        JSON.stringify({
          pinned: current.pinned,
          collapsed: current.collapsed,
          ...(current.expanded.length > 0
            ? { expanded: current.expanded }
            : {}),
          ...(Object.keys(current.muted).length > 0
            ? { muted: current.muted }
            : {}),
          ...(current.markedUnread.length > 0
            ? { markedUnread: current.markedUnread }
            : {}),
          ...(Object.keys(current.deleted).length > 0
            ? { deleted: current.deleted }
            : {}),
        }),
      );
    }
  } catch {
    // Storage may be full or blocked; the in-memory state still applies.
  }
}

export function togglePinnedConversation(
  preferences: ConversationPreferences,
  conversationID: string,
): ConversationPreferences {
  if (!conversationIDPattern.test(conversationID)) {
    return preferences;
  }
  const pinned = preferences.pinned.includes(conversationID)
    ? preferences.pinned.filter((id) => id !== conversationID)
    : [conversationID, ...preferences.pinned].slice(0, maxPinned);
  return { ...preferences, pinned };
}

export function toggleCollapsedSection(
  preferences: ConversationPreferences,
  section: ConversationListSection,
): ConversationPreferences {
  if (isDefaultCollapsed(section)) {
    const expanded = preferences.expanded.includes(section)
      ? preferences.expanded.filter((value) => value !== section)
      : [...preferences.expanded, section];
    return { ...preferences, expanded };
  }
  const collapsed = preferences.collapsed.includes(section)
    ? preferences.collapsed.filter((value) => value !== section)
    : [...preferences.collapsed, section];
  return { ...preferences, collapsed };
}

/* ---------- MSG-TEAMS-CODE-ZALO-MENU-01: Zalo row options ---------- */

/**
 * Zalo's four mute choices: one hour, four hours, the next 8:00 AM local
 * time (today before 8:00, tomorrow from 8:00 on) and until turned back on.
 */
export function conversationMuteUntil(
  duration: ConversationMuteDuration,
  now: number = Date.now(),
): ConversationMute {
  switch (duration) {
    case "1h":
      return now + hourMilliseconds;
    case "4h":
      return now + 4 * hourMilliseconds;
    case "8am": {
      const date = new Date(now);
      const morning = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        8,
        0,
        0,
        0,
      );
      if (now >= morning.getTime()) morning.setDate(morning.getDate() + 1);
      return morning.getTime();
    }
    default:
      return "forever";
  }
}

export function isConversationMuted(
  preferences: ConversationPreferences,
  conversationID: string,
  now: number = Date.now(),
): boolean {
  return isActiveMute(preferences.muted[conversationID], now);
}

/** The next moment a timed mute runs out, or `null`. */
export function nextConversationMuteExpiry(
  preferences: ConversationPreferences,
  now: number = Date.now(),
): number | null {
  let next: number | null = null;
  for (const mute of Object.values(preferences.muted)) {
    if (
      typeof mute === "number" &&
      mute > now &&
      (next === null || mute < next)
    ) {
      next = mute;
    }
  }
  return next;
}

export function setConversationMute(
  preferences: ConversationPreferences,
  conversationID: string,
  mute: ConversationMute | null,
  now: number = Date.now(),
): ConversationPreferences {
  if (!isConversationID(conversationID)) return preferences;
  const muted: Record<string, ConversationMute> = {};
  for (const [id, value] of Object.entries(preferences.muted)) {
    if (id !== conversationID && isActiveMute(value, now)) muted[id] = value;
  }
  if (mute !== null && isActiveMute(mute, now)) {
    const ids = Object.keys(muted);
    if (ids.length >= maxConversationPreferenceEntries) {
      // Make room by dropping the mute that ends soonest.
      const soonest = ids.reduce((left, right) => {
        const a = muted[left];
        const b = muted[right];
        if (a === "forever") return right;
        if (b === "forever") return left;
        return (a ?? 0) <= (b ?? 0) ? left : right;
      });
      delete muted[soonest];
    }
    muted[conversationID] = mute;
  }
  return { ...preferences, muted };
}

export function setConversationMarkedUnread(
  preferences: ConversationPreferences,
  conversationID: string,
  marked: boolean,
): ConversationPreferences {
  if (!isConversationID(conversationID)) return preferences;
  const has = preferences.markedUnread.includes(conversationID);
  if (has === marked) return preferences;
  const markedUnread = marked
    ? [conversationID, ...preferences.markedUnread].slice(
        0,
        maxConversationPreferenceEntries,
      )
    : preferences.markedUnread.filter((id) => id !== conversationID);
  return { ...preferences, markedUnread };
}

/**
 * "Xóa cuộc trò chuyện" (Zalo): a viewer-side watermark. It also unpins the
 * conversation and drops its "marked unread" flag.
 */
export function deleteConversationHistory(
  preferences: ConversationPreferences,
  conversationID: string,
  lastSequence: number,
  now: number = Date.now(),
): ConversationPreferences {
  if (!isConversationID(conversationID)) return preferences;
  const entries = Object.entries(preferences.deleted).filter(
    ([id]) => id !== conversationID,
  );
  entries.sort(([, left], [, right]) => right.deletedAt - left.deletedAt);
  const deleted: Record<string, ConversationDeletion> = {
    [conversationID]: {
      deletedAt: now,
      lastSequence: Math.max(
        0,
        Number.isSafeInteger(lastSequence) ? lastSequence : 0,
      ),
    },
  };
  for (const [id, entry] of entries.slice(
    0,
    maxConversationPreferenceEntries - 1,
  )) {
    deleted[id] = entry;
  }
  return {
    ...preferences,
    deleted,
    markedUnread: preferences.markedUnread.filter(
      (id) => id !== conversationID,
    ),
    pinned: preferences.pinned.filter((id) => id !== conversationID),
  };
}

/**
 * Opening a conversation: its "marked unread" flag clears (Zalo) and a
 * deleted conversation shows in the list again, still from its watermark.
 */
export function openConversationPreferences(
  preferences: ConversationPreferences,
  conversationID: string,
): ConversationPreferences {
  let next = setConversationMarkedUnread(preferences, conversationID, false);
  const deletion = next.deleted[conversationID];
  if (deletion && !deletion.reopened) {
    next = {
      ...next,
      deleted: {
        ...next.deleted,
        [conversationID]: { ...deletion, reopened: true },
      },
    };
  }
  return next;
}

/**
 * A deleted conversation stays out of the list until a message newer than
 * the watermark arrives, or until the viewer opens it again.
 */
export function isConversationDeletedFromList(
  conversation: Pick<Conversation, "last_message" | "updated_at">,
  deletion: ConversationDeletion | undefined,
): boolean {
  if (!deletion || deletion.reopened) return false;
  const last = conversation.last_message;
  if (last) return last.sequence <= deletion.lastSequence;
  const updated = Date.parse(conversation.updated_at);
  return !Number.isFinite(updated) || updated <= deletion.deletedAt;
}

/**
 * Reads the stored preferences once per (tenant, user) and only writes after
 * an explicit user change. A light clock re-renders when a timed mute ends.
 */
export function useConversationPreferences(
  tenantID: string | undefined,
  userID: string | undefined,
) {
  const key =
    tenantID && userID ? conversationPreferencesKey(tenantID, userID) : null;
  const [state, setState] = useState<{
    key: string | null;
    preferences: ConversationPreferences;
  }>(() => ({
    key,
    preferences: key
      ? readConversationPreferences(safeConversationStorage(), key)
      : emptyConversationPreferences,
  }));
  const [clock, setClock] = useState(() => Date.now());
  const preferences =
    state.key === key
      ? state.preferences
      : key
        ? readConversationPreferences(safeConversationStorage(), key)
        : emptyConversationPreferences;

  useEffect(() => {
    if (!key || typeof window === "undefined") {
      return;
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) {
        setState({
          key,
          preferences: parseConversationPreferences(event.newValue),
        });
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key]);

  // Timed mutes end on time: wake at the next expiry (checked at least
  // once a minute, so a sleeping laptop or a clock change catches up).
  const nextExpiry = nextConversationMuteExpiry(preferences, clock);
  useEffect(() => {
    if (nextExpiry === null || typeof window === "undefined") {
      return;
    }
    const delay = Math.min(Math.max(nextExpiry - Date.now(), 0) + 25, 60_000);
    const timer = window.setTimeout(() => setClock(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [clock, nextExpiry]);

  const update = useCallback(
    (change: (current: ConversationPreferences) => ConversationPreferences) => {
      if (!key) {
        return;
      }
      const next = change(preferences);
      if (next === preferences) {
        return;
      }
      const now = Date.now();
      writeConversationPreferences(safeConversationStorage(), key, next, now);
      setState({ key, preferences: pruneConversationPreferences(next, now) });
      setClock(now);
    },
    [key, preferences],
  );

  return useMemo(
    () => ({
      preferences,
      deletionOf: (conversationID: string) =>
        preferences.deleted[conversationID],
      deleteHistory: (conversationID: string, lastSequence: number) =>
        update((current) =>
          deleteConversationHistory(current, conversationID, lastSequence),
        ),
      isCollapsed: (section: ConversationListSection) =>
        isConversationSectionCollapsed(preferences, section),
      isMarkedUnread: (conversationID: string) =>
        preferences.markedUnread.includes(conversationID),
      isMuted: (conversationID: string) =>
        isConversationMuted(preferences, conversationID, clock),
      isPinned: (conversationID: string) =>
        preferences.pinned.includes(conversationID),
      markRead: (conversationID: string) =>
        update((current) =>
          setConversationMarkedUnread(current, conversationID, false),
        ),
      markUnread: (conversationID: string) =>
        update((current) =>
          setConversationMarkedUnread(current, conversationID, true),
        ),
      mute: (conversationID: string, duration: ConversationMuteDuration) =>
        update((current) =>
          setConversationMute(
            current,
            conversationID,
            conversationMuteUntil(duration),
          ),
        ),
      opened: (conversationID: string) =>
        update((current) =>
          openConversationPreferences(current, conversationID),
        ),
      toggleCollapsed: (section: ConversationListSection) =>
        update((current) => toggleCollapsedSection(current, section)),
      togglePin: (conversationID: string) =>
        update((current) => togglePinnedConversation(current, conversationID)),
      unmute: (conversationID: string) =>
        update((current) => setConversationMute(current, conversationID, null)),
    }),
    [clock, preferences, update],
  );
}
/* ---------- List presentation helpers ---------- */

export const conversationFilters = [
  "all",
  "unread",
  "class",
  "direct",
  "room",
] as const;
export type ConversationFilter = (typeof conversationFilters)[number];

const combiningMarks = /[̀-ͯ]/g;
const vietnameseD = /[Đđ]/g;

/**
 * Folds text for search: Unicode NFD without combining marks, `Đ/đ → d`,
 * lower-cased and with collapsed whitespace ("Đại Số" → "dai so").
 */
export function foldSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(combiningMarks, "")
    .replace(vietnameseD, "d")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function matchesConversationQuery(
  conversation: Pick<
    Conversation,
    "kind" | "participants" | "title" | "viewer_nickname"
  >,
  foldedQuery: string,
): boolean {
  if (!foldedQuery) {
    return true;
  }
  // MSG-NICKNAME-01: the viewer's nickname and the real name both match.
  if (
    foldSearchText(conversationSearchText(conversation)).includes(foldedQuery)
  ) {
    return true;
  }
  return conversation.participants.some((participant) =>
    foldSearchText(participant.display_name).includes(foldedQuery),
  );
}

export interface ConversationFilterOptions {
  /** MSG-TEAMS-CODE-ZALO-MENU-01: rows the viewer marked unread (Zalo). */
  markedUnread?: ReadonlySet<string>;
}

export function matchesConversationFilter(
  conversation: Pick<Conversation, "kind" | "unread_count"> & { id?: string },
  filter: ConversationFilter,
  options: ConversationFilterOptions = {},
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "unread":
      return (
        conversation.unread_count > 0 ||
        (conversation.id !== undefined &&
          options.markedUnread?.has(conversation.id) === true)
      );
    default:
      return conversation.kind === filter;
  }
}

export function filterConversations<
  T extends Pick<
    Conversation,
    "kind" | "participants" | "title" | "unread_count"
  > & { id?: string },
>(
  items: readonly T[],
  filter: ConversationFilter,
  query: string,
  options: ConversationFilterOptions = {},
): T[] {
  const folded = foldSearchText(query);
  return items.filter(
    (item) =>
      matchesConversationFilter(item, filter, options) &&
      matchesConversationQuery(item, folded),
  );
}

/** Splits a list into pinned (most recently pinned first) and the rest. */
export function partitionPinnedConversations<T extends { id: string }>(
  items: readonly T[],
  pinned: readonly string[],
): { pinned: T[]; others: T[] } {
  if (pinned.length === 0) {
    return { pinned: [], others: [...items] };
  }
  const rank = new Map(pinned.map((id, index) => [id, index]));
  const pinnedItems: T[] = [];
  const others: T[] = [];
  for (const item of items) {
    if (rank.has(item.id)) {
      pinnedItems.push(item);
    } else {
      others.push(item);
    }
  }
  pinnedItems.sort(
    (left, right) => (rank.get(left.id) ?? 0) - (rank.get(right.id) ?? 0),
  );
  return { pinned: pinnedItems, others };
}

/**
 * MSG-UX-POLISH-01 (ADR-0053 §2): a room conversation whose session ended
 * or was cancelled. Scheduled and open rooms stay in the main list.
 */
export function isEndedRoomConversation(
  conversation: Pick<Conversation, "kind" | "media_space_status">,
): boolean {
  return (
    conversation.kind === "room" &&
    (conversation.media_space_status === "ended" ||
      conversation.media_space_status === "cancelled")
  );
}

/** Splits ended rooms off, keeping the list order inside both groups. */
export function partitionEndedRoomConversations<
  T extends Pick<Conversation, "kind" | "media_space_status">,
>(items: readonly T[]): { active: T[]; ended: T[] } {
  const active: T[] = [];
  const ended: T[] = [];
  for (const item of items) {
    (isEndedRoomConversation(item) ? ended : active).push(item);
  }
  return { active, ended };
}

/**
 * The date a room row is labeled with ("Buổi dd/MM"): the scheduled start
 * of its session, else when the conversation was created.
 */
export function roomSessionDate(
  conversation: Pick<Conversation, "created_at" | "room_session_at">,
): Date | null {
  for (const value of [conversation.room_session_at, conversation.created_at]) {
    if (!value) continue;
    const date = new Date(value);
    if (Number.isFinite(date.getTime())) return date;
  }
  return null;
}

/**
 * MSG-UX-SESSIONS-NEST-01: ended and cancelled rooms of a class whose own
 * conversation is listed nest under that class row, newest session first.
 * The rest (instant classes and other rooms without a class, or a class on
 * a page not loaded yet) stay in "Ended class rooms", in list order.
 */
export function groupEndedRoomsByClass<
  T extends Pick<Conversation, "class_id" | "created_at" | "room_session_at">,
>(
  ended: readonly T[],
  listedClassIDs: ReadonlySet<string>,
): { byClass: Map<string, T[]>; rest: T[] } {
  const byClass = new Map<string, T[]>();
  const rest: T[] = [];
  for (const item of ended) {
    const classID = item.class_id;
    if (!classID || !listedClassIDs.has(classID)) {
      rest.push(item);
      continue;
    }
    const group = byClass.get(classID);
    if (group) group.push(item);
    else byClass.set(classID, [item]);
  }
  const sessionTime = (item: T) => roomSessionDate(item)?.getTime() ?? 0;
  for (const group of byClass.values()) {
    group.sort((left, right) => sessionTime(right) - sessionTime(left));
  }
  return { byClass, rest };
}

const dayMilliseconds = 24 * 60 * 60 * 1000;

function startOfLocalDay(value: Date) {
  return new Date(
    value.getFullYear(),
    value.getMonth(),
    value.getDate(),
  ).getTime();
}

/** Whole local calendar days from `value` to `now` (0 = same day). */
export function calendarDaysBetween(value: Date, now: Date): number {
  return Math.round(
    (startOfLocalDay(now) - startOfLocalDay(value)) / dayMilliseconds,
  );
}

/**
 * Teams-style compact list timestamp: `HH:mm` today, the weekday within the
 * last 6 days, `dd/MM` earlier this year and `dd/MM/yy` before that.
 */
export function compactConversationTime(
  value: string | Date,
  now: Date,
  language: "vi" | "en",
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const locale = language === "vi" ? "vi-VN" : "en-US";
  const days = calendarDaysBetween(date, now);
  if (days <= 0) {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: language === "vi" ? "h23" : "h12",
    }).format(date);
  }
  if (days < 7) {
    return new Intl.DateTimeFormat(locale, {
      weekday: language === "vi" ? "long" : "short",
    }).format(date);
  }
  // Built by hand: ICU builds differ on the vi-VN day/month separator.
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const dayMonth =
    language === "vi"
      ? `${day}/${month}`
      : `${date.getMonth() + 1}/${date.getDate()}`;
  return date.getFullYear() === now.getFullYear()
    ? dayMonth
    : `${dayMonth}/${String(date.getFullYear() % 100).padStart(2, "0")}`;
}
