import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type {
  CurrentUser,
  LavieDailyUsage,
  LavieMessage,
  LavieThread,
  LavieThreadDetail,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { SessionProvider } from "../../app/session";
import { tenantCapabilityQueryKeys } from "../../app/tenantCapabilities";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import { lavieRunStore } from "./lavieRunController";
import { lavieSpeech, stopLavieSpeech } from "./lavieSpeechPlayer";
import { LAVIE_FAKE_VOICE_EVENT } from "./lavieVoiceSession";
import { LavieWorkspace } from "./LavieWorkspace";

/**
 * LAVIE-05B: voice inside the real workspace — gating, 🎤 dictation, 🔊
 * read aloud and 🎧 live voice — with the browser's media APIs replaced by
 * deterministic fakes and Core API answered per the LAVIE-05A contract.
 */

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const newThreadID = "8e7f6a5b-4c3d-4e2f-9a1b-0c9d8e7f6a5b";
const userMessageID = "11111111-1111-4111-8111-111111111111";
const assistantID = "22222222-2222-4222-8222-222222222222";
const sessionID = "55555555-5555-4555-8555-555555555555";
const now = "2026-12-02T08:00:00Z";
const STT_TEXT = "Em cần trợ giúp với bài học này.";
const SUPPORT =
  "Nội dung này không phù hợp. Nếu em cần hỗ trợ, hãy gọi Tổng đài 111.";

const session: CurrentUser = {
  user: {
    id: userID,
    email: "student@example.com",
    display_name: "Minh Anh",
    locale: "vi",
    timezone: "Asia/Ho_Chi_Minh",
  },
  active_tenant: {
    id: tenantID,
    slug: "tutorhub-test",
    name: "TutorHub Test",
    role: "student",
    is_active: true,
    status: "active",
    version: 1,
  },
  memberships: [],
  permissions: ["tenant.view"],
};

function capabilities(voice: boolean): TenantCapabilities {
  const base = availableTenantCapabilities(tenantID);
  return {
    ...base,
    features: {
      ...base.features,
      lavie_ai: { configured_enabled: true, enabled: true },
      lavie_voice: { configured_enabled: voice, enabled: voice },
    },
  };
}

function usage(overrides: Partial<LavieDailyUsage> = {}): LavieDailyUsage {
  return {
    deep_runs: { limit: 5, used: 0 },
    reset_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
    runs: { limit: 50, used: 1 },
    voice_seconds: { limit: 600, used: 30 },
    images_out: { used: 0, limit: 5 },
    ...overrides,
  };
}

function message(overrides: Partial<LavieMessage>): LavieMessage {
  return {
    id: userMessageID,
    parent_message_id: null,
    role: "user",
    status: "complete",
    mode: "tutor",
    model_alias: "standard",
    content: "Giải x^2 = 4",
    created_at: now,
    sibling_ids: [overrides.id ?? userMessageID],
    ...overrides,
  };
}

function thread(overrides: Partial<LavieThread> = {}): LavieThread {
  return {
    id: threadID,
    title: "Phương trình bậc hai",
    title_source: "auto",
    default_mode: "tutor",
    pinned_at: null,
    current_leaf_message_id: assistantID,
    last_message_at: now,
    created_at: now,
    updated_at: now,
    version: 3,
    ...overrides,
  };
}

const answer = message({
  id: assistantID,
  parent_message_id: userMessageID,
  role: "assistant",
  content:
    "Ta có $x^2 = 4$ nên $x = \\pm 2$.\n\n```python\nprint(2)\n```\n\n[[artifact:bai-giai@1]]\n\nMã 9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d.",
});
const detail: LavieThreadDetail = {
  messages: [message({}), answer],
  thread: thread(),
};

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
      ...headers,
    },
  });
}

function problem(status: number, code: string, detailText = "") {
  return { code, detail: detailText, status, title: code, type: "about:blank" };
}

/** Field values of a multipart body; a file part gives `file:<type>`. */
function multipartFields(raw: string) {
  const fields: Record<string, string> = {};
  const boundary = raw.slice(0, raw.indexOf("\r\n"));
  for (const part of raw.split(boundary)) {
    const split = part.indexOf("\r\n\r\n");
    if (split < 0) continue;
    const head = part.slice(0, split);
    const name = /name="([^"]+)"/.exec(head)?.[1];
    if (!name) continue;
    const fileType = /Content-Type: ([^\r\n]+)/i.exec(head)?.[1];
    fields[name] = fileType
      ? `file:${fileType}`
      : part.slice(split + 4).replace(/\r\n$/, "");
  }
  return fields;
}

