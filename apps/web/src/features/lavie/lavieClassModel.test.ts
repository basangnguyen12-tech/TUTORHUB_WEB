import type { LavieClass, LavieDailyUsage } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  activeExamLock,
  batchIndexPages,
  classLockActive,
  cleanPageText,
  fromDatetimeLocal,
  LAVIE_CLASS_INSTRUCTIONS_BYTES,
  LAVIE_INDEX_BATCH_BYTES,
  LAVIE_INDEX_PAGE_BYTES,
  policyDraftProblem,
  runClassDocuments,
  solveLock,
  toDatetimeLocal,
  utf8Bytes,
  utf8Clip,
  type LavieExamLockView,
} from "./lavieClassModel";

const classID = "8c1f4d2e-3a5b-4c6d-8e7f-9a0b1c2d3e4f";
const fileA = "0f9c2a41-6b0e-4d7c-9a51-2f6e8d3b1c70";
const fileB = "5d1e7b93-2c4a-4f08-8e6d-9b3a0c7f4e21";

function classroom(
  role: LavieClass["role"],
  policy: Partial<LavieClass["policy"]> = {},
): LavieClass {
  return {
    class_code: "TOAN10A",
    class_id: classID,
    class_title: "Toán 10A",
    role,
    policy: {
      allow_full_solutions: true,
      exam_lock_mode: "off",
      exam_lock_until: null,
      version: 1,
      ...policy,
    },
  };
}

function usage(lock?: LavieDailyUsage["active_exam_lock"]): LavieDailyUsage {
  return {
    runs: { used: 1, limit: 50 },
    deep_runs: { used: 0, limit: 5 },
    voice_seconds: { used: 0, limit: 600 },
    images_out: { used: 0, limit: 5 },
    reset_at: "2026-12-04T00:00:00+07:00",
    ...(lock ? { active_exam_lock: lock } : {}),
  };
}

