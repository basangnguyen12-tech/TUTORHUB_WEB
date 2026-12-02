import type {
  LavieAttachment,
  LavieMessage,
  LavieMessageQuote,
  LavieMode,
  LavieStreamEvent,
} from "@tutorhub/api-client";

/**
 * LAVIE-01B: one Lavie run at a time, kept outside React. Stream events are
 * queued and reduced once per animation frame, so the answer being written
 * re-renders at most once a frame however fast deltas arrive. The store is
 * module-level: leaving the page mid-answer keeps the run, and coming back
 * shows it still streaming.
 */

export type LavieRunAction = "send" | "edit" | "regenerate";

export type LavieRunPhase =
  /** Request sent, `run.started` not received yet. */
  | "connecting"
  | "streaming"
  | "complete"
  | "interrupted"
  | "blocked"
  | "failed";

export interface LavieRunReasoning {
  state: "thinking" | "done";
  elapsedMs: number;
  summary: string;
}

export interface LavieRunError {
  code: string;
  retryable: boolean;
  retryAfterSeconds?: number;
}

export interface LavieRunState {
  /** Local key, stable for React lists. */
  key: string;
  /** `${tenantID}:${userID}`; another principal never sees this run. */
  scope: string;
  action: LavieRunAction;
  mode: LavieMode;
  /** Known thread, or the new one named by `run.started`. */
  threadID: string | null;
  /** Set when this run creates the thread from the welcome screen. */
  clientThreadID: string | null;
  threadCreated: boolean;
  /** Messages of the visible path that come before this turn. */
  basePathIDs: readonly string[];
  /** The text the user sent (empty for regenerate). */
  userText: string;
  /** LAVIE-02B: files and quote shown on the question until it is saved. */
  userAttachments: readonly LavieAttachment[];
  userQuote: LavieMessageQuote | null;
  userMessage: LavieMessage | null;
  assistantMessageID: string | null;
  runID: string | null;
  text: string;
  lastSeq: number;
  reasoning: LavieRunReasoning | null;
  phase: LavieRunPhase;
  completedMessage: LavieMessage | null;
  title: string | null;
  error: LavieRunError | null;
  /** True once the user pressed Stop. */
  stopped: boolean;
  /** The cached thread now holds what this run saved. */
  reconciled: boolean;
}

export type LavieRunStoreAction =
  | { type: "event"; event: LavieStreamEvent }
  | { type: "stop" }
  | { type: "transport-error" }
  | { type: "reconciled" };

export function isLavieRunActive(run: Pick<LavieRunState, "phase"> | null) {
  return run?.phase === "connecting" || run?.phase === "streaming";
}

export function createLavieRunState(
  input: Pick<
    LavieRunState,
    | "action"
    | "basePathIDs"
    | "clientThreadID"
    | "key"
    | "mode"
    | "scope"
    | "threadID"
    | "userText"
  > &
    Partial<Pick<LavieRunState, "userAttachments" | "userQuote">>,
): LavieRunState {
  return {
    userAttachments: [],
    userQuote: null,
    ...input,
    threadCreated: false,
    userMessage: null,
    assistantMessageID: null,
    runID: null,
    text: "",
    lastSeq: -1,
    reasoning: null,
    phase: "connecting",
    completedMessage: null,
    title: null,
    error: null,
    stopped: false,
    reconciled: false,
  };
}

