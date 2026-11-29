import { useQueryClient } from "@tanstack/react-query";
import type {
  MessageReactionMutationRequest,
  MessageReactionsSummary,
} from "@tutorhub/api-client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  applyCachedMessageReactions,
  conversationQueryKeys,
  useMutateConversationMessageReactions,
} from "../../app/conversations";
import {
  queueChatReactionDelta,
  type ChatReactionDelta,
} from "./chatReactions";

/**
 * MSG-SYNC-02 (ADR-0048 v2 §3): Zalo tap batching. Taps show at once (the
 * pending deltas are layered over the server projection when rendering),
 * are sent 300 ms after the last tap — or 1 s after the first one while the
 * viewer keeps tapping — with at most one request in flight per message,
 * and each request keeps one client_mutation_id across retries. A request
 * that finally fails drops that message's unsent deltas, so the bubble
 * falls back to the server's reactions.
 */
export const CHAT_REACTION_BATCH_MS = 300;
export const CHAT_REACTION_BATCH_MAX_MS = 1_000;

export interface ChatReactionSendInput {
  readonly delta: ChatReactionDelta;
  readonly messageID: string;
  readonly request: MessageReactionMutationRequest;
}

export interface ChatReactionBatcherOptions {
  createID?: () => string;
  now?: () => number;
  /** A message's pending deltas changed (re-render). */
  onChange?: () => void;
  /** The server rejected a delta after retries; unsent deltas were dropped. */
  onError?: (messageID: string, error: unknown) => void;
  /** The server confirmed a delta. */
  onSettled?: (
    input: ChatReactionSendInput,
    summary: MessageReactionsSummary,
  ) => void;
  send: (input: ChatReactionSendInput) => Promise<MessageReactionsSummary>;
}

interface Flight {
  readonly delta: ChatReactionDelta;
  readonly id: string;
}

interface MessageQueue {
  firstQueuedAt: number | null;
  inflight: Flight | null;
  queued: ChatReactionDelta[];
  timer: ReturnType<typeof setTimeout> | null;
}

const none: readonly ChatReactionDelta[] = Object.freeze([]);

function requestFor(id: string, delta: ChatReactionDelta) {
  return delta.kind === "add"
    ? ({
        client_mutation_id: id,
        operation: "add",
        reaction_key: delta.key,
        taps: delta.taps,
      } satisfies MessageReactionMutationRequest)
    : ({
        client_mutation_id: id,
        operation: "clear",
      } satisfies MessageReactionMutationRequest);
}

export class ChatReactionBatcher {
  private readonly queues = new Map<string, MessageQueue>();
  private readonly snapshots = new Map<string, readonly ChatReactionDelta[]>();
  private disposed = false;

  constructor(private readonly options: ChatReactionBatcherOptions) {}

  /** Unconfirmed deltas of a message, in order (stable between changes). */
  pending(messageID: string): readonly ChatReactionDelta[] {
    return this.snapshots.get(messageID) ?? none;
  }

  add(messageID: string, delta: ChatReactionDelta) {
    if (this.disposed) return;
    const queue = this.queue(messageID);
    queue.queued = queueChatReactionDelta(queue.queued, delta);
    const now = this.now();
    queue.firstQueuedAt ??= now;
    this.schedule(messageID, queue, now);
    this.changed(messageID);
  }

  /** Stops timers; deltas not sent yet are sent at once, best effort. */
  dispose() {
    if (this.disposed) return;
    for (const [messageID, queue] of this.queues) {
      if (queue.timer !== null) clearTimeout(queue.timer);
      queue.timer = null;
      if (!queue.inflight) this.flush(messageID);
    }
    this.disposed = true;
  }

  private now() {
    return this.options.now?.() ?? Date.now();
  }

  private queue(messageID: string): MessageQueue {
    let queue = this.queues.get(messageID);
    if (!queue) {
      queue = { firstQueuedAt: null, inflight: null, queued: [], timer: null };
      this.queues.set(messageID, queue);
    }
    return queue;
  }

  private schedule(messageID: string, queue: MessageQueue, now: number) {
    if (queue.timer !== null) clearTimeout(queue.timer);
    const deadline = (queue.firstQueuedAt ?? now) + CHAT_REACTION_BATCH_MAX_MS;
    const delay = Math.max(0, Math.min(CHAT_REACTION_BATCH_MS, deadline - now));
    queue.timer = setTimeout(() => {
      queue.timer = null;
      // One request in flight per message: the reply sends the next one.
      if (!queue.inflight) this.flush(messageID);
    }, delay);
  }

