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
