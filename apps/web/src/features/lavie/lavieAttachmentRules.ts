import type { LavieAttachmentKind } from "@tutorhub/api-client";

/**
 * LAVIE-02B: pure attachment rules shared by the composer, the edit form and
 * tests. Every limit mirrors the Core API (`validateIntent`, `finalize`,
 * `bindSources`), so a file the server would refuse is refused here first.
 */

export const MiB = 1024 * 1024;
export const LAVIE_IMAGE_INPUT_LIMIT = 10 * MiB;
export const LAVIE_PDF_LIMIT = 25 * MiB;
export const LAVIE_FILE_LIMIT = 10 * MiB;
export const LAVIE_PDF_PAGE_LIMIT = 50;
export const LAVIE_IMAGE_EDGE = 1600;
export const LAVIE_EXTRACT_LIMIT = 200 * 1024;
export const LAVIE_SCAN_TEXT_MIN = 30;

/** Per question, as enforced by `bindSources`. */
export const LAVIE_TURN_LIMITS = Object.freeze({
  directImages: 4,
  documents: 5,
  images: 8,
  total: 12,
});

/** Where a file goes after the client has read it. */
export type LaviePlan =
  | { reader: "image"; kind: "image" }
  | { reader: "pdf"; kind: "pdf"; mediaType: "application/pdf" }
  | { reader: "docx"; kind: "document"; mediaType: string }
  | { reader: "xlsx"; kind: "spreadsheet"; mediaType: string }
  | { reader: "text"; kind: "code" | "text"; mediaType: string };

export const DOCX_MEDIA_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const XLSX_MEDIA_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Text and code: extension → canonical media type (no parameters). */
const textTypes: Readonly<Record<string, readonly [string, "code" | "text"]>> =
  {
    txt: ["text/plain", "text"],
    md: ["text/markdown", "text"],
    markdown: ["text/markdown", "text"],
    json: ["application/json", "text"],
    // `spreadsheet` is reserved for .xlsx by the server; tables in plain
    // text travel as text.
    csv: ["text/csv", "text"],
    tsv: ["text/tab-separated-values", "text"],
    py: ["text/x-python", "code"],
    js: ["text/javascript", "code"],
    mjs: ["text/javascript", "code"],
    jsx: ["text/javascript", "code"],
    ts: ["text/plain", "code"],
    tsx: ["text/plain", "code"],
    c: ["text/x-c", "code"],
    h: ["text/x-c", "code"],
    cpp: ["text/x-c++", "code"],
    cc: ["text/x-c++", "code"],
    hpp: ["text/x-c++", "code"],
    java: ["text/x-java", "code"],
    cs: ["text/plain", "code"],
    go: ["text/plain", "code"],
    rs: ["text/plain", "code"],
    sql: ["text/x-sql", "code"],
    html: ["text/html", "code"],
    css: ["text/css", "code"],
    sh: ["text/x-shellscript", "code"],
    yaml: ["text/yaml", "code"],
    yml: ["text/yaml", "code"],
  };

const imageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
const imageExtensions = new Set(["png", "jpg", "jpeg", "webp"]);

