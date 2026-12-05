import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import {
  APIRequestError,
  getLavieArtifactVersion,
  getLavieThread,
  getLavieUsage,
  hideLavieThread,
  listLavieThreadArtifacts,
  listLavieThreads,
  rotateCSRFToken,
  selectLavieBranch,
  setLavieFeedback,
  updateLavieThread,
  type LavieFeedbackRequest,
  type LavieMessage,
  type LavieThread,
  type LavieThreadDetail,
  type LavieThreadList,
  type LavieThreadPatch,
} from "@tutorhub/api-client";

export function lavieBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL ?? "/api";
}

export async function lavieCSRFToken() {
  return (await rotateCSRFToken({ baseUrl: lavieBaseUrl() })).csrf_token;
}

let writeQueue: Promise<unknown> = Promise.resolve();

/**
 * LAVIE-02B: runs one CSRF-protected Lavie write with a fresh token, one at
 * a time. The session keeps a single CSRF token and every `GET /auth/csrf`
 * replaces it, so two uploads rotating at once would invalidate each other.
 * Never call it from inside another `withLavieWrite` callback.
 */
export function withLavieWrite<T>(
  write: (csrfToken: string) => Promise<T>,
): Promise<T> {
  const next = writeQueue.then(async () => write(await lavieCSRFToken()));
  writeQueue = next.catch(() => undefined);
  return next;
}

export const lavieQueryKeys = {
  all: (tenantID: string) => ["tenants", tenantID, "lavie"] as const,
  threadLists: (tenantID: string) =>
    ["tenants", tenantID, "lavie", "threads"] as const,
  threads: (tenantID: string, query: string) =>
    ["tenants", tenantID, "lavie", "threads", query] as const,
  thread: (tenantID: string, threadID: string) =>
    ["tenants", tenantID, "lavie", "thread", threadID] as const,
  usage: (tenantID: string) => ["tenants", tenantID, "lavie", "usage"] as const,
  /** LAVIE-03B: artifact metadata of one thread (no content). */
  artifacts: (tenantID: string, threadID: string) =>
    ["tenants", tenantID, "lavie", "artifacts", threadID] as const,
  /** LAVIE-04B: the user's active classes with their Lavie policy. */
  classes: (tenantID: string) =>
    ["tenants", tenantID, "lavie", "classes"] as const,
  classDocuments: (tenantID: string, classID: string) =>
    ["tenants", tenantID, "lavie", "class-documents", classID] as const,
  classPolicy: (tenantID: string, classID: string) =>
    ["tenants", tenantID, "lavie", "class-policy", classID] as const,
  /** LAVIE-04B: a Lavie share card's content (turn or artifact). */
  share: (tenantID: string, messageID: string) =>
    ["tenants", tenantID, "lavie", "share", messageID] as const,
  /** LAVIE-07B: the opt-in learning memory (switch, version, notes). */
  memories: (tenantID: string) =>
    ["tenants", tenantID, "lavie", "memories"] as const,
  /** LAVIE-07B: every mistake notebook query (lists and the due count). */
  mistakes: (tenantID: string) =>
    ["tenants", tenantID, "lavie", "mistakes"] as const,
  mistakeList: (tenantID: string, filter: string) =>
    ["tenants", tenantID, "lavie", "mistakes", "list", filter] as const,
  mistakeDue: (tenantID: string) =>
    ["tenants", tenantID, "lavie", "mistakes", "due"] as const,
  /** One immutable artifact version with its content. */
  artifactVersion: (
    tenantID: string,
    threadID: string,
    artifactID: string,
    version: number,
  ) =>
    [
      "tenants",
      tenantID,
      "lavie",
      "artifact-version",
      threadID,
      artifactID,
      version,
    ] as const,
};

const THREAD_PAGE_SIZE = 30;

/** Reads retry once, never on a 4xx answer. */
export function retryLavieRead(failureCount: number, error: Error) {
  return (
    failureCount < 1 &&
    !(
      error instanceof APIRequestError &&
      error.status >= 400 &&
      error.status < 500
    )
  );
}

