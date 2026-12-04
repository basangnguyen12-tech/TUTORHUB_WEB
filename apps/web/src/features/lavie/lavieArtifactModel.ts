import type {
  LavieActionProposal,
  LavieArtifactType,
  LavieArtifactVersionSummary,
  LavieImageAspectRatio,
} from "@tutorhub/api-client";
import type { CodeOutputChunk } from "../classroom-tools/sandbox/outputBuffer";

/**
 * LAVIE-03B: pure helpers for inline artifacts. The server replaces every
 * `<lavie-artifact>` block with the line `\n[[artifact:<key>@<v>]]\n` and
 * records, per version, the UTF-8 byte offset of that leading newline
 * (`message_offset`). Only a token found exactly at such a recorded offset
 * becomes a card; any other `[[artifact:…]]` text (an example in the
 * explanation, a user quote) stays plain Markdown.
 */

export function lavieArtifactToken(key: string, version: number) {
  return `[[artifact:${key}@${version}]]`;
}

/** The exact line the server writes into the answer for one version. */
export function lavieArtifactReference(key: string, version: number) {
  return `\n${lavieArtifactToken(key, version)}\n`;
}

/**
 * The UTF-16 index (JavaScript string index) that starts at `byteOffset`
 * UTF-8 bytes into `text`, or -1 when the offset is out of range or falls
 * inside a multi-byte character.
 */
export function utf8OffsetToIndex(text: string, byteOffset: number): number {
  if (!Number.isSafeInteger(byteOffset) || byteOffset < 0) return -1;
  let bytes = 0;
  let index = 0;
  while (index < text.length) {
    if (bytes === byteOffset) return index;
    if (bytes > byteOffset) return -1;
    const code = text.codePointAt(index) ?? 0;
    // A lone surrogate is written as U+FFFD (3 bytes) by every encoder.
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    index += code > 0xffff ? 2 : 1;
  }
  return bytes === byteOffset ? index : -1;
}

/** The UTF-8 byte length of `text` (what the server counts offsets in). */
export function utf8ByteLength(text: string) {
  return new TextEncoder().encode(text).byteLength;
}

/** What an inline card needs to know about one artifact version. */
export interface LavieArtifactRef {
  artifactID: string;
  key: string;
  version: number;
  type: LavieArtifactType;
  title: string;
  language?: string;
  /** `null` while the version is still being written. */
  valid: boolean | null;
  status: "streaming" | "complete";
}

/**
 * LAVIE-06B: the exact line the server writes into an answer for its
 * AI-generated picture (`message_offset` is the UTF-8 offset of its `\n`).
 */
export function lavieImageReference(imageID: string) {
  return `\n[[image:${imageID}]]\n`;
}

