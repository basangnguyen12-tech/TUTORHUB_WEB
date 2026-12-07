/**
 * MSG-INFO-PANEL-01: shared photos, files and links for the conversation
 * info panel (Telegram-style "Shared media").
 *
 * The Core API has no attachment index yet, so everything is derived from
 * the message pages already in the thread's cache (same query key, no
 * extra request). "Load more" pages further back through history; the
 * panel never lists anything the viewer could not already read in the
 * thread (tombstones, messages the viewer hid and messages under the
 * viewer's "delete chat history" watermark are left out).
 */
import { useQueryClient } from "@tanstack/react-query";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  APIRequestError,
  type ActiveMessage,
  type ConversationSharedMediaCounts,
  type Message,
  type MessageAttachment,
} from "@tutorhub/api-client";
import { parseQuotedMessage } from "../components/ConversationQuote";
import { chatMarkupToPlainText } from "../features/chat-format/chatMarkup";
import { linkifyChatText } from "../features/media/classroomChatMedia";
import { safeConversationStorage } from "./conversationPreferences";
import {
  conversationQueryKeys,
  useConversationMessages,
  viewerHiddenMessageIDs,
} from "./conversations";
import { shouldConcealTenantScopedData } from "./tenantDataAccess";

export const sharedContentTabs = ["media", "files", "links"] as const;
export type SharedContentTab = (typeof sharedContentTabs)[number];

/** Where a shared item came from, for "Show in chat" and its meta line. */
export interface SharedItemSource {
  authorID: string;
  authorName: string;
  createdAt: string;
  messageID: string;
  sequence: number;
}

export interface SharedAttachmentItem extends SharedItemSource {
  attachment: MessageAttachment;
  /** Stable list key: one attachment appears once. */
  key: string;
}

export interface SharedLinkItem extends SharedItemSource {
  /** Host without a leading "www.", e.g. "docs.google.com". */
  host: string;
  href: string;
  key: string;
  /** The link as written in the message (trailing punctuation removed). */
  text: string;
}

export interface SharedContent {
  files: SharedAttachmentItem[];
  images: SharedAttachmentItem[];
  links: SharedLinkItem[];
}

export interface ExtractedLink {
  host: string;
  href: string;
  text: string;
}

const linkHint = /https?:\/\//iu;

/**
 * Safe http(s) links of one message body, in order, without duplicates.
 * Quoted reply text is skipped (it belongs to the original message) and so
 * are links that carry credentials (`https://user:pass@host`).
 */
export function extractMessageLinks(content: string): ExtractedLink[] {
  if (!content || !linkHint.test(content)) return [];
  const { body } = parseQuotedMessage(content);
  const plain = chatMarkupToPlainText(body);
  const seen = new Set<string>();
  const links: ExtractedLink[] = [];
  for (const piece of linkifyChatText(plain)) {
    if (piece.kind !== "link") continue;
    let url: URL;
    try {
      url = new URL(piece.href);
    } catch {
      continue;
    }
    if (url.username || url.password) continue;
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    links.push({
      host: url.hostname.replace(/^www\./u, ""),
      href: url.href,
      text: piece.text,
    });
  }
  return links;
}

function sourceOf(message: ActiveMessage): SharedItemSource {
  return {
    authorID: message.author.user_id,
    authorName: message.author.display_name,
    createdAt: message.created_at,
    messageID: message.id,
    sequence: message.sequence,
  };
}

/**
 * Splits loaded messages into photos, files and links, newest first.
 * Only active messages above `hiddenThroughSequence` and outside
 * `hiddenMessageIDs` count.
 */
