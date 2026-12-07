import type { Message, MessageAttachment } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  collectSharedContent,
  extractMessageLinks,
  groupByMonth,
  sharedTabCounts,
  type SharedContent,
} from "./conversationInfo";

const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const authorID = "53f0dac5-6c10-46ff-bcb8-da03d07bc142";

function attachment(
  id: string,
  kind: MessageAttachment["kind"],
  name: string,
): MessageAttachment {
  return {
    id,
    conversation_id: conversationID,
    kind,
    display_name: name,
    media_type: kind === "image" ? "image/png" : "application/pdf",
    size_bytes: 2048,
    created_at: "2026-11-02T08:00:00Z",
  };
}

function active(
  sequence: number,
  content: string,
  options: {
    attachments?: MessageAttachment[];
    createdAt?: string;
    version?: number;
  } = {},
): Message {
  const createdAt = options.createdAt ?? "2026-11-02T08:00:00Z";
  return {
    id: `10000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    conversation_id: conversationID,
    client_message_id: `20000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    sequence,
    author: { user_id: authorID, display_name: "Minh Anh" },
    version: options.version ?? 1,
    created_at: createdAt,
    updated_at: createdAt,
    state: "active",
    content,
    attachments: options.attachments ?? [],
  };
}

function deleted(sequence: number): Message {
  return {
    id: `10000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    conversation_id: conversationID,
    client_message_id: `20000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    sequence,
    author: { user_id: authorID, display_name: "Minh Anh" },
    version: 2,
    created_at: "2026-11-02T08:00:00Z",
    updated_at: "2026-11-02T08:00:00Z",
    state: "deleted",
    deleted_at: "2026-11-02T08:00:00Z",
  };
}

describe("extractMessageLinks", () => {
  it("keeps safe http(s) links in order without trailing punctuation", () => {
    expect(
      extractMessageLinks(
        "Đề cương: https://docs.example.edu/de-cuong, video (https://www.youtube.com/watch?v=abc).",
      ),
    ).toEqual([
      {
        host: "docs.example.edu",
        href: "https://docs.example.edu/de-cuong",
        text: "https://docs.example.edu/de-cuong",
      },
      {
        host: "youtube.com",
        href: "https://www.youtube.com/watch?v=abc",
        text: "https://www.youtube.com/watch?v=abc",
      },
    ]);
  });

  it("skips quoted reply text, duplicates, credentials and other schemes", () => {
    const content = [
      "> Lan: https://quoted.example.com/original",
      "",
      "Xem https://a.example.com và lại https://a.example.com",
      "https://user:secret@private.example.com/x javascript:alert(1)",
      "ftp://files.example.com/old",
    ].join("\n");
    expect(extractMessageLinks(content).map((link) => link.href)).toEqual([
      "https://a.example.com/",
    ]);
  });

  it("returns nothing for text without links", () => {
    expect(extractMessageLinks("Không có liên kết nào")).toEqual([]);
    expect(extractMessageLinks("")).toEqual([]);
  });
});

describe("collectSharedContent", () => {
  const photo = attachment("a-photo", "image", "graph.png");
  const sheet = attachment("a-sheet", "file", "worksheet.pdf");
  const older = attachment("a-older", "image", "board.png");

  it("splits photos, files and links newest first", () => {
    const content = collectSharedContent([
      active(1, "Bài cũ", { attachments: [older] }),
      active(3, "https://lms.example.edu/bai-3", {
        attachments: [photo, sheet],
      }),
      active(2, "Không có gì"),
    ]);
    expect(content.images.map((item) => item.attachment.id)).toEqual([
      "a-photo",
      "a-older",
    ]);
    expect(content.files.map((item) => item.attachment.display_name)).toEqual([
      "worksheet.pdf",
    ]);
    expect(content.links).toHaveLength(1);
    expect(content.links[0]).toMatchObject({
      authorName: "Minh Anh",
      host: "lms.example.edu",
      sequence: 3,
    });
  });

  it("leaves out tombstones, deleted history and hidden messages", () => {
    const hidden = active(5, "https://hidden.example.com", {
      attachments: [attachment("a-hidden", "image", "hidden.png")],
    });
    const content = collectSharedContent(
      [
        active(2, "https://before-watermark.example.com", {
          attachments: [older],
        }),
        deleted(4),
        hidden,
        active(6, "https://visible.example.com", { attachments: [photo] }),
      ],
      3,
      new Set([hidden.id]),
    );
    expect(content.images.map((item) => item.attachment.id)).toEqual([
      "a-photo",
    ]);
    expect(content.links.map((item) => item.host)).toEqual([
      "visible.example.com",
    ]);
  });

  it("lists a message once even when pages overlap, keeping its newest version", () => {
    const content = collectSharedContent([
      active(7, "https://old.example.com", { version: 1 }),
      active(7, "https://edited.example.com", { version: 2 }),
    ]);
    expect(content.links.map((item) => item.host)).toEqual([
      "edited.example.com",
    ]);
  });
});

describe("groupByMonth", () => {
  const items = [
    { createdAt: "2026-12-04T10:00:00", id: "a" },
    { createdAt: "2026-12-01T10:00:00", id: "b" },
    { createdAt: "2026-11-20T10:00:00", id: "c" },
  ];

  it("groups by local calendar month with a capitalised label", () => {
    const groups = groupByMonth(items, "vi");
    expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([
      ["a", "b"],
      ["c"],
    ]);
    expect(groups[0]?.label.charAt(0)).toBe("T");
    expect(groups[0]?.label).toContain("12");
    expect(groupByMonth(items, "en")[1]?.label).toBe("November 2026");
  });
});

describe("sharedTabCounts", () => {
  // Only the lengths matter here.
  const content = {
    files: [{}, {}],
    images: [{}, {}, {}],
    links: [{}],
  } as unknown as SharedContent;

  it("prefers the exact server counts for photos and files", () => {
    expect(sharedTabCounts({ files: 40, images: 120 }, content, true)).toEqual({
      files: 40,
      links: null,
      media: 120,
    });
    expect(sharedTabCounts({ files: 0, images: 0 }, content, false)).toEqual({
      files: 0,
      links: 1,
      media: 0,
    });
  });

  it("counts loaded items only once every page is loaded", () => {
    expect(sharedTabCounts(undefined, content, false)).toEqual({
      files: 2,
      links: 1,
      media: 3,
    });
    // Never a partial "N+": unknown until the history is complete.
    expect(sharedTabCounts(undefined, content, true)).toEqual({
      files: null,
      links: null,
      media: null,
    });
  });
});
