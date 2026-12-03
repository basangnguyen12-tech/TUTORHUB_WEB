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
  it("LAVIE-06B: records Python rounds and the picture without touching the text", () => {
    const state = apply(initial(), [started]);
    const toolCall: LavieStreamEvent = {
      event: "tool.call",
      data: {
        call_id: "a",
        name: "run_python",
        round: 1,
        input: { code: "print(1)", purpose: "  " },
      },
    };
    const next = apply(state, [
      toolCall,
      // A repeated call is one round.
      toolCall,
      {
        event: "image.started",
        data: { image_id: assistantID, aspect_ratio: "1:1" },
      },
      {
        event: "image.completed",
        data: {
          image_id: assistantID,
          aspect_ratio: "1:1",
          media_type: "image/png",
          width_px: 64,
          height_px: 64,
          size_bytes: 120,
          sha256: "a".repeat(64),
          ai_generated: true,
        },
      },
    ]);
    expect(next.text).toBe(state.text);
    expect(next.phase).toBe("streaming");
    expect(next.tools).toEqual([
      {
        callID: "a",
        code: "print(1)",
        durationMs: null,
        purpose: null,
        round: 1,
        status: "running",
        stderr: "",
        stdout: "",
        submitFailed: false,
        truncated: false,
      },
    ]);
    expect(next.image).toEqual({
      anchor: null,
      aspectRatio: "1:1",
      height: 64,
      imageID: assistantID,
      sizeBytes: 120,
      status: "ready",
      width: 64,
    });
    // The line of the picture is anchored where the next delta puts it.
    const anchored = apply(next, [
      delta(1, `Đây là ảnh:\n[[image:${assistantID}]]\n`),
    ]);
    expect(anchored.image?.anchor).toBe("Đây là ảnh:".length);
    // Local progress of a round also lands after Stop.
    const stopped = reduceLavieRun(anchored, { type: "stop" });
    const cancelled = reduceLavieRun(stopped, {
      callID: "a",
      patch: { status: "cancelled" },
      type: "tool-update",
    });
    expect(cancelled.tools[0]?.status).toBe("cancelled");
    expect(
      reduceLavieRun(cancelled, {
        callID: "missing",
        patch: { status: "completed" },
        type: "tool-update",
      }),
    ).toBe(cancelled);
  });

  it("LAVIE-06B: a 🎨 run shows its ratio at once and drops the picture when it fails", () => {
    const pending = createLavieRunState({
      action: "send",
      basePathIDs: [],
      clientThreadID: null,
      imageAspectRatio: "16:9",
      key: "k",
      mode: "tutor",
      scope: "t:u",
      threadID: null,
      userText: "Vẽ sơ đồ quang hợp",
    });
    expect(pending.image?.status).toBe("generating");
    expect(pending.image?.aspectRatio).toBe("16:9");
    expect(pending.imageRatio).toBe("16:9");
    const failed = apply(apply(pending, [started]), [
      {
        event: "run.error",
        data: {
          type: "urn:tutorhub:problem:http-503",
          title: "Lavie run failed",
          code: "lavie_provider_error",
          retryable: true,
        },
      },
    ]);
    expect(failed.image).toBeNull();
    // The requested ratio stays for a retry.
    expect(failed.imageRatio).toBe("16:9");
  });
  describe("LAVIE-03B artifacts", () => {
    const artifactID = "f1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c53";
    const artifactStarted = (version = 1): LavieStreamEvent => ({
      event: "artifact.started",
      data: {
        artifact_id: artifactID,
        key: "plot",
        type: "svg",
        title: "Đồ thị",
        version,
      },
    });
    const artifactDelta = (seq: number, text: string): LavieStreamEvent => ({
      event: "artifact.delta",
      data: { artifact_id: artifactID, seq, text },
    });
    const artifactCompleted = (
      valid = true,
      version = 1,
    ): LavieStreamEvent => ({
      event: "artifact.completed",
      data: {
        artifact_id: artifactID,
        key: "plot",
        version,
        valid,
        bytes: 11,
        sha256: "a".repeat(64),
      },
    });

    it("streams a version, joins its source in seq order and anchors its reference", () => {
      let state = apply(initial(), [
        started,
        delta(1, "Mình vẽ nhé 😀"),
        artifactStarted(),
      ]);
      expect(state.artifacts).toHaveLength(1);
      expect(state.artifacts[0]).toMatchObject({
        status: "streaming",
        valid: null,
        source: "",
        anchor: null,
        title: "Đồ thị",
      });
      // Chat text and turn structure are untouched by the artifact.
      expect(state.text).toBe("Mình vẽ nhé 😀");

      state = apply(state, [
        artifactDelta(1, "<svg>"),
        artifactDelta(2, "</svg>"),
        // A repeated frame is ignored.
        artifactDelta(2, "</svg>"),
      ]);
      expect(state.artifacts[0]?.source).toBe("<svg></svg>");

      state = apply(state, [artifactCompleted()]);
      expect(state.artifacts[0]).toMatchObject({
        status: "complete",
        valid: true,
        bytes: 11,
      });
      expect(state.pendingReference).toEqual({ artifactID, version: 1 });

      const anchor = state.text.length;
      state = apply(state, [
        delta(2, "\n[[artifact:plot@1]]\n"),
        delta(3, "Em xem nhé."),
      ]);
      expect(state.pendingReference).toBeNull();
      expect(state.artifacts[0]?.anchor).toBe(anchor);
      expect(state.text.startsWith("\n[[artifact:plot@1]]\n", anchor)).toBe(
        true,
      );
    });

    it("does not anchor when the next delta is not the exact reference", () => {
      const state = apply(initial(), [
        started,
        artifactStarted(),
        artifactDelta(1, "<svg/>"),
        artifactCompleted(false),
        delta(1, "[[artifact:plot@1]] chỉ là ví dụ"),
      ]);
      expect(state.artifacts[0]).toMatchObject({ valid: false, anchor: null });
      expect(state.pendingReference).toBeNull();
    });

    it("keeps two versions of one key apart and ignores a duplicate start", () => {
      const state = apply(initial(), [
        started,
        artifactStarted(1),
        artifactStarted(1),
        artifactDelta(1, "v1"),
        artifactCompleted(true, 1),
        delta(1, "\n[[artifact:plot@1]]\n"),
        artifactStarted(2),
        artifactDelta(1, "v2"),
        artifactCompleted(true, 2),
        delta(2, "\n[[artifact:plot@2]]\n"),
      ]);
      expect(
        state.artifacts.map((item) => [item.version, item.source, item.anchor]),
      ).toEqual([
        [1, "v1", 0],
        [2, "v2", "\n[[artifact:plot@1]]\n".length],
      ]);
    });

    it("drops every draft artifact of a blocked turn", () => {
      const state = apply(initial(), [
        started,
        artifactStarted(),
        artifactDelta(1, "<svg/>"),
        {
          event: "run.completed",
          data: {
            status: "blocked",
            finish_reason: "content_filter",
            usage: {
              input_tokens: 1,
              cached_input_tokens: 0,
              output_tokens: 1,
              reasoning_tokens: 0,
              cost_micros_usd: 1,
            },
            assistant_message: message({
              id: assistantID,
              role: "assistant",
              status: "blocked",
              content: "Mình không thể giúp nội dung này.",
            }),
          },
        },
      ]);
      expect(state.phase).toBe("blocked");
      expect(state.artifacts).toEqual([]);
      expect(state.pendingReference).toBeNull();
    });

    it("keeps artifact deltas out of the run shape", () => {
      const scheduled: (() => void)[] = [];
      const store = createLavieRunStore({
        request: (callback) => scheduled.push(callback),
        cancel: () => undefined,
      });
      store.start(apply(initial(), [started, artifactStarted()]));
      const shape = store.getShape();
      store.dispatch({ type: "event", event: artifactDelta(1, "<svg/>") });
      // Deltas wait for the next animation frame…
      expect(store.getSnapshot()?.artifacts[0]?.source).toBe("");
      scheduled.shift()?.();
      expect(store.getSnapshot()?.artifacts[0]?.source).toBe("<svg/>");
      // …and do not re-render the message list.
      expect(store.getShape()).toBe(shape);
      expect(shape).not.toHaveProperty("artifacts");
    });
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
