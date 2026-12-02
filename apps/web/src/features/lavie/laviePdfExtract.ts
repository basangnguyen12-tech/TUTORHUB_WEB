import {
  AnnotationMode,
  openPdfDocument,
  readPdfPageText,
  type PDFDocumentProxy,
} from "../classroom-tools/pdfRuntime";
import {
  LAVIE_EXTRACT_LIMIT,
  LAVIE_IMAGE_EDGE,
  LAVIE_PDF_PAGE_LIMIT,
  LAVIE_SCAN_TEXT_MIN,
  LavieAttachmentError,
  utf8Prefix,
} from "./lavieAttachmentRules";
import {
  assertNoMetadata,
  encodeCanvas,
  type NormalizedImage,
} from "./lavieImage";

/**
 * LAVIE-02B: lazy chunk (`import("./laviePdfExtract")`), the only Lavie code
 * that reaches `pdfjs-dist`, through the hardened `pdfRuntime` (same-origin
 * worker, no scripting, no XFA, bytes in memory). Text is read page by page,
 * yielding to the main thread so a 50-page PDF never freezes a weak laptop.
 * Pages with almost no text (a photographed or scanned exam) are rendered
 * to images for vision.
 */

export interface PdfScanPage extends NormalizedImage {
  page: number;
}

export interface PdfExtraction {
  pageCount: number;
  text: string;
  scans: PdfScanPage[];
  /** Scanned pages beyond the image budget of this question. */
  skippedScans: number;
}

export interface PdfExtractOptions {
  /** Most pages that may be sent as images (≤ 8, within the turn). */
  scanBudget: number;
  signal?: AbortSignal;
  onProgress?: (page: number, pages: number) => void;
}

const YIELD_EVERY = 2;

function yieldToMain() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}

export function isScannedPage(text: string) {
  return text.replace(/\s+/g, "").length < LAVIE_SCAN_TEXT_MIN;
}

async function renderPage(
  pdf: PDFDocumentProxy,
  number: number,
): Promise<NormalizedImage> {
  const page = await pdf.getPage(number);
  const base = page.getViewport({ scale: 1 });
  const scale = LAVIE_IMAGE_EDGE / Math.max(base.width, base.height);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  try {
    await page.render({
      annotationMode: AnnotationMode.ENABLE,
      background: "rgb(255,255,255)",
      canvas,
      viewport,
    }).promise;
    const encoded = await encodeCanvas(canvas);
    await assertNoMetadata(encoded.blob);
    return { ...encoded, width: canvas.width, height: canvas.height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}

function isPdfHeader(bytes: Uint8Array) {
  return (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export async function extractLaviePdf(
  file: Blob,
  options: PdfExtractOptions,
): Promise<PdfExtraction> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdfHeader(bytes))
    throw new LavieAttachmentError("unsupported_media_type");
  const task = openPdfDocument(bytes);
  const abort = () => void task.destroy();
  options.signal?.addEventListener("abort", abort, { once: true });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await task.promise;
  } catch (error) {
    options.signal?.removeEventListener("abort", abort);
    options.signal?.throwIfAborted();
    if (error instanceof Error && error.name === "PasswordException")
      throw new LavieAttachmentError("pdf_encrypted");
    throw new LavieAttachmentError("unsupported_media_type");
  }
  try {
    const pages = pdf.numPages;
    if (pages > LAVIE_PDF_PAGE_LIMIT)
      throw new LavieAttachmentError("page_limit_exceeded");
    const encoder = new TextEncoder();
    const parts: string[] = [];
    let size = 0;
    const scans: PdfScanPage[] = [];
    let skippedScans = 0;
    for (let number = 1; number <= pages; number += 1) {
      options.signal?.throwIfAborted();
      options.onProgress?.(number, pages);
      const page = await pdf.getPage(number);
      const text = (await readPdfPageText(page)).replace(/[ \t]+/g, " ").trim();
      page.cleanup();
      if (size < LAVIE_EXTRACT_LIMIT) {
        const part = `[Trang ${number}]\n${text}`;
        parts.push(part);
        size += encoder.encode(part).byteLength + 2;
      }
      if (isScannedPage(text)) {
        if (scans.length < options.scanBudget) {
          scans.push({ ...(await renderPage(pdf, number)), page: number });
        } else {
          skippedScans += 1;
        }
      }
      if (number % YIELD_EVERY === 0) await yieldToMain();
    }
    options.signal?.throwIfAborted();
    return {
      pageCount: pages,
      text: utf8Prefix(parts.join("\n\n")),
      scans,
      skippedScans,
    };
  } finally {
    options.signal?.removeEventListener("abort", abort);
    // The loading task owns the document and its worker port.
    void task.destroy();
  }
}
