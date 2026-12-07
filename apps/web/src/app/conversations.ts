import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import {
  addConversationPollOption,
  APIRequestError,
  closeConversationPoll,
  createDirectConversation,
  deleteConversationMessage,
  downloadConversationAttachmentBlob,
  ensureClassConversation,
  ensureMediaSpaceConversation,
  getConversation,
  getConversationMessageContext,
  listConversationChanges,
  listConversationMessageReactions,
  listConversationMessages,
  listConversationPins,
  listConversationPolls,
  listConversationPollVoters,
  listConversations,
  listConversationViewerMarks,
  markConversationReactionsRead,
  markConversationRead,
  mutateConversationMessageReactions,
  rotateCSRFToken,
  sendConversationMessage,
  setConversationMessagePin,
  updateClassConversationSettings,
  updateConversationNickname,
  updateConversationViewerMarks,
  updateRoomConversationSettings,
  uploadConversationAttachment,
  voteConversationPoll,
  type Conversation,
  type ConversationPage,
  type ConversationPinsPage,
  type ConversationPollsPage,
  type CreateDirectConversationRequest,
  type Message,
  type MessageAttachment,
  type MarkConversationReactionsReadResponse,
  type MessageContextWindow,
  type MessagePage,
  type MessagePinInfo,
  type MessageReactionKey,
  type MessageReactionListPage,
  type MessageReactionMutationRequest,
  type MessageReactionsSummary,
  type PinnedMessageItem,
  type PollEmbed,
  type PollVotersPage,
  type SendMessageRequest,
  type StarredMessagesPage,
  type TenantCapabilities,
  type UpdateConversationViewerMarksResponse,
  type UploadConversationAttachmentInput,
  type ViewerMessageMarkItem,
} from "@tutorhub/api-client";
import {
  CHAT_SYNC_IDLE_MS,
  changeUnseenReactions,
  chatSyncDelay,
  hideMessagesInPages,
  hideMessagesInWindow,
  mergeContextWindowChanges,
  mergeConversationChanges,
  projectViewerStar,
  readUnseenReactions,
  reprojectReply,
  restoreMessagesInPages,
  restoreMessagesInWindow,
  upsertContextWindowMessage,
  withUnseenReactions,
  type UnseenReactionsState,
} from "../features/chat-actions/chatSync";
import { invalidateTenantAudit } from "./audit";
import { registerPrivateSessionMemoryCleanup } from "./session";
import {
  idempotentMutationRetryDelay,
  shouldRetryIdempotentMutation,
} from "./idempotentMutation";
import {
  invalidateTenantCapabilities,
  tenantOperationAvailability,
  type TenantOperationAvailability,
} from "./tenantCapabilities";

export const conversationPageSize = 25;
export const conversationMessagePageSize = 50;
/**
 * Every Messages mutation rotates the CSRF cookie first, so they share one
 * TanStack mutation scope and run one at a time (MSG-UX-POLISH-01 presence
 * included).
 */
export const conversationCSRFMutationScope = {
  id: "conversation-csrf-mutation",
};

function getApiBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL ?? "/api";
}

export const conversationQueryKeys = {
  all: ["conversations"] as const,
  tenant: (tenantID: string) => ["conversations", tenantID] as const,
  lists: (tenantID: string) => ["conversations", tenantID, "list"] as const,
  list: (tenantID: string) =>
    ["conversations", tenantID, "list", "all"] as const,
  detail: (tenantID: string, conversationID: string) =>
    ["conversations", tenantID, "detail", conversationID] as const,
  messages: (tenantID: string, conversationID: string) =>
    ["conversations", tenantID, "messages", conversationID] as const,
  /** MSG-SYNC-01: deep-history windows of one conversation. */
  contexts: (tenantID: string, conversationID: string) =>
    ["conversations", tenantID, "context", conversationID] as const,
  context: (tenantID: string, conversationID: string, messageID: string) =>
    ["conversations", tenantID, "context", conversationID, messageID] as const,
  /** MSG-SYNC-02: the "who reacted" sheet of one message (every tab). */
  messageReactions: (
    tenantID: string,
    conversationID: string,
    messageID: string,
  ) =>
    [
      "conversations",
      tenantID,
      "reactions",
      conversationID,
      messageID,
    ] as const,
  reactions: (
    tenantID: string,
    conversationID: string,
    messageID: string,
    reactionKey: MessageReactionKey | "all",
  ) =>
    [
      "conversations",
      tenantID,
      "reactions",
      conversationID,
      messageID,
      reactionKey,
    ] as const,
  /** MSG-SYNC-03: the shared pins of one conversation (at most 10). */
  pins: (tenantID: string, conversationID: string) =>
    ["conversations", tenantID, "pins", conversationID] as const,
  /** MSG-SYNC-03: the Board's polls tab of one conversation. */
  polls: (tenantID: string, conversationID: string) =>
    ["conversations", tenantID, "polls", conversationID] as const,
  /** MSG-SYNC-04: the viewer's starred messages of one conversation. */
  starred: (tenantID: string, conversationID: string) =>
    ["conversations", tenantID, "starred", conversationID] as const,
  /** MSG-SYNC-03: the "N voted ▸" sheet of one poll (every tab). */
  messagePollVoters: (
    tenantID: string,
    conversationID: string,
    messageID: string,
  ) =>
    [
      "conversations",
      tenantID,
      "poll-voters",
      conversationID,
      messageID,
    ] as const,
  pollVoters: (
    tenantID: string,
    conversationID: string,
    messageID: string,
    optionIndex: number | "all",
  ) =>
    [
      "conversations",
      tenantID,
      "poll-voters",
      conversationID,
      messageID,
      optionIndex,
    ] as const,
};

/** MSG-SYNC-01: neighbours loaded on each side of a deep-jump target. */
export const conversationContextNeighbours = 20;

export function conversationCreationAvailability(query: {
  data: TenantCapabilities | undefined;
  isError: boolean;
  isPending: boolean;
}): TenantOperationAvailability {
  const operation = tenantOperationAvailability(query, "create_conversation");
  if (!operation.available) {
    return operation;
  }
  if (query.data?.features.conversations?.enabled !== true) {
    return { available: false, reason: "feature_disabled" };
  }
  return operation;
}

function shouldRetryConversationQuery(failureCount: number, error: Error) {
  return (
    failureCount < 1 &&
    !(
      error instanceof APIRequestError &&
      error.status >= 400 &&
      error.status < 500
    )
  );
}

export function useConversations(
  tenantID: string | undefined,
  enabled = true,
  options: Pick<ConversationLiveOptions, "refetchInterval"> = {},
) {
  return useInfiniteQuery({
    queryKey: conversationQueryKeys.list(tenantID ?? "inactive"),
    queryFn: ({ pageParam, signal }) =>
      listConversations(
        tenantID ?? "",
        {
          cursor: pageParam ?? undefined,
          limit: conversationPageSize,
        },
        { baseUrl: getApiBaseUrl(), signal },
      ),
    enabled: enabled && Boolean(tenantID),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    // MSG-SYNC-01: the list refreshes lightly (last_message, unread) only
    // while the tab is visible.
    refetchInterval: options.refetchInterval ?? false,
    refetchIntervalInBackground: false,
    retry: shouldRetryConversationQuery,
    staleTime: 15_000,
  });
}

/** ROOM-CHAT-01 live-sync options for room chat queries. */
export interface ConversationLiveOptions {
  enabled?: boolean;
  /** Poll interval in milliseconds; paused automatically while hidden. */
  refetchInterval?: number | false;
  /**
   * MSG-INFO-PANEL-01: a second reader of the same cache (the info panel)
   * passes false so mounting it never refetches every loaded page.
   */
  refetchOnMount?: boolean;
}

export interface ConversationDetailOptions extends ConversationLiveOptions {
  /**
   * MSG-UX-POLISH-01: the viewer's local delete-history watermark; shared
   * media counts only cover messages above it.
   */
  afterSequence?: number;
}

