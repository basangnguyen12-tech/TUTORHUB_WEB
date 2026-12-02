import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * pdfjs is replaced by a fake document: these tests cover what Lavie does
 * with the pages (text, page budget, scanned pages), not pdfjs itself.
 */
const runtime = vi.hoisted(() => ({
  pages: [] as string[],
  openError: null as Error | null,
  destroyed: 0,
  rendered: [] as number[],
}));

vi.mock("../classroom-tools/pdfRuntime", () => ({
  AnnotationMode: { ENABLE: 1 },
  openPdfDocument: () => ({
    destroy: () => {
      runtime.destroyed += 1;
      return Promise.resolve();
    },
    promise: runtime.openError
      ? Promise.reject(runtime.openError)
      : Promise.resolve({
          getPage: (number: number) =>
            Promise.resolve({
              cleanup: () => undefined,
              getViewport: ({ scale }: { scale: number }) => ({
                height: 842 * scale,
                width: 595 * scale,
              }),
              number,
              render: () => {
                runtime.rendered.push(number);
                return { promise: Promise.resolve() };
              },
            }),
          numPages: runtime.pages.length,
        }),
  }),
  readPdfPageText: (page: { number: number }) =>
    Promise.resolve(runtime.pages[page.number - 1] ?? ""),
}));

vi.mock("./lavieImage", () => ({
  assertNoMetadata: () => Promise.resolve(),
  encodeCanvas: () =>
    Promise.resolve({
      blob: new Blob(["page"], { type: "image/webp" }),
      mediaType: "image/webp",
    }),
}));

const { extractLaviePdf, isScannedPage } = await import("./laviePdfExtract");

const PDF = new Blob(["%PDF-1.7\n%fake"], { type: "application/pdf" });
const PARAGRAPH =
  "Bài 1. Cho tam giác ABC vuông tại A, đường cao AH. Chứng minh rằng AB² = BH·BC.";

beforeEach(() => {
  runtime.pages = [];
  runtime.openError = null;
  runtime.destroyed = 0;
  runtime.rendered = [];
});

describe("extractLaviePdf", () => {
  it("reads the text of each page, marked with its page number", async () => {
    runtime.pages = [PARAGRAPH, `Bài 2. ${PARAGRAPH}`];
    const progress: number[] = [];
    const result = await extractLaviePdf(PDF, {
      onProgress: (page) => progress.push(page),
      scanBudget: 8,
    });
    expect(result.pageCount).toBe(2);
    expect(result.text).toContain("[Trang 1]\nBài 1.");
    expect(result.text).toContain("[Trang 2]\nBài 2.");
    expect(result.scans).toHaveLength(0);
    expect(progress).toEqual([1, 2]);
    expect(runtime.destroyed).toBe(1);
  });

  it("renders scanned pages as images, up to the question's budget", async () => {
    runtime.pages = [PARAGRAPH, "", "  ", PARAGRAPH, "12", ""];
    const result = await extractLaviePdf(PDF, { scanBudget: 2 });
    expect(result.scans.map((scan) => scan.page)).toEqual([2, 3]);
    expect(result.skippedScans).toBe(2);
    expect(runtime.rendered).toEqual([2, 3]);
    // Rendered at a 1600 px long edge.
    expect(result.scans[0]).toMatchObject({
      height: 1600,
      mediaType: "image/webp",
    });
  });

  it("never sends more than 8 page images", async () => {
    runtime.pages = Array.from({ length: 12 }, () => "");
    const result = await extractLaviePdf(PDF, { scanBudget: 8 });
    expect(result.scans).toHaveLength(8);
    expect(result.skippedScans).toBe(4);
  });

  it("refuses more than 50 pages", async () => {
    runtime.pages = Array.from({ length: 51 }, () => PARAGRAPH);
    await expect(extractLaviePdf(PDF, { scanBudget: 8 })).rejects.toMatchObject(
      {
        code: "page_limit_exceeded",
      },
    );
    expect(runtime.destroyed).toBe(1);
  });

  it("keeps the text within 200 KiB of UTF-8", async () => {
    runtime.pages = Array.from({ length: 50 }, () => "ữ".repeat(2_000));
    const result = await extractLaviePdf(PDF, { scanBudget: 0 });
    expect(
      new TextEncoder().encode(result.text).byteLength,
    ).toBeLessThanOrEqual(200 * 1024);
  });

  it("refuses files that are not PDFs and password-protected PDFs", async () => {
    await expect(
      extractLaviePdf(new Blob(["<html>"]), { scanBudget: 8 }),
    ).rejects.toMatchObject({ code: "unsupported_media_type" });
    const locked = new Error("password");
    locked.name = "PasswordException";
    runtime.openError = locked;
    await expect(extractLaviePdf(PDF, { scanBudget: 8 })).rejects.toMatchObject(
      {
        code: "pdf_encrypted",
      },
    );
  });

  it("stops when the file is removed while reading", async () => {
    runtime.pages = [PARAGRAPH, PARAGRAPH, PARAGRAPH];
    const controller = new AbortController();
    const reading = extractLaviePdf(PDF, {
      onProgress: (page) => {
        if (page === 2) controller.abort();
      },
      scanBudget: 8,
      signal: controller.signal,
    });
    await expect(reading).rejects.toThrow();
  });
});

describe("isScannedPage", () => {
  it("treats a page with almost no text as scanned", () => {
    expect(isScannedPage("")).toBe(true);
    expect(isScannedPage(" 1 2 \n 3 ")).toBe(true);
    expect(isScannedPage(PARAGRAPH)).toBe(false);
  });
});
