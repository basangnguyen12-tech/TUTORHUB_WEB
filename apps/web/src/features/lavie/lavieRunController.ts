// Tệp lavieRunController.ts điều khiển vòng đời kết nối luồng sự kiện SSE khi gửi câu hỏi tới Lavie AI:
//   - Nhận và ghép từng đoạn văn bản, trạng thái suy luận, lệnh gọi công cụ Python và khối sản phẩm Artifacts.
import type { QueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  cancelLavieRun,
  getLavieThread,
  startLavieRun,
  submitLavieToolResult,
  type LavieAttachment,
  type LavieMessage,
  type LavieMessageQuote,
  type LavieRunRequest,
  type LavieStreamEvent,
  type LavieThreadDetail,
  type LavieToolResult,
} from "@tutorhub/api-client";
import { setLavieDataScope } from "./lavieDataFiles";
import type { LaviePythonOutcome } from "./laviePythonTool";
import {
  lavieBaseUrl,
  lavieQueryKeys,
  patchCachedThread,
  withLavieWrite,
} from "./lavieQueries";
import {
  createLavieRunState,
  createLavieRunStore,
  isLavieRunActive,
  type LavieRunState,
  type LavieRunStoreAction,
} from "./lavieRunStore";

export const lavieRunStore = createLavieRunStore();
let activeAbort: AbortController | null = null;

/** Why a run never started; the composer keeps the user's text for all. */
export type LavieStartFailure =
  | { kind: "quota"; retryAfterSeconds: number }
  | { kind: "budget" }
  | { kind: "unavailable" }
  | { kind: "disabled" }
  | { kind: "conflict" }
  | { kind: "invalid" }
  | { kind: "network" }
  /** LAVIE-02B: the quoted message was recalled, removed or hidden. */
  | { kind: "quote_unavailable" }
  /** LAVIE-02B: an attached file expired or is no longer the user's. */
  | { kind: "sources_missing" }
  /** LAVIE-04B: a class the student is in is in exam time. */
  | { kind: "exam_locked"; retryAfterSeconds: number | null }
  /** LAVIE-04B: the class does not allow full solutions for students. */
  | { kind: "solve_disabled" }
  | { kind: "stopped" };

export function classifyStartFailure(
  error: unknown,
  request?: Pick<LavieRunRequest, "attachment_ids" | "quote">,
): LavieStartFailure {
  if (!(error instanceof APIRequestError)) return { kind: "network" };
  const code = error.problem?.code;
  if (error.status === 409 && code === "message_unavailable")
    return { kind: "quote_unavailable" };
  if (error.status === 404 && request?.quote)
    return { kind: "quote_unavailable" };
  if (error.status === 404 && request?.attachment_ids?.length)
    return { kind: "sources_missing" };
  switch (error.status) {
    case 429:
      return {
        kind: "quota",
        retryAfterSeconds: Math.max(1, error.retryAfterSeconds ?? 60),
      };
    case 403:
      if (code === "exam_locked")
        return {
          kind: "exam_locked",
          retryAfterSeconds:
            error.retryAfterSeconds && error.retryAfterSeconds > 0
              ? error.retryAfterSeconds
              : null,
        };
      if (code === "solve_disabled_by_class_policy")
        return { kind: "solve_disabled" };
      return { kind: "disabled" };
    case 409:
      return { kind: "conflict" };
    case 400:
    case 404:
    case 422:
      return { kind: "invalid" };
    case 503:
      return code === "lavie_budget_exhausted"
        ? { kind: "budget" }
        : { kind: "unavailable" };
    default:
      return error.status >= 500
        ? { kind: "unavailable" }
        : { kind: "network" };
  }
}

export interface LavieRunInput {
  tenantID: string;
  userID: string;
  request: LavieRunRequest;
  /** Messages of the visible path that precede this turn. */
  basePathIDs: readonly string[];
  /** LAVIE-02B: shown on the question until `run.started` saves it. */
  pendingAttachments?: readonly LavieAttachment[];
  pendingQuote?: LavieMessageQuote | null;
  /** LAVIE-06B: accessible name of the hidden Python runner frame. */
  toolFrameTitle?: string;
}

