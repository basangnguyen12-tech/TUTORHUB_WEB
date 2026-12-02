import type { LavieMessage, LavieStreamEvent } from "@tutorhub/api-client";
import { describe, expect, it, vi } from "vitest";
import {
  createLavieRunState,
  createLavieRunStore,
  isLavieRunActive,
  reduceLavieRun,
  type FrameScheduler,
  type LavieRunState,
} from "./lavieRunStore";

const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const assistantID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5e";

function message(overrides: Partial<LavieMessage> = {}): LavieMessage {
  return {
    id: "u1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5f",
    parent_message_id: null,
    role: "user",
    status: "complete",
    mode: "tutor",
    model_alias: "standard",
    content: "Giải x^2 = 4",
    created_at: "2026-12-02T08:00:00Z",
    sibling_ids: ["u1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5f"],
    ...overrides,
  };
}

function initial(): LavieRunState {
  return createLavieRunState({
    action: "send",
    basePathIDs: [],
    clientThreadID: "c1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c50",
    key: "k1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c51",
    mode: "tutor",
    scope: "tenant:user",
    threadID: null,
    userText: "Giải x^2 = 4",
  });
}

const started: LavieStreamEvent = {
  event: "run.started",
  data: {
    run_id: "r1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c52",
    thread_id: threadID,
    thread_created: true,
    assistant_message_id: assistantID,
    mode: "tutor",
    model_alias: "standard",
    user_message: message(),
  },
};

function delta(seq: number, text: string): LavieStreamEvent {
  return { event: "text.delta", data: { seq, text } };
}

function apply(state: LavieRunState, events: LavieStreamEvent[]) {
  return events.reduce(
    (current, event) => reduceLavieRun(current, { type: "event", event }),
    state,
  );
}

describe("reduceLavieRun", () => {
  it("leaves chat state unchanged while an artifact streams", () => {
    const state = apply(initial(), [started, delta(0, "Intro")]);
    const events: LavieStreamEvent[] = [
      {
        event: "artifact.started",
        data: {
          artifact_id: assistantID,
          key: "plot",
          type: "svg",
          title: "Plot",
          version: 1,
        },
      },
      {
        event: "artifact.delta",
        data: { artifact_id: assistantID, seq: 0, text: "<svg/>" },
      },
      {
        event: "artifact.completed",
        data: {
          artifact_id: assistantID,
          key: "plot",
          version: 1,
          valid: true,
          bytes: 6,
          sha256: "a".repeat(64),
        },
      },
    ];
    for (const event of events) {
      expect(reduceLavieRun(state, { type: "event", event })).toBe(state);
    }
  });

  it("walks started → reasoning → deltas → title → completed", () => {
    let state = apply(initial(), [
      started,
      {
        event: "reasoning.status",
        data: { state: "thinking", elapsed_ms: 1200, summary_delta: "Xét " },
      },
      {
        event: "reasoning.status",
        data: { state: "thinking", elapsed_ms: 2400, summary_delta: "dấu." },
      },
      delta(0, "x = "),
      delta(1, "±2"),
      { event: "thread.updated", data: { thread_id: threadID, title: "x²" } },
    ]);
    expect(state.phase).toBe("streaming");
    expect(state.threadID).toBe(threadID);
    expect(state.threadCreated).toBe(true);
    expect(state.assistantMessageID).toBe(assistantID);
    expect(state.reasoning).toEqual({
      state: "done",
      elapsedMs: 2400,
      summary: "Xét dấu.",
    });
    expect(state.text).toBe("x = ±2");
    expect(state.title).toBe("x²");
    expect(isLavieRunActive(state)).toBe(true);

    const saved = message({
      id: assistantID,
      role: "assistant",
      content: "x = ±2",
      parent_message_id: message().id,
      sibling_ids: [assistantID],
    });
    state = apply(state, [
      {
        event: "run.completed",
        data: {
          status: "complete",
          finish_reason: "stop",
          usage: {
            input_tokens: 10,
            cached_input_tokens: 0,
            output_tokens: 4,
            reasoning_tokens: 0,
            cost_micros_usd: 3,
          },
          assistant_message: saved,
        },
      },
    ]);
    expect(state.phase).toBe("complete");
    expect(state.completedMessage).toBe(saved);
    expect(isLavieRunActive(state)).toBe(false);
  });

  it("appends deltas in seq order and ignores replays", () => {
    const state = apply(initial(), [
      started,
      delta(0, "a"),
      delta(1, "b"),
      delta(1, "b"),
      delta(0, "a"),
      delta(2, "c"),
    ]);
    expect(state.text).toBe("abc");
    expect(state.lastSeq).toBe(2);
  });

  it("keeps the written text when the user stops, then accepts the saved answer", () => {
    let state = apply(initial(), [started, delta(0, "Bước 1")]);
    state = reduceLavieRun(state, { type: "stop" });
    expect(state.phase).toBe("interrupted");
    expect(state.stopped).toBe(true);
    expect(state.text).toBe("Bước 1");
    state = apply(state, [delta(1, " muộn")]);
    expect(state.text).toBe("Bước 1");
  });

  it("maps run.error to a retryable failure", () => {
    const state = apply(initial(), [
      started,
      {
        event: "run.error",
        data: {
          type: "urn:tutorhub:problem:http-503",
          title: "Lavie run failed",
          code: "lavie_provider_error",
          retryable: true,
          retry_after_s: 5,
        },
      },
    ]);
    expect(state.phase).toBe("failed");
    expect(state.error).toEqual({
      code: "lavie_provider_error",
      retryable: true,
      retryAfterSeconds: 5,
    });
  });

  it("turns a broken connection into interrupted once the answer exists", () => {
    const before = reduceLavieRun(initial(), { type: "transport-error" });
    expect(before.phase).toBe("failed");
    expect(before.error?.code).toBe("network_error");
    const after = reduceLavieRun(apply(initial(), [started]), {
      type: "transport-error",
    });
    expect(after.phase).toBe("interrupted");
  });
});

