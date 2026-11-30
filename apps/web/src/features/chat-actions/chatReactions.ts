import type { MessageReactionsSummary } from "@tutorhub/api-client";
import type { TranslationKey } from "../../app/i18n";

/**
 * MSG-ACTIONS-ZALO-01: the six Zalo reactions, in Zalo order. Keys are stable
 * identifiers (stored), emoji are only what is drawn.
 */
export const CHAT_REACTIONS = [
  { key: "like", emoji: "👍" },
  { key: "love", emoji: "❤️" },
  { key: "haha", emoji: "🤣" },
  { key: "wow", emoji: "😮" },
  { key: "sad", emoji: "😭" },
  { key: "angry", emoji: "😡" },
] as const;

export type ChatReactionKey = (typeof CHAT_REACTIONS)[number]["key"];

/** Accessible names of the reactions (Zalo wording). */
export const chatReactionLabelKeys: Record<ChatReactionKey, TranslationKey> = {
  angry: "chatActions.reactionAngry",
  haha: "chatActions.reactionHaha",
  like: "chatActions.reactionLike",
  love: "chatActions.reactionLove",
  sad: "chatActions.reactionSad",
  wow: "chatActions.reactionWow",
};

const reactionKeys = new Set<string>(CHAT_REACTIONS.map((item) => item.key));

export function isChatReactionKey(value: unknown): value is ChatReactionKey {
  return typeof value === "string" && reactionKeys.has(value);
}

export function chatReactionEmoji(key: ChatReactionKey): string {
  return CHAT_REACTIONS.find((item) => item.key === key)?.emoji ?? "👍";
}

/**
 * MSG-SYNC-05C: an older server (MSG-SYNC-05A/05B) names no unseen
 * reaction; it showed a heart, so the Zalo line falls back to ❤️.
 */
export const UNSEEN_REACTION_FALLBACK_KEY: ChatReactionKey = "love";

/** The unseen reaction a projection names, or the ❤️ fallback. */
export function unseenReactionKey(value: unknown): ChatReactionKey {
  return isChatReactionKey(value) ? value : UNSEEN_REACTION_FALLBACK_KEY;
}

/** Zalo default for the quick button before the viewer has reacted. */
export const CHAT_DEFAULT_QUICK_REACTION: ChatReactionKey = "like";

/**
 * Zalo counts every tap, so one person can send a reaction many times. Taps
 * per person per message are capped so a held-down key cannot run away.
 */
export const CHAT_REACTION_MAX_TAPS = 99;

/** The viewer's reactions on one message, as stored. */
export interface ChatMessageReaction {
  /** Taps per reaction (1..CHAT_REACTION_MAX_TAPS in total). */
  readonly counts: Readonly<Partial<Record<ChatReactionKey, number>>>;
  /** The reaction sent last; the quick button sends and shows it. */
  readonly last: ChatReactionKey;
}

export interface ChatReactionCount {
  readonly count: number;
  readonly key: ChatReactionKey;
}

export interface ChatReactionEntry {
  /** Taps of this reaction by this person (defaults to one). */
  readonly count?: number;
  readonly key: ChatReactionKey;
  readonly userID: string;
}

export interface ChatReactionPerson {
  /** This person's reactions, most taps first. */
  readonly counts: readonly ChatReactionCount[];
  readonly total: number;
  readonly userID: string;
}

export interface ChatReactionSummary {
  /** Distinct reactions with their taps, most used first (ties: Zalo order). */
  readonly counts: readonly ChatReactionCount[];
  /** Distinct reactions, most used first; the badge shows the first three. */
  readonly keys: readonly ChatReactionKey[];
  /** The viewer's reactions, when they reacted. */
  readonly mine: ChatReactionPerson | null;
  /** Everyone who reacted, most taps first; the viewer leads ties. */
  readonly people: readonly ChatReactionPerson[];
  /** What the quick button sends and shows: the viewer's last reaction. */
  readonly quick: ChatReactionKey;
  /** True once the viewer has reacted (the quick button shows their emoji). */
  readonly reacted: boolean;
  /** Every tap of every person. */
  readonly total: number;
}

const reactionOrder = CHAT_REACTIONS.map((item) => item.key);

function sortCounts(counts: Map<ChatReactionKey, number>): ChatReactionCount[] {
  return [...counts.entries()]
    .map(([key, count]) => ({ count, key }))
    .sort(
      (left, right) =>
        right.count - left.count ||
        reactionOrder.indexOf(left.key) - reactionOrder.indexOf(right.key),
    );
}

/** The stored reactions of one person as summary entries. */
export function chatReactionEntries(
  userID: string,
  reaction: ChatMessageReaction | undefined,
): ChatReactionEntry[] {
  if (!reaction) return [];
  return Object.entries(reaction.counts).flatMap(([key, count]) =>
    isChatReactionKey(key) && typeof count === "number" && count > 0
      ? [{ count, key, userID }]
      : [],
  );
}

/**
 * Folds reaction entries into the badge under a bubble and the "who reacted"
 * list. Zalo sums every tap, so the total counts taps, not people.
 */
