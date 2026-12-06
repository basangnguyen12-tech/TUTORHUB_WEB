import {
  useQueryClient,
  type InfiniteData,
  type Query,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import type {
  CalendarItem,
  ClassListResponse,
  ConversationPage,
} from "@tutorhub/api-client";
import { useMemo, useSyncExternalStore } from "react";
import { classQueryKeys } from "./classes";
import { homeQueryKeys, type HomeMessageUnread } from "./homeDashboard";
import { shouldConcealTenantScopedData } from "./tenantDataAccess";

/**
 * NAV-SIDEBAR-SAAS-04 (ADR-0052 D3): tenant-scoped sidebar counts, read
 * passively from the QueryClient cache so they stay in step with the pages
 * that own the data (Home, Classrooms, Messages) without firing unsolicited
 * background requests from the shell on unrelated routes.
 */

export interface SidebarCount {
  count: number;
  /** The count is a lower bound (more pages or a server-side cap). */
  more: boolean;
}

export interface SidebarCounts {
  classes: SidebarCount | null;
  messagesUnread: SidebarCount | null;
  upcoming: SidebarCount | null;
}

export const emptySidebarCounts: SidebarCounts = {
  classes: null,
  messagesUnread: null,
  upcoming: null,
};

/** Home asks for at most this many upcoming sessions (homeDashboard.ts). */
const UPCOMING_PAGE_LIMIT = 5;

/**
 * The Messages list cache (`conversationQueryKeys.list` in conversations.ts).
 * Spelled out here because importing conversations.ts would pull the lazy
 * Messages module into the entry chunk; a unit test pins the two together.
 */
export function sidebarConversationListKey(tenantID: string) {
  return ["conversations", tenantID, "list", "all"] as const;
}

interface CountSource {
  count: SidebarCount | null;
  updatedAt: number;
}

const emptySource: CountSource = {
  count: null,
  updatedAt: 0,
};

function findQuery(queryClient: QueryClient, queryKey: QueryKey) {
  return queryClient.getQueryCache().find({ exact: true, queryKey });
}

function readSource<TData>(
  query: Query | undefined,
  toCount: (data: TData) => SidebarCount,
): CountSource {
  if (!query) return emptySource;
  const { data, dataUpdatedAt, error } = query.state;
  if (shouldConcealTenantScopedData(error) || data === undefined) {
    return emptySource;
  }
  return {
    count: toCount(data as TData),
    updatedAt: dataUpdatedAt,
  };
}

function classCount(data: InfiniteData<ClassListResponse>): SidebarCount {
  const ids = new Set<string>();
  for (const page of data.pages) {
    for (const classroom of page.items) ids.add(classroom.id);
  }
  const lastPage = data.pages[data.pages.length - 1];
  return { count: ids.size, more: Boolean(lastPage?.next_cursor) };
}

function homeUnreadCount(data: HomeMessageUnread): SidebarCount {
  return { count: data.count, more: data.capped };
}

function conversationUnreadCount(
  data: InfiniteData<ConversationPage>,
): SidebarCount {
  let count = 0;
  let capped = false;
  for (const page of data.pages) {
    for (const conversation of page.items) {
      count += conversation.unread_count;
      capped ||= conversation.unread_count_capped;
    }
  }
  return { count, more: capped };
}

function upcomingCount(data: readonly CalendarItem[]): SidebarCount {
  return { count: data.length, more: data.length >= UPCOMING_PAGE_LIMIT };
}

/** Counts worth showing are positive; zero, loading and errors hide. */
function visible(count: SidebarCount | null) {
  return count && count.count > 0 ? count : null;
}

interface Principal {
  tenantID: string;
  userID: string;
  timezone: string;
}

function readSidebarCounts(
  queryClient: QueryClient,
  principal: Principal | null,
): SidebarCounts {
  if (!principal) return emptySidebarCounts;
  const { tenantID, timezone, userID } = principal;
  const classes = readSource(
    findQuery(queryClient, classQueryKeys.list(tenantID, "all")),
    classCount,
  );
  const homeUnread = readSource(
    findQuery(queryClient, homeQueryKeys.messageUnread(tenantID, userID)),
    homeUnreadCount,
  );
  const listUnread = readSource(
    findQuery(queryClient, sidebarConversationListKey(tenantID)),
    conversationUnreadCount,
  );
  const upcoming = readSource(
    findQuery(queryClient, homeQueryKeys.upcoming(tenantID, userID, timezone)),
    upcomingCount,
  );
  // Reading a conversation updates the Messages list cache, not Home's
  // summary, so the fresher of the two wins.
  const unread =
    listUnread.updatedAt > 0 &&
    (homeUnread.updatedAt === 0 || listUnread.updatedAt >= homeUnread.updatedAt)
      ? listUnread
      : homeUnread;

  return {
    classes: visible(classes.count),
    messagesUnread: visible(unread.count),
    upcoming: visible(upcoming.count),
  };
}

function sameCount(left: SidebarCount | null, right: SidebarCount | null) {
  return (
    left === right ||
    (left !== null &&
      right !== null &&
      left.count === right.count &&
      left.more === right.more)
  );
}

function sameCounts(left: SidebarCounts, right: SidebarCounts) {
  return (
    sameCount(left.classes, right.classes) &&
    sameCount(left.messagesUnread, right.messagesUnread) &&
    sameCount(left.upcoming, right.upcoming)
  );
}

/** An external store over the query cache with a stable snapshot. */
function createSidebarCountStore(
  queryClient: QueryClient,
  principal: Principal | null,
) {
  let snapshot = readSidebarCounts(queryClient, principal);
  return {
    subscribe: (onChange: () => void) =>
      queryClient.getQueryCache().subscribe(onChange),
    getSnapshot: () => {
      const next = readSidebarCounts(queryClient, principal);
      if (!sameCounts(snapshot, next)) snapshot = next;
      return snapshot;
    },
  };
}

export interface SidebarCountsInput {
  tenantID: string | undefined;
  userID: string | undefined;
  timezone: string | undefined;
  /**
   * Tenant data is concealed (e.g. the workspace answered 401/403/404):
   * no counts are exposed.
   */
  concealed?: boolean;
}

export function useSidebarCounts({
  concealed = false,
  tenantID,
  timezone,
  userID,
}: SidebarCountsInput): SidebarCounts {
  const queryClient = useQueryClient();
  const principalTimezone = timezone ?? "UTC";
  const store = useMemo(
    () =>
      createSidebarCountStore(
        queryClient,
        tenantID && userID && !concealed
          ? { tenantID, timezone: principalTimezone, userID }
          : null,
      ),
    [concealed, principalTimezone, queryClient, tenantID, userID],
  );
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
}