export function useConversation(
  tenantID: string | undefined,
  conversationID: string | undefined,
  options: ConversationDetailOptions = {},
) {
  const queryClient = useQueryClient();
  const afterSequence = Math.max(0, options.afterSequence ?? 0);
  // The watermark is not part of the cache key (every detail writer shares
  // that key); a new watermark of the same conversation refetches instead.
  const watermark = useRef({ afterSequence, conversationID });
  useEffect(() => {
    const previous = watermark.current;
    watermark.current = { afterSequence, conversationID };
    if (
      !tenantID ||
      !conversationID ||
      previous.conversationID !== conversationID ||
      previous.afterSequence === afterSequence
    ) {
      return;
    }
    void queryClient.invalidateQueries({
      exact: true,
      queryKey: conversationQueryKeys.detail(tenantID, conversationID),
    });
  }, [afterSequence, conversationID, queryClient, tenantID]);
  return useQuery({
    queryKey: conversationQueryKeys.detail(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
    ),
    queryFn: ({ signal }) =>
      getConversation(tenantID ?? "", conversationID ?? "", {
        afterSequence,
        baseUrl: getApiBaseUrl(),
        signal,
      }),
    enabled: (options.enabled ?? true) && Boolean(tenantID && conversationID),
    refetchInterval: options.refetchInterval ?? false,
    refetchIntervalInBackground: false,
    retry: shouldRetryConversationQuery,
    staleTime: 15_000,
  });
}

export function useConversationMessages(
  tenantID: string | undefined,
  conversationID: string | undefined,
  options: ConversationLiveOptions = {},
) {
  return useInfiniteQuery({
    queryKey: conversationQueryKeys.messages(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
    ),
    queryFn: ({ pageParam, signal }) =>
      listConversationMessages(
        tenantID ?? "",
        conversationID ?? "",
        {
          cursor: pageParam ?? undefined,
          limit: conversationMessagePageSize,
        },
        { baseUrl: getApiBaseUrl(), signal },
      ),
    enabled: (options.enabled ?? true) && Boolean(tenantID && conversationID),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    refetchInterval: options.refetchInterval ?? false,
    refetchIntervalInBackground: false,
    refetchOnMount: options.refetchOnMount ?? true,
    retry: shouldRetryConversationQuery,
    staleTime: 10_000,
  });
}

/**
 * MSG-SYNC-01: a bounded window around a message that is not loaded yet, for
 * jumps from reply quotes, pinned items and the Board.
 */
export function useConversationMessageContext(
  tenantID: string | undefined,
  conversationID: string | undefined,
  messageID: string | null,
) {
  return useQuery({
    queryKey: conversationQueryKeys.context(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
      messageID ?? "none",
    ),
    queryFn: ({ signal }): Promise<MessageContextWindow> =>
      getConversationMessageContext(
        tenantID ?? "",
        conversationID ?? "",
        messageID ?? "",
        {
          after: conversationContextNeighbours,
          before: conversationContextNeighbours,
        },
        { baseUrl: getApiBaseUrl(), signal },
      ),
    enabled: Boolean(tenantID && conversationID && messageID),
    retry: shouldRetryConversationQuery,
    staleTime: 10_000,
  });
}

/**
 * MSG-SYNC-01 (ADR-0048 v2 §2): adaptive delta sync for the open thread.
 * Polls GET /changes after the cached watermark (4 s while active, then 8 s,
 * then 15 s, never faster than poll_after_ms), never while the tab is
 * hidden, once at once when it becomes visible again, and only after the
 * newest page carried an activity_seq. Deltas are upserted into the cached
 * pages; reset_required reloads the newest page; 403/404 reconciles the
 * thread with the server and stops. MSG-SYNC-04: each tick also sends the
 * viewer's private marks_after cursor and applies the stars and "delete
 * for me" marks made on the viewer's other devices.
 */
export function useConversationChangesSync(
  tenantID: string | undefined,
  conversationID: string | undefined,
  options: { enabled?: boolean } = {},
) {
  const queryClient = useQueryClient();
  const enabled =
    (options.enabled ?? true) && Boolean(tenantID && conversationID);

  useEffect(() => {
    if (!enabled || !tenantID || !conversationID) return undefined;
    const key = conversationQueryKeys.messages(tenantID, conversationID);
    let stopped = false;
    let inFlight = false;
    let timer: number | undefined;
    let controller: AbortController | null = null;
    let lastActivity = Date.now();
    let pollAfter = 0;
    const markActivity = () => {
      lastActivity = Date.now();
    };
    const visible = () => document.visibilityState === "visible";
    const schedule = (delay: number) => {
      window.clearTimeout(timer);
      if (stopped || !visible()) return;
      timer = window.setTimeout(() => void tick(), delay);
    };
    const nextDelay = () => chatSyncDelay(lastActivity, Date.now(), pollAfter);
    const tick = async () => {
      if (stopped || inFlight || !visible()) return;
      const current = queryClient.getQueryData<InfiniteData<MessagePage>>(key);
      const afterSeq = current?.pages[0]?.activity_seq;
      const marksAfter = current?.pages[0]?.marks_cursor;
      if (afterSeq === undefined || queryClient.isFetching({ queryKey: key })) {
        schedule(nextDelay());
        return;
      }
      inFlight = true;
      controller = new AbortController();
      try {
        const changes = await listConversationChanges(
          tenantID,
          conversationID,
          {
            after_seq: afterSeq,
            ...(marksAfter ? { marks_after: marksAfter } : {}),
          },
          { baseUrl: getApiBaseUrl(), signal: controller.signal },
        );
        if (stopped) return;
        pollAfter = changes.poll_after_ms;
        if (changes.reset_required) {
          markActivity();
          queryClient.setQueryData<InfiniteData<MessagePage>>(key, (data) =>
            data
              ? {
                  pageParams: data.pageParams.slice(0, 1),
                  pages: data.pages.slice(0, 1),
                }
              : data,
          );
          // MSG-SYNC-03: the shared Board may have moved on too.
          void invalidateSharedBoard(queryClient, tenantID, conversationID);
          await queryClient.invalidateQueries({ exact: true, queryKey: key });
        } else if (
          changes.items.length > 0 ||
          changes.activity_seq !== afterSeq
        ) {
          if (changes.items.length > 0) markActivity();
          const hidden = viewerHiddenMessageIDs(tenantID, conversationID);
          queryClient.setQueryData<InfiniteData<MessagePage>>(key, (data) =>
            data ? mergeConversationChanges(data, changes, hidden) : data,
          );
          // MSG-SYNC-05B/05C: the sidebar's Zalo reaction line stays fresh.
          const unseen = changeUnseenReactions(changes);
          if (unseen) {
            setCachedUnseenReactions(
              queryClient,
              tenantID,
              conversationID,
              unseen,
              { messages: false },
            );
          }
          if (changes.items.length > 0) {
            queryClient.setQueriesData<MessageContextWindow>(
              {
                queryKey: conversationQueryKeys.contexts(
                  tenantID,
                  conversationID,
                ),
              },
              (window) =>
                window
                  ? mergeContextWindowChanges(window, changes.items)
                  : window,
            );
            // MSG-SYNC-03: keep the pinned strip and the Board in step.
            syncSharedBoardCaches(
              queryClient,
              tenantID,
              conversationID,
              changes.items,
            );
          }
        }
        if (!changes.reset_required) {
          // MSG-SYNC-04: the viewer's own marks from other devices.
          const marks = changes.viewer_marks ?? [];
          if (marks.length > 0) markActivity();
          const reload = applyViewerMarkChanges(
            queryClient,
            tenantID,
            conversationID,
            marks,
          );
          const cursor = changes.marks_cursor;
          if (cursor) {
            queryClient.setQueryData<InfiniteData<MessagePage>>(key, (data) => {
              const first = data?.pages[0];
              if (!data || !first || first.marks_cursor === cursor) return data;
              return {
                ...data,
                pages: [
                  { ...first, marks_cursor: cursor },
                  ...data.pages.slice(1),
                ],
              };
            });
          }
          if (reload) {
            void queryClient.invalidateQueries({ exact: true, queryKey: key });
          }
        }
        schedule(changes.has_more ? 0 : nextDelay());
      } catch (error) {
        if (stopped || controller?.signal.aborted) return;
        if (
          error instanceof APIRequestError &&
          (error.status === 403 || error.status === 404)
        ) {
          // Access changed: the thread query shows the concealed state.
          void queryClient.invalidateQueries({ exact: true, queryKey: key });
          return;
        }
        schedule(CHAT_SYNC_IDLE_MS);
      } finally {
        inFlight = false;
        controller = null;
      }
    };
    const handleVisibility = () => {
      window.clearTimeout(timer);
      if (visible()) {
        void tick();
      } else {
        controller?.abort();
      }
    };
    window.addEventListener("keydown", markActivity, { passive: true });
    window.addEventListener("pointerdown", markActivity, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    schedule(nextDelay());
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      controller?.abort();
      window.removeEventListener("keydown", markActivity);
      window.removeEventListener("pointerdown", markActivity);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [conversationID, enabled, queryClient, tenantID]);
}

/**
 * Writes a committed message into the cached newest page so the sender sees
 * it immediately; the following invalidation reconciles with the server.
 */
export function upsertCachedConversationMessage(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  message: Message,
) {
  const changed = new Map<string, Message>([[message.id, message]]);
  queryClient.setQueryData<InfiniteData<MessagePage>>(
    conversationQueryKeys.messages(tenantID, conversationID),
    (data) => {
      if (!data) return data;
      let found = false;
      const pages = data.pages.map((page) => ({
        ...page,
        items: page.items.map((item) => {
          if (item.id !== message.id) return reprojectReply(item, changed);
          found = true;
          return message;
        }),
      }));
      if (pages[0]) {
        const nextActivitySeq =
          pages[0].activity_seq !== undefined &&
          message.change_seq !== undefined
            ? Math.max(pages[0].activity_seq, message.change_seq)
            : pages[0].activity_seq;
        pages[0] = {
          ...pages[0],
          ...(nextActivitySeq !== undefined
            ? { activity_seq: nextActivitySeq }
            : {}),
          items: found ? pages[0].items : [message, ...pages[0].items],
        };
      }
      return { ...data, pages };
    },
  );
}

/** MSG-SYNC-02: rows per page of the "who reacted" sheet. */
export const conversationReactionPageSize = 30;

/** Rewrites one conversation's cached pages and every open context window. */
function mapCachedMessages(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  replace: (item: Message) => Message,
) {
  queryClient.setQueryData<InfiniteData<MessagePage>>(
    conversationQueryKeys.messages(tenantID, conversationID),
    (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map(replace),
            })),
          }
        : data,
  );
  queryClient.setQueriesData<MessageContextWindow>(
    { queryKey: conversationQueryKeys.contexts(tenantID, conversationID) },
    (window) =>
      window ? { ...window, items: window.items.map(replace) } : window,
  );
}

