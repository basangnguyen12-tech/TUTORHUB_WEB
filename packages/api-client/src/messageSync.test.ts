import { describe, expect, it, vi } from "vitest";
import {
  APIRequestError,
  getConversationMessageContext,
  listConversationChanges,
  sendConversationMessage,
} from "./index";
import type {
  ActiveMessage,
  ConversationChangesPage,
  ConversationLastMessage,
  DeletedMessage,
  MessageContextWindow,
  MessageReplyReference,
  SendMessageRequest,
} from "./index";

// MSG-SYNC-01 (ADR-0048 v2 §2): reply-by-ID, recall vs. moderation, delta
// sync and deep-history context windows.
const tenantID = "7f44c093-1cb2-46ae-8285-779b78728524";
const conversationID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
const messageID = "b9170d5e-c354-44a8-9241-4571a5e26e57";
const targetID = "5bd7a4a4-79c3-4bc2-94a5-6f36ad5d0a3a";
const actorID = "5391c8b2-1224-4105-a44e-452eb69d9884";

const recalledReference: MessageReplyReference = {
  message_id: targetID,
  state: "recalled",
};

const reply: ActiveMessage = {
  author: { display_name: "An", user_id: actorID },
  change_seq: 12,
  client_message_id: "8e0131b2-9b49-487c-92ca-a240eeef0a66",
  content: "Em hiểu rồi ạ",
  conversation_id: conversationID,
  created_at: "2030-08-03T01:00:00Z",
  id: messageID,
  reply_to: recalledReference,
  sequence: 8,
  state: "active",
  updated_at: "2030-08-03T01:00:00Z",
  version: 1,
};

const moderated: DeletedMessage = {
  author: { display_name: "Bình", user_id: targetID },
  change_seq: 13,
  client_message_id: "1b8dbb2d-a4bb-4b54-8a1f-bd8f6d50fb8c",
  conversation_id: conversationID,
  created_at: "2030-08-03T00:59:00Z",
  deleted_at: "2030-08-03T01:02:00Z",
  deletion_kind: "moderated",
  id: targetID,
  sequence: 7,
  state: "deleted",
  updated_at: "2030-08-03T01:02:00Z",
  version: 2,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

describe("MSG-SYNC-01 message sync API", () => {
  it("sends reply_to_message_id without a quoted content prefix", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(reply, 201));
    const input: SendMessageRequest = {
      client_message_id: reply.client_message_id,
      content: "Em hiểu rồi ạ",
      reply_to_message_id: targetID,
    };

    const created = await sendConversationMessage(
      tenantID,
      conversationID,
      input,
      "send-csrf",
      { baseUrl: "https://web.example.test/api", fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    await expect(request.clone().json()).resolves.toEqual({
      client_message_id: reply.client_message_id,
      content: "Em hiểu rồi ạ",
      reply_to_message_id: targetID,
    });
    expect(created).toEqual(reply);
    if (created.state === "active") {
      expect(created.reply_to).toEqual({
        message_id: targetID,
        state: "recalled",
      });
      expect(created.reply_to).not.toHaveProperty("excerpt");
      expect(created.reply_to).not.toHaveProperty("author");
    }
  });

  it("lists changes after a watermark with the tenant assertion", async () => {
    const changes: ConversationChangesPage = {
      activity_seq: 13,
      has_more: false,
      items: [reply, moderated],
      poll_after_ms: 4000,
      read_state: null,
      reset_required: false,
      unread_count: 1,
      unread_count_capped: false,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(changes));

    const page = await listConversationChanges(
      tenantID,
      conversationID,
      { after_seq: 11, limit: 50 },
      { baseUrl: "https://web.example.test/api", fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    const url = new URL(request.url);
    expect(request.method).toBe("GET");
    expect(url.pathname).toBe(
      `/api/v1/conversations/${conversationID}/changes`,
    );
    expect(url.searchParams.get("after_seq")).toBe("11");
    expect(url.searchParams.get("limit")).toBe("50");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    expect(request.headers.get("X-CSRF-Token")).toBeNull();
    expect(page.activity_seq).toBe(13);
    expect(page.items[1]).toMatchObject({
      deletion_kind: "moderated",
      state: "deleted",
    });
    expect(page.items[1]).not.toHaveProperty("content");
  });

  it("loads a context window around a message", async () => {
    const window: MessageContextWindow = {
      before_cursor: "thmsgv1_older",
      has_newer: true,
      items: [reply, moderated],
      target_message_id: targetID,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(window));

    const result = await getConversationMessageContext(
      tenantID,
      conversationID,
      targetID,
      { after: 0, before: 20 },
      { baseUrl: "https://web.example.test/api", fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    const url = new URL(request.url);
    expect(url.pathname).toBe(
      `/api/v1/conversations/${conversationID}/messages/${targetID}/context`,
    );
    expect(url.searchParams.get("before")).toBe("20");
    expect(url.searchParams.get("after")).toBe("0");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    expect(result).toEqual(window);
  });

  it("surfaces coded problems for unavailable reply targets and expired recalls", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            code: "reply_target_unavailable",
            type: "about:blank",
            status: 409,
            title: "Reply target unavailable",
          },
          409,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            code: "message_not_found",
            type: "about:blank",
            status: 404,
            title: "Message unavailable",
          },
          404,
        ),
      );
    const options = {
      baseUrl: "https://web.example.test/api",
      fetch: fetchMock,
    };

    const sent = sendConversationMessage(
      tenantID,
      conversationID,
      {
        client_message_id: reply.client_message_id,
        content: "Trả lời",
        reply_to_message_id: targetID,
      },
      "send-csrf",
      options,
    );
    await expect(sent).rejects.toBeInstanceOf(APIRequestError);
    await expect(sent).rejects.toMatchObject({
      problem: { code: "reply_target_unavailable" },
      status: 409,
    });
    await expect(
      getConversationMessageContext(
        tenantID,
        conversationID,
        targetID,
        {},
        options,
      ),
    ).rejects.toMatchObject({
      problem: { code: "message_not_found" },
      status: 404,
    });
  });

  it("rejects calls without a tenant scope before any request", async () => {
    const fetchMock = vi.fn();
    await expect(
      listConversationChanges(
        "",
        conversationID,
        { after_seq: 0 },
        { fetch: fetchMock },
      ),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("types the server-projected last message without tombstone content", () => {
    const tombstone: ConversationLastMessage = {
      author: { display_name: "Bình", user_id: targetID },
      created_at: "2030-08-03T00:59:00Z",
      deletion_kind: "recalled",
      message_id: targetID,
      sequence: 7,
      state: "deleted",
    };
    expect(tombstone).not.toHaveProperty("excerpt");
    expect(tombstone).not.toHaveProperty("kind");
  });
});
