import {
  APIRequestError,
  type LavieActionPayload,
  type LavieActionProposal,
  type LavieMistake,
  type LavieSkillExecution,
  type LavieSubject,
  type LavieThreadDetail,
} from "@tutorhub/api-client";
import type { TranslationKey } from "../../app/i18n";

/**
 * LAVIE-07B (FR-LAVIE-10): pure helpers for read-only skills, class action
 * proposals, the opt-in learning memory and the mistake notebook. Every
 * limit mirrors the LAVIE-07A server, which checks all of them again.
 */

export const LAVIE_SUBJECTS = [
  "math",
  "physics",
  "chemistry",
  "biology",
  "literature",
  "english",
  "history",
  "geography",
  "informatics",
  "general",
] as const satisfies readonly LavieSubject[];

export const subjectLabels: Record<LavieSubject, TranslationKey> = {
  math: "lavie.subjectMath",
  physics: "lavie.subjectPhysics",
  chemistry: "lavie.subjectChemistry",
  biology: "lavie.subjectBiology",
  literature: "lavie.subjectLiterature",
  english: "lavie.subjectEnglish",
  history: "lavie.subjectHistory",
  geography: "lavie.subjectGeography",
  informatics: "lavie.subjectInformatics",
  general: "lavie.subjectGeneral",
};

export function isLavieSubject(value: string): value is LavieSubject {
  return (LAVIE_SUBJECTS as readonly string[]).includes(value);
}

export const LAVIE_MEMORY_LIMIT = 280;
export const LAVIE_MEMORY_MAX_ITEMS = 50;
export const LAVIE_MISTAKE_TOPIC_LIMIT = 160;
export const LAVIE_MISTAKE_TEXT_LIMIT = 600;
export const LAVIE_ANNOUNCEMENT_TITLE_LIMIT = 120;
export const LAVIE_ANNOUNCEMENT_LIMIT = 3000;
export const LAVIE_POLL_QUESTION_LIMIT = 200;
export const LAVIE_POLL_OPTION_LIMIT = 120;
export const LAVIE_POLL_MIN_OPTIONS = 2;
export const LAVIE_POLL_MAX_OPTIONS = 10;
export const LAVIE_SESSION_TITLE_LIMIT = 120;
/** Due dates of the notebook follow the server's day (ADR-0049). */
export const LAVIE_REVIEW_TIMEZONE = "Asia/Ho_Chi_Minh";

/** Characters as the server counts them (Unicode code points). */
export function charCount(text: string) {
  return [...text].length;
}

/** The first `limit` code points (never cuts a surrogate pair). */
export function clip(text: string, limit: number) {
  const chars = [...text];
  return chars.length <= limit ? text : chars.slice(0, limit).join("");
}

function hasControl(text: string) {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code === 9 || code === 10 || code === 13) continue;
    if (code < 32 || (code >= 127 && code <= 159)) return true;
  }
  return false;
}

/** 1..limit characters after trimming, no control characters. */
export function validLearningText(text: string, limit: number) {
  const value = text.trim();
  return value !== "" && charCount(value) <= limit && !hasControl(value);
}

// ---------- Skills ----------

/** LAVIE-UI-REDESIGN-01: which monochrome icon a skill badge shows. */
export type LavieSkillIcon = "schedule" | "classes" | "board";

export interface LavieSkillView {
  icon: LavieSkillIcon;
  label: TranslationKey;
  status: LavieSkillExecution["status"];
  count: number;
}

const skillIcons: Record<LavieSkillExecution["skill"], LavieSkillIcon> = {
  list_upcoming_schedule: "schedule",
  list_my_classes: "classes",
  list_class_pins_and_polls: "board",
};

const skillLabels: Record<LavieSkillExecution["skill"], TranslationKey> = {
  list_upcoming_schedule: "lavie.skillSchedule",
  list_my_classes: "lavie.skillClasses",
  list_class_pins_and_polls: "lavie.skillBoard",
};

