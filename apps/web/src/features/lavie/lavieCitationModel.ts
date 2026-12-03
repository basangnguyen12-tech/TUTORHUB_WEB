import type {
  LavieArtifactVersionSummary,
  LavieMessageCitation,
} from "@tutorhub/api-client";
import {
  lavieArtifactReference,
  summaryRef,
  utf8OffsetToIndex,
  type LavieArtifactRef,
  type LavieContentPart,
  type LavieStreamingArtifact,
} from "./lavieArtifactModel";

/**
 * LAVIE-04B: verified class-document citations inside an answer.
 *
 * The server writes `[[cite:<file_id>#p<page>]]` into the answer and, for
 * every citation it verified (the file and page were source material of
 * this run, in the thread's class, at the current file version), records
 * the UTF-8 byte offset of its opening `[` (`message_offset`). Only a token
 * found exactly at such an offset becomes an inline button that opens the
 * PDF; any other `[[cite:…]]` text (an example in the explanation, a token
 * the model made up) stays plain Markdown.
 *
 * A verified token is replaced in the Markdown source by a private-use
 * marker `U+E000 <n> U+E001` that the Markdown lexer turns into an inline
 * token (`lavieCite`). Before that, every private-use marker character
 * already in the answer is neutralized to U+FFFD (the same three UTF-8
 * bytes, so no offset moves), so model output can never forge a marker.
 */

export const LAVIE_CITE_OPEN = String.fromCharCode(0xe000);
export const LAVIE_CITE_CLOSE = String.fromCharCode(0xe001);
const REPLACEMENT_CHARACTER = String.fromCharCode(0xfffd);

const markerCharacters = new RegExp(
  `[${LAVIE_CITE_OPEN}${LAVIE_CITE_CLOSE}]`,
  "g",
);
const markerPattern = new RegExp(
  `${LAVIE_CITE_OPEN}([0-9]{1,4})${LAVIE_CITE_CLOSE}`,
  "g",
);
const uuid =
  "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
