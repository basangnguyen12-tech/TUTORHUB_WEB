import { describe, expect, it } from "vitest";
import {
  columnIndex,
  extractOoxmlText,
  OOXML_LIMITS,
  readZipDirectory,
} from "./lavieOoxml";

/**
 * Real ZIP archives, deflated with the browser's own CompressionStream, so
 * the reader is tested on the same bytes Word and Excel produce.
 */
interface ZipPart {
  name: string;
  data: string | Uint8Array;
  store?: boolean;
  /** Declared uncompressed size, when a test lies about it. */
  declaredSize?: number;
  encrypted?: boolean;
}

async function deflate(bytes: Uint8Array) {
  const stream = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(new Uint8Array(bytes));
      controller.close();
    },
  }).pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function zip(parts: readonly ZipPart[]) {
  const encoder = new TextEncoder();
  const local: number[] = [];
  const central: number[] = [];
  const u16 = (target: number[], value: number) =>
    target.push(value & 0xff, (value >>> 8) & 0xff);
  const u32 = (target: number[], value: number) =>
    target.push(
      value & 0xff,
      (value >>> 8) & 0xff,
      (value >>> 16) & 0xff,
      (value >>> 24) & 0xff,
    );
  for (const part of parts) {
    const name = encoder.encode(part.name);
    const raw =
      typeof part.data === "string" ? encoder.encode(part.data) : part.data;
    const body = part.store ? raw : await deflate(raw);
    const method = part.store ? 0 : 8;
    const flags = part.encrypted ? 1 : 0;
    const size = part.declaredSize ?? raw.length;
    const offset = local.length;
    u32(local, 0x04034b50);
    u16(local, 20);
    u16(local, flags);
    u16(local, method);
    u32(local, 0); // time + date
    u32(local, 0); // CRC (not checked by the reader)
    u32(local, body.length);
    u32(local, size);
    u16(local, name.length);
    u16(local, 0);
    local.push(...name, ...body);

    u32(central, 0x02014b50);
    u16(central, 20);
    u16(central, 20);
    u16(central, flags);
    u16(central, method);
    u32(central, 0);
    u32(central, 0);
    u32(central, body.length);
    u32(central, size);
    u16(central, name.length);
    u16(central, 0);
    u16(central, 0);
    u16(central, 0);
    u16(central, 0);
    u32(central, 0);
    u32(central, offset);
    central.push(...name);
  }
  const end: number[] = [];
  u32(end, 0x06054b50);
  u16(end, 0);
  u16(end, 0);
  u16(end, parts.length);
  u16(end, parts.length);
  u32(end, central.length);
  u32(end, local.length);
  u16(end, 0);
  return new Blob([new Uint8Array([...local, ...central, ...end])]);
}

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function docx(body: string) {
  return zip([
    { data: "<Types/>", name: "[Content_Types].xml" },
    {
      data: `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>${body}</w:body></w:document>`,
      name: "word/document.xml",
    },
  ]);
}

const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const R =
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function xlsx(sheets: { name: string; rows: string }[], shared: string[]) {
  return zip([
    {
      data: `<workbook ${S} ${R}><sheets>${sheets
        .map(
          (sheet, index) =>
            `<sheet name="${sheet.name}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
        )
        .join("")}</sheets></workbook>`,
      name: "xl/workbook.xml",
    },
    {
      data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map(
          (_, index) =>
            `<Relationship Id="rId${index + 1}" Target="worksheets/sheet${index + 1}.xml"/>`,
        )
        .join("")}</Relationships>`,
      name: "xl/_rels/workbook.xml.rels",
    },
    {
      data: `<sst ${S}>${shared.map((text) => `<si><t>${text}</t></si>`).join("")}</sst>`,
      name: "xl/sharedStrings.xml",
    },
    ...sheets.map((sheet, index) => ({
      data: `<worksheet ${S}><sheetData>${sheet.rows}</sheetData></worksheet>`,
      name: `xl/worksheets/sheet${index + 1}.xml`,
    })),
  ]);
}

