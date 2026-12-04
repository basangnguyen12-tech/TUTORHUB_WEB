import { describe, expect, it } from "vitest";
import {
  mathToSpeech,
  normalizeForSpeech,
  speechChunks,
  truncateUtf8,
  utf8Length,
} from "./lavieSpeechNormalizer";

const fileID = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("normalizeForSpeech · Markdown", () => {
  it("drops headings, emphasis, strike-through, quotes and rules", () => {
    const text = normalizeForSpeech(
      "## Bước 1\n\n**Đặt ẩn** và *rút gọn* ~~sai~~ đúng.\n\n> Ghi nhớ công thức\n\n---\n\nXong",
      "vi",
    );
    expect(text).toBe(
      "Bước 1. Đặt ẩn và rút gọn sai đúng. Ghi nhớ công thức. Xong.",
    );
    expect(text).not.toMatch(/[#*~>]/);
  });

  it("reads list items as sentences and keeps their order numbers", () => {
    expect(normalizeForSpeech("- Một\n- Hai\n\n1. Đọc đề\n2) Giải", "vi")).toBe(
      "Một. Hai. 1. Đọc đề. 2. Giải.",
    );
  });

  it("reads a link's label, never its URL", () => {
    const text = normalizeForSpeech(
      "Xem [bài giảng về hàm số](https://example.test/a/b?c=1) hoặc https://example.test/raw rồi ![đồ thị](x.png).",
      "vi",
    );
    expect(text).toBe("Xem bài giảng về hàm số hoặc đường dẫn rồi đồ thị.");
    expect(text).not.toContain("example.test");
  });

  it("reads a table row by row without pipes or the separator", () => {
    const text = normalizeForSpeech(
      "| x | y |\n|---|:---:|\n| 1 | 2 |\n| 3 | 4 |",
      "vi",
    );
    expect(text).toBe("x, y. 1, 2. 3, 4.");
  });

  it("summarises fenced code by language instead of spelling it", () => {
    const source =
      "Chạy đoạn sau:\n\n```python\nfor i in range(3):\n    print(i);\n```\n\nRồi xem kết quả.";
    expect(normalizeForSpeech(source, "vi")).toBe(
      "Chạy đoạn sau: Đoạn mã Python. Rồi xem kết quả.",
    );
    expect(normalizeForSpeech(source, "en")).toBe(
      "Chạy đoạn sau: Code snippet in Python. Rồi xem kết quả.",
    );
    expect(normalizeForSpeech("```\nx = 1\n```", "vi")).toBe("Đoạn mã.");
    // An unclosed fence still hides the rest.
    expect(normalizeForSpeech("~~~js\nconst a = {};", "en")).toBe(
      "Code snippet in JavaScript.",
    );
  });

  it("never reads artifact or citation tokens, nor raw UUIDs", () => {
    const text = normalizeForSpeech(
      `Theo định lý [[cite:${fileID}#p3]], ta có kết quả.\n\n[[artifact:con-lac@2]]\n\nMã ${fileID} bỏ qua.`,
      "vi",
    );
    expect(text).toContain("theo tài liệu lớp trang 3");
    expect(text).toContain("xem nội dung đính kèm");
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    expect(text).not.toContain("[[");
    expect(normalizeForSpeech(`See [[cite:${fileID}#p12]].`, "en")).toContain(
      "according to the class document, page 12",
    );
    // Private-use citation markers never reach the voice.
    expect(normalizeForSpeech("A\uE000 1\uE001B", "vi")).toBe("A 1B.");
  });

  it("LAVIE-06B: reads an AI picture as such, never its token", () => {
    const vi = normalizeForSpeech(
      `Đây là sơ đồ quang hợp:\n[[image:${fileID}]]\nCây hấp thụ ánh sáng.`,
      "vi",
    );
    expect(vi).toContain("Hình minh họa do AI tạo.");
    expect(vi).toContain("Cây hấp thụ ánh sáng.");
    expect(vi).not.toContain("[[");
    expect(vi).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    expect(
      normalizeForSpeech(`Here it is:\n[[image:${fileID}]]\n`, "en"),
    ).toContain("An AI-generated illustration.");
    // A malformed token is dropped, not spelled out.
    expect(normalizeForSpeech("A [[image:not-an-id]] B", "vi")).toBe("A B.");
  });

  it("LAVIE-07B: reads a class action line as a proposal, never its id", () => {
    const vi = normalizeForSpeech(
      `Mình soạn thông báo cho lớp:\n[[action:${fileID}]]\nBạn xem rồi xác nhận nhé.`,
      "vi",
    );
    expect(vi).toContain("Đề xuất hành động cần xác nhận.");
    expect(vi).toContain("Bạn xem rồi xác nhận nhé.");
    expect(vi).not.toContain("[[");
    expect(vi).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/);
    expect(
      normalizeForSpeech(`Draft below:\n[[action:${fileID}]]\n`, "en"),
    ).toContain("Action proposal awaiting confirmation.");
    expect(normalizeForSpeech("A [[action:not-an-id]] B", "vi")).toBe("A B.");
  });

  it("drops raw HTML tags and stray markers", () => {
    expect(normalizeForSpeech("Dòng<br>mới | `code` #tag", "vi")).toBe(
      "Dòng mới code tag.",
    );
  });
});

describe("normalizeForSpeech · math", () => {
  it("reads inline and display LaTeX in Vietnamese", () => {
    expect(
      normalizeForSpeech("Nghiệm của $x^2 - 4 = 0$ là $x = \\pm 2$.", "vi"),
    ).toBe("Nghiệm của x bình phương trừ 4 bằng 0 là x bằng cộng trừ 2.");
    expect(
      normalizeForSpeech("$$\n\\frac{a}{b} \\leq \\sqrt{x}\n$$", "vi"),
    ).toBe("a phần b nhỏ hơn hoặc bằng căn bậc hai của x.");
    expect(normalizeForSpeech("\\[x^3 \\neq y^n\\]", "vi")).toBe(
      "x lập phương khác y mũ n.",
    );
    expect(normalizeForSpeech("Ta có \\(a \\times b \\div c\\)", "vi")).toBe(
      "Ta có a nhân b chia c.",
    );
  });

  it("reads LaTeX in English", () => {
    expect(
      normalizeForSpeech(
        "Solve $x^2 + 3x - 4 = 0$ so $\\Delta \\geq 0$.",
        "en",
      ),
    ).toBe(
      "Solve x squared plus 3 x minus 4 equals 0 so delta greater than or equal to 0.",
    );
    expect(mathToSpeech("\\frac{1}{2}\\pi r^2", "en")).toBe(
      "1 over 2 pi r squared",
    );
  });

  it("covers the common symbols, powers, roots and Greek letters", () => {
    expect(mathToSpeech("\\alpha + \\beta = \\pi", "vi")).toBe(
      "anpha cộng bêta bằng pi",
    );
    expect(mathToSpeech("x^{n+1}", "vi")).toBe("x mũ n cộng 1");
    expect(mathToSpeech("\\sqrt[3]{8} = 2", "vi")).toBe(
      "căn bậc 3 của 8 bằng 2",
    );
    expect(mathToSpeech("-3 + (-2)", "vi")).toBe("âm 3 cộng âm 2");
    expect(mathToSpeech("\\left( a \\right) \\geq b", "en")).toBe(
      "a greater than or equal to b",
    );
    expect(mathToSpeech("\\text{diện tích} = 5", "vi")).toBe(
      "diện tích bằng 5",
    );
    expect(mathToSpeech("30^\\circ", "vi")).toBe("30 độ");
    expect(mathToSpeech("n!", "en")).toBe("n factorial");
  });

  it("leaves dollar amounts alone", () => {
    expect(normalizeForSpeech("It costs $5 and $10.", "en")).toBe(
      "It costs $5 and $10.",
    );
  });

  it("reads Unicode math in plain text", () => {
    expect(normalizeForSpeech("a² + b² = c², x ≤ 3", "vi")).toBe(
      "a bình phương + b bình phương = c bình phương, x nhỏ hơn hoặc bằng 3.",
    );
  });
});

describe("speechChunks", () => {
  it("packs whole sentences within the byte limit", () => {
    const text = "Câu một ngắn. Câu hai cũng ngắn! Câu ba thì sao?";
    expect(speechChunks(text, 4000)).toEqual([text]);
    expect(speechChunks(text, 32)).toEqual([
      "Câu một ngắn.",
      "Câu hai cũng ngắn!",
      "Câu ba thì sao?",
    ]);
  });

  it("never exceeds 4,000 UTF-8 bytes and cuts at sentence ends", () => {
    const sentence =
      "Phương trình bậc hai có hai nghiệm phân biệt khi đenta dương. ";
    const text = sentence.repeat(200).trim();
    const chunks = speechChunks(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(utf8Length(chunk)).toBeLessThanOrEqual(4000);
      expect(chunk.endsWith(".")).toBe(true);
    }
    expect(chunks.join(" ")).toBe(text);
  });

  it("cuts a sentence without boundaries between words and code points", () => {
    const long = "ễ".repeat(20);
    const chunks = speechChunks(`${long} ${long}`, 30);
    for (const chunk of chunks)
      expect(utf8Length(chunk)).toBeLessThanOrEqual(30);
    expect(chunks.join("")).toBe(`${long}${long}`);
  });

  it("truncates to whole code points", () => {
    expect(truncateUtf8("aễb", 3)).toBe("a");
    expect(truncateUtf8("aễb", 4)).toBe("aễ");
  });
});