/**
 * MSG-SYNC-02: writes the server's reaction summary of one message into the
 * cached pages and every open context window. A summary without taps
 * removes the projection, like the server does.
 */
export function applyCachedMessageReactions(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  messageID: string,
  summary: MessageReactionsSummary,
) {
  mapCachedMessages(queryClient, tenantID, conversationID, (item) => {
    if (item.id !== messageID || item.state !== "active") return item;
    const { reactions: _previous, ...rest } = item;
    void _previous;
    if (summary.total <= 0) return rest;
    return {
      ...rest,
      reactions: {
        counts: summary.counts,
        mine: summary.mine,
        total: summary.total,
      },
    };
  });
}

/* ---------- MSG-SYNC-03: shared polls and pins ---------- */

/** MSG-SYNC-03: polls per Board page and voters per sheet page. */
export const conversationPollPageSize = 20;
export const conversationPollVoterPageSize = 30;

/**
 * MSG-SYNC-03: writes a message's pin state into the cached pages and every
 * open context window; `undefined` removes the projection (unpinned).
 */
export function applyCachedMessagePin(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  messageID: string,
  pinned: MessagePinInfo | undefined,
) {
  mapCachedMessages(queryClient, tenantID, conversationID, (item) => {
    if (item.id !== messageID || item.state !== "active") return item;
    const { pinned: _previous, ...rest } = item;
    void _previous;
    return pinned ? { ...rest, pinned } : rest;
  });
}

/**
 * MSG-SYNC-03: writes the poll a vote, a new option or a close returned
 * (already projected for this viewer) into the cached pages, every open
 * context window and the Board's polls tab.
 */
export function applyCachedMessagePoll(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  messageID: string,
  poll: PollEmbed,
) {
  mapCachedMessages(queryClient, tenantID, conversationID, (item) =>
    item.id === messageID && item.state === "active" && item.poll
      ? { ...item, poll }
      : item,
  );
  const pollsKey = conversationQueryKeys.polls(tenantID, conversationID);
  const pollsData =
    queryClient.getQueryData<InfiniteData<ConversationPollsPage>>(pollsKey);
  if (
    pollsData?.pages.some((page) =>
      page.items.some((entry) => entry.message_id === messageID),
    )
  ) {
    const wasInvalidated =
      queryClient.getQueryState(pollsKey)?.isInvalidated === true;
    queryClient.setQueryData<InfiniteData<ConversationPollsPage>>(
      pollsKey,
      (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                items: page.items.map((entry) =>
                  entry.message_id === messageID ? { ...entry, poll } : entry,
                ),
              })),
            }
          : data,
    );
    if (wasInvalidated) {
      void queryClient.invalidateQueries({ exact: true, queryKey: pollsKey });
    }
  }
}

/** Marks the shared pins and polls of a conversation stale (cheap when idle). */
function invalidateSharedBoard(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
) {
  return Promise.all([
    queryClient.invalidateQueries({
      exact: true,
      queryKey: conversationQueryKeys.pins(tenantID, conversationID),
    }),
    queryClient.invalidateQueries({
      exact: true,
      queryKey: conversationQueryKeys.polls(tenantID, conversationID),
    }),
  ]);
}

/**
 * MSG-SYNC-03: reconciles the cached pinned strip and Board polls with
 * changed messages (a delta, a send or a recall). A poll that is already
 * listed takes the reader projection the change carries; a pin that moved,
 * a new poll, or a recalled pin or poll marks only the query that holds it
 * stale, and only when that query is cached.
 */
export function syncSharedBoardCaches(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  items: readonly Message[],
) {
  if (items.length === 0) return;
  const pinsKey = conversationQueryKeys.pins(tenantID, conversationID);
  const pollsKey = conversationQueryKeys.polls(tenantID, conversationID);
  const pins = queryClient.getQueryData<ConversationPinsPage>(pinsKey);
  const polls =
    queryClient.getQueryData<InfiniteData<ConversationPollsPage>>(pollsKey);
  const pinnedAt = new Map(
    (pins?.items ?? []).map((item) => [item.message_id, item.pinned_at]),
  );
  const listedPolls = new Set(
    (polls?.pages ?? []).flatMap((page) =>
      page.items.map((item) => item.message_id),
    ),
  );
  let pinsStale = false;
  let pollsStale = false;
  for (const item of items) {
    const active = item.state === "active" ? item : null;
    if (
      pins &&
      (active?.pinned?.pinned_at ?? null) !== (pinnedAt.get(item.id) ?? null)
    ) {
      pinsStale = true;
    }
    if (active?.poll) {
      if (listedPolls.has(item.id)) {
        applyCachedMessagePoll(
          queryClient,
          tenantID,
          conversationID,
          item.id,
          active.poll,
        );
      } else if (polls) {
        pollsStale = true;
      }
      void queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.messagePollVoters(
          tenantID,
          conversationID,
          item.id,
        ),
      });
    } else if (listedPolls.has(item.id)) {
      pollsStale = true;
    }
  }
  if (pinsStale) {
    if (pins) {
      // A recalled or unpinned message leaves the strip at once.
      queryClient.setQueryData<ConversationPinsPage>(pinsKey, (data) =>
        data
          ? {
              ...data,
              items: data.items.filter((entry) => {
                const changed = items.find(
                  (item) => item.id === entry.message_id,
                );
                return (
                  !changed ||
                  (changed.state === "active" && changed.pinned !== undefined)
                );
              }),
            }
          : data,
      );
    }
    void queryClient.invalidateQueries({ exact: true, queryKey: pinsKey });
  }
  if (pollsStale) {
    void queryClient.invalidateQueries({ exact: true, queryKey: pollsKey });
  }
  // MSG-SYNC-04: a recalled or removed message leaves "My stars" at once.
  const recalled = new Set(
    items.flatMap((item) => (item.state === "deleted" ? [item.id] : [])),
  );
  if (recalled.size > 0) {
    removeCachedStars(queryClient, tenantID, conversationID, recalled);
  }
}

/** MSG-SYNC-03: the shared pinned messages, most recently pinned first. */
export function useConversationPins(
  tenantID: string | undefined,
  conversationID: string | undefined,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: conversationQueryKeys.pins(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
    ),
    queryFn: ({ signal }): Promise<ConversationPinsPage> =>
      listConversationPins(tenantID ?? "", conversationID ?? "", {
        baseUrl: getApiBaseUrl(),
        signal,
      }),
    enabled: (options.enabled ?? true) && Boolean(tenantID && conversationID),
    retry: shouldRetryConversationQuery,
    staleTime: 15_000,
  });
}

