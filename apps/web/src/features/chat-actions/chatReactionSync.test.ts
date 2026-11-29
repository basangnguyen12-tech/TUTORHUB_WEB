import type { MessageReactionsSummary } from "@tutorhub/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_REACTION_BATCH_MAX_MS,
  CHAT_REACTION_BATCH_MS,
  ChatReactionBatcher,
  type ChatReactionSendInput,
} from "./chatReactionSync";
import {
  chatReactionCapReached,
  chatReactionSummary,
  queueChatReactionDelta,
} from "./chatReactions";

// MSG-SYNC-02 (ADR-0048 v2 §3): server projection + unsent deltas, Zalo
// tap batching (300 ms, at most 1 s), one request in flight per message,
// stable client_mutation_id and rollback on a real error.

const viewerID = "be85eb92-0f18-4163-85ba-50e4d343d632";

const server: MessageReactionsSummary = {
  counts: { like: 3, love: 1 },
  mine: { counts: { like: 1 }, last: "like" },
  total: 4,
};

describe("chatReactionSummary", () => {
  it("orders the badge by count with Zalo tie order and shows the newest key", () => {
    const summary = chatReactionSummary(
      {
        counts: { angry: 2, haha: 2, like: 1 },
        mine: { counts: {} },
        total: 5,
      },
      [],
      viewerID,
    );
    expect(summary.keys).toEqual(["haha", "angry", "like"]);
    expect(summary.total).toBe(5);
    expect(summary.reacted).toBe(false);
    expect(summary.quick).toBe("like");
    expect(summary.mine).toBeNull();
  });

  it("layers unsent taps over the server projection, clamped at 99 per viewer", () => {
    const summary = chatReactionSummary(
      server,
      [
        { kind: "add", key: "love", taps: 2 },
        { kind: "add", key: "wow", taps: 200 },
      ],
      viewerID,
    );
    expect(summary.mine).toEqual({
      counts: [
        { count: 96, key: "wow" },
        { count: 2, key: "love" },
        { count: 1, key: "like" },
      ],
      total: 99,
      userID: viewerID,
    });
    expect(summary.total).toBe(4 + 2 + 96);
    expect(summary.quick).toBe("wow");
    expect(chatReactionCapReached(summary)).toBe(true);
  });

  it("clear removes only the viewer's taps, including unsent ones before it", () => {
    const summary = chatReactionSummary(
      server,
      [{ kind: "add", key: "sad", taps: 1 }, { kind: "clear" }],
      viewerID,
    );
    expect(summary.counts).toEqual([
      { count: 2, key: "like" },
      { count: 1, key: "love" },
    ]);
    expect(summary.reacted).toBe(false);
    expect(summary.quick).toBe("like");
    expect(chatReactionSummary(undefined, [], viewerID).total).toBe(0);
  });

  it("ignores a stale server last key the viewer no longer holds", () => {
    const summary = chatReactionSummary(
      {
        counts: { haha: 2 },
        mine: { counts: { haha: 2 }, last: "wow" },
        total: 2,
      },
      [],
      viewerID,
    );
    expect(summary.quick).toBe("haha");
  });
});

describe("queueChatReactionDelta", () => {
  it("merges consecutive taps of one key and lets clear replace unsent taps", () => {
    let queued = queueChatReactionDelta([], {
      kind: "add",
      key: "like",
      taps: 1,
    });
    queued = queueChatReactionDelta(queued, {
      kind: "add",
      key: "like",
      taps: 1,
    });
    queued = queueChatReactionDelta(queued, {
      kind: "add",
      key: "love",
      taps: 1,
    });
    expect(queued).toEqual([
      { kind: "add", key: "like", taps: 2 },
      { kind: "add", key: "love", taps: 1 },
    ]);
    expect(
      queueChatReactionDelta([{ kind: "add", key: "like", taps: 98 }], {
        kind: "add",
        key: "like",
        taps: 5,
      }),
    ).toEqual([{ kind: "add", key: "like", taps: 99 }]);
    queued = queueChatReactionDelta(queued, { kind: "clear" });
    expect(queued).toEqual([{ kind: "clear" }]);
    expect(
      queueChatReactionDelta(queued, { kind: "add", key: "wow", taps: 1 }),
    ).toEqual([{ kind: "clear" }, { kind: "add", key: "wow", taps: 1 }]);
  });
});

