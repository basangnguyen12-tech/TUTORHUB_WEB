import { describe, expect, it, vi } from "vitest";
import {
  downsample,
  encodeWav,
  pickRecorderType,
  startLavieRecording,
} from "./lavieAudioRecorder";

function fakeStream() {
  const tracks = [{ kind: "audio", readyState: "live", stop: vi.fn() }];
  for (const track of tracks)
    track.stop.mockImplementation(() => {
      track.readyState = "ended";
    });
  return {
    stream: { getTracks: () => tracks } as unknown as MediaStream,
    tracks,
  };
}

class FakeRecorder extends EventTarget {
  static isTypeSupported = (type: string) => type === "audio/webm;codecs=opus";
  static last: FakeRecorder | null = null;
  state: RecordingState = "inactive";
  mimeType: string;
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  constructor(_stream: MediaStream, options: MediaRecorderOptions) {
    super();
    this.mimeType = options.mimeType ?? "";
    FakeRecorder.last = this;
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({
      data: new Blob([new Uint8Array([26, 69, 223, 163])], {
        type: this.mimeType,
      }),
    } as BlobEvent);
    this.dispatchEvent(new Event("stop"));
  }
}

describe("lavieAudioRecorder", () => {
  it("prefers containers the server can inspect", () => {
    expect(pickRecorderType(undefined)).toBeNull();
    expect(pickRecorderType(() => false)).toBeNull();
    expect(pickRecorderType((type) => type.startsWith("audio/mp4"))).toBe(
      "audio/mp4",
    );
    expect(pickRecorderType(() => true)).toBe("audio/webm;codecs=opus");
  });

  it("writes a consistent 16-bit mono PCM WAV", async () => {
    const blob = encodeWav(new Float32Array([0, 0.5, -0.5, 1, -1]), 16_000);
    const view = new DataView(await blob.arrayBuffer());
    const ascii = (offset: number) =>
      String.fromCharCode(
        ...Array.from({ length: 4 }, (_, i) => view.getUint8(offset + i)),
      );
    expect(blob.type).toBe("audio/wav");
    expect(ascii(0)).toBe("RIFF");
    expect(view.getUint32(4, true)).toBe(blob.size - 8);
    expect(ascii(8)).toBe("WAVE");
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(28, true)).toBe(32_000);
    expect(view.getUint16(34, true)).toBe(16);
    expect(view.getUint32(40, true)).toBe(10);
    expect(view.getInt16(50, true)).toBe(32767);
    expect(view.getInt16(52, true)).toBe(-32768);
  });

  it("downsamples by averaging", () => {
    expect(
      Array.from(downsample(new Float32Array([1, 3, 5, 7]), 4, 2)),
    ).toEqual([2, 6]);
    const same = new Float32Array([1]);
    expect(downsample(same, 16_000, 16_000)).toBe(same);
  });

  it("records with MediaRecorder and stops the microphone with the clip", async () => {
    const { stream, tracks } = fakeStream();
    const recording = startLavieRecording(stream, {
      MediaRecorder: FakeRecorder as unknown as typeof MediaRecorder,
      createAudioContext: () => null,
    });
    expect(recording.kind).toBe("mediarecorder");
    expect(FakeRecorder.last?.state).toBe("recording");
    const blob = await recording.stop();
    expect(blob.type).toBe("audio/webm");
    expect(blob.size).toBe(4);
    expect(tracks.every((track) => track.readyState === "ended")).toBe(true);
  });

  it("cancel stops every track and keeps nothing", () => {
    const { stream, tracks } = fakeStream();
    const recording = startLavieRecording(stream, {
      MediaRecorder: FakeRecorder as unknown as typeof MediaRecorder,
      createAudioContext: () => null,
    });
    const recorder = FakeRecorder.last;
    recording.cancel();
    expect(tracks[0]?.stop).toHaveBeenCalledTimes(1);
    expect(recorder?.state).toBe("inactive");
    expect(recorder?.ondataavailable).toBeNull();
  });
});
