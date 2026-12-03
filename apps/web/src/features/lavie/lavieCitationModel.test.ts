import type {
  LavieArtifactVersionSummary,
  LavieMessageCitation,
} from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  LAVIE_CITE_CLOSE,
  LAVIE_CITE_OPEN,
  lavieCiteMarker,
  markUnverifiedCitations,
  restoreCiteMarkers,
  splitSavedAnswer,
  splitStreamingAnswer,
} from "./lavieCitationModel";

const fileA = "0f9c2a41-6b0e-4d7c-9a51-2f6e8d3b1c70";
const fileB = "5d1e7b93-2c4a-4f08-8e6d-9b3a0c7f4e21";
const encoder = new TextEncoder();
const replacement = String.fromCharCode(0xfffd);

function cite(fileID: string, page: number) {
  return `[[cite:${fileID}#p${page}]]`;
}

/** The UTF-8 byte offset of `part` in `text` (what the server records). */
function byteOffset(text: string, part: string, from = 0) {
  const index = text.indexOf(part, from);
  if (index < 0) throw new Error(`missing ${part}`);
  return encoder.encode(text.slice(0, index)).byteLength;
}

function citation(
  overrides: Partial<LavieMessageCitation> & { message_offset: number },
): LavieMessageCitation {
  return {
    display_name: "Hình học 10.pdf",
    file_id: fileA,
    page: 3,
    ...overrides,
  };
}

function artifact(
  overrides: Partial<LavieArtifactVersionSummary>,
): LavieArtifactVersionSummary {
  return {
    artifact_id: "6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d",
    bytes: 10,
    created_at: "2026-12-02T08:00:00Z",
    key: "demo",
    message_id: "22222222-2222-4222-8222-222222222222",
    sha256: "0".repeat(64),
    title: "Mô phỏng",
    type: "html",
    valid: true,
    version: 1,
    ...overrides,
  };
}

describe("Lavie citations (LAVIE-04B)", () => {
  it("turns only tokens at verified UTF-8 offsets into citations, around artifacts", () => {
    const verifiedA = cite(fileA.toUpperCase(), 3);
    const verifiedB = cite(fileB, 12);
    const fake = cite(fileA, 9);
    const reference = "\n[[artifact:demo@1]]\n";
    const content =
      `Định lý Pi-ta-go 📐 ${verifiedA} và ${verifiedB}` +
      `${reference}Còn ${fake} chỉ là ví dụ.`;

    const result = splitSavedAnswer(
      content,
      [artifact({ message_offset: byteOffset(content, reference) })],
      [
        citation({ message_offset: byteOffset(content, verifiedA) }),
        citation({
          display_name: "Đại số.pdf",
          file_id: fileB,
          message_offset: byteOffset(content, verifiedB),
          page: 12,
        }),
        // Recorded for another page than the token says: ignored.
        citation({ message_offset: byteOffset(content, fake), page: 8 }),
        // An offset in the middle of a multibyte character: ignored.
        citation({ message_offset: byteOffset(content, "📐") + 1 }),
      ],
    );

    expect(result.parts).toEqual([
      {
        kind: "text",
        text: `Định lý Pi-ta-go 📐 ${lavieCiteMarker(0)} và ${lavieCiteMarker(1)}`,
      },
      expect.objectContaining({
        kind: "artifact",
        ref: expect.objectContaining({ key: "demo", version: 1 }),
      }),
      { kind: "text", text: `Còn ${fake} chỉ là ví dụ.` },
    ]);
    expect(result.citations).toEqual([
      {
        displayName: "Hình học 10.pdf",
        fileID: fileA,
        page: 3,
        token: verifiedA,
        verified: true,
      },
      {
        displayName: "Đại số.pdf",
        fileID: fileB,
        page: 12,
        token: verifiedB,
        verified: true,
      },
    ]);
  });

  it("neutralizes marker characters in model output so none can be forged", () => {
    const forged = `${LAVIE_CITE_OPEN}0${LAVIE_CITE_CLOSE}`;
    const token = cite(fileA, 4);
    const content = `${forged} ${token}`;
    const result = splitSavedAnswer(content, undefined, [
      citation({ message_offset: byteOffset(content, token), page: 4 }),
    ]);
    // U+FFFD has the same UTF-8 length, so the recorded offset still fits.
    expect(result.parts).toEqual([
      {
        kind: "text",
        text: `${replacement}0${replacement} ${lavieCiteMarker(0)}`,
      },
    ]);
    expect(result.citations).toHaveLength(1);
  });

  it("keeps one citation when the server records the same offset twice", () => {
    const token = cite(fileA, 2);
    const content = `A ${token} B`;
    const offset = byteOffset(content, token);
    const result = splitSavedAnswer(content, undefined, [
      citation({ message_offset: offset, page: 2 }),
      citation({ message_offset: offset, page: 2 }),
    ]);
    expect(result.citations).toHaveLength(1);
  });

  it("shows streamed tokens as closed chips and hides a token still arriving", () => {
    const token = cite(fileA, 5);
    const names = (fileID: string) =>
      fileID === fileA ? "Hình học 10.pdf" : null;
    const streaming = splitStreamingAnswer(
      `Xem ${token} rồi [[cite:${fileA.slice(0, 12)}`,
      [],
      names,
      true,
    );
    expect(streaming.parts).toEqual([
      { kind: "text", text: `Xem ${lavieCiteMarker(0)} rồi ` },
    ]);
    expect(streaming.citations).toEqual([
      {
        displayName: "Hình học 10.pdf",
        fileID: fileA,
        page: 5,
        token,
        verified: false,
      },
    ]);
    // Once the stream ends, an unfinished token is just text.
    const done = splitStreamingAnswer(
      `Xem [[cite:${fileA.slice(0, 12)}`,
      [],
      names,
      false,
    );
    expect(done.parts).toEqual([
      { kind: "text", text: `Xem [[cite:${fileA.slice(0, 12)}` },
    ]);
  });

  it("marks shared-answer tokens as unverified chips and restores tokens in code", () => {
    const token = cite(fileB, 7);
    const result = markUnverifiedCitations(`Trang ${token}.`);
    expect(result.citations).toEqual([
      {
        displayName: null,
        fileID: fileB,
        page: 7,
        token,
        verified: false,
      },
    ]);
    const text = result.parts[0]?.kind === "text" ? result.parts[0].text : "";
    expect(restoreCiteMarkers(text, result.citations)).toBe(`Trang ${token}.`);
    // Page numbers outside 1..999 and malformed IDs never match.
    expect(
      markUnverifiedCitations(`[[cite:${fileA}#p0]] [[cite:abc#p1]]`).citations,
    ).toEqual([]);
  });
});
