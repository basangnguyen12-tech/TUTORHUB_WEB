import {
  APIRequestError,
  type LavieDailyUsage,
  type LavieMode,
  type LavieVoiceSessionCompleteRequest,
  type TenantCapabilities,
} from "@tutorhub/api-client";
import type { TranslationKey } from "../../app/i18n";
import { defaultLavieMode, type LavieRole } from "./lavieModel";
import { truncateUtf8, utf8Length } from "./lavieSpeechNormalizer";

/** Pure rules of LAVIE-05B voice (gates, quota, errors, transcripts). */

/** The server's hard cap for one dictated clip, in seconds. */
export const LAVIE_DICTATION_MAX_SECONDS = 120;
/** A live session reserves at least this many seconds (server minimum). */
export const LAVIE_LIVE_MIN_SECONDS = 15;
export const LAVIE_VOICE_MAX_TURNS = 40;
export const LAVIE_VOICE_TURN_BYTES = 16_000;

export type LavieVoiceLocale = "vi" | "en";
export type LavieLiveMode = "tutor" | "solve";
export const LAVIE_VOICES = [
  "sage",
  "marin",
  "alloy",
  "coral",
  "verse",
  "ash",
  "ballad",
  "echo",
  "shimmer",
] as const;
export type LavieVoiceName = (typeof LAVIE_VOICES)[number];

/** Voice shows only when both `lavie_ai` and `lavie_voice` are on (fail closed). */
export function lavieVoiceEnabled(
  features: TenantCapabilities["features"] | undefined,
) {
  return (
    features?.lavie_ai?.enabled === true &&
    features?.lavie_voice?.enabled === true
  );
}

export interface LavieVoiceAllowance {
  /** Seconds left today (never negative). */
  remainingSeconds: number;
  limitSeconds: number;
  /** Dictation needs at least one second. */
  canDictate: boolean;
  /** Live voice needs the server's 15-second minimum reservation. */
  canTalk: boolean;
  /** Epoch ms when the daily allowance resets. */
  resetAt: number | null;
}

export function voiceAllowance(
  usage: LavieDailyUsage | undefined,
): LavieVoiceAllowance | null {
  const counter = usage?.voice_seconds;
  if (!usage || !counter) return null;
  const limitSeconds = Math.max(0, counter.limit);
  const remainingSeconds = Math.max(0, counter.limit - counter.used);
  const reset = Date.parse(usage.reset_at);
  return {
    canDictate: remainingSeconds > 0,
    canTalk: remainingSeconds >= LAVIE_LIVE_MIN_SECONDS,
    limitSeconds,
    remainingSeconds,
    resetAt: Number.isFinite(reset) ? reset : null,
  };
}

/**
 * Live voice runs as Tutor or Full solution. Deep falls back to the role's
 * default; Full solution never escapes a solve lock.
 */
export function liveVoiceMode(
  mode: LavieMode,
  role: LavieRole | undefined,
  solveLocked: boolean,
): LavieLiveMode {
  const wanted = mode === "deep" ? defaultLavieMode(role) : mode;
  return wanted === "solve" && !solveLocked ? "solve" : "tutor";
}

// ---------- Errors ----------

export type LavieVoiceFailure =
  | { kind: "blocked"; message: string }
  | { kind: "quota"; retryAfterSeconds: number }
  | { kind: "exam_locked"; retryAfterSeconds: number | null }
  | { kind: "solve_disabled" }
  | { kind: "budget" }
  | { kind: "tts_unavailable" }
  | { kind: "session_active" }
  | { kind: "disabled" }
  | { kind: "too_long" }
  | { kind: "bad_audio" }
  | { kind: "invalid" }
  | { kind: "missing" }
  | { kind: "unavailable" }
  | { kind: "network" };

export function classifyVoiceFailure(error: unknown): LavieVoiceFailure {
  if (!(error instanceof APIRequestError)) return { kind: "network" };
  const code = error.problem?.code;
  if (code === "content_blocked")
    return { kind: "blocked", message: error.problem?.detail?.trim() ?? "" };
  switch (error.status) {
    case 429:
      return {
        kind: "quota",
        retryAfterSeconds: Math.max(1, error.retryAfterSeconds ?? 60),
      };
    case 403:
      if (code === "exam_locked")
        return {
          kind: "exam_locked",
          retryAfterSeconds:
            error.retryAfterSeconds && error.retryAfterSeconds > 0
              ? error.retryAfterSeconds
              : null,
        };
      if (code === "solve_disabled_by_class_policy")
        return { kind: "solve_disabled" };
      return { kind: "disabled" };
    case 404:
      return { kind: "missing" };
    case 409:
      return code === "voice_session_active"
        ? { kind: "session_active" }
        : { kind: "invalid" };
    case 413:
      return { kind: "too_long" };
    case 400:
    case 422:
      if (code === "audio_too_long" || code === "audio_too_large")
        return { kind: "too_long" };
      if (code === "invalid_audio_format") return { kind: "bad_audio" };
      return { kind: "invalid" };
    case 503:
      if (code === "lavie_budget_exhausted") return { kind: "budget" };
      if (code === "tts_unavailable") return { kind: "tts_unavailable" };
      return { kind: "unavailable" };
    default:
      return error.status >= 500
        ? { kind: "unavailable" }
        : { kind: "network" };
  }
}

/** What each failure says to the user. */
export const LAVIE_VOICE_FAILURE_KEYS: Readonly<
  Record<LavieVoiceFailure["kind"], TranslationKey>
