import { describe, expect, it, vi } from "vitest";
import {
  APIRequestError,
  cancelLavieRun,
  getLavieThread,
  getLavieUsage,
  hideLavieThread,
  listLavieThreads,
  readLavieStream,
  selectLavieBranch,
  setLavieFeedback,
  startLavieRun,
  updateLavieThread,
  type LavieMessage,
  type LavieStreamEvent,
} from "./index";

const tenant = "00000000-0000-4000-8000-000000000001";
const thread = "00000000-0000-4000-8000-000000000002";
const assistant = "00000000-0000-4000-8000-000000000003";
const user: LavieMessage = {
  id: tenant,
  parent_message_id: null,
  role: "user",
  status: "complete",
  mode: "tutor",
  content: "Hỏi",
  model_alias: "fast",
  created_at: "2026-12-02T00:00:00Z",
  sibling_ids: [],
};
const done: LavieStreamEvent = {
  event: "run.completed",
  data: {
    status: "complete",
    finish_reason: "stop",
    usage: {
      input_tokens: 1,
      cached_input_tokens: 0,
      output_tokens: 2,
      reasoning_tokens: 0,
      cost_micros_usd: 3,
    },
    assistant_message: {
      ...user,
      id: assistant,
      parent_message_id: user.id,
      role: "assistant",
      content: "Lời giải 🧮",
    },
  },
};
const fail: LavieStreamEvent = {
  event: "run.error",
  data: {
    type: "about:blank",
    title: "Unavailable",
    code: "lavie_unavailable",
    retryable: true,
    retry_after_s: 5,
  },
};
function frame(e: LavieStreamEvent) {
  return `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`;
}
function bytes(parts: Uint8Array[]) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const p of parts) controller.enqueue(p);
      controller.close();
    },
  });
}
function encoded(value: string) {
  return new TextEncoder().encode(value);
}
async function collect(events: AsyncIterable<LavieStreamEvent>) {
  const result: LavieStreamEvent[] = [];
  for await (const event of events) result.push(event);
  return result;
}
describe("lavie.v1 response reader", () => {
  const artifact = {
    artifact_id: assistant,
    key: "plot",
    type: "svg",
    title: "Đồ thị",
    version: 1,
  } as const;
  const completedArtifact = {
    artifact_id: assistant,
    key: "plot",
    version: 1,
    bytes: 6,
    sha256: "a".repeat(64),
    valid: true,
  };
  const summary = {
    ...artifact,
    ...completedArtifact,
    message_id: assistant,
    created_at: user.created_at,
  };
  const attachment = {
    id: assistant,
    kind: "image",
    display_name: "image.png",
    media_type: "image/png",
    size_bytes: 1024,
    width_px: 32,
    height_px: 32,
    status: "attached",
    version: 2,
  } as const;
  const quote = {
    conversation_id: thread,
    message_id: tenant,
    kind: "code",
    excerpt: "const sum = 1 + 2",
  } as const;
  const started = (extra: Record<string, unknown>) =>
    `event: run.started\ndata: ${JSON.stringify({ run_id: assistant, thread_id: thread, thread_created: false, assistant_message_id: assistant, mode: "tutor", model_alias: "fast", user_message: { ...user, ...extra } })}\n\n`;
  it("accepts verified attachment metadata and the quote snapshot on a started run", async () => {
    const data = { attachments: [attachment], quote };
    const events = await collect(
      readLavieStream(bytes([encoded(started(data) + frame(done))])),
    );
    expect(events[0]).toMatchObject({ data: { user_message: data } });
  });
  it.each([
    { attachments: [{ ...attachment, width_px: 4097 }] },
    { citations: null },
    { citations: [{ file_id: "bad", display_name: "PDF", page: 1 }] },
    { citations: [{ file_id: thread, display_name: "PDF", page: 301 }] },
    {
      citations: [
        { file_id: thread, display_name: "PDF", page: 1, message_offset: -1 },
      ],
    },
    {
      citations: [
        { file_id: thread, display_name: "PDF", page: 1, object_key: "hidden" },
      ],
    },
    { attachments: [{ ...attachment, size_bytes: 10485761 }] },
    { attachments: [{ ...attachment, object_key: "private" }] },
    { attachments: [{ ...attachment, version: null }] },
    { attachments: [{ ...attachment, kind: "video" }] },
    { attachments: null },
    { quote: null },
    { quote: { ...quote, kind: "file" } },
    { quote: { ...quote, message_id: "invalid" } },
    { quote: { ...quote, excerpt: "đ".repeat(8193) } },
    { artifacts: [{ ...summary, content: "must be omitted" }] },
    { artifacts: [summary, summary, summary, summary, summary] },
    { artifacts: [{ ...summary, message_id: "invalid" }] },
    { artifacts: [{ ...summary, message_offset: -1 }] },
    { artifacts: [{ ...summary, message_offset: 65536 }] },
    { artifacts: [{ ...summary, message_offset: 0.5 }] },
    { artifacts: [{ ...summary, created_at: "invalid" }] },
  ])(
    "rejects invalid nested attachment and quote projections",
    async (data) => {
      await expect(
        collect(readLavieStream(bytes([encoded(started(data) + frame(done))]))),
      ).rejects.toThrow("Invalid Lavie event payload");
      const invalid = JSON.stringify({
        ...done.data,
        assistant_message: { ...done.data.assistant_message, ...data },
      });
      await expect(
        collect(
          readLavieStream(
            bytes([encoded(`event: run.completed\ndata: ${invalid}\n\n`)]),
          ),
        ),
      ).rejects.toThrow("Invalid Lavie event payload");
    },
  );
  it("accepts page citations on the completed assistant message", async () => {
    const citations = [
      {
        file_id: thread,
        display_name: "Bài đọc.pdf",
        page: 2,
        message_offset: 5,
      },
    ];
    const cited = {
      ...done,
      data: {
        ...done.data,
        assistant_message: {
          ...done.data.assistant_message,
          content: `Để[[cite:${thread}#p2]]`,
          citations,
        },
      },
    };
    expect(
      await collect(readLavieStream(bytes([encoded(frame(cited))]))),
    ).toEqual([cited]);
    const { assistant_message } = cited.data;
    const malformed = [
      { ...assistant_message, role: "user" },
      { ...assistant_message, status: "blocked" },
      { ...assistant_message, content: `Để[[cite:${assistant}#p2]]` },
      { ...assistant_message, content: `Để[[cite:${thread}#p3]]` },
      {
        ...assistant_message,
        citations: [{ ...citations[0], message_offset: 2 }],
      },
    ];
    for (const invalid of malformed) {
      const payload = JSON.stringify({
        ...cited.data,
        assistant_message: invalid,
        status: invalid.status,
      });
      await expect(
        collect(
          readLavieStream(
            bytes([encoded(`event: run.completed\ndata: ${payload}\n\n`)]),
          ),
        ),
      ).rejects.toThrow("Invalid Lavie event payload");
    }
    await expect(
      collect(
        readLavieStream(
          bytes([
            encoded(
              started({
                citations: [{ file_id: thread, display_name: "PDF", page: 2 }],
              }) + frame(done),
            ),
          ]),
        ),
      ),
    ).rejects.toThrow("Invalid Lavie event payload");
  });
  it("decodes every event across single-byte UTF-8, CRLF and heartbeat boundaries", async () => {
    const events: LavieStreamEvent[] = [
      {
        event: "run.started",
        data: {
          run_id: assistant,
          assistant_message_id: assistant,
          thread_id: thread,
          thread_created: true,
          user_message: user,
          mode: "tutor",
          model_alias: "fast",
        },
      },
      {
        event: "reasoning.status",
        data: { state: "thinking", elapsed_ms: 12, summary_delta: "Đang xét" },
      },
      { event: "text.delta", data: { seq: 1, text: "Lời giải 🧮" } },
      { event: "artifact.started", data: artifact },
      {
        event: "artifact.delta",
        data: { artifact_id: assistant, seq: 0, text: "<svg/>" },
      },
      { event: "artifact.completed", data: completedArtifact },
      { event: "reasoning.status", data: { state: "done", elapsed_ms: 93 } },
      {
        event: "thread.updated",
        data: { thread_id: thread, title: "Cộng hai số" },
      },
      {
        ...done,
        data: {
          ...done.data,
          assistant_message: {
            ...done.data.assistant_message,
            artifacts: [summary],
          },
        },
      },
    ];
    const payload = (
      "\uFEFF: ka\n\n" + events.map(frame).join(": ka\n\n")
    ).replaceAll("\n", "\r\n");
    expect(
      await collect(
        readLavieStream(
          bytes(Array.from(encoded(payload), (b) => Uint8Array.of(b))),
        ),
      ),
    ).toEqual(events);
  });
  it.each([0, 65535])(
    "preserves the optional byte offset %i on version summaries",
    async (message_offset) => {
      const terminal = {
        ...done,
        data: {
          ...done.data,
          assistant_message: {
            ...done.data.assistant_message,
            artifacts: [{ ...summary, message_offset }],
          },
        },
      };
      expect(
        await collect(readLavieStream(bytes([encoded(frame(terminal))]))),
      ).toEqual([terminal]);
    },
  );
  it("skips future event names and ignores SSE fields, joins data lines and recognizes CR-only streams", async () => {
    const payload =
      'id: 9\revent: future\rdata: extension\r\rretry: 1000\revent: text.delta\rdata: {"seq":1,\rdata: "text":"α"}\r\r' +
      frame(fail).replaceAll("\n", "\r");
    expect(await collect(readLavieStream(bytes([encoded(payload)])))).toEqual([
      { event: "text.delta", data: { seq: 1, text: "α" } },
      fail,
    ]);
  });
  it.each([
    ["artifact.started", { ...artifact, title: "Title\nInjected" }],
    ["artifact.started", { ...artifact, title: "x".repeat(121) }],
    ["artifact.started", { ...artifact, key: "Bad-Key" }],
    ["artifact.started", { ...artifact, message_offset: 0 }],
    ["artifact.completed", { ...completedArtifact, message_offset: 0 }],
    ["artifact.started", { ...artifact, type: "shell" }],
    ["artifact.started", { ...artifact, type: "code" }],
    ["artifact.started", { ...artifact, language: "js<script>" }],
    ["artifact.delta", { artifact_id: assistant, seq: -1, text: "PRIVATE" }],
    ["artifact.delta", { artifact_id: "bad", seq: 0, text: "PRIVATE" }],
    ["artifact.completed", { ...completedArtifact, bytes: 262145 }],
    ["artifact.completed", { ...completedArtifact, sha256: "invalid" }],
    ["artifact.completed", { ...completedArtifact, valid: null }],
  ])("rejects malformed %s payloads", async (name, data) => {
    const input = "event: " + name + "\ndata: " + JSON.stringify(data) + "\n\n";
    await expect(
      collect(readLavieStream(bytes([encoded(input)]))),
    ).rejects.toThrow("Invalid Lavie event payload");
  });
  it.each([
    "",
    ": ka\n\n",
    frame({ event: "text.delta", data: { seq: 1, text: "a" } }),
    frame(done).trimEnd(),
  ])("rejects abnormal EOF", async (payload) => {
    await expect(
      collect(readLavieStream(bytes([encoded(payload)]))),
    ).rejects.toThrow("before a terminal event");
  });
  it.each([
    ["event: text.delta\ndata: {PRIVATE\n\n", "Invalid Lavie event JSON"],
    [
      'event: text.delta\ndata: {"seq":-1,"text":"PRIVATE"}\n\n',
      "Invalid Lavie event payload",
    ],
    ["event: run.completed\ndata: {}\n\n", "Invalid Lavie event payload"],
  ])(
    "rejects invalid known frames without leaking content",
    async (payload, diagnostic) => {
      await expect(
        collect(readLavieStream(bytes([encoded(payload)]))),
      ).rejects.toThrow(diagnostic);
    },
  );
  it("bounds incomplete frames and rejects broken UTF-8", async () => {
    await expect(
      collect(readLavieStream(bytes([encoded("a".repeat(1024 * 1024 + 1))]))),
    ).rejects.toThrow("size limit");
    await expect(
      collect(readLavieStream(bytes([Uint8Array.of(0xe2)]))),
    ).rejects.toThrow();
  });
  it("cancels the reader when the consumer stops or a terminal event arrives", async () => {
    for (const event of [
      { event: "text.delta", data: { seq: 2, text: "test" } } as const,
      fail,
    ]) {
      const cancel = vi.fn();
      const stream = new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(encoded(frame(event)));
        },
        cancel,
      });
      for await (const value of readLavieStream(stream)) {
        expect(value).toEqual(event);
        if (value.event === "text.delta") break;
      }
      expect(cancel).toHaveBeenCalledOnce();
      expect(stream.locked).toBe(false);
    }
  });
});

