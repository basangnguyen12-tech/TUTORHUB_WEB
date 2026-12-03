import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Route,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

// LAVIE-05B: Lavie voice on the real Messages page (Vite dev server), against
// a deterministic fixture Core API that follows the LAVIE-05A contract:
// 🎤 dictation (`POST …/audio/transcriptions`), 🔊 read aloud (device
// `speechSynthesis` first, `POST …/audio/speech` as the fallback) and 🎧 live
// voice (`POST …/voice/sessions` with the SDP offer, `…/complete` with the
// transcript). The microphone, MediaRecorder, RTCPeerConnection and
// speechSynthesis are in-page stand-ins driven by the test: Web Audio tones
// whose loudness the test sets, and an `oai-events` channel it writes to. No
// provider, storage or shared infrastructure is touched.
const origin = "http://127.0.0.1:5173";
const tenantID = randomUUID();
const userID = randomUUID();
const directID = randomUUID();
const classID = randomUUID();
const now = () => new Date().toISOString();

const offerSDP =
  "v=0\r\no=- 4611731400430051336 2 IN IP4 127.0.0.1\r\ns=lavie-e2e-offer\r\nt=0 0\r\n" +
  "a=group:BUNDLE 0 1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nc=IN IP4 0.0.0.0\r\n" +
  "a=mid:0\r\na=sendrecv\r\na=rtpmap:111 opus/48000/2\r\n" +
  "m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\na=mid:1\r\n";
const answerSDP =
  "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=lavie-e2e-answer\r\nt=0 0\r\n" +
  "a=group:BUNDLE 0 1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nc=IN IP4 0.0.0.0\r\n" +
  "a=mid:0\r\na=sendrecv\r\na=rtpmap:111 opus/48000/2\r\n" +
  "m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\nc=IN IP4 0.0.0.0\r\na=mid:1\r\n";

const dictated = "bài phương trình bậc hai này";
const typed = "Giải giúp em";
const answerUUID = "9a8b7c6d-1e2f-4a3b-8c9d-0e1f2a3b4c5d";
const firstQuestion = "Giải giúp em phương trình x² = 4.";
const firstAnswer = [
  "Ta có $x^2 = 4$ nên $x = \\pm 2$.",
  "",
  "```python",
  "print(2 ** 2)",
  "```",
  "",
  `Mã bài tập: ${answerUUID}.`,
].join("\n");
const secondQuestion = "Còn phương trình x² = 9 thì sao?";
const secondAnswer = "Tương tự, $x = \\pm 3$ vì $3^2 = 9$.";

const call = {
  you1: "Em muốn hỏi về định lý Pythagoras.",
  lavie1:
    "Trong tam giác vuông, bình phương cạnh huyền bằng tổng bình phương hai cạnh góc vuông.",
  unheard: "Ví dụ như tam giác có ba cạnh 3, 4, 5.",
  you2: "Cho em ví dụ với tam giác 3, 4, 5.",
  lavie2: "Với tam giác 3, 4, 5 ta có 9 + 16 = 25.",
};

type Role = "user" | "assistant";
type Mode = "tutor" | "solve";

interface StoredMessage {
  id: string;
  parent_message_id: string | null;
  role: Role;
  status: "complete";
  mode: Mode;
  model_alias: "standard" | "voice";
  content: string;
  created_at: string;
  feedback_rating: null;
  feedback_reason: null;
  reasoning_summary: null;
  audio_seconds?: number;
}

interface StoredThread {
  id: string;
  client_thread_id: string;
  title: string;
  current_leaf_message_id: string | null;
  last_message_at: string;
  created_at: string;
  version: number;
  messages: StoredMessage[];
}

interface Call {
  method: string;
  path: string;
  body: unknown;
  csrf?: string;
}

interface Upload {
  contentType: string;
  csrf?: string;
  raw: string;
}

interface VoiceSessionRecord {
  id: string;
  mode: Mode;
  threadID: string | null;
  clientThreadID: string | null;
}

function problemBody(status: number, code: string) {
  return { code, status, title: code, type: "about:blank" };
}

/** A valid 16-bit mono PCM WAV of silence (the server speech fallback). */
function silentWav(seconds: number, rate = 16_000) {
  const samples = Math.round(seconds * rate);
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0, "ascii");
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVE", 8, "ascii");
  wav.write("fmt ", 12, "ascii");
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36, "ascii");
  wav.writeUInt32LE(samples * 2, 40);
  return wav;
}

class LavieVoiceFixture {
  calls: Call[] = [];
  uploads: Upload[] = [];
  threads = new Map<string, StoredThread>();
  sessions = new Map<string, VoiceSessionRecord>();
  voiceEnabled = true;
  voiceUsed = 60;
  voiceLimit = 600;
  /** The exam lock in usage, and when it ends (epoch ms). */
  examLockUntil: number | null = null;
  billedSeconds = 30;
  savedThreadID: string | null = null;

  capabilities() {
    const on = { configured_enabled: true, enabled: true };
    return {
      tenant_id: tenantID,
      version: 0,
      can_manage_overrides: false,
      features: {
        conversations: on,
        lavie_ai: on,
        lavie_student_full_solutions: on,
        lavie_voice: {
          configured_enabled: this.voiceEnabled,
          enabled: this.voiceEnabled,
        },
      },
      operations: {
        create_conversation: { available: true, reason: "available" },
      },
      quotas: {},
    };
  }

  usage() {
    const remaining =
      this.examLockUntil === null
        ? 0
        : Math.ceil((this.examLockUntil - Date.now()) / 1000);
    return {
      runs: { used: 1, limit: 50 },
      deep_runs: { used: 0, limit: 5 },
      voice_seconds: { used: this.voiceUsed, limit: this.voiceLimit },
      reset_at: new Date(Date.now() + 864e5).toISOString(),
      ...(remaining > 0
        ? {
            active_exam_lock: {
              class_id: classID,
              class_title: "Toán 10A",
              mode: "locked",
              remaining_seconds: remaining,
              until: new Date(this.examLockUntil ?? 0).toISOString(),
            },
          }
        : {}),
    };
  }

  count(method: string, path: string) {
    return this.calls.filter(
      (item) => item.method === method && item.path === path,
    ).length;
  }

  bodies(method: string, path: string) {
    return this.calls
      .filter((item) => item.method === method && item.path === path)
      .map((item) => item.body as Record<string, unknown>);
  }

  project(thread: StoredThread, message: StoredMessage) {
    return {
      ...message,
      sibling_ids: thread.messages
        .filter((item) => item.parent_message_id === message.parent_message_id)
        .map((item) => item.id),
    };
  }

