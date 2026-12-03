import { classifyVoiceFailure, type LavieVoiceLocale } from "./lavieVoiceModel";
import { normalizeForSpeech, speechChunks } from "./lavieSpeechNormalizer";

/**
 * LAVIE-05B (FR-LAVIE-08 #2): reads one Lavie answer aloud at a time.
 *
 * Step 1 is the browser's own `speechSynthesis` (free, on device) with the
 * best `vi-VN` / `en-US` voice. Step 2, when there is no engine, no voice
 * for the language or the engine fails, asks the server
 * (`POST …/audio/speech`) for each ≤ 4,000-byte piece and plays the WAV
 * from an object URL that is revoked as soon as it ends or stops. Nothing
 * is cached or stored. Playing another answer, `stop()` or leaving the page
 * stops the current one at once.
 */

export const LAVIE_SPEEDS = [0.8, 1, 1.25, 1.5] as const;
export type LavieSpeed = (typeof LAVIE_SPEEDS)[number];

export type LavieSpeechProblem =
  | { kind: "tts_unavailable" }
  | { kind: "blocked"; message: string }
  | { kind: "quota" }
  | { kind: "failed" };

export interface LavieSpeechSnapshot {
  messageID: string | null;
  status: "idle" | "loading" | "playing";
  engine: "device" | "server" | null;
  speed: LavieSpeed;
  problem: { messageID: string; problem: LavieSpeechProblem } | null;
}

export type LavieSynthesize = (
  text: string,
  speed: LavieSpeed,
  signal: AbortSignal,
) => Promise<Blob>;

export interface LavieSpeechRequest {
  messageID: string;
  content: string;
  locale: LavieVoiceLocale;
  /** Server speech for the fallback (through `withLavieWrite`). */
  synthesize: LavieSynthesize;
}

export interface LavieSpeechEnv {
  synth: SpeechSynthesis | null;
  createUtterance: ((text: string) => SpeechSynthesisUtterance) | null;
  createAudio: () => HTMLAudioElement;
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
  /** How long to wait for `voiceschanged` when no voice is listed yet. */
  voiceWaitMs: number;
}

function browserEnv(): LavieSpeechEnv {
  const synth =
    typeof window !== "undefined" && "speechSynthesis" in window
      ? window.speechSynthesis
      : null;
  return {
    createAudio: () => new Audio(),
    createObjectURL: (blob) => URL.createObjectURL(blob),
    createUtterance:
      typeof SpeechSynthesisUtterance === "function"
        ? (text) => new SpeechSynthesisUtterance(text)
        : null,
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    synth,
    voiceWaitMs: 400,
  };
}

