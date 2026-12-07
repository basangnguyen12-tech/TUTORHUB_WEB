import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import { APIRequestError } from "@tutorhub/api-client";
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isPeerOnline,
  peerPresenceBadge,
  peerPresenceLine,
  presenceFailureAction,
  presenceHeartbeatDelay,
  presenceQueryKey,
  useConversationPresenceHeartbeat,
} from "./presence";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const presencePath = "/api/v1/conversations/presence";

describe("presenceHeartbeatDelay", () => {
  it("follows the server cadence within safe bounds", () => {
    expect(presenceHeartbeatDelay(undefined)).toBe(60_000);
    expect(presenceHeartbeatDelay({ heartbeat_after_ms: 60_000 })).toBe(60_000);
    expect(presenceHeartbeatDelay({ heartbeat_after_ms: 1 })).toBe(15_000);
    expect(presenceHeartbeatDelay({ heartbeat_after_ms: 3_600_000 })).toBe(
      300_000,
    );
    expect(presenceHeartbeatDelay({ heartbeat_after_ms: Number.NaN })).toBe(
      60_000,
    );
  });
});

describe("presenceFailureAction", () => {
  const problem = (code: string, status: number) => ({
    code,
    status,
    title: code,
    type: "about:blank",
  });

  it("stops for a session or workspace that can no longer use Messages", () => {
    expect(presenceFailureAction(new APIRequestError(401), 60_000)).toEqual({
      kind: "stop",
    });
    expect(presenceFailureAction(new APIRequestError(404), 60_000)).toEqual({
      kind: "stop",
    });
    for (const code of [
      "feature_disabled",
      "conversation_forbidden",
      "feature_control_forbidden",
    ]) {
      expect(
        presenceFailureAction(
          new APIRequestError(403, problem(code, 403)),
          60_000,
        ),
      ).toEqual({ kind: "stop" });
    }
  });

  it("waits out the rate limit and retries anything else on cadence", () => {
    expect(
      presenceFailureAction(new APIRequestError(429, undefined, 120), 60_000),
    ).toEqual({ delayMs: 120_000, kind: "retry" });
    expect(
      presenceFailureAction(new APIRequestError(429, undefined, 5), 60_000),
    ).toEqual({ delayMs: 60_000, kind: "retry" });
    expect(
      presenceFailureAction(new APIRequestError(429, undefined, 3600), 60_000),
    ).toEqual({ delayMs: 300_000, kind: "retry" });
    expect(
      presenceFailureAction(
        new APIRequestError(403, problem("csrf_invalid", 403)),
        60_000,
      ),
    ).toEqual({ delayMs: 60_000, kind: "retry" });
    expect(presenceFailureAction(new TypeError("offline"), 60_000)).toEqual({
      delayMs: 60_000,
      kind: "retry",
    });
  });
});

