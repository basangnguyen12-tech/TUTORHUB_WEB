import {
  APIRequestError,
  type ActiveMessage,
  type Conversation,
} from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  buildChatForwardSelection,
  CHAT_FORWARD_MAX_MESSAGES,
  chatForwardErrorKey,
  chatForwardPayload,
  chatForwardTargets,
  type ChatForwardCandidate,
} from "./chatForward";

const base: ActiveMessage = {
  author: { display_name: "An", user_id: "u-1" },
  client_message_id: "c-1",
  content: "Xin chào",
  conversation_id: "conv-1",
  created_at: "2026-08-03T09:00:00Z",
  id: "m-1",
  sequence: 1,
  state: "active",
  updated_at: "2026-08-03T09:00:00Z",
  version: 1,
};

const attachment = {
  conversation_id: "conv-1",
  created_at: "2026-08-03T09:00:00Z",
  display_name: "a.pdf",
  id: "att-1",
  kind: "file" as const,
  media_type: "application/pdf",
  size_bytes: 3,
};

function conversation(
  id: string,
  title: string,
  access: Conversation["viewer_access"],
): Conversation {
  return {
    created_at: "2026-08-03T09:00:00Z",
    id,
    kind: "direct",
    participants: [],
    title,
    unread_count: 0,
    unread_count_capped: false,
    updated_at: "2026-08-03T09:00:00Z",
    viewer_access: access,
  };
}

describe("chatForwardPayload", () => {
  it("copies the body and attachments of a plain message", () => {
    expect(
      chatForwardPayload({ ...base, attachments: [attachment] }, "Bài 3"),
    ).toEqual({ attachments: [attachment], content: "Bài 3" });
    expect(
      chatForwardPayload({ ...base, attachments: [attachment] }, "  "),
    ).toEqual({ attachments: [attachment], content: "" });
  });

  it("returns null when nothing can be forwarded", () => {
    expect(chatForwardPayload(base, "   ")).toBeNull();
    expect(
      chatForwardPayload(
        { ...base, content: "", embed: { available: false, kind: "sticker" } },
        "",
      ),
    ).toBeNull();
    expect(
      chatForwardPayload(
        {
          ...base,
          content: "",
          embed: { available: false, kind: "contact_card" },
        },
        "",
      ),
    ).toBeNull();
  });

  it("never forwards a poll, server or historical (MSG-SYNC-03, D6)", () => {
    const poll = {
      allow_member_options: false,
      allow_multiple: true,
      available: true as const,
      hide_results_until_voted: false,
      kind: "poll" as const,
      options: [
        { added_by_member: false, index: 0, label: "Đà Lạt" },
        { added_by_member: false, index: 1, label: "Vũng Tàu" },
      ],
      question: "Đi tham quan ở đâu?",
      state: "open" as const,
      tally: { counts: [0, 0], mine: [], visible: true, voters: 0 },
      viewer: {
        can_add_option: false,
        can_close: false,
        can_view_voters: true,
        can_vote: true,
        has_voted: false,
      },
      voter_visibility: "public" as const,
    };
    expect(chatForwardPayload({ ...base, content: "", poll }, "")).toBeNull();
    const legacy = "::: poll multiple\nĐi đâu?\n- Đà Lạt\n- Vũng Tàu\n:::";
    expect(chatForwardPayload({ ...base, content: legacy }, legacy)).toBeNull();
    // A message that only mentions polls is ordinary text.
    expect(
      chatForwardPayload({ ...base, content: "::: poll" }, "::: poll"),
    ).toEqual({ attachments: [], content: "::: poll" });
  });

  it("re-shares live cards by reference and never copies an instant class", () => {
    expect(
      chatForwardPayload(
        {
          ...base,
          content: "",
          embed: {
            available: true,
            kind: "sticker",
            sticker_id: "noto_animated:1f602",
          },
        },
        "",
      ),
    ).toEqual({
      attachments: [],
      content: "",
      embed: { kind: "sticker", sticker_id: "noto_animated:1f602" },
    });
    expect(
      chatForwardPayload(
        {
          ...base,
          content: "",
          embed: {
            available: true,
            display_name: "Bình",
            kind: "contact_card",
            user_id: "u-2",
          },
        },
        "",
      ),
    ).toEqual({
      attachments: [],
      content: "",
      embed: { kind: "contact_card", user_id: "u-2" },
    });
    expect(
      chatForwardPayload(
        {
          ...base,
          content: "",
          embed: {
            ends_at: "2026-08-03T10:00:00Z",
            kind: "instant_class",
            media_space_id: "ms-1",
            remaining_seconds: 600,
            status: "open",
            title: "Ôn tập",
            viewer_can_join: true,
          },
        },
        "",
      ),
    ).toBeNull();
  });
});

