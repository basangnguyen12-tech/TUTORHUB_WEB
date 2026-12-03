import type {
  LavieAttachment,
  LavieDailyUsage,
  LavieGeneratedImage,
  LavieToolExecution,
} from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CodeRunResult } from "../classroom-tools/sandbox/sandboxRunner";
import { utf8ByteLength } from "./lavieArtifactModel";
import { splitSavedAnswer, splitStreamingAnswer } from "./lavieCitationModel";
import {
  cachedLavieDataFile,
  clearLavieDataFiles,
  lavieDataFileAliases,
  seedLavieDataFile,
  setLavieDataScope,
} from "./lavieDataFiles";
import {
  lavieImageAllowance,
  lavieImageFileName,
  suggestsLavieImage,
} from "./lavieImageModel";
import {
  LaviePythonCancelled,
  loadLavieDataFiles,
  toolOutcome,
} from "./laviePythonTool";
import { liveToolViews, savedToolViews } from "./lavieToolViews";

const imageID = "9b2f6c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const otherID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function attachment(
  id: string,
  kind: LavieAttachment["kind"],
  media_type: string,
): LavieAttachment {
  return {
    display_name: `Tệp riêng ${id}.bin`,
    id,
    kind,
    media_type,
    size_bytes: 10,
    status: "ready",
    version: 1,
  };
}

function image(
  offset: number,
  overrides: Partial<LavieGeneratedImage> = {},
): LavieGeneratedImage {
  return {
    ai_generated: true,
    aspect_ratio: "16:9",
    height_px: 90,
    image_id: imageID,
    media_type: "image/png",
    message_offset: offset,
    sha256: "a".repeat(64),
    size_bytes: 2048,
    width_px: 160,
    ...overrides,
  };
}

afterEach(() => {
  clearLavieDataFiles();
});