/** One citation token, anchored at the start of the input. */
const citationAt = new RegExp(`^\\[\\[cite:(${uuid})#p([1-9][0-9]{0,2})\\]\\]`);
const citationAnywhere = new RegExp(
  `\\[\\[cite:(${uuid})#p([1-9][0-9]{0,2})\\]\\]`,
  "g",
);
/** A citation token that is still being streamed, at the end of the text. */
const trailingPartialCitation =
  /\[(?:\[(?:c(?:i(?:t(?:e(?::[0-9a-fA-F-]{0,36}(?:#(?:p[0-9]{0,3}(?:\])?)?)?)?)?)?)?)?)?$/;

/** Longest citation token: `[[cite:` + UUID + `#p` + 3 digits + `]]`. */
const CITATION_MAX_LENGTH = 50;

export interface LavieCitationRef {
  /** Lower-case file UUID. */
  fileID: string;
  page: number;
  /** `null` when the name is not known yet (a token being streamed). */
  displayName: string | null;
  /** Server-verified (opens the PDF); otherwise shown as a plain chip. */
  verified: boolean;
  /** The original token, put back inside code and math. */
  token: string;
}

export interface LavieAnswerParts {
  parts: LavieContentPart[];
  /** Indexed by the number inside each marker. */
  citations: LavieCitationRef[];
}

export function lavieCiteMarker(index: number) {
  return `${LAVIE_CITE_OPEN}${index}${LAVIE_CITE_CLOSE}`;
}

/** Marker characters that did not come from the splitter become U+FFFD. */
export function neutralizeCiteMarkers(text: string) {
  return text.replace(markerCharacters, REPLACEMENT_CHARACTER);
}

/** Puts the original tokens back (inside code spans, code and math). */
export function restoreCiteMarkers(
  text: string,
  citations: readonly LavieCitationRef[] | null | undefined,
) {
  if (!text.includes(LAVIE_CITE_OPEN)) return text;
  return text.replace(
    markerPattern,
    (marker, index: string) => citations?.[Number(index)]?.token ?? marker,
  );
}

interface Span {
  index: number;
  length: number;
}

interface ArtifactSpan extends Span {
  ref: LavieArtifactRef;
}

interface CitationSpan extends Span {
  citation: LavieCitationRef;
}

function assemble(
  text: string,
  artifacts: ArtifactSpan[],
  citationSpans: CitationSpan[],
  pending: readonly LavieArtifactRef[] = [],
): LavieAnswerParts {
  const parts: LavieContentPart[] = [];
  const citations: LavieCitationRef[] = [];
  const cites = [...citationSpans].sort((a, b) => a.index - b.index);
  const pushText = (from: number, to: number) => {
    if (to <= from) return;
    let out = "";
    let at = from;
    for (const cite of cites) {
      // Only citations wholly inside this stretch of text (never inside or
      // across an artifact reference), and never overlapping each other.
      if (cite.index < at || cite.index + cite.length > to) continue;
      out += text.slice(at, cite.index) + lavieCiteMarker(citations.length);
      citations.push(cite.citation);
      at = cite.index + cite.length;
    }
    out += text.slice(at, to);
    if (out) parts.push({ kind: "text", text: out });
  };
  let cursor = 0;
  for (const artifact of [...artifacts].sort((a, b) => a.index - b.index)) {
    if (artifact.index < cursor) continue; // overlapping: keep the first
    pushText(cursor, artifact.index);
    parts.push({ kind: "artifact", ref: artifact.ref });
    cursor = artifact.index + artifact.length;
  }
  pushText(cursor, text.length);
  for (const ref of pending) parts.push({ kind: "artifact", ref });
  return { parts, citations };
}

/**
 * A saved answer: artifact references and citations at the offsets the
 * server recorded. A citation is kept only when the token at its offset
 * names exactly its file and page.
 */
export function splitSavedAnswer(
  content: string,
  artifacts: readonly LavieArtifactVersionSummary[] | undefined,
  citations: readonly LavieMessageCitation[] | undefined,
): LavieAnswerParts {
  const text = neutralizeCiteMarkers(content);
  const artifactSpans: ArtifactSpan[] = [];
  for (const summary of artifacts ?? []) {
    if (summary.message_offset === undefined) continue;
    const index = utf8OffsetToIndex(text, summary.message_offset);
    const reference = lavieArtifactReference(summary.key, summary.version);
    if (index < 0 || !text.startsWith(reference, index)) continue;
    artifactSpans.push({
      index,
      length: reference.length,
      ref: summaryRef(summary),
    });
  }
  const citationSpans: CitationSpan[] = [];
  const seen = new Set<number>();
  for (const citation of citations ?? []) {
    if (citation.message_offset === undefined) continue;
    const index = utf8OffsetToIndex(text, citation.message_offset);
    if (index < 0 || seen.has(index)) continue;
    const match = citationAt.exec(
      text.slice(index, index + CITATION_MAX_LENGTH),
    );
    if (
      !match ||
      (match[1] ?? "").toLowerCase() !== citation.file_id.toLowerCase() ||
      Number(match[2]) !== citation.page
    )
      continue;
    seen.add(index);
    citationSpans.push({
      index,
      length: match[0].length,
      citation: {
        displayName: citation.display_name,
        fileID: citation.file_id.toLowerCase(),
        page: citation.page,
        token: match[0],
        verified: true,
      },
    });
  }
  return assemble(text, artifactSpans, citationSpans);
}

/** Every complete token, shown as a chip that does not open anything. */
function unverifiedSpans(
  text: string,
  names: (fileID: string) => string | null,
): CitationSpan[] {
  const spans: CitationSpan[] = [];
  for (const match of text.matchAll(citationAnywhere)) {
    const fileID = (match[1] ?? "").toLowerCase();
    spans.push({
      index: match.index,
      length: match[0].length,
      citation: {
        displayName: names(fileID),
        fileID,
        page: Number(match[2]),
        token: match[0],
        verified: false,
      },
    });
  }
  return spans;
}

/**
 * The answer being streamed. Complete citation tokens become chips that
 * stay closed until `run.completed` brings the verified list; a token still
 * arriving at the end is hidden instead of showing a raw UUID.
 */
export function splitStreamingAnswer(
  rawText: string,
  artifacts: readonly LavieStreamingArtifact[],
  names: (fileID: string) => string | null,
  streaming: boolean,
): LavieAnswerParts {
  let text = neutralizeCiteMarkers(rawText);
  if (streaming) text = text.replace(trailingPartialCitation, "");
  const artifactSpans: ArtifactSpan[] = [];
  const pending: LavieArtifactRef[] = [];
  for (const artifact of artifacts) {
    const { anchor, ...ref } = artifact;
    const reference = lavieArtifactReference(ref.key, ref.version);
    if (anchor !== null && text.startsWith(reference, anchor))
      artifactSpans.push({ index: anchor, length: reference.length, ref });
    else if (anchor === null) pending.push(ref);
  }
  return assemble(text, artifactSpans, unverifiedSpans(text, names), pending);
}

/**
 * Shared answers carry no verified citation list: tokens are shown as
 * plain chips (page number only), never as raw UUIDs and never as links.
 */
export function markUnverifiedCitations(content: string): LavieAnswerParts {
  const text = neutralizeCiteMarkers(content);
  return assemble(
    text,
    [],
    unverifiedSpans(text, () => null),
  );
}
