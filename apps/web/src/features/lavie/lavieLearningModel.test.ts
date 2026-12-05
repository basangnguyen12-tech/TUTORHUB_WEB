import {
  APIRequestError,
  type LavieActionProposal,
  type LavieArtifactVersionSummary,
  type LavieGeneratedImage,
  type LavieMessageCitation,
  type LavieMistake,
} from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  lavieActionReference,
  lavieArtifactReference,
  lavieImageReference,
} from "./lavieArtifactModel";
import {
  lavieCiteMarker,
  splitSavedAnswer,
  splitStreamingAnswer,
} from "./lavieCitationModel";
import {
  actionDraftOf,
  actionDraftProblems,
  actionErrorKind,
  actionPayloadOf,
  civilFromInstant,
  instantFromCivil,
  isMistakeDue,
  learningErrorKind,
  mistakeDraftFrom,
  mistakeDraftProblems,
  plainAnswerText,
  skillViews,
  validLearningText,
  withDecidedAction,
  type LavieActionDraft,
} from "./lavieLearningModel";

const encoder = new TextEncoder();
const classID = "7d9f0e1a-2b3c-4d5e-8f60-718293a4b5c6";
const announcementID = "4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const pollID = "5e2f3a4b-6c7d-4e8f-9a0b-1c2d3e4f5a6b";
const imageID = "9b2f6c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const fileID = "0f9c2a41-6b0e-4d7c-9a51-2f6e8d3b1c70";

/** The UTF-8 byte offset of `part` in `text` (what the server records). */
function byteOffset(text: string, part: string, from = 0) {
  const index = text.indexOf(part, from);
  if (index < 0) throw new Error(`missing ${part}`);
  return encoder.encode(text.slice(0, index)).byteLength;
}

function announcement(
  overrides: Partial<
    Extract<LavieActionProposal, { kind: "class_announcement" }>
  > = {},
): LavieActionProposal {
  return {
    id: announcementID,
    kind: "class_announcement",
    message_offset: 0,
    payload: {
      content: "Mai kiểm tra 15 phút chương Phân số.",
      title: "Nhắc lớp",
    },
    status: "pending",
    target_class_id: classID,
    version: 1,
    ...overrides,
  };
}

function poll(message_offset: number): LavieActionProposal {
  return {
    id: pollID,
    kind: "class_poll",
    message_offset,
    payload: { options: ["Thứ Bảy", "Chủ Nhật"], question: "Học bù hôm nào?" },
    status: "pending",
    target_class_id: classID,
    version: 1,
  };
}

function session(starts_at: string, ends_at: string, timezone: string) {
  return {
    id: "6f3a4b5c-7d8e-4f90-a1b2-c3d4e5f6a7b8",
    kind: "class_session",
    message_offset: 0,
    payload: { ends_at, starts_at, timezone, title: "Ôn tập Phân số" },
    status: "pending",
    target_class_id: classID,
    version: 1,
  } satisfies LavieActionProposal;
}

function names(parts: ReturnType<typeof splitSavedAnswer>["parts"]) {
  return parts.map((part) => {
    switch (part.kind) {
      case "text":
        return part.text;
      case "artifact":
        return `artifact:${part.ref.key}@${part.ref.version}`;
      case "image":
        return `image:${part.image.imageID}`;
      case "action":
        return `action:${part.proposal.id}`;
    }
  });
}