/** MSG-SYNC-03: the Board's polls (open and closed), newest first. */
export function useConversationPolls(
  tenantID: string | undefined,
  conversationID: string | undefined,
  options: { enabled?: boolean } = {},
) {
  return useInfiniteQuery({
    queryKey: conversationQueryKeys.polls(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
    ),
    queryFn: ({ pageParam, signal }): Promise<ConversationPollsPage> =>
      listConversationPolls(
        tenantID ?? "",
        conversationID ?? "",
        { cursor: pageParam ?? undefined, limit: conversationPollPageSize },
        { baseUrl: getApiBaseUrl(), signal },
      ),
    enabled: (options.enabled ?? true) && Boolean(tenantID && conversationID),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    retry: shouldRetryConversationQuery,
    staleTime: 15_000,
  });
}

/**
 * MSG-SYNC-03: who voted on a poll, one tab at a time ("all" or one option
 * index), pages appended. The first page carries the viewer's own vote.
 */
export function useConversationPollVoters(
  tenantID: string | undefined,
  conversationID: string | undefined,
  messageID: string | undefined,
  optionIndex: number | "all",
  options: { enabled?: boolean } = {},
) {
  return useInfiniteQuery({
    queryKey: conversationQueryKeys.pollVoters(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
      messageID ?? "none",
      optionIndex,
    ),
    queryFn: ({ pageParam, signal }): Promise<PollVotersPage> =>
      listConversationPollVoters(
        tenantID ?? "",
        conversationID ?? "",
        messageID ?? "",
        {
          cursor: pageParam ?? undefined,
          limit: conversationPollVoterPageSize,
          ...(optionIndex === "all" ? {} : { option_index: optionIndex }),
        },
        { baseUrl: getApiBaseUrl(), signal },
      ),
    enabled:
      (options.enabled ?? true) &&
      Boolean(tenantID && conversationID && messageID),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    retry: shouldRetryConversationQuery,
    staleTime: 5_000,
  });
}

/** MSG-SYNC-03: one pin or unpin for everyone in the conversation. */
export interface SetConversationMessagePinInput {
  messageID: string;
  pinned: boolean;
  /**
   * What the pinned strip shows until GET /pins reconciles, for a message
   * the strip does not list yet.
   */
  preview?: Omit<PinnedMessageItem, "pinned_at" | "pinned_by">;
}

export function useSetConversationMessagePin(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SetConversationMessagePinInput) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return setConversationMessagePin(
        tenantID ?? "",
        conversationID ?? "",
        input.messageID,
        { pinned: input.pinned },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (result, input) => {
      if (!tenantID || !conversationID) return;
      applyCachedMessagePin(
        queryClient,
        tenantID,
        conversationID,
        result.message_id,
        result.pinned,
      );
      const pinsKey = conversationQueryKeys.pins(tenantID, conversationID);
      queryClient.setQueryData<ConversationPinsPage>(pinsKey, (data) => {
        if (!data) return data;
        const others = data.items.filter(
          (item) => item.message_id !== result.message_id,
        );
        if (!result.pinned) return { ...data, items: others };
        const listed = data.items.find(
          (item) => item.message_id === result.message_id,
        );
        let base: Omit<PinnedMessageItem, "pinned_at" | "pinned_by"> | null =
          input.preview ?? null;
        if (listed) {
          const { pinned_at: _at, pinned_by: _by, ...rest } = listed;
          void _at;
          void _by;
          base = rest;
        }
        if (!base) return data;
        return {
          ...data,
          items: [
            {
              ...base,
              pinned_at: result.pinned.pinned_at,
              ...(result.pinned.pinned_by
                ? { pinned_by: result.pinned.pinned_by }
                : {}),
            },
            ...others,
          ],
        };
      });
      void queryClient.invalidateQueries({ exact: true, queryKey: pinsKey });
    },
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/* ---------- MSG-SYNC-04: the viewer's own stars and "delete for me" ---------- */

/** MSG-SYNC-04: starred messages per Board page; ids per PUT (server cap). */
export const conversationStarredPageSize = 20;
export const conversationViewerMarkBatchSize = 100;

/**
 * Messages this viewer deleted for themselves on this device, kept in memory
 * only (never in storage) so Undo puts them back at their place without
 * reloading the thread, and so a delta never re-inserts them. Wiped on
 * sign-out with the rest of the private session memory.
 */
const viewerHiddenSnapshots = new Map<string, Map<string, Message>>();
registerPrivateSessionMemoryCleanup(() => viewerHiddenSnapshots.clear());

function hiddenSnapshotsOf(tenantID: string, conversationID: string) {
  const key = `${tenantID}:${conversationID}`;
  let snapshots = viewerHiddenSnapshots.get(key);
  if (!snapshots) {
    snapshots = new Map();
    viewerHiddenSnapshots.set(key, snapshots);
  }
  return snapshots;
}

/** MSG-SYNC-04: IDs this viewer deleted for themselves on this device. */
export function viewerHiddenMessageIDs(
  tenantID: string,
  conversationID: string,
): ReadonlySet<string> {
  return new Set(
    viewerHiddenSnapshots.get(`${tenantID}:${conversationID}`)?.keys() ?? [],
  );
}

/** Test helper: forget every in-memory Undo snapshot. */
export function resetViewerHiddenSnapshotsForTests() {
  viewerHiddenSnapshots.clear();
}

function withoutStar(message: Message): Message {
  return projectViewerStar(message, null);
}

/**
 * Removes hidden messages from the thread, every open context window, the
 * pinned strip, the Board polls and the starred list, keeping one snapshot
 * of each message for Undo.
 */
function hideCachedMessages(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  ids: ReadonlySet<string>,
) {
  if (ids.size === 0) return;
  const snapshots = hiddenSnapshotsOf(tenantID, conversationID);
  const keep = (message: Message) => {
    if (!snapshots.has(message.id)) {
      snapshots.set(message.id, withoutStar(message));
    }
  };
  queryClient.setQueryData<InfiniteData<MessagePage>>(
    conversationQueryKeys.messages(tenantID, conversationID),
    (data) => {
      if (!data) return data;
      const result = hideMessagesInPages(data, ids);
      result.removed.forEach(keep);
      return result.data;
    },
  );
  queryClient.setQueriesData<MessageContextWindow>(
    { queryKey: conversationQueryKeys.contexts(tenantID, conversationID) },
    (window) => {
      if (!window) return window;
      window.items.filter((item) => ids.has(item.id)).forEach(keep);
      return hideMessagesInWindow(window, ids);
    },
  );
  queryClient.setQueryData<ConversationPinsPage>(
    conversationQueryKeys.pins(tenantID, conversationID),
    (data) =>
      data
        ? {
            ...data,
            items: data.items.filter((item) => !ids.has(item.message_id)),
          }
        : data,
  );
  queryClient.setQueryData<InfiniteData<ConversationPollsPage>>(
    conversationQueryKeys.polls(tenantID, conversationID),
    (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => !ids.has(item.message_id)),
            })),
          }
        : data,
  );
  removeCachedStars(queryClient, tenantID, conversationID, ids);
}

/**
 * Undo: puts the snapshots back where they were. Returns the IDs that had
 * no snapshot here (hidden on another device or before a reload).
 */
function restoreCachedMessages(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  ids: ReadonlySet<string>,
): string[] {
  const snapshots = hiddenSnapshotsOf(tenantID, conversationID);
  const restored: Message[] = [];
  const missing: string[] = [];
  for (const id of ids) {
    const snapshot = snapshots.get(id);
    if (snapshot) {
      restored.push(snapshot);
      snapshots.delete(id);
    } else {
      missing.push(id);
    }
  }
  if (restored.length > 0) {
    queryClient.setQueryData<InfiniteData<MessagePage>>(
      conversationQueryKeys.messages(tenantID, conversationID),
      (data) => (data ? restoreMessagesInPages(data, restored) : data),
    );
    queryClient.setQueriesData<MessageContextWindow>(
      { queryKey: conversationQueryKeys.contexts(tenantID, conversationID) },
      (window) => (window ? restoreMessagesInWindow(window, restored) : window),
    );
  }
  void invalidateSharedBoard(queryClient, tenantID, conversationID);
  return missing;
}

function removeCachedStars(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  ids: ReadonlySet<string>,
) {
  queryClient.setQueryData<InfiniteData<StarredMessagesPage>>(
    conversationQueryKeys.starred(tenantID, conversationID),
    (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => !ids.has(item.message_id)),
            })),
          }
        : data,
  );
}