> = {
  bad_audio: "lavie.voiceBadAudio",
  blocked: "lavie.voiceBlocked",
  budget: "lavie.budgetExhausted",
  disabled: "lavie.voiceDisabled",
  exam_locked: "lavie.examLockedFailure",
  invalid: "lavie.validationError",
  missing: "lavie.voiceMissing",
  network: "lavie.voiceNetwork",
  quota: "lavie.voiceQuota",
  session_active: "lavie.voiceSessionActive",
  solve_disabled: "lavie.solveDisabledNotice",
  too_long: "lavie.voiceTooLong",
  tts_unavailable: "lavie.speakUnavailable",
  unavailable: "lavie.voiceUnavailable",
};

/** Failures the user can retry with the same audio or request. */
export function retryableVoiceFailure(failure: LavieVoiceFailure) {
  return (
    failure.kind === "network" ||
    failure.kind === "unavailable" ||
    failure.kind === "quota" ||
    failure.kind === "budget" ||
    failure.kind === "exam_locked"
  );
}

// ---------- Microphone ----------

export type LavieMicProblem = "denied" | "missing" | "busy" | "unsupported";

export function micProblem(error: unknown): LavieMicProblem {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name: unknown }).name)
      : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "unsupported";
}

/** What each microphone problem tells the user to do. */
export const LAVIE_MIC_PROBLEM_KEYS: Readonly<
  Record<LavieMicProblem, TranslationKey>
> = {
  busy: "lavie.micBusy",
  denied: "lavie.micDenied",
  missing: "lavie.micMissing",
  unsupported: "lavie.micUnsupported",
};

/** Echo cancellation, noise suppression and gain control on (ADR-0049 §5). */
export const LAVIE_MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    autoGainControl: true,
    echoCancellation: true,
    noiseSuppression: true,
  },
};

// ---------- Dictation ----------

/**
 * Puts dictated text at the caret (or the end), with a space on each side
 * where the neighbouring text needs one. Nothing typed is ever replaced
 * unless it was selected.
 */
export function insertDictation(
  value: string,
  text: string,
  selectionStart: number | null = null,
  selectionEnd: number | null = selectionStart,
) {
  const spoken = text.trim();
  if (!spoken) return { value, caret: selectionEnd ?? value.length };
  const start = Math.min(
    Math.max(0, selectionStart ?? value.length),
    value.length,
  );
  const end = Math.min(Math.max(start, selectionEnd ?? start), value.length);
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = before && !/\s$/.test(before) ? " " : "";
  const trail = after && !/^[\s.,!?;:)]/.test(after) ? " " : "";
  const inserted = `${lead}${spoken}${trail}`;
  return {
    value: `${before}${inserted}${after}`,
    caret: before.length + lead.length + spoken.length,
  };
}

// ---------- Live transcripts ----------

export interface LavieVoiceTurn {
  role: "user" | "assistant";
  text: string;
  /** Provider item ID when the event carries one (splits turns of one role). */
  key: string | null;
}

export interface LavieTranscriptDelta {
  role: "user" | "assistant";
  delta: string;
  key: string | null;
}

/** One `oai-events` message, or null when it is not a transcript delta. */
export function parseVoiceEvent(data: unknown): LavieTranscriptDelta | null {
  let event: unknown = data;
  if (typeof data === "string") {
    if (data.length > 256 * 1024) return null;
    try {
      event = JSON.parse(data) as unknown;
    } catch {
      return null;
    }
  }
  if (!event || typeof event !== "object") return null;
  const record = event as Record<string, unknown>;
  const role =
    record.type === "session.input_transcript.delta"
      ? "user"
      : record.type === "session.output_transcript.delta"
        ? "assistant"
        : null;
  if (!role) return null;
  const delta = [record.delta, record.text, record.transcript].find(
    (value): value is string => typeof value === "string",
  );
  if (!delta) return null;
  const key = [record.item_id, record.response_id, record.turn_id].find(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
  return { delta, key: key ?? null, role };
}

/**
 * Adds a delta to the transcript: the same speaker (and item) continues the
 * last turn, anything else opens a new one. At most 40 turns of at most
 * 16,000 UTF-8 bytes each are kept (the `/complete` limits).
 */
export function appendTranscript(
  turns: readonly LavieVoiceTurn[],
  { delta, key, role }: LavieTranscriptDelta,
  /** Always open a new turn (an answer after a barge-in). */
  split = false,
): LavieVoiceTurn[] {
  const last = turns[turns.length - 1];
  const continues =
    !split &&
    last !== undefined &&
    last.role === role &&
    (key === null || last.key === null || last.key === key);
  if (continues) {
    const text = truncateUtf8(last.text + delta, LAVIE_VOICE_TURN_BYTES);
    if (text === last.text) return turns as LavieVoiceTurn[];
    return [...turns.slice(0, -1), { ...last, key: last.key ?? key, text }];
  }
  if (turns.length >= LAVIE_VOICE_MAX_TURNS) return turns as LavieVoiceTurn[];
  const text = truncateUtf8(delta.replace(/^\s+/, ""), LAVIE_VOICE_TURN_BYTES);
  if (!text) return turns as LavieVoiceTurn[];
  return [...turns, { key, role, text }];
}

/** The turns `/complete` accepts: trimmed, non-empty, within limits. */
export function completionTurns(
  turns: readonly LavieVoiceTurn[],
): NonNullable<LavieVoiceSessionCompleteRequest["turns"]> {
  return turns
    .map((turn) => ({
      role: turn.role,
      text: truncateUtf8(turn.text.trim(), LAVIE_VOICE_TURN_BYTES),
    }))
    .filter((turn) => turn.text.length > 0 && utf8Length(turn.text) > 0)
    .slice(0, LAVIE_VOICE_MAX_TURNS);
}

/** Root mean square of 8-bit time-domain samples (0 … 1). */
export function levelOf(samples: ArrayLike<number>) {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = ((samples[index] ?? 128) - 128) / 128;
    sum += value * value;
  }
  return Math.sqrt(sum / samples.length);
}