/** One badge per skill run, in the order the server ran them. */
export function skillViews(
  executions: readonly LavieSkillExecution[] | undefined,
): LavieSkillView[] {
  return (executions ?? []).map((item) => ({
    count: item.status === "completed" ? item.item_count : 0,
    icon: skillIcons[item.skill],
    label: skillLabels[item.skill],
    status: item.status,
  }));
}

// ---------- Class action proposals ----------

export type LavieActionDraft =
  | {
      kind: "class_announcement";
      title: string;
      content: string;
      pin: boolean;
    }
  | {
      kind: "class_poll";
      question: string;
      options: string[];
      pin: boolean;
    }
  | {
      kind: "class_session";
      title: string;
      /** Wall-clock `YYYY-MM-DDTHH:mm` in `timezone`. */
      start: string;
      end: string;
      timezone: string;
    };

export function actionDraftOf(proposal: LavieActionProposal): LavieActionDraft {
  switch (proposal.kind) {
    case "class_announcement":
      return {
        content: proposal.payload.content,
        kind: proposal.kind,
        pin: proposal.payload.pin_on_create === true,
        title: proposal.payload.title ?? "",
      };
    case "class_poll":
      return {
        kind: proposal.kind,
        options: [...proposal.payload.options],
        pin: proposal.payload.pin_on_create === true,
        question: proposal.payload.question,
      };
    case "class_session": {
      const { ends_at, starts_at, timezone, title } = proposal.payload;
      return {
        end: civilFromInstant(ends_at, timezone),
        kind: proposal.kind,
        start: civilFromInstant(starts_at, timezone),
        timezone,
        title,
      };
    }
  }
}

export type LavieActionProblem =
  | "title"
  | "content"
  | "question"
  | "option"
  | "optionCount"
  | "optionDuplicate"
  | "start"
  | "end"
  | "range";

/** What keeps a draft from being sent (empty ⇒ it can be confirmed). */
export function actionDraftProblems(
  draft: LavieActionDraft,
): LavieActionProblem[] {
  const problems: LavieActionProblem[] = [];
  switch (draft.kind) {
    case "class_announcement":
      if (
        draft.title.trim() !== "" &&
        !validLearningText(draft.title, LAVIE_ANNOUNCEMENT_TITLE_LIMIT)
      )
        problems.push("title");
      if (!validLearningText(draft.content, LAVIE_ANNOUNCEMENT_LIMIT))
        problems.push("content");
      return problems;
    case "class_poll": {
      if (!validLearningText(draft.question, LAVIE_POLL_QUESTION_LIMIT))
        problems.push("question");
      if (
        draft.options.length < LAVIE_POLL_MIN_OPTIONS ||
        draft.options.length > LAVIE_POLL_MAX_OPTIONS
      )
        problems.push("optionCount");
      if (
        draft.options.some(
          (option) => !validLearningText(option, LAVIE_POLL_OPTION_LIMIT),
        )
      )
        problems.push("option");
      const keys = draft.options.map((option) => option.trim().toLowerCase());
      if (new Set(keys).size !== keys.length) problems.push("optionDuplicate");
      return problems;
    }
    case "class_session": {
      if (!validLearningText(draft.title, LAVIE_SESSION_TITLE_LIMIT))
        problems.push("title");
      const start = instantFromCivil(draft.start, draft.timezone);
      const end = instantFromCivil(draft.end, draft.timezone);
      if (!start) problems.push("start");
      if (!end) problems.push("end");
      if (start && end) {
        const span = Date.parse(end) - Date.parse(start);
        if (!(span > 0 && span <= 24 * 3_600_000)) problems.push("range");
      }
      return problems;
    }
  }
}

/**
 * The payload sent with "Xác nhận" after an edit: every value trimmed,
 * optional fields left out (the server refuses explicit `null`), `null`
 * when the draft is not valid.
 */