/** Writes the viewer's star (or its removal) into the thread caches. */
function starCachedMessages(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  stars: ReadonlyMap<string, string | null>,
) {
  if (stars.size === 0) return;
  mapCachedMessages(queryClient, tenantID, conversationID, (item) =>
    stars.has(item.id)
      ? projectViewerStar(item, stars.get(item.id) ?? null)
      : item,
  );
  const unstarred = new Set(
    [...stars].flatMap(([id, at]) => (at === null ? [id] : [])),
  );
  if (unstarred.size > 0) {
    removeCachedStars(queryClient, tenantID, conversationID, unstarred);
  }
}

function cachedMessageIDs(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
): Set<string> {
  const ids = new Set<string>();
  const data = queryClient.getQueryData<InfiniteData<MessagePage>>(
    conversationQueryKeys.messages(tenantID, conversationID),
  );
  for (const page of data?.pages ?? []) {
    for (const item of page.items) ids.add(item.id);
  }
  return ids;
}

/**
 * MSG-SYNC-04: applies the viewer's mark changes from another device (or
 * the echo of this one): hides or restores messages, moves stars, and keeps
 * the Board, pins, polls and list previews in step. Returns true when a
 * restored message is not cached here, so the thread must reload.
 */
export function applyViewerMarkChanges(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  marks: readonly ViewerMessageMarkItem[],
): boolean {
  if (marks.length === 0) return false;
  const snapshots = hiddenSnapshotsOf(tenantID, conversationID);
  const cached = cachedMessageIDs(queryClient, tenantID, conversationID);
  const hide = new Set<string>();
  const restore = new Set<string>();
  const stars = new Map<string, string | null>();
  let reload = false;
  for (const mark of marks) {
    if (mark.hidden) {
      hide.add(mark.message_id);
      continue;
    }
    if (snapshots.has(mark.message_id)) {
      restore.add(mark.message_id);
    } else if (!cached.has(mark.message_id) && !mark.starred) {
      // Hidden somewhere this device never saw it and restored since.
      reload = true;
    }
    stars.set(
      mark.message_id,
      mark.starred ? (mark.starred_at ?? new Date().toISOString()) : null,
    );
  }
  hideCachedMessages(queryClient, tenantID, conversationID, hide);
  if (restore.size > 0) {
    restoreCachedMessages(queryClient, tenantID, conversationID, restore);
  }
  starCachedMessages(queryClient, tenantID, conversationID, stars);
  void queryClient.invalidateQueries({
    exact: true,
    queryKey: conversationQueryKeys.starred(tenantID, conversationID),
  });
  if (hide.size > 0 || restore.size > 0 || reload) {
    void queryClient.invalidateQueries({
      queryKey: conversationQueryKeys.lists(tenantID),
    });
  }
  return reload;
}

/** MSG-SYNC-04: the viewer's starred messages, most recently starred first. */
export function useConversationStarredMessages(
  tenantID: string | undefined,
  conversationID: string | undefined,
  options: { enabled?: boolean } = {},
) {
  return useInfiniteQuery({
    queryKey: conversationQueryKeys.starred(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
    ),
    queryFn: ({ pageParam, signal }): Promise<StarredMessagesPage> =>
      listConversationViewerMarks(
        tenantID ?? "",
        conversationID ?? "",
        { cursor: pageParam ?? undefined, limit: conversationStarredPageSize },
        { baseUrl: getApiBaseUrl(), signal },
      ),
    enabled: (options.enabled ?? true) && Boolean(tenantID && conversationID),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    retry: shouldRetryConversationQuery,
    staleTime: 15_000,
  });
}

/** MSG-SYNC-04: one batch of the viewer's own marks (1..100 messages). */
export interface UpdateConversationViewerMarksInput {
  hidden?: boolean;
  messageIDs: readonly string[];
  starred?: boolean;
}

interface ViewerMarksRollback {
  hidden: Map<string, Message>;
  /** Restored IDs that had no Undo snapshot on this device. */
  missing: string[];
  queries: [QueryKey, unknown][];
}

/**
 * MSG-SYNC-04: stars, unstars, hides ("delete for me") or restores (Undo)
 * messages for this viewer only. The caches change at once (0 ms) and roll
 * back if the server refuses; other devices of the viewer catch up through
 * the marks_after cursor of GET /changes.
 */
export function useUpdateConversationViewerMarks(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation<
    UpdateConversationViewerMarksResponse,
    Error,
    UpdateConversationViewerMarksInput,
    ViewerMarksRollback | undefined
  >({
    mutationFn: async (input) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return updateConversationViewerMarks(
        tenantID ?? "",
        conversationID ?? "",
        {
          message_ids: [...input.messageIDs],
          ...(input.starred !== undefined ? { starred: input.starred } : {}),
          ...(input.hidden !== undefined ? { hidden: input.hidden } : {}),
        },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onMutate: async (input) => {
      if (!tenantID || !conversationID) return undefined;
      const keys: QueryKey[] = [
        conversationQueryKeys.messages(tenantID, conversationID),
        conversationQueryKeys.contexts(tenantID, conversationID),
        conversationQueryKeys.pins(tenantID, conversationID),
        conversationQueryKeys.polls(tenantID, conversationID),
        conversationQueryKeys.starred(tenantID, conversationID),
      ];
      await Promise.all(
        keys.map((queryKey) => queryClient.cancelQueries({ queryKey })),
      );
      const rollback: ViewerMarksRollback = {
        hidden: new Map(hiddenSnapshotsOf(tenantID, conversationID)),
        missing: [],
        queries: keys.flatMap((queryKey) =>
          queryClient.getQueriesData({ queryKey }),
        ),
      };
      const ids = new Set(input.messageIDs);
      if (input.hidden === true) {
        hideCachedMessages(queryClient, tenantID, conversationID, ids);
      } else {
        if (input.hidden === false) {
          rollback.missing = restoreCachedMessages(
            queryClient,
            tenantID,
            conversationID,
            ids,
          );
        }
        if (input.starred !== undefined) {
          const at = input.starred ? new Date().toISOString() : null;
          starCachedMessages(
            queryClient,
            tenantID,
            conversationID,
            new Map([...ids].map((id) => [id, at])),
          );
        }
      }
      return rollback;
    },
    onError: (_error, _input, rollback) => {
      if (!tenantID || !conversationID || !rollback) return;
      const snapshots = hiddenSnapshotsOf(tenantID, conversationID);
      snapshots.clear();
      for (const [id, message] of rollback.hidden) snapshots.set(id, message);
      for (const [queryKey, data] of rollback.queries) {
        queryClient.setQueryData(queryKey, data);
      }
    },
    onSuccess: (result, input, rollback) => {
      if (!tenantID || !conversationID) return;
      // The server's starred_at wins over the optimistic one.
      starCachedMessages(
        queryClient,
        tenantID,
        conversationID,
        new Map(
          result.items
            .filter((item) => !item.hidden)
            .map((item) => [
              item.message_id,
              item.starred ? (item.starred_at ?? null) : null,
            ]),
        ),
      );
      void queryClient.invalidateQueries({
        exact: true,
        queryKey: conversationQueryKeys.starred(tenantID, conversationID),
      });
      if (input.hidden !== undefined) {
        void queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.lists(tenantID),
        });
      }
      if (input.hidden === false && (rollback?.missing.length ?? 0) > 0) {
        // An Undo for a message with no snapshot here reloads the thread.
        void queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.messages(tenantID, conversationID),
        });
      }
    },
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/** Writes a returned poll everywhere and refreshes who-voted sheets. */
function settlePollMutation(
  queryClient: QueryClient,
  tenantID: string | undefined,
  conversationID: string | undefined,
  messageID: string,
  poll: PollEmbed,
) {
  if (!tenantID || !conversationID) return;
  applyCachedMessagePoll(
    queryClient,
    tenantID,
    conversationID,
    messageID,
    poll,
  );
  void Promise.all([
    queryClient.invalidateQueries({
      exact: true,
      queryKey: conversationQueryKeys.polls(tenantID, conversationID),
    }),
    queryClient.invalidateQueries({
      queryKey: conversationQueryKeys.messagePollVoters(
        tenantID,
        conversationID,
        messageID,
      ),
    }),
  ]);
}

