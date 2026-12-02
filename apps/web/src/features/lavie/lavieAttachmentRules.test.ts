import { describe, expect, it } from "vitest";
import {
  countKinds,
  decodeUtf8Strict,
  DOCX_MEDIA_TYPE,
  findImageMetadata,
  formatBytes,
  LavieAttachmentError,
  limitBreach,
  planLavieFile,
  safeDisplayName,
  scanBudget,
  sha256Hex,
  utf8Prefix,
  withExtension,
  XLSX_MEDIA_TYPE,
} from "./lavieAttachmentRules";

function bytes(...parts: (number[] | string)[]) {
  const out: number[] = [];
  for (const part of parts) {
    if (typeof part === "string") {
      for (const character of part) out.push(character.charCodeAt(0));
    } else out.push(...part);
  }
  return new Uint8Array(out);
}

function u32be(value: number) {
  return [
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ];
}

function u32le(value: number) {
  return u32be(value).reverse();
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function pngChunk(tag: string, data: string) {
  return [...u32be(data.length), ...bytes(tag, data), 0, 0, 0, 0];
}

function errorCode(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (error instanceof LavieAttachmentError) return error.code;
    throw error;
  }
  return null;
}

describe("planLavieFile", () => {
  it("reads images, PDFs, Word, Excel, text and code", () => {
    expect(planLavieFile({ name: "de.jpg", type: "image/jpeg" })).toEqual({
      kind: "image",
      reader: "image",
    });
    expect(planLavieFile({ name: "de.HEIC.png", type: "" }).reader).toBe(
      "image",
    );
    expect(planLavieFile({ name: "bai.pdf", type: "" })).toMatchObject({
      kind: "pdf",
      mediaType: "application/pdf",
    });
    expect(planLavieFile({ name: "bai.docx", type: "" })).toMatchObject({
      kind: "document",
      mediaType: DOCX_MEDIA_TYPE,
    });
    expect(planLavieFile({ name: "diem.xlsx", type: "" })).toMatchObject({
      kind: "spreadsheet",
      mediaType: XLSX_MEDIA_TYPE,
    });
    expect(planLavieFile({ name: "diem.csv", type: "text/csv" })).toMatchObject(
      { kind: "text", mediaType: "text/csv" },
    );
    expect(planLavieFile({ name: "main.py", type: "" })).toMatchObject({
      kind: "code",
      mediaType: "text/x-python",
    });
  });

  it("never trusts a name over a declared non-raster image type", () => {
    expect(
      errorCode(() => planLavieFile({ name: "x.png", type: "image/svg+xml" })),
    ).toBe("unsupported_media_type");
    expect(
      errorCode(() => planLavieFile({ name: "x.heic", type: "image/heic" })),
    ).toBe("unsupported_media_type");
    expect(
      errorCode(() => planLavieFile({ name: "setup.exe", type: "" })),
    ).toBe("unsupported_media_type");
    expect(errorCode(() => planLavieFile({ name: "old.doc", type: "" }))).toBe(
      "unsupported_media_type",
    );
  });
});

describe("question limits", () => {
  it("counts scanned PDF pages as images and IDs", () => {
    expect(
      countKinds([
        { kind: "image" },
        { kind: "pdf", pages: 3 },
        { kind: "code" },
      ]),
    ).toEqual({ directImages: 1, documents: 2, images: 4, total: 6 });
  });

  it("allows 4 direct images, 5 documents, 8 images and 12 IDs", () => {
    const images = countKinds(
      Array.from({ length: 4 }, () => ({ kind: "image" as const })),
    );
    expect(limitBreach(images, "image")).toBe("limit_images");
    expect(limitBreach(images, "pdf")).toBeNull();

    const documents = countKinds(
      Array.from({ length: 5 }, () => ({ kind: "text" as const })),
    );
    expect(limitBreach(documents, "document")).toBe("limit_documents");
    expect(limitBreach(documents, "image")).toBeNull();

    const scans = countKinds([{ kind: "pdf", pages: 8 }]);
    expect(limitBreach(scans, "image")).toBe("limit_total_images");

    const full = countKinds([
      { kind: "pdf", pages: 6 },
      { kind: "text" },
      { kind: "text" },
      { kind: "text" },
    ]);
    expect(full.total).toBe(10);
    expect(limitBreach({ ...full, total: 12 }, "text")).toBe("limit_total");
  });

  it("budgets scanned pages within the 8-image and 12-ID ceilings", () => {
    expect(scanBudget(countKinds([]))).toBe(8);
    expect(scanBudget(countKinds([{ kind: "image" }, { kind: "image" }]))).toBe(
      6,
    );
    expect(
      scanBudget(
        countKinds(
          Array.from({ length: 9 }, () => ({ kind: "text" as const })),
        ),
      ),
    ).toBe(2);
    expect(scanBudget(countKinds([{ kind: "pdf", pages: 8 }]))).toBe(0);
  });
});