interface Call {
  method: string;
  path: string;
  body: unknown;
  form?: Record<string, string>;
}

type Handler = (call: Call) => Response | Promise<Response> | undefined;

function createApi(
  options: { usage?: LavieDailyUsage; handle?: Handler } = {},
) {
  const calls: Call[] = [];
  let currentUsage = options.usage ?? usage();
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1\//, "");
    const method = request.method;
    const type = request.headers.get("Content-Type") ?? "";
    let body: unknown = {};
    let form: Record<string, string> | undefined;
    if (method !== "GET") {
      if (type.includes("multipart/form-data")) {
        // jsdom's FormData cannot be parsed back by undici: read the parts.
        form = multipartFields(await request.clone().text());
      } else {
        const text = await request.clone().text();
        body = text ? (JSON.parse(text) as unknown) : {};
      }
    }
    const call = { body, form, method, path };
    calls.push(call);
    if (path === "auth/csrf") return json({ csrf_token: "csrf-fixture" });
    if (
      method !== "GET" &&
      request.headers.get("X-CSRF-Token") !== "csrf-fixture"
    )
      return json(problem(403, "csrf"), 403);
    const handled = await options.handle?.(call);
    if (handled) return handled;
    const lavie = path.replace(`tenants/${tenantID}/lavie/`, "");
    if (lavie === "usage") return json(currentUsage);
    if (lavie === "threads" && method === "GET")
      return json({ items: [detail.thread], next_cursor: null });
    if (lavie === `threads/${threadID}` && method === "GET")
      return json(detail);
    if (lavie === "audio/transcriptions")
      return json({ duration_seconds: 2, text: STT_TEXT });
    return json(problem(404, "not_found"), 404);
  });
  return {
    calls,
    fetchMock,
    setUsage(next: LavieDailyUsage) {
      currentUsage = next;
    },
    voiceCalls: () =>
      calls.filter((call) => /\/lavie\/(audio|voice)\//.test(`/${call.path}`)),
  };
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function renderWorkspace(
  path: string,
  api: ReturnType<typeof createApi>,
  voice = true,
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  queryClient.setQueryData(
    tenantCapabilityQueryKeys.detail(tenantID),
    capabilities(voice),
  );
  vi.stubGlobal("fetch", api.fetchMock);
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="vi">
        <SessionProvider mode={{ kind: "static", currentUser: session }}>
          <MemoryRouter initialEntries={[path]}>
            <div className="conversations-page">
              <Routes>
                <Route
                  element={<LavieWorkspace />}
                  path="/app/messages/lavie"
                />
                <Route
                  element={<LavieWorkspace />}
                  path="/app/messages/lavie/:threadId"
                />
              </Routes>
            </div>
            <LocationProbe />
          </MemoryRouter>
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

// ---------- Browser fakes ----------

interface FakeTrack {
  readyState: "live" | "ended";
  enabled: boolean;
  kind: "audio";
  stop: () => void;
}

const media = {
  denied: false,
  tracks: [] as FakeTrack[],
  getUserMedia: vi.fn(),
};

function fakeMicStream() {
  const track: FakeTrack = {
    enabled: true,
    kind: "audio",
    readyState: "live",
    stop: () => {
      track.readyState = "ended";
    },
  };
  media.tracks.push(track);
  return {
    getAudioTracks: () => [track],
    getTracks: () => [track],
  } as unknown as MediaStream;
}

class FakeRecorder {
  static isTypeSupported = (type: string) => type === "audio/webm;codecs=opus";
  state: RecordingState = "inactive";
  mimeType: string;
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  private listeners: Array<() => void> = [];
  constructor(_stream: MediaStream, options: MediaRecorderOptions) {
    this.mimeType = options.mimeType ?? "";
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({
      data: new Blob([new Uint8Array([26, 69, 223, 163, 1, 2])], {
        type: this.mimeType,
      }),
    } as BlobEvent);
    for (const listener of this.listeners) listener();
  }
  addEventListener(_type: string, listener: () => void) {
    this.listeners.push(listener);
  }
}

class FakeAudioContext {
  state = "running";
  createAnalyser() {
    return {
      fftSize: 256,
      getByteTimeDomainData(data: Uint8Array) {
        for (let index = 0; index < data.length; index += 1)
          data[index] = 128 + (index % 2 ? 30 : -30);
      },
      smoothingTimeConstant: 0,
    };
  }
  createMediaStreamSource() {
    return { connect: () => undefined, disconnect: () => undefined };
  }
  close() {
    return Promise.resolve();
  }
}

const peers: FakePeer[] = [];
class FakePeer {
  order: string[] = [];
  remote: RTCSessionDescriptionInit | null = null;
  iceGatheringState = "complete";
  localDescription: RTCSessionDescriptionInit | null = null;
  closed = false;
  ontrack = null;
  onconnectionstatechange = null;
  constructor() {
    peers.push(this);
  }
  addTrack() {
    this.order.push("track");
  }
  createDataChannel(label: string) {
    this.order.push(`channel:${label}`);
    return { close: () => undefined, label, onclose: null, onmessage: null };
  }
  async createOffer() {
    this.order.push("offer");
    return {
      sdp: "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
      type: "offer" as const,
    };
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

const speech = {
  voices: [] as SpeechSynthesisVoice[],
  spoken: [] as Array<{
    text: string;
    rate: number;
    onend: (() => void) | null;
  }>,
  synth: {
    addEventListener: vi.fn(),
    cancel: vi.fn(),
    getVoices: () => speech.voices,
    pending: false,
    removeEventListener: vi.fn(),
    speak: vi.fn(
      (utterance: {
        text: string;
        rate: number;
        onstart: (() => void) | null;
        onend: (() => void) | null;
      }) => {
        speech.spoken.push(utterance);
        utterance.onstart?.();
      },
    ),
    speaking: false,
  },
};

let recognitionTouched = false;

function installBrowserFakes() {
  // jsdom has no media playback: Lavie's <audio> only needs the calls.
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(
    () => undefined,
  );
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  media.tracks = [];
  media.denied = false;
  media.getUserMedia = vi.fn(async () => {
    if (media.denied) throw new DOMException("Denied", "NotAllowedError");
    return fakeMicStream();
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: media.getUserMedia },
  });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("RTCPeerConnection", FakePeer);
  peers.length = 0;
  speech.voices = [];
  speech.spoken = [];
  speech.synth.speak.mockClear();
  speech.synth.cancel.mockClear();
  vi.stubGlobal("speechSynthesis", speech.synth);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      rate = 1;
      lang = "";
      voice = null;
      onstart = null;
      onend = null;
      onerror = null;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  // ADR-0049 §5: the Web Speech recognition API must never be touched.
  recognitionTouched = false;
  for (const name of ["SpeechRecognition", "webkitSpeechRecognition"])
    Object.defineProperty(window, name, {
      configurable: true,
      get() {
        recognitionTouched = true;
        return undefined;
      },
    });
}

function composer() {
  return screen.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function type(text: string) {
  fireEvent.change(composer(), { target: { value: text } });
}

const sleep = (ms: number) =>
  act(() => new Promise<void>((resolve) => window.setTimeout(resolve, ms)));

/** 🎤 once the voice allowance has loaded (it starts aria-disabled). */
async function micButton() {
  const mic = await screen.findByRole("button", {
    name: "Nhập bằng giọng nói",
  });
  await waitFor(() => expect(mic).not.toHaveAttribute("aria-disabled"));
  return mic;
}

async function record() {
  fireEvent.click(await micButton());
  await screen.findByRole("button", { name: "Xác nhận ghi âm" });
}

describe("Lavie voice (LAVIE-05B)", () => {
  beforeEach(() => {
    installBrowserFakes();
  });

  afterEach(() => {
    stopLavieSpeech();
    // The reader is shared by the page: its speed and note do not leak.
    lavieSpeech().setSpeed(1);
    lavieSpeech().dismiss();
    cleanup();
    lavieRunStore.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();
    expect(recognitionTouched).toBe(false);
  });

  it("shows no voice control while lavie_voice is off", async () => {
    const api = createApi();
    renderWorkspace(`/app/messages/lavie/${threadID}`, api, false);
    await screen.findByText(/x = ±2|Ta có/);
    expect(
      screen.queryByRole("button", { name: "Nhập bằng giọng nói" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Thoại trực tiếp" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Nghe câu trả lời" }),
    ).toBeNull();
  });

  it("dictates into the draft after the typed text and stops the microphone", async () => {
    const api = createApi();
    renderWorkspace("/app/messages/lavie", api);
    type("Giải giúp em");
    await record();
    expect(media.getUserMedia).toHaveBeenCalledWith({
      audio: {
        autoGainControl: true,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });
    // The strip keeps the text; it shows the timer and a live waveform.
    expect(composer()).toHaveValue("Giải giúp em");
    expect(screen.getByText(/0:00 \/ 2:00/)).toBeInTheDocument();
    expect(
      document.querySelectorAll(".lavie-wave__bar").length,
    ).toBeGreaterThan(10);
    // The strip takes the toolbar's place: nothing can be sent meanwhile.
    expect(screen.queryByRole("button", { name: "Gửi" })).toBeNull();
    await sleep(500);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận ghi âm" }));
    expect(media.tracks.every((track) => track.readyState === "ended")).toBe(
      true,
    );
    await waitFor(() =>
      expect(composer()).toHaveValue(`Giải giúp em ${STT_TEXT}`),
    );
    const sent = api.voiceCalls();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.path).toBe(
      `tenants/${tenantID}/lavie/audio/transcriptions`,
    );
    expect(sent[0]?.form).toMatchObject({
      file: "file:audio/webm",
      locale: "vi",
    });
    expect(Number(sent[0]?.form?.duration_ms)).toBeGreaterThanOrEqual(400);
    await waitFor(() => expect(composer()).toHaveFocus());
    // Nothing audio-related is kept in browser storage.
    const stored = JSON.stringify({
      ...window.localStorage,
      ...window.sessionStorage,
    });
    expect(stored).not.toMatch(/blob:|webm|sdp/i);
  });

  it("Escape cancels: tracks stop at once and nothing is sent", async () => {
    const api = createApi();
    renderWorkspace("/app/messages/lavie", api);
    type("Câu hỏi của em");
    await record();
    fireEvent.keyDown(screen.getByRole("button", { name: "Xác nhận ghi âm" }), {
      key: "Escape",
    });
    expect(media.tracks.every((track) => track.readyState === "ended")).toBe(
      true,
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Xác nhận ghi âm" }),
      ).toBeNull(),
    );
    expect(composer()).toHaveValue("Câu hỏi của em");
    expect(composer()).toHaveFocus();
    await sleep(50);
    expect(api.voiceCalls()).toHaveLength(0);
  });

  it("explains a denied microphone and keeps the draft", async () => {
    media.denied = true;
    const api = createApi();
    renderWorkspace("/app/messages/lavie", api);
    type("Bản nháp");
    fireEvent.click(await micButton());
    expect(
      await screen.findByText(/chưa được phép dùng micrô/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Thử lại micrô" }),
    ).toBeInTheDocument();
    expect(composer()).toHaveValue("Bản nháp");
    expect(api.voiceCalls()).toHaveLength(0);
  });

  it("shows the server's 111 message for content_blocked and inserts nothing", async () => {
    const api = createApi({
      handle: (call) =>
        call.path.endsWith("/audio/transcriptions")
          ? json(problem(422, "content_blocked", SUPPORT), 422)
          : undefined,
    });
    renderWorkspace("/app/messages/lavie", api);
    type("Bản nháp");
    await record();
    await sleep(500);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận ghi âm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Tổng đài 111");
    expect(composer()).toHaveValue("Bản nháp");
    // A blocked clip is dropped: no retry is offered for it.
    const notice = screen.getByRole("alert").closest(".lavie-voice-notice");
    expect(notice).not.toBeNull();
    expect(
      within(notice as HTMLElement).queryByRole("button", { name: "Thử lại" }),
    ).toBeNull();
  });

  it("keeps the draft on 429 and resends the clip from memory on retry", async () => {
    let refuse = true;
    const api = createApi({
      handle: (call) => {
        if (!call.path.endsWith("/audio/transcriptions") || !refuse)
          return undefined;
        refuse = false;
        return json(problem(429, "quota_exceeded"), 429, {
          "Retry-After": "90",
        });
      },
    });
    renderWorkspace("/app/messages/lavie", api);
    type("Bản nháp");
    await record();
    await sleep(500);
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận ghi âm" }));
    expect(
      await screen.findByText(/Có thể thử lại sau 1:30/),
    ).toBeInTheDocument();
    expect(composer()).toHaveValue("Bản nháp");
    const notice = screen
      .getByText(/Có thể thử lại sau 1:30/)
      .closest(".lavie-voice-notice") as HTMLElement;
    fireEvent.click(within(notice).getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(composer()).toHaveValue(`Bản nháp ${STT_TEXT}`));
    expect(api.voiceCalls()).toHaveLength(2);
    expect(api.voiceCalls()[1]?.form?.file).toBe(
      api.voiceCalls()[0]?.form?.file,
    );
  });

  it("locks 🎤 and 🎧 during an exam and says why", async () => {
    const api = createApi({
      usage: usage({
        active_exam_lock: {
          class_id: "66666666-6666-4666-8666-666666666666",
          class_title: "Toán 9A",
          mode: "locked",
          remaining_seconds: 1800,
        } as LavieDailyUsage["active_exam_lock"],
      }),
    });
    renderWorkspace("/app/messages/lavie", api);
    const mic = await screen.findByRole("button", {
      name: "Nhập bằng giọng nói",
    });
    const talk = screen.getByRole("button", { name: "Thoại trực tiếp" });
    await waitFor(() => expect(mic).toHaveAttribute("aria-disabled", "true"));
    expect(talk).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(mic);
    expect(
      screen.getByText("Lớp đang trong giờ kiểm tra nên tạm khóa giọng nói.", {
        selector: "p",
      }),
    ).toBeInTheDocument();
    fireEvent.click(talk);
    expect(media.getUserMedia).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("counts down to the reset when today's voice time is used up", async () => {
    const api = createApi({
      usage: usage({ voice_seconds: { limit: 600, used: 600 } }),
    });
    renderWorkspace("/app/messages/lavie", api);
    const mic = await screen.findByRole("button", {
      name: "Nhập bằng giọng nói",
    });
    await waitFor(() => expect(mic).toHaveAttribute("aria-disabled", "true"));
    type("Giữ nguyên");
    fireEvent.click(mic);
    expect(
      screen.getByText(
        /Hôm nay bạn đã dùng hết thời lượng giọng nói\. Làm mới sau [12]:\d\d:\d\d\./,
        {
          selector: "p",
        },
      ),
    ).toBeInTheDocument();
    expect(composer()).toHaveValue("Giữ nguyên");
  });

  it("reads an answer aloud on the device, normalised, and stops", async () => {
    speech.voices = [
      {
        default: true,
        lang: "vi-VN",
        localService: true,
        name: "Linh",
        voiceURI: "vi",
      } as SpeechSynthesisVoice,
    ];
    const api = createApi();
    renderWorkspace(`/app/messages/lavie/${threadID}`, api);
    fireEvent.click(
      await screen.findByRole("button", { name: "Nghe câu trả lời" }),
    );
    await waitFor(() => expect(speech.synth.speak).toHaveBeenCalled());
    const text = speech.spoken[0]?.text ?? "";
    expect(text).toContain("x bình phương bằng 4");
    expect(text).not.toMatch(/[$\\^`]|9a8b7c6d|bai-giai/);
    expect(text).toContain("xem nội dung đính kèm");
    const stop = await screen.findByRole("button", { name: "Dừng đọc" });
    expect(stop).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(screen.getByRole("button", { name: "Tốc độ đọc: 1×" }), {
      key: "Enter",
    });
    fireEvent.click(
      await screen.findByRole("menuitemradio", { name: "1,25×" }),
    );
    await waitFor(() => expect(speech.spoken.at(-1)?.rate).toBe(1.25));
    fireEvent.click(screen.getByRole("button", { name: "Dừng đọc" }));
    expect(speech.synth.cancel).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Nghe câu trả lời" }),
    ).toBeInTheDocument();
    expect(api.voiceCalls()).toHaveLength(0);
  });

  it("falls back to server speech and explains 503 tts_unavailable", async () => {
    const api = createApi({
      handle: (call) =>
        call.path.endsWith("/audio/speech")
          ? json(problem(503, "tts_unavailable"), 503)
          : undefined,
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api);
    fireEvent.click(
      await screen.findByRole("button", { name: "Nghe câu trả lời" }),
    );
    expect(
      await screen.findByText(/Tính năng đọc to đang tạm thời không khả dụng/),
    ).toBeInTheDocument();
    const [call] = api.voiceCalls();
    expect(call?.path).toBe(`tenants/${tenantID}/lavie/audio/speech`);
    expect(call?.body).toMatchObject({
      locale: "vi",
      message_id: assistantID,
      speed: 1,
    });
    expect(String((call?.body as { text: string }).text)).not.toMatch(/\$|```/);
  });

  it("talks live from the welcome screen, saves the transcript and opens the new thread", async () => {
    const api = createApi({
      handle: (call) => {
        if (call.path.endsWith("/voice/sessions"))
          return json({
            expires_at: new Date(Date.now() + 600_000).toISOString(),
            max_duration_seconds: 300,
            mode: "tutor",
            model_alias: "voice",
            sdp_answer: "v=0\r\nm=audio 9 RTP/AVP 0\r\na=inactive\r\n",
            session_id: sessionID,
            transport: "fake",
            voice: "sage",
          });
        if (call.path.endsWith(`/voice/sessions/${sessionID}/complete`))
          return json({
            billed_seconds: 20,
            messages: [],
            session_id: sessionID,
            status: "completed",
            thread_id: newThreadID,
            usage: usage({ voice_seconds: { limit: 600, used: 50 } }),
          });
        return undefined;
      },
    });
    const queryClient = renderWorkspace("/app/messages/lavie", api);
    const talk = await screen.findByRole("button", { name: "Thoại trực tiếp" });
    await waitFor(() => expect(talk).not.toHaveAttribute("aria-disabled"));
    fireEvent.click(talk);
    const dialog = await screen.findByRole("dialog", {
      name: "Thoại trực tiếp với Lavie",
    });
    expect(
      within(dialog).getByText(
        "Lavie là AI · Không lưu âm thanh, chỉ lưu bản ghi chữ",
      ),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Bắt đầu trò chuyện/ }),
    );
    await within(dialog).findByRole("button", { name: "Kết thúc cuộc gọi" });
    expect(peers[0]?.order).toEqual(["track", "channel:oai-events", "offer"]);
    const created = api.calls.find((call) =>
      call.path.endsWith("/voice/sessions"),
    );
    expect(created?.body).toMatchObject({
      locale: "vi",
      mode: "tutor",
      voice: "sage",
    });
    expect((created?.body as { sdp_offer: string }).sdp_offer).toMatch(/^v=0/);
    expect(created?.body).toHaveProperty("client_thread_id");
    // fake transport: the answer is never applied to a real connection.
    expect(peers[0]?.remote).toBeNull();

    act(() => {
      window.dispatchEvent(
        new CustomEvent(LAVIE_FAKE_VOICE_EVENT, {
          detail: {
            delta: "Phân số là gì ạ?",
            type: "session.input_transcript.delta",
          },
        }),
      );
      window.dispatchEvent(
        new CustomEvent(LAVIE_FAKE_VOICE_EVENT, {
          detail: {
            delta: "Phân số biểu diễn một phần của tổng thể.",
            type: "session.output_transcript.delta",
          },
        }),
      );
    });
    const captions = within(dialog).getByRole("region", {
      name: "Phụ đề trực tiếp",
    });
    expect(captions).toHaveTextContent("Phân số là gì ạ?");
    expect(captions).toHaveTextContent(
      "Phân số biểu diễn một phần của tổng thể.",
    );
    // One polite live region, announcing the phase only.
    expect(dialog.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
    expect(
      within(dialog).getByText("Lavie đang nói…", { selector: "[aria-live]" }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Kết thúc cuộc gọi" }),
    );
    expect(media.tracks.every((track) => track.readyState === "ended")).toBe(
      true,
    );
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        `/app/messages/lavie/${newThreadID}`,
      ),
    );
    const completed = api.calls.find((call) => call.path.endsWith("/complete"));
    expect(completed?.body).toMatchObject({
      status: "completed",
      turns: [
        { role: "user", text: "Phân số là gì ạ?" },
        { role: "assistant", text: "Phân số biểu diễn một phần của tổng thể." },
      ],
    });
    expect(
      queryClient.getQueryData<LavieDailyUsage>(["lavie", tenantID, "usage"])
        ?.voice_seconds.used ??
        queryClient
          .getQueriesData<LavieDailyUsage>({})
          .map(([, data]) => data)
          .find((data) => data?.voice_seconds?.used === 50)?.voice_seconds.used,
    ).toBe(50);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("explains a class that turned full solutions off (403) in the live dialog", async () => {
    const api = createApi({
      handle: (call) =>
        call.path.endsWith("/voice/sessions")
          ? json(problem(403, "solve_disabled_by_class_policy"), 403)
          : undefined,
    });
    renderWorkspace("/app/messages/lavie", api);
    const talk = await screen.findByRole("button", { name: "Thoại trực tiếp" });
    await waitFor(() => expect(talk).not.toHaveAttribute("aria-disabled"));
    fireEvent.click(talk);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Bắt đầu trò chuyện/ }),
    );
    expect(
      await within(dialog).findByText(/lời giải đầy đủ/),
    ).toBeInTheDocument();
    expect(media.tracks.every((track) => track.readyState === "ended")).toBe(
      true,
    );
    expect(peers[0]?.closed).toBe(true);
  });
});
