import type {
  LavieActiveExamLock,
  LavieClass,
  LavieClassDocument,
  LavieDailyUsage,
  LavieExamLockMode,
  LavieRunClassDocument,
} from "@tutorhub/api-client";

/**
 * LAVIE-04B: pure rules for Lavie in a class — class documents chosen for a
 * question, page text budgets, exam locks and the class policy form. The
 * server enforces every one of them again; these only keep the UI honest.
 */

/** Class documents that may go with one question. */
export const LAVIE_CLASS_DOCUMENT_LIMIT = 3;
/** Page text a student's browser may supply for one run (all documents). */
export const LAVIE_RUN_PAGES_BYTES = 200 * 1024;
/** Staff index writes: pages and UTF-8 bytes per request, bytes per page. */
export const LAVIE_INDEX_BATCH_PAGES = 150;
export const LAVIE_INDEX_BATCH_BYTES = 600 * 1024;
export const LAVIE_INDEX_PAGE_BYTES = 16 * 1024;
/** Pages past this number are never indexed or sent (server rule). */
export const LAVIE_MAX_PAGE_NUMBER = 300;
/** Class custom instructions, counted in UTF-8 bytes. */
export const LAVIE_CLASS_INSTRUCTIONS_BYTES = 2048;
/** "Send to teacher" note, counted in characters. */
export const LAVIE_SHARE_NOTE_LIMIT = 500;
/** Quick exam-lock durations, in minutes from now. */
export const LAVIE_EXAM_LOCK_PRESETS = [30, 45, 60, 90, 120] as const;

const encoder = new TextEncoder();

export function utf8Bytes(text: string) {
  return encoder.encode(text).byteLength;
}

/** The longest prefix of `text` within `limit` UTF-8 bytes. */
export function utf8Clip(text: string, limit: number) {
  const bytes = encoder.encode(text);
  if (bytes.byteLength <= limit) return text;
  let end = Math.max(0, limit);
  while (end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80) end -= 1;
  return new TextDecoder().decode(bytes.subarray(0, end));
}

/**
 * Page text as the server accepts it: no control characters other than
 * tab and newlines, runs of spaces folded, at most `limit` bytes.
 */
