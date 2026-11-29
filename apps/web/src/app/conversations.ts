import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import {
  APIRequestError,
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
  listConversations,
  markConversationRead,
  mutateConversationMessageReactions,
  rotateCSRFToken,
  sendConversationMessage,
  updateRoomConversationSettings,
  uploadConversationAttachment,
  type Conversation,
  type ConversationPage,
  type CreateDirectConversationRequest,
  type Message,
  type MessageAttachment,
  type MessageContextWindow,
  type MessagePage,
  type MessageReactionKey,
  type MessageReactionListPage,
  type MessageReactionMutationRequest,
  type MessageReactionsSummary,
  type SendMessageRequest,
  type TenantCapabilities,
  type UploadConversationAttachmentInput,
} from "@tutorhub/api-client";
import {
  CHAT_SYNC_IDLE_MS,
  chatSyncDelay,
  mergeContextWindowChanges,
  mergeConversationChanges,
  reprojectReply,
  upsertContextWindowMessage,
} from "../features/chat-actions/chatSync";
import { invalidateTenantAudit } from "./audit";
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
const conversationCSRFMutationScope = { id: "conversation-csrf-mutation" };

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
}

export function useConversation(
  tenantID: string | undefined,
  conversationID: string | undefined,
  options: ConversationLiveOptions = {},
) {
  return useQuery({
    queryKey: conversationQueryKeys.detail(
      tenantID ?? "inactive",
      conversationID ?? "invalid",
    ),
    queryFn: ({ signal }) =>
      getConversation(tenantID ?? "", conversationID ?? "", {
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
 * thread with the server and stops.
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
          { after_seq: afterSeq },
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
          await queryClient.invalidateQueries({ exact: true, queryKey: key });
        } else if (
          changes.items.length > 0 ||
          changes.activity_seq !== afterSeq
        ) {
          if (changes.items.length > 0) markActivity();
          queryClient.setQueryData<InfiniteData<MessagePage>>(key, (data) =>
            data ? mergeConversationChanges(data, changes) : data,
          );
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
  const replace = (item: Message): Message => {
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
  };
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
      queryClient.setQueryData(
        conversationQueryKeys.detail(tenantID, conversation.id),
        conversation,
      );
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
