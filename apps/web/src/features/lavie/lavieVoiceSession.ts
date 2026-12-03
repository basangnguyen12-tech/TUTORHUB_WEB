import type {
  LavieVoiceSession,
  LavieVoiceSessionCompleteRequest,
  LavieVoiceSessionCompletion,
  LavieVoiceSessionRequest,
} from "@tutorhub/api-client";
import {
  appendTranscript,
  classifyVoiceFailure,
  completionTurns,
  LAVIE_MIC_CONSTRAINTS,
  levelOf,
  micProblem,
  parseVoiceEvent,
  type LavieLiveMode,
  type LavieMicProblem,
  type LavieVoiceFailure,
  type LavieVoiceLocale,
  type LavieVoiceName,
  type LavieVoiceTurn,
} from "./lavieVoiceModel";

/**
 * LAVIE-05B (FR-LAVIE-08 #3): one Live Voice call.
 *
 * Microphone (echo cancellation, noise suppression, gain control) →
 * `RTCPeerConnection` with the mic track and the `oai-events` data channel
 * created before `createOffer()` → ICE gathered for ≤ 1.5 s → the SDP offer
 * goes to Core API (`POST …/voice/sessions`, which holds the provider key
 * and locks the model, instructions, events and duration) → the SDP answer:
 *
 * - `webrtc`: set as the remote description; Lavie's audio plays from an
 *   internal `<audio>` and the data channel brings transcript deltas.
 * - `fake` (dev/test only — the server refuses it in production): no media
 *   connection is made; transcript events arrive as `window` events named
 *   `lavie:voice-fake-event` so fixtures can drive the whole call.
 *
 * Phases are inferred (only two transcript deltas are allowed through):
 * listening → thinking (the user stopped talking) → speaking (output
 * delta or remote sound) → listening. Barge-in: while Lavie speaks, ≥ 90 ms
 * of voice on the microphone, `✋` or Space mutes Lavie at once (≤ 200 ms)
 * and the rest of that answer stays muted until Lavie starts a new one.
 *
 * Ending (button, dialog close, `max_duration_seconds`, or the server
 * closing the connection) stops every track and closes the connection
 * before `POST …/complete` saves the transcript (idempotent on retry). No
 * audio or SDP is kept anywhere but in memory.
 */

export const LAVIE_FAKE_VOICE_EVENT = "lavie:voice-fake-event";

export const LIVE_TUNING = Object.freeze({
  tickMs: 30,
  /** RMS of the microphone that counts as speech. */
  micThreshold: 0.045,
  /** RMS of Lavie's audio that counts as speaking. */
  remoteThreshold: 0.02,
  /** Continuous speech over Lavie that interrupts it. */
  bargeHoldMs: 90,
  /** Quiet after the user's words before "thinking". */
  thinkAfterMs: 700,
  thinkTimeoutMs: 12_000,
  /** No output delta for this long (and no sound) ends "speaking". */
  speakingTailMs: 1_200,
  remoteTailMs: 600,
  /** A pause this long after a barge-in starts a new answer. */
  newAnswerGapMs: 1_500,
  iceTimeoutMs: 1_500,
});

export type LiveStage =
  | "setup"
  | "connecting"
  | "live"
  | "saving"
  | "saved"
  | "save_failed"
  | "failed"
  | "closed";
export type LivePhase = "connecting" | "listening" | "thinking" | "speaking";
export type LiveEndReason = "user" | "timeout" | "remote";

export interface LiveSnapshot {
  stage: LiveStage;
  phase: LivePhase;
  turns: readonly LavieVoiceTurn[];
  micMuted: boolean;
  elapsedSeconds: number;
  maxSeconds: number;
  transport: "webrtc" | "fake" | null;
  failure: LavieVoiceFailure | null;
  micProblem: LavieMicProblem | null;
  endReason: LiveEndReason | null;
  interruptions: number;
  /** Speech onset (or key press) → Lavie muted, for the last barge-in. */
  bargeInMs: number | null;
}

export interface LiveSessionRequest {
  mode: LavieLiveMode;
  voice: LavieVoiceName;
  locale: LavieVoiceLocale;
  threadID?: string;
  clientThreadID?: string;
  classID?: string;
}

