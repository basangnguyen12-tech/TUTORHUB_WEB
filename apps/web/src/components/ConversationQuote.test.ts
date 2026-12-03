import { describe, expect, it } from "vitest";
import {
  QUOTE_EXCERPT_MAX_CHARACTERS,
  contentKindExcerpt,
  contentKindPlaceholderKey,
  findLegacyQuoteOriginal,
  parseQuotedMessage,
  quoteExcerpt,
  rebuildQuotedContent,
  replyQuoteView,
  type LegacyQuoteCandidate,
} from "./ConversationQuote";

describe("ConversationQuote (MSG-CLASSIN-TEAMS-01)", () => {
  it("still parses historical plain-text reply headers (read-only fallback)", () => {
    const content = "> Tuấn Kiệt: Dạ mình học sinh\n\ndạ em cảm ơn anh";
    expect(parseQuotedMessage(content)).toEqual({
      quote: {
        author: "Tuấn Kiệt",
        text: "Dạ mình học sinh",
        raw: "> Tuấn Kiệt: Dạ mình học sinh",
      },
      body: "dạ em cảm ơn anh",
    });
  });

  it("leaves ordinary messages and look-alikes untouched", () => {
    for (const content of [
      "Persistent teacher message",
      ">_< oops",
      "> only a quote, no body",
      "",
    ]) {
      expect(parseQuotedMessage(content)).toEqual({
        quote: null,
        body: content,
      });
    }
  });

  it("keeps multi-line quotes and quotes without an author", () => {
    const parsed = parseQuotedMessage("> line one\n> line two\nreply");
    expect(parsed.quote).toEqual({
      author: null,
      text: "line one\nline two",
      raw: "> line one\n> line two",
    });
    expect(parsed.body).toBe("reply");
  });

  it("never nests a previous quote in a new excerpt and truncates long text", () => {
    expect(quoteExcerpt("> A: older\n\nnew   answer\nline")).toBe(
      "new answer line",
    );
    const excerpt = quoteExcerpt("x".repeat(200));
    expect([...excerpt]).toHaveLength(QUOTE_EXCERPT_MAX_CHARACTERS);
    expect(excerpt.endsWith("…")).toBe(true);
  });

  it("keeps a historical author name with a colon readable", () => {
    expect(
      parseQuotedMessage("> Admin:GVCN: Chào cả lớp\n\nDạ").quote?.author,
    ).toBe("Admin:GVCN");
  });

  it("re-attaches the verbatim quote block after editing the body", () => {
    const parsed = parseQuotedMessage("> Lan: Hỏi bài\n\nTrả lời cũ");
    expect(rebuildQuotedContent(parsed.quote, "Trả lời mới")).toBe(
      "> Lan: Hỏi bài\n\nTrả lời mới",
    );
    expect(rebuildQuotedContent(null, "Chỉ thân")).toBe("Chỉ thân");
  });

  it("projects reply-by-ID quotes without leaking recalled or moderated text", () => {
    const plain = (markup: string) => markup.replaceAll("*", "");
    const messageID = "a7f4b0f5-1a4b-4d76-8a3f-2c0f6a9f8f30";
    expect(
      replyQuoteView(
        {
          author: { display_name: "Lan", user_id: "u1" },
          excerpt: "> Cũ: trích\n\nBài *3* em   làm\nđúng chưa?",
          kind: "text",
          message_id: messageID,
          state: "active",
        },
        new Set(),
        plain,
        "Tệp đính kèm",
      ),
    ).toEqual({
      author: "Lan",
      excerpt: "Bài 3 em làm đúng chưa?",
      kind: "active",
      messageID,
    });
    expect(
      replyQuoteView(
        {
          attachment_count: 1,
          author: { display_name: "Lan", user_id: "u1" },
          excerpt: "",
          kind: "attachment",
          message_id: messageID,
          state: "active",
        },
        new Set(),
        plain,
        "Tệp đính kèm",
      ),
    ).toMatchObject({ excerpt: "Tệp đính kèm", kind: "active" });
    expect(
      replyQuoteView(
        { message_id: messageID, state: "active", excerpt: "riêng tư" },
        new Set([messageID]),
        plain,
        "",
      ),
    ).toEqual({ kind: "hidden", messageID });
    for (const state of ["recalled", "moderated", "hidden"] as const) {
      const view = replyQuoteView(
        { message_id: messageID, state },
        new Set(),
        plain,
        "",
      );
      expect(view).toEqual({ kind: state, messageID });
      expect(JSON.stringify(view)).not.toContain("excerpt");
    }
  });

  it("reads a server poll as [Poll] question in quotes and previews (MSG-SYNC-03)", () => {
    const messageID = "a7f4b0f5-1a4b-4d76-8a3f-2c0f6a9f8f30";
    expect(contentKindPlaceholderKey("poll")).toBe(
      "conversations.lastMessagePoll",
    );
    expect(
      contentKindExcerpt("poll", "  Đi tham\nquan ở đâu? ", "[Bình chọn]"),
    ).toBe("[Bình chọn] Đi tham quan ở đâu?");
    expect(contentKindExcerpt("poll", "  ", "[Poll]")).toBe("");
    // Other kinds pass through untouched (a legacy quote is dropped later).
    expect(contentKindExcerpt("text", "> A: b\n\nc", "[Poll]")).toBe(
      "> A: b\n\nc",
    );
    expect(
      replyQuoteView(
        {
          author: { display_name: "Cô Mai", user_id: "u1" },
          excerpt: "Đi tham quan ở đâu?",
          kind: "poll",
          message_id: messageID,
          state: "active",
        },
        new Set(),
        (markup) => markup,
        "Bình chọn",
        "[Bình chọn]",
      ),
    ).toEqual({
      author: "Cô Mai",
      excerpt: "[Bình chọn] Đi tham quan ở đâu?",
      kind: "active",
      messageID,
    });
  });

  it("names a shared Lavie card [Lavie AI] in previews (LAVIE-04B)", () => {
    expect(contentKindPlaceholderKey("lavie_share")).toBe(
      "conversations.lastMessageLavieShare",
    );
    // Its excerpt (the card title) is not rewritten like a poll question.
    expect(contentKindExcerpt("lavie_share", "Pi-ta-go", "[Poll]")).toBe(
      "Pi-ta-go",
    );
  });
});