/** MSG-SYNC-03: replaces the viewer's choice (`[]` withdraws the vote). */
export function useVoteConversationPoll(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      messageID: string;
      optionIndexes: readonly number[];
    }) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return voteConversationPoll(
        tenantID ?? "",
        conversationID ?? "",
        input.messageID,
        { option_indexes: input.optionIndexes },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (poll, input) =>
      settlePollMutation(
        queryClient,
        tenantID,
        conversationID,
        input.messageID,
        poll,
      ),
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/** MSG-SYNC-03: adds one option to a poll that allows member options. */
export function useAddConversationPollOption(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { label: string; messageID: string }) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return addConversationPollOption(
        tenantID ?? "",
        conversationID ?? "",
        input.messageID,
        { label: input.label },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (poll, input) =>
      settlePollMutation(
        queryClient,
        tenantID,
        conversationID,
        input.messageID,
        poll,
      ),
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/** MSG-SYNC-03: closes a poll for good (creator or moderator). */
export function useCloseConversationPoll(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (messageID: string) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return closeConversationPoll(
        tenantID ?? "",
        conversationID ?? "",
        messageID,
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (poll, messageID) =>
      settlePollMutation(
        queryClient,
        tenantID,
        conversationID,
        messageID,
        poll,
      ),
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/** Transient failures are retried with the same client_mutation_id. */
export function shouldRetryReactionMutation(
  failureCount: number,
  error: Error,
) {
  if (failureCount >= 3) return false;
  if (error instanceof APIRequestError) {
    return error.status >= 500 && error.status < 600;
  }
  return error instanceof TypeError;
}

/** 0.5 s, 1 s, then 2 s between attempts. */
export function reactionMutationRetryDelay(attempt: number) {
  return 500 * 2 ** Math.max(0, attempt);
}

/**
 * MSG-SYNC-02: one idempotent reaction delta. It shares the conversation
 * CSRF scope, so reaction posts never rotate the token concurrently with
 * sends or recalls.
 */
export function useMutateConversationMessageReactions(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  return useMutation({
    mutationFn: async (input: {
      messageID: string;
      request: MessageReactionMutationRequest;
    }) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return mutateConversationMessageReactions(
        tenantID ?? "",
        conversationID ?? "",
        input.messageID,
        input.request,
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    retry: shouldRetryReactionMutation,
    retryDelay: reactionMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/**
 * MSG-SYNC-02: who reacted to a message, one tab at a time ("all" or a
 * single reaction key), newest pages appended.
 */
export function useConversationMessageReactions(
  tenantID: string | undefined,
  conversationID: string | undefined,
  messageID: string | undefined,
  reactionKey: MessageReactionKey | "all",
) {
  return useInfiniteQuery({
    queryKey: conversationQueryKeys.reactions(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
      messageID ?? "none",
      reactionKey,
    ),
    queryFn: ({ pageParam, signal }): Promise<MessageReactionListPage> =>
      listConversationMessageReactions(
        tenantID ?? "",
        conversationID ?? "",
        messageID ?? "",
        {
          cursor: pageParam ?? undefined,
          limit: conversationReactionPageSize,
          ...(reactionKey === "all" ? {} : { reaction_key: reactionKey }),
        },
        { baseUrl: getApiBaseUrl(), signal },
      ),
    enabled: Boolean(tenantID && conversationID && messageID),
    getNextPageParam: (lastPage) => lastPage.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    retry: shouldRetryConversationQuery,
    staleTime: 5_000,
  });
}

export function useSendConversationMessage(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SendMessageRequest) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return sendConversationMessage(
        tenantID ?? "",
        conversationID ?? "",
        input,
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (message) => {
      if (!tenantID || !conversationID) {
        return;
      }
      upsertCachedConversationMessage(
        queryClient,
        tenantID,
        conversationID,
        message,
      );
      // MSG-SYNC-03: a new poll (and a poll pinned on create) reaches the
      // Board and the pinned strip.
      syncSharedBoardCaches(queryClient, tenantID, conversationID, [message]);
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.messages(tenantID, conversationID),
        }),
        queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.detail(tenantID, conversationID),
        }),
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.lists(tenantID),
        }),
        invalidateTenantCapabilities(queryClient, tenantID),
      ]);
    },
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/** MSG-FORWARD-01: one forward of an existing message into one conversation. */
export interface ForwardConversationMessageInput {
  /**
   * Source attachments. Staged uploads belong to one conversation, so their
   * bytes are re-read from the source and staged again in the target.
   */
  attachments?: readonly MessageAttachment[];
  /** Reused across retries of the same target so a resend stays idempotent. */
  clientMessageID: string;
  content: string;
  embed?: SendMessageRequest["embed"];
  /**
   * Source attachment ID → attachment already staged in the target by an
   * earlier attempt. Filled in as uploads finish, so a retry skips them.
   */
  staged: Map<string, string>;
  targetConversationID: string;
}

/**
 * MSG-FORWARD-01: sends a copy of a message into another conversation the
 * viewer can post in. The server re-checks every permission: posting in the
 * target, reading each source attachment and sharing each card.
 */
export function useForwardConversationMessage(tenantID: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ForwardConversationMessageInput) => {
      const baseUrl = getApiBaseUrl();
      const attachmentIDs: string[] = [];
      for (const source of input.attachments ?? []) {
        let stagedID = input.staged.get(source.id);
        if (!stagedID) {
          const blob = await downloadConversationAttachmentBlob(
            tenantID ?? "",
            source.conversation_id,
            source.id,
            { baseUrl },
          );
          const csrf = await rotateCSRFToken({ baseUrl });
          const staged = await uploadConversationAttachment(
            tenantID ?? "",
            input.targetConversationID,
            {
              clientAttachmentID: crypto.randomUUID(),
              file: blob,
              fileName: source.display_name,
              ...(source.width_px !== undefined &&
              source.height_px !== undefined
                ? { heightPx: source.height_px, widthPx: source.width_px }
                : {}),
            },
            csrf.csrf_token,
            { baseUrl },
          );
          stagedID = staged.id;
          input.staged.set(source.id, stagedID);
        }
        attachmentIDs.push(stagedID);
      }
      const csrf = await rotateCSRFToken({ baseUrl });
      return sendConversationMessage(
        tenantID ?? "",
        input.targetConversationID,
        {
          client_message_id: input.clientMessageID,
          content: input.content,
          ...(input.embed ? { embed: input.embed } : {}),
          ...(attachmentIDs.length > 0
            ? { attachment_ids: attachmentIDs }
            : {}),
        },
        csrf.csrf_token,
        { baseUrl },
      );
    },
    onSuccess: (message, input) => {
      if (!tenantID) return;
      const targetID = input.targetConversationID;
      upsertCachedConversationMessage(queryClient, tenantID, targetID, message);
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.messages(tenantID, targetID),
        }),
        queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.detail(tenantID, targetID),
        }),
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.lists(tenantID),
        }),
        invalidateTenantCapabilities(queryClient, tenantID),
      ]);
    },
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

export function useMarkConversationRead(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (messageID: string) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return markConversationRead(
        tenantID ?? "",
        conversationID ?? "",
        { message_id: messageID },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (readState) => {
      if (!tenantID || !conversationID) {
        return;
      }
      const current = queryClient.getQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, conversationID),
      );
      const newestSequence =
        current?.pages.reduce(
          (newest, page) =>
            page.items.reduce(
              (pageNewest, message) => Math.max(pageNewest, message.sequence),
              newest,
            ),
          0,
        ) ?? 0;
      const reachedNewest = readState.last_read_sequence >= newestSequence;
      queryClient.setQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, conversationID),
        (messageData) => {
          if (!messageData) {
            return messageData;
          }
          return {
            ...messageData,
            pages: messageData.pages.map((page) => ({
              ...page,
              read_state: readState,
              unread_count: reachedNewest ? 0 : page.unread_count,
              unread_count_capped: reachedNewest
                ? false
                : page.unread_count_capped,
            })),
          };
        },
      );
      if (reachedNewest) {
        queryClient.setQueryData<Conversation>(
          conversationQueryKeys.detail(tenantID, conversationID),
          (conversation) =>
            conversation
              ? {
                  ...conversation,
                  unread_count: 0,
                  unread_count_capped: false,
                }
              : conversation,
        );
        queryClient.setQueriesData<InfiniteData<ConversationPage>>(
          { queryKey: conversationQueryKeys.lists(tenantID) },
          (conversationData) =>
            conversationData
              ? {
                  ...conversationData,
                  pages: conversationData.pages.map((page) => ({
                    ...page,
                    items: page.items.map((conversation) =>
                      conversation.id === conversationID
                        ? {
                            ...conversation,
                            unread_count: 0,
                            unread_count_capped: false,
                          }
                        : conversation,
                    ),
                  })),
                }
              : conversationData,
        );
      }
      // Always reconcile with the server. Another message can commit after the
      // loaded page but before this marker transaction reaches the client.
      void Promise.all([
        queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.messages(tenantID, conversationID),
        }),
        queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.detail(tenantID, conversationID),
        }),
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.lists(tenantID),
        }),
      ]);
    },
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