export function fileExtension(name: string) {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** The `accept` list of the file picker. */
export const LAVIE_ACCEPT = [
  "image/png",
  "image/jpeg",
  "image/webp",
  ".pdf",
  ".docx",
  ".xlsx",
  ...Object.keys(textTypes).map((extension) => `.${extension}`),
].join(",");

/** How a picked, dropped or pasted file is read, or null if unsupported. */
export function planLavieFile(file: Pick<File, "name" | "type">): LaviePlan {
  const extension = fileExtension(file.name);
  // A declared type wins over the name: an SVG called "x.png" is not an image.
  if (
    imageTypes.has(file.type) ||
    (!file.type && imageExtensions.has(extension))
  )
    return { reader: "image", kind: "image" };
  if (file.type.startsWith("image/"))
    throw new LavieAttachmentError("unsupported_media_type");
  if (extension === "pdf" || file.type === "application/pdf")
    return { reader: "pdf", kind: "pdf", mediaType: "application/pdf" };
  if (extension === "docx")
    return { reader: "docx", kind: "document", mediaType: DOCX_MEDIA_TYPE };
  if (extension === "xlsx")
    return { reader: "xlsx", kind: "spreadsheet", mediaType: XLSX_MEDIA_TYPE };
  const text = textTypes[extension];
  if (text) return { reader: "text", kind: text[1], mediaType: text[0] };
  throw new LavieAttachmentError("unsupported_media_type");
}

export function sizeLimitFor(plan: LaviePlan) {
  if (plan.reader === "pdf") return LAVIE_PDF_LIMIT;
  if (plan.reader === "image") return LAVIE_IMAGE_INPUT_LIMIT;
  return LAVIE_FILE_LIMIT;
}

/**
 * Why a file could not be attached. Server codes from `finalize` / intent
 * are kept as they are; the others are decided in the browser.
 */
export type LavieAttachmentErrorCode =
  | "exif_metadata_present"
  | "pdf_active_content"
  | "page_limit_exceeded"
  | "page_count_mismatch"
  | "checksum_mismatch"
  | "unsupported_media_type"
  | "invalid_extracted_text"
  | "image_dimensions_exceeded"
  | "size_limit_exceeded"
  | "quota_exceeded"
  | "storage_unavailable"
  | "uploads_disabled"
  | "version_conflict"
  | "network"
  | "empty_file"
  | "not_utf8"
  | "pdf_encrypted"
  | "archive_invalid"
  | "archive_too_large"
  | "limit_images"
  | "limit_documents"
  | "limit_total_images"
  | "limit_total";

export class LavieAttachmentError extends Error {
  readonly code: LavieAttachmentErrorCode;
  constructor(code: LavieAttachmentErrorCode) {
    super(code);
    this.name = "LavieAttachmentError";
    this.code = code;
  }
}

const serverCodes = new Set<string>([
  "exif_metadata_present",
  "pdf_active_content",
  "page_limit_exceeded",
  "page_count_mismatch",
  "checksum_mismatch",
  "unsupported_media_type",
  "invalid_extracted_text",
  "image_dimensions_exceeded",
  "size_limit_exceeded",
]);

export function isServerAttachmentCode(
  code: string | undefined,
): code is LavieAttachmentErrorCode {
  return code !== undefined && serverCodes.has(code);
}

/** Failures that may pass on a second attempt (network, quota, storage). */
export function isRetryableAttachmentError(code: LavieAttachmentErrorCode) {
  return (
    code === "network" ||
    code === "quota_exceeded" ||
    code === "storage_unavailable" ||
    code === "version_conflict" ||
    code === "checksum_mismatch"
  );
}

export interface LavieTurnCounts {
  directImages: number;
  documents: number;
  images: number;
  total: number;
}

export function countKinds(
  entries: readonly { kind: LavieAttachmentKind; pages?: number }[],
): LavieTurnCounts {
  const counts = { directImages: 0, documents: 0, images: 0, total: 0 };
  for (const entry of entries) {
    const pages = entry.pages ?? 0;
    counts.total += 1 + pages;
    counts.images += pages;
    if (entry.kind === "image" || entry.kind === "pdf_page_image") {
      counts.images += 1;
      if (entry.kind === "image") counts.directImages += 1;
    } else {
      counts.documents += 1;
    }
  }
  return counts;
}

/** Which per-question ceiling one more file of `kind` would break. */
export function limitBreach(
  counts: LavieTurnCounts,
  kind: LavieAttachmentKind,
): LavieAttachmentErrorCode | null {
  if (counts.total + 1 > LAVIE_TURN_LIMITS.total) return "limit_total";
  if (kind === "image") {
    if (counts.directImages + 1 > LAVIE_TURN_LIMITS.directImages)
      return "limit_images";
    if (counts.images + 1 > LAVIE_TURN_LIMITS.images)
      return "limit_total_images";
    return null;
  }
  if (counts.documents + 1 > LAVIE_TURN_LIMITS.documents)
    return "limit_documents";
  return null;
}

/** Scanned PDF pages this question can still take as images. */
export function scanBudget(others: LavieTurnCounts) {
  return Math.max(
    0,
    Math.min(
      8,
      LAVIE_TURN_LIMITS.images - others.images,
      // The PDF itself takes one ID.
      LAVIE_TURN_LIMITS.total - others.total - 1,
    ),
  );
}

const encoder = new TextEncoder();

/** The longest prefix of `text` within `limit` UTF-8 bytes. */
export function utf8Prefix(text: string, limit = LAVIE_EXTRACT_LIMIT) {
  const bytes = encoder.encode(text);
  if (bytes.byteLength <= limit) return text;
  let end = limit;
  while (end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80) end -= 1;
  return new TextDecoder().decode(bytes.subarray(0, end));
}

/** Valid UTF-8 without NUL, as `finalize` requires for text and code. */
export function decodeUtf8Strict(bytes: Uint8Array) {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new LavieAttachmentError("not_utf8");
  }
  if (text.includes("\u0000")) throw new LavieAttachmentError("not_utf8");
  return text;
}