describe("LAVIE-07B action tokens at verified UTF-8 offsets", () => {
  it("turns only the server line at a multi-byte offset into a card", () => {
    const line = lavieActionReference(announcementID);
    const content = `Đề xuất thông báo cho lớp “Toán 7A” ✏️:${line}Bạn kiểm tra rồi bấm Xác nhận nhé.`;
    const proposal = announcement({
      message_offset: byteOffset(content, line),
    });
    const { parts } = splitSavedAnswer(content, [], [], [], [proposal]);
    expect(names(parts)).toEqual([
      "Đề xuất thông báo cho lớp “Toán 7A” ✏️:",
      `action:${announcementID}`,
      "Bạn kiểm tra rồi bấm Xác nhận nhé.",
    ]);
    // A UTF-16 index instead of the byte offset is not the server's line.
    const wrong = announcement({ message_offset: content.indexOf(line) });
    expect(
      splitSavedAnswer(content, [], [], [], [wrong]).parts.some(
        (part) => part.kind === "action",
      ),
    ).toBe(false);
  });

  it("keeps a model-written or look-alike action token as plain text", () => {
    const fake = `Ví dụ: [[action:${announcementID}]] trong câu.`;
    const line = lavieActionReference(pollID);
    const content = `${fake}${line}`;
    const parts = splitSavedAnswer(
      content,
      [],
      [],
      [],
      [
        // An unknown id at the real line, and a real id pointing mid-sentence.
        { ...poll(byteOffset(content, line)), id: imageID },
        announcement({ message_offset: byteOffset(content, "[[action:") }),
      ],
    ).parts;
    expect(parts.every((part) => part.kind === "text")).toBe(true);
    expect(names(parts).join("")).toBe(content);
  });

  it("places artifacts, citations, pictures and actions together", () => {
    const artifact = lavieArtifactReference("phan-so", 2);
    const cite = `[[cite:${fileID}#p4]]`;
    const image = lavieImageReference(imageID);
    const first = lavieActionReference(announcementID);
    const second = lavieActionReference(pollID);
    const content = `Mở đầu tiếng Việt ${cite} đây.${artifact}Hình minh hoạ:${image}Đề xuất:${first}${second}Hết.`;
    const summary = {
      artifact_id: "f1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c53",
      bytes: 10,
      created_at: "2026-12-03T08:00:00Z",
      key: "phan-so",
      message_id: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5e",
      message_offset: byteOffset(content, artifact),
      sha256: "0".repeat(64),
      title: "Phân số",
      type: "html",
      valid: true,
      version: 2,
    } satisfies LavieArtifactVersionSummary;
    const citation: LavieMessageCitation = {
      display_name: "Toán 7.pdf",
      file_id: fileID,
      message_offset: byteOffset(content, cite),
      page: 4,
    };
    const picture: LavieGeneratedImage = {
      ai_generated: true,
      aspect_ratio: "1:1",
      height_px: 1024,
      image_id: imageID,
      media_type: "image/png",
      message_offset: byteOffset(content, image),
      sha256: "1".repeat(64),
      size_bytes: 2048,
      width_px: 1024,
    };
    const actions = [
      announcement({ message_offset: byteOffset(content, first) }),
      poll(byteOffset(content, second)),
      // The same proposal twice is one card.
      announcement({ message_offset: byteOffset(content, first) }),
    ];
    const { citations, parts } = splitSavedAnswer(
      content,
      [summary],
      [citation],
      [picture],
      actions,
    );
    expect(names(parts)).toEqual([
      `Mở đầu tiếng Việt ${lavieCiteMarker(0)} đây.`,
      "artifact:phan-so@2",
      "Hình minh hoạ:",
      `image:${imageID}`,
      "Đề xuất:",
      `action:${announcementID}`,
      `action:${pollID}`,
      "Hết.",
    ]);
    expect(citations).toHaveLength(1);
  });

  it("blanks an action line while streaming without moving anchors", () => {
    const line = lavieActionReference(announcementID);
    const artifact = lavieArtifactReference("demo", 1);
    const text = `Đề xuất:${line}Sau đó${artifact}cuối`;
    const anchor = text.indexOf(artifact);
    const streaming = splitStreamingAnswer(
      text,
      [
        {
          anchor,
          artifactID: "f1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c53",
          key: "demo",
          status: "complete",
          title: "Demo",
          type: "html",
          valid: true,
          version: 1,
        },
      ],
      () => null,
      true,
    );
    const joined = streaming.parts
      .map((part) => (part.kind === "text" ? part.text : `<${part.kind}>`))
      .join("");
    expect(joined).not.toContain("[[action:");
    expect(joined).toContain("<artifact>");
    // A token still arriving at the end is hidden too.
    const partial = splitStreamingAnswer(
      `Đề xuất:\n[[action:${announcementID.slice(0, 10)}`,
      [],
      () => null,
      true,
    );
    expect(partial.parts).toEqual([{ kind: "text", text: "Đề xuất:" }]);
  });
});

