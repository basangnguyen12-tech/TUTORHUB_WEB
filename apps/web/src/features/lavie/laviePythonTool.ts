import type { LavieAttachment, LavieToolResult } from "@tutorhub/api-client";
import { splitOutputStreams } from "../classroom-tools/sandbox/outputBuffer";
import type { SandboxDataFile } from "../classroom-tools/sandbox/protocol";
import { pythonRuntime } from "../classroom-tools/sandbox/runtimeAssets";
import {
  CODE_RUN_TIMEOUT_MS,
  CodeSandboxController,
  configuredSandboxURL,
  type CodeRunResult,
} from "../classroom-tools/sandbox/sandboxRunner";
import { cachedLavieDataFile, lavieDataFileAliases } from "./lavieDataFiles";
import { fetchLavieAttachment } from "./laviePreviewCache";

/**
 * LAVIE-06B (FR-LAVIE-07 tool loop): runs one `run_python` round in the
 * isolated classroom runner (ADR-0043): an opaque `sandbox="allow-scripts"`
 * frame with `connect-src 'none'`, Pyodide served by this app, and the
 * question's data files mounted read-only at `/data/data-N.<ext>`. Only
 * the code, the file aliases and their bytes enter the sandbox — never a
 * cookie, CSRF token, user ID or the user's own file names.
 *
 * Loaded with `import()` on the first `tool.call`, so neither the runner
 * nor Pyodide is part of the Lavie workspace chunk.
 */

/** The server waits 20 s per round; the runtime must be up well before. */
const ROUND_BUDGET_MS = 16_000;
const MIN_START_MS = 2_000;
const MAX_DURATION_MS = 15_000;

export interface LaviePythonRound {
  tenantID: string;
  code: string;
  /** The question's attachments, in the order the server numbers them. */
  attachments: readonly LavieAttachment[];
  signal: AbortSignal;
  /** Accessible name of the hidden runner frame. */
  frameTitle: string;
}

export interface LaviePythonOutcome {
  result: Omit<LavieToolResult, "call_id">;
  /** Output was cut to the 64 KiB / 16 KiB bounds (shown locally only). */
  truncated: boolean;
}

export class LaviePythonCancelled extends Error {
  constructor() {
    super("The Python round was cancelled.");
    this.name = "LaviePythonCancelled";
  }
}

function failed(stderr: string, durationMs = 0): LaviePythonOutcome {
  return {
    result: { duration_ms: durationMs, status: "error", stderr, stdout: "" },
    truncated: false,
  };
}

function boundedDuration(ms: number) {
  return Math.min(MAX_DURATION_MS, Math.max(0, Math.round(ms)));
}

function abortable<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new LaviePythonCancelled());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new LaviePythonCancelled());
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error("deadline")),
      Math.max(0, ms),
    );
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** Bytes of the question's data files, under their server aliases. */
export async function loadLavieDataFiles(
  tenantID: string,
  attachments: readonly LavieAttachment[],
  signal: AbortSignal,
  fetcher: typeof fetchLavieAttachment = fetchLavieAttachment,
): Promise<SandboxDataFile[]> {
  const aliases = lavieDataFileAliases(attachments);
  return Promise.all(
    aliases.map(async ({ attachmentID, name }) => {
      const blob =
        cachedLavieDataFile(tenantID, attachmentID) ??
        (await fetcher(tenantID, attachmentID, signal));
      return { bytes: await blob.arrayBuffer(), name };
    }),
  );
}

/** Maps a finished sandbox run onto the tool result the server accepts. */
export function toolOutcome(
  run: CodeRunResult,
  runningMs: number | null,
): LaviePythonOutcome {
  const output = splitOutputStreams(run.output, undefined, run.truncated);
  let stderr = output.stderr;
  let status: LavieToolResult["status"];
  switch (run.status) {
    case "ok":
      status = "completed";
      break;
    case "timeout":
      status = "timed_out";
      break;
    case "stopped":
      throw new LaviePythonCancelled();
    case "truncated":
      // The runner stops a program whose output passes 64 KiB.
      status = "error";
      stderr ||= "Output limit reached; the program was stopped.\n";
      break;
    case "crashed":
      status = "error";
      stderr ||= "The Python sandbox stopped unexpectedly.\n";
      break;
    default:
      status = "error";
  }
  return {
    result: {
      duration_ms: boundedDuration(runningMs ?? run.durationMs),
      status,
      stderr,
      stdout: output.stdout,
    },
    truncated: output.truncated,
  };
}

/** Runs one round; rejects with `LaviePythonCancelled` when aborted. */
export async function runLaviePythonRound(
  round: LaviePythonRound,
): Promise<LaviePythonOutcome> {
  const { signal } = round;
  const started = performance.now();
  const left = () => ROUND_BUDGET_MS - (performance.now() - started);
  let runtime;
  try {
    runtime = await abortable(
      withDeadline(pythonRuntime.load(), left()),
      signal,
    );
  } catch (error) {
    if (error instanceof LaviePythonCancelled) throw error;
    return failed("The Python runtime could not be loaded.\n");
  }
  let files: SandboxDataFile[];
  try {
    files = await abortable(
      withDeadline(
        loadLavieDataFiles(round.tenantID, round.attachments, signal),
        left(),
      ),
      signal,
    );
  } catch (error) {
    if (error instanceof LaviePythonCancelled || signal.aborted)
      throw new LaviePythonCancelled();
    return failed("A data file could not be loaded.\n");
  }

  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.className = "lavie-tool-sandbox";
  Object.assign(host.style, {
    clipPath: "inset(50%)",
    height: "1px",
    overflow: "hidden",
    pointerEvents: "none",
    position: "fixed",
    width: "1px",
  });
  document.body.append(host);
  const controller = new CodeSandboxController(host, {
    frameTitle: round.frameTitle,
    runtimeStartTimeoutMs: Math.max(MIN_START_MS, left()),
    sandboxURL: configuredSandboxURL(import.meta.env.VITE_CODE_SANDBOX_URL),
    timeoutMs: CODE_RUN_TIMEOUT_MS,
  });
  const stop = () => controller.stop();
  signal.addEventListener("abort", stop, { once: true });
  const timing: { runningAt: number | null } = { runningAt: null };
  try {
    if (signal.aborted) throw new LaviePythonCancelled();
    const result = await controller.run(
      {
        code: round.code,
        files,
        language: "python",
        runtime: { name: "python", payload: runtime },
        stdin: "",
      },
      {
        onPhase: (phase) => {
          if (phase === "running") timing.runningAt = performance.now();
        },
      },
    );
    if (signal.aborted) throw new LaviePythonCancelled();
    const ranFor =
      timing.runningAt === null ? null : performance.now() - timing.runningAt;
    return toolOutcome(result, ranFor);
  } finally {
    signal.removeEventListener("abort", stop);
    controller.dispose();
    host.remove();
  }
}
