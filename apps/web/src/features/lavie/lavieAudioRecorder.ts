/**
 * LAVIE-05B: records one dictated clip in memory. `MediaRecorder` with a
 * container the Core API inspects (WebM/Ogg Opus, MP4 AAC); when none is
 * supported, 16-bit mono PCM is captured through Web Audio and wrapped as a
 * WAV file. Nothing is written to storage; stopping or cancelling stops
 * every microphone track at once (the browser's mic indicator goes off).
 */

/** In order of preference; each one is accepted by `InspectAudio` (Go). */
export const LAVIE_RECORDER_TYPES = [
  "audio/webm;codecs=opus",
  "audio/ogg;codecs=opus",
  "audio/mp4",
  "audio/webm",
  "audio/ogg",
] as const;

/** WAV fallback sample rate: speech only, ~32 KB/s (120 s ≈ 3.8 MB). */
export const LAVIE_WAV_SAMPLE_RATE = 16_000;
const MAX_SECONDS = 120;

export function pickRecorderType(
  isTypeSupported: ((type: string) => boolean) | undefined,
): string | null {
  if (!isTypeSupported) return null;
  for (const type of LAVIE_RECORDER_TYPES) {
    try {
      if (isTypeSupported(type)) return type;
    } catch {
      // Some engines throw on unknown parameters; try the next one.
    }
  }
  return null;
}

/** Averages `input` (at `fromRate`) down to `toRate`. */
export function downsample(
  input: Float32Array,
  fromRate: number,
  toRate: number,
): Float32Array {
  if (toRate >= fromRate) return input;
  const ratio = fromRate / toRate;
  const length = Math.floor(input.length / ratio);
  const output = new Float32Array(length);
  for (let index = 0; index < length; index += 1) {
    const start = Math.floor(index * ratio);
    const end = Math.min(input.length, Math.floor((index + 1) * ratio));
    let sum = 0;
    for (let cursor = start; cursor < end; cursor += 1)
      sum += input[cursor] ?? 0;
    output[index] = end > start ? sum / (end - start) : 0;
  }
  return output;
}

/**
 * A RIFF/WAVE file of 16-bit mono PCM. The RIFF size is the file length
 * minus 8 and the format chunk is consistent (what the server checks).
 */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1)
      view.setUint8(offset + index, text.charCodeAt(index));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, dataSize, true);
  for (let index = 0; index < samples.length; index += 1) {
    const value = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(
      44 + index * 2,
      value < 0 ? value * 0x8000 : value * 0x7fff,
      true,
    );
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function concat(chunks: readonly Float32Array[]) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export interface LavieRecording {
  /** Live level meter for the waveform (null without Web Audio). */
  readonly analyser: AnalyserNode | null;
  /** "mediarecorder" or the "wav" fallback. */
  readonly kind: "mediarecorder" | "wav";
  /** Stops the microphone at once and returns the clip. */
  stop(): Promise<Blob>;
  /** Stops the microphone at once and drops everything recorded. */
  cancel(): void;
}

export interface LavieRecorderEnv {
  MediaRecorder?: typeof MediaRecorder;
  createAudioContext?: () => AudioContext | null;
}

function browserEnv(): LavieRecorderEnv {
  return {
    MediaRecorder:
      typeof MediaRecorder === "function" ? MediaRecorder : undefined,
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
  };
}

/** Starts recording `stream`. The caller owns nothing else afterwards. */
export function startLavieRecording(
  stream: MediaStream,
  env: LavieRecorderEnv = browserEnv(),
): LavieRecording {
  const tracks = stream.getTracks();
  const stopTracks = () => {
    for (const track of tracks) track.stop();
  };
  const context = env.createAudioContext?.() ?? null;
  let analyser: AnalyserNode | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  if (context) {
    try {
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      source.connect(analyser);
    } catch {
      analyser = null;
    }
  }
  const closeContext = () => {
    try {
      source?.disconnect();
    } catch {
      // Already disconnected.
    }
    void context?.close().catch(() => undefined);
  };

  const type = pickRecorderType(env.MediaRecorder?.isTypeSupported);
  if (env.MediaRecorder && type) {
    const Recorder = env.MediaRecorder;
    let recorder: MediaRecorder;
    try {
      recorder = new Recorder(stream, {
        audioBitsPerSecond: 32_000,
        mimeType: type,
      });
    } catch {
      return wavRecording(context, source, analyser, stopTracks, closeContext);
    }
    let chunks: Blob[] = [];
    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.start(500);
    return {
      analyser,
      kind: "mediarecorder",
      stop: () =>
        new Promise<Blob>((resolve) => {
          const finish = () => {
            const blob = new Blob(chunks, {
              type: (recorder.mimeType || type).split(";")[0] ?? type,
            });
            chunks = [];
            closeContext();
            resolve(blob);
          };
          if (recorder.state === "inactive") {
            stopTracks();
            finish();
            return;
          }
          recorder.addEventListener("stop", finish, { once: true });
          recorder.stop();
          stopTracks();
        }),
      cancel: () => {
        recorder.ondataavailable = null;
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // Stopping twice is harmless.
        }
        stopTracks();
        chunks = [];
        closeContext();
      },
    };
  }
  return wavRecording(context, source, analyser, stopTracks, closeContext);
}

function wavRecording(
  context: AudioContext | null,
  source: MediaStreamAudioSourceNode | null,
  analyser: AnalyserNode | null,
  stopTracks: () => void,
  closeContext: () => void,
): LavieRecording {
  if (!context || !source) {
    stopTracks();
    closeContext();
    throw new DOMException("Recording is not supported.", "NotSupportedError");
  }
  let chunks: Float32Array[] = [];
  let captured = 0;
  const limit = context.sampleRate * MAX_SECONDS;
  // ScriptProcessorNode is deprecated but universally available, and it
  // needs no worklet module (which the page CSP would have to allow).
  const processor = context.createScriptProcessor(4096, 1, 1);
  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    if (captured >= limit) return;
    const input = event.inputBuffer.getChannelData(0);
    const take = Math.min(input.length, limit - captured);
    chunks.push(input.slice(0, take));
    captured += take;
  };
  source.connect(processor);
  processor.connect(context.destination);
  const detach = () => {
    processor.onaudioprocess = null;
    try {
      processor.disconnect();
    } catch {
      // Already disconnected.
    }
  };
  return {
    analyser,
    kind: "wav",
    stop: async () => {
      stopTracks();
      detach();
      const rate = context.sampleRate;
      const samples = downsample(concat(chunks), rate, LAVIE_WAV_SAMPLE_RATE);
      chunks = [];
      closeContext();
      return encodeWav(samples, Math.min(rate, LAVIE_WAV_SAMPLE_RATE));
    },
    cancel: () => {
      stopTracks();
      detach();
      chunks = [];
      closeContext();
    },
  };
}
