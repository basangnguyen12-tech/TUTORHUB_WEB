import {
  LAVIE_EXTRACT_LIMIT,
  LavieAttachmentError,
  utf8Prefix,
} from "./lavieAttachmentRules";

/**
 * LAVIE-02B (`lavieOoxml`): lazy chunk that reads the text of .docx and .xlsx
 * files with web platform APIs only — a ZIP central-directory reader,
 * `DecompressionStream("deflate-raw")` and `DOMParser`. No npm `xlsx`.
 *
 * Zip-bomb and parser guards: at most 256 entries, no ZIP64, no encrypted
 * entries, only the parts that hold text are inflated, inflated bytes are
 * counted as they arrive (16 MiB in total), XML with a DOCTYPE is refused.
 */

export const OOXML_LIMITS = Object.freeze({
  entries: 256,
  inflatedBytes: 16 * 1024 * 1024,
  sheets: 32,
});

interface ZipEntry {
  name: string;
  method: number;
  flags: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;

function invalid(): never {
  throw new LavieAttachmentError("archive_invalid");
}

export function readZipDirectory(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const floor = Math.max(0, bytes.length - 22 - 0xffff);
  let end = -1;
  for (let at = bytes.length - 22; at >= floor; at -= 1) {
    if (view.getUint32(at, true) === EOCD) {
      end = at;
      break;
    }
  }
  if (end < 0) invalid();
  const count = view.getUint16(end + 10, true);
  const directorySize = view.getUint32(end + 12, true);
  const directoryOffset = view.getUint32(end + 16, true);
  if (count === 0xffff || directoryOffset === 0xffffffff) invalid();
  if (count > OOXML_LIMITS.entries)
    throw new LavieAttachmentError("archive_too_large");
  if (directoryOffset + directorySize > end) invalid();
  const decoder = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  let at = directoryOffset;
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > end || view.getUint32(at, true) !== CENTRAL) invalid();
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const compressedSize = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const localOffset = view.getUint32(at + 42, true);
    if (
      compressedSize === 0xffffffff ||
      size === 0xffffffff ||
      localOffset === 0xffffffff
    )
      invalid();
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, {
      name,
      method,
      flags,
      compressedSize,
      size,
      localOffset,
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function bytesStream(bytes: Uint8Array) {
  // jsdom's Blob has no .stream(); a one-chunk stream works everywhere.
  return new ReadableStream<BufferSource>({
    start(controller) {
      // A copy owns a plain ArrayBuffer, as the stream's chunk type wants.
      controller.enqueue(new Uint8Array(bytes));
      controller.close();
    },
  });
}

/** Inflates with a running byte budget shared by the whole archive. */
export class ZipReader {
  private readonly view: DataView;
  private readonly entries: Map<string, ZipEntry>;
  private inflated = 0;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.entries = readZipDirectory(bytes);
  }

  has(name: string) {
    return this.entries.has(name);
  }

  names() {
    return [...this.entries.keys()];
  }

  async read(name: string, signal?: AbortSignal): Promise<Uint8Array> {
    const entry = this.entries.get(name);
    if (!entry) invalid();
    if (entry.flags & 0x1) invalid();
    const at = entry.localOffset;
    if (at + 30 > this.bytes.length || this.view.getUint32(at, true) !== LOCAL)
      invalid();
    const start =
      at +
      30 +
      this.view.getUint16(at + 26, true) +
      this.view.getUint16(at + 28, true);
    const data = this.bytes.subarray(start, start + entry.compressedSize);
    if (data.length !== entry.compressedSize) invalid();
    const budget = OOXML_LIMITS.inflatedBytes - this.inflated;
    if (entry.size > budget)
      throw new LavieAttachmentError("archive_too_large");
    if (entry.method === 0) {
      this.inflated += data.length;
      return data;
    }
    if (entry.method !== 8) invalid();
    const reader = bytesStream(data)
      .pipeThrough(new DecompressionStream("deflate-raw"))
      .getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        signal?.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > budget) {
          void reader.cancel();
          throw new LavieAttachmentError("archive_too_large");
        }
        chunks.push(value);
      }
    } catch (error) {
      if (error instanceof LavieAttachmentError) throw error;
      signal?.throwIfAborted();
      invalid();
    }
    this.inflated += total;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out;
  }

  async xml(name: string, signal?: AbortSignal): Promise<Document> {
    return parseXml(await this.read(name, signal));
  }
}

export function parseXml(bytes: Uint8Array): Document {
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    invalid();
  }
  if (/<!DOCTYPE/i.test(source)) invalid();
  const document = new DOMParser().parseFromString(source, "application/xml");
  if (document.getElementsByTagName("parsererror").length > 0) invalid();
  return document;
}

function children(element: Element, local: string) {
  return Array.from(element.children).filter(
    (child) => child.localName === local,
  );
}

function descendants(root: Element | Document, local: string) {
  return Array.from(root.getElementsByTagNameNS("*", local));
}

/** Text of a run container, honouring tabs and breaks. */
function runText(element: Element): string {
  let text = "";
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      switch (child.localName) {
        case "t":
          text += child.textContent ?? "";
          break;
        case "tab":
          text += "\t";
          break;
        case "br":
        case "cr":
          text += "\n";
          break;
        // Deleted text in tracked changes is not part of the document.
        case "del":
        case "delText":
          break;
        default:
          walk(child);
      }
    }
  };
  walk(element);
  return text;
}

