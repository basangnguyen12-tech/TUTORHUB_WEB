import type { Conversation } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  lavieSharedAnswerText,
  lavieShareTargets,
  sha256Hex,
} from "./lavieShareModel";

const classID = "8c1f4d2e-3a5b-4c6d-8e7f-9a0b1c2d3e4f";

function conversation(
  id: string,
  kind: Conversation["kind"],
  title: string,
  options: { classID?: string; canPost?: boolean } = {},
): Conversation {
  return {
    id,
    kind,
    title,
    ...(options.classID ? { class_id: options.classID } : {}),
    participants: [],
    viewer_access: { can_post_messages: options.canPost ?? true },
    unread_count: 0,
    unread_count_capped: false,
    created_at: "2026-12-01T09:00:00Z",
    updated_at: "2026-12-01T09:00:00Z",
  };
}

describe("Lavie share model (LAVIE-04B)", () => {
  const list = [
    conversation("a", "direct", "Cô Hạnh"),
    conversation("b", "room", "Phòng học 10A"),
    conversation("c", "class", "Lý 11B", { classID: "other" }),
    conversation("d", "class", "Toán 10A", { classID }),
    conversation("e", "direct", "Thầy Đức", { canPost: false }),
    conversation("a", "direct", "Cô Hạnh"),
  ];

  it("offers direct and class conversations the user may post in, own class first", () => {
    const targets = lavieShareTargets(list, classID, "");
    expect(
      targets.map((target) => [target.conversation.id, target.ownClass]),
    ).toEqual([
      ["d", true],
      ["a", false],
      ["c", false],
    ]);
    // Without a class, the list keeps its order.
    expect(
      lavieShareTargets(list, null, "").map((target) => target.conversation.id),
    ).toEqual(["a", "c", "d"]);
  });

  it("searches without Vietnamese diacritics", () => {
    expect(
      lavieShareTargets(list, classID, "co hanh").map(
        (target) => target.conversation.id,
      ),
    ).toEqual(["a"]);
    expect(lavieShareTargets(list, classID, "TOÁN")).toHaveLength(1);
    expect(lavieShareTargets(list, classID, "không có")).toEqual([]);
  });

  it("replaces only server artifact lines in a shared answer", () => {
    const answer = [
      "Đây là mô phỏng:",
      "[[artifact:demo-1@2]]",
      "Và một ví dụ [[artifact:demo@1]] ở giữa câu.",
      "[[artifact:quiz@10]]",
    ].join("\n");
    expect(
      lavieSharedAnswerText(
        answer,
        "Artifact được chia sẻ riêng",
        "Ảnh",
        "Đề xuất",
      ),
    ).toBe(
      [
        "Đây là mô phỏng:",
        "*Artifact được chia sẻ riêng*",
        "Và một ví dụ [[artifact:demo@1]] ở giữa câu.",
        "*Artifact được chia sẻ riêng*",
      ].join("\n"),
    );
  });

  it("LAVIE-06B: replaces an AI picture line, never a look-alike", () => {
    const id = "9b2f6c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
    const answer = [
      "Sơ đồ quang hợp 🌿:",
      `[[image:${id}]]`,
      `Token giữa câu [[image:${id}]] giữ nguyên.`,
      "[[image:not-an-id]]",
    ].join("\n");
    expect(
      lavieSharedAnswerText(
        answer,
        "Artifact",
        "Ảnh AI không đi kèm",
        "Đề xuất",
      ),
    ).toBe(
      [
        "Sơ đồ quang hợp 🌿:",
        "*Ảnh AI không đi kèm*",
        `Token giữa câu [[image:${id}]] giữ nguyên.`,
        "[[image:not-an-id]]",
      ].join("\n"),
    );
  });

  it("LAVIE-07B: replaces a class action line, never a look-alike", () => {
    const id = "4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
    const note = "(Đề xuất hành động trong lớp không đi kèm bản chia sẻ này)";
    const answer = [
      "Mình đã soạn thông báo cho lớp:",
      `[[action:${id}]]`,
      `Token giữa câu [[action:${id}]] giữ nguyên.`,
      "[[action:not-an-id]]",
      `[[image:${id}]]`,
    ].join("\n");
    expect(lavieSharedAnswerText(answer, "Artifact", "Ảnh AI", note)).toBe(
      [
        "Mình đã soạn thông báo cho lớp:",
        `*${note}*`,
        `Token giữa câu [[action:${id}]] giữ nguyên.`,
        "[[action:not-an-id]]",
        "*Ảnh AI*",
      ].join("\n"),
    );
  });

  it("hashes UTF-8 text as lower-case hex SHA-256", async () => {
    await expect(sha256Hex("abc")).resolves.toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(await sha256Hex("Lavie ệ")).toMatch(/^[0-9a-f]{64}$/);
  });
});