describe("ChatReactionBatcher", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function setup() {
    const sent: ChatReactionSendInput[] = [];
    const settles: (() => void)[] = [];
    const failures: ((error: unknown) => void)[] = [];
    const settled = vi.fn();
    const errors = vi.fn();
    let ids = 0;
    const batcher = new ChatReactionBatcher({
      createID: () => `id-${(ids += 1)}`,
      now: () => Date.now(),
      onError: errors,
      onSettled: settled,
      send: (input) => {
        sent.push(input);
        return new Promise<MessageReactionsSummary>((resolve, reject) => {
          settles.push(() => resolve(server));
          failures.push(reject);
        });
      },
    });
    return { batcher, errors, failures, sent, settled, settles };
  }

  it("sends taps 300 ms after the last one as one delta and keeps them pending until confirmed", async () => {
    const { batcher, sent, settled, settles } = setup();
    batcher.add("m-1", { kind: "add", key: "like", taps: 1 });
    vi.advanceTimersByTime(200);
    batcher.add("m-1", { kind: "add", key: "like", taps: 1 });
    vi.advanceTimersByTime(CHAT_REACTION_BATCH_MS - 1);
    expect(sent).toHaveLength(0);
    expect(batcher.pending("m-1")).toEqual([
      { kind: "add", key: "like", taps: 2 },
    ]);
    vi.advanceTimersByTime(1);
    expect(sent).toEqual([
      {
        delta: { kind: "add", key: "like", taps: 2 },
        messageID: "m-1",
        request: {
          client_mutation_id: "id-1",
          operation: "add",
          reaction_key: "like",
          taps: 2,
        },
      },
    ]);
    // In flight: still shown until the server answers.
    expect(batcher.pending("m-1")).toHaveLength(1);
    settles[0]?.();
    await vi.runAllTimersAsync();
    expect(settled).toHaveBeenCalledWith(sent[0], server);
    expect(batcher.pending("m-1")).toEqual([]);
  });

  it("flushes at most 1 s after the first tap while the viewer keeps tapping", () => {
    const { batcher, sent } = setup();
    for (
      let elapsed = 0;
      elapsed < CHAT_REACTION_BATCH_MAX_MS;
      elapsed += 100
    ) {
      batcher.add("m-1", { kind: "add", key: "love", taps: 1 });
      vi.advanceTimersByTime(100);
    }
    expect(sent).toHaveLength(1);
    expect(sent[0]?.request).toMatchObject({ reaction_key: "love", taps: 10 });
  });

  it("keeps one request in flight per message and sends the next after the reply", async () => {
    const { batcher, sent, settles } = setup();
    batcher.add("m-1", { kind: "add", key: "like", taps: 1 });
    vi.advanceTimersByTime(CHAT_REACTION_BATCH_MS);
    batcher.add("m-1", { kind: "add", key: "haha", taps: 1 });
    batcher.add("m-2", { kind: "add", key: "wow", taps: 1 });
    vi.advanceTimersByTime(CHAT_REACTION_BATCH_MS);
    // m-2 is independent; m-1 waits for its first reply.
    expect(
      sent.map((input) => [input.messageID, input.request.operation]),
    ).toEqual([
      ["m-1", "add"],
      ["m-2", "add"],
    ]);
    expect(batcher.pending("m-1")).toEqual([
      { kind: "add", key: "like", taps: 1 },
      { kind: "add", key: "haha", taps: 1 },
    ]);
    settles[0]?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toHaveLength(3);
    expect(sent[2]?.request).toMatchObject({
      client_mutation_id: "id-3",
      reaction_key: "haha",
    });
  });

  it("drops a message's unsent deltas when the server rejects one", async () => {
    const { batcher, errors, failures, sent } = setup();
    batcher.add("m-1", { kind: "add", key: "like", taps: 1 });
    vi.advanceTimersByTime(CHAT_REACTION_BATCH_MS);
    batcher.add("m-1", { kind: "clear" });
    const problem = new Error("message_deleted");
    failures[0]?.(problem);
    await vi.advanceTimersByTimeAsync(0);
    expect(errors).toHaveBeenCalledWith("m-1", problem);
    expect(batcher.pending("m-1")).toEqual([]);
    await vi.runAllTimersAsync();
    expect(sent).toHaveLength(1);
  });

  it("sends unsent taps at once when the thread closes", () => {
    const { batcher, sent } = setup();
    batcher.add("m-1", { kind: "add", key: "sad", taps: 3 });
    batcher.dispose();
    expect(sent.map((input) => input.request)).toEqual([
      {
        client_mutation_id: "id-1",
        operation: "add",
        reaction_key: "sad",
        taps: 3,
      },
    ]);
    batcher.add("m-1", { kind: "add", key: "sad", taps: 1 });
    vi.runAllTimers();
    expect(sent).toHaveLength(1);
  });
});