  threadView(thread: StoredThread) {
    return {
      id: thread.id,
      title: thread.title,
      title_source: "auto",
      default_mode: "tutor",
      pinned_at: null,
      current_leaf_message_id: thread.current_leaf_message_id,
      last_message_at: thread.last_message_at,
      created_at: thread.created_at,
      updated_at: thread.last_message_at,
      version: thread.version,
    };
  }

  detail(thread: StoredThread) {
    const chain: StoredMessage[] = [];
    let current = thread.messages.find(
      (item) => item.id === thread.current_leaf_message_id,
    );
    while (current) {
      chain.unshift(current);
      const parent = current.parent_message_id;
      current = thread.messages.find((item) => item.id === parent);
    }
    return {
      thread: this.threadView(thread),
      messages: chain.map((item) => this.project(thread, item)),
    };
  }

  newThread(
    title: string,
    clientThreadID: string = randomUUID(),
  ): StoredThread {
    const thread: StoredThread = {
      id: randomUUID(),
      client_thread_id: clientThreadID,
      title,
      current_leaf_message_id: null,
      last_message_at: now(),
      created_at: now(),
      version: 1,
      messages: [],
    };
    this.threads.set(thread.id, thread);
    return thread;
  }

  append(
    thread: StoredThread,
    role: Role,
    content: string,
    extra: Partial<StoredMessage> = {},
  ) {
    const message: StoredMessage = {
      id: randomUUID(),
      parent_message_id: thread.current_leaf_message_id,
      role,
      status: "complete",
      mode: "tutor",
      model_alias: "standard",
      content,
      created_at: now(),
      feedback_rating: null,
      feedback_reason: null,
      reasoning_summary: null,
      ...extra,
    };
    thread.messages.push(message);
    thread.current_leaf_message_id = message.id;
    thread.last_message_at = now();
    thread.version += 1;
    return message;
  }

  /** Two settled answers with math, code and an ID to read aloud. */
  seedAnswerThread() {
    const thread = this.newThread("Phương trình x² = 4");
    this.append(thread, "user", firstQuestion);
    const first = this.append(thread, "assistant", firstAnswer);
    this.append(thread, "user", secondQuestion);
    const second = this.append(thread, "assistant", secondAnswer);
    return { first, second, thread };
  }

  createSession(body: Record<string, unknown>) {
    if (this.examLockUntil !== null && this.examLockUntil > Date.now())
      return { status: 403, body: problemBody(403, "exam_locked") };
    if (this.voiceLimit - this.voiceUsed < 15)
      return { status: 429, body: problemBody(429, "quota_exceeded") };
    const record: VoiceSessionRecord = {
      id: randomUUID(),
      mode: body.mode === "solve" ? "solve" : "tutor",
      threadID: typeof body.thread_id === "string" ? body.thread_id : null,
      clientThreadID:
        typeof body.client_thread_id === "string"
          ? body.client_thread_id
          : null,
    };
    this.sessions.set(record.id, record);
    return {
      status: 201,
      body: {
        session_id: record.id,
        transport: "webrtc",
        sdp_answer: answerSDP,
        model_alias: "voice",
        voice: typeof body.voice === "string" ? body.voice : "alloy",
        mode: record.mode,
        expires_at: new Date(Date.now() + 120_000).toISOString(),
        max_duration_seconds: Math.min(
          300,
          Math.max(15, this.voiceLimit - this.voiceUsed),
        ),
      },
    };
  }

  complete(sessionID: string, body: Record<string, unknown>) {
    const record = this.sessions.get(sessionID);
    if (!record) return { status: 404, body: problemBody(404, "not_found") };
    this.sessions.delete(sessionID);
    const turns = Array.isArray(body.turns)
      ? (body.turns as { role: Role; text: string }[])
      : [];
    if (body.status !== "completed" || turns.length === 0)
      return {
        status: 200,
        body: {
          session_id: sessionID,
          status: "cancelled",
          billed_seconds: 0,
          messages: [],
          usage: this.usage(),
        },
      };
    const thread =
      (record.threadID ? this.threads.get(record.threadID) : undefined) ??
      this.newThread(
        "Định lý Pythagoras",
        record.clientThreadID ?? randomUUID(),
      );
    const messages = turns.map((turn) =>
      this.append(thread, turn.role, turn.text, {
        mode: record.mode,
        model_alias: "voice",
      }),
    );
    this.voiceUsed += this.billedSeconds;
    this.savedThreadID = thread.id;
    return {
      status: 200,
      body: {
        session_id: sessionID,
        status: "completed",
        billed_seconds: this.billedSeconds,
        thread_id: thread.id,
        messages: messages.map((message) => this.project(thread, message)),
        usage: this.usage(),
      },
    };
  }
}

const conversations = [
  {
    id: directID,
    kind: "direct",
    title: "Cô Hạnh",
    participants: [],
    viewer_access: { can_post_messages: true },
    unread_count: 0,
    unread_count_capped: false,
    created_at: now(),
    updated_at: now(),
  },
];

async function serveApi(page: Page, fixture: LavieVoiceFixture) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    const csrf = request.headers()["x-csrf-token"];
    let body: unknown = null;
    const contentType = request.headers()["content-type"] ?? "";
    if (method !== "GET" && contentType.startsWith("application/json")) {
      try {
        body = request.postDataJSON() as unknown;
      } catch {
        body = null;
      }
    }
    const lavie = path.startsWith(`tenants/${tenantID}/lavie/`)
      ? path.slice(`tenants/${tenantID}/lavie/`.length)
      : null;
    fixture.calls.push({ body, csrf, method, path: lavie ?? path });
    const json = (data: unknown, status = 200) =>
      route.fulfill({
        body: JSON.stringify(data),
        contentType:
          status >= 400 ? "application/problem+json" : "application/json",
        headers: { "cache-control": "no-store" },
        status,
      });
    const problem = (status: number, code: string) =>
      json(problemBody(status, code), status);
    if (path === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && csrf !== "fixture") return problem(403, "csrf");
    if (path === `tenants/${tenantID}/capabilities`)
      return json(fixture.capabilities());
    if (path === "conversations" && method === "GET")
      return json({ items: conversations, next_cursor: null });
    if (path === `conversations/${directID}` && method === "GET")
      return json(conversations[0]);
    if (path.startsWith("conversations/") && method !== "GET")
      return route.fulfill({ status: 204 });
    if (lavie === null)
      return method === "GET" ? json({ items: [] }) : problem(404, "not_found");

    const input = (body ?? {}) as Record<string, unknown>;
    if (lavie === "usage") return json(fixture.usage());
    if (lavie === "classes") return json({ items: [] });
    if (lavie === "audio/transcriptions" && method === "POST") {
      fixture.uploads.push({
        contentType,
        csrf,
        raw: request.postDataBuffer()?.toString("latin1") ?? "",
      });
      fixture.voiceUsed += 4;
      return json({ text: dictated, duration_seconds: 4 });
    }
    if (lavie === "audio/speech" && method === "POST")
      return route.fulfill({
        body: silentWav(3),
        contentType: "audio/wav",
        headers: { "cache-control": "no-store" },
        status: 200,
      });
    if (lavie === "voice/sessions" && method === "POST") {
      const created = fixture.createSession(input);
      return json(created.body, created.status);
    }
    const completeMatch = /^voice\/sessions\/([^/]+)\/complete$/.exec(lavie);
    if (completeMatch && method === "POST") {
      const completed = fixture.complete(completeMatch[1] ?? "", input);
      return json(completed.body, completed.status);
    }
    if (lavie === "threads" && method === "GET")
      return json({
        items: [...fixture.threads.values()]
          .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
          .map((thread) => fixture.threadView(thread)),
        next_cursor: null,
      });
    const threadMatch = /^threads\/([^/]+)$/.exec(lavie);
    if (threadMatch && method === "GET") {
      const thread = fixture.threads.get(threadMatch[1] ?? "");
      return thread ? json(fixture.detail(thread)) : problem(404, "not_found");
    }
    if (/^threads\/[^/]+\/artifacts$/.test(lavie)) return json({ items: [] });
    return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
  });
}

