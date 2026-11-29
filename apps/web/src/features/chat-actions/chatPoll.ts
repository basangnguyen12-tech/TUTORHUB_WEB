import {
  APIRequestError,
  type PollEmbed,
  type PollEmbedInput,
} from "@tutorhub/api-client";
import type { TranslationKey } from "../../app/i18n";

/**
 * MSG-ACTIONS-ZALO-01: polls without a schema change. A poll travelled
 * inside the plain `content` of an ordinary message as a small fenced block:
 *
 *     ::: poll multiple            (or "::: poll single")
 *     Đi tham quan ở đâu?          one-line question, ≤ 200 characters
 *     - Đà Lạt                     2–10 options, ≤ 120 characters each
 *     - Vũng Tàu
 *     :::
 *
 * MSG-SYNC-03 (ADR-0048 v2 §4): polls are server state now
 * (`ActiveMessage.poll`, sent as a `poll` embed). The parser below stays for
 * history only: such a message renders as a read-only card that no longer
 * takes votes, and it is never forwarded (D6). Anything that does not match
 * this shape exactly is not a poll and renders as ordinary text.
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

/** Preview / search / quote text: "[Poll] Question". */
export function chatPollSummary(poll: { question: string }, prefix: string) {
  return `${prefix} ${poll.question}`;
}

/** Copy text: the summary plus one "- option" line per option. */
export function chatPollCopyText(poll: ChatPoll, prefix: string) {
  return [
    chatPollSummary(poll, prefix),
    ...poll.options.map((option) => `- ${option}`),
  ].join("\n");
}

/* ---------- MSG-SYNC-03: server polls ---------- */

/** The option labels of a server poll, in index order. */
export function chatPollLabels(poll: PollEmbed): string[] {
  return [...poll.options]
    .sort((left, right) => left.index - right.index)
    .map((option) => option.label);
}

/** Copy text of a server poll: the summary plus one line per option. */
export function chatServerPollCopyText(poll: PollEmbed, prefix: string) {
  return [
    chatPollSummary(poll, prefix),
    ...chatPollLabels(poll).map((label) => `- ${label}`),
  ].join("\n");
}

/** Poll deadlines run from 5 minutes to 30 days after sending (server). */
export const CHAT_POLL_DEADLINE_MIN_MS = 5 * 60 * 1000;
export const CHAT_POLL_DEADLINE_MAX_MS = 30 * 24 * 60 * 60 * 1000;

/** Quick deadline choices of the ⚙️ settings, Zalo-style. */
export const CHAT_POLL_DEADLINE_PRESETS = Object.freeze([
  { id: "15m", ms: 15 * 60 * 1000 },
  { id: "1h", ms: 60 * 60 * 1000 },
  { id: "1d", ms: 24 * 60 * 60 * 1000 },
  { id: "7d", ms: 7 * 24 * 60 * 60 * 1000 },
] as const);

export type ChatPollDeadlinePreset =
  (typeof CHAT_POLL_DEADLINE_PRESETS)[number]["id"];

/**
 * A deadline the server would accept, with one minute of slack on the
 * near side for the time the request takes.
 */
export function chatPollDeadlineProblem(
  deadline: number,
  now: number,
): "invalid" | "too-soon" | "too-late" | null {
  if (!Number.isFinite(deadline)) return "invalid";
  if (deadline - now < CHAT_POLL_DEADLINE_MIN_MS + 60 * 1000) {
    return "too-soon";
  }
  if (deadline - now > CHAT_POLL_DEADLINE_MAX_MS) return "too-late";
  return null;
}

/** `YYYY-MM-DDTHH:mm` in local time, for `<input type="datetime-local">`. */
export function toDateTimeLocalValue(time: number) {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parses a `datetime-local` value as local time (NaN when empty). */
export function parseDateTimeLocalValue(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/u.test(value)) return Number.NaN;
  return new Date(value).getTime();
}

/** The settings of the ⚙️ block of Create poll (ADR-0048 v2 D2–D8). */
export interface ChatPollSettings {
  readonly allowMemberOptions: boolean;
  readonly allowMultiple: boolean;
  /** ISO deadline, when one is set. */
  readonly closesAt?: string;
  readonly hideResultsUntilVoted: boolean;
  /** "Hide voters": anonymous instead of the Zalo default, public. */
  readonly hideVoters: boolean;
  readonly pinOnCreate: boolean;
}

/** The `poll` embed of SendMessageRequest for a validated draft. */
export function buildChatPollEmbed(
  poll: ChatPoll,
  settings: ChatPollSettings,
): PollEmbedInput {
  return {
    kind: "poll",
    question: normalizeChatPollText(poll.question),
    options: poll.options.map(normalizeChatPollText),
    allow_multiple: settings.allowMultiple,
    voter_visibility: settings.hideVoters ? "anonymous" : "public",
    hide_results_until_voted: settings.hideResultsUntilVoted,
    allow_member_options: settings.allowMemberOptions,
    ...(settings.closesAt ? { closes_at: settings.closesAt } : {}),
    pin_on_create: settings.pinOnCreate,
  };
}

/** Whether a new option reads like one the poll already has. */
export function isDuplicateChatPollOption(
  labels: readonly string[],
  candidate: string,
) {
  const folded = foldOption(candidate);
  return labels.some((label) => foldOption(label) === folded);
}

export type ChatPollAction = "add" | "close" | "vote";

/** MSG-SYNC-03: the sentence a failed vote, new option or close shows. */
export function chatPollProblemKey(
  error: unknown,
  action: ChatPollAction,
): TranslationKey {
  if (error instanceof APIRequestError) {
    switch (error.problem?.code) {
      case "poll_closed":
        return "chatActions.pollClosedError";
      case "poll_option_duplicate":
        return "chatActions.pollOptionDuplicate";
      case "poll_option_limit_reached":
        return "chatActions.pollOptionLimit";
      case "poll_options_locked":
        return "chatActions.pollOptionsLocked";
      case "poll_close_forbidden":
        return "chatActions.pollCloseForbidden";
      case "message_deleted":
      case "message_not_found":
        return "chatActions.pollUnavailable";
      default:
        break;
    }
    if (error.status === 404) return "chatActions.pollUnavailable";
    if (error.status === 403) {
      return action === "close"
        ? "chatActions.pollCloseForbidden"
        : "chatActions.pollVoteForbidden";
    }
    if (error.status === 429) return "chatActions.pollRateLimited";
  }
  return "chatActions.pollActionFailed";
}

/** Whole days, hours, minutes and seconds left of a countdown. */
export function chatPollRemainingParts(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
  };
}