/** ADR-0042 host posting switch; the response is the new projection. */
export function useUpdateRoomConversationSettings(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (participantChatEnabled: boolean) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return updateRoomConversationSettings(
        tenantID ?? "",
        conversationID ?? "",
        { participant_chat_enabled: participantChatEnabled },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (conversation) => {
      if (!tenantID) return;
      mergeCachedConversation(queryClient, tenantID, conversation);
    },
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

/**
 * MSG-SYNC-05B: writes a settings response over the cached detail and list
 * rows. A merge, not a replace, so optional projections the response does
 * not repeat (last_message, unseen reactions) survive.
 */
export function mergeCachedConversation(
  queryClient: QueryClient,
  tenantID: string,
  conversation: Conversation,
) {
  queryClient.setQueryData<Conversation>(
    conversationQueryKeys.detail(tenantID, conversation.id),
    (previous) => (previous ? { ...previous, ...conversation } : conversation),
  );
  queryClient.setQueriesData<InfiniteData<ConversationPage>>(
    { queryKey: conversationQueryKeys.lists(tenantID) },
    (data) =>
      data
        ? {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === conversation.id
                  ? { ...item, ...conversation }
                  : item,
              ),
            })),
          }
        : data,
  );
}

/**
 * MSG-SYNC-05B (ADR-0048 v2 §6, D5): a class moderator lets every class
 * member who can post pin messages, or takes that back. The response is the
 * new projection (allow_member_pins, can_pin_messages, …).
 */
export function useUpdateClassConversationSettings(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (allowMemberPins: boolean) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return updateClassConversationSettings(
        tenantID ?? "",
        conversationID ?? "",
        { allow_member_pins: allowMemberPins },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (conversation) => {
      if (!tenantID) return;
      mergeCachedConversation(queryClient, tenantID, conversation);
    },
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/**
 * MSG-NICKNAME-01: sets (a string) or clears (`null`) the viewer's private
 * nickname for the other member of a direct conversation. The merge writes
 * `viewer_nickname` explicitly, so a cleared nickname (absent from the
 * response) also leaves the cached list rows and detail.
 */
export function useUpdateConversationNickname(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (nickname: string | null) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return updateConversationNickname(
        tenantID ?? "",
        conversationID ?? "",
        { nickname },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (conversation) => {
      if (!tenantID) return;
      mergeCachedConversation(queryClient, tenantID, {
        ...conversation,
        viewer_nickname: conversation.viewer_nickname,
      });
    },
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/**
 * MSG-SYNC-05B/05C: an author's unseen-reaction indicator as it was cached
 * (count, newest message, newest reaction and its reactor).
 */
type CachedUnseenReactions = UnseenReactionsState;

/** The cached list row of one conversation, when any list holds it. */
function cachedConversationRow(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
): Conversation | undefined {
  for (const [, data] of queryClient.getQueriesData<
    InfiniteData<ConversationPage>
  >({ queryKey: conversationQueryKeys.lists(tenantID) })) {
    for (const page of data?.pages ?? []) {
      const row = page.items.find((item) => item.id === conversationID);
      if (row) return row;
    }
  }
  return undefined;
}

/**
 * MSG-SYNC-05B: sets the "someone reacted to your message" indicator of one
 * conversation in the newest message page, the detail and the list rows.
 * Returns what the newest page (or the detail, or a list row) showed
 * before, so a failed acknowledgement can put back the same Zalo line.
 */
export function setCachedUnseenReactions(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  next: CachedUnseenReactions,
  targets: { messages?: boolean } = {},
): CachedUnseenReactions | null {
  const messagesKey = conversationQueryKeys.messages(tenantID, conversationID);
  const detailKey = conversationQueryKeys.detail(tenantID, conversationID);
  const first =
    queryClient.getQueryData<InfiniteData<MessagePage>>(messagesKey)?.pages[0];
  const detail = queryClient.getQueryData<Conversation>(detailKey);
  const previous =
    readUnseenReactions(first) ??
    readUnseenReactions(detail) ??
    readUnseenReactions(
      cachedConversationRow(queryClient, tenantID, conversationID),
    );
  if (targets.messages !== false) {
    queryClient.setQueryData<InfiniteData<MessagePage>>(messagesKey, (data) => {
      const page = data?.pages[0];
      if (!data || !page) return data;
      const updated = withUnseenReactions(page, next);
      return updated === page
        ? data
        : { ...data, pages: [updated, ...data.pages.slice(1)] };
    });
  }
  queryClient.setQueryData<Conversation>(detailKey, (conversation) =>
    conversation ? withUnseenReactions(conversation, next) : conversation,
  );
  queryClient.setQueriesData<InfiniteData<ConversationPage>>(
    { queryKey: conversationQueryKeys.lists(tenantID) },
    (data) => {
      if (!data) return data;
      let changed = false;
      const pages = data.pages.map((page) => {
        let pageChanged = false;
        const items = page.items.map((item) => {
          if (item.id !== conversationID) return item;
          const updated = withUnseenReactions(item, next);
          if (updated !== item) pageChanged = true;
          return updated;
        });
        if (!pageChanged) return page;
        changed = true;
        return { ...page, items };
      });
      return changed ? { ...data, pages } : data;
    },
  );
  return previous;
}

/**
 * MSG-SYNC-05B (ADR-0048 v2 §6, D10): acknowledges reactions on the
 * viewer's own messages. The indicator (MSG-SYNC-05C: Zalo's
 * "<emoji> <name>" line) clears at once (and on the viewer's other devices
 * through the server); a failure puts back exactly what was shown. A list
 * or detail refresh already in flight is cancelled first, so a response
 * read before the acknowledgement never brings a stale line back. It never
 * touches unread state or the list order.
 */
export function useMarkConversationReactionsRead(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation<
    MarkConversationReactionsReadResponse,
    Error,
    void,
    { previous: CachedUnseenReactions | null }
  >({
    mutationFn: async () => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return markConversationReactionsRead(
        tenantID ?? "",
        conversationID ?? "",
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onMutate: async () => {
      if (!tenantID || !conversationID) return { previous: null };
      // Clear first (no frame shows the stale line), then drop refreshes
      // that started before the acknowledgement.
      const previous = setCachedUnseenReactions(
        queryClient,
        tenantID,
        conversationID,
        { count: 0 },
      );
      const inFlightWithData = (query: {
        state: { data: unknown; fetchStatus: string };
      }) =>
        query.state.data !== undefined &&
        query.state.fetchStatus === "fetching";
      await Promise.all([
        queryClient.cancelQueries({
          exact: true,
          predicate: inFlightWithData,
          queryKey: conversationQueryKeys.detail(tenantID, conversationID),
        }),
        queryClient.cancelQueries({
          predicate: inFlightWithData,
          queryKey: conversationQueryKeys.lists(tenantID),
        }),
      ]);
      // A cancelled refresh reverts to the data read before it; keep the
      // indicator cleared there too.
      setCachedUnseenReactions(
        queryClient,
        tenantID,
        conversationID,
        { count: 0 },
        { messages: false },
      );
      return { previous };
    },
    onError: (_error, _input, context) => {
      const previous = context?.previous;
      if (!tenantID || !conversationID || !previous || previous.count === 0) {
        return;
      }
      setCachedUnseenReactions(queryClient, tenantID, conversationID, previous);
    },
    onSuccess: (result) => {
      if (!tenantID || !conversationID) return;
      setCachedUnseenReactions(queryClient, tenantID, conversationID, {
        count: result.unseen_reaction_count,
      });
    },
    retry: shouldRetryIdempotentMutation,
    retryDelay: idempotentMutationRetryDelay,
    scope: conversationCSRFMutationScope,
  });
}

/** The newest message of a conversation the cache already holds. */
function cachedNewestMessageID(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
): string | undefined {
  const data = queryClient.getQueryData<InfiniteData<MessagePage>>(
    conversationQueryKeys.messages(tenantID, conversationID),
  );
  let newest: Message | undefined;
  for (const page of data?.pages ?? []) {
    for (const item of page.items) {
      if (!newest || item.sequence > newest.sequence) newest = item;
    }
  }
  return newest?.id;
}

/** Clears (or puts back) one list row's unread badge in every cache. */
function setCachedRowUnread(
  queryClient: QueryClient,
  tenantID: string,
  conversationID: string,
  unread: { unread_count: number; unread_count_capped: boolean },
) {
  queryClient.setQueriesData<InfiniteData<ConversationPage>>(
    { queryKey: conversationQueryKeys.lists(tenantID) },
    (data) => {
      if (!data) return data;
      let changed = false;
      const pages = data.pages.map((page) => {
        if (!page.items.some((item) => item.id === conversationID)) {
          return page;
        }
        changed = true;
        return {
          ...page,
          items: page.items.map((item) =>
            item.id === conversationID ? { ...item, ...unread } : item,
          ),
        };
      });
      return changed ? { ...data, pages } : data;
    },
  );
  queryClient.setQueryData<Conversation>(
    conversationQueryKeys.detail(tenantID, conversationID),
    (conversation) =>
      conversation ? { ...conversation, ...unread } : conversation,
  );
}

export interface ConversationListReadResult {
  readonly read: boolean;
  readonly reactionsRead: boolean;
}

/**
 * MSG-TEAMS-CODE-ZALO-MENU-01: Zalo's "Đánh dấu đã đọc" from a list row's
 * "…" menu, without opening the conversation. The row's unread badge and
 * reaction line clear at once (0 ms); then the newest message — the list's
 * `last_message` or the newest cached one — is marked read
 * (`POST …/read`) and, when the row shows reactions the viewer has not
 * seen, those are acknowledged (`POST …/reactions/read`). A failure puts
 * the row back and the next refresh reconciles with the server.
 */
export function useMarkConversationListRead(tenantID: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation<
    ConversationListReadResult,
    Error,
    Conversation,
    {
      reactions: CachedUnseenReactions | null;
      unread: { unread_count: number; unread_count_capped: boolean };
    }
  >({
    mutationFn: async (conversation) => {
      if (!tenantID) {
        return { reactionsRead: false, read: false };
      }
      const unread =
        conversation.unread_count > 0 || conversation.unread_count_capped;
      const messageID =
        conversation.last_message?.message_id ??
        cachedNewestMessageID(queryClient, tenantID, conversation.id);
      let read = false;
      if (unread && messageID) {
        const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
        await markConversationRead(
          tenantID,
          conversation.id,
          { message_id: messageID },
          csrf.csrf_token,
          { baseUrl: getApiBaseUrl() },
        );
        read = true;
      }
      let reactionsRead = false;
      if ((conversation.unseen_reaction_count ?? 0) > 0) {
        const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
        await markConversationReactionsRead(
          tenantID,
          conversation.id,
          csrf.csrf_token,
          { baseUrl: getApiBaseUrl() },
        );
        reactionsRead = true;
      }
      return { reactionsRead, read };
    },
    onMutate: async (conversation) => {
      const unread = {
        unread_count: conversation.unread_count,
        unread_count_capped: conversation.unread_count_capped,
      };
      if (!tenantID) return { reactions: null, unread };
      // Clear first (no frame shows the badge), then drop list refreshes
      // that started before the marker and clear their result too.
      const clear = () => {
        setCachedRowUnread(queryClient, tenantID, conversation.id, {
          unread_count: 0,
          unread_count_capped: false,
        });
        return setCachedUnseenReactions(
          queryClient,
          tenantID,
          conversation.id,
          { count: 0 },
        );
      };
      const reactions = clear();
      await queryClient.cancelQueries({
        predicate: (query) =>
          query.state.data !== undefined &&
          query.state.fetchStatus === "fetching",
        queryKey: conversationQueryKeys.lists(tenantID),
      });
      clear();
      return { reactions, unread };
    },
    onError: (_error, conversation, context) => {
      if (!tenantID || !context) return;
      setCachedRowUnread(
        queryClient,
        tenantID,
        conversation.id,
        context.unread,
      );
      if (context.reactions && context.reactions.count > 0) {
        setCachedUnseenReactions(
          queryClient,
          tenantID,
          conversation.id,
          context.reactions,
        );
      }
    },
    onSettled: (_result, _error, conversation) => {
      if (!tenantID) return;
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.lists(tenantID),
        }),
        queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.detail(tenantID, conversation.id),
        }),
        queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.messages(tenantID, conversation.id),
        }),
      ]);
    },
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

