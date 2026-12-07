import { describe, expect, it, vi } from "vitest";
import { updateConversationNickname } from "./index";
import type {
  Conversation,
  ConversationViewerAccess,
  UpdateConversationNicknameRequest,
} from "./index";

// MSG-NICKNAME-01: the viewer-private nickname of a direct conversation.
// `viewer_nickname` is optional, so older servers keep type-checking.
const tenantID = "7f44c093-1cb2-46ae-8285-779b78728524";
const conversationID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
const baseUrl = "https://web.example.test/api";
const nicknamePath = `/api/v1/conversations/${conversationID}/nickname`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function problem(code: string, status: number): Response {
  return jsonResponse(
    { code, detail: code, status, title: code, type: "about:blank" },
    status,
  );
}

const access: ConversationViewerAccess = {
  can_create_polls: false,
  can_manage_pin_settings: false,
  can_moderate_chat: false,
  can_moderate_messages: false,
  can_pin_messages: true,
  can_post_messages: true,
  can_react_messages: true,
  can_upload_attachments: false,
};

const directConversation: Conversation = {
  activity_seq: 4,
  created_at: "2026-11-27T01:00:00Z",
  id: conversationID,
  kind: "direct",
  participant_chat_enabled: true,
  participants: [],
  title: "Nguyen Thi My",
  unread_count: 0,
  unread_count_capped: false,
  updated_at: "2026-12-07T01:00:00Z",
  viewer_access: access,
  viewer_nickname: "Cô My",
};

describe("MSG-NICKNAME-01 conversation nickname API", () => {
  it("sets the nickname with PUT, CSRF and tenant headers", async () => {
    const input: UpdateConversationNicknameRequest = { nickname: "Cô My" };
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(directConversation));

    const result = await updateConversationNickname(
      tenantID,
      conversationID,
      input,
      "nickname-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("PUT");
    expect(new URL(request.url).pathname).toBe(nicknamePath);
    expect(request.credentials).toBe("include");
    expect(request.headers.get("X-CSRF-Token")).toBe("nickname-csrf");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    await expect(request.clone().json()).resolves.toEqual(input);
    expect(result.viewer_nickname).toBe("Cô My");
    expect(result.title).toBe("Nguyen Thi My");
  });

  it("clears the nickname with null", async () => {
    const { viewer_nickname: previousNickname, ...cleared } =
      directConversation;
    expect(previousNickname).toBe("Cô My");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(cleared));

    const result = await updateConversationNickname(
      tenantID,
      conversationID,
      { nickname: null },
      "nickname-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    await expect(request.clone().json()).resolves.toEqual({ nickname: null });
    expect(result.viewer_nickname).toBeUndefined();
  });

  it("surfaces coded problems without retrying", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem("conversation_nickname_direct_only", 409))
      .mockResolvedValueOnce(problem("conversation_invalid", 400))
      .mockResolvedValueOnce(problem("conversation_not_found", 404));
    const update = () =>
      updateConversationNickname(
        tenantID,
        conversationID,
        { nickname: "x" },
        "nickname-csrf",
        { baseUrl, fetch: fetchMock },
      );

    await expect(update()).rejects.toMatchObject({
      problem: { code: "conversation_nickname_direct_only" },
      status: 409,
    });
    await expect(update()).rejects.toMatchObject({
      problem: { code: "conversation_invalid" },
      status: 400,
    });
    await expect(update()).rejects.toMatchObject({
      problem: { code: "conversation_not_found" },
      status: 404,
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("rejects a missing tenant before sending", async () => {
    const fetchMock = vi.fn();
    await expect(
      updateConversationNickname(
        "",
        conversationID,
        { nickname: "x" },
        "nickname-csrf",
        { baseUrl, fetch: fetchMock },
      ),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
