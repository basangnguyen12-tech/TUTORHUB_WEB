import {
  APIRequestError,
  type LavieVoiceSession,
  type LavieVoiceSessionCompletion,
} from "@tutorhub/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createLiveVoiceSession,
  LAVIE_FAKE_VOICE_EVENT,
  LIVE_TUNING,
  type LiveSessionEnv,
  type LiveSessionRequest,
} from "./lavieVoiceSession";

const sessionID = "55555555-5555-4555-8555-555555555555";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const OFFER =
  "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n";

function fakeTrack() {
  const track = {
    enabled: true,
    kind: "audio",
    readyState: "live",
    stop: vi.fn(() => {
      track.readyState = "ended";
    }),
  };
  return track;
}

function fakeStream() {
  const tracks = [fakeTrack()];
  return {
    stream: {
      getAudioTracks: () => tracks,
      getTracks: () => tracks,
    } as unknown as MediaStream,
    tracks,
  };
}

class FakeChannel {
  label: string;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  closed = false;
  constructor(label: string) {
    this.label = label;
  }
  close() {
    this.closed = true;
  }
  send(data: string) {
    this.onmessage?.({ data } as MessageEvent);
  }
}

class FakePeer {
  order: string[] = [];
  channel: FakeChannel | null = null;
  localDescription: RTCSessionDescriptionInit | null = null;
  remote: RTCSessionDescriptionInit | null = null;
  iceGatheringState = "complete";
  connectionState = "new";
  closed = false;
  ontrack: ((event: RTCTrackEvent) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  addTrack() {
    this.order.push("track");
  }
  createDataChannel(label: string) {
    this.order.push(`channel:${label}`);
    this.channel = new FakeChannel(label);
    return this.channel;
  }
  async createOffer() {
    this.order.push("offer");
    return { sdp: OFFER, type: "offer" as const };
  }
  async setLocalDescription(description: RTCSessionDescriptionInit) {
    this.localDescription = description;
  }
  async setRemoteDescription(description: RTCSessionDescriptionInit) {
    this.remote = description;
  }
  addEventListener() {}
  removeEventListener() {}
  close() {
    this.closed = true;
  }
}

/** Analysers report the level set for their stream (mic first, then Lavie). */
function fakeAudioContext(levels: { mic: number; remote: number }) {
  let created = 0;
  return {
    close: vi.fn(async () => undefined),
    createAnalyser: () => {
      const which = created === 0 ? "mic" : "remote";
      created += 1;
      return {
        fftSize: 512,
        getByteTimeDomainData(data: Uint8Array) {
          const swing = Math.round(levels[which] * 127);
          for (let index = 0; index < data.length; index += 1)
            data[index] = 128 + (index % 2 ? swing : -swing);
        },
        smoothingTimeConstant: 0,
      };
    },
    createMediaStreamSource: () => ({ connect: () => undefined }),
  } as unknown as AudioContext;
}

function voiceSession(
  overrides: Partial<LavieVoiceSession> = {},
): LavieVoiceSession {
  return {
    expires_at: "2026-12-03T09:00:00Z",
    max_duration_seconds: 120,
    mode: "tutor",
    model_alias: "voice",
    sdp_answer: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=setup:active\r\n",
    session_id: sessionID,
    transport: "webrtc",
    voice: "sage",
    ...overrides,
  };
}

function completion(): LavieVoiceSessionCompletion {
  return {
    billed_seconds: 12,
    messages: [],
    session_id: sessionID,
    status: "completed",
    thread_id: threadID,
    usage: {
      deep_runs: { limit: 5, used: 0 },
      reset_at: "2026-12-04T00:00:00+07:00",
      runs: { limit: 50, used: 1 },
      voice_seconds: { limit: 600, used: 12 },
      images_out: { used: 0, limit: 5 },
    },
  };
}

function setup(
  options: {
    session?: LavieVoiceSession;
    createSession?: LiveSessionEnv["createSession"];
    getUserMedia?: LiveSessionEnv["getUserMedia"];
    request?: Partial<LiveSessionRequest>;
  } = {},
) {
  const levels = { mic: 0, remote: 0 };
  const peer = new FakePeer();
  const mic = fakeStream();
  const fakeEvents = new EventTarget();
  const audio = {
    muted: false,
    pause: vi.fn(),
    play: vi.fn(async () => undefined),
    srcObject: null as MediaStream | null,
  };
  const createSession = vi.fn<LiveSessionEnv["createSession"]>(
    options.createSession ?? (async () => options.session ?? voiceSession()),
  );
  const completeSession = vi.fn<LiveSessionEnv["completeSession"]>(async () =>
    completion(),
  );
  const onSaved = vi.fn();
  const env: LiveSessionEnv = {
    clearInterval: (id) => window.clearInterval(id),
    completeSession,
    createAudioContext: () => fakeAudioContext(levels),
    createPeerConnection: () => peer as unknown as RTCPeerConnection,
    createSession,
    fakeEvents,
    getUserMedia: options.getUserMedia ?? (async () => mic.stream),
    iceTimeoutMs: 1500,
    now: () => Date.now(),
    setInterval: (callback, ms) => window.setInterval(callback, ms),
  };
  const live = createLiveVoiceSession(
    {
      locale: "vi",
      mode: "tutor",
      voice: "marin",
      ...options.request,
    },
    env,
    { onSaved },
  );
  live.attachAudio(audio as unknown as HTMLAudioElement);
  const say = (type: "input" | "output", delta: string, itemID?: string) =>
    peer.channel?.send(
      JSON.stringify({
        delta,
        type: `session.${type}_transcript.delta`,
        ...(itemID ? { item_id: itemID } : {}),
      }),
    );
  const remoteTrack = () =>
    peer.ontrack?.({
      streams: [{ getTracks: () => [] } as unknown as MediaStream],
      track: {} as MediaStreamTrack,
    } as unknown as RTCTrackEvent);
  return {
    audio,
    completeSession,
    createSession,
    fakeEvents,
    levels,
    live,
    mic,
    onSaved,
    peer,
    remoteTrack,
    say,
  };
}

async function settle(ms = 0) {
  await vi.advanceTimersByTimeAsync(ms);
}

describe("createLiveVoiceSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("negotiates the SDP through Core API with the events channel first", async () => {
    const t = setup({
      request: {
        classID: "66666666-6666-4666-8666-666666666666",
        clientThreadID: "77777777-7777-4777-8777-777777777777",
      },
    });
    await t.live.start();
    await settle();
    expect(t.peer.order).toEqual(["track", "channel:oai-events", "offer"]);
    expect(t.createSession).toHaveBeenCalledTimes(1);
    const [input] = t.createSession.mock.calls[0] ?? [];
    expect(input).toMatchObject({
      class_id: "66666666-6666-4666-8666-666666666666",
      client_thread_id: "77777777-7777-4777-8777-777777777777",
      locale: "vi",
      mode: "tutor",
      voice: "marin",
    });
    expect(input?.sdp_offer.startsWith("v=0")).toBe(true);
    expect(input).not.toHaveProperty("thread_id");
    expect(t.peer.remote).toEqual({
      sdp: voiceSession().sdp_answer,
      type: "answer",
    });
    expect(t.live.getSnapshot()).toMatchObject({
      maxSeconds: 120,
      phase: "listening",
      stage: "live",
      transport: "webrtc",
    });
  });

  it("turns transcript deltas into captions and infers the phases", async () => {
    const t = setup();
    await t.live.start();
    await settle();
    t.remoteTrack();
    t.say("input", "Em muốn ", "u1");
    t.say("input", "hỏi về phân số.", "u1");
    expect(t.live.getSnapshot().phase).toBe("listening");
    await settle(LIVE_TUNING.thinkAfterMs + 60);
    expect(t.live.getSnapshot().phase).toBe("thinking");
    t.say("output", "Được, ", "a1");
    t.say("output", "mình cùng xem nhé.", "a1");
    expect(t.live.getSnapshot().phase).toBe("speaking");
    expect(
      t.live.getSnapshot().turns.map(({ role, text }) => ({ role, text })),
    ).toEqual([
      { role: "user", text: "Em muốn hỏi về phân số." },
      { role: "assistant", text: "Được, mình cùng xem nhé." },
    ]);
    await settle(LIVE_TUNING.speakingTailMs + 120);
    expect(t.live.getSnapshot().phase).toBe("listening");

    // Ending stops the microphone, closes the connection and saves.
    await settle(9_000);
    t.live.end();
    expect(t.mic.tracks.every((track) => track.readyState === "ended")).toBe(
      true,
    );
    expect(t.peer.closed).toBe(true);
    await settle();
    expect(t.completeSession).toHaveBeenCalledWith(sessionID, {
      duration_seconds: expect.any(Number),
      status: "completed",
      turns: [
        { role: "user", text: "Em muốn hỏi về phân số." },
        { role: "assistant", text: "Được, mình cùng xem nhé." },
      ],
    });
    const body = t.completeSession.mock.calls[0]?.[1];
    expect(body?.duration_seconds).toBeGreaterThanOrEqual(10);
    expect(t.live.getSnapshot().stage).toBe("saved");
    expect(t.onSaved).toHaveBeenCalledWith(completion());
  });

  it("barges in within 200 ms when the student talks over Lavie", async () => {
    const t = setup();
    await t.live.start();
    await settle();
    t.remoteTrack();
    t.say("output", "Phân số là ", "a1");
    t.levels.remote = 0.3;
    await settle(60);
    expect(t.live.getSnapshot().phase).toBe("speaking");

    const onset = Date.now();
    t.levels.mic = 0.3;
    let waited = 0;
    while (!t.audio.muted && waited < 400) {
      await settle(10);
      waited += 10;
    }
    expect(t.audio.muted).toBe(true);
    expect(Date.now() - onset).toBeLessThanOrEqual(200);
    const snapshot = t.live.getSnapshot();
    expect(snapshot.phase).toBe("listening");
    expect(snapshot.interruptions).toBe(1);
    expect(snapshot.bargeInMs).toBeLessThanOrEqual(200);

    // The rest of the interrupted answer is not heard and not kept.
    t.say("output", "một phần của tổng thể.", "a1");
    expect(t.live.getSnapshot().turns).toHaveLength(1);
    // The student speaks, then Lavie answers again: a new, audible turn.
    t.levels.mic = 0;
    t.levels.remote = 0;
    t.say("input", "Cho em ví dụ.", "u2");
    t.say("output", "Ví dụ: một nửa.", "a2");
    expect(t.audio.muted).toBe(false);
    expect(
      t.live
        .getSnapshot()
        .turns.map(({ role, text }) => `${role}:${text.trim()}`),
    ).toEqual([
      "assistant:Phân số là",
      "user:Cho em ví dụ.",
      "assistant:Ví dụ: một nửa.",
    ]);
  });

  it("✋ interrupts at once, and only while Lavie is speaking", async () => {
    const t = setup();
    await t.live.start();
    await settle();
    expect(t.live.interrupt()).toBe(false);
    t.say("output", "Bắt đầu nhé.");
    expect(t.live.interrupt()).toBe(true);
    expect(t.audio.muted).toBe(true);
    expect(t.live.getSnapshot()).toMatchObject({
      bargeInMs: 0,
      phase: "listening",
    });
    // Muting the microphone stops the barge-in meter too.
    t.live.toggleMic();
    expect(t.mic.tracks[0]?.enabled).toBe(false);
    expect(t.live.getSnapshot().micMuted).toBe(true);
  });

  it("drives a fake transport from window events without media", async () => {
    const t = setup({ session: voiceSession({ transport: "fake" }) });
    await t.live.start();
    await settle();
    expect(t.peer.remote).toBeNull();
    expect(t.peer.closed).toBe(true);
    const emit = (detail: unknown) =>
      t.fakeEvents.dispatchEvent(
        new CustomEvent(LAVIE_FAKE_VOICE_EVENT, { detail }),
      );
    emit({ delta: "Xin chào", type: "session.input_transcript.delta" });
    emit({ delta: "Chào em!", type: "session.output_transcript.delta" });
    expect(t.live.getSnapshot().turns).toHaveLength(2);
    emit({ type: "session.closed" });
    expect(t.live.getSnapshot().endReason).toBe("remote");
    await settle();
    expect(t.completeSession).toHaveBeenCalledTimes(1);
  });

  it("ends at max_duration_seconds and cancels an empty call", async () => {
    const t = setup({ session: voiceSession({ max_duration_seconds: 15 }) });
    await t.live.start();
    await settle(15_100);
    expect(t.live.getSnapshot().endReason).toBe("timeout");
    expect(t.completeSession).toHaveBeenCalledWith(sessionID, {
      duration_seconds: 15,
      status: "cancelled",
      turns: [],
    });
  });

  it.each([
    [403, "solve_disabled_by_class_policy", "solve_disabled"],
    [403, "exam_locked", "exam_locked"],
    [429, "quota_exceeded", "quota"],
  ])(
    "fails a refused start (%s %s) and releases the microphone",
    async (status, code, kind) => {
      const t = setup({
        createSession: async () => {
          throw new APIRequestError(
            status,
            { code, status, title: code, type: "about:blank" },
            30,
          );
        },
      });
      await t.live.start();
      await settle();
      expect(t.live.getSnapshot()).toMatchObject({
        failure: { kind },
        stage: "failed",
      });
      expect(t.mic.tracks[0]?.readyState).toBe("ended");
      expect(t.peer.closed).toBe(true);
      expect(t.completeSession).not.toHaveBeenCalled();
    },
  );

  it("explains a denied microphone without calling the server", async () => {
    const t = setup({
      getUserMedia: async () => {
        throw new DOMException("denied", "NotAllowedError");
      },
    });
    await t.live.start();
    expect(t.live.getSnapshot()).toMatchObject({
      micProblem: "denied",
      stage: "failed",
    });
    expect(t.createSession).not.toHaveBeenCalled();
  });

  it("keeps the transcript after a failed save and retries the same body", async () => {
    const t = setup();
    t.completeSession.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await t.live.start();
    await settle();
    t.say("input", "Cảm ơn Lavie.");
    t.live.end();
    await settle();
    expect(t.live.getSnapshot()).toMatchObject({
      failure: { kind: "network" },
      stage: "save_failed",
    });
    t.live.retrySave();
    await settle();
    expect(t.completeSession).toHaveBeenCalledTimes(2);
    expect(t.completeSession.mock.calls[1]).toEqual(
      t.completeSession.mock.calls[0],
    );
    expect(t.live.getSnapshot().stage).toBe("saved");
  });

  it("closing while connecting releases the session it was given", async () => {
    let resolve: (value: LavieVoiceSession) => void = () => undefined;
    const t = setup({
      createSession: () =>
        new Promise<LavieVoiceSession>((done) => {
          resolve = done;
        }),
    });
    void t.live.start();
    await settle();
    expect(t.live.getSnapshot().stage).toBe("connecting");
    t.live.end();
    expect(t.live.getSnapshot().stage).toBe("closed");
    expect(t.mic.tracks[0]?.readyState).toBe("ended");
    resolve(voiceSession());
    await settle();
    expect(t.completeSession).toHaveBeenCalledWith(sessionID, {
      duration_seconds: 0,
      status: "cancelled",
      turns: [],
    });
  });
});
