import { describe, expect, it, vi } from "vitest";
import {
  listConversationChanges,
  listConversationViewerMarks,
  updateConversationViewerMarks,
} from "./index";
import type {
  ActiveMessage,
  ConversationChangesPage,
  MessagePage,
  MessageReplyReference,
  PollEmbed,
  StarredMessagesPage,
  UpdateConversationViewerMarksRequest,
  UpdateConversationViewerMarksResponse,
} from "./index";

// MSG-SYNC-04 (ADR-0048 v2 §5): cross-device personal marks (starred and
// "delete for me"), the private marks_after delta cursor and the starred
// list of the Board's "My stars" region.
const tenantID = "7f44c093-1cb2-46ae-8285-779b78728524";
const conversationID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
const messageID = "b9170d5e-c354-44a8-9241-4571a5e26e57";
const otherID = "5bd7a4a4-79c3-4bc2-94a5-6f36ad5d0a3a";
const actorID = "5391c8b2-1224-4105-a44e-452eb69d9884";
const baseUrl = "https://web.example.test/api";
const marksPath = `/api/v1/conversations/${conversationID}/viewer-marks`;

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

const poll: PollEmbed = {
  allow_member_options: false,
  allow_multiple: false,
  available: true,
  hide_results_until_voted: false,
  kind: "poll",
  options: [
    { added_by_member: false, index: 0, label: "Có" },
    { added_by_member: false, index: 1, label: "Không" },
  ],
  question: "Học bù thứ Bảy?",
  state: "open",
  tally: { counts: [0, 0], mine: [], visible: true, voters: 0 },
  viewer: {
    can_add_option: false,
    can_close: false,
    can_view_voters: true,
    can_vote: true,
    has_voted: false,
  },
  voter_visibility: "public",
};

