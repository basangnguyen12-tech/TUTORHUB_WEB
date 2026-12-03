import type { LavieToolExecution } from "@tutorhub/api-client";
import type { LavieRunTool } from "./lavieRunStore";

/**
 * LAVIE-06B: what a Python round card shows, from a live run or from the
 * saved `tool_executions` of an answer.
 */

const STDOUT_LIMIT = 65_536;
const STDERR_LIMIT = 16_384;
const encoder = new TextEncoder();

export type LavieToolViewState =
  "running" | "completed" | "error" | "timed_out" | "cancelled";

export interface LavieToolView {
  key: string;
  round: number;
  code: string;
  purpose: string | null;
  state: LavieToolViewState;
  stdout: string;
  stderr: string;
  truncated: boolean;
  durationMs: number | null;
  submitFailed: boolean;
}

/** Saved rounds; an excerpt at its byte bound was cut by the browser. */
export function savedToolViews(
  executions: readonly LavieToolExecution[] | undefined,
): LavieToolView[] {
  return [...(executions ?? [])]
    .sort((a, b) => a.round - b.round)
    .map((execution) => ({
      code: execution.code,
      durationMs: execution.duration_ms,
      key: execution.call_id,
      purpose: execution.purpose?.trim() ? execution.purpose : null,
      round: execution.round,
      state: execution.status,
      stderr: execution.stderr_excerpt,
      stdout: execution.stdout_excerpt,
      submitFailed: false,
      truncated:
        encoder.encode(execution.stdout_excerpt).byteLength >= STDOUT_LIMIT ||
        encoder.encode(execution.stderr_excerpt).byteLength >= STDERR_LIMIT,
    }));
}

export function liveToolViews(tools: readonly LavieRunTool[]): LavieToolView[] {
  return tools.map((tool) => ({
    code: tool.code,
    durationMs: tool.durationMs,
    key: tool.callID,
    purpose: tool.purpose,
    round: tool.round,
    state:
      tool.status === "running" || tool.status === "submitting"
        ? "running"
        : tool.status,
    stderr: tool.stderr,
    stdout: tool.stdout,
    submitFailed: tool.submitFailed,
    truncated: tool.truncated,
  }));
}