  private flush(messageID: string) {
    const queue = this.queues.get(messageID);
    if (!queue || queue.inflight) return;
    const delta = queue.queued.shift();
    if (!delta) {
      queue.firstQueuedAt = null;
      return;
    }
    if (queue.queued.length === 0) queue.firstQueuedAt = null;
    const id = this.options.createID?.() ?? crypto.randomUUID();
    const flight: Flight = { delta, id };
    queue.inflight = flight;
    const input: ChatReactionSendInput = {
      delta,
      messageID,
      request: requestFor(id, delta),
    };
    void this.options.send(input).then(
      (summary) => {
        queue.inflight = null;
        this.options.onSettled?.(input, summary);
        this.changed(messageID);
        this.continue(messageID, queue);
      },
      (error: unknown) => {
        queue.inflight = null;
        queue.queued = [];
        queue.firstQueuedAt = null;
        if (queue.timer !== null) clearTimeout(queue.timer);
        queue.timer = null;
        this.changed(messageID);
        if (!this.disposed) this.options.onError?.(messageID, error);
      },
    );
    this.changed(messageID);
  }

  private continue(messageID: string, queue: MessageQueue) {
    if (queue.queued.length === 0) {
      if (queue.timer === null) this.queues.delete(messageID);
      return;
    }
    // Newer taps still inside their batching window wait for their timer;
    // anything already due goes out now.
    if (queue.timer === null || this.disposed) this.flush(messageID);
  }

  private changed(messageID: string) {
    const queue = this.queues.get(messageID);
    const deltas = queue
      ? [...(queue.inflight ? [queue.inflight.delta] : []), ...queue.queued]
      : [];
    if (deltas.length === 0) this.snapshots.delete(messageID);
    else this.snapshots.set(messageID, Object.freeze(deltas));
    if (!this.disposed) this.options.onChange?.();
  }
}

/**
 * The open thread's reaction batcher. Confirmed summaries are written into
 * the cached pages and context windows; an open "who reacted" sheet of that
 * message is refreshed.
 */
export function useChatReactionSync(
  tenantID: string | undefined,
  conversationID: string | undefined,
  callbacks: {
    onCapped?: (messageID: string) => void;
    onError?: (messageID: string, error: unknown) => void;
  } = {},
) {
  const queryClient = useQueryClient();
  const mutation = useMutateConversationMessageReactions(
    tenantID,
    conversationID,
  );
  const send = useRef(mutation.mutateAsync);
  const latest = useRef(callbacks);
  useLayoutEffect(() => {
    send.current = mutation.mutateAsync;
    latest.current = callbacks;
  });
  const version = useRef(0);
  const listeners = useRef(new Set<() => void>());
  const batcher = useRef<ChatReactionBatcher | null>(null);

  useEffect(() => {
    if (!tenantID || !conversationID) return undefined;
    const current = new ChatReactionBatcher({
      onChange: () => {
        version.current += 1;
        for (const listener of [...listeners.current]) listener();
      },
      onError: (messageID, error) => latest.current.onError?.(messageID, error),
      onSettled: (input, summary) => {
        applyCachedMessageReactions(
          queryClient,
          tenantID,
          conversationID,
          input.messageID,
          summary,
        );
        void queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.messageReactions(
            tenantID,
            conversationID,
            input.messageID,
          ),
        });
        if (
          input.delta.kind === "add" &&
          summary.applied_taps !== undefined &&
          summary.applied_taps < input.delta.taps
        ) {
          latest.current.onCapped?.(input.messageID);
        }
      },
      send: (input) =>
        send.current({ messageID: input.messageID, request: input.request }),
    });
    batcher.current = current;
    version.current += 1;
    for (const listener of [...listeners.current]) listener();
    return () => {
      current.dispose();
      if (batcher.current === current) batcher.current = null;
    };
  }, [conversationID, queryClient, tenantID]);

  const subscribe = useCallback((listener: () => void) => {
    listeners.current.add(listener);
    return () => listeners.current.delete(listener);
  }, []);
  useSyncExternalStore(
    subscribe,
    () => version.current,
    () => version.current,
  );

  const pending = useCallback(
    (messageID: string) => batcher.current?.pending(messageID) ?? none,
    // `version` changes re-render the caller; the batcher is read live.
    [],
  );
  const add = useCallback((messageID: string, delta: ChatReactionDelta) => {
    batcher.current?.add(messageID, delta);
  }, []);
  return { add, pending };
}
