import type { Token } from "marked";
import { describe, expect, it } from "vitest";
import {
  closeOpenMarkdown,
  createStreamingLexer,
  isLavieMathToken,
  lexLavieMarkdown,
  safeImageLinkHref,
  safeLinkHref,
} from "./lavieMarkdownSyntax";

function mathTokens(source: string) {
  const found: { text: string; display: boolean }[] = [];
  const visit = (tokens: readonly Token[] | undefined) => {
    for (const token of tokens ?? []) {
      if (isLavieMathToken(token))
        found.push({ text: token.text, display: token.display });
      const nested = token as {
        tokens?: Token[];
        items?: { tokens: Token[] }[];
      };
      visit(nested.tokens);
      for (const item of nested.items ?? []) visit(item.tokens);
    }
  };
  visit(lexLavieMarkdown(source));
  return found;
}

describe("closeOpenMarkdown", () => {
  it.each([
    ["**đậm", "**đậm**"],
    ["*nghiêng", "*nghiêng*"],
    ["~~gạch", "~~gạch~~"],
    ["Gọi `print(", "Gọi `print(`"],
    [
      "Xem [tài liệu](https://example.com/do",
      "Xem [tài liệu](https://example.com/do)",
    ],
    ["$$\nx^2", "$$\nx^2$$"],
    ["Định nghĩa **", "Định nghĩa "],
    ["Hoàn chỉnh **đậm** rồi", "Hoàn chỉnh **đậm** rồi"],
  ])("closes %j", (source, expected) => {
    expect(closeOpenMarkdown(source)).toBe(expected);
  });

  it("closes an open fence instead of inline markers inside it", () => {
    expect(closeOpenMarkdown("```python\nprint('**')")).toBe(
      "```python\nprint('**')\n```",
    );
  });

  it("leaves arithmetic, list markers and snake_case alone", () => {
    expect(closeOpenMarkdown("2 * 3 = 6")).toBe("2 * 3 = 6");
    expect(closeOpenMarkdown("* mục một")).toBe("* mục một");
    expect(closeOpenMarkdown("biến snake_case")).toBe("biến snake_case");
  });
});

describe("math tokenizer", () => {
  it("reads $…$, $$…$$, \\(…\\) and \\[…\\]", () => {
    expect(mathTokens("Ta có $a^2+b^2=c^2$.")).toEqual([
      { text: "a^2+b^2=c^2", display: false },
    ]);
    expect(mathTokens("$$\n\\frac{1}{2}\n$$")).toEqual([
      { text: "\\frac{1}{2}", display: true },
    ]);
    expect(mathTokens("Nghiệm \\(x = 2\\) và \\[y = 3\\]")).toEqual([
      { text: "x = 2", display: false },
      { text: "y = 3", display: true },
    ]);
  });

  it("does not treat prices as math", () => {
    expect(mathTokens("Giá $5 và $10 một quyển.")).toEqual([]);
    expect(mathTokens("Chỉ $5 thôi")).toEqual([]);
    expect(mathTokens("Từ $5$10")).toEqual([]);
  });

  it("never reads math inside code", () => {
    expect(mathTokens("Dùng `$x$` trong shell")).toEqual([]);
    expect(mathTokens("```bash\necho $HOME $PATH\n```")).toEqual([]);
  });

  it("keeps escaped dollars as text", () => {
    expect(mathTokens("Giá \\$5 và \\$6")).toEqual([]);
  });
});

describe("safe URLs", () => {
  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "vbscript:msgbox(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "//evil.example/x",
    "/relative/path",
    "java\tscript:alert(1)",
    "",
  ])("refuses %j", (href) => {
    expect(safeLinkHref(href)).toBeNull();
  });

  it("allows http(s) and mailto links", () => {
    expect(safeLinkHref("https://tutorhub.vn/a")).toBe("https://tutorhub.vn/a");
    expect(safeLinkHref("http://example.com")).toBe("http://example.com/");
    expect(safeLinkHref("mailto:gv@example.com")).toBe("mailto:gv@example.com");
  });

  it("only turns http(s) images into links", () => {
    expect(safeImageLinkHref("https://img.example/p.png")).toBe(
      "https://img.example/p.png",
    );
    expect(safeImageLinkHref("data:image/png;base64,AAAA")).toBeNull();
    expect(safeImageLinkHref("mailto:a@b.c")).toBeNull();
  });
});

describe("createStreamingLexer", () => {
  it("keeps finished blocks and re-lexes only the open end", () => {
    const lex = createStreamingLexer();
    const first = lex("# Đề bài\n\nĐoạn một.\n\nĐoạn hai.\n\nĐoạn ba đang");
    expect(first.stable.length).toBeGreaterThan(0);
    const stableBefore = first.stable;
    const second = lex(
      "# Đề bài\n\nĐoạn một.\n\nĐoạn hai.\n\nĐoạn ba đang viết **tiếp",
    );
    // Earlier block tokens are reused, not re-created.
    expect(second.stable.slice(0, stableBefore.length)).toEqual(stableBefore);
    expect(second.stable[0]).toBe(stableBefore[0]);
    const tail = second.tail.map((token) => token.raw).join("");
    expect(tail).toContain("**tiếp**");
  });

  it("treats an unterminated fence as code while streaming", () => {
    const lex = createStreamingLexer();
    const { stable, tail } = lex("Mã:\n\n```js\nconst a = 1;");
    const code = [...stable, ...tail].find((token) => token.type === "code");
    expect(code).toMatchObject({ lang: "js", text: "const a = 1;" });
  });

  it("starts over when the text is replaced", () => {
    const lex = createStreamingLexer();
    lex("Một.\n\nHai.\n\nBa.\n\nBốn");
    const next = lex("Khác hẳn");
    expect(next.stable).toEqual([]);
    expect(next.tail[0]?.raw).toBe("Khác hẳn");
  });
});
