import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import {
  APIRequestError,
  recordConversationPresence,
  rotateCSRFToken,
  updateConversationPresence,
  type Conversation,
  type ConversationPeerPresence,
  type ConversationPresenceState,
} from "@tutorhub/api-client";
import {
  conversationCSRFMutationScope,
  conversationQueryKeys,
} from "./conversations";
import type { TranslationKey, TranslationValues } from "./i18n";

/**
 * MSG-UX-POLISH-01 (ADR-0053 §1): privacy-safe presence on direct chats.
 *
 * - The heartbeat runs only while Messages is open on a visible tab, at the
 *   server's `heartbeat_after_ms` cadence (60 s), pauses while hidden and
 *   beats right away when the tab becomes visible again.
 * - It shares the Messages CSRF mutation scope, so it never rotates the CSRF
 *   cookie under a send, a read marker or a reaction in flight.
 * - The client never sends a time; the server stores activity at most once a
 *   minute and only ever returns a coarse status.
 */
export const presenceHeartbeatFallbackMs = 60_000;
const presenceHeartbeatMinMs = 15_000;
const presenceHeartbeatMaxMs = 5 * 60_000;
/** A tab that flips visible again within this gap does not beat twice. */
const presenceVisibleGapMs = 10_000;

function getApiBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL ?? "/api";
}

export function presenceQueryKey(tenantID: string) {
  return [...conversationQueryKeys.tenant(tenantID), "presence"] as const;
}

/** The server cadence, clamped so a bad value can neither spam nor stall. */
export function presenceHeartbeatDelay(
  state: Pick<ConversationPresenceState, "heartbeat_after_ms"> | undefined,
): number {
  const requested = state?.heartbeat_after_ms;
  if (typeof requested !== "number" || !Number.isFinite(requested)) {
    return presenceHeartbeatFallbackMs;
  }
  return Math.min(
    presenceHeartbeatMaxMs,
    Math.max(presenceHeartbeatMinMs, requested),
  );
}

/**
 * What a failed heartbeat means: `stop` for a session or workspace that can
 * no longer use Messages, `wait` (with a delay) for the rate limit, else
 * `retry` on the normal cadence.
 */
export function presenceFailureAction(
  error: unknown,
  cadenceMs: number,
): { kind: "stop" } | { kind: "retry"; delayMs: number } {
  if (error instanceof APIRequestError) {
    if (error.status === 401 || error.status === 404) return { kind: "stop" };
    const code = error.problem?.code;
    if (
      error.status === 403 &&
      (code === "feature_disabled" ||
        code === "conversation_forbidden" ||
        code === "feature_control_forbidden")
    ) {
      return { kind: "stop" };
    }
    if (error.status === 429) {
      const retryAfterMs = (error.retryAfterSeconds ?? 0) * 1000;
      return {
        kind: "retry",
        delayMs: Math.min(
          presenceHeartbeatMaxMs,
          Math.max(cadenceMs, retryAfterMs),
        ),
      };
    }
  }
  return { kind: "retry", delayMs: cadenceMs };
}

/** The viewer's own presence settings, as the last response reported them. */
export function useConversationPresenceSettings(tenantID: string | undefined) {
  const query = useQuery<ConversationPresenceState>({
    queryKey: presenceQueryKey(tenantID ?? "inactive"),
    // Written only by the heartbeat and the switch; never fetched on read.
    queryFn: skipToken,
    staleTime: Number.POSITIVE_INFINITY,
  });
  return query.data;
}

/**
 * Keeps the viewer's activity fresh while Messages is visible. Mount it
 * once, in the Messages page.
 */
export function useConversationPresenceHeartbeat(
  tenantID: string | undefined,
  enabled = true,
) {
  const queryClient = useQueryClient();
  const settings = useConversationPresenceSettings(tenantID);
  // Nothing is recorded while sharing is off, so the heartbeat rests until
  // the switch turns sharing back on (that request records activity).
  const sharing = settings?.share_presence !== false;
  const { mutateAsync } = useMutation<ConversationPresenceState, Error, void>({
    mutationFn: async () => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return recordConversationPresence(tenantID ?? "", csrf.csrf_token, {
        baseUrl: getApiBaseUrl(),
      });
    },
    onSuccess: (state) => {
      if (tenantID) {
        queryClient.setQueryData(presenceQueryKey(tenantID), state);
      }
    },
    retry: false,
    scope: conversationCSRFMutationScope,
  });
  useEffect(() => {
    if (!enabled || !tenantID || !sharing || typeof document === "undefined") {
      return undefined;
    }
    let stopped = false;
    let inFlight = false;
    let lastBeat = 0;
    let timer: number | undefined;
    let cadence = presenceHeartbeatDelay(
      queryClient.getQueryData<ConversationPresenceState>(
        presenceQueryKey(tenantID),
      ),
    );

    const schedule = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, delay);
    };

    function run() {
      if (stopped || inFlight || document.visibilityState !== "visible") {
        return;
      }
      inFlight = true;
      lastBeat = Date.now();
      // mutateAsync is stable for the observer's lifetime.
      mutateAsync()
        .then((state) => {
          cadence = presenceHeartbeatDelay(state);
          if (!stopped && state.share_presence) schedule(cadence);
        })
        .catch((error: unknown) => {
          const action = presenceFailureAction(error, cadence);
          if (action.kind === "stop") {
            stopped = true;
          } else if (!stopped) {
            schedule(action.delayMs);
          }
        })
        .finally(() => {
          inFlight = false;
        });
    }

    const onVisibility = () => {
      if (document.visibilityState !== "visible") {
        window.clearTimeout(timer);
        return;
      }
      if (Date.now() - lastBeat >= presenceVisibleGapMs) {
        run();
      } else if (!inFlight) {
        schedule(Math.max(0, lastBeat + cadence - Date.now()));
      }
    };

    run();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, mutateAsync, queryClient, sharing, tenantID]);
}