describe("extractOoxmlText (.docx)", () => {
  it("reads paragraphs, tabs, breaks and tables, skipping deleted text", async () => {
    const file = await docx(
      '<w:p><w:r><w:t>Bài 1:</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">Giải phương trình </w:t></w:r><w:del><w:r><w:delText>cũ</w:delText></w:r></w:del><w:r><w:t>x² − 5x + 6 = 0</w:t></w:r></w:p>' +
        "<w:p><w:r><w:t>Dòng 1</w:t><w:br/><w:t>Dòng 2</w:t></w:r></w:p>" +
        "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>x</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>y|z</w:t></w:r></w:p></w:tc></w:tr></w:tbl>" +
        "<w:sdt><w:sdtContent><w:p><w:r><w:t>Trong khung</w:t></w:r></w:p></w:sdtContent></w:sdt>",
    );
    const text = await extractOoxmlText(file, "docx");
    expect(text).toContain("Bài 1:\tGiải phương trình x² − 5x + 6 = 0");
    expect(text).not.toContain("cũ");
    expect(text).toContain("Dòng 1\nDòng 2");
    expect(text).toContain("| x | y\\|z |");
    expect(text).toContain("Trong khung");
  });

  it("keeps the text within 200 KiB, on a character boundary", async () => {
    const paragraph = `<w:p><w:r><w:t>${"ữ".repeat(4_000)}</w:t></w:r></w:p>`;
    const file = await docx(paragraph.repeat(30));
    const text = await extractOoxmlText(file, "docx");
    const size = new TextEncoder().encode(text).byteLength;
    expect(size).toBeLessThanOrEqual(200 * 1024);
    expect(size).toBeGreaterThan(190 * 1024);
    expect(text.endsWith("ữ")).toBe(true);
  });

  it("refuses an empty document", async () => {
    await expect(
      extractOoxmlText(await docx("<w:p/>"), "docx"),
    ).rejects.toMatchObject({ code: "invalid_extracted_text" });
  });
});

describe("extractOoxmlText (.xlsx)", () => {
  it("reads every sheet, shared strings, inline strings and booleans", async () => {
    const file = await xlsx(
      [
        {
          name: "Điểm",
          rows:
            '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>' +
            '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>9.5</v></c></row>' +
            '<row r="3"><c r="A3" t="inlineStr"><is><t>Đạt</t></is></c><c r="B3" t="b"><v>1</v></c></row>',
        },
        { name: "Ghi chú", rows: '<row r="1"><c r="A1"><v>42</v></c></row>' },
      ],
      ["Họ tên", "Lớp", "An"],
    );
    const text = await extractOoxmlText(file, "xlsx");
    expect(text).toBe(
      "## Điểm\nHọ tên\tLớp\nAn\t\t9.5\nĐạt\tTRUE\n\n## Ghi chú\n42",
    );
  });

  it("maps A1 references to columns", () => {
    expect(columnIndex("A1")).toBe(0);
    expect(columnIndex("Z9")).toBe(25);
    expect(columnIndex("AA3")).toBe(26);
    expect(columnIndex("BC12")).toBe(54);
  });
});

describe("zip guards", () => {
  it("refuses files that are not ZIP archives or are damaged", async () => {
    await expect(
      extractOoxmlText(new Blob(["%PDF-1.7"]), "docx"),
    ).rejects.toMatchObject({ code: "archive_invalid" });
    const good = new Uint8Array(await (await docx("<w:p/>")).arrayBuffer());
    const cut = good.slice(0, good.length - 30);
    await expect(
      extractOoxmlText(new Blob([cut]), "docx"),
    ).rejects.toMatchObject({
      code: "archive_invalid",
    });
  });

  it("refuses XML with a DOCTYPE (entity expansion)", async () => {
    const file = await zip([
      {
        data: `<!DOCTYPE x [<!ENTITY a "aaaa">]><w:document ${W}><w:body><w:p><w:r><w:t>&a;</w:t></w:r></w:p></w:body></w:document>`,
        name: "word/document.xml",
      },
    ]);
    await expect(extractOoxmlText(file, "docx")).rejects.toMatchObject({
      code: "archive_invalid",
    });
  });

  it("refuses encrypted entries", async () => {
    const file = await zip([
      { data: "<w:document/>", encrypted: true, name: "word/document.xml" },
    ]);
    await expect(extractOoxmlText(file, "docx")).rejects.toMatchObject({
      code: "archive_invalid",
    });
  });

  it("refuses more than 256 entries", async () => {
    const parts = Array.from(
      { length: OOXML_LIMITS.entries + 1 },
      (_, index) => ({
        data: "",
        name: `x/${index}.xml`,
        store: true,
      }),
    );
    const bytes = new Uint8Array(await (await zip(parts)).arrayBuffer());
    expect(() => readZipDirectory(bytes)).toThrow(
      expect.objectContaining({ code: "archive_too_large" }),
    );
  });

  it("stops inflating past 16 MiB, even when the size is understated", async () => {
    const bomb = new Uint8Array(OOXML_LIMITS.inflatedBytes + 1024);
    const file = await zip([
      { data: bomb, declaredSize: 100, name: "word/document.xml" },
    ]);
    await expect(extractOoxmlText(file, "docx")).rejects.toMatchObject({
      code: "archive_too_large",
    });
    const declared = await zip([
      {
        data: "<w:document/>",
        declaredSize: OOXML_LIMITS.inflatedBytes + 1,
        name: "word/document.xml",
      },
    ]);
    await expect(extractOoxmlText(declared, "docx")).rejects.toMatchObject({
      code: "archive_too_large",
    });
  });
});