/** Stages one attachment; uploads queue behind other CSRF mutations. */
export function useUploadConversationAttachment(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  return useMutation({
    mutationFn: async (input: UploadConversationAttachmentInput) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return uploadConversationAttachment(
        tenantID ?? "",
        conversationID ?? "",
        input,
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

export function useDeleteConversationMessage(
  tenantID: string | undefined,
  conversationID: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      expectedVersion: number;
      messageID: string;
    }) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return deleteConversationMessage(
        tenantID ?? "",
        conversationID ?? "",
        input.messageID,
        { expected_version: input.expectedVersion },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (message) => {
      if (!tenantID || !conversationID) return;
      upsertCachedConversationMessage(
        queryClient,
        tenantID,
        conversationID,
        message,
      );
      // MSG-SYNC-01: an open context window shows the tombstone too.
      queryClient.setQueriesData<MessageContextWindow>(
        { queryKey: conversationQueryKeys.contexts(tenantID, conversationID) },
        (window) =>
          window ? upsertContextWindowMessage(window, message) : window,
      );
      // MSG-SYNC-03: a recalled pin or poll leaves the strip and the Board.
      syncSharedBoardCaches(queryClient, tenantID, conversationID, [message]);
      void Promise.all([
        queryClient.invalidateQueries({
          exact: true,
          queryKey: conversationQueryKeys.messages(tenantID, conversationID),
        }),
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.lists(tenantID),
        }),
      ]);
    },
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

/** Reauthorized attachment bytes for a revocable object URL. */
export function fetchConversationAttachmentBlob(
  tenantID: string,
  conversationID: string,
  attachmentID: string,
  signal?: AbortSignal,
) {
  return downloadConversationAttachmentBlob(
    tenantID,
    conversationID,
    attachmentID,
    { baseUrl: getApiBaseUrl(), signal },
  );
}

async function synchronizeConversation(
  queryClient: QueryClient,
  tenantID: string,
  conversation: Conversation,
) {
  await queryClient.cancelQueries({
    exact: true,
    queryKey: conversationQueryKeys.detail(tenantID, conversation.id),
  });
  queryClient.setQueryData(
    conversationQueryKeys.detail(tenantID, conversation.id),
    conversation,
  );
  await queryClient.invalidateQueries({
    queryKey: conversationQueryKeys.lists(tenantID),
  });
}

export function invalidateTenantConversations(
  queryClient: QueryClient,
  tenantID: string | undefined,
) {
  if (!tenantID) {
    return Promise.resolve();
  }
  return queryClient.invalidateQueries({
    queryKey: conversationQueryKeys.tenant(tenantID),
  });
}

export function useCreateDirectConversation(tenantID: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateDirectConversationRequest) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return createDirectConversation(tenantID ?? "", input, csrf.csrf_token, {
        baseUrl: getApiBaseUrl(),
      });
    },
    onSuccess: (conversation) =>
      tenantID
        ? synchronizeConversation(queryClient, tenantID, conversation)
        : Promise.resolve(),
    onSettled: () =>
      Promise.all([
        invalidateTenantAudit(queryClient, tenantID),
        invalidateTenantCapabilities(queryClient, tenantID),
      ]),
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

export function useEnsureClassConversation(tenantID: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (classID: string) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return ensureClassConversation(tenantID ?? "", classID, csrf.csrf_token, {
        baseUrl: getApiBaseUrl(),
      });
    },
    onSuccess: (conversation) =>
      tenantID
        ? synchronizeConversation(queryClient, tenantID, conversation)
        : Promise.resolve(),
    onSettled: () =>
      Promise.all([
        invalidateTenantAudit(queryClient, tenantID),
        invalidateTenantCapabilities(queryClient, tenantID),
      ]),
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}

export function useEnsureMediaSpaceConversation(tenantID: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (mediaSpaceID: string) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return ensureMediaSpaceConversation(
        tenantID ?? "",
        mediaSpaceID,
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onSuccess: (conversation) =>
      tenantID
        ? synchronizeConversation(queryClient, tenantID, conversation)
        : Promise.resolve(),
    onSettled: () =>
      Promise.all([
        invalidateTenantConversations(queryClient, tenantID),
        invalidateTenantAudit(queryClient, tenantID),
        invalidateTenantCapabilities(queryClient, tenantID),
      ]),
    retry: false,
    scope: conversationCSRFMutationScope,
  });
}