export interface LiveSessionEnv {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>;
  createPeerConnection: () => RTCPeerConnection;
  createAudioContext: () => AudioContext | null;
  now: () => number;
  setInterval: (callback: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
  /** Where `fake` sessions listen for simulated events (window). */
  fakeEvents: EventTarget | null;
  createSession: (
    input: LavieVoiceSessionRequest,
    signal: AbortSignal,
  ) => Promise<LavieVoiceSession>;
  completeSession: (
    sessionID: string,
    input: LavieVoiceSessionCompleteRequest,
  ) => Promise<LavieVoiceSessionCompletion>;
  iceTimeoutMs: number;
}

export interface LiveSessionCallbacks {
  /** Microphone and Lavie levels (0…1) every tick, for the visual. */
  onLevel?: (mic: number, remote: number) => void;
  onSaved?: (completion: LavieVoiceSessionCompletion) => void;
}

const initial: LiveSnapshot = {
  bargeInMs: null,
  elapsedSeconds: 0,
  endReason: null,
  failure: null,
  interruptions: 0,
  maxSeconds: 0,
  micMuted: false,
  micProblem: null,
  phase: "connecting",
  stage: "setup",
  transport: null,
  turns: [],
};

function waitForIce(pc: RTCPeerConnection, timeoutMs: number) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((resolve) => {
    let timer = 0;
    const done = () => {
      window.clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", check);
      pc.removeEventListener("icecandidate", candidate);
      resolve();
    };
    const check = () => {
      if (pc.iceGatheringState === "complete") done();
    };
    const candidate = (event: RTCPeerConnectionIceEvent) => {
      if (!event.candidate) done();
    };
    timer = window.setTimeout(done, timeoutMs);
    pc.addEventListener("icegatheringstatechange", check);
    pc.addEventListener("icecandidate", candidate);
  });
}

