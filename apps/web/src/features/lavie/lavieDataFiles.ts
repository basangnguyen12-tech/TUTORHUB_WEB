import type { LavieAttachment } from "@tutorhub/api-client";
import { registerPrivateSessionMemoryCleanup } from "../../app/session";

/**
 * LAVIE-06B: the data files a `run_python` round may open under `/data/`.
 *
 * The aliases follow the server exactly (`pythonDataFiles` in
 * `run_sources.go`): the question's attachments in order; a spreadsheet is
 * `data-N.xlsx`, a `text/csv` file `data-N.csv`, an `application/json` file
 * `data-N.json`, any other text file `data-N.txt`; pictures, PDFs, Word
 * documents and code are skipped without taking a number.
 *
 * Bytes of files the user just attached are kept in memory for this tab,
 * so the round does not download them again. Nothing is written to any
 * storage, and the cache is emptied on sign-out and whenever the workspace
 * or the user changes.
 */

export interface LavieDataFileAlias {
  /** `data-1.csv`, … — the only name the sandbox ever sees. */
  name: string;
  attachmentID: string;
}

export function lavieDataFileAliases(
  attachments: readonly Pick<LavieAttachment, "id" | "kind" | "media_type">[],
): LavieDataFileAlias[] {
  const aliases: LavieDataFileAlias[] = [];
  for (const file of attachments) {
    let extension = "txt";
    if (file.kind === "spreadsheet") extension = "xlsx";
    else if (file.media_type === "text/csv") extension = "csv";
    else if (file.media_type === "application/json") extension = "json";
    else if (file.kind !== "text") continue;
    aliases.push({
      attachmentID: file.id,
      name: `data-${aliases.length + 1}.${extension}`,
    });
  }
  return aliases;
}

/** Kinds whose bytes a Python round may read. */
export function isLavieDataAttachment(
  attachment: Pick<LavieAttachment, "kind" | "media_type">,
) {
  return (
    attachment.kind === "spreadsheet" ||
    attachment.kind === "text" ||
    attachment.media_type === "text/csv" ||
    attachment.media_type === "application/json"
  );
}

const MAX_ENTRIES = 12;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;

interface Entry {
  tenantID: string;
  blob: Blob;
}

const entries = new Map<string, Entry>();
let scope: string | null = null;

function totalBytes() {
  let total = 0;
  for (const entry of entries.values()) total += entry.blob.size;
  return total;
}

/** Remembers the bytes just uploaded for a data attachment. */
export function seedLavieDataFile(
  tenantID: string,
  attachment: Pick<LavieAttachment, "id" | "kind" | "media_type">,
  blob: Blob,
) {
  if (!isLavieDataAttachment(attachment) || blob.size > MAX_TOTAL_BYTES) return;
  entries.delete(attachment.id);
  entries.set(attachment.id, { blob, tenantID });
  // Oldest first (insertion order) until within both bounds.
  for (const id of entries.keys()) {
    if (entries.size <= MAX_ENTRIES && totalBytes() <= MAX_TOTAL_BYTES) break;
    entries.delete(id);
  }
}

/** The cached bytes of the tenant's attachment, if this tab has them. */
export function cachedLavieDataFile(tenantID: string, attachmentID: string) {
  const entry = entries.get(attachmentID);
  return entry && entry.tenantID === tenantID ? entry.blob : null;
}

export function clearLavieDataFiles() {
  entries.clear();
}

/** Forgets every file when the signed-in user or the workspace changes. */
export function setLavieDataScope(next: string) {
  if (scope !== null && scope !== next) entries.clear();
  scope = next;
}

registerPrivateSessionMemoryCleanup(() => {
  entries.clear();
  scope = null;
});
