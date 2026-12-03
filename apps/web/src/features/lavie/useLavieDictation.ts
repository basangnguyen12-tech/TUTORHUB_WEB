import {
  transcribeLavieAudio,
  type LavieTranscription,
} from "@tutorhub/api-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { startLavieRecording, type LavieRecording } from "./lavieAudioRecorder";
import { lavieBaseUrl, withLavieWrite } from "./lavieQueries";
import {
  classifyVoiceFailure,
  LAVIE_DICTATION_MAX_SECONDS,
  LAVIE_MIC_CONSTRAINTS,
  micProblem,
  retryableVoiceFailure,
  type LavieMicProblem,
  type LavieVoiceFailure,
  type LavieVoiceLocale,
} from "./lavieVoiceModel";

/**
 * LAVIE-05B (FR-LAVIE-08 #1): 🎤 dictation. Records ≤ 120 s in memory,
 * sends the clip to `POST …/audio/transcriptions` (server STT — never the
 * Web Speech recognition API, ADR-0049 §5) and hands the text back to the
 * composer. The clip is kept in memory only while a retry is offered.
 */

export type LavieDictationState =
  | { phase: "idle" }
  | { phase: "starting" }
  | { phase: "recording" }
  | { phase: "transcribing" }
  | { phase: "mic"; problem: LavieMicProblem }
  | { phase: "empty" }
  | { phase: "failed"; failure: LavieVoiceFailure; canRetry: boolean };

export interface LavieDictationEnv {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  startRecording: (stream: MediaStream) => LavieRecording;
  now: () => number;
  transcribe: (
    file: Blob,
    durationMS: number,
    signal: AbortSignal,
  ) => Promise<LavieTranscription>;
}

export interface LavieDictationOptions {
  tenantID: string;
  locale: LavieVoiceLocale;
  /** Recognised text (never empty) to put in the composer. */
  onText: (text: string) => void;
  /** The server answered (usage changed) — with its failure, if any. */
  onSettled?: (failure: LavieVoiceFailure | null) => void;
  /** Recording began: other audio (🔊) must stop. */
  onStart?: () => void;
  env?: Partial<LavieDictationEnv>;
}

/** Shorter clips hold no speech worth sending. */
const MIN_CLIP_MS = 400;

function defaultEnv(tenantID: string, locale: LavieVoiceLocale) {
  return {
    getUserMedia: (constraints: MediaStreamConstraints) => {
      const media = globalThis.navigator?.mediaDevices;
      if (!media?.getUserMedia)
        return Promise.reject(
          new DOMException("No microphone API.", "NotSupportedError"),
        );
      return media.getUserMedia(constraints);
    },
    now: () => Date.now(),
    startRecording: (stream: MediaStream) => startLavieRecording(stream),
    transcribe: (file: Blob, durationMS: number, signal: AbortSignal) =>
      withLavieWrite((csrfToken) =>
        transcribeLavieAudio(
          tenantID,
          {
            duration_ms: Math.max(1, Math.min(120_000, Math.round(durationMS))),
            file,
            locale,
          },
          csrfToken,
          { baseUrl: lavieBaseUrl(), signal },
        ),
      ),
  } satisfies LavieDictationEnv;
}