/** What the in-page stand-ins expose to the test. */
interface VoiceProbe {
  /** A getUserMedia rejection to simulate (a DOMException name), or null. */
  deny: string | null;
  gumCalls: number;
  order: string[];
  answers: string[];
  utterances: { text: string; rate: number; lang: string }[];
  cancels: number;
  /** Whether a Vietnamese device voice is installed. */
  viVoice: boolean;
  recognitionTouched: boolean;
  setMic(level: number): void;
  setRemote(level: number): void;
  emit(event: Record<string, unknown>): void;
  liveTracks(): number;
  /** The latest microphone stream handed to Lavie. */
  lastMic(): MediaStream | null;
  finishUtterance(): void;
}

type VoiceWindow = Window & { __lavieVoice: VoiceProbe };

/**
 * In-page stand-ins for the microphone (a Web Audio tone whose gain the test
 * sets), MediaRecorder (a fixed WebM clip), RTCPeerConnection (the SDP offer
 * above, a remote tone, an `oai-events` channel the test writes to) and
 * speechSynthesis. SpeechRecognition is a tripwire: ADR-0049 §5 forbids it.
 */
function installVoiceMocks({ offer }: { offer: string }) {
  let context: AudioContext | null = null;
  const micGains: GainNode[] = [];
  const remoteGains: GainNode[] = [];
  const micStreams: MediaStream[] = [];
  const channels: FakeChannel[] = [];
  let micLevel = 0;
  let remoteLevel = 0;

  const audio = () => {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    return context;
  };
  const tone = (frequency: number, level: number, gains: GainNode[]) => {
    const ctx = audio();
    const oscillator = ctx.createOscillator();
    oscillator.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.value = level;
    const destination = ctx.createMediaStreamDestination();
    oscillator.connect(gain).connect(destination);
    oscillator.start();
    gains.push(gain);
    return destination.stream;
  };

  class FakeChannel {
    readonly label: string;
    readyState: RTCDataChannelState = "open";
    onmessage: ((event: MessageEvent) => void) | null = null;
    onclose: ((event: Event) => void) | null = null;
    onopen: ((event: Event) => void) | null = null;
    constructor(label: string) {
      this.label = label;
    }
    send() {}
    close() {
      this.readyState = "closed";
    }
    addEventListener() {}
    removeEventListener() {}
  }

  class FakeUtterance {
    text: string;
    lang = "";
    rate = 1;
    pitch = 1;
    volume = 1;
    voice: SpeechSynthesisVoice | null = null;
    onstart: ((event: Event) => void) | null = null;
    onend: ((event: Event) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    onboundary: ((event: Event) => void) | null = null;
    onmark: ((event: Event) => void) | null = null;
    onpause: ((event: Event) => void) | null = null;
    onresume: ((event: Event) => void) | null = null;
    constructor(text = "") {
      this.text = text;
    }
    addEventListener() {}
    removeEventListener() {}
  }

  let speaking: FakeUtterance | null = null;
  const probe: VoiceProbe = {
    deny: null,
    gumCalls: 0,
    order: [],
    answers: [],
    utterances: [],
    cancels: 0,
    viVoice: true,
    recognitionTouched: false,
    setMic(level) {
      micLevel = level;
      for (const gain of micGains) gain.gain.value = level;
    },
    setRemote(level) {
      remoteLevel = level;
      for (const gain of remoteGains) gain.gain.value = level;
    },
    emit(event) {
      channels
        .at(-1)
        ?.onmessage?.(
          new MessageEvent("message", { data: JSON.stringify(event) }),
        );
    },
    lastMic: () => micStreams.at(-1) ?? null,
    liveTracks: () =>
      micStreams
        .flatMap((stream) => stream.getTracks())
        .filter((track) => track.readyState === "live").length,
    finishUtterance() {
      const current = speaking;
      speaking = null;
      synth.speaking = false;
      current?.onend?.(new Event("end"));
    },
  };
  (window as unknown as VoiceWindow).__lavieVoice = probe;

  // Microphone.
  const media = navigator.mediaDevices;
  media.getUserMedia = async () => {
    probe.gumCalls += 1;
    if (probe.deny) throw new DOMException("Microphone blocked.", probe.deny);
    const stream = tone(440, micLevel, micGains);
    micStreams.push(stream);
    return stream;
  };

  // MediaRecorder: a fixed WebM (EBML) clip, delivered when stopped.
  class FakeMediaRecorder extends EventTarget {
    static isTypeSupported(type: string) {
      return type === "audio/webm;codecs=opus" || type === "audio/webm";
    }
    readonly stream: MediaStream;
    readonly mimeType: string;
    state: RecordingState = "inactive";
    ondataavailable: ((event: BlobEvent) => void) | null = null;
    onstop: ((event: Event) => void) | null = null;
    constructor(stream: MediaStream, options: MediaRecorderOptions = {}) {
      super();
      this.stream = stream;
      this.mimeType = options.mimeType ?? "audio/webm";
    }
    start() {
      this.state = "recording";
    }
    stop() {
      if (this.state === "inactive") return;
      this.state = "inactive";
      window.setTimeout(() => {
        const data = new Blob(
          [new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x42, 0x86, 0x81, 0x01])],
          { type: this.mimeType },
        );
        this.ondataavailable?.(new BlobEvent("dataavailable", { data }));
        const stopped = new Event("stop");
        this.onstop?.(stopped);
        this.dispatchEvent(stopped);
      }, 0);
    }
    pause() {}
    resume() {}
    requestData() {}
  }
  window.MediaRecorder = FakeMediaRecorder as unknown as typeof MediaRecorder;

  // RTCPeerConnection: records the handshake order; the remote side is a tone.
  class FakePeerConnection extends EventTarget {
    localDescription: RTCSessionDescriptionInit | null = null;
    remoteDescription: RTCSessionDescriptionInit | null = null;
    iceGatheringState: RTCIceGatheringState = "new";
    connectionState: RTCPeerConnectionState = "new";
    ontrack:
      | ((event: { track: MediaStreamTrack; streams: MediaStream[] }) => void)
      | null = null;
    onconnectionstatechange: ((event: Event) => void) | null = null;
    addTrack(track: MediaStreamTrack) {
      probe.order.push(`track:${track.kind}`);
      return {};
    }
    createDataChannel(label: string) {
      probe.order.push(`channel:${label}`);
      const channel = new FakeChannel(label);
      channels.push(channel);
      return channel;
    }
    async createOffer() {
      probe.order.push("offer");
      return { sdp: offer, type: "offer" as const };
    }
    async setLocalDescription(description: RTCSessionDescriptionInit) {
      this.localDescription = description;
      this.iceGatheringState = "complete";
    }
    async setRemoteDescription(description: RTCSessionDescriptionInit) {
      this.remoteDescription = description;
      probe.answers.push(description.sdp ?? "");
      this.connectionState = "connected";
      const remote = tone(220, remoteLevel, remoteGains);
      const track = remote.getAudioTracks()[0];
      window.setTimeout(() => {
        if (track) this.ontrack?.({ streams: [remote], track });
      }, 0);
    }
    getSenders() {
      return [];
    }
    close() {
      this.connectionState = "closed";
      probe.order.push("close");
    }
  }
  window.RTCPeerConnection =
    FakePeerConnection as unknown as typeof RTCPeerConnection;

  // speechSynthesis with one Vietnamese voice (unless the test removes it).
  const voices = [
    {
      default: true,
      lang: "vi-VN",
      localService: true,
      name: "Lavie E2E Tiếng Việt",
      voiceURI: "lavie-e2e-vi",
    },
  ] as unknown as SpeechSynthesisVoice[];
  const synth = {
    paused: false,
    pending: false,
    speaking: false,
    onvoiceschanged: null,
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => true,
    getVoices: () => (probe.viVoice ? voices : []),
    speak(utterance: FakeUtterance) {
      probe.utterances.push({
        lang: utterance.lang,
        rate: utterance.rate,
        text: utterance.text,
      });
      synth.speaking = true;
      speaking = utterance;
      window.setTimeout(() => {
        if (speaking === utterance) utterance.onstart?.(new Event("start"));
      }, 0);
    },
    cancel() {
      probe.cancels += 1;
      synth.speaking = false;
      speaking = null;
    },
    pause() {},
    resume() {},
  };
  Object.defineProperty(window, "speechSynthesis", {
    configurable: true,
    value: synth,
  });
  window.SpeechSynthesisUtterance =
    FakeUtterance as unknown as typeof SpeechSynthesisUtterance;

  // ADR-0049 §5: browser speech recognition must never be touched.
  for (const name of ["SpeechRecognition", "webkitSpeechRecognition"])
    Object.defineProperty(window, name, {
      configurable: true,
      get() {
        probe.recognitionTouched = true;
        return undefined;
      },
    });
}