export async function sha256Hex(blob: Blob) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await blob.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * A display name the server accepts: no path separators or control
 * characters, at most 255 characters, the extension kept.
 */
export function safeDisplayName(name: string, fallback = "file") {
  let clean = "";
  for (const character of name.normalize("NFC")) {
    const code = character.codePointAt(0) ?? 0;
    if (character === "/" || character === "\\") clean += "-";
    else if (code < 0x20 || (code >= 0x7f && code < 0xa0)) clean += " ";
    else clean += character;
  }
  clean = clean.replace(/\s+/g, " ").trim() || fallback;
  const characters = Array.from(clean);
  if (characters.length <= 255) return clean;
  const extension = fileExtension(clean);
  const tail = extension ? `.${extension}` : "";
  return characters.slice(0, 255 - tail.length).join("") + tail;
}

/** The name with its extension replaced (normalized images change type). */
export function withExtension(name: string, extension: string) {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  return `${stem}.${extension}`;
}

export const extensionForImage: Readonly<Record<string, string>> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

function startsWith(bytes: Uint8Array, prefix: readonly number[], at = 0) {
  return prefix.every((value, index) => bytes[at + index] === value);
}

function ascii(bytes: Uint8Array, start: number, length: number) {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Finds EXIF/XMP the way `finalize` does (JPEG APP1, PNG eXIf/XMP text,
 * WebP EXIF/XMP chunks or VP8X flags). A re-encoded canvas never carries
 * any; this is the last check before upload.
 */
export function findImageMetadata(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (startsWith(bytes, [0xff, 0xd8])) {
    let at = 2;
    while (at + 4 <= bytes.length && bytes[at] === 0xff) {
      const marker = bytes[at + 1] ?? 0;
      if (marker === 0xda || marker === 0xd9) break;
      const length = view.getUint16(at + 2);
      if (length < 2) break;
      if (marker === 0xe1) {
        const head = ascii(bytes, at + 4, 29);
        if (
          head.startsWith("Exif\u0000\u0000") ||
          head.startsWith("http://ns.adobe.com/xap/") ||
          head.startsWith("http://ns.adobe.com/xmp/")
        )
          return true;
      }
      at += 2 + length;
    }
    return false;
  }
  if (startsWith(bytes, pngSignature)) {
    let at = 8;
    while (at + 8 <= bytes.length) {
      const length = view.getUint32(at);
      const tag = ascii(bytes, at + 4, 4);
      if (tag === "eXIf") return true;
      if (tag === "iTXt" || tag === "tEXt" || tag === "zTXt") {
        const head = ascii(bytes, at + 8, Math.min(length, 22));
        if (
          head.startsWith("XML:com.adobe.xmp\u0000") ||
          head.startsWith("Raw profile type exif")
        )
          return true;
      }
      at += 12 + length;
    }
    return false;
  }
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    let at = 12;
    while (at + 8 <= bytes.length) {
      const tag = ascii(bytes, at, 4);
      const length = view.getUint32(at + 4, true);
      if (tag === "EXIF" || tag === "XMP ") return true;
      if (tag === "VP8X" && ((bytes[at + 8] ?? 0) & 0x0c) !== 0) return true;
      at += 8 + length + (length % 2);
    }
  }
  return false;
}

export function formatBytes(size: number, language: "vi" | "en") {
  const format = (value: number, digits: number) =>
    new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US", {
      maximumFractionDigits: digits,
    }).format(value);
  if (size < 1024) return `${format(size, 0)} B`;
  if (size < MiB) return `${format(size / 1024, 0)} KB`;
  return `${format(size / MiB, 1)} MB`;
}
