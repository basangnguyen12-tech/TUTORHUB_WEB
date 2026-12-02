import {
  APIRequestError,
  createLavieAttachmentIntent,
  finalizeLavieAttachment,
  uploadLavieAttachmentBytes,
  type LavieAttachment,
  type LavieAttachmentIntent,
  type LavieAttachmentKind,
} from "@tutorhub/api-client";
import {
  decodeUtf8Strict,
  extensionForImage,
  isServerAttachmentCode,
  LavieAttachmentError,
  safeDisplayName,
  sha256Hex,
  sizeLimitFor,
  utf8Prefix,
  withExtension,
  type LavieAttachmentErrorCode,
  type LaviePlan,
} from "./lavieAttachmentRules";
import { normalizeLavieImage, type ImageCodec } from "./lavieImage";
import { lavieBaseUrl, withLavieWrite } from "./lavieQueries";

/**
 * LAVIE-02B: reads a file in the browser (lazy PDF/OOXML readers), then
 * intent → PUT → finalize through the 02A SDK. A retry keeps the prepared
 * bytes and the same `client_attachment_id`, so the intent is idempotent.
 */

export interface PreparedPart {
  clientID: string;
  blob: Blob;
  kind: LavieAttachmentKind;
  mediaType: string;
  displayName: string;
  extractedText?: string;
  pageCount?: number;
  pageNumber?: number;
}

export interface PreparedFile {
  main: PreparedPart;
  /** Scanned PDF pages, uploaded after the PDF they belong to. */
  pages: PreparedPart[];
  pageCount?: number;
  skippedScans: number;
  /** A blob the browser may show in an <img> (normalized images only). */
  preview?: Blob;
}

export type LaviePrepareProgress =
  { phase: "reading" } | { phase: "pages"; page: number; pages: number };

export interface PrepareOptions {
  scanBudget: number;
  signal?: AbortSignal;
  onProgress?: (progress: LaviePrepareProgress) => void;
  codec?: ImageCodec;
}

function abortable(signal?: AbortSignal) {
  signal?.throwIfAborted();
}

export async function prepareLavieFile(
  file: File,
  plan: LaviePlan,
  options: PrepareOptions,
): Promise<PreparedFile> {
  if (file.size === 0) throw new LavieAttachmentError("empty_file");
  if (file.size > sizeLimitFor(plan))
    throw new LavieAttachmentError("size_limit_exceeded");
  options.onProgress?.({ phase: "reading" });
  const name = safeDisplayName(file.name);
  const clientID = crypto.randomUUID();
  switch (plan.reader) {
    case "image": {
      const image = await normalizeLavieImage(file, {
        codec: options.codec,
        signal: options.signal,
      });
      return {
        main: {
          clientID,
          blob: image.blob,
          kind: "image",
          mediaType: image.mediaType,
          displayName: safeDisplayName(
            withExtension(name, extensionForImage[image.mediaType] ?? "png"),
          ),
        },
        pages: [],
        skippedScans: 0,
        preview: image.blob,
      };
    }
    case "pdf": {
      const { extractLaviePdf } = await import("./laviePdfExtract");
      abortable(options.signal);
      const pdf = await extractLaviePdf(file, {
        scanBudget: options.scanBudget,
        signal: options.signal,
        onProgress: (page, pages) =>
          options.onProgress?.({ phase: "pages", page, pages }),
      });
      const stem = withExtension(name, "").replace(/\.$/, "");
      return {
        main: {
          clientID,
          blob: file,
          kind: "pdf",
          mediaType: plan.mediaType,
          displayName: name,
          extractedText: pdf.text,
          pageCount: pdf.pageCount,
        },
        pages: pdf.scans.map((scan) => ({
          clientID: crypto.randomUUID(),
          blob: scan.blob,
          kind: "pdf_page_image",
          mediaType: scan.mediaType,
          displayName: safeDisplayName(
            `${stem}-p${scan.page}.${extensionForImage[scan.mediaType] ?? "png"}`,
          ),
          pageNumber: scan.page,
        })),
        pageCount: pdf.pageCount,
        skippedScans: pdf.skippedScans,
      };
    }
    case "docx":
    case "xlsx": {
      const { extractOoxmlText } = await import("./lavieOoxml");
      abortable(options.signal);
      const text = await extractOoxmlText(file, plan.reader, options.signal);
      return {
        main: {
          clientID,
          blob: file,
          kind: plan.kind,
          mediaType: plan.mediaType,
          displayName: name,
          extractedText: text,
        },
        pages: [],
        skippedScans: 0,
      };
    }
    case "text": {
      const text = decodeUtf8Strict(new Uint8Array(await file.arrayBuffer()));
      // The server checks the bytes it receives; send them with the exact
      // media type of the table, so a .csv is never mislabelled.
      return {
        main: {
          clientID,
          blob: new Blob([file], { type: plan.mediaType }),
          kind: plan.kind,
          mediaType: plan.mediaType,
          displayName: name,
          extractedText: utf8Prefix(text),
        },
        pages: [],
        skippedScans: 0,
      };
    }
  }
}

