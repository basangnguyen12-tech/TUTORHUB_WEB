import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  APIRequestError,
  getLavieClassPolicy,
  issueLavieClassDocumentView,
  listLavieClassDocuments,
  listLavieClasses,
  updateLavieClassPolicy,
  type LavieClassList,
  type LavieClassPolicy,
  type LavieClassPolicyUpdate,
  type RoomDocumentViewCapability,
} from "@tutorhub/api-client";
import {
  lavieBaseUrl,
  lavieQueryKeys,
  retryLavieRead,
  withLavieWrite,
} from "./lavieQueries";

/**
 * LAVIE-04B: class context for Lavie — the user's active classes (with each
 * class's policy and the user's role there), a class's PDF documents and
 * the policy form. Every write goes through `withLavieWrite`, one at a time
 * with a fresh CSRF token.
 */

export function useLavieClasses(tenantID: string, enabled = true) {
  return useQuery({
    queryKey: lavieQueryKeys.classes(tenantID),
    queryFn: ({ signal }) =>
      listLavieClasses(tenantID, { baseUrl: lavieBaseUrl(), signal }),
    enabled: enabled && Boolean(tenantID),
    retry: retryLavieRead,
    staleTime: 30_000,
  });
}

export function useLavieClassDocuments(
  tenantID: string,
  classID: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: lavieQueryKeys.classDocuments(tenantID, classID ?? "none"),
    queryFn: ({ signal }) =>
      listLavieClassDocuments(tenantID, classID ?? "", {
        baseUrl: lavieBaseUrl(),
        signal,
      }),
    enabled: enabled && Boolean(tenantID && classID),
    retry: retryLavieRead,
    staleTime: 30_000,
  });
}

/** The policy with the class's custom instructions (staff only see them). */
export function useLavieClassPolicy(
  tenantID: string,
  classID: string,
  enabled = true,
) {
  return useQuery({
    queryKey: lavieQueryKeys.classPolicy(tenantID, classID),
    queryFn: ({ signal }) =>
      getLavieClassPolicy(tenantID, classID, {
        baseUrl: lavieBaseUrl(),
        signal,
      }),
    enabled: enabled && Boolean(tenantID && classID),
    retry: retryLavieRead,
    staleTime: 0,
  });
}

/** Puts a saved policy into every cache that shows it. */
export function cacheLavieClassPolicy(
  queryClient: QueryClient,
  tenantID: string,
  classID: string,
  policy: LavieClassPolicy,
) {
  queryClient.setQueryData(
    lavieQueryKeys.classPolicy(tenantID, classID),
    policy,
  );
  queryClient.setQueryData<LavieClassList>(
    lavieQueryKeys.classes(tenantID),
    (list) =>
      list && {
        ...list,
        items: list.items.map((item) =>
          item.class_id === classID
            ? {
                ...item,
                // Only staff ever see a class's custom instructions.
                policy:
                  item.role === "staff"
                    ? policy
                    : { ...policy, custom_instructions: undefined },
              }
            : item,
        ),
      },
  );
}

export function isPolicyConflict(error: unknown) {
  return error instanceof APIRequestError && error.status === 412;
}

export function useUpdateLavieClassPolicy(tenantID: string, classID: string) {
  const queryClient = useQueryClient();
  return useMutation<
    LavieClassPolicy,
    Error,
    { input: LavieClassPolicyUpdate; version: number }
  >({
    mutationFn: ({ input, version }) =>
      withLavieWrite((csrfToken) =>
        updateLavieClassPolicy(tenantID, classID, input, version, csrfToken, {
          baseUrl: lavieBaseUrl(),
        }),
      ),
    onSuccess: (policy) => {
      cacheLavieClassPolicy(queryClient, tenantID, classID, policy);
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          exact: true,
          queryKey: lavieQueryKeys.usage(tenantID),
        }),
        queryClient.invalidateQueries({
          exact: true,
          queryKey: lavieQueryKeys.classes(tenantID),
        }),
      ]),
    retry: false,
  });
}

/** A fresh, version-bound, short-lived view capability for a class PDF. */
export function issueLavieClassDocumentCapability(
  tenantID: string,
  classID: string,
  fileID: string,
  signal?: AbortSignal,
): Promise<RoomDocumentViewCapability> {
  return withLavieWrite((csrfToken) =>
    issueLavieClassDocumentView(tenantID, classID, fileID, csrfToken, {
      baseUrl: lavieBaseUrl(),
      signal,
    }),
  );
}