export function createLiveVoiceSession(
  request: LiveSessionRequest,
  env: LiveSessionEnv,
  callbacks: LiveSessionCallbacks = {},
) {
  let snapshot: LiveSnapshot = initial;
  const listeners = new Set<() => void>();
  const emit = (next: Partial<LiveSnapshot>) => {
    snapshot = { ...snapshot, ...next };
    for (const listener of listeners) listener();
  };

  let stream: MediaStream | null = null;
  let pc: RTCPeerConnection | null = null;
  let channel: RTCDataChannel | null = null;
  let context: AudioContext | null = null;
  let micAnalyser: AnalyserNode | null = null;
  let remoteAnalyser: AnalyserNode | null = null;
  let micData: Uint8Array<ArrayBuffer> | null = null;
  let remoteData: Uint8Array<ArrayBuffer> | null = null;
  let audio: HTMLAudioElement | null = null;
  let session: LavieVoiceSession | null = null;
  let abort: AbortController | null = null;
  let fakeListener: ((event: Event) => void) | null = null;
  let ticker: number | null = null;
  let attempt = 0;
  let disposed = false;
  let pendingBody: LavieVoiceSessionCompleteRequest | null = null;

  // Timing (env.now() milliseconds).
  let startedAt = 0;
  let deadline = 0;
  let lastInputAt = 0;
  let lastOutputAt = 0;
  let lastMicSpeechAt = 0;
  let lastRemoteSoundAt = 0;
  let speechStartedAt = 0;
  let thinkingSince = 0;
  let userTurnOpen = false;
  // Barge-in.
  let suppressed = false;
  let userSinceBarge = false;
  let lastSuppressedOutputAt = 0;
  let suppressedKey: string | null = null;

  const analyserFor = (source: MediaStream) => {
    if (!context) return null;
    try {
      const node = context.createAnalyser();
      node.fftSize = 512;
      node.smoothingTimeConstant = 0.2;
      context.createMediaStreamSource(source).connect(node);
      return node;
    } catch {
      return null;
    }
  };

  const read = (
    node: AnalyserNode | null,
    data: Uint8Array<ArrayBuffer> | null,
  ) => {
    if (!node || !data) return 0;
    node.getByteTimeDomainData(data);
    return levelOf(data);
  };

  const stopTicker = () => {
    if (ticker !== null) env.clearInterval(ticker);
    ticker = null;
  };

  const cleanupMedia = () => {
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    if (channel) {
      channel.onmessage = null;
      channel.onclose = null;
      try {
        channel.close();
      } catch {
        // Already closed.
      }
    }
    channel = null;
    if (pc) {
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        // Already closed.
      }
    }
    pc = null;
    if (fakeListener && env.fakeEvents)
      env.fakeEvents.removeEventListener(LAVIE_FAKE_VOICE_EVENT, fakeListener);
    fakeListener = null;
    if (audio) {
      try {
        audio.pause();
      } catch {
        // Not playing.
      }
      audio.srcObject = null;
      audio.muted = false;
    }
    micAnalyser = null;
    remoteAnalyser = null;
    micData = null;
    remoteData = null;
    void context?.close().catch(() => undefined);
    context = null;
  };

  const setPhase = (phase: LivePhase) => {
    if (snapshot.phase !== phase) emit({ phase });
  };

  const save = async () => {
    const current = session;
    const body = pendingBody;
    if (!current || !body) return;
    emit({ failure: null, stage: "saving" });
    try {
      const completion = await env.completeSession(current.session_id, body);
      pendingBody = null;
      emit({ stage: "saved" });
      if (!disposed) callbacks.onSaved?.(completion);
    } catch (error) {
      emit({ failure: classifyVoiceFailure(error), stage: "save_failed" });
    }
  };

  /** A session that ended before it was used is released quietly. */
  const releaseUnused = (unused: LavieVoiceSession) => {
    void env
      .completeSession(unused.session_id, {
        duration_seconds: 0,
        status: "cancelled",
        turns: [],
      })
      .catch(() => undefined);
  };

  const end = (reason: LiveEndReason = "user") => {
    if (snapshot.stage === "connecting") {
      attempt += 1;
      abort?.abort();
      abort = null;
      stopTicker();
      cleanupMedia();
      if (session) releaseUnused(session);
      session = null;
      emit({ endReason: reason, stage: "closed" });
      return;
    }
    if (snapshot.stage !== "live" || !session) return;
    stopTicker();
    cleanupMedia();
    const elapsed = Math.round((env.now() - startedAt) / 1000);
    const turns = completionTurns(snapshot.turns);
    pendingBody = {
      duration_seconds: Math.max(
        0,
        Math.min(snapshot.maxSeconds || 300, 300, elapsed),
      ),
      status: turns.length > 0 ? "completed" : "cancelled",
      turns,
    };
    emit({ endReason: reason });
    void save();
  };

  const interrupt = (onsetAt: number | null = null) => {
    if (snapshot.stage !== "live" || snapshot.phase !== "speaking")
      return false;
    const now = env.now();
    suppressed = true;
    userSinceBarge = false;
    lastSuppressedOutputAt = now;
    const last = snapshot.turns[snapshot.turns.length - 1];
    suppressedKey = last?.role === "assistant" ? last.key : null;
    // Muting is synchronous: Lavie is silent before the next frame.
    if (audio) audio.muted = true;
    speechStartedAt = 0;
    emit({
      bargeInMs: onsetAt === null ? 0 : Math.max(0, now - onsetAt),
      interruptions: snapshot.interruptions + 1,
      phase: "listening",
    });
    return true;
  };

  const onEvent = (data: unknown) => {
    if (snapshot.stage !== "live") return;
    const delta = parseVoiceEvent(data);
    if (!delta) return;
    const now = env.now();
    if (delta.role === "user") {
      lastInputAt = now;
      userTurnOpen = true;
      if (suppressed) userSinceBarge = true;
      emit({
        phase: snapshot.phase === "thinking" ? "listening" : snapshot.phase,
        turns: appendTranscript(snapshot.turns, delta),
      });
      return;
    }
    let split = false;
    if (suppressed) {
      const newAnswer =
        userSinceBarge ||
        now - lastSuppressedOutputAt > LIVE_TUNING.newAnswerGapMs ||
        (delta.key !== null &&
          suppressedKey !== null &&
          delta.key !== suppressedKey);
      if (!newAnswer) {
        // The rest of an interrupted answer was never heard: not kept.
        lastSuppressedOutputAt = now;
        return;
      }
      suppressed = false;
      split = !userSinceBarge;
      userSinceBarge = false;
      if (audio) audio.muted = false;
    }
    userTurnOpen = false;
    lastOutputAt = now;
    emit({
      phase: "speaking",
      turns: appendTranscript(snapshot.turns, delta, split),
    });
  };

  const tick = () => {
    if (snapshot.stage !== "live") return;
    const now = env.now();
    const elapsed = Math.min(
      snapshot.maxSeconds,
      Math.max(0, Math.floor((now - startedAt) / 1000)),
    );
    if (elapsed !== snapshot.elapsedSeconds) emit({ elapsedSeconds: elapsed });
    if (now >= deadline) {
      end("timeout");
      return;
    }
    const mic = snapshot.micMuted ? 0 : read(micAnalyser, micData);
    const remote = suppressed ? 0 : read(remoteAnalyser, remoteData);
    callbacks.onLevel?.(mic, remote);
    if (mic >= LIVE_TUNING.micThreshold) {
      if (!speechStartedAt) speechStartedAt = now;
      lastMicSpeechAt = now;
    } else {
      speechStartedAt = 0;
    }
    if (remote >= LIVE_TUNING.remoteThreshold) lastRemoteSoundAt = now;

    switch (snapshot.phase) {
      case "speaking":
        if (
          speechStartedAt &&
          now - speechStartedAt >= LIVE_TUNING.bargeHoldMs
        ) {
          interrupt(speechStartedAt);
        } else if (
          now - lastOutputAt > LIVE_TUNING.speakingTailMs &&
          now - lastRemoteSoundAt > LIVE_TUNING.remoteTailMs
        ) {
          setPhase("listening");
        }
        return;
      case "listening": {
        if (!suppressed && remote >= LIVE_TUNING.remoteThreshold) {
          userTurnOpen = false;
          setPhase("speaking");
          return;
        }
        const lastUser = Math.max(lastInputAt, lastMicSpeechAt);
        if (
          userTurnOpen &&
          !speechStartedAt &&
          now - lastUser > LIVE_TUNING.thinkAfterMs
        ) {
          thinkingSince = now;
          setPhase("thinking");
        }
        return;
      }
      case "thinking":
        if (!suppressed && remote >= LIVE_TUNING.remoteThreshold) {
          userTurnOpen = false;
          setPhase("speaking");
        } else if (speechStartedAt) {
          setPhase("listening");
        } else if (now - thinkingSince > LIVE_TUNING.thinkTimeoutMs) {
          userTurnOpen = false;
          setPhase("listening");
        }
        return;
      default:
        return;
    }
  };

  const fail = (next: Partial<LiveSnapshot>) => {
    stopTicker();
    cleanupMedia();
    emit({ phase: "connecting", stage: "failed", ...next });
  };

  const attachRemote = (remote: MediaStream) => {
    if (audio) {
      audio.srcObject = remote;
      audio.muted = suppressed;
      void audio.play?.()?.catch?.(() => undefined);
    }
    remoteAnalyser = analyserFor(remote);
    remoteData = remoteAnalyser ? new Uint8Array(remoteAnalyser.fftSize) : null;
  };

  const start = async () => {
    if (snapshot.stage !== "setup" && snapshot.stage !== "failed") return;
    attempt += 1;
    const mine = attempt;
    const stale = () => disposed || mine !== attempt;
    session = null;
    pendingBody = null;
    suppressed = false;
    emit({ ...initial, phase: "connecting", stage: "connecting" });
    try {
      stream = await env.getUserMedia(LAVIE_MIC_CONSTRAINTS);
    } catch (error) {
      if (!stale()) fail({ micProblem: micProblem(error) });
      return;
    }
    if (stale()) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
      return;
    }
    context = env.createAudioContext();
    micAnalyser = analyserFor(stream);
    micData = micAnalyser ? new Uint8Array(micAnalyser.fftSize) : null;
    let offer: string;
    try {
      const peer = env.createPeerConnection();
      pc = peer;
      for (const track of stream.getAudioTracks()) peer.addTrack(track, stream);
      // The events channel must exist before the offer (it is negotiated).
      const events = peer.createDataChannel("oai-events");
      channel = events;
      events.onmessage = (event: MessageEvent) => onEvent(event.data);
      peer.ontrack = (event: RTCTrackEvent) =>
        attachRemote(event.streams[0] ?? new MediaStream([event.track]));
      const description = await peer.createOffer();
      await peer.setLocalDescription(description);
      await waitForIce(peer, env.iceTimeoutMs);
      offer = peer.localDescription?.sdp || description.sdp || "";
    } catch {
      if (!stale()) fail({ failure: { kind: "unavailable" } });
      return;
    }
    if (stale()) return;
    const controller = new AbortController();
    abort = controller;
    let created: LavieVoiceSession;
    try {
      created = await env.createSession(
        {
          locale: request.locale,
          mode: request.mode,
          sdp_offer: offer,
          voice: request.voice,
          ...(request.threadID
            ? { thread_id: request.threadID }
            : {
                ...(request.clientThreadID
                  ? { client_thread_id: request.clientThreadID }
                  : {}),
                ...(request.classID ? { class_id: request.classID } : {}),
              }),
        },
        controller.signal,
      );
    } catch (error) {
      if (stale()) return;
      abort = null;
      fail({ failure: classifyVoiceFailure(error) });
      return;
    }
    abort = null;
    if (stale()) {
      releaseUnused(created);
      return;
    }
    session = created;
    if (created.transport === "webrtc" && pc) {
      try {
        await pc.setRemoteDescription({
          sdp: created.sdp_answer,
          type: "answer",
        });
      } catch {
        if (stale()) return;
        releaseUnused(created);
        session = null;
        fail({ failure: { kind: "unavailable" } });
        return;
      }
      if (stale()) return;
      const peer = pc;
      peer.onconnectionstatechange = () => {
        if (
          peer.connectionState === "failed" ||
          peer.connectionState === "closed"
        )
          end("remote");
      };
      if (channel) channel.onclose = () => end("remote");
    } else {
      // Fake transport: no media connection at all.
      if (channel) channel.onmessage = null;
      try {
        pc?.close();
      } catch {
        // Already closed.
      }
      pc = null;
      channel = null;
      if (env.fakeEvents) {
        fakeListener = (event: Event) => {
          const detail = (event as CustomEvent<unknown>).detail;
          if (
            detail &&
            typeof detail === "object" &&
            (detail as { type?: unknown }).type === "session.closed"
          )
            end("remote");
          else onEvent(detail);
        };
        env.fakeEvents.addEventListener(LAVIE_FAKE_VOICE_EVENT, fakeListener);
      }
    }
    startedAt = env.now();
    deadline = startedAt + created.max_duration_seconds * 1000;
    lastInputAt = 0;
    lastOutputAt = 0;
    lastMicSpeechAt = 0;
    lastRemoteSoundAt = 0;
    speechStartedAt = 0;
    userTurnOpen = false;
    emit({
      elapsedSeconds: 0,
      maxSeconds: created.max_duration_seconds,
      phase: "listening",
      stage: "live",
      transport: created.transport,
    });
    ticker = env.setInterval(tick, LIVE_TUNING.tickMs);
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** The `<audio>` element Lavie plays through (webrtc). */
    attachAudio(element: HTMLAudioElement | null) {
      audio = element;
    },
    start: () => start(),
    end,
    /** `✋` / Space: true when Lavie was speaking and is now muted. */
    interrupt: () => interrupt(env.now()),
    toggleMic() {
      if (snapshot.stage !== "live") return;
      const muted = !snapshot.micMuted;
      for (const track of stream?.getAudioTracks() ?? [])
        track.enabled = !muted;
      speechStartedAt = 0;
      emit({ micMuted: muted });
    },
    retrySave() {
      if (snapshot.stage === "save_failed") void save();
    },
    /** Back to the setup screen after a failed start. */
    reset() {
      if (snapshot.stage === "failed") emit({ ...initial });
    },
    /** The dialog went away: end the call (its transcript is still saved). */
    dispose() {
      if (snapshot.stage === "live" || snapshot.stage === "connecting")
        end("user");
      disposed = true;
      stopTicker();
    },
  };
}

export type LiveVoiceSession = ReturnType<typeof createLiveVoiceSession>;

/** Browser implementations of the session's environment. */
export function browserLiveEnv(
  api: Pick<LiveSessionEnv, "createSession" | "completeSession">,
): LiveSessionEnv {
  return {
    ...api,
    clearInterval: (id) => window.clearInterval(id),
    createAudioContext: () => {
      const Context =
        typeof AudioContext === "function"
          ? AudioContext
          : (
              globalThis as unknown as {
                webkitAudioContext?: typeof AudioContext;
              }
            ).webkitAudioContext;
      if (!Context) return null;
      try {
        return new Context();
      } catch {
        return null;
      }
    },
    createPeerConnection: () => new RTCPeerConnection(),
    fakeEvents: typeof window === "undefined" ? null : window,
    getUserMedia: (constraints) => {
      const media = globalThis.navigator?.mediaDevices;
      if (!media?.getUserMedia)
        return Promise.reject(
          new DOMException("No microphone API.", "NotSupportedError"),
        );
      return media.getUserMedia(constraints);
    },
    iceTimeoutMs: LIVE_TUNING.iceTimeoutMs,
    now: () => performance.now(),
    setInterval: (callback, ms) => window.setInterval(callback, ms),
  };
}
