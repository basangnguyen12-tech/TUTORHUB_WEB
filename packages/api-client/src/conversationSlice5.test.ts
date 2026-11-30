import { describe, expect, it, vi } from "vitest";
import {
  APIRequestError,
  listConversationChanges,
  listConversationMessages,
  markConversationReactionsRead,
  updateClassConversationSettings,
} from "./index";
import type {
  Conversation,
  ConversationChangesPage,
  ConversationViewerAccess,
  MarkConversationReactionsReadResponse,
  MessageAuthor,
  MessagePage,
  MessageReactionKey,
  UpdateClassConversationSettingsRequest,
} from "./index";

// MSG-SYNC-05A (ADR-0048 v2 §6): the class "students may pin" switch and
// the author unseen-reaction indicator. Every new response field is
// optional, so older servers keep type-checking.
const tenantID = "7f44c093-1cb2-46ae-8285-779b78728524";
const conversationID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
const classID = "8a1e5e2a-2d7d-4c41-9b0f-0f5d1f6c3a11";
const messageID = "b9170d5e-c354-44a8-9241-4571a5e26e57";
const baseUrl = "https://web.example.test/api";
const settingsPath = `/api/v1/conversations/${conversationID}/class-settings`;
const reactionsReadPath = `/api/v1/conversations/${conversationID}/reactions/read`;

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

const moderatorAccess: ConversationViewerAccess = {
  can_create_polls: true,
  can_manage_pin_settings: true,
  can_moderate_chat: false,
  can_moderate_messages: true,
  can_pin_messages: true,
  can_post_messages: true,
  can_react_messages: true,
  can_upload_attachments: false,
};

const classConversation: Conversation = {
  activity_seq: 12,
  allow_member_pins: true,
  class_id: classID,
  class_status: "active",
  created_at: "2026-11-30T01:00:00Z",
  id: conversationID,
  kind: "class",
  participant_chat_enabled: true,
  participants: [],
  title: "Toán 10A",
  unread_count: 0,
  unread_count_capped: false,
  unseen_reaction_count: 3,
  unseen_reaction_message_id: messageID,
  updated_at: "2026-11-30T01:00:00Z",
  viewer_access: moderatorAccess,
};

