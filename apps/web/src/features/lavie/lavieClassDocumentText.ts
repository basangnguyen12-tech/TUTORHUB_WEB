import { APIRequestError } from "@tutorhub/api-client";
import {
  fetchRoomDocumentBytes,
  RoomDocumentBytesError,
} from "../../app/roomDocuments";
import {
  openPdfDocument,
  readPdfPageText,
  type PDFDocumentProxy,
} from "../classroom-tools/pdfRuntime";
import { issueLavieClassDocumentCapability } from "./lavieClassQueries";
import {
  cleanPageText,
  LAVIE_MAX_PAGE_NUMBER,
  LavieClassDocumentError,
  type LaviePageText,
  type LavieReadProgress,
} from "./lavieClassModel";

/**
 * LAVIE-04B (lazy chunk, `import("./lavieClassDocumentText")`): reads the
 * text of a class PDF page by page in this browser. The server issues a
 * short-lived, version-bound view capability (CSRF-serialized); the bytes
 * are fetched into memory only (no cookies, no referrer, no HTTP cache,
 * SHA-256 checked) and handed to the hardened `pdfRuntime` (no scripting,
 * no XFA). Pages are read with a yield to the main thread every two pages,
 * so a long PDF never freezes a weak laptop. Nothing is stored.
 */

const YIELD_EVERY = 2;

function yieldToMain() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, 0));
}

function readFailure(error: unknown, signal?: AbortSignal): unknown {
  if (signal?.aborted) return error;
  if (error instanceof LavieClassDocumentError) return error;
  if (error instanceof RoomDocumentBytesError) {
    return new LavieClassDocumentError(
      error.code === "tooLarge"
        ? "tooLarge"
        : error.code === "integrity"
          ? "integrity"
          : "network",
    );
  }
  if (error instanceof APIRequestError) {
    return new LavieClassDocumentError(
      [401, 403, 404].includes(error.status) ? "forbidden" : "error",
    );
  }
  return new LavieClassDocumentError("error");
}

export interface LavieClassDocumentRead {
  versionID: string;
  pageCount: number;
  pages: LaviePageText[];
}

export async function readLavieClassDocumentPages({
  classID,
  fileID,
  onProgress,
  pageBytes,
  signal,
  tenantID,
}: {
  tenantID: string;
  classID: string;
  fileID: string;
  /** Most UTF-8 bytes kept per page. */
  pageBytes: number;
  signal?: AbortSignal;
  onProgress?: (progress: LavieReadProgress) => void;
}): Promise<LavieClassDocumentRead> {
  let bytes: Uint8Array;
  let versionID: string;
  try {
    const capability = await issueLavieClassDocumentCapability(
      tenantID,
      classID,
      fileID,
      signal,
    );
    signal?.throwIfAborted();
    if (capability.media_type !== "application/pdf")
      throw new LavieClassDocumentError("parse");
    versionID = capability.version_id;
    onProgress?.({ phase: "download", done: 0, total: 100 });
    bytes = await fetchRoomDocumentBytes(capability, {
      // Reading text may take a whole PDF up to the 50 MiB upload limit.
      forStudyExport: true,
      onProgress: (percent) =>
        onProgress?.({ phase: "download", done: percent, total: 100 }),
      signal,
    });
  } catch (error) {
    throw readFailure(error, signal);
  }
  signal?.throwIfAborted();
  const task = openPdfDocument(bytes);
  const abort = () => void task.destroy();
  signal?.addEventListener("abort", abort, { once: true });
  let pdf: PDFDocumentProxy;
  try {
    pdf = await task.promise;
  } catch {
    signal?.removeEventListener("abort", abort);
    signal?.throwIfAborted();
    // Encrypted or damaged: the class file cannot be read here.
    throw new LavieClassDocumentError("parse");
  }
  try {
    const pageCount = pdf.numPages;
    // Lavie never uses pages past 300; they are not read at all.
    const readable = Math.min(pageCount, LAVIE_MAX_PAGE_NUMBER);
    const pages: LaviePageText[] = [];
    for (let number = 1; number <= readable; number += 1) {
      signal?.throwIfAborted();
      onProgress?.({ phase: "read", done: number - 1, total: readable });
      const page = await pdf.getPage(number);
      const text = cleanPageText(await readPdfPageText(page), pageBytes);
      page.cleanup();
      pages.push({ page_number: number, text });
      if (number % YIELD_EVERY === 0) await yieldToMain();
    }
    signal?.throwIfAborted();
    onProgress?.({ phase: "read", done: readable, total: readable });
    return { pageCount, pages, versionID };
  } finally {
    signal?.removeEventListener("abort", abort);
    // The loading task owns the document and its worker port.
    void task.destroy();
  }
}