/** What an inline picture card needs (saved or being generated). */
export interface LavieImageRef {
  imageID: string;
  aspectRatio: LavieImageAspectRatio;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * LAVIE-07B: the exact line the server writes into an answer for one class
 * action proposal (`message_offset` is the UTF-8 offset of its `\n`).
 */
export function lavieActionReference(proposalID: string) {
  return `\n[[action:${proposalID}]]\n`;
}

export type LavieContentPart =
  | { kind: "text"; text: string }
  | { kind: "artifact"; ref: LavieArtifactRef }
  | { kind: "image"; image: LavieImageRef }
  | { kind: "action"; proposal: LavieActionProposal };

interface Anchor {
  index: number;
  length: number;
  ref: LavieArtifactRef;
}

function partsFrom(text: string, anchors: Anchor[]): LavieContentPart[] {
  const parts: LavieContentPart[] = [];
  let cursor = 0;
  for (const anchor of anchors.sort((a, b) => a.index - b.index)) {
    if (anchor.index < cursor) continue; // overlapping: keep the first
    const before = text.slice(cursor, anchor.index);
    if (before) parts.push({ kind: "text", text: before });
    parts.push({ kind: "artifact", ref: anchor.ref });
    cursor = anchor.index + anchor.length;
  }
  const rest = text.slice(cursor);
  if (rest) parts.push({ kind: "text", text: rest });
  return parts;
}

export function summaryRef(
  summary: Pick<
    LavieArtifactVersionSummary,
    "artifact_id" | "key" | "version" | "type" | "title" | "language" | "valid"
  >,
): LavieArtifactRef {
  return {
    artifactID: summary.artifact_id,
    key: summary.key,
    version: summary.version,
    type: summary.type,
    title: summary.title,
    ...(summary.language ? { language: summary.language } : {}),
    valid: summary.valid,
    status: "complete",
  };
}

/**
 * Splits a saved answer at the references the server recorded. A summary
 * whose offset does not point at its own exact reference line is ignored.
 */
export function splitSavedArtifacts(
  content: string,
  artifacts: readonly LavieArtifactVersionSummary[] | undefined,
): LavieContentPart[] {
  if (!artifacts?.length)
    return content ? [{ kind: "text", text: content }] : [];
  const anchors: Anchor[] = [];
  for (const summary of artifacts) {
    if (summary.message_offset === undefined) continue;
    const index = utf8OffsetToIndex(content, summary.message_offset);
    const reference = lavieArtifactReference(summary.key, summary.version);
    if (index < 0 || !content.startsWith(reference, index)) continue;
    anchors.push({ index, length: reference.length, ref: summaryRef(summary) });
  }
  return partsFrom(content, anchors);
}

/** Streaming-side view of one artifact (see `LavieRunArtifact`). */
export interface LavieStreamingArtifact extends LavieArtifactRef {
  /** UTF-16 index in the streamed text of the newline before its token. */
  anchor: number | null;
}

/**
 * Splits the text being streamed. Artifacts whose reference has not
 * arrived yet (still being written) are shown after the text so far, which
 * is exactly where the server will put them.
 */
export function splitStreamingArtifacts(
  text: string,
  artifacts: readonly LavieStreamingArtifact[],
): LavieContentPart[] {
  if (!artifacts.length) return text ? [{ kind: "text", text }] : [];
  const anchors: Anchor[] = [];
  const pending: LavieArtifactRef[] = [];
  for (const artifact of artifacts) {
    const { anchor, ...ref } = artifact;
    const reference = lavieArtifactReference(ref.key, ref.version);
    if (anchor !== null && text.startsWith(reference, anchor))
      anchors.push({ index: anchor, length: reference.length, ref });
    else if (anchor === null) pending.push(ref);
  }
  const parts = partsFrom(text, anchors);
  for (const ref of pending) parts.push({ kind: "artifact", ref });
  return parts;
}

/* ---------- Types, labels and files ---------- */

/** Rendered in the sandbox iframe. */
export const LAVIE_FRAME_TYPES: ReadonlySet<LavieArtifactType> = new Set([
  "html",
  "react",
  "svg",
  "mermaid",
]);

/** Has a "Preview" tab (framed or native). */
export function hasLaviePreview(type: LavieArtifactType) {
  return type !== "code";
}

/** Preview honours the Desktop / Tablet / Mobile viewport buttons. */
export function hasLavieViewport(type: LavieArtifactType) {
  return (
    type === "html" || type === "react" || type === "svg" || type === "markdown"
  );
}

export type LavieRunnableLanguage = "python" | "sql";

export function runnableLanguage(
  language: string | undefined,
): LavieRunnableLanguage | null {
  const value = (language ?? "").toLowerCase();
  if (value === "python" || value === "py" || value === "python3")
    return "python";
  if (value === "sql" || value === "sqlite" || value === "sqlite3")
    return "sql";
  return null;
}

const languageExtensions: Readonly<Record<string, string>> = {
  bash: "sh",
  c: "c",
  "c#": "cs",
  "c++": "cpp",
  cpp: "cpp",
  cs: "cs",
  csharp: "cs",
  css: "css",
  csv: "csv",
  go: "go",
  golang: "go",
  html: "html",
  java: "java",
  javascript: "js",
  js: "js",
  json: "json",
  jsx: "jsx",
  kotlin: "kt",
  latex: "tex",
  markdown: "md",
  md: "md",
  php: "php",
  py: "py",
  python: "py",
  python3: "py",
  r: "r",
  ruby: "rb",
  rust: "rs",
  sh: "sh",
  shell: "sh",
  sql: "sql",
  sqlite: "sql",
  swift: "swift",
  tex: "tex",
  ts: "ts",
  tsv: "tsv",
  tsx: "tsx",
  typescript: "ts",
  xml: "xml",
  yaml: "yaml",
  yml: "yaml",
};

/** The file extension of an artifact's own source. */
export function sourceExtension(
  type: LavieArtifactType,
  language?: string,
): string {
  switch (type) {
    case "html":
      return "html";
    case "react":
      return "tsx";
    case "svg":
      return "svg";
    case "mermaid":
      return "mmd";
    case "markdown":
      return "md";
    case "quiz":
      return "json";
    case "code":
      return languageExtensions[(language ?? "").toLowerCase()] ?? "txt";
  }
}

/** `<key>-v<version>.<ext>`; the key is already a server-checked slug. */
export function lavieArtifactFileName(
  key: string,
  version: number,
  extension: string,
) {
  const safeKey = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(key)
    ? key
    : "lavie-artifact";
  return `${safeKey}-v${version}.${extension}`;
}

/** Tabular code artifacts (and SQL results) can become a spreadsheet. */
export function isTabularLanguage(language: string | undefined) {
  const value = (language ?? "").toLowerCase();
  return value === "csv" || value === "tsv";
}

/* ---------- Panel: the thread's artifacts and versions ---------- */

/** Structural view of one run artifact (no source; see `LavieRunArtifact`). */
export interface LavieRunArtifactMeta {
  artifactID: string;
  key: string;
  version: number;
  type: LavieArtifactType;
  title: string;
  language?: string;
  status: "streaming" | "complete";
  valid: boolean | null;
}

export interface LavieRunArtifactsView {
  runKey: string;
  threadID: string | null;
  assistantMessageID: string | null;
  active: boolean;
  artifacts: readonly LavieRunArtifactMeta[];
}

export interface LaviePanelVersion {
  version: number;
  /** `null` while being written. */
  valid: boolean | null;
  /** The answer that wrote it, when known. */
  messageID: string | null;
  streaming: boolean;
}

export interface LaviePanelArtifact {
  artifactID: string;
  key: string;
  type: LavieArtifactType;
  title: string;
  language?: string;
  /** Ascending by version. */
  versions: readonly LaviePanelVersion[];
}

interface ListedArtifact {
  readonly artifact_id: string;
  readonly key: string;
  readonly language?: string;
  readonly title: string;
  readonly type: LavieArtifactType;
  readonly versions: readonly LavieArtifactVersionSummary[];
}

/**
 * The saved list (`GET …/artifacts`) plus versions the current run is
 * writing or has just written (the list is refetched after the run).
 */
export function mergeLavieArtifacts(
  items: readonly ListedArtifact[] | undefined,
  run: LavieRunArtifactsView | null,
): LaviePanelArtifact[] {
  const merged = new Map<string, LaviePanelArtifact>();
  for (const item of items ?? []) {
    merged.set(item.artifact_id, {
      artifactID: item.artifact_id,
      key: item.key,
      type: item.type,
      title: item.title,
      ...(item.language ? { language: item.language } : {}),
      versions: [...item.versions]
        .sort((a, b) => a.version - b.version)
        .map((summary) => ({
          version: summary.version,
          valid: summary.valid,
          messageID: summary.message_id,
          streaming: false,
        })),
    });
  }
  for (const artifact of run?.artifacts ?? []) {
    const known = merged.get(artifact.artifactID);
    const version: LaviePanelVersion = {
      version: artifact.version,
      valid: artifact.valid,
      messageID: run?.assistantMessageID ?? null,
      streaming: artifact.status === "streaming" && Boolean(run?.active),
    };
    if (!known) {
      merged.set(artifact.artifactID, {
        artifactID: artifact.artifactID,
        key: artifact.key,
        type: artifact.type,
        title: artifact.title,
        ...(artifact.language ? { language: artifact.language } : {}),
        versions: [version],
      });
      continue;
    }
    const versions = known.versions.filter(
      (item) => item.version !== artifact.version,
    );
    const saved = known.versions.find(
      (item) => item.version === artifact.version,
    );
    versions.push(saved && !version.streaming ? saved : version);
    versions.sort((a, b) => a.version - b.version);
    const newest = versions[versions.length - 1]?.version === artifact.version;
    merged.set(artifact.artifactID, {
      ...known,
      ...(newest ? { title: artifact.title } : {}),
      versions,
    });
  }
  return [...merged.values()];
}

export function latestVersion(artifact: LaviePanelArtifact): number {
  return artifact.versions[artifact.versions.length - 1]?.version ?? 1;
}

/**
 * After the visible branch changes: keep the version if it belongs to the
 * new path (or is not known yet), else show the newest version that does,
 * else close (`null`).
 */
export function syncSelectionToPath<
  T extends { artifactID: string; version: number },
>(
  selection: T,
  artifacts: readonly LaviePanelArtifact[],
  pathIDs: ReadonlySet<string>,
): T | null {
  const artifact = artifacts.find(
    (item) => item.artifactID === selection.artifactID,
  );
  if (!artifact) return selection;
  const current = artifact.versions.find(
    (item) => item.version === selection.version,
  );
  if (!current || current.messageID === null || pathIDs.has(current.messageID))
    return selection;
  const onPath = artifact.versions.filter(
    (item) => item.messageID !== null && pathIDs.has(item.messageID),
  );
  const newest = onPath[onPath.length - 1];
  return newest ? { ...selection, version: newest.version } : null;
}

/* ---------- Code runner output ---------- */

/** Lines of run output shown in the panel (the runner keeps ≤ 64 KB). */
export const LAVIE_OUTPUT_MAX_LINES = 1_000;

/** At most `LAVIE_OUTPUT_MAX_LINES` lines of the output, per stream. */
export function limitOutputLines(chunks: readonly CodeOutputChunk[]): {
  chunks: CodeOutputChunk[];
  cut: boolean;
} {
  const kept: CodeOutputChunk[] = [];
  let lines = 0;
  for (const chunk of chunks) {
    const parts = chunk.text.split("\n");
    const newlines = parts.length - 1;
    if (lines + newlines < LAVIE_OUTPUT_MAX_LINES) {
      kept.push(chunk);
      lines += newlines;
      continue;
    }
    const room = LAVIE_OUTPUT_MAX_LINES - lines;
    kept.push({ stream: chunk.stream, text: parts.slice(0, room).join("\n") });
    return { chunks: kept, cut: true };
  }
  return { chunks: kept, cut: false };
}