describe("LAVIE-06B data file aliases", () => {
  it("numbers data files like the server and skips the others", () => {
    const aliases = lavieDataFileAliases([
      attachment("a", "image", "image/png"),
      attachment("b", "text", "text/csv"),
      attachment("c", "pdf", "application/pdf"),
      attachment(
        "d",
        "spreadsheet",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ),
      attachment(
        "e",
        "document",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
      attachment("f", "text", "application/json"),
      attachment("g", "code", "text/x-python"),
      attachment("h", "text", "text/plain"),
    ]);
    expect(aliases).toEqual([
      { attachmentID: "b", name: "data-1.csv" },
      { attachmentID: "d", name: "data-2.xlsx" },
      { attachmentID: "f", name: "data-3.json" },
      { attachmentID: "h", name: "data-4.txt" },
    ]);
    // The user's own file names never become sandbox paths.
    expect(JSON.stringify(aliases)).not.toContain("Tệp riêng");
  });

  it("keeps just-attached bytes per tenant and forgets them on a switch", () => {
    setLavieDataScope("t1:u1");
    const blob = new Blob(["x,y\n1,2\n"], { type: "text/csv" });
    seedLavieDataFile("t1", attachment("b", "text", "text/csv"), blob);
    // Pictures are never kept for Python.
    seedLavieDataFile(
      "t1",
      attachment("a", "image", "image/png"),
      new Blob(["png"]),
    );
    expect(cachedLavieDataFile("t1", "b")).toBe(blob);
    expect(cachedLavieDataFile("t2", "b")).toBeNull();
    expect(cachedLavieDataFile("t1", "a")).toBeNull();
    setLavieDataScope("t1:u1");
    expect(cachedLavieDataFile("t1", "b")).toBe(blob);
    setLavieDataScope("t2:u1");
    expect(cachedLavieDataFile("t1", "b")).toBeNull();
  });

  it("loads cached bytes first and downloads the rest", async () => {
    setLavieDataScope("t1:u1");
    seedLavieDataFile(
      "t1",
      attachment("b", "text", "text/csv"),
      new Blob(["a,b\n"], { type: "text/csv" }),
    );
    const fetcher = vi.fn(async () => new Blob(["{}"]));
    const signal = new AbortController().signal;
    const files = await loadLavieDataFiles(
      "t1",
      [
        attachment("b", "text", "text/csv"),
        attachment("f", "text", "application/json"),
        attachment("a", "image", "image/png"),
      ],
      signal,
      fetcher,
    );
    expect(files.map((file) => file.name)).toEqual([
      "data-1.csv",
      "data-2.json",
    ]);
    expect(new TextDecoder().decode(files[0]?.bytes)).toBe("a,b\n");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("t1", "f", signal);
  });
});

function run(
  status: CodeRunResult["status"],
  output: CodeRunResult["output"] = [],
  truncated = false,
): CodeRunResult {
  return { durationMs: 1234, lineCount: 1, output, status, truncated };
}

describe("LAVIE-06B tool results", () => {
  it("maps sandbox outcomes onto the server's statuses", () => {
    expect(
      toolOutcome(
        run("ok", [
          { stream: "stdout", text: "n=3\n" },
          { stream: "stderr", text: "warn\n" },
        ]),
        42.4,
      ),
    ).toEqual({
      result: {
        duration_ms: 42,
        status: "completed",
        stderr: "warn\n",
        stdout: "n=3\n",
      },
      truncated: false,
    });
    expect(toolOutcome(run("timeout"), 5001).result).toMatchObject({
      duration_ms: 5001,
      status: "timed_out",
    });
    expect(toolOutcome(run("error"), null).result).toMatchObject({
      duration_ms: 1234,
      status: "error",
    });
    const cut = toolOutcome(
      run("truncated", [{ stream: "stdout", text: "x" }], true),
      10,
    );
    expect(cut.truncated).toBe(true);
    expect(cut.result.status).toBe("error");
    expect(cut.result.stderr).toContain("Output limit");
    expect(toolOutcome(run("crashed"), 1).result.stderr).toContain(
      "stopped unexpectedly",
    );
    // Durations stay within the contract (0..15000 ms).
    expect(toolOutcome(run("ok"), 99_999).result.duration_ms).toBe(15_000);
    expect(() => toolOutcome(run("stopped"), 1)).toThrow(LaviePythonCancelled);
  });

  it("shows saved rounds as they were, with the cut inferred", () => {
    const executions: LavieToolExecution[] = [
      {
        call_id: "call_2",
        code: "print(2)",
        duration_ms: 20,
        round: 2,
        status: "timed_out",
        stderr_excerpt: "",
        stdout_excerpt: "a".repeat(65_536),
        tool_name: "run_python",
      },
      {
        call_id: "call_1",
        code: "print(1)",
        duration_ms: 10,
        purpose: "Tính thống kê mô tả",
        round: 1,
        status: "completed",
        stderr_excerpt: "",
        stdout_excerpt: "1\n",
        tool_name: "run_python",
      },
    ];
    const views = savedToolViews(executions);
    expect(
      views.map((view) => [view.round, view.state, view.truncated]),
    ).toEqual([
      [1, "completed", false],
      [2, "timed_out", true],
    ]);
    expect(views[0]?.purpose).toBe("Tính thống kê mô tả");
    expect(savedToolViews(undefined)).toEqual([]);
    expect(
      liveToolViews([
        {
          callID: "c",
          code: "x",
          durationMs: null,
          purpose: null,
          round: 1,
          status: "submitting",
          stderr: "",
          stdout: "",
          submitFailed: false,
          truncated: false,
        },
      ])[0]?.state,
    ).toBe("running");
  });
});

describe("LAVIE-06B picture tokens", () => {
  const reference = `\n[[image:${imageID}]]\n`;

  it("places a saved picture only at its exact UTF-8 offset", () => {
    // Vietnamese, an emoji (4 bytes, 2 UTF-16 units) and math before it.
    const before = "Sơ đồ quang hợp 🌿 với $6CO_2 + 6H_2O \\to C_6H_{12}O_6$:";
    const after = "Giải thích: lá hấp thụ ánh sáng.";
    const content = `${before}${reference}${after}`;
    const { parts } = splitSavedAnswer(
      content,
      [],
      [],
      [image(utf8ByteLength(before))],
    );
    expect(parts.map((part) => part.kind)).toEqual(["text", "image", "text"]);
    expect(parts[0]).toEqual({ kind: "text", text: before });
    expect(parts[1]).toEqual({
      image: {
        aspectRatio: "16:9",
        height: 90,
        imageID,
        sizeBytes: 2048,
        width: 160,
      },
      kind: "image",
    });
    expect(parts[2]).toEqual({ kind: "text", text: after });
  });

  it("keeps look-alike tokens as text", () => {
    const fake = `Ví dụ cú pháp: [[image:${imageID}]] không phải ảnh.`;
    const content = `${fake}${reference}Hết.`;
    // The recorded offset is the real line; the inline example stays text.
    const { parts } = splitSavedAnswer(
      content,
      [],
      [],
      [image(utf8ByteLength(fake))],
    );
    expect(parts.map((part) => part.kind)).toEqual(["text", "image", "text"]);
    expect(parts[0]).toEqual({ kind: "text", text: fake });

    // A wrong offset, another picture's ID or no record at all: text only.
    for (const images of [
      [image(utf8ByteLength(fake) + 1)],
      [image(utf8ByteLength(fake), { image_id: otherID })],
      [],
      undefined,
    ]) {
      const result = splitSavedAnswer(content, [], [], images);
      expect(result.parts.every((part) => part.kind === "text")).toBe(true);
      expect(
        result.parts.map((part) => (part.kind === "text" ? part.text : "")),
      ).toEqual([content]);
    }
  });

  it("anchors the streamed picture at its line, or keeps it pending", () => {
    const text = `Đây là ảnh 😀:${reference}Xong.`;
    const anchor = "Đây là ảnh 😀:".length;
    const ref = {
      aspectRatio: "1:1" as const,
      height: 96,
      imageID,
      sizeBytes: 100,
      width: 96,
    };
    const anchored = splitStreamingAnswer(text, [], () => null, true, {
      ...ref,
      anchor,
    });
    expect(anchored.parts.map((part) => part.kind)).toEqual([
      "text",
      "image",
      "text",
    ]);
    // Not yet in the text: shown after it.
    const pending = splitStreamingAnswer("Đang viết…", [], () => null, true, {
      ...ref,
      anchor: null,
    });
    expect(pending.parts.map((part) => part.kind)).toEqual(["text", "image"]);
    // An anchor that does not point at the line is ignored.
    const wrong = splitStreamingAnswer(text, [], () => null, false, {
      ...ref,
      anchor: anchor + 1,
    });
    expect(wrong.parts.every((part) => part.kind === "text")).toBe(true);
  });
});

describe("LAVIE-06B picture model", () => {
  const usage = (used: number, limit = 5): LavieDailyUsage =>
    ({
      deep_runs: { limit: 5, used: 0 },
      images_out: { limit, used },
      reset_at: "2026-12-04T17:00:00Z",
      runs: { limit: 50, used: 1 },
      voice_seconds: { limit: 600, used: 0 },
    }) as LavieDailyUsage;

  it("counts the pictures left and when they come back", () => {
    expect(lavieImageAllowance(usage(2))).toEqual({
      limit: 5,
      remaining: 3,
      resetAt: Date.parse("2026-12-04T17:00:00Z"),
    });
    expect(lavieImageAllowance(usage(7))?.remaining).toBe(0);
    expect(lavieImageAllowance(undefined)).toBeNull();
  });

  it("recognises a picture suggestion and names downloads", () => {
    const answer = {
      content: "Gợi ý mô tả ảnh. Chọn 🎨 Tạo ảnh để xác nhận.",
      generated_images: [],
      status: "complete" as const,
    };
    expect(suggestsLavieImage(answer)).toBe(true);
    expect(
      suggestsLavieImage({ ...answer, generated_images: [image(0)] }),
    ).toBe(false);
    expect(suggestsLavieImage({ ...answer, status: "streaming" })).toBe(false);
    expect(suggestsLavieImage({ ...answer, content: "Không có ảnh." })).toBe(
      false,
    );
    expect(lavieImageFileName(imageID)).toBe("lavie-image-9b2f6c1e.png");
  });
});
