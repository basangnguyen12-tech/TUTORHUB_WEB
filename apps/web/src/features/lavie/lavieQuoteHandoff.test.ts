import { describe, expect, it } from "vitest";
import {
  clipQuotePreview,
  forgetLavieQuote,
  hasLavieQuoteNonce,
  LAVIE_QUOTE_STATE_KEY,
  lavieQuoteBody,
  lavieQuoteKind,
  readLavieQuote,
  stageLavieQuote,
} from "./lavieQuoteHandoff";

describe("lavieQuoteKind", () => {
  it("is code only when the whole message is one fenced block", () => {
    expect(lavieQuoteKind("```python\nprint(1)\n```")).toBe("code");
    expect(lavieQuoteKind("  ````\na\n````  ")).toBe("code");
    expect(lavieQuoteKind("Xem nè:\n```\nx\n```")).toBe("text");
    expect(lavieQuoteKind("```\nx\n```\nrồi sao?")).toBe("text");
    expect(lavieQuoteKind("```inline```")).toBe("text");
    expect(lavieQuoteBody("```js\nconst a = 1;\n```")).toBe("const a = 1;");
    expect(lavieQuoteBody("  văn bản  ")).toBe("văn bản");
  });
});

describe("quote handoff", () => {
  it("passes an opaque nonce and keeps the excerpt in memory only", () => {
    const nonce = stageLavieQuote({
      conversationID: "c1",
      excerpt: "Giải giúp mình bài này",
      kind: "text",
      messageID: "m1",
    });
    const state = { [LAVIE_QUOTE_STATE_KEY]: nonce };
    expect(JSON.stringify(state)).not.toContain("Giải");
    expect(hasLavieQuoteNonce(state)).toBe(true);
    expect(readLavieQuote(state)).toMatchObject({ messageID: "m1" });
    // A lookup is repeatable (React may render twice) until it is forgotten.
    expect(readLavieQuote(state)).toMatchObject({ messageID: "m1" });
    forgetLavieQuote();
    expect(readLavieQuote(state)).toBeNull();
    expect(readLavieQuote(null)).toBeNull();
    expect(hasLavieQuoteNonce({ other: 1 })).toBe(false);
  });

  it("holds one quote at a time, clipped for the preview", () => {
    const first = stageLavieQuote({
      conversationID: "c1",
      excerpt: "một",
      kind: "text",
      messageID: "m1",
    });
    const second = stageLavieQuote({
      conversationID: "c1",
      excerpt: "a".repeat(700),
      kind: "text",
      messageID: "m2",
    });
    expect(readLavieQuote({ [LAVIE_QUOTE_STATE_KEY]: first })).toBeNull();
    const draft = readLavieQuote({ [LAVIE_QUOTE_STATE_KEY]: second });
    expect(Array.from(draft?.excerpt ?? "")).toHaveLength(601);
    expect(clipQuotePreview("ngắn")).toBe("ngắn");
  });
});