/** Maps SDK and network failures to a chip message. */
export function attachmentFailure(error: unknown): LavieAttachmentErrorCode {
  if (error instanceof LavieAttachmentError) return error.code;
  if (!(error instanceof APIRequestError)) return "network";
  const code = error.problem?.code;
  if (isServerAttachmentCode(code)) return code;
  switch (error.status) {
    case 403:
      return "uploads_disabled";
    case 409:
      return "version_conflict";
    case 422:
      return "unsupported_media_type";
    case 429:
      return "quota_exceeded";
    case 503:
      return "storage_unavailable";
    default:
      return "network";
  }
}

function isAbort(error: unknown, signal?: AbortSignal) {
  return (
    signal?.aborted === true ||
    (error instanceof DOMException && error.name === "AbortError")
  );
}

/** A CSRF write; a 403 is retried once with a fresh token. */
async function write<T>(run: (csrfToken: string) => Promise<T>): Promise<T> {
  try {
    return await withLavieWrite(run);
  } catch (error) {
    if (error instanceof APIRequestError && error.status === 403)
      return withLavieWrite(run);
    throw error;
  }
}

function isInlineCapability(url: string) {
  const base = new URL(lavieBaseUrl(), window.location.href);
  return new URL(url, base).origin === base.origin;
}

export interface UploadOptions {
  signal?: AbortSignal;
  parentID?: string;
}

/** intent → PUT → finalize for one prepared part. */
export async function uploadLaviePart(
  tenantID: string,
  part: PreparedPart,
  options: UploadOptions = {},
): Promise<LavieAttachment> {
  const request = { baseUrl: lavieBaseUrl(), signal: options.signal };
  try {
    const checksum = await sha256Hex(part.blob);
    options.signal?.throwIfAborted();
    const intent: LavieAttachmentIntent = await write((csrfToken) =>
      createLavieAttachmentIntent(
        tenantID,
        {
          checksum_sha256: checksum,
          client_attachment_id: part.clientID,
          declared_media_type: part.mediaType,
          display_name: part.displayName,
          expected_size_bytes: part.blob.size,
          kind: part.kind,
          ...(options.parentID
            ? {
                parent_attachment_id: options.parentID,
                page_number: part.pageNumber,
              }
            : {}),
        },
        csrfToken,
        request,
      ),
    );
    const status = intent.attachment.status;
    if (status === "ready" || status === "attached") return intent.attachment;
    if (status !== "pending")
      throw new LavieAttachmentError("version_conflict");
    const put = (csrfToken: string) =>
      uploadLavieAttachmentBytes(
        tenantID,
        intent,
        part.blob,
        csrfToken,
        request,
      );
    // Same-origin (development) uploads carry CSRF; a signed B2 URL does not.
    const versionID = isInlineCapability(intent.upload.url)
      ? await write(put)
      : await put("-");
    return await write((csrfToken) =>
      finalizeLavieAttachment(
        tenantID,
        intent.attachment.id,
        {
          expected_version: intent.attachment.version,
          ...(versionID ? { storage_version_id: versionID } : {}),
          ...(part.extractedText !== undefined
            ? { extracted_text: part.extractedText }
            : {}),
          ...(part.pageCount !== undefined
            ? { page_count: part.pageCount }
            : {}),
        },
        csrfToken,
        request,
      ),
    );
  } catch (error) {
    if (isAbort(error, options.signal)) throw error;
    throw new LavieAttachmentError(attachmentFailure(error));
  }
}

export interface UploadedFile {
  attachment: LavieAttachment;
  pages: LavieAttachment[];
}

export async function uploadLavieFile(
  tenantID: string,
  prepared: PreparedFile,
  done: Partial<UploadedFile>,
  options: {
    signal?: AbortSignal;
    onUploaded?: (result: UploadedFile) => void;
  },
): Promise<UploadedFile> {
  const attachment =
    done.attachment ??
    (await uploadLaviePart(tenantID, prepared.main, {
      signal: options.signal,
    }));
  const pages = [...(done.pages ?? [])];
  options.onUploaded?.({ attachment, pages: [...pages] });
  for (const part of prepared.pages.slice(pages.length)) {
    pages.push(
      await uploadLaviePart(tenantID, part, {
        parentID: attachment.id,
        signal: options.signal,
      }),
    );
    options.onUploaded?.({ attachment, pages: [...pages] });
  }
  return { attachment, pages };
}
