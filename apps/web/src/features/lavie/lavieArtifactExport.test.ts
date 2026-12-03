import { describe, expect, it } from "vitest";
import {
  firstMarkdownTable,
  LAVIE_ATTRIBUTION,
  lavieExportOptions,
  parseDelimited,
  quizToMarkdown,
  sourceWithAttribution,
  textBlob,
} from "./lavieArtifactExport";
import { lavieArtifactFileName } from "./lavieArtifactModel";
import { markdownToDocx, quizToDocx } from "./lavieExportDocx";
import { tableToXlsx } from "./lavieExportXlsx";
import { extractOoxmlText, ZipReader } from "./lavieOoxml";
import { parseLavieQuiz } from "./lavieQuiz";

const quiz = parseLavieQuiz(
  JSON.stringify({
    title: "Kiểm tra nhanh",
    description: "",
    questions: [
      {
        id: "q1",
        kind: "single_choice",
        prompt: "2 + 2 = ?",
        options: [
          { id: "a", text: "3" },
          { id: "b", text: "4" },
        ],
        correct_option_ids: ["b"],
        explanation: "Cộng hai số.",
      },
      {
        id: "q2",
        kind: "short_answer",
        prompt: "Thủ đô của Việt Nam?",
        accepted_answers: ["Hà Nội"],
      },
    ],
  }),
)!;

async function bytesOf(blob: Blob) {
  return new Uint8Array(await blob.arrayBuffer());
}

async function zipText(zip: ZipReader, name: string) {
  return new TextDecoder().decode(await zip.read(name));
}

describe("export options", () => {
  const formats = (
    type: Parameters<typeof lavieExportOptions>[0]["type"],
    extra: Partial<Parameters<typeof lavieExportOptions>[0]> = {},
  ) =>
    lavieExportOptions({ source: "", type, ...extra }).map(
      (option) => `${option.format}:${option.extension}`,
    );

  it("offers the formats of each artifact type", () => {
    expect(formats("html")).toEqual(["source:html", "png:png", "pdf:pdf"]);
    expect(formats("react")).toEqual(["source:tsx", "png:png"]);
    expect(formats("svg")).toEqual(["source:svg", "png:png"]);
    expect(formats("mermaid")).toEqual(["source:mmd", "svg:svg", "png:png"]);
    expect(formats("markdown", { source: "# Tiêu đề" })).toEqual([
      "source:md",
      "pdf:pdf",
      "docx:docx",
    ]);
    expect(
      formats("markdown", { source: "| a | b |\n| --- | --- |\n| 1 | 2 |" }),
    ).toContain("xlsx:xlsx");
    expect(formats("quiz")).toEqual(["md:md", "pdf:pdf", "docx:docx"]);
    expect(formats("code", { language: "python" })).toEqual(["source:py"]);
    expect(formats("code", { language: "csv" })).toEqual([
      "source:csv",
      "xlsx:xlsx",
    ]);
    expect(formats("code", { hasSqlResult: true, language: "sql" })).toEqual([
      "source:sql",
      "xlsx:xlsx",
    ]);
  });

  it("marks the formats that need the live preview", () => {
    expect(
      lavieExportOptions({ source: "", type: "mermaid" })
        .filter((option) => option.needsFrame)
        .map((option) => option.format),
    ).toEqual(["svg", "png"]);
  });

  it("names files <key>-v<version>.<ext>", () => {
    expect(lavieArtifactFileName("bieu-do-ham-so", 2, "html")).toBe(
      "bieu-do-ham-so-v2.html",
    );
    expect(lavieArtifactFileName("../evil", 1, "md")).toBe(
      "lavie-artifact-v1.md",
    );
  });
});