export function cleanPageText(text: string, limit: number) {
  let clean = "";
  for (const character of text.normalize("NFC")) {
    const code = character.codePointAt(0) ?? 0;
    const control = code < 0x20 || (code >= 0x7f && code < 0xa0);
    if (!control || character === "\n" || character === "\t")
      clean += character;
    else if (character === "\r" || character === "\f") clean += "\n";
    else clean += " ";
  }
  return utf8Clip(
    clean
      .replace(/[ \t]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    limit,
  );
}

export interface LaviePageText {
  page_number: number;
  text: string;
}

/**
 * Staff index batches: ≤ 150 pages and ≤ 600 KiB of UTF-8 each, pages in
 * order. Every page is sent (an empty one too), so the index counts it.
 */
export function batchIndexPages(
  pages: readonly LaviePageText[],
  maxPages = LAVIE_INDEX_BATCH_PAGES,
  maxBytes = LAVIE_INDEX_BATCH_BYTES,
): LaviePageText[][] {
  const batches: LaviePageText[][] = [];
  let current: LaviePageText[] = [];
  let size = 0;
  for (const source of pages
    .filter((page) => page.page_number <= LAVIE_MAX_PAGE_NUMBER)
    .sort((a, b) => a.page_number - b.page_number)) {
    const page = {
      page_number: source.page_number,
      text: utf8Clip(source.text, LAVIE_INDEX_PAGE_BYTES),
    };
    const bytes = utf8Bytes(page.text);
    if (
      current.length > 0 &&
      (current.length >= maxPages || size + bytes > maxBytes)
    ) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(page);
    size += bytes;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

/** Lower-case words of the question (as the server ranks pages). */
export function questionTerms(question: string) {
  const terms: string[] = [];
  for (const word of question.toLocaleLowerCase().split(/\s+/)) {
    const term = word.replace(/^[.,?!:;()[\]"']+|[.,?!:;()[\]"']+$/g, "");
    if (term && !terms.includes(term)) terms.push(term);
    if (terms.length === 32) break;
  }
  return terms;
}

export interface LavieSelectedDocument {
  fileID: string;
  /** Pages read in this browser (documents without a staff index). */
  pages: readonly LaviePageText[] | null;
}

/**
 * The `class_documents` of a run. Documents with a staff index send only
 * their ID (the server ranks the confirmed pages). Pages read here are
 * ranked like the server does (question terms, then page order) and kept
 * within 200 KiB across all documents.
 */
export function runClassDocuments(
  selected: readonly LavieSelectedDocument[],
  question: string,
  budget = LAVIE_RUN_PAGES_BYTES,
): LavieRunClassDocument[] {
  const terms = questionTerms(question);
  const candidates: {
    fileID: string;
    page: LaviePageText;
    bytes: number;
    order: number;
    score: number;
  }[] = [];
  let order = 0;
  for (const document of selected) {
    for (const page of document.pages ?? []) {
      if (!page.text.trim() || page.page_number > LAVIE_MAX_PAGE_NUMBER)
        continue;
      const body = page.text.toLocaleLowerCase();
      candidates.push({
        bytes: utf8Bytes(page.text),
        fileID: document.fileID,
        order: (order += 1),
        page,
        score: terms.filter((term) => body.includes(term)).length,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.order - b.order);
  const kept = new Map<string, LaviePageText[]>();
  let remaining = budget;
  for (const candidate of candidates) {
    if (candidate.bytes > remaining) continue;
    remaining -= candidate.bytes;
    const pages = kept.get(candidate.fileID) ?? [];
    pages.push(candidate.page);
    kept.set(candidate.fileID, pages);
  }
  return selected.map((document) => {
    const pages = kept.get(document.fileID);
    if (document.pages === null || !pages?.length)
      return { file_id: document.fileID };
    return {
      file_id: document.fileID,
      pages: [...pages].sort((a, b) => a.page_number - b.page_number),
    };
  });
}

/** Whether a class document can be chosen (legacy files cannot). */
export function classDocumentSelectable(document: LavieClassDocument) {
  return document.page_count !== null;
}

export function classDocumentIndexed(document: LavieClassDocument) {
  return document.indexed_pages > 0;
}

/* ---------- Exam lock ---------- */

export interface LavieExamLockView {
  mode: LavieActiveExamLock["mode"];
  classID: string;
  classTitle: string;
  /** Epoch ms (client clock) when the lock ends. */
  until: number;
}

/**
 * The lock in force for this user. `remaining_seconds` is counted from the
 * moment the usage was fetched, so a skewed device clock does not matter.
 * A `403 exam_locked` seen on send (`fallback`) covers the time until the
 * usage is refetched.
 */
export function activeExamLock(
  usage: LavieDailyUsage | undefined,
  fetchedAt: number,
  fallback: LavieExamLockView | null,
  now: number,
): LavieExamLockView | null {
  const lock = usage?.active_exam_lock;
  const fromUsage: LavieExamLockView | null = lock
    ? {
        classID: lock.class_id,
        classTitle: lock.class_title,
        mode: lock.mode,
        until: fetchedAt + lock.remaining_seconds * 1000,
      }
    : null;
  const live = [fromUsage, fallback].filter(
    (item): item is LavieExamLockView => item !== null && item.until > now,
  );
  // Locked wins over hints only; then the later end.
  live.sort(
    (a, b) =>
      Number(b.mode === "locked") - Number(a.mode === "locked") ||
      b.until - a.until,
  );
  return live[0] ?? null;
}

export type LavieSolveLock =
  | { kind: "organization" }
  | { kind: "exam"; classTitle: string }
  | { kind: "class"; classTitle: string }
  | { kind: "server" };

/**
 * Why "Full solution" is unavailable right now, if it is: the workspace
 * turned it off for students, an exam allows hints only, or the class of
 * this conversation turned full solutions off for its students (staff of
 * that class keep it).
 */
export function solveLock(input: {
  organizationLocked: boolean;
  examLock: LavieExamLockView | null;
  classroom: Pick<LavieClass, "class_title" | "role" | "policy"> | null;
  serverRefused: boolean;
}): LavieSolveLock | null {
  if (input.organizationLocked) return { kind: "organization" };
  if (input.examLock)
    return { kind: "exam", classTitle: input.examLock.classTitle };
  const classroom = input.classroom;
  if (
    classroom &&
    classroom.role === "student" &&
    !classroom.policy.allow_full_solutions
  )
    return { kind: "class", classTitle: classroom.class_title };
  return input.serverRefused ? { kind: "server" } : null;
}

/** A class's lock still in force by its policy (picker badge). */
export function classLockActive(classroom: LavieClass, now: number) {
  const until = classroom.policy.exam_lock_until
    ? Date.parse(classroom.policy.exam_lock_until)
    : Number.NaN;
  return (
    classroom.policy.exam_lock_mode !== "off" &&
    Number.isFinite(until) &&
    until > now
  );
}

/* ---------- Policy form ---------- */

/** `YYYY-MM-DDTHH:mm` in local time, for `<input type="datetime-local">`. */
export function toDatetimeLocal(time: number) {
  const date = new Date(time);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Epoch ms of a `datetime-local` value (local time), or NaN. */
export function fromDatetimeLocal(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return Number.NaN;
  const [, year, month, day, hour, minute] = match.map(Number) as number[];
  const date = new Date(
    year ?? 0,
    (month ?? 1) - 1,
    day ?? 1,
    hour ?? 0,
    minute ?? 0,
  );
  return date.getTime();
}

export interface LaviePolicyDraft {
  allowFullSolutions: boolean;
  mode: LavieExamLockMode;
  /** `datetime-local` text; ignored when `mode` is off. */
  until: string;
  instructions: string;
}

export type LaviePolicyProblem = "untilMissing" | "untilPast" | "tooLong";

export function policyDraftProblem(
  draft: LaviePolicyDraft,
  now: number,
): LaviePolicyProblem | null {
  if (utf8Bytes(draft.instructions) > LAVIE_CLASS_INSTRUCTIONS_BYTES)
    return "tooLong";
  if (draft.mode === "off") return null;
  const until = fromDatetimeLocal(draft.until);
  if (!Number.isFinite(until)) return "untilMissing";
  if (until <= now) return "untilPast";
  return null;
}

/* ---------- Reading a class PDF in this browser ---------- */

export type LavieClassDocumentErrorKind =
  "forbidden" | "tooLarge" | "integrity" | "network" | "parse" | "error";

/** Why a class PDF could not be read (thrown by the lazy reader). */
export class LavieClassDocumentError extends Error {
  readonly kind: LavieClassDocumentErrorKind;

  constructor(kind: LavieClassDocumentErrorKind) {
    super(`lavie_class_document_${kind}`);
    this.name = "LavieClassDocumentError";
    this.kind = kind;
  }
}

export function classDocumentErrorKind(
  error: unknown,
): LavieClassDocumentErrorKind {
  return error instanceof LavieClassDocumentError ? error.kind : "error";
}

export interface LavieReadProgress {
  phase: "download" | "read";
  done: number;
  total: number;
}
