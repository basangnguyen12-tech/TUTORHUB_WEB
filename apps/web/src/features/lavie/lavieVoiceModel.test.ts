import { APIRequestError, type LavieDailyUsage } from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  appendTranscript,
  classifyVoiceFailure,
  completionTurns,
  insertDictation,
  lavieVoiceEnabled,
  LAVIE_VOICE_MAX_TURNS,
  LAVIE_VOICE_TURN_BYTES,
  levelOf,
  liveVoiceMode,
  micProblem,
  parseVoiceEvent,
  retryableVoiceFailure,
  voiceAllowance,
  type LavieVoiceTurn,
} from "./lavieVoiceModel";
import { utf8Length } from "./lavieSpeechNormalizer";

function problem(status: number, code: string, detail = "", retry?: number) {
  return new APIRequestError(
    status,
    { code, detail, status, title: code, type: "about:blank" },
    retry,
  );
}

function usage(used: number, limit: number): LavieDailyUsage {
  return {
    deep_runs: { limit: 5, used: 0 },
    reset_at: "2026-12-04T00:00:00+07:00",
    runs: { limit: 50, used: 1 },
    voice_seconds: { limit, used },
    images_out: { used: 0, limit: 5 },
  };
}

describe("lavieVoiceModel", () => {
  it("shows voice only when lavie_ai and lavie_voice are both on", () => {
    const on = { configured_enabled: true, enabled: true };
    const off = { configured_enabled: true, enabled: false };
    expect(lavieVoiceEnabled(undefined)).toBe(false);
    expect(lavieVoiceEnabled({ lavie_ai: on, lavie_voice: off } as never)).toBe(
      false,
    );
    expect(lavieVoiceEnabled({ lavie_ai: off, lavie_voice: on } as never)).toBe(
      false,
    );
    expect(lavieVoiceEnabled({ lavie_ai: on, lavie_voice: on } as never)).toBe(
      true,
    );
  });

  it("derives the voice allowance (never negative, 15 s for live)", () => {
    expect(voiceAllowance(undefined)).toBeNull();
    expect(voiceAllowance(usage(100, 600))).toMatchObject({
      canDictate: true,
      canTalk: true,
      remainingSeconds: 500,
    });
    expect(voiceAllowance(usage(590, 600))).toMatchObject({
      canDictate: true,
      canTalk: false,
      remainingSeconds: 10,
    });
    expect(voiceAllowance(usage(700, 600))).toMatchObject({
      canDictate: false,
      canTalk: false,
      remainingSeconds: 0,
    });
    expect(voiceAllowance(usage(0, 600))?.resetAt).toBe(
      Date.parse("2026-12-04T00:00:00+07:00"),
    );
  });

  it("maps the chat mode to a live mode that respects solve locks", () => {
    expect(liveVoiceMode("solve", "student", false)).toBe("solve");
    expect(liveVoiceMode("solve", "student", true)).toBe("tutor");
    expect(liveVoiceMode("tutor", "teacher", false)).toBe("tutor");
    expect(liveVoiceMode("deep", "student", false)).toBe("tutor");
    expect(liveVoiceMode("deep", "teacher", false)).toBe("solve");
    expect(liveVoiceMode("deep", "teacher", true)).toBe("tutor");
  });

  it("classifies the voice API errors", () => {
    expect(
      classifyVoiceFailure(
        problem(422, "content_blocked", "Gọi Tổng đài 111 để được hỗ trợ."),
      ),
    ).toEqual({
      kind: "blocked",
      message: "Gọi Tổng đài 111 để được hỗ trợ.",
    });
    expect(
      classifyVoiceFailure(problem(429, "quota_exceeded", "", 90)),
    ).toEqual({ kind: "quota", retryAfterSeconds: 90 });
    expect(classifyVoiceFailure(problem(403, "exam_locked", "", 300))).toEqual({
      kind: "exam_locked",
      retryAfterSeconds: 300,
    });
    expect(
      classifyVoiceFailure(problem(403, "solve_disabled_by_class_policy")),
    ).toEqual({ kind: "solve_disabled" });
    expect(classifyVoiceFailure(problem(403, "feature_disabled"))).toEqual({
      kind: "disabled",
    });
    expect(classifyVoiceFailure(problem(503, "tts_unavailable"))).toEqual({
      kind: "tts_unavailable",
    });
    expect(
      classifyVoiceFailure(problem(503, "lavie_budget_exhausted")),
    ).toEqual({ kind: "budget" });
    expect(classifyVoiceFailure(problem(409, "voice_session_active"))).toEqual({
      kind: "session_active",
    });
    expect(classifyVoiceFailure(problem(422, "audio_too_long"))).toEqual({
      kind: "too_long",
    });
    expect(classifyVoiceFailure(problem(422, "invalid_audio_format"))).toEqual({
      kind: "bad_audio",
    });
    expect(classifyVoiceFailure(new TypeError("Failed to fetch"))).toEqual({
      kind: "network",
    });
    expect(retryableVoiceFailure({ kind: "network" })).toBe(true);
    expect(retryableVoiceFailure({ kind: "quota", retryAfterSeconds: 1 })).toBe(
      true,
    );
    expect(retryableVoiceFailure({ kind: "blocked", message: "" })).toBe(false);
  });

  it("tells microphone problems apart", () => {
    expect(micProblem(new DOMException("x", "NotAllowedError"))).toBe("denied");
    expect(micProblem(new DOMException("x", "NotFoundError"))).toBe("missing");
    expect(micProblem(new DOMException("x", "NotReadableError"))).toBe("busy");
    expect(micProblem(new Error("x"))).toBe("unsupported");
  });

  it("inserts dictation at the caret or the end, never over typed text", () => {
    expect(insertDictation("", "Xin chào")).toEqual({
      caret: 8,
      value: "Xin chào",
    });
    expect(insertDictation("Giải giúp em", "bài này")).toEqual({
      caret: 20,
      value: "Giải giúp em bài này",
    });
    // At the caret, with spaces on both sides where needed.
    expect(insertDictation("Giải em", "giúp", 4, 4)).toEqual({
      caret: 9,
      value: "Giải giúp em",
    });
    // Before punctuation no trailing space is added.
    expect(insertDictation("Cảm ơn.", "Lavie", 6, 6).value).toBe(
      "Cảm ơn Lavie.",
    );
    // Empty recognition changes nothing.
    expect(insertDictation("abc", "   ", 1, 1)).toEqual({
      caret: 1,
      value: "abc",
    });
  });

  it("parses only the two transcript deltas of oai-events", () => {
    expect(
      parseVoiceEvent(
        JSON.stringify({
          delta: "Xin ",
          item_id: "i1",
          type: "session.input_transcript.delta",
        }),
      ),
    ).toEqual({ delta: "Xin ", key: "i1", role: "user" });
    expect(
      parseVoiceEvent({
        type: "session.output_transcript.delta",
        text: "Chào",
      }),
    ).toEqual({ delta: "Chào", key: null, role: "assistant" });
    expect(parseVoiceEvent({ type: "session.updated" })).toBeNull();
    expect(parseVoiceEvent("{not json")).toBeNull();
    expect(parseVoiceEvent(42)).toBeNull();
  });

  it("builds turns from deltas within the /complete limits", () => {
    let turns: LavieVoiceTurn[] = [];
    turns = appendTranscript(turns, { delta: "Em ", key: "a", role: "user" });
    turns = appendTranscript(turns, { delta: "hỏi", key: "a", role: "user" });
    turns = appendTranscript(turns, {
      delta: "Được",
      key: "b",
      role: "assistant",
    });
    turns = appendTranscript(turns, {
      delta: " chứ.",
      key: null,
      role: "assistant",
    });
    expect(turns.map(({ role, text }) => ({ role, text }))).toEqual([
      { role: "user", text: "Em hỏi" },
      { role: "assistant", text: "Được chứ." },
    ]);
    // A new item of the same speaker opens a new turn; so does `split`.
    turns = appendTranscript(turns, {
      delta: "Tiếp",
      key: "c",
      role: "assistant",
    });
    expect(turns).toHaveLength(3);
    turns = appendTranscript(
      turns,
      { delta: "Mới", key: null, role: "assistant" },
      true,
    );
    expect(turns).toHaveLength(4);

    // Bytes per turn and number of turns are capped.
    const long = appendTranscript([], {
      delta: "ă".repeat(LAVIE_VOICE_TURN_BYTES),
      key: null,
      role: "user",
    });
    expect(utf8Length(long[0]?.text ?? "")).toBeLessThanOrEqual(
      LAVIE_VOICE_TURN_BYTES,
    );
    let many: LavieVoiceTurn[] = [];
    for (let index = 0; index < LAVIE_VOICE_MAX_TURNS + 5; index += 1)
      many = appendTranscript(many, {
        delta: `t${index}`,
        key: null,
        role: index % 2 ? "assistant" : "user",
      });
    expect(many).toHaveLength(LAVIE_VOICE_MAX_TURNS);
    expect(
      completionTurns([
        { key: null, role: "user", text: "  Câu hỏi  " },
        { key: null, role: "assistant", text: "   " },
      ]),
    ).toEqual([{ role: "user", text: "Câu hỏi" }]);
  });

  it("measures the RMS level of 8-bit samples", () => {
    expect(levelOf([])).toBe(0);
    expect(levelOf([128, 128, 128])).toBe(0);
    expect(levelOf([255, 1, 255, 1])).toBeGreaterThan(0.9);
  });
});