describe("Lavie HTTP client", () => {
  it("asserts tenant on reads, CSRF on writes and preserves JSON and CAS headers", async () => {
    const requests: Request[] = [];
    const options = {
      baseUrl: "https://tutorhub.example/api",
      fetch: async (request: Request) => {
        requests.push(request);
        const url = new URL(request.url);
        if (url.pathname.endsWith("/runs"))
          return new Response(frame(done), {
            headers: { "Content-Type": "text/event-stream; charset=utf-8" },
          });
        if (
          request.method === "DELETE" ||
          request.method === "PUT" ||
          url.pathname.endsWith("/cancel")
        )
          return new Response(null, { status: 204 });
        return Response.json({});
      },
    };
    await listLavieThreads(tenant, { q: "%_học", limit: 17 }, options);
    await getLavieThread(tenant, thread, options);
    await updateLavieThread(
      tenant,
      thread,
      { pinned: true },
      3,
      "csrf",
      options,
    );
    await hideLavieThread(tenant, thread, "csrf", options);
    await selectLavieBranch(tenant, thread, user.id, "csrf", options);
    expect(
      await collect(
        await startLavieRun(
          tenant,
          {
            action: "send",
            idempotency_key: assistant,
            mode: "tutor",
            text: "test",
          },
          "csrf",
          options,
        ),
      ),
    ).toEqual([done]);
    await cancelLavieRun(tenant, assistant, "csrf", options);
    await setLavieFeedback(
      tenant,
      assistant,
      { rating: null },
      "csrf",
      options,
    );
    await getLavieUsage(tenant, options);
    expect(requests).toHaveLength(9);
    for (const req of requests) {
      expect(req.credentials).toBe("include");
      expect(req.headers.get("X-Active-Tenant-ID")).toBe(tenant);
      expect(req.headers.get("X-CSRF-Token")).toBe(
        req.method === "GET" ? null : "csrf",
      );
      expect(new URL(req.url).pathname).toContain(
        `/api/v1/tenants/${tenant}/lavie/`,
      );
    }
    expect(new URL(requests[0]!.url).searchParams.get("q")).toBe("%_học");
    expect(requests[2]!.headers.get("If-Match")).toBe('"3"');
    expect(await requests[4]!.json()).toEqual({ message_id: user.id });
    expect(await requests[7]!.json()).toEqual({ rating: null });
    expect(requests[5]!.headers.get("Accept")).toBe("text/event-stream");
  });
  it("returns HTTP Problem Details before stream open, including retry delay", async () => {
    const problem = {
      type: "about:blank",
      title: "Quota exceeded",
      status: 429,
      code: "quota_exceeded",
    };
    const fetch = vi.fn().mockResolvedValue(
      Response.json(problem, {
        status: 429,
        headers: { "Retry-After": "60" },
      }),
    );
    const task = startLavieRun(
      tenant,
      {
        action: "send",
        idempotency_key: assistant,
        mode: "tutor",
        text: "demo",
      },
      "csrf",
      { fetch },
    );
    await expect(task).rejects.toBeInstanceOf(APIRequestError);
    await expect(task).rejects.toMatchObject({
      status: 429,
      problem,
      retryAfterSeconds: 60,
    });
    await expect(
      startLavieRun(
        tenant,
        {
          action: "send",
          idempotency_key: assistant,
          mode: "tutor",
          text: "demo",
        },
        "csrf",
        { fetch: async () => Response.json({}) },
      ),
    ).rejects.toThrow("Expected a Lavie event stream");
  });
});