async function openMessages(
  context: BrowserContext,
  fixture: LavieVoiceFixture,
  start: string,
) {
  const page = await context.newPage();
  await page.routeWebSocket("ws://127.0.0.1:5173/**", () => {});
  await page.addInitScript(installVoiceMocks, { offer: offerSDP });
  await serveApi(page, fixture);
  await page.route(
    (url) => url.pathname.startsWith("/app/messages"),
    async (route) => {
      if (!route.request().isNavigationRequest()) return route.fallback();
      const source = await (
        await page.request.get(origin + "/src/pages/ConversationsPage.tsx")
      ).text();
      const dep = (suffix: string) => {
        for (const match of source.matchAll(/from\s+"([^"]+)"/g)) {
          const url = match[1] ?? "";
          if (url.split("?")[0]?.endsWith("/" + suffix))
            return JSON.stringify(url);
        }
        throw new Error("Vite dependency is missing: " + suffix);
      };
      const data = JSON.stringify({
        session: {
          user: {
            id: userID,
            email: "minh.anh@example.test",
            display_name: "Minh Anh",
            locale: "vi",
            timezone: "Asia/Ho_Chi_Minh",
          },
          active_tenant: {
            id: tenantID,
            slug: "tutorhub-e2e",
            name: "TutorHub E2E",
            role: "student",
            is_active: true,
            status: "active",
            version: 1,
          },
          memberships: [],
          permissions: ["tenant.view"],
        },
      });
      const bootstrap = [
        'import Refresh from "/@react-refresh"; Refresh.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => t => t; window.__vite_plugin_react_preamble_installed__ = true;',
        "const React=(await import(" + dep("react.js") + ")).default;",
        "const router=await import(" + dep("react-router.js") + ");",
        "const query=await import(" + dep("@tanstack_react-query.js") + ");",
        "const {I18nProvider}=await import(" + dep("i18n.tsx") + ");",
        "const {SessionProvider}=await import(" + dep("session.tsx") + ");",
        'const {ConversationsPage}=await import("/src/pages/ConversationsPage.tsx");',
        'const {createRoot}=(await import("/@id/react-dom/client")).default;',
        'await Promise.all([import("/src/styles.css"),import("/@id/@tutorhub/design-tokens/tokens.css"),import("/@id/@tutorhub/ui/styles.css")]);',
        "const data=" + data + "; const h=React.createElement;",
        'document.documentElement.lang="vi";',
        'const page=h(ConversationsPage); const routes=h(router.Routes,null,h(router.Route,{path:"/app/messages",element:page}),h(router.Route,{path:"/app/messages/lavie",element:page}),h(router.Route,{path:"/app/messages/lavie/:threadId",element:page}),h(router.Route,{path:"/app/messages/:conversationId",element:page}));',
        'createRoot(document.getElementById("root")).render(h(query.QueryClientProvider,{client:new query.QueryClient({defaultOptions:{queries:{retry:false}}})},h(I18nProvider,{initialLanguage:"vi"},h(SessionProvider,{mode:{kind:"static",currentUser:data.session}},h(router.BrowserRouter,null,h("div",{className:"e2e-shell"},h("div",{className:"e2e-shell__topbar","aria-hidden":"true"}),h("main",{className:"e2e-shell__main"},routes)))))));',
      ].join("\n");
      await route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html lang="vi"><head><title>Tin nhắn</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>.e2e-shell{display:flex;height:100dvh;flex-direction:column;background:#fff}.e2e-shell__topbar{display:none}.e2e-shell__main{display:flex;min-height:0;flex:1 1 auto}@media (max-width:680px){.e2e-shell__topbar{display:block;flex:0 0 70px;border-bottom:1px solid #e5e7eb}}</style></head><body style="margin:0"><div id="root"></div><script type="module">' +
          bootstrap +
          "</script></body></html>",
      });
    },
  );
  await page.goto(origin + start);
  return page;
}