/**
 * The "Show activity status" switch. Optimistic: the switch moves at once
 * and rolls back if the server refuses. Turning sharing off also hides every
 * other member's status from the viewer, so conversation projections reload.
 */
export function useUpdateConversationPresence(tenantID: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation<
    ConversationPresenceState,
    Error,
    boolean,
    { previous: ConversationPresenceState | undefined }
  >({
    mutationFn: async (share) => {
      const csrf = await rotateCSRFToken({ baseUrl: getApiBaseUrl() });
      return updateConversationPresence(
        tenantID ?? "",
        { share_presence: share },
        csrf.csrf_token,
        { baseUrl: getApiBaseUrl() },
      );
    },
    onMutate: (share) => {
      if (!tenantID) return { previous: undefined };
      const key = presenceQueryKey(tenantID);
      const previous = queryClient.getQueryData<ConversationPresenceState>(key);
      queryClient.setQueryData<ConversationPresenceState>(key, {
        heartbeat_after_ms:
          previous?.heartbeat_after_ms ?? presenceHeartbeatFallbackMs,
        share_presence: share,
      });
      return { previous };
    },
    onError: (_error, _share, context) => {
      if (!tenantID) return;
      const key = presenceQueryKey(tenantID);
      if (context?.previous) {
        queryClient.setQueryData(key, context.previous);
      } else {
        queryClient.removeQueries({ exact: true, queryKey: key });
      }
    },
    onSuccess: async (state) => {
      if (!tenantID) return;
      queryClient.setQueryData(presenceQueryKey(tenantID), state);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.lists(tenantID),
        }),
        queryClient.invalidateQueries({
          queryKey: [...conversationQueryKeys.tenant(tenantID), "detail"],
        }),
      ]);
    },
    scope: conversationCSRFMutationScope,
  });
}

/** A green dot is shown only for a peer who is online right now. */
export function isPeerOnline(
  conversation: Pick<Conversation, "kind" | "peer_presence">,
): boolean {
  return (
    conversation.kind === "direct" &&
    conversation.peer_presence?.status === "online"
  );
}

export interface PresenceLine {
  key: TranslationKey;
  values?: TranslationValues;
}

/**
 * The status line of a direct peer: "Active now", "Active 15 min ago" or
 * "Active 3 h ago"; `null` (the caller shows "Direct chat") when the status
 * is hidden, offline or unknown.
 */
export function peerPresenceLine(
  presence: ConversationPeerPresence | undefined,
): PresenceLine | null {
  if (!presence) return null;
  if (presence.status === "online") {
    return { key: "conversations.presenceOnline" };
  }
  if (presence.status !== "recent") return null;
  const minutes = presence.inactive_minutes;
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes < 1) {
    return null;
  }
  if (minutes < 60) {
    return {
      key: "conversations.presenceMinutesAgo",
      values: { count: Math.floor(minutes) },
    };
  }
  return {
    key: "conversations.presenceHoursAgo",
    values: { count: Math.min(23, Math.floor(minutes / 60)) },
  };
}

/**
 * Messenger-style avatar badge for a direct peer who was active recently:
 * the same coarse time as the status line, shortened ("15 phút", "1 giờ").
 * `null` while the peer is online (the green dot shows instead) and whenever
 * the status line itself is hidden.
 */
export function peerPresenceBadge(
  conversation: Pick<Conversation, "kind" | "peer_presence">,
): PresenceLine | null {
  if (
    conversation.kind !== "direct" ||
    conversation.peer_presence?.status !== "recent"
  ) {
    return null;
  }
  const line = peerPresenceLine(conversation.peer_presence);
  if (!line) return null;
  return {
    key:
      line.key === "conversations.presenceHoursAgo"
        ? "conversations.presenceBadgeHours"
        : "conversations.presenceBadgeMinutes",
    values: line.values,
  };
}