describe("MSG-SYNC-05A class conversation settings API", () => {
  it("updates allow_member_pins with PUT, CSRF and tenant headers", async () => {
    const input: UpdateClassConversationSettingsRequest = {
      allow_member_pins: true,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(classConversation));

    const result = await updateClassConversationSettings(
      tenantID,
      conversationID,
      input,
      "settings-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("PUT");
    expect(new URL(request.url).pathname).toBe(settingsPath);
    expect(request.credentials).toBe("include");
    expect(request.headers.get("X-CSRF-Token")).toBe("settings-csrf");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    await expect(request.clone().json()).resolves.toEqual(input);
    expect(result.allow_member_pins).toBe(true);
    expect(result.viewer_access.can_manage_pin_settings).toBe(true);
    expect(result.viewer_access.can_pin_messages).toBe(true);
    expect(result.unseen_reaction_count).toBe(3);
  });

  it("surfaces coded settings problems without retrying", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem("pin_settings_forbidden", 403))
      .mockResolvedValueOnce(problem("conversation_kind_mismatch", 409))
      .mockResolvedValueOnce(problem("conversation_read_only", 409))
      .mockResolvedValueOnce(problem("conversation_not_found", 404));
    const update = () =>
      updateClassConversationSettings(
        tenantID,
        conversationID,
        { allow_member_pins: false },
        "settings-csrf",
        { baseUrl, fetch: fetchMock },
      );

    await expect(update()).rejects.toMatchObject({
      problem: { code: "pin_settings_forbidden" },
      status: 403,
    });
    await expect(update()).rejects.toMatchObject({
      problem: { code: "conversation_kind_mismatch" },
      status: 409,
    });
    await expect(update()).rejects.toMatchObject({
      problem: { code: "conversation_read_only" },
      status: 409,
    });
    await expect(update()).rejects.toMatchObject({
      problem: { code: "conversation_not_found" },
      status: 404,
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("requires an active tenant before any request", async () => {
    const fetchMock = vi.fn();
    await expect(
      updateClassConversationSettings(
        " ",
        conversationID,
        { allow_member_pins: true },
        "settings-csrf",
        { baseUrl, fetch: fetchMock },
      ),
    ).rejects.toBeInstanceOf(TypeError);
    await expect(
      markConversationReactionsRead(" ", conversationID, "reads-csrf", {
        baseUrl,
        fetch: fetchMock,
      }),
    ).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps older class projections without the new fields valid", () => {
    const legacy: Conversation = {
      created_at: "2026-11-30T01:00:00Z",
      id: conversationID,
      kind: "class",
      participants: [],
      title: "Toán 10A",
      unread_count: 0,
      unread_count_capped: false,
      updated_at: "2026-11-30T01:00:00Z",
      viewer_access: { can_post_messages: true },
    };
    expect(legacy.allow_member_pins).toBeUndefined();
    expect(legacy.unseen_reaction_count).toBeUndefined();
    expect(legacy.viewer_access.can_manage_pin_settings).toBeUndefined();
  });
});

describe("MSG-SYNC-05A unseen reactions API", () => {
  it("acknowledges reactions with POST, an empty object and CSRF", async () => {
    const acknowledged: MarkConversationReactionsReadResponse = {
      seen_at: "2026-11-30T02:00:00.123456Z",
      unseen_reaction_count: 0,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(acknowledged));

    const result = await markConversationReactionsRead(
      tenantID,
      conversationID,
      "reads-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe(reactionsReadPath);
    expect(new URL(request.url).search).toBe("");
    expect(request.headers.get("X-CSRF-Token")).toBe("reads-csrf");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    await expect(request.clone().json()).resolves.toEqual({});
    expect(result).toEqual(acknowledged);
  });

  it("reports the rate limit with Retry-After and unreadable conversations", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        problem("quota_exceeded", 429, { "Retry-After": "17" }),
      )
      .mockResolvedValueOnce(problem("conversation_not_found", 404));
    const acknowledge = () =>
      markConversationReactionsRead(tenantID, conversationID, "reads-csrf", {
        baseUrl,
        fetch: fetchMock,
      });

    const limited = await acknowledge().catch((error: unknown) => error);
    expect(limited).toBeInstanceOf(APIRequestError);
    expect(limited).toMatchObject({ retryAfterSeconds: 17, status: 429 });
    await expect(acknowledge()).rejects.toMatchObject({
      problem: { code: "conversation_not_found" },
      status: 404,
    });
  });

  it("reads the indicator from message pages and non-idle change pages", async () => {
    const page: MessagePage = {
      activity_seq: 20,
      items: [],
      read_state: null,
      unread_count: 0,
      unread_count_capped: false,
      unseen_reaction_count: 2,
      unseen_reaction_message_id: messageID,
    };
    const changes: ConversationChangesPage = {
      activity_seq: 21,
      has_more: false,
      items: [],
      poll_after_ms: 4000,
      read_state: null,
      reset_required: false,
      unread_count: 0,
      unread_count_capped: false,
      unseen_reaction_count: 0,
    };
    const idle: ConversationChangesPage = {
      activity_seq: 21,
      has_more: false,
      items: [],
      poll_after_ms: 4000,
      reset_required: false,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(page))
      .mockResolvedValueOnce(jsonResponse(changes))
      .mockResolvedValueOnce(jsonResponse(idle));
    const options = { baseUrl, fetch: fetchMock };

    const messages = await listConversationMessages(
      tenantID,
      conversationID,
      {},
      options,
    );
    expect(messages.unseen_reaction_count).toBe(2);
    expect(messages.unseen_reaction_message_id).toBe(messageID);

    const delta = await listConversationChanges(
      tenantID,
      conversationID,
      { after_seq: 20 },
      options,
    );
    expect(delta.unseen_reaction_count).toBe(0);
    expect(delta.unseen_reaction_message_id).toBeUndefined();

    const quiet = await listConversationChanges(
      tenantID,
      conversationID,
      { after_seq: 21 },
      options,
    );
    expect(quiet.unseen_reaction_count).toBeUndefined();
  });
});

describe("MSG-SYNC-05C newest unseen reaction (Zalo list line)", () => {
  const reactorID = "4c1f7a52-6a39-4d0c-8a2b-3e3c9f0d7e11";
  const reactionKeys: readonly MessageReactionKey[] = [
    "like",
    "love",
    "haha",
    "wow",
    "sad",
    "angry",
  ];

  it("reads the reaction and its reactor from every projection", async () => {
    const actor: MessageAuthor = {
      display_name: "Nguyễn Minh Anh",
      user_id: reactorID,
    };
    const detail: Conversation = {
      ...classConversation,
      unseen_reaction_actor: actor,
      unseen_reaction_key: "haha",
    };
    const page: MessagePage = {
      activity_seq: 30,
      items: [],
      read_state: null,
      unread_count: 0,
      unread_count_capped: false,
      unseen_reaction_actor: actor,
      unseen_reaction_count: 1,
      unseen_reaction_key: "angry",
      unseen_reaction_message_id: messageID,
    };
    const changes: ConversationChangesPage = {
      activity_seq: 31,
      has_more: false,
      items: [],
      poll_after_ms: 4000,
      read_state: null,
      reset_required: false,
      unread_count: 0,
      unread_count_capped: false,
      unseen_reaction_count: 1,
      unseen_reaction_key: "like",
      unseen_reaction_message_id: messageID,
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(detail))
      .mockResolvedValueOnce(jsonResponse(page))
      .mockResolvedValueOnce(jsonResponse(changes));
    const options = { baseUrl, fetch: fetchMock };

    const settings = await updateClassConversationSettings(
      tenantID,
      conversationID,
      { allow_member_pins: true },
      "settings-csrf",
      options,
    );
    expect(settings.unseen_reaction_key).toBe("haha");
    expect(settings.unseen_reaction_actor).toEqual(actor);

    const messages = await listConversationMessages(
      tenantID,
      conversationID,
      {},
      options,
    );
    expect(messages.unseen_reaction_key).toBe("angry");
    expect(messages.unseen_reaction_actor?.display_name).toBe(
      "Nguyễn Minh Anh",
    );

    // A reactor who left the class is not named; the reaction still is.
    const delta = await listConversationChanges(
      tenantID,
      conversationID,
      { after_seq: 30 },
      options,
    );
    expect(delta.unseen_reaction_key).toBe("like");
    expect(delta.unseen_reaction_actor).toBeUndefined();
  });

  it("types all six Zalo reactions and stays optional for older servers", () => {
    const projections: Conversation[] = reactionKeys.map((key) => ({
      ...classConversation,
      unseen_reaction_key: key,
    }));
    expect(projections.map((item) => item.unseen_reaction_key)).toEqual([
      "like",
      "love",
      "haha",
      "wow",
      "sad",
      "angry",
    ]);
    const older: Conversation = {
      ...classConversation,
      unseen_reaction_actor: undefined,
      unseen_reaction_key: undefined,
    };
    expect(older.unseen_reaction_count).toBe(3);
    expect(older.unseen_reaction_key).toBeUndefined();
  });
});