/**
 * The caller's threads, filtered by title when `query` is set. With
 * `keepPrevious` (the search panel) the last results stay on screen while
 * the next term loads, but only results of the same workspace.
 */
export function useLavieThreads(
  tenantID: string,
  query: string,
  { keepPrevious = false }: { keepPrevious?: boolean } = {},
) {
  return useInfiniteQuery({
    placeholderData: keepPrevious
      ? (previous, previousQuery) =>
          previousQuery?.queryKey[1] === tenantID ? previous : undefined
      : undefined,
    queryKey: lavieQueryKeys.threads(tenantID, query),
    queryFn: ({ pageParam, signal }) =>
      listLavieThreads(
        tenantID,
        {
          cursor: pageParam || undefined,
          limit: THREAD_PAGE_SIZE,
          q: query || undefined,
        },
        { baseUrl: lavieBaseUrl(), signal },
      ),
    initialPageParam: "",
    getNextPageParam: (page: LavieThreadList) => page.next_cursor ?? undefined,
    enabled: Boolean(tenantID),
    retry: retryLavieRead,
    staleTime: 15_000,
  });
}

export function useLavieThread(tenantID: string, threadID: string | undefined) {
  return useQuery({
    queryKey: lavieQueryKeys.thread(tenantID, threadID ?? "none"),
    queryFn: ({ signal }) =>
      getLavieThread(tenantID, threadID ?? "", {
        baseUrl: lavieBaseUrl(),
        signal,
      }),
    enabled: Boolean(tenantID && threadID),
    retry: retryLavieRead,
    staleTime: 10_000,
  });
}

/** LAVIE-03B: every artifact of a thread with its version summaries. */
export function useLavieThreadArtifacts(
  tenantID: string,
  threadID: string | undefined,
) {
  return useQuery({
    queryKey: lavieQueryKeys.artifacts(tenantID, threadID ?? "none"),
    queryFn: ({ signal }) =>
      listLavieThreadArtifacts(tenantID, threadID ?? "", {
        baseUrl: lavieBaseUrl(),
        signal,
      }),
    enabled: Boolean(tenantID && threadID),
    retry: retryLavieRead,
    staleTime: 10_000,
  });
}

/** Versions are append-only: once read, a version never changes. */
export function useLavieArtifactVersion(
  tenantID: string,
  threadID: string,
  artifactID: string,
  version: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: lavieQueryKeys.artifactVersion(
      tenantID,
      threadID,
      artifactID,
      version,
    ),
    queryFn: ({ signal }) =>
      getLavieArtifactVersion(tenantID, threadID, artifactID, version, {
        baseUrl: lavieBaseUrl(),
        signal,
      }),
    enabled: enabled && Boolean(tenantID && threadID && artifactID),
    retry: retryLavieRead,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  });
}

export function useLavieUsage(tenantID: string) {
  return useQuery({
    queryKey: lavieQueryKeys.usage(tenantID),
    queryFn: ({ signal }) =>
      getLavieUsage(tenantID, { baseUrl: lavieBaseUrl(), signal }),
    enabled: Boolean(tenantID),
    retry: retryLavieRead,
    staleTime: 30_000,
  });
}

type ThreadPages = InfiniteData<LavieThreadList, string>;

/** Applies `update` to a thread wherever it is cached (lists and detail). */
export function patchCachedThread(
  queryClient: QueryClient,
  tenantID: string,
  threadID: string,
  update: (thread: LavieThread) => LavieThread,
) {
  queryClient.setQueriesData<ThreadPages>(
    { queryKey: lavieQueryKeys.threadLists(tenantID) },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) =>
            item.id === threadID ? update(item) : item,
          ),
        })),
      },
  );
  queryClient.setQueryData<LavieThreadDetail>(
    lavieQueryKeys.thread(tenantID, threadID),
    (detail) => detail && { ...detail, thread: update(detail.thread) },
  );
}

function removeCachedThread(
  queryClient: QueryClient,
  tenantID: string,
  threadID: string,
) {
  queryClient.setQueriesData<ThreadPages>(
    { queryKey: lavieQueryKeys.threadLists(tenantID) },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.filter((item) => item.id !== threadID),
        })),
      },
  );
  queryClient.removeQueries({
    exact: true,
    queryKey: lavieQueryKeys.thread(tenantID, threadID),
  });
}