describe("LAVIE-07B action drafts and payloads", () => {
  it("sends an announcement without null, empty title or false pin", () => {
    const draft = actionDraftOf(announcement());
    expect(actionDraftProblems(draft)).toEqual([]);
    const edited: LavieActionDraft = {
      ...draft,
      content: "  Nội dung mới  ",
      kind: "class_announcement",
      pin: false,
      title: "   ",
    } as LavieActionDraft;
    const payload = actionPayloadOf(edited);
    expect(payload).toEqual({ content: "Nội dung mới" });
    expect(JSON.stringify(payload)).not.toContain("null");
    expect(
      actionPayloadOf({ ...edited, pin: true } as LavieActionDraft),
    ).toEqual({ content: "Nội dung mới", pin_on_create: true });
    expect(
      actionDraftProblems({
        content: "",
        kind: "class_announcement",
        pin: false,
        title: "x".repeat(121),
      }),
    ).toEqual(["title", "content"]);
  });

  it("checks poll options: count, length and case-insensitive duplicates", () => {
    const base = actionDraftOf(poll(0));
    if (base.kind !== "class_poll") throw new Error("poll expected");
    expect(actionDraftProblems(base)).toEqual([]);
    expect(
      actionDraftProblems({ ...base, options: ["Thứ Bảy", " thứ bảy "] }),
    ).toEqual(["optionDuplicate"]);
    expect(actionDraftProblems({ ...base, options: ["Một"] })).toEqual([
      "optionCount",
    ]);
    expect(
      actionDraftProblems({
        ...base,
        options: Array.from({ length: 11 }, (_, i) => `PA ${i}`),
      }),
    ).toEqual(["optionCount"]);
    expect(actionDraftProblems({ ...base, options: ["A", ""] })).toEqual([
      "option",
    ]);
    expect(actionPayloadOf({ ...base, options: [" A ", "B"] })).toEqual({
      options: ["A", "B"],
      question: "Học bù hôm nào?",
    });
  });

  it("shows session times in the proposal zone and re-emits its offset", () => {
    const draft = actionDraftOf(
      session(
        "2026-12-10T19:00:00+07:00",
        "2026-12-10T20:30:00+07:00",
        "Asia/Ho_Chi_Minh",
      ),
    );
    expect(draft).toMatchObject({
      end: "2026-12-10T20:30",
      start: "2026-12-10T19:00",
    });
    expect(actionPayloadOf(draft)).toEqual({
      ends_at: "2026-12-10T20:30:00+07:00",
      starts_at: "2026-12-10T19:00:00+07:00",
      timezone: "Asia/Ho_Chi_Minh",
      title: "Ôn tập Phân số",
    });
    if (draft.kind !== "class_session") throw new Error("session expected");
    expect(actionDraftProblems({ ...draft, end: draft.start })).toEqual([
      "range",
    ]);
    expect(actionDraftProblems({ ...draft, end: "2026-12-11T20:30" })).toEqual([
      "range",
    ]);
  });

  it("uses the IANA offset at each instant (daylight saving)", () => {
    const zone = "America/New_York";
    expect(instantFromCivil("2026-07-01T09:00", zone)).toBe(
      "2026-07-01T09:00:00-04:00",
    );
    expect(instantFromCivil("2026-01-15T09:00", zone)).toBe(
      "2026-01-15T09:00:00-05:00",
    );
    // 02:30 does not exist on the spring-forward night.
    expect(instantFromCivil("2026-03-08T02:30", zone)).toBeNull();
    expect(instantFromCivil("not a time", zone)).toBeNull();
    expect(civilFromInstant("2026-07-01T13:00:00Z", zone)).toBe(
      "2026-07-01T09:00",
    );
    expect(civilFromInstant("2026-12-10T12:00:00Z", "Asia/Ho_Chi_Minh")).toBe(
      "2026-12-10T19:00",
    );
  });

  it("replaces the decided copy in a cached thread", () => {
    const pending = announcement();
    const detail = {
      messages: [{ action_proposals: [pending], id: "m1" }, { id: "m2" }],
      thread: { id: "t1" },
    } as unknown as Parameters<typeof withDecidedAction>[0];
    const decided = { ...pending, status: "confirmed" as const, version: 2 };
    const next = withDecidedAction(detail, "m1", decided);
    expect(next.messages[0]?.action_proposals?.[0]).toEqual(decided);
    expect(next.messages[1]).toBe(detail.messages[1]);
  });

  it("maps decision errors to what the card says", () => {
    const problem = (status: number, code?: string) =>
      new APIRequestError(
        status,
        code
          ? { code, detail: "", status, title: "", type: "about:blank" }
          : undefined,
      );
    expect(actionErrorKind(problem(403))).toBe("forbidden");
    expect(actionErrorKind(problem(403, "exam_locked"))).toBe("exam");
    expect(actionErrorKind(problem(409, "proposal_already_decided"))).toBe(
      "decided",
    );
    expect(actionErrorKind(problem(409, "version_conflict"))).toBe("conflict");
    expect(actionErrorKind(problem(422, "content_blocked"))).toBe("blocked");
    expect(actionErrorKind(problem(422, "validation_error"))).toBe("invalid");
    expect(actionErrorKind(problem(404))).toBe("missing");
    expect(actionErrorKind(new TypeError("offline"))).toBe("unavailable");
  });
});