describe("chatForwardTargets", () => {
  const conversations = [
    conversation("c-1", "Lớp Toán 9", {
      can_post_messages: true,
      can_upload_attachments: true,
    }),
    conversation("c-2", "Phòng chỉ xem", { can_post_messages: false }),
    conversation("c-3", "Nhóm Văn", { can_post_messages: true }),
    conversation("c-1", "Lớp Toán 9", { can_post_messages: true }),
  ];

  it("keeps postable conversations once, in order, matching the folded search", () => {
    const text = { attachments: [], content: "Hi" };
    expect(
      chatForwardTargets(conversations, text, "").map(
        (target) => target.conversation.id,
      ),
    ).toEqual(["c-1", "c-3"]);
    expect(
      chatForwardTargets(conversations, text, "toan").map(
        (target) => target.conversation.id,
      ),
    ).toEqual(["c-1"]);
  });

  it("blocks targets that cannot take files when the message has some", () => {
    const files = { attachments: [attachment], content: "" };
    expect(
      chatForwardTargets(conversations, files, "").map((target) => [
        target.conversation.id,
        target.blocked,
      ]),
    ).toEqual([
      ["c-1", null],
      ["c-3", "attachments"],
    ]);
  });
});

describe("chatForwardTargets with a batch (MSG-SYNC-05B)", () => {
  const conversations = [
    conversation("c-1", "Lớp Toán 9", {
      can_post_messages: true,
      can_upload_attachments: true,
    }),
    conversation("c-3", "Nhóm Văn", { can_post_messages: true }),
  ];

  it("blocks a target without uploads when any payload of the batch has files", () => {
    const text = { attachments: [], content: "Hi" };
    const files = { attachments: [attachment], content: "" };
    expect(
      chatForwardTargets(conversations, [text, files], "").map((target) => [
        target.conversation.id,
        target.blocked,
      ]),
    ).toEqual([
      ["c-1", null],
      ["c-3", "attachments"],
    ]);
    expect(
      chatForwardTargets(conversations, [text, text], "").map(
        (target) => target.blocked,
      ),
    ).toEqual([null, null]);
  });
});

describe("buildChatForwardSelection (MSG-SYNC-05B)", () => {
  const candidate = (
    sequence: number,
    content: string,
    extra: Partial<ActiveMessage> = {},
  ): ChatForwardCandidate => ({
    authorName: `Author ${sequence}`,
    body: content,
    excerpt: content || `item ${sequence}`,
    message: {
      ...base,
      content,
      id: `m-${sequence}`,
      sequence,
      ...extra,
    },
  });

  it("keeps forwardable messages oldest first and counts what it skips", () => {
    const legacy = "::: poll multiple\nĐi đâu?\n- Đà Lạt\n- Vũng Tàu\n:::";
    const selection = buildChatForwardSelection([
      candidate(7, "Bảy"),
      candidate(3, legacy),
      candidate(5, "Năm", { attachments: [attachment] }),
      candidate(2, "", {
        embed: {
          ends_at: "2026-08-03T10:00:00Z",
          kind: "instant_class",
          media_space_id: "ms-1",
          remaining_seconds: 600,
          status: "open",
          title: "Ôn tập",
          viewer_can_join: true,
        },
      }),
      candidate(4, "", {
        embed: { available: false, kind: "sticker" },
      }),
      candidate(1, "Một"),
    ]);
    expect(selection.items.map((item) => item.id)).toEqual([
      "m-1",
      "m-5",
      "m-7",
    ]);
    expect(selection.items[1]).toEqual({
      authorName: "Author 5",
      excerpt: "Năm",
      id: "m-5",
      payload: { attachments: [attachment], content: "Năm" },
    });
    expect(selection.skippedCount).toBe(3);
    expect(selection.overLimit).toBe(false);
  });

  it("flags more than 20 forwardable messages", () => {
    const within = Array.from({ length: CHAT_FORWARD_MAX_MESSAGES }, (_, i) =>
      candidate(i + 1, `Tin ${i + 1}`),
    );
    expect(buildChatForwardSelection(within).overLimit).toBe(false);
    const over = buildChatForwardSelection([...within, candidate(99, "Thêm")]);
    expect(over.items).toHaveLength(CHAT_FORWARD_MAX_MESSAGES + 1);
    expect(over.overLimit).toBe(true);
  });

  it("returns nothing to send when every message is skipped", () => {
    const selection = buildChatForwardSelection([candidate(1, "   ")]);
    expect(selection).toEqual({ items: [], overLimit: false, skippedCount: 1 });
  });
});

describe("chatForwardErrorKey", () => {
  const problem = (status: number, code?: string) =>
    new APIRequestError(status, {
      code,
      status,
      title: "x",
      type: "about:blank",
    });

  it("maps server answers to forward messages", () => {
    expect(chatForwardErrorKey(problem(403, "feature_disabled"))).toBe(
      "chatActions.forwardErrorFeatureOff",
    );
    expect(chatForwardErrorKey(problem(409, "message_embed_unavailable"))).toBe(
      "chatActions.forwardErrorUnavailable",
    );
    expect(chatForwardErrorKey(problem(404))).toBe(
      "chatActions.forwardErrorUnavailable",
    );
    expect(chatForwardErrorKey(problem(403))).toBe(
      "chatActions.forwardErrorForbidden",
    );
    expect(chatForwardErrorKey(problem(429))).toBe(
      "chatActions.forwardErrorRateLimited",
    );
    expect(chatForwardErrorKey(new Error("offline"))).toBe(
      "chatActions.forwardErrorGeneric",
    );
  });
});