async function expectNoSeriousAxeViolations(page: Page, label: string) {
  await settle(page);
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    // Radix menus and dialogs aria-hide the page while they own focus.
    .disableRules(["aria-hidden-focus"])
    .analyze();
  expect(
    report.violations
      .filter(
        (violation) =>
          violation.impact === "serious" || violation.impact === "critical",
      )
      .map(
        (violation) =>
          `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
      ),
    label,
  ).toEqual([]);
}

/** Evidence screenshots only when LAVIE_EVIDENCE_DIR is set. */
async function evidence(page: Page, name: string) {
  const directory = process.env.LAVIE_EVIDENCE_DIR?.trim();
  if (!directory) return;
  mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: path.resolve(directory, `${name}.png`) });
}

function composer(page: Page) {
  return page.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function liveStatus(page: Page) {
  return page.locator('.lavie-chat__body > [aria-live="polite"]');
}

function micButton(page: Page) {
  return page.getByRole("button", { name: "Nhập bằng giọng nói" });
}

function talkButton(page: Page) {
  return page.getByRole("button", { name: "Thoại trực tiếp" });
}

function liveDialog(page: Page) {
  return page.getByRole("dialog", { name: "Thoại trực tiếp với Lavie" });
}

/** The stand-ins' state, read in the page. */
function voiceState(page: Page) {
  return page.evaluate(() => {
    const voice = (window as unknown as VoiceWindow).__lavieVoice;
    return {
      answers: [...voice.answers],
      cancels: voice.cancels,
      gumCalls: voice.gumCalls,
      liveTracks: voice.liveTracks(),
      order: [...voice.order],
      recognitionTouched: voice.recognitionTouched,
      utterances: voice.utterances.map((item) => ({ ...item })),
    };
  });
}

function setMic(page: Page, level: number) {
  return page.evaluate(
    (value) => (window as unknown as VoiceWindow).__lavieVoice.setMic(value),
    level,
  );
}

function setRemote(page: Page, level: number) {
  return page.evaluate(
    (value) => (window as unknown as VoiceWindow).__lavieVoice.setRemote(value),
    level,
  );
}

function emit(page: Page, event: Record<string, unknown>) {
  return page.evaluate(
    (value) => (window as unknown as VoiceWindow).__lavieVoice.emit(value),
    event,
  );
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    return root.scrollWidth - root.clientWidth;
  });
  expect(overflow, label).toBeLessThanOrEqual(0);
}

/**
 * Zero Audio Retention: no audio or SDP anywhere in Web Storage, IndexedDB or
 * the Cache API, and no chat or transcript text either. The one exception is
 * the composer draft that LAVIE-01B keeps in sessionStorage
 * (`tutorhub:draft:v1:…`, app/clientDrafts.ts): once dictated words are in the
 * message box they are the student's own draft, exactly like typed text.
 */
async function expectNothingRetained(
  page: Page,
  texts: string[],
  composerDraft: string | null = null,
) {
  const stored = await page.evaluate(async () => {
    const entries = (storage: Storage) =>
      Array.from({ length: storage.length }, (_, index) => {
        const key = storage.key(index) ?? "";
        return { key, value: storage.getItem(key) ?? "" };
      });
    const databases =
      typeof indexedDB.databases === "function"
        ? (await indexedDB.databases()).map((item) => item.name ?? "")
        : [];
    const cacheNames = "caches" in window ? await caches.keys() : [];
    return {
      cacheNames,
      databases,
      local: entries(localStorage),
      session: entries(sessionStorage),
    };
  });
  const draftPrefix = "tutorhub:draft:v1:";
  const media = [
    "lavie-e2e-offer",
    "lavie-e2e-answer",
    "a=rtpmap",
    "v=0",
    "data:audio",
    "RIFF",
    "audio/webm",
    "audio/wav",
    "blob:",
  ];
  for (const [area, entries] of [
    ["localStorage", stored.local],
    ["sessionStorage", stored.session],
  ] as const) {
    for (const { key, value } of entries) {
      const entry = `${key}=${value}`;
      for (const needle of media)
        expect(entry, `${area} holds "${needle}"`).not.toContain(needle);
      if (area === "sessionStorage" && key.startsWith(draftPrefix)) {
        const draft = JSON.parse(value) as {
          kind?: string;
          value?: { text?: string };
        };
        expect(draft.kind, `${area} draft ${key}`).toBe("lavie_composer");
        expect(draft.value?.text ?? "", `${area} draft ${key}`).toBe(
          composerDraft ?? "",
        );
        continue;
      }
      for (const needle of texts)
        expect(entry, `${area} holds "${needle}"`).not.toContain(needle);
    }
  }
  expect(stored.databases, "IndexedDB databases").toEqual([]);
  expect(stored.cacheNames, "Cache API caches").toEqual([]);
}

/** Waits for finite CSS animations (dialog open/close) to settle. */
async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming();
          return (
            timing !== undefined &&
            typeof timing.endTime === "number" &&
            Number.isFinite(timing.endTime)
          );
        })
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}

test.describe("LAVIE-05 Lavie voice", () => {
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      locale: "vi-VN",
      viewport: { width: 1440, height: 900 },
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("voice off hides 🎤🎧🔊; on, dictation lands after the typed text and the microphone stops", async () => {
    const fixture = new LavieVoiceFixture();
    fixture.voiceEnabled = false;
    const { thread } = fixture.seedAnswerThread();
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie/${thread.id}`,
    );
    await expect(page.getByText(secondQuestion)).toBeVisible();
    await expect(composer(page)).toBeVisible();
    await expect(micButton(page)).toHaveCount(0);
    await expect(talkButton(page)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Nghe câu trả lời" }),
    ).toHaveCount(0);
    await evidence(page, "lavie-05-01-voice-off");

    // lavie_voice on (both flags): every voice control appears.
    fixture.voiceEnabled = true;
    await page.reload();
    await expect(page.getByText(secondQuestion)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Nghe câu trả lời" }),
    ).toHaveCount(2);
    const mic = micButton(page);
    await expect(mic).toBeVisible();
    await expect(mic).not.toHaveAttribute("aria-disabled", "true");
    await expect(talkButton(page)).toBeVisible();

    // 🎤: waveform and 0:00 / 2:00, then ✓ inserts after the typed text.
    const box = composer(page);
    await box.fill(typed);
    await mic.click();
    const recorder = page.locator('.lavie-recorder[data-phase="recording"]');
    await expect(recorder).toBeVisible();
    await expect(recorder.locator(".lavie-wave")).toBeVisible();
    await expect(recorder.locator(".lavie-recorder__time")).toContainText(
      "0:00 / 2:00",
    );
    const confirm = page.getByRole("button", { name: "Xác nhận ghi âm" });
    await expect(confirm).toBeFocused();
    await setMic(page, 0.4);
    // The waveform follows the microphone: the bars rise as the student speaks.
    await expect
      .poll(() =>
        recorder
          .locator(".lavie-wave__bar")
          .evaluateAll(
            (bars) =>
              bars.filter(
                (bar) =>
                  Number(
                    (bar as HTMLElement).style.getPropertyValue(
                      "--lavie-wave-level",
                    ),
                  ) > 0.5,
              ).length,
          ),
      )
      .toBeGreaterThanOrEqual(12);
    expect((await voiceState(page)).liveTracks).toBe(1);
    await evidence(page, "lavie-05-02-dictation-recording");
    await expectNoSeriousAxeViolations(page, "dictation recording");

    const usageReads = fixture.count("GET", "usage");
    await confirm.click();
    await expect(box).toHaveValue(`${typed} ${dictated}`);
    await expect(liveStatus(page)).toContainText(
      "Đã thêm lời nói vào ô soạn tin.",
    );
    await expect(page.locator(".lavie-recorder")).toHaveCount(0);
    expect((await voiceState(page)).liveTracks).toBe(0);
    await expect
      .poll(() => fixture.count("GET", "usage"))
      .toBeGreaterThan(usageReads);
    expect(fixture.uploads).toHaveLength(1);
    const upload = fixture.uploads[0];
    expect(upload?.csrf).toBe("fixture");
    expect(upload?.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(upload?.raw).toMatch(
      /name="file"; filename="clip"\r\nContent-Type: audio\/webm\r\n/,
    );
    expect(upload?.raw).toContain('name="locale"\r\n\r\nvi\r\n');
    expect(upload?.raw).toMatch(/name="duration_ms"\r\n\r\n\d+\r\n/);
    await evidence(page, "lavie-05-03-dictation-inserted");

    // Escape cancels: the microphone stops and nothing is sent.
    await mic.click();
    await expect(recorder).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".lavie-recorder")).toHaveCount(0);
    expect((await voiceState(page)).liveTracks).toBe(0);
    expect(fixture.uploads).toHaveLength(1);
    await expect(box).toHaveValue(`${typed} ${dictated}`);

    // A denied microphone explains what to do and keeps the draft.
    await page.evaluate(() => {
      (window as unknown as VoiceWindow).__lavieVoice.deny = "NotAllowedError";
    });
    await mic.click();
    const notice = page.locator(".lavie-voice-notice");
    await expect(notice).toContainText(
      "Lavie chưa được phép dùng micrô. Hãy bấm biểu tượng ổ khóa",
    );
    await expect(box).toHaveValue(`${typed} ${dictated}`);
    const tryAgain = notice.getByRole("button", { name: "Thử lại micrô" });
    await expect(tryAgain).toBeVisible();
    await evidence(page, "lavie-05-04-mic-denied");
    await expectNoSeriousAxeViolations(page, "microphone denied");

    // Allowed now: "Thử lại micrô" records again; ✕ cancels.
    await page.evaluate(() => {
      (window as unknown as VoiceWindow).__lavieVoice.deny = null;
    });
    await tryAgain.click();
    await expect(recorder).toBeVisible();
    await page.getByRole("button", { name: "Hủy ghi âm" }).click();
    await expect(page.locator(".lavie-recorder")).toHaveCount(0);
    await expect(box).toBeFocused();
    expect((await voiceState(page)).liveTracks).toBe(0);
    expect(fixture.uploads).toHaveLength(1);
    await expect(box).toHaveValue(`${typed} ${dictated}`);

    await expectNothingRetained(
      page,
      [dictated, typed],
      `${typed} ${dictated}`,
    );
    expect((await voiceState(page)).recognitionTouched).toBe(false);
  });

  test("🔊 reads answers aloud normalised, one at a time, at the chosen speed, with the server fallback", async () => {
    const fixture = new LavieVoiceFixture();
    const { first, thread } = fixture.seedAnswerThread();
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie/${thread.id}`,
    );
    await expect(page.getByText(secondQuestion)).toBeVisible();
    // One 🔊 per answer; its name flips to "Dừng đọc" while it reads.
    const speakers = page.locator("button.lavie-speak");
    const speakButtons = page.getByRole("button", { name: "Nghe câu trả lời" });
    await expect(speakers).toHaveCount(2);
    await expect(speakButtons).toHaveCount(2);

    // The first answer: on the device, normalised (no raw math, code or IDs).
    await speakers.nth(0).click();
    const stop = page.getByRole("button", { name: "Dừng đọc" });
    await expect(stop).toHaveCount(1);
    await expect(stop).toHaveAttribute("aria-pressed", "true");
    const opening = (await voiceState(page)).utterances[0];
    expect(opening?.lang).toBe("vi-VN");
    expect(opening?.rate).toBe(1);
    expect(opening?.text).toContain("x bình phương bằng 4");
    expect(opening?.text).toContain("cộng trừ 2");
    expect(opening?.text).not.toMatch(/[$\\^`]/);
    expect(opening?.text).not.toContain(answerUUID.slice(0, 8));

    // Speed: 1,5× applies at once to the piece being read.
    const speed = page.getByRole("button", { name: "Tốc độ đọc: 1×" });
    await speed.click();
    await page.getByRole("menuitemradio", { name: "1,5×" }).click();
    await expect(
      page.getByRole("button", { name: "Tốc độ đọc: 1,5×" }),
    ).toBeVisible();
    const respoken = (await voiceState(page)).utterances.at(-1);
    expect(respoken?.rate).toBe(1.5);
    expect(respoken?.text).toBe(opening?.text);
    await evidence(page, "lavie-05-05-read-aloud");
    await expectNoSeriousAxeViolations(page, "reading aloud");

    // One answer at a time: starting the second one stops the first.
    await speakers.nth(1).click();
    await expect(stop).toHaveCount(1);
    await expect(speakers.nth(1)).toHaveAccessibleName("Dừng đọc");
    await expect(speakers.nth(0)).toHaveAccessibleName("Nghe câu trả lời");
    expect((await voiceState(page)).cancels).toBeGreaterThan(0);
    const second = (await voiceState(page)).utterances.at(-1);
    expect(second?.text).toContain("cộng trừ 3");
    expect(second?.rate).toBe(1.5);
    await stop.click();
    await expect(speakButtons).toHaveCount(2);

    // Read the first answer to its end: every piece is normalised.
    const before = (await voiceState(page)).utterances.length;
    await speakers.nth(0).click();
    await expect(stop).toHaveCount(1);
    for (let guard = 0; guard < 20; guard += 1) {
      if ((await stop.count()) === 0) break;
      await page.evaluate(() =>
        (window as unknown as VoiceWindow).__lavieVoice.finishUtterance(),
      );
    }
    await expect(speakButtons).toHaveCount(2);
    const spoken = (await voiceState(page)).utterances
      .map((item) => item.text)
      .slice(before)
      .join(" ");
    expect(spoken).toContain("Đoạn mã Python");
    expect(spoken).not.toMatch(/[$\\^`]|print\(|\*\*/);
    expect(spoken).not.toContain(answerUUID.slice(0, 8));

    // No Vietnamese voice on the device: POST …/audio/speech plays instead.
    await page.evaluate(() => {
      (window as unknown as VoiceWindow).__lavieVoice.viVoice = false;
    });
    const deviceReads = (await voiceState(page)).utterances.length;
    await speakers.nth(0).click();
    await expect.poll(() => fixture.count("POST", "audio/speech")).toBe(1);
    await expect(stop).toHaveCount(1);
    const request = fixture.bodies("POST", "audio/speech")[0];
    expect(request).toMatchObject({
      locale: "vi",
      message_id: first.id,
      speed: 1.5,
    });
    expect(String(request?.text)).toContain("x bình phương bằng 4");
    expect(String(request?.text)).not.toMatch(/[$\\^`]/);
    expect(String(request?.text)).not.toContain(answerUUID.slice(0, 8));
    expect(
      fixture.calls.find((item) => item.path === "audio/speech")?.csrf,
    ).toBe("fixture");
    expect((await voiceState(page)).utterances.length).toBe(deviceReads);
    await stop.click();
    await expect(speakButtons).toHaveCount(2);

    await expectNothingRetained(page, [firstAnswer, secondAnswer]);
    expect((await voiceState(page)).recognitionTouched).toBe(false);
  });

  test("🎧 from the welcome screen: SDP offer, two-way captions, barge-in, saved transcript in a new thread", async () => {
    const fixture = new LavieVoiceFixture();
    fixture.voiceUsed = 480; // 2:00 left today.
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    const talk = talkButton(page);
    await expect(talk).toBeVisible();
    await expect(talk).not.toHaveAttribute("aria-disabled", "true");
    await talk.click();

    const dialog = liveDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      "Lavie là AI · Không lưu âm thanh, chỉ lưu bản ghi chữ",
    );
    await expect(dialog).toContainText("Cuộc gọi này dài tối đa 2:00.");
    const startButton = dialog.getByRole("button", {
      name: "Bắt đầu trò chuyện",
    });
    await expect(startButton).toBeFocused();
    await evidence(page, "lavie-05-06-live-setup");
    await expectNoSeriousAxeViolations(page, "live voice setup");

    await startButton.click();
    await expect(dialog).toHaveAttribute("data-stage", "live");
    await expect(dialog).toHaveAttribute("data-phase", "listening");
    // The handshake: mic track and oai-events channel before the offer; the
    // offer goes to Core API, its answer back into the peer connection.
    expect((await voiceState(page)).order).toEqual([
      "track:audio",
      "channel:oai-events",
      "offer",
    ]);
    const created = fixture.bodies("POST", "voice/sessions");
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      locale: "vi",
      mode: "tutor",
      sdp_offer: offerSDP,
    });
    expect(String(created[0]?.client_thread_id)).toMatch(/^[0-9a-f-]{36}$/);
    expect(created[0]).not.toHaveProperty("thread_id");
    expect((await voiceState(page)).answers).toEqual([answerSDP]);

    // Captions both ways, from the transcript deltas.
    const captions = dialog.getByRole("region", { name: "Phụ đề trực tiếp" });
    const turns = () =>
      captions
        .locator(".lavie-live__turn")
        .evaluateAll((items) =>
          items.map(
            (item) =>
              `${item.getAttribute("data-role")}: ${item.querySelector(".lavie-live__text")?.textContent?.trim() ?? ""}`,
          ),
        );
    await emit(page, {
      type: "session.input_transcript.delta",
      item_id: "u1",
      delta: "Em muốn hỏi ",
    });
    await emit(page, {
      type: "session.input_transcript.delta",
      item_id: "u1",
      delta: "về định lý Pythagoras.",
    });
    await expect.poll(turns).toEqual([`user: ${call.you1}`]);
    await setRemote(page, 0.4);
    await emit(page, {
      type: "session.output_transcript.delta",
      item_id: "a1",
      delta: "Trong tam giác vuông, ",
    });
    await emit(page, {
      type: "session.output_transcript.delta",
      item_id: "a1",
      delta: "bình phương cạnh huyền bằng tổng bình phương hai cạnh góc vuông.",
    });
    await expect(dialog).toHaveAttribute("data-phase", "speaking");
    await expect
      .poll(turns)
      .toEqual([`user: ${call.you1}`, `assistant: ${call.lavie1}`]);
    await expect(
      dialog.getByRole("button", { name: "Ngắt lời" }),
    ).toBeEnabled();
    await evidence(page, "lavie-05-07-live-captions");
    await expectNoSeriousAxeViolations(page, "live voice call");

    // Barge-in: the student speaks over Lavie → Lavie is muted within 200 ms
    // of the voice reaching the page. A probe analyser on the same microphone
    // stream marks that moment, so the fake microphone's own Web Audio bridge
    // (tone → MediaStream → another AudioContext) is not counted against Lavie.
    const barge = await page.evaluate(async () => {
      const audio = document.querySelector<HTMLAudioElement>(
        "audio.lavie-live__audio",
      );
      const voice = (window as unknown as VoiceWindow).__lavieVoice;
      const mic = voice.lastMic();
      if (!audio || audio.muted || !mic) return null;
      const probeContext = new AudioContext();
      await probeContext.resume();
      const analyser = probeContext.createAnalyser();
      analyser.fftSize = 512;
      probeContext.createMediaStreamSource(mic).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const level = () => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        return Math.sqrt(sum / samples.length);
      };
      const started = performance.now();
      voice.setMic(0.6);
      const result = await new Promise<{ heardMs: number; mutedMs: number }>(
        (resolve) => {
          let heardMs = -1;
          const poll = () => {
            const elapsed = performance.now() - started;
            if (heardMs < 0 && level() >= 0.045) heardMs = elapsed;
            if (audio.muted) resolve({ heardMs, mutedMs: elapsed });
            else if (elapsed > 3000) resolve({ heardMs, mutedMs: 99_999 });
            else window.setTimeout(poll, 1);
          };
          poll();
        },
      );
      void probeContext.close();
      return result;
    });
    expect(barge).not.toBeNull();
    const heardMs = barge?.heardMs ?? -1;
    const mutedMs = barge?.mutedMs ?? 99_999;
    console.log(
      `LAVIE-05 barge-in: voice audible after ${heardMs.toFixed(1)} ms, ` +
        `Lavie muted after ${mutedMs.toFixed(1)} ms ` +
        `(reaction ${(mutedMs - heardMs).toFixed(1)} ms)`,
    );
    expect(heardMs).toBeGreaterThanOrEqual(0);
    expect(mutedMs - heardMs).toBeLessThanOrEqual(200);
    await expect(dialog).toHaveAttribute("data-phase", "listening");
    // The rest of the interrupted answer was never heard: no caption.
    await emit(page, {
      type: "session.output_transcript.delta",
      item_id: "a1",
      delta: ` ${call.unheard}`,
    });
    await setMic(page, 0);
    await setRemote(page, 0);
    await emit(page, {
      type: "session.input_transcript.delta",
      item_id: "u2",
      delta: call.you2,
    });
    await emit(page, {
      type: "session.output_transcript.delta",
      item_id: "a2",
      delta: call.lavie2,
    });
    await expect
      .poll(turns)
      .toEqual([
        `user: ${call.you1}`,
        `assistant: ${call.lavie1}`,
        `user: ${call.you2}`,
        `assistant: ${call.lavie2}`,
      ]);
    expect(
      await page.evaluate(
        () =>
          document.querySelector<HTMLAudioElement>("audio.lavie-live__audio")
            ?.muted,
      ),
    ).toBe(false);

    // End → /complete with the turns → the new thread with the transcript.
    await dialog
      .getByRole("button", { name: "Kết thúc cuộc gọi", exact: true })
      .click();
    await expect.poll(() => fixture.savedThreadID).not.toBeNull();
    const savedThreadID = fixture.savedThreadID ?? "";
    const [completion] = fixture.calls
      .filter((item) => /^voice\/sessions\/[^/]+\/complete$/.test(item.path))
      .map((item) => item.body as Record<string, unknown>);
    expect(completion).toMatchObject({
      status: "completed",
      turns: [
        { role: "user", text: call.you1 },
        { role: "assistant", text: call.lavie1 },
        { role: "user", text: call.you2 },
        { role: "assistant", text: call.lavie2 },
      ],
    });
    expect(Number(completion?.duration_seconds)).toBeGreaterThanOrEqual(0);
    expect(Number(completion?.duration_seconds)).toBeLessThanOrEqual(120);
    await expect(page).toHaveURL(
      new RegExp(`/app/messages/lavie/${savedThreadID}$`),
    );
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(call.you2)).toBeVisible();
    await expect(page.getByText(call.lavie2)).toBeVisible();
    await expect(page.getByText(call.unheard)).toHaveCount(0);
    expect((await voiceState(page)).liveTracks).toBe(0);
    expect((await voiceState(page)).order.at(-1)).toBe("close");
    await evidence(page, "lavie-05-08-live-saved-thread");

    // The usage from /complete: 2:00 − 0:30 billed = 1:30 left.
    await talk.click();
    await expect(dialog).toContainText("Cuộc gọi này dài tối đa 1:30.");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(talk).toBeFocused();

    await expectNothingRetained(page, [call.you1, call.lavie1, call.lavie2]);
    expect((await voiceState(page)).recognitionTouched).toBe(false);
  });

  test("mobile 375×812: full-screen live dialog, no overflow; an exam lock blocks 🎤 and 🎧", async ({
    browser,
  }) => {
    await context.close();
    context = await browser.newContext({
      hasTouch: true,
      isMobile: true,
      locale: "vi-VN",
      viewport: { width: 375, height: 812 },
    });
    const fixture = new LavieVoiceFixture();
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    const talk = talkButton(page);
    await expect(talk).toBeVisible();
    await expect(talk).not.toHaveAttribute("aria-disabled", "true");
    await expectNoHorizontalOverflow(page, "welcome on mobile");

    await talk.click();
    const dialog = liveDialog(page);
    await expect(dialog).toBeVisible();
    await settle(page);
    const box = await dialog.boundingBox();
    expect(box?.x ?? -1).toBeLessThanOrEqual(0.5);
    expect(box?.y ?? -1).toBeLessThanOrEqual(0.5);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(374);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(811);
    await expectNoHorizontalOverflow(page, "live dialog on mobile");
    await evidence(page, "lavie-05-09-live-mobile");
    await expectNoSeriousAxeViolations(page, "live voice setup on mobile");
    await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
    await expect(dialog).toHaveCount(0);

    // An exam lock in usage: 🎤 and 🎧 stay visible, locked, and say why.
    fixture.examLockUntil = Date.now() + 30 * 60_000;
    await page.reload();
    const mic = micButton(page);
    await expect(mic).toBeVisible();
    await expect(mic).toHaveAttribute("aria-disabled", "true");
    await expect(talk).toHaveAttribute("aria-disabled", "true");
    // aria-disabled controls stay operable so they can say why they are
    // locked; Playwright treats them as disabled, hence `force`.
    await mic.click({ force: true });
    await expect(
      page.locator("p.lavie-composer__blocked", {
        hasText: "Lớp đang trong giờ kiểm tra nên tạm khóa giọng nói.",
      }),
    ).toBeVisible();
    await talk.click({ force: true });
    await expect(
      page.locator("p.lavie-composer__blocked", {
        hasText: "Lớp đang trong giờ kiểm tra nên tạm khóa giọng nói.",
      }),
    ).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect((await voiceState(page)).gumCalls).toBe(0);
    expect(fixture.count("POST", "voice/sessions")).toBe(0);
    await expectNoHorizontalOverflow(page, "exam lock on mobile");
    await evidence(page, "lavie-05-10-exam-locked-mobile");
    await expectNoSeriousAxeViolations(page, "exam lock on mobile");

    await expectNothingRetained(page, []);
    expect((await voiceState(page)).recognitionTouched).toBe(false);
  });
});
