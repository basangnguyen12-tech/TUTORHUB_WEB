import type { LavieArtifactVersionSummary } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  LAVIE_OUTPUT_MAX_LINES,
  latestVersion,
  lavieArtifactFileName,
  lavieArtifactReference,
  limitOutputLines,
  mergeLavieArtifacts,
  runnableLanguage,
  syncSelectionToPath,
  sourceExtension,
  splitSavedArtifacts,
  splitStreamingArtifacts,
  utf8ByteLength,
  utf8OffsetToIndex,
} from "./lavieArtifactModel";

function summary(
  overrides: Partial<LavieArtifactVersionSummary>,
): LavieArtifactVersionSummary {
  return {
    artifact_id: "f1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c53",
    message_id: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5e",
    key: "demo",
    version: 1,
    type: "html",
    title: "Mô phỏng",
    created_at: "2026-12-03T08:00:00Z",
    bytes: 10,
    sha256: "a".repeat(64),
    valid: true,
    ...overrides,
  };
}

describe("utf8OffsetToIndex", () => {
  it("maps UTF-8 byte offsets to string indexes across Vietnamese and emoji", () => {
    const text = "Giá 5€ 😀 ạ\nx";
    // "G i á" = 1+1+2, " 5" = 2, "€" = 3, " " = 1, "😀" = 4, " " = 1, "ạ" = 3
    expect(utf8OffsetToIndex(text, 0)).toBe(0);
    expect(utf8OffsetToIndex(text, 4)).toBe(3); // after "Giá"
    expect(utf8OffsetToIndex(text, 9)).toBe(6); // after "€"
    expect(utf8OffsetToIndex(text, 14)).toBe(9); // after "😀" (2 code units)
    const newline = utf8ByteLength("Giá 5€ 😀 ạ");
    expect(utf8OffsetToIndex(text, newline)).toBe(text.indexOf("\n"));
    expect(utf8OffsetToIndex(text, utf8ByteLength(text))).toBe(text.length);
  });

  it("refuses offsets inside a character, negative or past the end", () => {
    const text = "á😀";
    expect(utf8OffsetToIndex(text, 1)).toBe(-1); // inside "á"
    expect(utf8OffsetToIndex(text, 3)).toBe(-1); // inside "😀"
    expect(utf8OffsetToIndex(text, -1)).toBe(-1);
    expect(utf8OffsetToIndex(text, 1.5)).toBe(-1);
    expect(utf8OffsetToIndex(text, 7)).toBe(-1);
  });
});

describe("splitSavedArtifacts", () => {
  it("turns only the server-recorded token into a card; an identical example stays text", () => {
    const before =
      "Ví dụ cú pháp: `[[artifact:demo@1]]` 😀 và\n[[artifact:demo@1]]\nchỉ là chữ.";
    const reference = lavieArtifactReference("demo", 1);
    const content = `${before}${reference}Xong nhé, em thử kéo dây.`;
    const parts = splitSavedArtifacts(content, [
      summary({ message_offset: utf8ByteLength(before) }),
    ]);
    expect(parts.map((part) => part.kind)).toEqual([
      "text",
      "artifact",
      "text",
    ]);
    expect(parts[0]).toEqual({ kind: "text", text: before });
    expect(parts[1]).toMatchObject({
      kind: "artifact",
      ref: { key: "demo", version: 1, valid: true, status: "complete" },
    });
    expect(parts[2]).toEqual({
      kind: "text",
      text: "Xong nhé, em thử kéo dây.",
    });
  });

  it("uses UTF-8 bytes, not string indexes, to locate the token", () => {
    const before = "Đường đi của ánh sáng 🌈";
    const content = `${before}${lavieArtifactReference("demo", 2)}`;
    // The UTF-16 index is not a valid UTF-8 offset for this text.
    const wrong = splitSavedArtifacts(content, [
      summary({ version: 2, message_offset: before.length }),
    ]);
    expect(wrong).toEqual([{ kind: "text", text: content }]);
    const right = splitSavedArtifacts(content, [
      summary({ version: 2, message_offset: utf8ByteLength(before) }),
    ]);
    expect(right.map((part) => part.kind)).toEqual(["text", "artifact"]);
  });

  it("handles a leading artifact, several artifacts and mismatched metadata", () => {
    const first = lavieArtifactReference("a", 1);
    const middle = "giữa";
    const second = lavieArtifactReference("b", 3);
    const content = `${first}${middle}${second}`;
    const parts = splitSavedArtifacts(content, [
      summary({
        key: "b",
        version: 3,
        message_offset: utf8ByteLength(first + middle),
      }),
      summary({ key: "a", version: 1, message_offset: 0 }),
      // Wrong version for the token at that place: ignored.
      summary({
        key: "b",
        version: 4,
        message_offset: utf8ByteLength(first + middle),
      }),
      // No offset (old row): ignored.
      summary({ key: "c", version: 1 }),
    ]);
    expect(
      parts.map((part) =>
        part.kind === "text"
          ? part.text
          : part.kind === "artifact"
            ? `${part.ref.key}@${part.ref.version}`
            : part.kind === "image"
              ? part.image.imageID
              : part.proposal.id,
      ),
    ).toEqual(["a@1", "giữa", "b@3"]);
  });
});