/** The newest cached version of a thread (list rows lag behind runs). */
function freshestVersion(
  queryClient: QueryClient,
  tenantID: string,
  thread: LavieThread,
) {
  const detail = queryClient.getQueryData<LavieThreadDetail>(
    lavieQueryKeys.thread(tenantID, thread.id),
  );
  return Math.max(thread.version, detail?.thread.version ?? 0);
}

export function isVersionConflict(error: unknown) {
  return error instanceof APIRequestError && error.status === 409;
}

export function useUpdateLavieThread(tenantID: string) {
  const queryClient = useQueryClient();
  return useMutation<
    LavieThread,
    Error,
    { thread: LavieThread; patch: LavieThreadPatch }
  >({
    mutationFn: async ({ thread, patch }) => {
      const options = { baseUrl: lavieBaseUrl() };
      const save = (version: number) =>
        withLavieWrite((csrfToken) =>
          updateLavieThread(
            tenantID,
            thread.id,
            patch,
            version,
            csrfToken,
            options,
          ),
        );
      try {
        return await save(freshestVersion(queryClient, tenantID, thread));
      } catch (error) {
        if (!isVersionConflict(error)) throw error;
        // A run or another tab moved the version on: reload once and retry
        // the same intent against the current version.
        const current = await getLavieThread(tenantID, thread.id, options);
        queryClient.setQueryData(
          lavieQueryKeys.thread(tenantID, thread.id),
          current,
        );
        return save(current.thread.version);
      }
    },
    onSuccess: (thread) => {
      patchCachedThread(queryClient, tenantID, thread.id, () => thread);
    },
    // Pinning moves the row between groups; the server owns the order.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: lavieQueryKeys.threadLists(tenantID),
      }),
    retry: false,
  });
}

export function useHideLavieThread(tenantID: string) {
  const queryClient = useQueryClient();
  return useMutation<void, Error, { threadID: string }>({
    mutationFn: ({ threadID }) =>
      withLavieWrite((csrfToken) =>
        hideLavieThread(tenantID, threadID, csrfToken, {
          baseUrl: lavieBaseUrl(),
        }),
      ),
    onSuccess: (_result, { threadID }) => {
      removeCachedThread(queryClient, tenantID, threadID);
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: lavieQueryKeys.threadLists(tenantID),
      }),
    retry: false,
  });
}

export function useSelectLavieBranch(tenantID: string, threadID: string) {
  const queryClient = useQueryClient();
  return useMutation<LavieThreadDetail, Error, { messageID: string }>({
    mutationFn: ({ messageID }) =>
      withLavieWrite((csrfToken) =>
        selectLavieBranch(tenantID, threadID, messageID, csrfToken, {
          baseUrl: lavieBaseUrl(),
        }),
      ),
    onSuccess: (detail) => {
      queryClient.setQueryData(
        lavieQueryKeys.thread(tenantID, threadID),
        detail,
      );
      patchCachedThread(queryClient, tenantID, threadID, () => detail.thread);
    },
    retry: false,
  });
}

export function useLavieFeedback(tenantID: string, threadID: string) {
  const queryClient = useQueryClient();
  return useMutation<
    void,
    Error,
    { messageID: string; input: LavieFeedbackRequest }
  >({
    mutationFn: ({ messageID, input }) =>
      withLavieWrite((csrfToken) =>
        setLavieFeedback(tenantID, messageID, input, csrfToken, {
          baseUrl: lavieBaseUrl(),
        }),
      ),
    onSuccess: (_result, { messageID, input }) => {
      queryClient.setQueryData<LavieThreadDetail>(
        lavieQueryKeys.thread(tenantID, threadID),
        (detail) =>
          detail && {
            ...detail,
            messages: detail.messages.map((message): LavieMessage =>
              message.id === messageID
                ? {
                    ...message,
                    feedback_rating: input.rating,
                    feedback_reason:
                      input.rating === null ? null : (input.reason ?? null),
                  }
                : message,
            ),
          },
      );
    },
    retry: false,
  });
}
