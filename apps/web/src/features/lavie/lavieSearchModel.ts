import type { LavieClass, LavieThread } from "@tutorhub/api-client";

/**
 * LAVIE-SEARCH-01: pure rules of the Lavie search panel (Claude / ChatGPT
 * search palette): accent-insensitive matching, highlighted matches, date
 * labels and the result sections of each tab.
 */

/** How long the panel waits after the last key before it asks the server. */
export const LAVIE_SEARCH_DEBOUNCE_MS = 250;
/** Rows a section of the "All" tab shows before "See all chats". */
export const LAVIE_SEARCH_ALL_THREADS = 6;
export const LAVIE_SEARCH_ALL_CLASSES = 4;

const MARKS = /\p{M}/gu;

/** One character folded for matching: lower case, no marks, đ → d. */
function foldChar(char: string) {
  return char
    .normalize("NFD")
    .replace(MARKS, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

/**
 * Folds text for matching, so "bac hai", "Bậc Hai" and "BẬC HAI" all find
 * "Phương trình bậc hai" (Vietnamese is often typed without its marks).
 */
export function foldSearchText(text: string) {
  return Array.from(text).map(foldChar).join("");
}

/** True when `query` (trimmed) appears in `text`, ignoring case and marks. */
export function matchesSearch(text: string, query: string) {
  const needle = foldSearchText(query.trim());
  return needle.length === 0 || foldSearchText(text).includes(needle);
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

/**
 * Splits `text` around the first match of `query`, ignoring case and marks;
 * the parts keep the original spelling.
 */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const needle = foldSearchText(query.trim());
  if (!needle) return [{ match: false, text }];
  const chars = Array.from(text);
  const starts: number[] = [];
  const ends: number[] = [];
  // owner[i]: the original character the i-th folded character comes from.
  const owner: number[] = [];
  let folded = "";
  let offset = 0;
  chars.forEach((char, index) => {
    starts.push(offset);
    offset += char.length;
    ends.push(offset);
    const piece = foldChar(char);
    for (let i = 0; i < piece.length; i += 1) owner.push(index);
    folded += piece;
  });
  const at = folded.indexOf(needle);
  if (at < 0) return [{ match: false, text }];
  const first = owner[at] ?? 0;
  let last = owner[at + needle.length - 1] ?? first;
  // Combining marks after the match (decomposed text) stay with it.
  while (last + 1 < chars.length && foldChar(chars[last + 1] ?? "") === "")
    last += 1;
  const from = starts[first] ?? 0;
  const to = ends[last] ?? text.length;
  return [
    { match: false, text: text.slice(0, from) },
    { match: true, text: text.slice(from, to) },
    { match: false, text: text.slice(to) },
  ].filter((part) => part.text.length > 0);
}

/**
 * ChatGPT / Messages list dates: the time today, "Yesterday", the weekday
 * within a week, then the day and month (and the year when it differs).
 */
export function lavieSearchDate(
  iso: string,
  now: Date,
  language: "vi" | "en",
  yesterday: string,
) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const locale = language === "vi" ? "vi-VN" : "en-US";
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayBefore = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  );
  const weekAgo = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 6,
  );
  if (date >= today)
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  if (date >= dayBefore) return yesterday;
  if (date >= weekAgo)
    return new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);
  const sameYear = date.getFullYear() === now.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: language === "vi" ? "numeric" : "short",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

/** The panel's shortcut keys: "Ctrl K", or "⌘ K" on Apple keyboards. */
export function lavieSearchShortcut(): readonly string[] {
  const platform =
    typeof navigator === "undefined"
      ? ""
      : `${navigator.platform} ${navigator.userAgent}`;
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? ["⌘", "K"] : ["Ctrl", "K"];
}

export type LavieSearchTab = "all" | "chats" | "classes";

export type LavieSearchAction = "new-chat" | "notebook" | "memory";

export type LavieSearchItem =
  | { kind: "thread"; key: string; thread: LavieThread }
  | { kind: "class"; key: string; classroom: LavieClass }
  | { kind: "action"; key: string; action: LavieSearchAction; label: string }
  | { kind: "more"; key: string };

export type LavieSearchSectionID =
  "recent" | "pinned" | "chats" | "classes" | "actions";

export interface LavieSearchSection {
  id: LavieSearchSectionID;
  items: LavieSearchItem[];
}

const threadItem = (thread: LavieThread): LavieSearchItem => ({
  key: `thread:${thread.id}`,
  kind: "thread",
  thread,
});

const classItem = (classroom: LavieClass): LavieSearchItem => ({
  classroom,
  key: `class:${classroom.class_id}`,
  kind: "class",
});

export interface LavieSearchInput {
  tab: LavieSearchTab;
  /** The trimmed term the thread list was asked for. */
  term: string;
  /** The threads the server returned for `term` (pinned first). */
  threads: readonly LavieThread[];
  /** More threads wait on the server. */
  moreThreads: boolean;
  classes: readonly LavieClass[];
  actions: readonly { action: LavieSearchAction; label: string }[];
}

/**
 * The sections of the open tab, in order. The server already filtered the
 * threads by `term`; classes and actions are matched here.
 */
export function lavieSearchSections({
  actions,
  classes,
  moreThreads,
  tab,
  term,
  threads,
}: LavieSearchInput): LavieSearchSection[] {
  const searching = term.length > 0;
  const matchedClasses = classes.filter(
    (classroom) =>
      matchesSearch(classroom.class_title, term) ||
      matchesSearch(classroom.class_code, term),
  );
  const sections: LavieSearchSection[] = [];
  const push = (id: LavieSearchSectionID, items: LavieSearchItem[]) => {
    if (items.length > 0) sections.push({ id, items });
  };

  if (tab === "chats") {
    if (searching) push("chats", threads.map(threadItem));
    else {
      push(
        "pinned",
        threads.filter((thread) => thread.pinned_at).map(threadItem),
      );
      push(
        "recent",
        threads.filter((thread) => !thread.pinned_at).map(threadItem),
      );
    }
    return sections;
  }
  if (tab === "classes") {
    push("classes", matchedClasses.map(classItem));
    return sections;
  }

  const shown = threads.slice(0, LAVIE_SEARCH_ALL_THREADS).map(threadItem);
  if (threads.length > LAVIE_SEARCH_ALL_THREADS || moreThreads)
    shown.push({ key: "more:chats", kind: "more" });
  push(searching ? "chats" : "recent", shown);
  push(
    "classes",
    matchedClasses.slice(0, LAVIE_SEARCH_ALL_CLASSES).map(classItem),
  );
  push(
    "actions",
    actions
      .filter((item) => matchesSearch(item.label, term))
      .map((item) => ({
        action: item.action,
        key: `action:${item.action}`,
        kind: "action" as const,
        label: item.label,
      })),
  );
  return sections;
}