describe("Lavie class rules (LAVIE-04B)", () => {
  it("counts and clips UTF-8 without splitting a character", () => {
    expect(utf8Bytes("ệ")).toBe(3);
    expect(utf8Clip("ệệệ", 8)).toBe("ệệ");
    expect(utf8Clip("📐a", 3)).toBe("");
    const nul = String.fromCharCode(0);
    const raw = ["  a", nul, "b ", "\r\n\n\n\nc\t\t d "].join("");
    expect(cleanPageText(raw, 100)).toBe("a b\n\nc d");
  });

  it("batches index pages by 150 pages and 600 KiB, in order, up to page 300", () => {
    const pages = Array.from({ length: 320 }, (_, index) => ({
      page_number: 320 - index,
      text: index % 2 ? "" : `Trang ${320 - index}`,
    }));
    const batches = batchIndexPages(pages);
    expect(batches.map((batch) => batch.length)).toEqual([150, 150]);
    expect(batches[0]?.[0]?.page_number).toBe(1);
    expect(batches[1]?.at(-1)?.page_number).toBe(300);
    // Empty pages are sent too, so the index counts them.
    expect(batches.flat().filter((page) => page.text === "")).toHaveLength(150);

    const heavy = Array.from({ length: 50 }, (_, index) => ({
      page_number: index + 1,
      // 6000 × 3 bytes, clipped to 16 KiB per page.
      text: "ệ".repeat(6000),
    }));
    const byBytes = batchIndexPages(heavy);
    for (const batch of byBytes) {
      const bytes = batch.reduce((sum, page) => sum + utf8Bytes(page.text), 0);
      expect(bytes).toBeLessThanOrEqual(LAVIE_INDEX_BATCH_BYTES);
      for (const page of batch)
        expect(utf8Bytes(page.text)).toBeLessThanOrEqual(
          LAVIE_INDEX_PAGE_BYTES,
        );
    }
    expect(byBytes.flat()).toHaveLength(50);
    expect(byBytes.length).toBeGreaterThan(1);
  });

  it("sends indexed documents by ID and ranks read pages within 200 KiB", () => {
    const documents = runClassDocuments(
      [
        { fileID: fileA, pages: null },
        {
          fileID: fileB,
          pages: [
            { page_number: 1, text: "Mở đầu" },
            { page_number: 2, text: "Định lý Pi-ta-go cho tam giác vuông" },
            { page_number: 3, text: "x".repeat(150) },
            { page_number: 301, text: "Pi-ta-go ngoài phạm vi" },
            { page_number: 4, text: "   " },
          ],
        },
      ],
      "Chứng minh định lý Pi-ta-go?",
      120,
    );
    expect(documents).toEqual([
      { file_id: fileA },
      {
        file_id: fileB,
        pages: [
          { page_number: 1, text: "Mở đầu" },
          { page_number: 2, text: "Định lý Pi-ta-go cho tam giác vuông" },
        ],
      },
    ]);
  });

  it("times the exam lock from the fetch, not from the device clock", () => {
    const fetchedAt = 1_000_000;
    const lock = activeExamLock(
      usage({
        class_id: classID,
        class_title: "Toán 10A",
        mode: "locked",
        remaining_seconds: 600,
        // A device clock hours off would read this as already over.
        until: "2020-01-01T00:00:00Z",
      }),
      fetchedAt,
      null,
      fetchedAt + 1000,
    );
    expect(lock).toEqual({
      classID,
      classTitle: "Toán 10A",
      mode: "locked",
      until: fetchedAt + 600_000,
    });
    expect(
      activeExamLock(usage(), fetchedAt, null, fetchedAt + 1000),
    ).toBeNull();
    // A lock seen on send (403) holds until the usage is refetched, and a
    // full lock wins over hints only.
    const fallback: LavieExamLockView = {
      classID,
      classTitle: "Toán 10A",
      mode: "locked",
      until: fetchedAt + 60_000,
    };
    const hints = usage({
      class_id: classID,
      class_title: "Toán 10A",
      mode: "hints_only",
      remaining_seconds: 3600,
      until: "2026-12-03T10:00:00Z",
    });
    expect(activeExamLock(hints, fetchedAt, fallback, fetchedAt)?.mode).toBe(
      "locked",
    );
    expect(
      activeExamLock(hints, fetchedAt, fallback, fetchedAt + 61_000)?.mode,
    ).toBe("hints_only");
  });

  it("locks full solutions for students only, with the reason", () => {
    const strict = classroom("student", { allow_full_solutions: false });
    expect(
      solveLock({
        organizationLocked: false,
        examLock: null,
        classroom: strict,
        serverRefused: false,
      }),
    ).toEqual({ kind: "class", classTitle: "Toán 10A" });
    // Staff of the same class keep full solutions.
    expect(
      solveLock({
        organizationLocked: false,
        examLock: null,
        classroom: classroom("staff", { allow_full_solutions: false }),
        serverRefused: false,
      }),
    ).toBeNull();
    expect(
      solveLock({
        organizationLocked: false,
        examLock: {
          classID,
          classTitle: "Toán 10A",
          mode: "hints_only",
          until: Date.now() + 60_000,
        },
        classroom: null,
        serverRefused: false,
      }),
    ).toEqual({ kind: "exam", classTitle: "Toán 10A" });
    expect(
      solveLock({
        organizationLocked: true,
        examLock: null,
        classroom: strict,
        serverRefused: false,
      }),
    ).toEqual({ kind: "organization" });
    expect(
      solveLock({
        organizationLocked: false,
        examLock: null,
        classroom: classroom("student"),
        serverRefused: true,
      }),
    ).toEqual({ kind: "server" });
  });

  it("shows a class lock badge only while its policy lock lasts", () => {
    const now = Date.parse("2026-12-03T08:00:00Z");
    expect(
      classLockActive(
        classroom("student", {
          exam_lock_mode: "locked",
          exam_lock_until: "2026-12-03T09:00:00Z",
        }),
        now,
      ),
    ).toBe(true);
    expect(
      classLockActive(
        classroom("student", {
          exam_lock_mode: "hints_only",
          exam_lock_until: "2026-12-03T07:00:00Z",
        }),
        now,
      ),
    ).toBe(false);
    expect(classLockActive(classroom("student"), now)).toBe(false);
  });

  it("validates the policy form: 2048 bytes and an end time in the future", () => {
    const now = Date.parse("2026-12-03T08:00:00Z");
    const base = {
      allowFullSolutions: true,
      instructions: "",
      mode: "off" as const,
      until: "",
    };
    const fits =
      "ệ".repeat(LAVIE_CLASS_INSTRUCTIONS_BYTES / 4) + "a".repeat(512);
    expect(utf8Bytes(fits)).toBe(LAVIE_CLASS_INSTRUCTIONS_BYTES);
    expect(policyDraftProblem({ ...base, instructions: fits }, now)).toBeNull();
    expect(policyDraftProblem({ ...base, instructions: `${fits}a` }, now)).toBe(
      "tooLong",
    );
    expect(policyDraftProblem({ ...base, mode: "locked" }, now)).toBe(
      "untilMissing",
    );
    expect(
      policyDraftProblem(
        { ...base, mode: "locked", until: toDatetimeLocal(now - 60_000) },
        now,
      ),
    ).toBe("untilPast");
    const later = toDatetimeLocal(now + 45 * 60_000);
    expect(
      policyDraftProblem({ ...base, mode: "hints_only", until: later }, now),
    ).toBeNull();
    expect(fromDatetimeLocal(later)).toBe(
      Math.floor((now + 45 * 60_000) / 60_000) * 60_000,
    );
    expect(fromDatetimeLocal("not a date")).toBeNaN();
  });
});