describe("splitStreamingArtifacts", () => {
  it("places anchored cards in the text and the one being written after it", () => {
    const reference = lavieArtifactReference("pendulum", 1);
    const text = `Mở đầu${reference}Tiếp theo`;
    const base = {
      artifactID: "f1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c53",
      type: "html" as const,
      title: "Con lắc",
    };
    const parts = splitStreamingArtifacts(text, [
      {
        ...base,
        key: "pendulum",
        version: 1,
        valid: true,
        status: "complete",
        anchor: 6,
      },
      {
        ...base,
        key: "pendulum",
        version: 2,
        valid: null,
        status: "streaming",
        anchor: null,
      },
    ]);
    expect(
      parts.map((part) =>
        part.kind === "text"
          ? part.text
          : part.kind === "artifact"
            ? `${part.ref.version}:${part.ref.status}`
            : part.kind === "image"
              ? part.image.imageID
              : part.proposal.id,
      ),
    ).toEqual(["Mở đầu", "1:complete", "Tiếp theo", "2:streaming"]);
  });
});

describe("file helpers", () => {
  it("names files <key>-v<version>.<ext> and picks the source extension", () => {
    expect(lavieArtifactFileName("pendulum", 2, "html")).toBe(
      "pendulum-v2.html",
    );
    expect(lavieArtifactFileName("../../etc", 1, "md")).toBe(
      "lavie-artifact-v1.md",
    );
    expect(sourceExtension("code", "python")).toBe("py");
    expect(sourceExtension("code", "sqlite")).toBe("sql");
    expect(sourceExtension("code", "brainfuck")).toBe("txt");
    expect(sourceExtension("react")).toBe("tsx");
    expect(sourceExtension("mermaid")).toBe("mmd");
    expect(runnableLanguage("py")).toBe("python");
    expect(runnableLanguage("sqlite")).toBe("sql");
    expect(runnableLanguage("javascript")).toBeNull();
  });
});

describe("panel model", () => {
  const artifactID = "f1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c53";
  const answerA = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5e";
  const answerB = "b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5f";
  const listed = {
    artifact_id: artifactID,
    key: "demo",
    title: "Mô phỏng",
    type: "html" as const,
    versions: [
      summary({ version: 2, message_id: answerB, valid: false }),
      summary({ version: 1, message_id: answerA }),
    ],
  };

  it("lists saved versions ascending and adds the run's version", () => {
    const merged = mergeLavieArtifacts([listed], {
      runKey: "run-1",
      threadID: "thread",
      assistantMessageID: "c1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c60",
      active: true,
      artifacts: [
        {
          artifactID,
          key: "demo",
          version: 3,
          type: "html",
          title: "Mô phỏng (mới)",
          status: "streaming",
          valid: null,
        },
        {
          artifactID: "other",
          key: "quiz",
          version: 1,
          type: "quiz",
          title: "Trắc nghiệm",
          status: "complete",
          valid: true,
        },
      ],
    });
    expect(merged).toHaveLength(2);
    const [demo, quiz] = merged;
    expect(demo?.title).toBe("Mô phỏng (mới)");
    expect(
      demo?.versions.map((item) => [item.version, item.valid, item.streaming]),
    ).toEqual([
      [1, true, false],
      [2, false, false],
      [3, null, true],
    ]);
    expect(latestVersion(demo!)).toBe(3);
    expect(quiz?.versions).toEqual([
      {
        version: 1,
        valid: true,
        messageID: "c1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c60",
        streaming: false,
      },
    ]);
  });

  it("prefers the saved version once the run is over", () => {
    const merged = mergeLavieArtifacts([listed], {
      runKey: "run-1",
      threadID: "thread",
      assistantMessageID: answerB,
      active: false,
      artifacts: [
        {
          artifactID,
          key: "demo",
          version: 2,
          type: "html",
          title: "Mô phỏng",
          status: "complete",
          valid: false,
        },
      ],
    });
    expect(merged[0]?.versions).toHaveLength(2);
    expect(merged[0]?.versions[1]).toEqual({
      version: 2,
      valid: false,
      messageID: answerB,
      streaming: false,
    });
  });

  it("follows the visible branch: keep, step back to the path, or close", () => {
    const artifacts = mergeLavieArtifacts([listed], null);
    const selection = { artifactID, version: 2 };
    // v2 is on the path: the same object comes back.
    expect(syncSelectionToPath(selection, artifacts, new Set([answerB]))).toBe(
      selection,
    );
    // Only v1's answer is visible now.
    expect(
      syncSelectionToPath(selection, artifacts, new Set([answerA])),
    ).toEqual({ artifactID, version: 1 });
    // Neither answer is on the path.
    expect(syncSelectionToPath(selection, artifacts, new Set())).toBeNull();
    // Unknown artifacts are left alone (the list may not be loaded yet).
    const unknown = { artifactID: "missing", version: 4 };
    expect(syncSelectionToPath(unknown, artifacts, new Set())).toBe(unknown);
  });

  it("shows at most 1,000 output lines", () => {
    const many = Array.from({ length: 1_500 }, (_, index) => `${index}\n`).join(
      "",
    );
    const limited = limitOutputLines([
      { stream: "stdout", text: "đầu\n" },
      { stream: "stdout", text: many },
      { stream: "stderr", text: "lỗi\n" },
    ]);
    expect(limited.cut).toBe(true);
    const text = limited.chunks.map((chunk) => chunk.text).join("");
    expect(text.split("\n").length - 1).toBeLessThanOrEqual(
      LAVIE_OUTPUT_MAX_LINES,
    );
    expect(text.startsWith("đầu\n0\n")).toBe(true);
    expect(limited.chunks.some((chunk) => chunk.stream === "stderr")).toBe(
      false,
    );
    expect(limitOutputLines([{ stream: "stdout", text: "9\n" }])).toEqual({
      chunks: [{ stream: "stdout", text: "9\n" }],
      cut: false,
    });
  });
});