export type LavieRunResult =
  | { ok: true; phase: LavieRunState["phase"] }
  | { ok: false; failure: LavieStartFailure };

function finalPhase(key: string): LavieRunState["phase"] {
  const run = lavieRunStore.getSnapshot();
  return run?.key === key ? run.phase : "complete";
}

function scopeOf(tenantID: string, userID: string) {
  return `${tenantID}:${userID}`;
}

/** Aborts and forgets a run that belongs to another tenant or user. */
export function resetLavieRunsOutside(tenantID: string, userID: string) {
  // LAVIE-06B: data file bytes kept in memory belong to one tenant and user.
  setLavieDataScope(scopeOf(tenantID, userID));
  const run = lavieRunStore.getSnapshot();
  if (run && run.scope !== scopeOf(tenantID, userID)) {
    activeAbort?.abort();
    activeAbort = null;
    lavieRunStore.clear();
  }
}

function hasMessage(detail: LavieThreadDetail | undefined, id: string | null) {
  return Boolean(id && detail?.messages.some((message) => message.id === id));
}

function patchCompletedTurn(
  queryClient: QueryClient,
  tenantID: string,
  run: LavieRunState,
) {
  const completed = run.completedMessage;
  const user = run.userMessage;
  if (!run.threadID || !completed || !user) return;
  queryClient.setQueryData<LavieThreadDetail>(
    lavieQueryKeys.thread(tenantID, run.threadID),
    (detail) => {
      if (!detail) return detail;
      const base = detail.messages.filter((message) =>
        run.basePathIDs.includes(message.id),
      );
      const turn: LavieMessage[] =
        run.action === "regenerate" ? [completed] : [user, completed];
      return {
        thread: {
          ...detail.thread,
          current_leaf_message_id: completed.id,
          title: run.title ?? detail.thread.title,
        },
        messages: [...base, ...turn],
      };
    },
  );
}

async function fetchDetail(
  queryClient: QueryClient,
  tenantID: string,
  threadID: string,
) {
  const detail = await getLavieThread(tenantID, threadID, {
    baseUrl: lavieBaseUrl(),
  });
  queryClient.setQueryData(lavieQueryKeys.thread(tenantID, threadID), detail);
  return detail;
}

/**
 * Brings the cached thread in line with what the server saved, then lets the
 * cache take over from the run overlay.
 */
async function reconcile(
  queryClient: QueryClient,
  tenantID: string,
  key: string,
  waitForFinalStatus = false,
) {
  const run = lavieRunStore.getSnapshot();
  if (!run || run.key !== key || !run.threadID) return;
  patchCompletedTurn(queryClient, tenantID, run);
  void queryClient.invalidateQueries({
    queryKey: lavieQueryKeys.threadLists(tenantID),
  });
  void queryClient.invalidateQueries({
    exact: true,
    queryKey: lavieQueryKeys.usage(tenantID),
  });
  // LAVIE-03B: versions written by this turn join the thread's list.
  void queryClient.invalidateQueries({
    exact: true,
    queryKey: lavieQueryKeys.artifacts(tenantID, run.threadID),
  });
  let detail: LavieThreadDetail | undefined;
  for (let attempt = 0; attempt < (waitForFinalStatus ? 4 : 1); attempt += 1) {
    try {
      detail = await fetchDetail(queryClient, tenantID, run.threadID);
    } catch {
      detail = undefined;
    }
    const saved = detail?.messages.find(
      (message) => message.id === run.assistantMessageID,
    );
    if (!waitForFinalStatus || (saved && saved.status !== "streaming")) break;
    await new Promise((resolve) => window.setTimeout(resolve, 400));
  }
  const current = lavieRunStore.getSnapshot();
  // The run stays in the store (its error hint, the new-chat hand-over);
  // once the cache holds its answer, the saved path is shown instead.
  if (current?.key === key && hasMessage(detail, current.assistantMessageID))
    lavieRunStore.dispatch({ type: "reconciled" }, true);
}