/** Pure transition used by the store and by unit tests. */
export function reduceLavieRun(
  state: LavieRunState,
  action: LavieRunStoreAction,
): LavieRunState {
  const terminal = !isLavieRunActive(state);
  switch (action.type) {
    case "stop":
      return terminal
        ? state
        : { ...state, phase: "interrupted", stopped: true };
    case "transport-error":
      return terminal
        ? state
        : {
            ...state,
            phase: state.assistantMessageID ? "interrupted" : "failed",
            error: state.assistantMessageID
              ? null
              : { code: "network_error", retryable: true },
          };
    case "reconciled":
      return terminal && !state.reconciled
        ? { ...state, reconciled: true }
        : state;
    case "event":
      break;
  }
  const { event } = action;
  // A finished or stopped run ignores late frames, except the authoritative
  // completion that carries the saved answer.
  if (terminal && event.event !== "run.completed") return state;
  switch (event.event) {
    case "artifact.started":
    case "artifact.delta":
    case "artifact.completed":
      return state;
    case "run.started":
      return {
        ...state,
        phase: "streaming",
        runID: event.data.run_id,
        threadID: event.data.thread_id,
        threadCreated: event.data.thread_created,
        assistantMessageID: event.data.assistant_message_id,
        userMessage: event.data.user_message,
        mode: event.data.mode,
      };
    case "reasoning.status":
      return {
        ...state,
        reasoning: {
          state: event.data.state,
          elapsedMs: event.data.elapsed_ms,
          summary:
            (state.reasoning?.summary ?? "") + (event.data.summary_delta ?? ""),
        },
      };
    case "text.delta":
      if (event.data.seq <= state.lastSeq) return state;
      return {
        ...state,
        text: state.text + event.data.text,
        lastSeq: event.data.seq,
        reasoning:
          state.reasoning?.state === "thinking"
            ? { ...state.reasoning, state: "done" }
            : state.reasoning,
      };
    case "thread.updated":
      return { ...state, title: event.data.title };
    case "run.completed":
      return {
        ...state,
        phase: event.data.status,
        text: event.data.assistant_message.content,
        completedMessage: event.data.assistant_message,
        reasoning: state.reasoning
          ? { ...state.reasoning, state: "done" }
          : state.reasoning,
      };
    case "run.error":
      return {
        ...state,
        phase: "failed",
        error: {
          code: event.data.code,
          retryable: event.data.retryable,
          retryAfterSeconds: event.data.retry_after_s,
        },
      };
  }
}

/**
 * The run without the fast-changing streamed text and reasoning, so the
 * message list re-renders only when the turn structure changes.
 */
export type LavieRunShape = Omit<
  LavieRunState,
  "lastSeq" | "reasoning" | "text"
>;

function sameShape(previous: LavieRunShape, next: LavieRunState) {
  return (
    previous.key === next.key &&
    previous.phase === next.phase &&
    previous.threadID === next.threadID &&
    previous.threadCreated === next.threadCreated &&
    previous.userMessage === next.userMessage &&
    previous.assistantMessageID === next.assistantMessageID &&
    previous.completedMessage === next.completedMessage &&
    previous.title === next.title &&
    previous.error === next.error &&
    previous.mode === next.mode &&
    previous.stopped === next.stopped &&
    previous.reconciled === next.reconciled &&
    previous.runID === next.runID
  );
}

function shapeOf(state: LavieRunState): LavieRunShape {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
  const { lastSeq, reasoning, text, ...shape } = state;
  return shape;
}

export interface LavieRunStore {
  getSnapshot(): LavieRunState | null;
  getShape(): LavieRunShape | null;
  subscribe(listener: () => void): () => void;
  /** Replaces any previous run (the caller aborts it first). */
  start(run: LavieRunState): void;
  /** Queues an action; `immediate` reduces it (and the queue) right away. */
  dispatch(action: LavieRunStoreAction, immediate?: boolean): void;
  /** Applies queued frames now. */
  flush(): void;
  /** Forgets the run, optionally only if it is still the given one. */
  clear(key?: string): void;
}

export interface FrameScheduler {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

const animationFrames: FrameScheduler = {
  request: (callback) => window.requestAnimationFrame(callback),
  cancel: (handle) => window.cancelAnimationFrame(handle),
};

export function createLavieRunStore(
  scheduler: FrameScheduler = animationFrames,
): LavieRunStore {
  let state: LavieRunState | null = null;
  let shape: LavieRunShape | null = null;
  let queue: LavieRunStoreAction[] = [];
  let frame: number | null = null;
  const listeners = new Set<() => void>();

  const emit = () => {
    if (!state) shape = null;
    else if (!shape || !sameShape(shape, state)) shape = shapeOf(state);
    for (const listener of listeners) listener();
  };

  const flush = () => {
    if (frame !== null) {
      scheduler.cancel(frame);
      frame = null;
    }
    if (!queue.length) return;
    const pending = queue;
    queue = [];
    if (!state) return;
    let next = state;
    for (const action of pending) next = reduceLavieRun(next, action);
    if (next !== state) {
      state = next;
      emit();
    }
  };

  return {
    getSnapshot: () => state,
    getShape: () => shape,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start(run) {
      queue = [];
      if (frame !== null) scheduler.cancel(frame);
      frame = null;
      state = run;
      shape = null;
      emit();
    },
    dispatch(action, immediate = false) {
      queue.push(action);
      if (immediate) flush();
      else if (frame === null)
        frame = scheduler.request(() => {
          frame = null;
          flush();
        });
    },
    flush,
    clear(key) {
      if (key !== undefined && state?.key !== key) return;
      queue = [];
      if (frame !== null) scheduler.cancel(frame);
      frame = null;
      if (state !== null) {
        state = null;
        emit();
      }
    },
  };
}