export function collectSharedContent(
  messages: readonly Message[],
  hiddenThroughSequence = 0,
  hiddenMessageIDs: ReadonlySet<string> = new Set(),
): SharedContent {
  const byID = new Map<string, ActiveMessage>();
  for (const message of messages) {
    if (message.state !== "active") continue;
    if (message.sequence <= hiddenThroughSequence) continue;
    if (hiddenMessageIDs.has(message.id)) continue;
    const existing = byID.get(message.id);
    if (!existing || existing.version < message.version) {
      byID.set(message.id, message);
    }
  }
  const ordered = [...byID.values()].sort(
    (left, right) => right.sequence - left.sequence,
  );
  const content: SharedContent = { files: [], images: [], links: [] };
  const seenAttachments = new Set<string>();
  for (const message of ordered) {
    const source = sourceOf(message);
    for (const attachment of message.attachments ?? []) {
      if (seenAttachments.has(attachment.id)) continue;
      seenAttachments.add(attachment.id);
      const item = { ...source, attachment, key: attachment.id };
      if (attachment.kind === "image") content.images.push(item);
      else content.files.push(item);
    }
    extractMessageLinks(message.content).forEach((link, index) => {
      content.links.push({
        ...source,
        ...link,
        key: `${message.id}:${index}`,
      });
    });
  }
  return content;
}

export interface MonthGroup<T> {
  items: T[];
  key: string;
  label: string;
}

/**
 * Groups items (already newest first) by calendar month in local time,
 * e.g. "Tháng 12 năm 2026" / "December 2026".
 */
export function groupByMonth<T extends { createdAt: string }>(
  items: readonly T[],
  language: "vi" | "en",
): MonthGroup<T>[] {
  const formatter = new Intl.DateTimeFormat(
    language === "vi" ? "vi-VN" : "en-US",
    { month: "long", year: "numeric" },
  );
  const groups: MonthGroup<T>[] = [];
  const byKey = new Map<string, MonthGroup<T>>();
  for (const item of items) {
    const date = new Date(item.createdAt);
    const valid = !Number.isNaN(date.getTime());
    const key = valid ? `${date.getFullYear()}-${date.getMonth() + 1}` : "?";
    let group = byKey.get(key);
    if (!group) {
      const formatted = valid ? formatter.format(date) : "";
      group = {
        items: [],
        key,
        label: formatted.charAt(0).toLocaleUpperCase() + formatted.slice(1),
      };
      byKey.set(key, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

export type SharedContentStatus = "loading" | "ready" | "error" | "forbidden";

export interface SharedContentState {
  content: SharedContent;
  /** Older history can still be paged in. */
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
  /** A "load more" request failed; what is listed stays usable. */
  loadMoreFailed: boolean;
  requestID?: string;
  retry: () => void;
  status: SharedContentStatus;
}

const emptyContent: SharedContent = { files: [], images: [], links: [] };

/**
 * Shared photos, files and links of one conversation from the thread's
 * message cache. Mounting the panel never refetches what the thread
 * already loaded.
 */
export function useConversationSharedContent(
  tenantID: string,
  conversationID: string,
  hiddenThroughSequence = 0,
): SharedContentState {
  const messages = useConversationMessages(tenantID, conversationID, {
    refetchOnMount: false,
  });
  const pages = messages.data?.pages;
  const loaded = useMemo(
    () => (pages ?? []).flatMap((page) => page.items),
    [pages],
  );
  const content = useMemo(
    () =>
      loaded.length === 0
        ? emptyContent
        : collectSharedContent(
            loaded,
            hiddenThroughSequence,
            viewerHiddenMessageIDs(tenantID, conversationID),
          ),
    [conversationID, hiddenThroughSequence, loaded, tenantID],
  );
  const oldestSequence = loaded.reduce(
    (oldest, item) => Math.min(oldest, item.sequence),
    Number.POSITIVE_INFINITY,
  );
  const hasMore =
    Boolean(messages.hasNextPage) && oldestSequence > hiddenThroughSequence;

  const error = messages.error;
  const forbidden =
    error instanceof APIRequestError &&
    (error.status === 403 || shouldConcealTenantScopedData(error));
  const initialError = messages.isError && loaded.length === 0;
  const status: SharedContentStatus = messages.isPending
    ? "loading"
    : initialError
      ? forbidden
        ? "forbidden"
        : "error"
      : "ready";

  return {
    content,
    hasMore,
    loadingMore: messages.isFetchingNextPage,
    loadMore: () => {
      if (!messages.isFetchingNextPage) void messages.fetchNextPage();
    },
    loadMoreFailed: messages.isFetchNextPageError,
    requestID:
      error instanceof APIRequestError ? error.problem?.request_id : undefined,
    retry: () => void messages.refetch(),
    status,
  };
}

/* ---------- MSG-UX-POLISH-01: exact tab counts ---------- */

/**
 * Tab counts (ADR-0053 §3): photos and files use the server's exact counts
 * from the conversation detail; links have no server index, so their count
 * shows only once every page is loaded. `null` hides the count (never
 * "N+").
 */
export function sharedTabCounts(
  serverCounts: ConversationSharedMediaCounts | undefined,
  content: SharedContent,
  hasMore: boolean,
): Record<SharedContentTab, number | null> {
  const loaded = (count: number) => (hasMore ? null : count);
  return {
    files: serverCounts ? serverCounts.files : loaded(content.files.length),
    links: loaded(content.links.length),
    media: serverCounts ? serverCounts.images : loaded(content.images.length),
  };
}

/** Coalesces bursts (a page of history arriving, a photo album). */
const sharedCountsRefreshDelayMs = 400;

/**
 * Keeps the detail's shared media counts current while the panel is open:
 * once when it opens and again whenever the photos or files the thread
 * shows change (new messages, recalls, hides). One light detail read each.
 */
export function useRefreshSharedMediaCounts(
  tenantID: string,
  conversationID: string,
  signature: string,
) {
  const queryClient = useQueryClient();
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!tenantID || !conversationID) return undefined;
    const key = `${conversationID}|${signature}`;
    if (seen.current === key) return undefined;
    const timer = window.setTimeout(() => {
      seen.current = key;
      void queryClient.invalidateQueries({
        exact: true,
        queryKey: conversationQueryKeys.detail(tenantID, conversationID),
      });
    }, sharedCountsRefreshDelayMs);
    return () => window.clearTimeout(timer);
  }, [conversationID, queryClient, signature, tenantID]);
}

/* ---------- Panel open state ---------- */

/** Wide screens dock the panel beside the thread; narrower ones overlay it. */
export const conversationInfoDockedQuery = "(min-width: 1280px)";
/** A plain UI preference (no account data): the docked panel stays open. */
export const conversationInfoStorageKey = "tutorhub:messages:info-panel";

function subscribeDocked(onChange: () => void) {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return () => undefined;
  }
  const query = window.matchMedia(conversationInfoDockedQuery);
  query.addEventListener?.("change", onChange);
  return () => query.removeEventListener?.("change", onChange);
}

