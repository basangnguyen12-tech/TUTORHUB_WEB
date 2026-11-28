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

export interface ChatReactionEntry {
  readonly key: ChatReactionKey;
  readonly userID: string;
}

export interface ChatReactionSummary {
  /** Distinct reactions, most used first (ties keep Zalo order). */
  readonly keys: readonly ChatReactionKey[];
  readonly total: number;
  /** The viewer's own reaction, when they reacted. */
  readonly mine: ChatReactionKey | null;
}

/**
 * Folds reaction entries into the badge shown under a bubble. Each user
 * counts once (their last entry wins).
 */
export function summarizeChatReactions(
  entries: readonly ChatReactionEntry[],
  viewerID: string,
): ChatReactionSummary {
  const byUser = new Map<string, ChatReactionKey>();
  for (const entry of entries) {
    if (isChatReactionKey(entry.key) && entry.userID) {
      byUser.set(entry.userID, entry.key);
    }
  }
  const counts = new Map<ChatReactionKey, number>();
  for (const key of byUser.values()) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const order = CHAT_REACTIONS.map((item) => item.key);
  const keys = [...counts.keys()].sort(
    (left, right) =>
      (counts.get(right) ?? 0) - (counts.get(left) ?? 0) ||
      order.indexOf(left) - order.indexOf(right),
  );
  return {
    keys,
    total: byUser.size,
    mine: byUser.get(viewerID) ?? null,
  };
}