export function useLavieDictation({
  env: override,
  locale,
  onSettled,
  onStart,
  onText,
  tenantID,
}: LavieDictationOptions) {
  const [state, setState] = useState<LavieDictationState>({ phase: "idle" });
  const [seconds, setSeconds] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const latest = useRef({
    locale,
    onSettled,
    onStart,
    onText,
    override,
    tenantID,
  });
  useEffect(() => {
    latest.current = { locale, onSettled, onStart, onText, override, tenantID };
  });
  const phase = useRef<LavieDictationState["phase"]>("idle");
  const generation = useRef(0);
  const recording = useRef<LavieRecording | null>(null);
  const clip = useRef<{ blob: Blob; durationMS: number } | null>(null);
  const startedAt = useRef(0);
  const ticker = useRef<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const confirmRef = useRef<() => void>(() => undefined);

  const env = useCallback((): LavieDictationEnv => {
    const {
      locale: currentLocale,
      override: custom,
      tenantID: tenant,
    } = latest.current;
    return { ...defaultEnv(tenant, currentLocale), ...custom };
  }, []);

  const move = useCallback((next: LavieDictationState) => {
    phase.current = next.phase;
    setState(next);
  }, []);

  const stopTicker = useCallback(() => {
    if (ticker.current !== null) window.clearInterval(ticker.current);
    ticker.current = null;
  }, []);

  const transcribe = useCallback(async () => {
    const current = clip.current;
    if (!current) return;
    const token = generation.current;
    const controller = new AbortController();
    abort.current = controller;
    move({ phase: "transcribing" });
    let result: LavieTranscription;
    try {
      result = await env().transcribe(
        current.blob,
        current.durationMS,
        controller.signal,
      );
    } catch (error) {
      if (token !== generation.current || controller.signal.aborted) return;
      abort.current = null;
      const failure = classifyVoiceFailure(error);
      const canRetry = retryableVoiceFailure(failure);
      // A blocked or refused clip is dropped at once; a retryable one is
      // kept in memory until it succeeds or the notice is dismissed.
      if (!canRetry) clip.current = null;
      if (failure.kind !== "network") latest.current.onSettled?.(failure);
      move({ canRetry, failure, phase: "failed" });
      return;
    }
    if (token !== generation.current) return;
    abort.current = null;
    clip.current = null;
    latest.current.onSettled?.(null);
    const text = result.text.trim();
    if (!text) {
      move({ phase: "empty" });
      return;
    }
    move({ phase: "idle" });
    latest.current.onText(text);
  }, [env, move]);

  const confirm = useCallback(async () => {
    const active = recording.current;
    if (phase.current !== "recording" || !active) return;
    const token = generation.current;
    stopTicker();
    recording.current = null;
    setAnalyser(null);
    const durationMS = Math.min(
      LAVIE_DICTATION_MAX_SECONDS * 1000,
      Math.max(0, env().now() - startedAt.current),
    );
    move({ phase: "transcribing" });
    const blob = await active.stop();
    if (token !== generation.current) return;
    if (durationMS < MIN_CLIP_MS || blob.size === 0) {
      move({ phase: "empty" });
      return;
    }
    clip.current = { blob, durationMS };
    await transcribe();
  }, [env, move, stopTicker, transcribe]);

  useEffect(() => {
    confirmRef.current = () => void confirm();
  }, [confirm]);

  const release = useCallback(() => {
    generation.current += 1;
    stopTicker();
    recording.current?.cancel();
    recording.current = null;
    abort.current?.abort();
    abort.current = null;
    clip.current = null;
    setAnalyser(null);
    setSeconds(0);
  }, [stopTicker]);

  const cancel = useCallback(() => {
    release();
    move({ phase: "idle" });
  }, [move, release]);

  const start = useCallback(async () => {
    if (["starting", "recording", "transcribing"].includes(phase.current))
      return;
    release();
    const token = generation.current;
    move({ phase: "starting" });
    latest.current.onStart?.();
    const environment = env();
    let stream: MediaStream;
    try {
      stream = await environment.getUserMedia(LAVIE_MIC_CONSTRAINTS);
    } catch (error) {
      if (token === generation.current)
        move({ phase: "mic", problem: micProblem(error) });
      return;
    }
    if (token !== generation.current) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    let active: LavieRecording;
    try {
      active = environment.startRecording(stream);
    } catch {
      for (const track of stream.getTracks()) track.stop();
      move({ phase: "mic", problem: "unsupported" });
      return;
    }
    recording.current = active;
    startedAt.current = environment.now();
    setSeconds(0);
    setAnalyser(active.analyser);
    move({ phase: "recording" });
    ticker.current = window.setInterval(() => {
      const elapsed = Math.floor((env().now() - startedAt.current) / 1000);
      setSeconds(Math.min(LAVIE_DICTATION_MAX_SECONDS, elapsed));
      // 2:00 is the hard cap: stop and transcribe what was said.
      if (elapsed >= LAVIE_DICTATION_MAX_SECONDS) confirmRef.current();
    }, 250);
  }, [env, move, release]);

  const retry = useCallback(() => {
    if (phase.current === "failed" && clip.current) void transcribe();
  }, [transcribe]);

  // Unmounting (another thread, leaving the page) drops everything.
  useEffect(() => release, [release]);

  return {
    analyser,
    cancel,
    confirm: () => void confirm(),
    dismiss: cancel,
    retry,
    seconds,
    start: () => void start(),
    state,
  };
}

export type LavieDictation = ReturnType<typeof useLavieDictation>;