function tableText(table: Element): string {
  return children(table, "tr")
    .map(
      (row) =>
        "| " +
        children(row, "tc")
          .map((cell) =>
            children(cell, "p")
              .map(runText)
              .join(" ")
              .replace(/\s+/g, " ")
              .replace(/\|/g, "\\|")
              .trim(),
          )
          .join(" | ") +
        " |",
    )
    .join("\n");
}

class Collector {
  private parts: string[] = [];
  private size = 0;
  private readonly encoder = new TextEncoder();

  get full() {
    return this.size >= LAVIE_EXTRACT_LIMIT;
  }

  push(text: string) {
    if (this.full) return;
    this.parts.push(text);
    this.size += this.encoder.encode(text).byteLength + 1;
  }

  done() {
    return utf8Prefix(
      this.parts
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    );
  }
}

export async function extractDocxText(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<string> {
  const zip = new ZipReader(bytes);
  if (!zip.has("word/document.xml")) invalid();
  const document = await zip.xml("word/document.xml", signal);
  const body = descendants(document, "body")[0];
  if (!body) invalid();
  const out = new Collector();
  const visit = (element: Element) => {
    for (const child of Array.from(element.children)) {
      if (out.full) return;
      if (child.localName === "p") out.push(runText(child));
      else if (child.localName === "tbl") out.push(`${tableText(child)}\n`);
      else if (child.localName === "sdt" || child.localName === "sdtContent")
        visit(child);
    }
  };
  visit(body);
  return out.done();
}

/** "BC12" → 54 (zero-based column of an A1 reference). */
export function columnIndex(reference: string) {
  let column = 0;
  for (const character of reference) {
    const code = character.charCodeAt(0);
    if (code < 65 || code > 90) break;
    column = column * 26 + (code - 64);
  }
  return column - 1;
}

function resolveTarget(target: string) {
  const clean = target.replace(/^\/+/, "");
  return clean.startsWith("xl/") ? clean : `xl/${clean}`;
}

export async function extractXlsxText(
  bytes: Uint8Array,
  signal?: AbortSignal,
): Promise<string> {
  const zip = new ZipReader(bytes);
  if (!zip.has("xl/workbook.xml")) invalid();
  const workbook = await zip.xml("xl/workbook.xml", signal);
  const targets = new Map<string, string>();
  if (zip.has("xl/_rels/workbook.xml.rels")) {
    const rels = await zip.xml("xl/_rels/workbook.xml.rels", signal);
    for (const rel of descendants(rels, "Relationship")) {
      const id = rel.getAttribute("Id");
      const target = rel.getAttribute("Target");
      if (id && target) targets.set(id, resolveTarget(target));
    }
  }
  const shared: string[] = [];
  if (zip.has("xl/sharedStrings.xml")) {
    const strings = await zip.xml("xl/sharedStrings.xml", signal);
    for (const item of descendants(strings, "si")) shared.push(runText(item));
  }
  const sheets = descendants(workbook, "sheet").slice(0, OOXML_LIMITS.sheets);
  const out = new Collector();
  for (const [index, sheet] of sheets.entries()) {
    if (out.full) break;
    const name = sheet.getAttribute("name") ?? `Sheet${index + 1}`;
    const relation =
      sheet.getAttributeNS(
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
        "id",
      ) ?? sheet.getAttribute("r:id");
    const path =
      (relation && targets.get(relation)) ??
      `xl/worksheets/sheet${index + 1}.xml`;
    if (!zip.has(path)) continue;
    const document = await zip.xml(path, signal);
    out.push(`## ${name}`);
    for (const row of descendants(document, "row")) {
      if (out.full) break;
      const cells: string[] = [];
      for (const cell of children(row, "c")) {
        const reference = cell.getAttribute("r");
        const column = reference ? columnIndex(reference) : cells.length;
        if (column < 0 || column > 16_383) continue;
        const type = cell.getAttribute("t");
        const value = children(cell, "v")[0]?.textContent ?? "";
        let text: string;
        if (type === "s") text = shared[Number(value)] ?? "";
        else if (type === "inlineStr")
          text = children(cell, "is").map(runText).join("");
        else if (type === "b") text = value === "1" ? "TRUE" : "FALSE";
        else text = value;
        while (cells.length < column) cells.push("");
        cells[column] = text.replace(/[\t\r\n]+/g, " ").trim();
      }
      while (cells.length > 0 && !cells[cells.length - 1]) cells.pop();
      if (cells.length > 0) out.push(cells.join("\t"));
    }
    out.push("");
  }
  return out.done();
}

export async function extractOoxmlText(
  file: Blob,
  format: "docx" | "xlsx",
  signal?: AbortSignal,
): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (
    bytes[0] !== 0x50 ||
    bytes[1] !== 0x4b ||
    bytes[2] !== 0x03 ||
    bytes[3] !== 0x04
  )
    invalid();
  const text =
    format === "docx"
      ? await extractDocxText(bytes, signal)
      : await extractXlsxText(bytes, signal);
  if (!text.trim()) throw new LavieAttachmentError("invalid_extracted_text");
  return text;
}
