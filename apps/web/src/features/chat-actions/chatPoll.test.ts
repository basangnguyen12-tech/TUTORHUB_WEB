import { describe, expect, it } from "vitest";
import { chatMarkupToPlainText } from "../chat-format/chatMarkup";
import {
  chatPollCopyText,
  parseChatPoll,
  serializeChatPoll,
  tallyChatPoll,
  validateChatPollDraft,
} from "./chatPoll";
import { summarizeChatReactions } from "./chatReactions";

const poll = {
  multiple: true,
  options: ["Đà Lạt", "Vũng Tàu", "Nha Trang"],
  question: "Đi tham quan ở đâu?",
};

describe("chat polls (MSG-ACTIONS-ZALO-01)", () => {
  it("round-trips a poll through the fenced message text", () => {
    const content = serializeChatPoll(poll);
    expect(content).toBe(
      "::: poll multiple\nĐi tham quan ở đâu?\n- Đà Lạt\n- Vũng Tàu\n- Nha Trang\n:::",
    );
    expect(parseChatPoll(content)).toEqual(poll);
    expect(
      parseChatPoll(serializeChatPoll({ ...poll, multiple: false })),
    ).toEqual({ ...poll, multiple: false });
    // Whitespace inside fields collapses to one line.
    expect(
      serializeChatPoll({
        multiple: false,
        options: [" A\n1 ", "B"],
        question: "  Hai\ndòng ",
      }),
    ).toBe("::: poll single\nHai dòng\n- A 1\n- B\n:::");
  });

  it("treats anything that is not exactly a poll as ordinary text", () => {
    for (const content of [
      "",
      "Hello",
      "::: center\nHi\n:::",
      "::: poll\nOnly one\n- A\n:::",
      "::: poll\nQ\n- A\n- B",
      "::: poll\nQ\n- A\nB\n:::",
      "::: poll\n\n- A\n- B\n:::",
      "::: poll maybe\nQ\n- A\n- B\n:::",
      `::: poll\nQ\n${Array.from({ length: 11 }, (_, i) => `- ${i}`).join("\n")}\n:::`,
      `::: poll\n${"x".repeat(201)}\n- A\n- B\n:::`,
    ]) {
      expect(parseChatPoll(content), content).toBeNull();
    }
    // Older polls without a mode default to multiple answers.
    expect(parseChatPoll("::: poll\nQ\n- A\n- B\n:::\n")?.multiple).toBe(true);
  });

  it("reads as [Poll] question in previews, search, quotes and copy", () => {
    const content = serializeChatPoll(poll);
    expect(chatMarkupToPlainText(content)).toBe("[Poll] Đi tham quan ở đâu?");
    expect(chatMarkupToPlainText(content, { pollPrefix: "[Bình chọn]" })).toBe(
      "[Bình chọn] Đi tham quan ở đâu?",
    );
    expect(chatPollCopyText(poll, "[Bình chọn]")).toBe(
      "[Bình chọn] Đi tham quan ở đâu?\n- Đà Lạt\n- Vũng Tàu\n- Nha Trang",
    );
    // A broken block stays literal text.
    expect(chatMarkupToPlainText("::: poll\nQ\n:::")).toBe("::: poll\nQ\n:::");
  });

  it("validates the Create poll form", () => {
    expect(
      validateChatPollDraft({
        multiple: true,
        options: ["A", "B"],
        question: " ",
      }),
    ).toEqual({ ok: false, problem: "question-required" });
    expect(
      validateChatPollDraft({
        multiple: true,
        options: ["A", " "],
        question: "Q",
      }),
    ).toEqual({ ok: false, problem: "options-required" });
    expect(
      validateChatPollDraft({
        multiple: true,
        options: ["Đà Lạt", "da lat"],
        question: "Q",
      }),
    ).toEqual({ ok: false, problem: "options-duplicate" });
    expect(
      validateChatPollDraft({
        multiple: false,
        options: ["A", "", "B"],
        question: "Q",
      }),
    ).toEqual({
      ok: true,
      poll: { multiple: false, options: ["A", "B"], question: "Q" },
    });
  });

  it("tallies votes per option and the viewer's own choice", () => {
    expect(
      tallyChatPoll(poll, { me: [2, 0], other: [0, 9], idle: [] }, "me"),
    ).toEqual({ counts: [2, 0, 1], mine: [0, 2], voters: 2 });
    // A single-answer poll keeps each voter's first choice only.
    expect(
      tallyChatPoll({ ...poll, multiple: false }, { me: [1, 2] }, "me"),
    ).toEqual({ counts: [0, 1, 0], mine: [1], voters: 1 });
  });

  it("sums reactions per person, most used first", () => {
    expect(
      summarizeChatReactions(
        [
          { key: "like", userID: "a" },
          { key: "love", userID: "b" },
          { key: "love", userID: "c" },
          { key: "haha", userID: "a" },
        ],
        "a",
      ),
    ).toEqual({ keys: ["love", "haha"], mine: "haha", total: 3 });
    expect(summarizeChatReactions([], "a")).toEqual({
      keys: [],
      mine: null,
      total: 0,
    });
  });
});