describe("text helpers", () => {
  it("cuts UTF-8 on a character boundary", () => {
    const text = "ăn ".repeat(10); // "ă" is two bytes
    const prefix = utf8Prefix(text, 7);
    expect(new TextEncoder().encode(prefix).byteLength).toBeLessThanOrEqual(7);
    expect(prefix).toBe("ăn ăn");
    expect(utf8Prefix("ngắn", 100)).toBe("ngắn");
    // A 4-byte emoji never splits in half.
    expect(utf8Prefix("a😀b", 3)).toBe("a");
  });

  it("accepts strict UTF-8 only, without NUL", () => {
    expect(decodeUtf8Strict(new TextEncoder().encode("Xin chào"))).toBe(
      "Xin chào",
    );
    expect(
      errorCode(() => decodeUtf8Strict(new Uint8Array([0xc3, 0x28]))),
    ).toBe("not_utf8");
    expect(
      errorCode(() => decodeUtf8Strict(new Uint8Array([0x41, 0x00]))),
    ).toBe("not_utf8");
  });

  it("hashes with SHA-256 in lowercase hex", async () => {
    await expect(sha256Hex(new Blob(["abc"]))).resolves.toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("keeps display names safe for the server", () => {
    expect(safeDisplayName("../bài\u0007 tập.pdf")).toBe("..-bài tập.pdf");
    expect(safeDisplayName("   ")).toBe("file");
    const long = `${"a".repeat(300)}.docx`;
    const safe = safeDisplayName(long);
    expect(Array.from(safe)).toHaveLength(255);
    expect(safe.endsWith(".docx")).toBe(true);
    expect(withExtension("anh.HEIC.jpg", "webp")).toBe("anh.HEIC.webp");
  });

  it("formats sizes in the reader's language", () => {
    expect(formatBytes(512, "en")).toBe("512 B");
    expect(formatBytes(2048, "en")).toBe("2 KB");
    expect(formatBytes(1.5 * 1024 * 1024, "vi")).toBe("1,5 MB");
  });
});

describe("findImageMetadata", () => {
  it("finds EXIF and XMP in JPEG APP1", () => {
    const exif = bytes(
      [0xff, 0xd8, 0xff, 0xe1, 0x00, 0x10],
      "Exif",
      [0, 0],
      "........",
      [0xff, 0xd9],
    );
    expect(findImageMetadata(exif)).toBe(true);
    const xmp = bytes(
      [0xff, 0xd8, 0xff, 0xe1, 0x00, 0x22],
      "http://ns.adobe.com/xap/1.0/",
      [0, 0, 0, 0],
      [0xff, 0xd9],
    );
    expect(findImageMetadata(xmp)).toBe(true);
    const clean = bytes([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xda,
    ]);
    expect(findImageMetadata(clean)).toBe(false);
  });

  it("finds eXIf and XMP text chunks in PNG", () => {
    expect(findImageMetadata(bytes(PNG, pngChunk("eXIf", "MM")))).toBe(true);
    expect(
      findImageMetadata(
        bytes(PNG, pngChunk("iTXt", "XML:com.adobe.xmp\u0000xx")),
      ),
    ).toBe(true);
    expect(
      findImageMetadata(
        bytes(PNG, pngChunk("tEXt", "Comment\u0000hi"), pngChunk("IEND", "")),
      ),
    ).toBe(false);
  });

  it("finds EXIF chunks and VP8X flags in WebP", () => {
    const webp = (...chunks: number[][]) => {
      const body = chunks.flat();
      return bytes("RIFF", u32le(4 + body.length), "WEBP", body);
    };
    expect(findImageMetadata(webp([...bytes("EXIF"), ...u32le(2), 1, 2]))).toBe(
      true,
    );
    expect(
      findImageMetadata(
        webp([...bytes("VP8X"), ...u32le(10), 0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      ),
    ).toBe(true);
    expect(findImageMetadata(webp([...bytes("VP8 "), ...u32le(2), 0, 0]))).toBe(
      false,
    );
  });
});