describe("findLegacyQuoteOriginal (MSG-SYNC-05C)", () => {
  const plain = (markup: string) => markup.replace(/\*\*/g, "");
  const candidate = (
    sequence: number,
    authorName: string,
    content: string,
    state = "active",
  ): LegacyQuoteCandidate => ({
    authorName,
    content,
    id: `m-${sequence}`,
    sequence,
    state,
  });
  const quoteOf = (content: string) => {
    const quote = parseQuotedMessage(content).quote;
    if (!quote) throw new Error("not a quoted reply");
    return quote;
  };
  const service = "tutorhub-core-api a unique name for your Web Service.";

  it("finds the nearest earlier active message by that author starting with the excerpt", () => {
    const candidates = [
      candidate(1, "Nguyễn Thị My", service),
      candidate(2, "Trần Minh Anh", service),
      candidate(3, "Nguyễn Thị My", service),
      candidate(5, "Nguyễn Thị My", service),
    ];
    const quote = quoteOf(`> Nguyễn Thị My: ${service}\n\nhay quá`);
    // m-5 is newer than the reply (sequence 4), so m-3 is the original.
    expect(
      findLegacyQuoteOriginal(candidates, { sequence: 4 }, quote, plain),
    ).toBe("m-3");
  });

  it("matches a cut excerpt, markup, case, spacing and composed accents", () => {
    const long = `**Bài 3**: ${"giải phương trình bậc hai ".repeat(6)}`;
    const reply = `> ${"nguyễn thị my".normalize("NFD")}: ${quoteExcerpt(long)}\n\nEm hiểu rồi`;
    expect(quoteExcerpt(long).endsWith("…")).toBe(true);
    expect(
      findLegacyQuoteOriginal(
        [candidate(1, "Nguyễn Thị My", long)],
        { sequence: 2 },
        quoteOf(reply),
        plain,
      ),
    ).toBe("m-1");
    expect(
      findLegacyQuoteOriginal(
        [candidate(1, "Nguyễn Thị My", "**Đáp án**   là\n42")],
        { sequence: 2 },
        quoteOf("> Nguyễn Thị My: Đáp án là 42\n\nOk"),
        plain,
      ),
    ).toBe("m-1");
  });

  it("never points at a tombstone, another author, a card or an unloaded message", () => {
    const quote = quoteOf("> Nguyễn Thị My: Đáp án là 42\n\nOk");
    for (const candidates of [
      [candidate(1, "Nguyễn Thị My", "", "deleted")],
      [candidate(1, "Trần Minh Anh", "Đáp án là 42")],
      [candidate(1, "Nguyễn Thị My", "")],
      [candidate(1, "Nguyễn Thị My", "Một câu khác")],
      [],
    ]) {
      expect(
        findLegacyQuoteOriginal(candidates, { sequence: 2 }, quote, plain),
      ).toBeNull();
    }
    // A quote that names nobody is never guessed.
    expect(
      findLegacyQuoteOriginal(
        [candidate(1, "Nguyễn Thị My", "Đáp án là 42")],
        { sequence: 2 },
        quoteOf("> Đáp án là 42\n\nOk"),
        plain,
      ),
    ).toBeNull();
  });
});
