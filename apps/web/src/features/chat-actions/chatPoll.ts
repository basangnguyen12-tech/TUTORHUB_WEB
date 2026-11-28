/**
 * MSG-ACTIONS-ZALO-01: polls without a schema change. A poll travels inside
 * the plain `content` of an ordinary message as a small fenced block, so
 * notifications and older clients still read it as text:
 *
 *     ::: poll multiple            (or "::: poll single")
 *     Đi tham quan ở đâu?          one-line question, ≤ 200 characters
 *     - Đà Lạt                     2–10 options, ≤ 120 characters each
 *     - Vũng Tàu
 *     :::
 *
 * The poll's identity is its message ID. Anything that does not match this
 * shape exactly is not a poll and renders as ordinary text.
 */

export const CHAT_POLL_QUESTION_MAX = 200;
export const CHAT_POLL_OPTION_MAX = 120;
export const CHAT_POLL_MIN_OPTIONS = 2;
export const CHAT_POLL_MAX_OPTIONS = 10;

export interface ChatPoll {
  readonly question: string;
  readonly options: readonly string[];
  /** Voters may pick several options. */
  readonly multiple: boolean;
}

const headerPattern = /^::: poll(?: (multiple|single))?[ \t]*$/u;
const closePattern = /^:::[ \t]*$/u;

function length(value: string) {
  return [...value].length;
}

/** One line, collapsed whitespace: what a poll field may hold. */
export function normalizeChatPollText(value: string) {
  return value.replace(/\s+/gu, " ").trim();
}

/** Cheap check before a full parse. */
export function mayBeChatPoll(content: string) {
  return content.startsWith("::: poll");
}

export function parseChatPoll(
  content: string | null | undefined,
): ChatPoll | null {
  if (!content || !mayBeChatPoll(content)) return null;
  const lines = content
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .split("\n");
  while (lines.length > 0 && (lines[lines.length - 1] ?? "").trim() === "") {
    lines.pop();
  }
  const header = headerPattern.exec(lines[0] ?? "");
  if (!header || !closePattern.test(lines[lines.length - 1] ?? "")) {
    return null;
  }
  const question = normalizeChatPollText(lines[1] ?? "");
  if (!question || length(question) > CHAT_POLL_QUESTION_MAX) return null;
  const optionLines = lines.slice(2, -1);
  if (
    optionLines.length < CHAT_POLL_MIN_OPTIONS ||
    optionLines.length > CHAT_POLL_MAX_OPTIONS
  ) {
    return null;
  }
  const options: string[] = [];
  for (const line of optionLines) {
    if (!line.startsWith("- ")) return null;
    const option = normalizeChatPollText(line.slice(2));
    if (!option || length(option) > CHAT_POLL_OPTION_MAX) return null;
    options.push(option);
  }
  return { multiple: header[1] !== "single", options, question };
}

export function serializeChatPoll(poll: ChatPoll): string {
  return [
    `::: poll ${poll.multiple ? "multiple" : "single"}`,
    normalizeChatPollText(poll.question),
    ...poll.options.map((option) => `- ${normalizeChatPollText(option)}`),
    ":::",
  ].join("\n");
}

function foldOption(value: string) {
  return normalizeChatPollText(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[Đđ]/gu, "d")
    .toLowerCase();
}

export type ChatPollDraftProblem =
  | "question-required"
  | "question-too-long"
  | "options-required"
  | "option-too-long"
  | "options-duplicate"
  | "options-too-many";

export type ChatPollDraftResult =
  | { readonly ok: true; readonly poll: ChatPoll }
  | { readonly ok: false; readonly problem: ChatPollDraftProblem };

/**
 * Validates the Create poll form: a question and at least two distinct
 * (accent- and case-insensitive) non-empty options. Empty option rows are
 * ignored.
 */
export function validateChatPollDraft(draft: {
  question: string;
  options: readonly string[];
  multiple: boolean;
}): ChatPollDraftResult {
  const question = normalizeChatPollText(draft.question);
  if (!question) return { ok: false, problem: "question-required" };
  if (length(question) > CHAT_POLL_QUESTION_MAX) {
    return { ok: false, problem: "question-too-long" };
  }
  const options = draft.options.map(normalizeChatPollText).filter(Boolean);
  if (options.length > CHAT_POLL_MAX_OPTIONS) {
    return { ok: false, problem: "options-too-many" };
  }
  if (options.some((option) => length(option) > CHAT_POLL_OPTION_MAX)) {
    return { ok: false, problem: "option-too-long" };
  }
  if (options.length < CHAT_POLL_MIN_OPTIONS) {
    return { ok: false, problem: "options-required" };
  }
  if (new Set(options.map(foldOption)).size !== options.length) {
    return { ok: false, problem: "options-duplicate" };
  }
  return { ok: true, poll: { multiple: draft.multiple, options, question } };
}

export interface ChatPollTally {
  /** Votes per option, in option order. */
  readonly counts: readonly number[];
  /** People who voted at least once. */
  readonly voters: number;
  /** The viewer's chosen option indexes. */
  readonly mine: readonly number[];
}

/**
 * Counts votes per option. `votesByUser` maps a voter to their option
 * indexes; out-of-range or repeated indexes are ignored, and a single-choice
 * poll keeps only each voter's first choice.
 */
export function tallyChatPoll(
  poll: ChatPoll,
  votesByUser: Readonly<Record<string, readonly number[]>>,
  viewerID: string,
): ChatPollTally {
  const counts = poll.options.map(() => 0);
  let voters = 0;
  let mine: number[] = [];
  for (const [userID, raw] of Object.entries(votesByUser)) {
    let choice = [...new Set(raw)].filter(
      (index) => Number.isInteger(index) && index >= 0 && index < counts.length,
    );
    if (!poll.multiple) choice = choice.slice(0, 1);
    if (choice.length === 0) continue;
    voters += 1;
    for (const index of choice) counts[index] = (counts[index] ?? 0) + 1;
    if (userID === viewerID) mine = [...choice].sort((a, b) => a - b);
  }
  return { counts, mine, voters };
}

/** Preview / search / quote text: "[Poll] Question". */
export function chatPollSummary(poll: ChatPoll, prefix: string) {
  return `${prefix} ${poll.question}`;
}

/** Copy text: the summary plus one "- option" line per option. */
export function chatPollCopyText(poll: ChatPoll, prefix: string) {
  return [
    chatPollSummary(poll, prefix),
    ...poll.options.map((option) => `- ${option}`),
  ].join("\n");
}