export function summarizeChatReactions(
  entries: readonly ChatReactionEntry[],
  viewerID: string,
  viewerLast: ChatReactionKey | null = null,
): ChatReactionSummary {
  const byUser = new Map<string, Map<ChatReactionKey, number>>();
  for (const entry of entries) {
    const count = entry.count ?? 1;
    if (
      !entry.userID ||
      !isChatReactionKey(entry.key) ||
      !Number.isInteger(count) ||
      count <= 0
    ) {
      continue;
    }
    const counts = byUser.get(entry.userID) ?? new Map();
    counts.set(entry.key, (counts.get(entry.key) ?? 0) + count);
    byUser.set(entry.userID, counts);
  }
  const totals = new Map<ChatReactionKey, number>();
  const people: ChatReactionPerson[] = [];
  for (const [userID, counts] of byUser) {
    let total = 0;
    for (const [key, count] of counts) {
      totals.set(key, (totals.get(key) ?? 0) + count);
      total += count;
    }
    people.push({ counts: sortCounts(counts), total, userID });
  }
  people.sort(
    (left, right) =>
      Number(right.userID === viewerID) - Number(left.userID === viewerID) ||
      right.total - left.total,
  );
  const counts = sortCounts(totals);
  const mine = people.find((person) => person.userID === viewerID) ?? null;
  const reacted = mine !== null;
  return {
    counts,
    keys: counts.map((item) => item.key),
    mine,
    people,
    quick: reacted
      ? (viewerLast ?? mine.counts[0]?.key ?? CHAT_DEFAULT_QUICK_REACTION)
      : CHAT_DEFAULT_QUICK_REACTION,
    reacted,
    total: counts.reduce((sum, item) => sum + item.count, 0),
  };
}

/**
 * MSG-SYNC-02 (ADR-0048 v2 §3): a reaction change the viewer made that the
 * server has not confirmed yet — taps of one key, or "remove mine".
 */
export type ChatReactionDelta =
  | {
      readonly kind: "add";
      readonly key: ChatReactionKey;
      readonly taps: number;
    }
  | { readonly kind: "clear" };

function countsMap(
  counts: Readonly<Partial<Record<string, number>>> | undefined,
): Map<ChatReactionKey, number> {
  const result = new Map<ChatReactionKey, number>();
  for (const [key, count] of Object.entries(counts ?? {})) {
    if (isChatReactionKey(key) && Number.isInteger(count) && (count ?? 0) > 0) {
      result.set(key, count as number);
    }
  }
  return result;
}

function sumCounts(counts: ReadonlyMap<ChatReactionKey, number>) {
  let total = 0;
  for (const count of counts.values()) total += count;
  return total;
}

/**
 * The reactions the viewer sees right now: the server projection with the
 * viewer's unconfirmed deltas applied in order, clamped like the server at
 * 99 taps per viewer and message. The quick button shows the newest key.
 */
export function chatReactionSummary(
  server: MessageReactionsSummary | undefined,
  deltas: readonly ChatReactionDelta[],
  viewerID: string,
): ChatReactionSummary {
  const totals = countsMap(server?.counts);
  const mine = countsMap(server?.mine.counts);
  let last: ChatReactionKey | null =
    server?.mine.last &&
    isChatReactionKey(server.mine.last) &&
    mine.has(server.mine.last)
      ? server.mine.last
      : null;
  for (const delta of deltas) {
    if (delta.kind === "clear") {
      for (const [key, count] of mine) {
        const left = (totals.get(key) ?? 0) - count;
        if (left > 0) totals.set(key, left);
        else totals.delete(key);
      }
      mine.clear();
      last = null;
      continue;
    }
    if (!isChatReactionKey(delta.key)) continue;
    const applied = Math.min(
      Math.max(0, Math.floor(delta.taps)),
      CHAT_REACTION_MAX_TAPS - sumCounts(mine),
    );
    if (applied <= 0) continue;
    mine.set(delta.key, (mine.get(delta.key) ?? 0) + applied);
    totals.set(delta.key, (totals.get(delta.key) ?? 0) + applied);
    last = delta.key;
  }
  const counts = sortCounts(totals);
  const mineCounts = sortCounts(mine);
  const mineTotal = sumCounts(mine);
  const person: ChatReactionPerson | null =
    mineTotal > 0
      ? { counts: mineCounts, total: mineTotal, userID: viewerID }
      : null;
  return {
    counts,
    keys: counts.map((item) => item.key),
    mine: person,
    people: person ? [person] : [],
    quick: person
      ? (last ?? mineCounts[0]?.key ?? CHAT_DEFAULT_QUICK_REACTION)
      : CHAT_DEFAULT_QUICK_REACTION,
    reacted: person !== null,
    total: counts.reduce((sum, item) => sum + item.count, 0),
  };
}

/** True once the viewer cannot add another tap to this message. */
export function chatReactionCapReached(summary: ChatReactionSummary) {
  return (summary.mine?.total ?? 0) >= CHAT_REACTION_MAX_TAPS;
}

/**
 * Queues one more delta behind the unsent ones of a message: consecutive
 * taps of the same key merge (still clamped at 99) and "remove mine"
 * replaces every unsent tap, since the server would undo them anyway.
 */
export function queueChatReactionDelta(
  queued: readonly ChatReactionDelta[],
  delta: ChatReactionDelta,
): ChatReactionDelta[] {
  if (delta.kind === "clear") return [{ kind: "clear" }];
  const previous = queued[queued.length - 1];
  if (previous?.kind === "add" && previous.key === delta.key) {
    return [
      ...queued.slice(0, -1),
      {
        kind: "add",
        key: delta.key,
        taps: Math.min(CHAT_REACTION_MAX_TAPS, previous.taps + delta.taps),
      },
    ];
  }
  return [...queued, delta];
}