describe("createLavieRunStore", () => {
  function manualFrames() {
    const callbacks = new Map<number, () => void>();
    let next = 1;
    const scheduler: FrameScheduler = {
      request: (callback) => {
        callbacks.set(next, callback);
        return next++;
      },
      cancel: (handle) => callbacks.delete(handle),
    };
    const runFrame = () => {
      const pending = [...callbacks.values()];
      callbacks.clear();
      for (const callback of pending) callback();
    };
    return { runFrame, scheduler };
  }

  it("reduces a burst of deltas once per animation frame", () => {
    const { runFrame, scheduler } = manualFrames();
    const store = createLavieRunStore(scheduler);
    const listener = vi.fn();
    store.subscribe(listener);
    store.start(initial());
    store.dispatch({ type: "event", event: started }, true);
    listener.mockClear();
    for (let seq = 0; seq < 50; seq += 1) {
      store.dispatch({ type: "event", event: delta(seq, "x") });
    }
    expect(listener).not.toHaveBeenCalled();
    expect(store.getSnapshot()?.text).toBe("");
    runFrame();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()?.text).toBe("x".repeat(50));
  });

  it("keeps the shape stable while only text changes", () => {
    const { runFrame, scheduler } = manualFrames();
    const store = createLavieRunStore(scheduler);
    store.start(initial());
    store.dispatch({ type: "event", event: started }, true);
    const shape = store.getShape();
    store.dispatch({ type: "event", event: delta(0, "a") });
    runFrame();
    expect(store.getShape()).toBe(shape);
    store.dispatch({ type: "stop" }, true);
    expect(store.getShape()).not.toBe(shape);
    expect(store.getShape()?.phase).toBe("interrupted");
    expect(store.getShape()).not.toHaveProperty("text");
  });

  it("clears only the run it was asked to clear", () => {
    const store = createLavieRunStore(manualFrames().scheduler);
    store.start(initial());
    store.clear("another-run");
    expect(store.getSnapshot()).not.toBeNull();
    store.clear(initial().key);
    expect(store.getSnapshot()).toBeNull();
    expect(store.getShape()).toBeNull();
  });
});