/** The best installed voice for the language, or null. */
export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  locale: LavieVoiceLocale,
): SpeechSynthesisVoice | null {
  const preferred = locale === "vi" ? "vi-vn" : "en-us";
  const candidates = voices.filter((voice) =>
    voice.lang.toLowerCase().replace("_", "-").startsWith(locale),
  );
  if (candidates.length === 0) return null;
  const score = (voice: SpeechSynthesisVoice) =>
    (voice.lang.toLowerCase().replace("_", "-") === preferred ? 4 : 0) +
    (voice.localService ? 2 : 0) +
    (voice.default ? 1 : 0);
  return [...candidates].sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Device pieces stay short: some engines cut long utterances off. */
const DEVICE_CHUNK_BYTES = 600;
const SERVER_CHUNK_BYTES = 4000;

export function createLavieSpeechPlayer(env: LavieSpeechEnv = browserEnv()) {
  let snapshot: LavieSpeechSnapshot = {
    engine: null,
    messageID: null,
    problem: null,
    speed: 1,
    status: "idle",
  };
  const listeners = new Set<() => void>();
  // Bumped by every play/stop: callbacks of an older reading do nothing.
  let generation = 0;
  let controller: AbortController | null = null;
  let audio: HTMLAudioElement | null = null;
  let audioURL: string | null = null;
  /** Re-speaks the current device piece (used when the speed changes). */
  let respeak: (() => void) | null = null;

  const emit = (next: Partial<LavieSpeechSnapshot>) => {
    snapshot = { ...snapshot, ...next };
    for (const listener of listeners) listener();
  };

  const releaseAudio = () => {
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      try {
        audio.load();
      } catch {
        // Older engines throw on load() without a source.
      }
    }
    audio = null;
    if (audioURL) env.revokeObjectURL(audioURL);
    audioURL = null;
  };

  const halt = () => {
    generation += 1;
    controller?.abort();
    controller = null;
    respeak = null;
    releaseAudio();
    if (
      env.synth &&
      (snapshot.engine === "device" || env.synth.speaking || env.synth.pending)
    ) {
      env.synth.cancel();
    }
  };

  const stop = () => {
    halt();
    if (snapshot.status !== "idle" || snapshot.messageID !== null)
      emit({ engine: null, messageID: null, status: "idle" });
  };

  const finish = (token: number) => {
    if (token !== generation) return;
    respeak = null;
    releaseAudio();
    emit({ engine: null, messageID: null, status: "idle" });
  };

  const fail = (
    token: number,
    messageID: string,
    problem: LavieSpeechProblem,
  ) => {
    if (token !== generation) return;
    halt();
    emit({
      engine: null,
      messageID: null,
      problem: { messageID, problem },
      status: "idle",
    });
  };

  const voices = async (): Promise<SpeechSynthesisVoice[]> => {
    const synth = env.synth;
    if (!synth) return [];
    const listed = synth.getVoices();
    if (listed.length > 0 || env.voiceWaitMs <= 0) return listed;
    return new Promise((resolve) => {
      const done = () => {
        window.clearTimeout(timer);
        synth.removeEventListener?.("voiceschanged", done);
        resolve(synth.getVoices());
      };
      const timer = window.setTimeout(done, env.voiceWaitMs);
      synth.addEventListener?.("voiceschanged", done);
    });
  };

  const playOnServer = async (
    token: number,
    request: LavieSpeechRequest,
    text: string,
  ) => {
    emit({ engine: "server", status: "loading" });
    const chunks = speechChunks(text, SERVER_CHUNK_BYTES);
    const abort = new AbortController();
    controller = abort;
    for (const chunk of chunks) {
      let blob: Blob;
      try {
        blob = await request.synthesize(chunk, snapshot.speed, abort.signal);
      } catch (error) {
        if (token !== generation) return;
        const failure = classifyVoiceFailure(error);
        fail(
          token,
          request.messageID,
          failure.kind === "tts_unavailable"
            ? { kind: "tts_unavailable" }
            : failure.kind === "blocked"
              ? { kind: "blocked", message: failure.message }
              : failure.kind === "quota"
                ? { kind: "quota" }
                : { kind: "failed" },
        );
        return;
      }
      if (token !== generation) return;
      releaseAudio();
      const element = env.createAudio();
      const url = env.createObjectURL(blob);
      audio = element;
      audioURL = url;
      element.src = url;
      element.playbackRate = snapshot.speed;
      const ended = new Promise<boolean>((resolve) => {
        element.onended = () => resolve(true);
        element.onerror = () => resolve(false);
      });
      try {
        await element.play();
      } catch {
        fail(token, request.messageID, { kind: "failed" });
        return;
      }
      if (token !== generation) return;
      emit({ status: "playing" });
      const ok = await ended;
      if (token !== generation) return;
      releaseAudio();
      if (!ok) {
        fail(token, request.messageID, { kind: "failed" });
        return;
      }
    }
    finish(token);
  };

  const playOnDevice = (
    token: number,
    request: LavieSpeechRequest,
    text: string,
    voice: SpeechSynthesisVoice,
  ) => {
    const synth = env.synth;
    const createUtterance = env.createUtterance;
    if (!synth || !createUtterance) return;
    const chunks = speechChunks(text, DEVICE_CHUNK_BYTES);
    let index = 0;
    let utteranceToken = 0;
    const speak = () => {
      if (token !== generation) return;
      const chunk = chunks[index];
      if (chunk === undefined) {
        finish(token);
        return;
      }
      utteranceToken += 1;
      const mine = utteranceToken;
      const utterance = createUtterance(chunk);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = snapshot.speed;
      utterance.onstart = () => {
        if (token === generation && mine === utteranceToken)
          emit({ status: "playing" });
      };
      utterance.onend = () => {
        if (token !== generation || mine !== utteranceToken) return;
        index += 1;
        speak();
      };
      utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
        if (token !== generation || mine !== utteranceToken) return;
        if (event.error === "interrupted" || event.error === "canceled") return;
        // The engine failed: the server reads what is left.
        utteranceToken += 1;
        synth.cancel();
        void playOnServer(token, request, chunks.slice(index).join(" "));
      };
      synth.speak(utterance);
    };
    respeak = () => {
      // A new speed applies at once: the current piece starts again.
      utteranceToken += 1;
      synth.cancel();
      speak();
    };
    speak();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    stop,
    /** Clears the problem note of a message (or every note). */
    dismiss(messageID?: string) {
      if (
        snapshot.problem &&
        (!messageID || snapshot.problem.messageID === messageID)
      )
        emit({ problem: null });
    },
    setSpeed(speed: LavieSpeed) {
      if (speed === snapshot.speed) return;
      emit({ speed });
      if (audio) audio.playbackRate = speed;
      respeak?.();
    },
    async play(request: LavieSpeechRequest) {
      halt();
      const token = generation;
      const text = normalizeForSpeech(request.content, request.locale);
      if (!text) {
        emit({ engine: null, messageID: null, problem: null, status: "idle" });
        return;
      }
      emit({
        engine: null,
        messageID: request.messageID,
        problem: null,
        status: "loading",
      });
      const voice =
        env.synth && env.createUtterance
          ? pickVoice(await voices(), request.locale)
          : null;
      if (token !== generation) return;
      if (voice) {
        emit({ engine: "device" });
        playOnDevice(token, request, text, voice);
      } else {
        await playOnServer(token, request, text);
      }
    },
  };
}

export type LavieSpeechPlayer = ReturnType<typeof createLavieSpeechPlayer>;

let shared: LavieSpeechPlayer | null = null;

/** The page's single reader (created on first use). */
export function lavieSpeech(): LavieSpeechPlayer {
  if (!shared) {
    shared = createLavieSpeechPlayer();
    if (typeof window !== "undefined") {
      const player = shared;
      window.addEventListener("pagehide", () => player.stop());
    }
  }
  return shared;
}

/** Stops any answer being read (thread switch, mic, live voice, unmount). */
export function stopLavieSpeech() {
  shared?.stop();
}