describe("MSG-SYNC-04 viewer marks API", () => {
  it("stars a batch with PUT, CSRF and tenant headers", async () => {
    const input: UpdateConversationViewerMarksRequest = {
      message_ids: [messageID, otherID],
      starred: true,
    };
    const response: UpdateConversationViewerMarksResponse = {
      items: [
        {
          hidden: false,
          message_id: messageID,
          starred: true,
          starred_at: "2026-11-29T02:00:00Z",
        },
        {
          hidden: false,
          message_id: otherID,
          starred: true,
          starred_at: "2026-11-29T02:00:00Z",
        },
      ],
      marks_cursor: "thmarksv1_after",
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(response));

    const result = await updateConversationViewerMarks(
      tenantID,
      conversationID,
      input,
      "marks-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("PUT");
    expect(new URL(request.url).pathname).toBe(marksPath);
    expect(request.headers.get("X-CSRF-Token")).toBe("marks-csrf");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    await expect(request.clone().json()).resolves.toEqual(input);
    expect(result.items.map((item) => item.message_id)).toEqual([
      messageID,
      otherID,
    ]);
    expect(result.marks_cursor).toBe("thmarksv1_after");
  });

  it("hides and restores (Undo), surfacing coded mark problems", async () => {
    const hidden: UpdateConversationViewerMarksResponse = {
      items: [{ hidden: true, message_id: messageID, starred: false }],
      marks_cursor: "thmarksv1_hidden",
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(hidden))
      .mockResolvedValueOnce(
        jsonResponse({
          items: [{ hidden: false, message_id: messageID, starred: false }],
          marks_cursor: "thmarksv1_restored",
        }),
      )
      .mockResolvedValueOnce(problem("message_deleted", 409))
      .mockResolvedValueOnce(problem("message_not_found", 404))
      .mockResolvedValueOnce(problem("quota_exceeded", 429));
    const options = { baseUrl, fetch: fetchMock };
    const update = (input: UpdateConversationViewerMarksRequest) =>
      updateConversationViewerMarks(
        tenantID,
        conversationID,
        input,
        "marks-csrf",
        options,
      );

    const first = await update({ hidden: true, message_ids: [messageID] });
    expect(first.items[0]).toEqual({
      hidden: true,
      message_id: messageID,
      starred: false,
    });
    expect(first.items[0]).not.toHaveProperty("starred_at");
    const undone = await update({ hidden: false, message_ids: [messageID] });
    expect(undone.items[0]?.hidden).toBe(false);
    await expect(
      update({ message_ids: [messageID], starred: true }),
    ).rejects.toMatchObject({
      problem: { code: "message_deleted" },
      status: 409,
    });
    await expect(
      update({ hidden: true, message_ids: [otherID] }),
    ).rejects.toMatchObject({
      problem: { code: "message_not_found" },
      status: 404,
    });
    await expect(
      update({ hidden: true, message_ids: [messageID] }),
    ).rejects.toMatchObject({ status: 429 });
  });

  it("pages the starred list without CSRF and always asks starred=true", async () => {
    const page: StarredMessagesPage = {
      items: [
        {
          attachment_count: 0,
          author: { display_name: "Cô Mai", user_id: actorID },
          created_at: "2026-11-29T01:00:00Z",
          excerpt: "Học bù thứ Bảy?",
          kind: "poll",
          message_id: messageID,
          poll,
          sequence: 7,
          starred_at: "2026-11-29T02:00:00Z",
        },
      ],
      next_cursor: "thstarsv1_next",
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(page));

    const result = await listConversationViewerMarks(
      tenantID,
      conversationID,
      { cursor: "thstarsv1_first", limit: 20 },
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    const url = new URL(request.url);
    expect(request.method).toBe("GET");
    expect(url.pathname).toBe(marksPath);
    expect(url.searchParams.get("starred")).toBe("true");
    expect(url.searchParams.get("cursor")).toBe("thstarsv1_first");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    expect(request.headers.get("X-CSRF-Token")).toBeNull();
    expect(result.items[0]?.poll?.question).toBe("Học bù thứ Bảy?");
    expect(result.next_cursor).toBe("thstarsv1_next");
  });

  it("sends marks_after on /changes and reads the viewer mark delta", async () => {
    const changes: ConversationChangesPage = {
      activity_seq: 13,
      has_more: false,
      items: [],
      marks_cursor: "thmarksv1_next",
      poll_after_ms: 4000,
      reset_required: false,
      viewer_marks: [
        { hidden: true, message_id: otherID, starred: false },
        {
          hidden: false,
          message_id: messageID,
          starred: true,
          starred_at: "2026-11-29T02:00:00Z",
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(changes));

    const page = await listConversationChanges(
      tenantID,
      conversationID,
      { after_seq: 13, marks_after: "thmarksv1_prev" },
      { baseUrl, fetch: fetchMock },
    );

    const url = new URL((fetchMock.mock.calls[0]?.[0] as Request).url);
    expect(url.searchParams.get("after_seq")).toBe("13");
    expect(url.searchParams.get("marks_after")).toBe("thmarksv1_prev");
    expect(page.items).toEqual([]);
    expect(page.viewer_marks?.[0]).toMatchObject({ hidden: true });
    expect(page.marks_cursor).toBe("thmarksv1_next");
  });

  it("types the starred projection, the page cursor and hidden replies", () => {
    const reference: MessageReplyReference = {
      message_id: otherID,
      state: "hidden",
    };
    const message: ActiveMessage = {
      author: { display_name: "An", user_id: actorID },
      client_message_id: "8e0131b2-9b49-487c-92ca-a240eeef0a66",
      content: "Em hiểu rồi ạ",
      conversation_id: conversationID,
      created_at: "2026-11-29T01:00:00Z",
      id: messageID,
      reply_to: reference,
      sequence: 8,
      state: "active",
      updated_at: "2026-11-29T01:00:00Z",
      version: 1,
      viewer_marks: { starred: true, starred_at: "2026-11-29T02:00:00Z" },
    };
    const page: MessagePage = {
      activity_seq: 13,
      items: [message],
      marks_cursor: "thmarksv1_page",
      read_state: null,
      unread_count: 0,
      unread_count_capped: false,
    };
    expect(page.marks_cursor).toBe("thmarksv1_page");
    expect(message.reply_to).not.toHaveProperty("excerpt");
    expect(message.reply_to).not.toHaveProperty("author");
    expect(message.viewer_marks?.starred).toBe(true);
  });
});
