import { APIRequestError, type PollEmbed } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import { chatMarkupToPlainText } from "../chat-format/chatMarkup";
import {
  buildChatPollEmbed,
  CHAT_POLL_DEADLINE_MAX_MS,
  CHAT_POLL_DEADLINE_PRESETS,
  chatPollCopyText,
  chatPollDeadlineProblem,
  chatPollLabels,
  chatPollProblemKey,
  chatPollRemainingParts,
  chatServerPollCopyText,
  isDuplicateChatPollOption,
  parseChatPoll,
  parseDateTimeLocalValue,
  serializeChatPoll,
  toDateTimeLocalValue,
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

  it("builds the Zalo-default poll embed: public voters, multiple answers (MSG-SYNC-03)", () => {
    const base = {
      allowMemberOptions: false,
      allowMultiple: true,
      hideResultsUntilVoted: false,
      hideVoters: false,
      pinOnCreate: false,
    };
    expect(
      buildChatPollEmbed(
        { ...poll, question: "  Đi tham\nquan ở đâu? " },
        base,
      ),
    ).toEqual({
      kind: "poll",
      question: "Đi tham quan ở đâu?",
      options: ["Đà Lạt", "Vũng Tàu", "Nha Trang"],
      allow_multiple: true,
      voter_visibility: "public",
      hide_results_until_voted: false,
      allow_member_options: false,
      pin_on_create: false,
    });
    expect(
      buildChatPollEmbed(poll, {
        allowMemberOptions: true,
        allowMultiple: false,
        closesAt: "2026-12-01T10:00:00.000Z",
        hideResultsUntilVoted: true,
        hideVoters: true,
        pinOnCreate: true,
      }),
    ).toMatchObject({
      allow_member_options: true,
      allow_multiple: false,
      closes_at: "2026-12-01T10:00:00.000Z",
      hide_results_until_voted: true,
      pin_on_create: true,
      voter_visibility: "anonymous",
    });
  });

  it("keeps deadlines between 5 minutes and 30 days", () => {
    const now = Date.UTC(2026, 10, 29, 9, 0);
    expect(chatPollDeadlineProblem(Number.NaN, now)).toBe("invalid");
    expect(chatPollDeadlineProblem(now + 4 * 60_000, now)).toBe("too-soon");
    // One minute of slack for the request itself.
    expect(chatPollDeadlineProblem(now + 5.5 * 60_000, now)).toBe("too-soon");
    expect(chatPollDeadlineProblem(now + 15 * 60_000, now)).toBeNull();
    expect(
      chatPollDeadlineProblem(now + CHAT_POLL_DEADLINE_MAX_MS, now),
    ).toBeNull();
    expect(
      chatPollDeadlineProblem(now + CHAT_POLL_DEADLINE_MAX_MS + 1, now),
    ).toBe("too-late");
    for (const preset of CHAT_POLL_DEADLINE_PRESETS) {
      expect(chatPollDeadlineProblem(now + preset.ms, now)).toBeNull();
    }
    // datetime-local values round-trip in local time.
    const local = new Date(2026, 11, 3, 18, 30).getTime();
    expect(toDateTimeLocalValue(local)).toBe("2026-12-03T18:30");
    expect(parseDateTimeLocalValue("2026-12-03T18:30")).toBe(local);
    expect(parseDateTimeLocalValue("")).toBeNaN();
  });

  it("reads server polls in option order, finds duplicates and counts down", () => {
    const server: PollEmbed = {
      allow_member_options: true,
      allow_multiple: true,
      available: true,
      hide_results_until_voted: false,
      kind: "poll",
      options: [
        { added_by_member: true, index: 1, label: "Vũng Tàu" },
        { added_by_member: false, index: 0, label: "Đà Lạt" },
      ],
      question: "Đi tham quan ở đâu?",
      state: "open",
      tally: { counts: [1, 0], mine: [0], visible: true, voters: 1 },
      viewer: {
        can_add_option: true,
        can_close: false,
        can_view_voters: true,
        can_vote: true,
        has_voted: true,
      },
      voter_visibility: "public",
    };
    expect(chatPollLabels(server)).toEqual(["Đà Lạt", "Vũng Tàu"]);
    expect(chatServerPollCopyText(server, "[Poll]")).toBe(
      "[Poll] Đi tham quan ở đâu?\n- Đà Lạt\n- Vũng Tàu",
    );
    expect(isDuplicateChatPollOption(["Đà Lạt"], "  da LAT ")).toBe(true);
    expect(isDuplicateChatPollOption(["Đà Lạt"], "Đà Nẵng")).toBe(false);
    expect(chatPollRemainingParts(90_061)).toEqual({
      days: 1,
      hours: 1,
      minutes: 1,
      seconds: 1,
    });
    expect(chatPollRemainingParts(-5)).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
  });

  it("explains failed votes, new options and closes by problem code", () => {
    const problem = (status: number, code?: string) =>
      new APIRequestError(status, {
        status,
        title: "Problem",
        type: "about:blank",
        ...(code ? { code } : {}),
      });
    expect(chatPollProblemKey(problem(409, "poll_closed"), "vote")).toBe(
      "chatActions.pollClosedError",
    );
    expect(
      chatPollProblemKey(problem(409, "poll_option_duplicate"), "add"),
    ).toBe("chatActions.pollOptionDuplicate");
    expect(
      chatPollProblemKey(problem(409, "poll_option_limit_reached"), "add"),
    ).toBe("chatActions.pollOptionLimit");
    expect(chatPollProblemKey(problem(403, "poll_options_locked"), "add")).toBe(
      "chatActions.pollOptionsLocked",
    );
    expect(chatPollProblemKey(problem(403), "close")).toBe(
      "chatActions.pollCloseForbidden",
    );
    expect(chatPollProblemKey(problem(403), "vote")).toBe(
      "chatActions.pollVoteForbidden",
    );
    expect(chatPollProblemKey(problem(404), "vote")).toBe(
      "chatActions.pollUnavailable",
    );
    expect(chatPollProblemKey(problem(429), "vote")).toBe(
      "chatActions.pollRateLimited",
    );
    expect(chatPollProblemKey(new TypeError("offline"), "vote")).toBe(
      "chatActions.pollActionFailed",
    );
  });

  it("sums every reaction tap, most used first, with the viewer first", () => {
    // MSG-REACT-ZALO-02: Zalo counts taps, so one person can add many.
    const summary = summarizeChatReactions(
      [
        { count: 2, key: "like", userID: "a" },
        { key: "love", userID: "b" },
        { count: 3, key: "love", userID: "c" },
        { key: "haha", userID: "a" },
        { count: 0, key: "wow", userID: "d" },
      ],
      "a",
      "haha",
    );
    expect(summary).toEqual({
      counts: [
        { count: 4, key: "love" },
        { count: 2, key: "like" },
        { count: 1, key: "haha" },
      ],
      keys: ["love", "like", "haha"],
      mine: {
        counts: [
          { count: 2, key: "like" },
          { count: 1, key: "haha" },
        ],
        total: 3,
        userID: "a",
      },
      people: [
        {
          counts: [
            { count: 2, key: "like" },
            { count: 1, key: "haha" },
          ],
          total: 3,
          userID: "a",
        },
        { counts: [{ count: 3, key: "love" }], total: 3, userID: "c" },
        { counts: [{ count: 1, key: "love" }], total: 1, userID: "b" },
      ],
      quick: "haha",
      reacted: true,
      total: 7,
    });
    // Before reacting, the quick button sends Zalo's 👍.
    expect(summarizeChatReactions([], "a")).toMatchObject({
      keys: [],
      mine: null,
      quick: "like",
      reacted: false,
      total: 0,
    });
  });
});