type ToolCallData = Extract<LavieStreamEvent, { event: "tool.call" }>["data"];
type ToolPatch = Extract<LavieRunStoreAction, { type: "tool-update" }>["patch"];

/** LAVIE-06B: one Python round of the current run. */
interface ToolRound {
  abort: AbortController;
  /** The result is being posted: only Stop or a switch still cancels it. */
  posting: boolean;
}

/** Local progress of a round, only while its run is still the shown one. */
function updateTool(key: string, callID: string, patch: ToolPatch) {
  if (lavieRunStore.getSnapshot()?.key !== key) return;
  lavieRunStore.dispatch({ callID, patch, type: "tool-update" }, true);
}

function roundFailure(stderr: string): LaviePythonOutcome {
  return {
    result: { duration_ms: 0, status: "error", stderr, stdout: "" },
    truncated: false,
  };
}

/**
 * Runs the round in the lazily loaded sandbox chunk. Any failure other than
 * a cancel becomes an `error` result, so the model can still answer.
 */
async function executeRound(
  tenantID: string,
  call: ToolCallData,
  attachments: readonly LavieAttachment[],
  frameTitle: string,
  signal: AbortSignal,
): Promise<LaviePythonOutcome | null> {
  try {
    const { runLaviePythonRound } = await import("./laviePythonTool");
    if (signal.aborted) return null;
    return await runLaviePythonRound({
      attachments,
      code: call.input.code,
      frameTitle,
      signal,
      tenantID,
    });
  } catch {
    // Cancelled rounds reject too; only a real failure is reported.
    return signal.aborted
      ? null
      : roundFailure("The Python round could not be completed.\n");
  }
}

/**
 * LAVIE-06B (FR-LAVIE-07): answers one `tool.call` while the stream stays
 * open. The server waits for the result (at most 20 s), then goes on
 * streaming the answer. Nothing is posted for a cancelled round.
 */
async function runToolRound(
  tenantID: string,
  key: string,
  call: ToolCallData,
  round: ToolRound,
  frameTitle: string,
) {
  const { signal } = round.abort;
  const run = lavieRunStore.getSnapshot();
  const assistantID = run?.key === key ? run.assistantMessageID : null;
  if (!run || !assistantID) return;
  const attachments = run.userMessage?.attachments ?? run.userAttachments;
  const outcome = await executeRound(
    tenantID,
    call,
    attachments,
    frameTitle,
    signal,
  );
  if (!outcome || signal.aborted) {
    updateTool(key, call.call_id, { status: "cancelled" });
    return;
  }
  const { result, truncated } = outcome;
  updateTool(key, call.call_id, {
    durationMs: result.duration_ms ?? null,
    status: "submitting",
    stderr: result.stderr ?? "",
    stdout: result.stdout ?? "",
    truncated,
  });
  round.posting = true;
  const body: LavieToolResult = { call_id: call.call_id, ...result };
  try {
    await withLavieWrite((csrfToken) =>
      submitLavieToolResult(tenantID, assistantID, body, csrfToken, {
        baseUrl: lavieBaseUrl(),
        signal,
      }),
    );
    updateTool(key, call.call_id, { status: result.status });
  } catch {
    updateTool(
      key,
      call.call_id,
      signal.aborted
        ? { status: "cancelled" }
        : { status: result.status, submitFailed: true },
    );
  }
}