export function actionPayloadOf(
  draft: LavieActionDraft,
): LavieActionPayload | null {
  if (actionDraftProblems(draft).length > 0) return null;
  switch (draft.kind) {
    case "class_announcement": {
      const title = draft.title.trim();
      return {
        content: draft.content.trim(),
        ...(title ? { title } : {}),
        ...(draft.pin ? { pin_on_create: true } : {}),
      };
    }
    case "class_poll":
      return {
        options: draft.options.map((option) => option.trim()),
        question: draft.question.trim(),
        ...(draft.pin ? { pin_on_create: true } : {}),
      };
    case "class_session": {
      const starts = instantFromCivil(draft.start, draft.timezone);
      const ends = instantFromCivil(draft.end, draft.timezone);
      if (!starts || !ends) return null;
      return {
        ends_at: ends,
        starts_at: starts,
        timezone: draft.timezone,
        title: draft.title.trim(),
      };
    }
  }
}

/** The proposal with its decided copy, wherever the thread is cached. */
export function withDecidedAction(
  detail: LavieThreadDetail,
  messageID: string,
  decided: LavieActionProposal,
): LavieThreadDetail {
  return {
    ...detail,
    messages: detail.messages.map((message) =>
      message.id === messageID && message.action_proposals
        ? {
            ...message,
            action_proposals: message.action_proposals.map((item) =>
              item.id === decided.id ? decided : item,
            ),
          }
        : message,
    ),
  };
}

export type LavieActionErrorKind =
  | "forbidden"
  | "exam"
  | "decided"
  | "conflict"
  | "blocked"
  | "invalid"
  | "missing"
  | "unavailable"
  | "network";

export function actionErrorKind(error: unknown): LavieActionErrorKind {
  if (!(error instanceof APIRequestError))
    return error instanceof TypeError ? "unavailable" : "network";
  const code = error.problem?.code;
  if (error.status === 403)
    return code === "exam_locked" ? "exam" : "forbidden";
  if (error.status === 409)
    return code === "proposal_already_decided" ? "decided" : "conflict";
  if (error.status === 422)
    return code === "content_blocked" ? "blocked" : "invalid";
  if (error.status === 404) return "missing";
  return "unavailable";
}

// ---------- Time zones (no polyfill: Intl only) ----------

const zoneFormats = new Map<string, Intl.DateTimeFormat>();

