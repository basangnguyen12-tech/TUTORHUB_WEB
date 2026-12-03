import { APIRequestError } from "@tutorhub/api-client";
import { describe, expect, it, vi } from "vitest";
import {
  createLavieSpeechPlayer,
  pickVoice,
  type LavieSpeechEnv,
  type LavieSynthesize,
} from "./lavieSpeechPlayer";

interface FakeUtterance {
  text: string;
  rate: number;
  lang: string;
  voice: SpeechSynthesisVoice | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}

function voice(lang: string, extra: Partial<SpeechSynthesisVoice> = {}) {
  return {
    default: false,
    lang,
    localService: true,
    name: lang,
    voiceURI: lang,
    ...extra,
  } as SpeechSynthesisVoice;
}

function fakeSynth(voices: SpeechSynthesisVoice[]) {
  const spoken: FakeUtterance[] = [];
  const synth = {
    addEventListener: vi.fn(),
    cancel: vi.fn(() => {
      synth.speaking = false;
    }),
    getVoices: () => voices,
    pending: false,
    removeEventListener: vi.fn(),
    speak: vi.fn((utterance: FakeUtterance) => {
      synth.speaking = true;
      spoken.push(utterance);
      utterance.onstart?.();
    }),
    speaking: false,
  };
  return { spoken, synth };
}

function fakeAudio() {
  const audios: Array<{
    src: string;
    playbackRate: number;
    onended: (() => void) | null;
    onerror: (() => void) | null;
    paused: boolean;
  }> = [];
  const createAudio = () => {
    const element = {
      load: vi.fn(),
      onended: null as (() => void) | null,
      onerror: null as (() => void) | null,
      pause: vi.fn(() => {
        element.paused = true;
      }),
      paused: true,
      play: vi.fn(async () => {
        element.paused = false;
      }),
      playbackRate: 1,
      removeAttribute: vi.fn(),
      src: "",
    };
    audios.push(element);
    return element as unknown as HTMLAudioElement;
  };
  return { audios, createAudio };
}

function env(
  synth: ReturnType<typeof fakeSynth>["synth"] | null,
  audio = fakeAudio(),
) {
  const revoked: string[] = [];
  let urls = 0;
  const value: LavieSpeechEnv = {
    createAudio: audio.createAudio,
    createObjectURL: () => `blob:lavie-${(urls += 1)}`,
    createUtterance: synth
      ? (text) =>
          ({
            lang: "",
            onend: null,
            onerror: null,
            onstart: null,
            rate: 1,
            text,
            voice: null,
          }) as unknown as SpeechSynthesisUtterance
      : null,
    revokeObjectURL: (url) => revoked.push(url),
    synth: synth as unknown as SpeechSynthesis | null,
    voiceWaitMs: 0,
  };
  return { audio, env: value, revoked };
}

const answer =
  "Ta có $x^2 = 4$ nên $x = \\pm 2$.\n\n```python\nprint(1)\n```\n\nXem [[artifact:7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d]].";

describe("lavieSpeechPlayer", () => {
  it("picks the best installed voice for the language", () => {
    expect(pickVoice([voice("en-US")], "vi")).toBeNull();
    expect(
      pickVoice([voice("vi", { localService: false }), voice("vi-VN")], "vi")
        ?.lang,
    ).toBe("vi-VN");
  });

  it("reads on the device first, normalised, at the chosen speed", async () => {
    const { spoken, synth } = fakeSynth([voice("vi-VN")]);
    const synthesize = vi.fn<LavieSynthesize>();
    const player = createLavieSpeechPlayer(env(synth).env);
    await player.play({
      content: answer,
      locale: "vi",
      messageID: "m1",
      synthesize,
    });
    expect(synthesize).not.toHaveBeenCalled();
    expect(player.getSnapshot()).toMatchObject({
      engine: "device",
      messageID: "m1",
      status: "playing",
    });
    const text = spoken[0]?.text ?? "";
    expect(text).toContain("x bình phương bằng 4");
    expect(text).toContain("cộng trừ 2");
    expect(text).not.toMatch(/[$\\^`]|7d6f3c1a/);

    // A new speed applies at once: the current piece is spoken again.
    player.setSpeed(1.5);
    expect(synth.cancel).toHaveBeenCalled();
    expect(spoken.at(-1)?.rate).toBe(1.5);
    expect(spoken.at(-1)?.text).toBe(text);

    // The piece ends → the next one; the last one ends → idle.
    let guard = 0;
    while (player.getSnapshot().status !== "idle" && guard < 20) {
      spoken.at(-1)?.onend?.();
      guard += 1;
    }
    expect(player.getSnapshot()).toMatchObject({
      messageID: null,
      status: "idle",
    });
    expect(spoken.map((item) => item.text).join(" ")).toContain(
      "Đoạn mã Python.",
    );
  });

  it("stops the current answer when another one starts", async () => {
    const { spoken, synth } = fakeSynth([voice("vi-VN")]);
    const player = createLavieSpeechPlayer(env(synth).env);
    const synthesize = vi.fn<LavieSynthesize>();
    await player.play({
      content: "Một",
      locale: "vi",
      messageID: "a",
      synthesize,
    });
    const first = spoken[0];
    await player.play({
      content: "Hai",
      locale: "vi",
      messageID: "b",
      synthesize,
    });
    expect(synth.cancel).toHaveBeenCalled();
    expect(player.getSnapshot().messageID).toBe("b");
    // Callbacks of the stopped reading do nothing.
    first?.onend?.();
    expect(player.getSnapshot().messageID).toBe("b");
    player.stop();
    expect(player.getSnapshot()).toMatchObject({
      messageID: null,
      status: "idle",
    });
  });

  it("falls back to the server and revokes every object URL", async () => {
    const audio = fakeAudio();
    const setup = env(fakeSynth([voice("en-US")]).synth, audio);
    const player = createLavieSpeechPlayer(setup.env);
    const synthesize = vi.fn<LavieSynthesize>(
      async () => new Blob([new Uint8Array(4)], { type: "audio/wav" }),
    );
    const done = player.play({
      content: "Chào em. Hôm nay học gì?",
      locale: "vi",
      messageID: "m2",
      synthesize,
    });
    await vi.waitFor(() => expect(audio.audios).toHaveLength(1));
    expect(synthesize).toHaveBeenCalledWith(
      "Chào em. Hôm nay học gì?",
      1,
      expect.any(AbortSignal),
    );
    await vi.waitFor(() =>
      expect(player.getSnapshot()).toMatchObject({
        engine: "server",
        status: "playing",
      }),
    );
    player.setSpeed(1.25);
    expect(audio.audios[0]?.playbackRate).toBe(1.25);
    audio.audios[0]?.onended?.();
    await done;
    expect(player.getSnapshot().status).toBe("idle");
    expect(setup.revoked).toEqual(["blob:lavie-1"]);
  });

  it("explains 503 tts_unavailable politely", async () => {
    const player = createLavieSpeechPlayer(env(null).env);
    await player.play({
      content: "Chào em.",
      locale: "vi",
      messageID: "m3",
      synthesize: async () => {
        throw new APIRequestError(503, {
          code: "tts_unavailable",
          status: 503,
          title: "TTS unavailable",
          type: "about:blank",
        });
      },
    });
    expect(player.getSnapshot()).toMatchObject({
      problem: { messageID: "m3", problem: { kind: "tts_unavailable" } },
      status: "idle",
    });
    player.dismiss("m3");
    expect(player.getSnapshot().problem).toBeNull();
  });
});