export async function runLavie(
  queryClient: QueryClient,
  input: LavieRunInput,
): Promise<LavieRunResult> {
  const { request, tenantID } = input;
  activeAbort?.abort();
  const abort = new AbortController();
  activeAbort = abort;
  const key = request.idempotency_key;
  lavieRunStore.start(
    createLavieRunState({
      action: request.action,
      basePathIDs: input.basePathIDs,
      clientThreadID: request.client_thread_id ?? null,
      imageAspectRatio: request.image_generation?.aspect_ratio ?? null,
      key,
      mode: request.mode,
      scope: scopeOf(tenantID, input.userID),
      threadID: request.thread_id ?? null,
      userText: request.text ?? "",
      userAttachments: input.pendingAttachments ?? [],
      userQuote: input.pendingQuote ?? null,
    }),
  );
  // LAVIE-06B: Stop, a switch or a newer run cancels every Python round;
  // the end of the stream cancels the rounds that have not posted yet.
  const rounds = new Map<string, ToolRound>();
  const cancelRounds = (posting: boolean) => {
    for (const round of rounds.values())
      if (posting || !round.posting) round.abort.abort();
  };
  abort.signal.addEventListener("abort", () => cancelRounds(true), {
    once: true,
  });
  let started = false;
  try {
    const events = await withLavieWrite((csrfToken) =>
      startLavieRun(tenantID, request, csrfToken, {
        baseUrl: lavieBaseUrl(),
        signal: abort.signal,
      }),
    );
    for await (const event of events) {
      // Text, reasoning and artifact source deltas are merged once per
      // animation frame; structural events apply at once.
      const immediate =
        event.event !== "text.delta" &&
        event.event !== "reasoning.status" &&
        event.event !== "artifact.delta";
      lavieRunStore.dispatch({ type: "event", event }, immediate);
      if (event.event === "run.started") {
        started = true;
        if (event.data.thread_created)
          void queryClient.invalidateQueries({
            queryKey: lavieQueryKeys.threadLists(tenantID),
          });
      } else if (event.event === "thread.updated") {
        patchCachedThread(queryClient, tenantID, event.data.thread_id, (t) => ({
          ...t,
          title: event.data.title,
        }));
      } else if (
        event.event === "tool.call" &&
        !rounds.has(event.data.call_id)
      ) {
        const round: ToolRound = {
          abort: new AbortController(),
          posting: false,
        };
        rounds.set(event.data.call_id, round);
        void runToolRound(
          tenantID,
          key,
          event.data,
          round,
          input.toolFrameTitle ?? "Python",
        );
      }
    }
    lavieRunStore.flush();
    const phase = finalPhase(key);
    await reconcile(queryClient, tenantID, key);
    return { ok: true, phase };
  } catch (error) {
    if (!started) {
      lavieRunStore.clear(key);
      return {
        ok: false,
        failure: abort.signal.aborted
          ? { kind: "stopped" }
          : classifyStartFailure(error, request),
      };
    }
    if (!abort.signal.aborted) {
      // The connection broke mid-answer; the server keeps what was written.
      lavieRunStore.dispatch({ type: "transport-error" }, true);
      const phase = finalPhase(key);
      await reconcile(queryClient, tenantID, key, true);
      return { ok: true, phase };
    }
    return { ok: true, phase: "interrupted" };
  } finally {
    cancelRounds(false);
    if (activeAbort === abort) activeAbort = null;
  }
}

/** Stop: abort the stream and ask the server to cancel (idempotent). */
export async function stopLavieRun(queryClient: QueryClient, tenantID: string) {
  const run = lavieRunStore.getSnapshot();
  if (!run || !isLavieRunActive(run)) return;
  lavieRunStore.dispatch({ type: "stop" }, true);
  activeAbort?.abort();
  activeAbort = null;
  const assistantID = run.assistantMessageID;
  if (!assistantID) return;
  try {
    await withLavieWrite((csrfToken) =>
      cancelLavieRun(tenantID, assistantID, csrfToken, {
        baseUrl: lavieBaseUrl(),
      }),
    );
  } catch {
    // The abort alone also ends the run on the server as interrupted.
  }
  await reconcile(queryClient, tenantID, run.key, true);
}