describe("LAVIE-07B skills, memory and notebook helpers", () => {
  it("lists skills with their icon, label and outcome", () => {
    expect(
      skillViews([
        { item_count: 3, skill: "list_upcoming_schedule", status: "completed" },
        { item_count: 0, skill: "list_my_classes", status: "denied" },
        { item_count: 0, skill: "list_class_pins_and_polls", status: "failed" },
      ]),
    ).toEqual([
      {
        count: 3,
        icon: "schedule",
        label: "lavie.skillSchedule",
        status: "completed",
      },
      {
        count: 0,
        icon: "classes",
        label: "lavie.skillClasses",
        status: "denied",
      },
      { count: 0, icon: "board", label: "lavie.skillBoard", status: "failed" },
    ]);
    expect(skillViews(undefined)).toEqual([]);
  });

  it("counts characters, not UTF-16 units, and refuses control characters", () => {
    expect(validLearningText("🧮".repeat(280), 280)).toBe(true);
    expect(validLearningText("🧮".repeat(281), 280)).toBe(false);
    expect(validLearningText("   ", 280)).toBe(false);
    expect(validLearningText("a\u0007b", 280)).toBe(false);
    expect(validLearningText("dòng 1\ndòng 2", 280)).toBe(true);
  });

  it("counts an entry as due on its Asia/Ho_Chi_Minh calendar day", () => {
    const mistake = (next_review_at: string, archived = false) =>
      ({ archived, next_review_at }) as LavieMistake;
    // 2026-12-04 10:00 in Hồ Chí Minh City.
    const now = Date.parse("2026-12-04T03:00:00Z");
    expect(isMistakeDue(mistake("2026-12-04T16:59:00Z"), now)).toBe(true);
    expect(isMistakeDue(mistake("2026-12-04T17:00:00Z"), now)).toBe(false);
    expect(isMistakeDue(mistake("2026-11-30T00:00:00Z"), now)).toBe(true);
    expect(isMistakeDue(mistake("2026-11-30T00:00:00Z", true), now)).toBe(
      false,
    );
  });

  it("drafts a notebook entry from a tutor turn without tokens", () => {
    const draft = mistakeDraftFrom(
      "Tính 1/2 + 1/3? Mình ra 2/5.",
      `**Chưa đúng**: cần quy đồng.\n[[cite:${fileID}#p2]]\n\`\`\`py\nprint(1)\n\`\`\``,
    );
    expect(draft).toMatchObject({
      mistake_summary: "",
      prompt_summary: "Tính 1/2 + 1/3? Mình ra 2/5.",
      subject: "general",
      topic: "Tính 1/2 + 1/3?",
    });
    expect(draft.correction_hint).toBe("Chưa đúng : cần quy đồng.");
    expect(mistakeDraftProblems(draft)).toEqual(["mistake_summary"]);
    expect(plainAnswerText(`A [[action:${announcementID}]] B`)).toBe("A B");
  });

  it("maps learning write errors", () => {
    const problem = (status: number, code?: string) =>
      new APIRequestError(
        status,
        code
          ? { code, detail: "", status, title: "", type: "about:blank" }
          : undefined,
      );
    expect(learningErrorKind(problem(412))).toBe("version");
    expect(learningErrorKind(problem(409, "learning_limit"))).toBe("limit");
    expect(learningErrorKind(problem(409, "version_conflict"))).toBe(
      "duplicate",
    );
    expect(learningErrorKind(problem(422, "content_blocked"))).toBe("blocked");
    expect(learningErrorKind(problem(422))).toBe("invalid");
    expect(learningErrorKind(problem(403))).toBe("forbidden");
    expect(learningErrorKind(new Error("x"))).toBe("network");
  });
});