function zoneFormat(timeZone: string) {
  let format = zoneFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
      minute: "2-digit",
      month: "2-digit",
      second: "2-digit",
      timeZone,
      year: "numeric",
    });
    zoneFormats.set(timeZone, format);
  }
  return format;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClock(epochMs: number, timeZone: string): WallClock {
  const parts: Record<string, number> = {};
  for (const part of zoneFormat(timeZone).formatToParts(epochMs)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return {
    day: parts.day ?? 1,
    hour: (parts.hour ?? 0) % 24,
    minute: parts.minute ?? 0,
    month: parts.month ?? 1,
    second: parts.second ?? 0,
    year: parts.year ?? 1970,
  };
}

/** Minutes the zone is ahead of UTC at that instant. */
function offsetMinutes(epochMs: number, timeZone: string) {
  const wall = wallClock(epochMs, timeZone);
  const asUTC = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  return Math.round((asUTC - Math.floor(epochMs / 1000) * 1000) / 60_000);
}

const pad = (value: number) => String(value).padStart(2, "0");

function civilOf(wall: WallClock) {
  return `${String(wall.year).padStart(4, "0")}-${pad(wall.month)}-${pad(wall.day)}T${pad(wall.hour)}:${pad(wall.minute)}`;
}

/** `YYYY-MM-DDTHH:mm` of an RFC 3339 instant in an IANA zone (or ""). */
export function civilFromInstant(instant: string, timeZone: string) {
  const epoch = Date.parse(instant);
  if (!Number.isFinite(epoch)) return "";
  try {
    return civilOf(wallClock(epoch, timeZone));
  } catch {
    return "";
  }
}

const civilPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * The RFC 3339 instant (`…T08:00:00+07:00`) of a wall-clock time in an
 * IANA zone, with the zone's own offset at that instant; `null` when the
 * input is invalid or the time does not exist there (a DST gap).
 */
export function instantFromCivil(civil: string, timeZone: string) {
  const match = civilPattern.exec(civil);
  if (!match) return null;
  const [year, month, day, hour, minute] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const local = Date.UTC(year, month - 1, day, hour, minute);
  try {
    let offset = offsetMinutes(local, timeZone);
    let epoch = local - offset * 60_000;
    const corrected = offsetMinutes(epoch, timeZone);
    if (corrected !== offset) {
      offset = corrected;
      epoch = local - offset * 60_000;
    }
    if (civilOf(wallClock(epoch, timeZone)) !== civil) return null;
    const sign = offset < 0 ? "-" : "+";
    const abs = Math.abs(offset);
    return `${civil}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
  } catch {
    return null;
  }
}

// ---------- Mistake notebook ----------

/** The calendar day (`YYYY-MM-DD`) of an instant in the review zone. */
function reviewDay(epochMs: number) {
  return civilOf(wallClock(epochMs, LAVIE_REVIEW_TIMEZONE)).slice(0, 10);
}

/** Due today (or overdue), the way the server counts `due_count`. */
export function isMistakeDue(mistake: LavieMistake, now: number) {
  const next = Date.parse(mistake.next_review_at);
  return (
    !mistake.archived &&
    Number.isFinite(next) &&
    reviewDay(next) <= reviewDay(now)
  );
}

/** Plain text of an answer for a summary: no tokens, fences or markers. */
export function plainAnswerText(content: string) {
  return content
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/\[\[(?:cite|artifact|image|action):[^\]]{0,120}\]\]/g, " ")
    .replace(/<lavie-[a-z]+\b[^>]*>[\s\S]*?(?:<\/lavie-[a-z]+>|$)/g, " ")
    .replace(/[-]/g, "")
    .replace(/[#>*_`~|]+/g, " ")
    .replace(/\$+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface LavieMistakeDraft {
  subject: LavieSubject;
  topic: string;
  prompt_summary: string;
  mistake_summary: string;
  correction_hint: string;
}

/** A first draft from a tutor turn, for the student to check and finish. */
export function mistakeDraftFrom(
  question: string,
  answer: string,
): LavieMistakeDraft {
  const asked = plainAnswerText(question);
  const firstLine = asked.split(/(?<=[.?!])\s/)[0] ?? asked;
  return {
    correction_hint: clip(plainAnswerText(answer), LAVIE_MISTAKE_TEXT_LIMIT),
    mistake_summary: "",
    prompt_summary: clip(asked, LAVIE_MISTAKE_TEXT_LIMIT),
    subject: "general",
    topic: clip(firstLine, 80),
  };
}

export type LavieMistakeField = keyof Omit<LavieMistakeDraft, "subject">;

export function mistakeDraftProblems(
  draft: LavieMistakeDraft,
): LavieMistakeField[] {
  const fields: [LavieMistakeField, number][] = [
    ["topic", LAVIE_MISTAKE_TOPIC_LIMIT],
    ["prompt_summary", LAVIE_MISTAKE_TEXT_LIMIT],
    ["mistake_summary", LAVIE_MISTAKE_TEXT_LIMIT],
    ["correction_hint", LAVIE_MISTAKE_TEXT_LIMIT],
  ];
  return fields
    .filter(([field, limit]) => !validLearningText(draft[field], limit))
    .map(([field]) => field);
}

export type LavieLearningErrorKind =
  | "version"
  | "limit"
  | "duplicate"
  | "blocked"
  | "invalid"
  | "forbidden"
  | "missing"
  | "unavailable"
  | "network";

/** Memory and notebook writes (412 / 409 / 422 / 403 …). */
export function learningErrorKind(error: unknown): LavieLearningErrorKind {
  if (!(error instanceof APIRequestError))
    return error instanceof TypeError ? "unavailable" : "network";
  const code = error.problem?.code;
  if (error.status === 412) return "version";
  if (error.status === 409)
    return code === "learning_limit"
      ? "limit"
      : code === "version_conflict"
        ? "duplicate"
        : "version";
  if (error.status === 422)
    return code === "content_blocked" ? "blocked" : "invalid";
  if (error.status === 403) return "forbidden";
  if (error.status === 404) return "missing";
  return "unavailable";
}
