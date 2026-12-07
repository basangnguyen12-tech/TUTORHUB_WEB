import { describe, expect, it, vi } from "vitest";
import {
  APIRequestError,
  getConversation,
  recordConversationPresence,
  updateConversationPresence,
} from "./index";
import type {
  Conversation,
  ConversationPeerPresence,
  ConversationPresenceState,
} from "./index";

// MSG-UX-POLISH-01 (ADR-0053): privacy-safe presence on direct chats, room
// session metadata and exact shared media counts. Every new response field
// is optional, so older servers keep type-checking.
const tenantID = "7f44c093-1cb2-46ae-8285-779b78728524";
const conversationID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
const baseUrl = "https://web.example.test/api";
const presencePath = "/api/v1/conversations/presence";

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
      ...headers,
    },
  });
}

function problem(
  code: string,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return jsonResponse(
    { code, detail: code, status, title: code, type: "about:blank" },
    status,
    headers,
  );
}

const sharing: ConversationPresenceState = {
  heartbeat_after_ms: 60000,
  share_presence: true,
};

const directConversation: Conversation = {
  created_at: "2026-12-01T01:00:00Z",
  id: conversationID,
  kind: "direct",
  participants: [],
  peer_presence: { inactive_minutes: 30, status: "recent" },
  shared_media_counts: { files: 3, images: 12 },
  title: "Lan",
  unread_count: 0,
  unread_count_capped: false,
  updated_at: "2026-12-01T01:00:00Z",
  viewer_access: { can_post_messages: true },
};

describe("MSG-UX-POLISH-01 presence API", () => {
  it("sends the heartbeat as an empty CSRF-protected POST", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(sharing));

    const result = await recordConversationPresence(tenantID, "beat-csrf", {
      baseUrl,
      fetch: fetchMock,
    });

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe(presencePath);
    expect(new URL(request.url).search).toBe("");
    expect(request.headers.get("X-CSRF-Token")).toBe("beat-csrf");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    await expect(request.clone().json()).resolves.toEqual({});
    expect(result).toEqual(sharing);
  });

  it("updates the sharing switch with PUT and only share_presence", async () => {
    const hidden: ConversationPresenceState = {
      heartbeat_after_ms: 60000,
      share_presence: false,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(hidden));

    const result = await updateConversationPresence(
      tenantID,
      { share_presence: false },
      "switch-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("PUT");
    expect(new URL(request.url).pathname).toBe(presencePath);
    expect(request.headers.get("X-CSRF-Token")).toBe("switch-csrf");
    await expect(request.clone().json()).resolves.toEqual({
      share_presence: false,
    });
    expect(result.share_presence).toBe(false);
  });

  it("reports the presence rate limit and requires a tenant", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        problem("quota_exceeded", 429, { "Retry-After": "9" }),
      )
      .mockResolvedValueOnce(problem("feature_disabled", 403));
    const beat = () =>
      recordConversationPresence(tenantID, "beat-csrf", {
        baseUrl,
        fetch: fetchMock,
      });

    const limited = await beat().catch((error: unknown) => error);
    expect(limited).toBeInstanceOf(APIRequestError);
    expect(limited).toMatchObject({ retryAfterSeconds: 9, status: 429 });
    await expect(beat()).rejects.toMatchObject({
      problem: { code: "feature_disabled" },
      status: 403,
    });

    const unscoped = vi.fn();
    await expect(
      recordConversationPresence(" ", "beat-csrf", {
        baseUrl,
        fetch: unscoped,
      }),
    ).rejects.toBeInstanceOf(TypeError);
    await expect(
      updateConversationPresence(" ", { share_presence: true }, "csrf", {
        baseUrl,
        fetch: unscoped,
      }),
    ).rejects.toBeInstanceOf(TypeError);
    expect(unscoped).not.toHaveBeenCalled();
  });
});

describe("MSG-UX-POLISH-01 conversation detail", () => {
  it("passes the delete-history watermark only when it is above zero", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(jsonResponse(directConversation)),
      );

    const plain = await getConversation(tenantID, conversationID, {
      baseUrl,
      fetch: fetchMock,
    });
    await getConversation(tenantID, conversationID, {
      afterSequence: 0,
      baseUrl,
      fetch: fetchMock,
    });
    await getConversation(tenantID, conversationID, {
      afterSequence: 41,
      baseUrl,
      fetch: fetchMock,
    });

    const urls = fetchMock.mock.calls.map(
      (call) => new URL((call[0] as Request).url),
    );
    expect(urls[0]?.search).toBe("");
    expect(urls[1]?.search).toBe("");
    expect(urls[2]?.searchParams.get("after_sequence")).toBe("41");
    expect(plain.shared_media_counts).toEqual({ files: 3, images: 12 });
    expect(plain.peer_presence).toEqual({
      inactive_minutes: 30,
      status: "recent",
    });
  });

  it("rejects an invalid watermark before any request", async () => {
    const fetchMock = vi.fn();
    for (const afterSequence of [-1, 1.5, Number.NaN]) {
      await expect(
        getConversation(tenantID, conversationID, {
          afterSequence,
          baseUrl,
          fetch: fetchMock,
        }),
      ).rejects.toBeInstanceOf(TypeError);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the room metadata and presence projections optional", () => {
    const room: Conversation = {
      created_at: "2026-12-01T01:00:00Z",
      id: conversationID,
      kind: "room",
      media_space_source_kind: "class_session",
      media_space_status: "ended",
      participants: [],
      room_ended_at: "2026-12-01T03:00:00Z",
      room_session_at: "2026-12-01T01:30:00Z",
      title: "Toán 10A",
      unread_count: 0,
      unread_count_capped: false,
      updated_at: "2026-12-01T01:00:00Z",
      viewer_access: { can_post_messages: false },
    };
    const hidden: ConversationPeerPresence = { status: "hidden" };
    const legacy: Conversation = {
      ...directConversation,
      peer_presence: undefined,
      shared_media_counts: undefined,
    };
    expect(room.room_session_at).toBe("2026-12-01T01:30:00Z");
    expect(hidden.inactive_minutes).toBeUndefined();
    expect(legacy.peer_presence).toBeUndefined();
  });
});