function dockedSnapshot() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(conversationInfoDockedQuery).matches
  );
}

function dockedServerSnapshot() {
  return false;
}

function readDockedPreference() {
  return (
    safeConversationStorage()?.getItem(conversationInfoStorageKey) === "open"
  );
}

function writeDockedPreference(open: boolean) {
  try {
    const storage = safeConversationStorage();
    if (open) storage?.setItem(conversationInfoStorageKey, "open");
    else storage?.removeItem(conversationInfoStorageKey);
  } catch {
    // Storage full or blocked: the panel still opens for this visit.
  }
}

/**
 * Telegram desktop keeps the info column open from one chat to the next;
 * on narrower screens the panel covers the thread, so it only stays open
 * for the conversation it was opened from.
 */
export function useConversationInfoPanelState(conversationID: string) {
  const docked = useSyncExternalStore(
    subscribeDocked,
    dockedSnapshot,
    dockedServerSnapshot,
  );
  const [dockedOpen, setDockedOpen] = useState(readDockedPreference);
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = docked ? dockedOpen : openFor === conversationID;
  const setOpen = useCallback(
    (next: boolean) => {
      if (docked) {
        setDockedOpen(next);
        writeDockedPreference(next);
      }
      setOpenFor(next ? conversationID : null);
    },
    [conversationID, docked],
  );
  return { docked, open, setOpen };
}
