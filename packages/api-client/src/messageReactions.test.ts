import { describe, expect, it, vi } from "vitest";
import {
  APIRequestError,
  listConversationMessageReactions,
  mutateConversationMessageReactions,
} from "./index";
import type {
  ActiveMessage,
  ConversationViewerAccess,
  MessageReactionListPage,
  MessageReactionMutationRequest,
  MessageReactionsSummary,
} from "./index";

// MSG-SYNC-02 (ADR-0048 v2 §3): Zalo tap-accumulating reactions, the
// idempotent delta endpoint and the paginated "who reacted" sheet.
const tenantID = "7f44c093-1cb2-46ae-8285-779b78728524";
const conversationID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
const messageID = "b9170d5e-c354-44a8-9241-4571a5e26e57";
const actorID = "5391c8b2-1224-4105-a44e-452eb69d9884";
const mutationID = "0d6c6b5e-0d1b-4c0c-9f0e-5d6a8a3b7a11";
const baseUrl = "https://web.example.test/api";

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

describe("MSG-SYNC-02 message reactions API", () => {
  it("posts an add delta with CSRF and tenant headers and returns applied taps", async () => {
    const summary: MessageReactionsSummary = {
      applied_taps: 2,
      counts: { like: 5, love: 2 },
      mine: { counts: { love: 2 }, last: "love" },
      total: 7,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(summary));
    const input: MessageReactionMutationRequest = {
      client_mutation_id: mutationID,
      operation: "add",
      reaction_key: "love",
      taps: 3,
    };

    const result = await mutateConversationMessageReactions(
      tenantID,
      conversationID,
      messageID,
      input,
      "react-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe(
      `/api/v1/conversations/${conversationID}/messages/${messageID}/reactions`,
    );
    expect(request.headers.get("X-CSRF-Token")).toBe("react-csrf");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    await expect(request.clone().json()).resolves.toEqual(input);
    expect(result.applied_taps).toBe(2);
    expect(result.mine).toEqual({ counts: { love: 2 }, last: "love" });
  });

  it("posts a clear delta without a reaction key and accepts a zero total", async () => {
    const cleared: MessageReactionsSummary = {
      counts: { like: 5 },
      mine: { counts: {} },
      total: 5,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(cleared));

    const result = await mutateConversationMessageReactions(
      tenantID,
      conversationID,
      messageID,
      { client_mutation_id: mutationID, operation: "clear" },
      "react-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    await expect(request.clone().json()).resolves.toEqual({
      client_mutation_id: mutationID,
      operation: "clear",
    });
    expect(result.mine.last).toBeUndefined();
    expect(result).not.toHaveProperty("applied_taps");
  });

  it("surfaces idempotency conflicts, tombstones and rate limits as coded problems", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            code: "reaction_idempotency_conflict",
            status: 409,
            title: "Reaction retry conflict",
            type: "about:blank",
          },
          409,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            code: "message_deleted",
            status: 409,
            title: "Message recalled",
            type: "about:blank",
          },
          409,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            code: "quota_exceeded",
            status: 429,
            title: "Quota exceeded",
            type: "about:blank",
          },
          429,
          { "Retry-After": "12" },
        ),
      );
    const options = { baseUrl, fetch: fetchMock };
    const input: MessageReactionMutationRequest = {
      client_mutation_id: mutationID,
      operation: "add",
      reaction_key: "like",
      taps: 1,
    };
    const send = () =>
      mutateConversationMessageReactions(
        tenantID,
        conversationID,
        messageID,
        input,
        "react-csrf",
        options,
      );

    await expect(send()).rejects.toMatchObject({
      problem: { code: "reaction_idempotency_conflict" },
      status: 409,
    });
    await expect(send()).rejects.toMatchObject({
      problem: { code: "message_deleted" },
      status: 409,
    });
    const limited = send();
    await expect(limited).rejects.toBeInstanceOf(APIRequestError);
    await expect(limited).rejects.toMatchObject({ status: 429 });
  });

  it("lists who reacted with the filter, cursor and limit and no CSRF header", async () => {
    const page: MessageReactionListPage = {
      items: [
        {
          active_member: true,
          counts: { love: 4 },
          display_name: "Bình",
          total: 4,
          user_id: "5bd7a4a4-79c3-4bc2-94a5-6f36ad5d0a3a",
        },
        { active_member: false, counts: { love: 1 }, total: 1 },
      ],
      next_cursor: "threactv1_next",
      viewer: {
        active_member: true,
        counts: { love: 2 },
        display_name: "An",
        total: 2,
        user_id: actorID,
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(page));

    const result = await listConversationMessageReactions(
      tenantID,
      conversationID,
      messageID,
      { cursor: "threactv1_prev", limit: 30, reaction_key: "love" },
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    const url = new URL(request.url);
    expect(request.method).toBe("GET");
    expect(url.pathname).toBe(
      `/api/v1/conversations/${conversationID}/messages/${messageID}/reactions`,
    );
    expect(url.searchParams.get("reaction_key")).toBe("love");
    expect(url.searchParams.get("cursor")).toBe("threactv1_prev");
    expect(url.searchParams.get("limit")).toBe("30");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    expect(request.headers.get("X-CSRF-Token")).toBeNull();
    expect(result.items[1]).not.toHaveProperty("user_id");
    expect(result.items[1]).not.toHaveProperty("display_name");
    expect(result.viewer?.user_id).toBe(actorID);
  });

  it("rejects calls without a tenant scope before any request", async () => {
    const fetchMock = vi.fn();
    await expect(
      listConversationMessageReactions(
        "",
        conversationID,
        messageID,
        {},
        {
          fetch: fetchMock,
        },
      ),
    ).rejects.toThrow();
    await expect(
      mutateConversationMessageReactions(
        "",
        conversationID,
        messageID,
        { client_mutation_id: mutationID, operation: "clear" },
        "react-csrf",
        { fetch: fetchMock },
      ),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("types reactions as optional on active messages and on viewer access", () => {
    const access: ConversationViewerAccess = {
      can_post_messages: false,
      can_react_messages: true,
    };
    const plain: ActiveMessage = {
      author: { display_name: "An", user_id: actorID },
      client_message_id: mutationID,
      content: "Chào cả lớp",
      conversation_id: conversationID,
      created_at: "2030-08-03T01:00:00Z",
      id: messageID,
      sequence: 1,
      state: "active",
      updated_at: "2030-08-03T01:00:00Z",
      version: 1,
    };
    expect(plain).not.toHaveProperty("reactions");
    expect(access.can_react_messages).toBe(true);
  });
});
