import { useQuery, type QueryClient } from "@tanstack/react-query";
import { listLavieMemories, listLavieMistakes } from "@tutorhub/api-client";
import { lavieBaseUrl, lavieQueryKeys, retryLavieRead } from "./lavieQueries";

/**
 * LAVIE-07B: the reads the workspace needs before any dialog opens — the
 * memory switch (shown as "Đang bật / Đang tắt") and the number of
 * notebook entries due today (the 📓 badge). The dialogs share the cache.
 */
export function useLavieMemories(tenantID: string, enabled = true) {
  return useQuery({
    queryKey: lavieQueryKeys.memories(tenantID),
    queryFn: ({ signal }) =>
      listLavieMemories(tenantID, { baseUrl: lavieBaseUrl(), signal }),
    enabled: enabled && Boolean(tenantID),
    retry: retryLavieRead,
    staleTime: 30_000,
  });
}

export function useLavieMistakeDue(tenantID: string, enabled = true) {
  return useQuery({
    queryKey: lavieQueryKeys.mistakeDue(tenantID),
    queryFn: ({ signal }) =>
      listLavieMistakes(
        tenantID,
        { archived: false, due_only: true, limit: 1 },
        { baseUrl: lavieBaseUrl(), signal },
      ),
    select: (page) => page.due_count,
    enabled: enabled && Boolean(tenantID),
    retry: retryLavieRead,
    staleTime: 30_000,
  });
}

/** After a tutor answer, a review or any notebook change. */
export function invalidateLavieMistakes(
  queryClient: QueryClient,
  tenantID: string,
) {
  return queryClient.invalidateQueries({
    queryKey: lavieQueryKeys.mistakes(tenantID),
  });
}