describe("text files carry the attribution", () => {
  it("adds a comment and a footer to HTML", () => {
    const html = sourceWithAttribution(
      "html",
      "<!doctype html><html><body><h1>Xin chào</h1></body></html>",
    );
    expect(html.startsWith(`<!-- ${LAVIE_ATTRIBUTION} -->\n`)).toBe(true);
    expect(html).toMatch(
      new RegExp(
        `<footer data-lavie-attribution[^>]*>${LAVIE_ATTRIBUTION}</footer>\\n</body>`,
      ),
    );
    expect(sourceWithAttribution("html", "<p>Không có body</p>")).toContain(
      `>${LAVIE_ATTRIBUTION}</footer>`,
    );
  });

  it("keeps the XML declaration first in SVG", () => {
    const svg = sourceWithAttribution(
      "svg",
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    expect(svg).toBe(
      `<?xml version="1.0"?>\n<!-- ${LAVIE_ATTRIBUTION} --><svg xmlns="http://www.w3.org/2000/svg"/>`,
    );
    expect(sourceWithAttribution("svg", "  <svg/>")).toBe(
      `<!-- ${LAVIE_ATTRIBUTION} -->\n<svg/>`,
    );
  });

  it("uses each format's own comment syntax", () => {
    expect(sourceWithAttribution("markdown", "# Bài học\n\n")).toBe(
      `# Bài học\n\n---\n\n*${LAVIE_ATTRIBUTION}*\n`,
    );
    expect(sourceWithAttribution("mermaid", "graph TD; A-->B")).toBe(
      `%% ${LAVIE_ATTRIBUTION}\ngraph TD; A-->B`,
    );
    expect(sourceWithAttribution("code", "print(1)", "python")).toBe(
      `# ${LAVIE_ATTRIBUTION}\nprint(1)`,
    );
    expect(sourceWithAttribution("code", "SELECT 1;", "sql")).toBe(
      `-- ${LAVIE_ATTRIBUTION}\nSELECT 1;`,
    );
    expect(sourceWithAttribution("react", "export default 1")).toBe(
      `// ${LAVIE_ATTRIBUTION}\nexport default 1`,
    );
    expect(sourceWithAttribution("code", "a,b\n1,2\n", "csv")).toBe(
      `a,b\n1,2\n"${LAVIE_ATTRIBUTION}"\n`,
    );
    // JSON stays valid data.
    expect(sourceWithAttribution("code", '{"a":1}', "json")).toBe('{"a":1}');
  });

  it("writes quizzes as Markdown with answers", () => {
    const markdown = quizToMarkdown(quiz);
    expect(markdown).toContain("# Kiểm tra nhanh");
    expect(markdown).toContain("**1. 2 + 2 = ?**");
    expect(markdown).toContain("*Đáp án:* 4");
    expect(markdown).toContain("*Giải thích:* Cộng hai số.");
    expect(markdown).toContain("*Đáp án:* Hà Nội");
    expect(markdown.trimEnd().endsWith(`*${LAVIE_ATTRIBUTION}*`)).toBe(true);
  });

  it("types text blobs as UTF-8", () => {
    expect(textBlob("html", "x").type).toBe("text/html;charset=utf-8");
    expect(textBlob("py", "x").type).toBe("text/plain;charset=utf-8");
  });
});

describe("tables", () => {
  it("reads the first Markdown table as text cells", () => {
    expect(
      firstMarkdownTable(
        "Mở đầu\n\n| x | x² |\n| --- | --- |\n| **-2** | 4 |\n| 2 | 4 |\n",
      ),
    ).toEqual({
      columns: ["x", "x²"],
      rows: [
        ["**-2**", "4"],
        ["2", "4"],
      ],
    });
    expect(firstMarkdownTable("Không có bảng")).toBeNull();
  });

  it("parses quoted CSV and TSV", () => {
    expect(
      parseDelimited(
        'tên,ghi chú\r\n"Lan","giỏi, chăm"\n"An","nói ""hay"""\n\n',
        ",",
      ),
    ).toEqual({
      columns: ["tên", "ghi chú"],
      rows: [
        ["Lan", "giỏi, chăm"],
        ["An", 'nói "hay"'],
      ],
    });
    expect(parseDelimited("a\tb\n1\t2", "\t")).toEqual({
      columns: ["a", "b"],
      rows: [["1", "2"]],
    });
  });
});

describe("Office files", () => {
  it("writes a .docx whose text and footer say Tạo bởi Lavie AI", async () => {
    const blob = await markdownToDocx(
      "Bài học",
      "# Phương trình\n\nGiải **x² = 4**.\n\n- Bước 1\n- Bước 2\n\n| x | y |\n| --- | --- |\n| 1 | 2 |\n\n```py\nprint(2)\n```\n",
    );
    const bytes = await bytesOf(blob);
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const zip = new ZipReader(bytes);
    expect(zip.has("[Content_Types].xml")).toBe(true);
    expect(zip.has("word/document.xml")).toBe(true);
    const footers = zip
      .names()
      .filter((name) => /^word\/footer\d*\.xml$/.test(name));
    expect(footers.length).toBeGreaterThan(0);
    const footerText = await Promise.all(
      footers.map((name) => zipText(zip, name)),
    );
    expect(footerText.some((xml) => xml.includes(LAVIE_ATTRIBUTION))).toBe(
      true,
    );
    const text = await extractOoxmlText(blob, "docx");
    expect(text).toContain("Phương trình");
    expect(text).toContain("Bước 2");
    expect(text).toContain("print(2)");
    expect(text).toContain(LAVIE_ATTRIBUTION);
  });

  it("writes a quiz .docx with answers and the attribution", async () => {
    const text = await extractOoxmlText(await quizToDocx(quiz), "docx");
    expect(text).toContain("Kiểm tra nhanh");
    expect(text).toContain("2 + 2 = ?");
    expect(text).toContain("Hà Nội");
    expect(text).toContain(LAVIE_ATTRIBUTION);
  });

  it("writes a valid .xlsx with a bold header and the attribution row", async () => {
    const blob = await tableToXlsx(
      {
        columns: ["Học sinh", "Điểm"],
        rows: [
          ["Lan", 9.5],
          ["An", null],
        ],
      },
      "Bảng điểm: lớp 9/A",
    );
    const bytes = await bytesOf(blob);
    const zip = new ZipReader(bytes);
    for (const part of [
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/worksheets/sheet1.xml",
      "xl/styles.xml",
    ]) {
      expect(zip.has(part), part).toBe(true);
    }
    const types = await zipText(zip, "[Content_Types].xml");
    expect(types).toContain(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml",
    );
    const workbook = await zipText(zip, "xl/workbook.xml");
    // Sheet names cannot hold : / ? * [ ] \ characters.
    expect(workbook).toContain('name="Bảng điểm  lớp 9 A"');
    const text = await extractOoxmlText(blob, "xlsx");
    expect(text).toContain("Học sinh");
    expect(text).toContain("Lan");
    expect(text).toContain("9.5");
    expect(text).toContain(LAVIE_ATTRIBUTION);
  });
});