describe("peer presence projection", () => {
  it("shows a dot only for a direct peer who is online now", () => {
    expect(
      isPeerOnline({ kind: "direct", peer_presence: { status: "online" } }),
    ).toBe(true);
    expect(
      isPeerOnline({
        kind: "direct",
        peer_presence: { inactive_minutes: 2, status: "recent" },
      }),
    ).toBe(false);
    expect(isPeerOnline({ kind: "direct", peer_presence: undefined })).toBe(
      false,
    );
    expect(
      isPeerOnline({ kind: "class", peer_presence: { status: "online" } }),
    ).toBe(false);
  });

  it("words recent activity in minutes, then hours, and hides the rest", () => {
    expect(peerPresenceLine({ status: "online" })).toEqual({
      key: "conversations.presenceOnline",
    });
    expect(
      peerPresenceLine({ inactive_minutes: 15, status: "recent" }),
    ).toEqual({
      key: "conversations.presenceMinutesAgo",
      values: { count: 15 },
    });
    expect(
      peerPresenceLine({ inactive_minutes: 59, status: "recent" }),
    ).toEqual({
      key: "conversations.presenceMinutesAgo",
      values: { count: 59 },
    });
    expect(
      peerPresenceLine({ inactive_minutes: 60, status: "recent" }),
    ).toEqual({ key: "conversations.presenceHoursAgo", values: { count: 1 } });
    expect(
      peerPresenceLine({ inactive_minutes: 5000, status: "recent" }),
    ).toEqual({ key: "conversations.presenceHoursAgo", values: { count: 23 } });
    expect(
      peerPresenceLine({ inactive_minutes: 0, status: "recent" }),
    ).toBeNull();
    expect(peerPresenceLine({ status: "recent" })).toBeNull();
    expect(peerPresenceLine({ status: "offline" })).toBeNull();
    expect(peerPresenceLine({ status: "hidden" })).toBeNull();
    expect(peerPresenceLine(undefined)).toBeNull();
  });

  it("badges only a recently active direct peer, in the line's coarse time", () => {
    expect(
      peerPresenceBadge({
        kind: "direct",
        peer_presence: { inactive_minutes: 15, status: "recent" },
      }),
    ).toEqual({
      key: "conversations.presenceBadgeMinutes",
      values: { count: 15 },
    });
    expect(
      peerPresenceBadge({
        kind: "direct",
        peer_presence: { inactive_minutes: 60, status: "recent" },
      }),
    ).toEqual({
      key: "conversations.presenceBadgeHours",
      values: { count: 1 },
    });
    expect(
      peerPresenceBadge({
        kind: "direct",
        peer_presence: { inactive_minutes: 5000, status: "recent" },
      }),
    ).toEqual({
      key: "conversations.presenceBadgeHours",
      values: { count: 23 },
    });
    // Online keeps the dot; nothing to badge without a real recent time.
    expect(
      peerPresenceBadge({
        kind: "direct",
        peer_presence: { status: "online" },
      }),
    ).toBeNull();
    expect(
      peerPresenceBadge({
        kind: "direct",
        peer_presence: { status: "recent" },
      }),
    ).toBeNull();
    expect(
      peerPresenceBadge({
        kind: "direct",
        peer_presence: { status: "offline" },
      }),
    ).toBeNull();
    expect(
      peerPresenceBadge({ kind: "direct", peer_presence: undefined }),
    ).toBeNull();
    expect(
      peerPresenceBadge({
        kind: "class",
        peer_presence: { inactive_minutes: 15, status: "recent" },
      }),
    ).toBeNull();
  });
});

describe("useConversationPresenceHeartbeat", () => {
  let visibility: DocumentVisibilityState = "visible";

  function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      headers: {
        "Content-Type":
          status >= 400 ? "application/problem+json" : "application/json",
      },
      status,
    });
  }

  function setVisibility(next: DocumentVisibilityState) {
    visibility = next;
    document.dispatchEvent(new Event("visibilitychange"));
  }

  function mount(
    presenceStatus = 200,
    seed?: { heartbeat_after_ms: number; share_presence: boolean },
  ) {
    const beats: string[] = [];
    const fetchMock = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/auth/csrf")) {
        return jsonResponse({ csrf_token: "presence-csrf" });
      }
      if (url.pathname === presencePath) {
        beats.push(request.method);
        if (presenceStatus !== 200) {
          return jsonResponse(
            {
              status: presenceStatus,
              title: "Unauthorized",
              type: "about:blank",
            },
            presenceStatus,
          );
        }
        return jsonResponse({
          heartbeat_after_ms: 60_000,
          share_presence: true,
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({
      defaultOptions: {
        mutations: { retry: false },
        queries: { retry: false },
      },
    });
    if (seed) queryClient.setQueryData(presenceQueryKey(tenantID), seed);
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const hook = renderHook(() => useConversationPresenceHeartbeat(tenantID), {
      wrapper,
    });
    return { beats, hook, queryClient };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    visibility = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "visibilityState");
  });

  it("beats on open, on the server cadence and pauses while hidden", async () => {
    const { beats, hook, queryClient } = mount();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(beats).toEqual(["POST"]);
    expect(queryClient.getQueryData(presenceQueryKey(tenantID))).toEqual({
      heartbeat_after_ms: 60_000,
      share_presence: true,
    });

    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(beats).toEqual(["POST", "POST"]);

    act(() => setVisibility("hidden"));
    await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
    expect(beats).toHaveLength(2);

    // Back in front after a long gap: one beat right away.
    act(() => setVisibility("visible"));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(beats).toHaveLength(3);

    hook.unmount();
    await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
    expect(beats).toHaveLength(3);
  });

  it("stops for good once the session is gone", async () => {
    const { beats } = mount(401);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(beats).toEqual(["POST"]);
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
    expect(beats).toEqual(["POST"]);
  });

  it("rests while the viewer does not share activity", async () => {
    const { beats } = mount(200, {
      heartbeat_after_ms: 60_000,
      share_presence: false,
    });
    await act(() => vi.advanceTimersByTimeAsync(3 * 60_000));
    expect(beats).toEqual([]);
  });
});
