import type {
  LavieAttachment,
  LavieDailyUsage,
  LavieMessage,
  LavieMessageQuote,
  LavieMode,
  LavieThread,
  TenantCapabilities,
} from "@tutorhub/api-client";
import type { KeyboardEvent } from "react";
import { isLavieRunActive, type LavieRunShape } from "./lavieRunStore";

/** Pure view rules for LAVIE-01B (modes, turns, history groups). */

/** True while an IME (Vietnamese Telex/VNI, CJK…) is still composing. */
export function isComposingKey(event: KeyboardEvent<HTMLElement>) {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

export const LAVIE_TEXT_LIMIT = 16_000;
export const LAVIE_COUNTER_FROM = 14_000;
export const LAVIE_TITLE_LIMIT = 60;

export type LavieRole = "org_admin" | "teacher" | "student" | "guest";

/** Students start in Tutor (Socratic); teachers and admins in Full solution. */
export function defaultLavieMode(role: LavieRole | undefined): LavieMode {
  return role === "teacher" || role === "org_admin" ? "solve" : "tutor";
}

/** Full solutions are hidden for students when the workspace turns them off. */
export function isSolveLocked(
  role: LavieRole | undefined,
  features: TenantCapabilities["features"] | undefined,
) {
  return (
    role === "student" &&
    features?.lavie_student_full_solutions?.enabled === false
  );
}

export interface LavieDeepAllowance {
  remaining: number;
  limit: number;
}

export function deepAllowance(
  usage: LavieDailyUsage | undefined,
): LavieDeepAllowance | null {
  if (!usage) return null;
  const limit = Math.max(0, usage.deep_runs.limit);
  return { limit, remaining: Math.max(0, limit - usage.deep_runs.used) };
}

export function resolveLavieMode(
  requested: LavieMode | null | undefined,
  fallback: LavieMode,
  solveLocked: boolean,
  deep: LavieDeepAllowance | null,
): LavieMode {
  let mode = requested ?? fallback;
  if (mode === "solve" && solveLocked) mode = "tutor";
  if (mode === "deep" && deep?.remaining === 0)
    mode = solveLocked || fallback === "tutor" ? "tutor" : "solve";
  return mode;
}

export type LavieTurnItem =
  | { type: "message"; message: LavieMessage }
  | {
      type: "pending-user";
      key: string;
      text: string;
      attachments: readonly LavieAttachment[];
      quote: LavieMessageQuote | null;
    }
  | { type: "run"; key: string };

/**
 * The visible turns: the saved path, with the run in progress laid over the
 * point where it branches off (after its base path).
 */
export function buildLavieTurns(
  path: readonly LavieMessage[],
  run: LavieRunShape | null,
  /** On the welcome route until the URL names the new thread. */
  awaitingThread = false,
): LavieTurnItem[] {
  const saved = path.map((message): LavieTurnItem => ({
    type: "message",
    message,
  }));
  if (!run) return saved;
  const savedAnswer =
    run.assistantMessageID !== null &&
    path.some((message) => message.id === run.assistantMessageID);
  if (
    !awaitingThread &&
    !isLavieRunActive(run) &&
    (savedAnswer || run.reconciled)
  )
    return saved;

  const items: LavieTurnItem[] = path
    .filter((message) => run.basePathIDs.includes(message.id))
    .map((message) => ({ type: "message", message }));
  if (run.action !== "regenerate") {
    items.push(
      run.userMessage
        ? { type: "message", message: run.userMessage }
        : {
            type: "pending-user",
            key: `${run.key}:user`,
            text: run.userText,
            attachments: run.userAttachments,
            quote: run.userQuote,
          },
    );
  }
  items.push(
    run.completedMessage
      ? { type: "message", message: run.completedMessage }
      : { type: "run", key: `${run.key}:answer` },
  );
  return items;
}

/** The answer a follow-up question continues from. */
export function lastAssistantID(path: readonly LavieMessage[]) {
  for (let index = path.length - 1; index >= 0; index -= 1) {
    const message = path[index];
    if (message?.role === "assistant") return message.id;
  }
  return undefined;
}

/** IDs of the path before `messageID` (exclusive). */
export function pathBefore(path: readonly LavieMessage[], messageID: string) {
  const index = path.findIndex((message) => message.id === messageID);
  return (index < 0 ? path : path.slice(0, index)).map((message) => message.id);
}

export function branchPosition(message: LavieMessage) {
  const total = message.sibling_ids.length;
  const index = message.sibling_ids.indexOf(message.id);
  return { index: index < 0 ? 1 : index + 1, total };
}

export type LavieThreadGroup = "pinned" | "today" | "week" | "older";

function startOfDay(time: number) {
  const date = new Date(time);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function groupLavieThreads(
  threads: readonly LavieThread[],
  now: number,
): { group: LavieThreadGroup; threads: LavieThread[] }[] {
  const today = startOfDay(now);
  const weekAgo = today - 7 * 24 * 60 * 60 * 1000;
  const groups: Record<LavieThreadGroup, LavieThread[]> = {
    pinned: [],
    today: [],
    week: [],
    older: [],
  };
  for (const thread of threads) {
    if (thread.pinned_at) {
      groups.pinned.push(thread);
      continue;
    }
    const last = Date.parse(thread.last_message_at);
    if (Number.isFinite(last) && last >= today) groups.today.push(thread);
    else if (Number.isFinite(last) && last >= weekAgo) groups.week.push(thread);
    else groups.older.push(thread);
  }
  return (["pinned", "today", "week", "older"] as const)
    .filter((group) => groups[group].length > 0)
    .map((group) => ({ group, threads: groups[group] }));
}

export type LavieDayPart = "morning" | "afternoon" | "evening";

export function dayPart(hour: number): LavieDayPart {
  if (hour >= 4 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  return "evening";
}

/** Formats a countdown as m:ss (or h:mm:ss). */
export function formatCountdown(seconds: number) {
  const total = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}
