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
  submitLavieToolResult,
  issueLavieImageDownload,
  getLavieImageContent,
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
const imageMetadata = {
  image_id: assistant,
  aspect_ratio: "16:9",
  media_type: "image/png",
  width_px: 1536,
  height_px: 1024,
  size_bytes: 22000,
  sha256: "c".repeat(64),
  ai_generated: true,
} as const;
const toolCall = {
  round: 1,
  call_id: "call_1",
  name: "run_python",
  input: { code: "print(42)", purpose: "Tính tổng" },
} as const;
const execution = {
  round: 1,
  call_id: "call_1",
  tool_name: "run_python",
  code: "print(42)",
  purpose: "Tính tổng",
  status: "completed",
  stdout_excerpt: "42",
  stderr_excerpt: "",
  duration_ms: 14,
} as const;
const reference = `\n[[image:${assistant}]]\n`;
const prefix = "Kết quả 😀";
const resultMessage = {
  ...done.data.assistant_message,
  content: prefix + reference,
  tool_executions: [execution],
  generated_images: [
    { ...imageMetadata, message_offset: encoded(prefix).length },
  ],
};
function wire(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

describe("lavie.v1 response reader", () => {
  it("parses client tool and image events with the authenticated terminal reference after multibyte text", async () => {
    const events: LavieStreamEvent[] = [
      { event: "tool.call", data: toolCall },
      {
        event: "image.started",
        data: { image_id: assistant, aspect_ratio: "16:9" },
      },
      { event: "image.completed", data: imageMetadata },
      { ...done, data: { ...done.data, assistant_message: resultMessage } },
    ];
    const chunks = Array.from(encoded(events.map(frame).join("")), (b) =>
      Uint8Array.of(b),
    );
    expect(await collect(readLavieStream(bytes(chunks)))).toEqual(events);
  });
  it.each([
    ["tool.call", { ...toolCall, name: "generate_image" }],
    ["tool.call", { ...toolCall, round: 4 }],
    ["tool.call", { ...toolCall, call_id: "   " }],
    ["tool.call", { ...toolCall, input: { code: "x\u0000y" } }],
    ["tool.call", { ...toolCall, call_id: "x".repeat(129) }],
    ["tool.call", { ...toolCall, input: { code: "" } }],
    ["tool.call", { ...toolCall, input: { code: "đ".repeat(16385) } }],
    [
      "tool.call",
      { ...toolCall, input: { code: "1", purpose: "đ".repeat(257) } },
    ],
    ["tool.call", { ...toolCall, input: { code: "1", untrusted: true } }],
    ["image.started", { image_id: "invalid", aspect_ratio: "1:1" }],
    ["image.started", { image_id: assistant, aspect_ratio: "3:2" }],
    ["image.started", { ...imageMetadata }],
    ["image.completed", { ...imageMetadata, ai_generated: false }],
    ["image.completed", { ...imageMetadata, width_px: 63 }],
    ["image.completed", { ...imageMetadata, height_px: 4097 }],
    ["image.completed", { ...imageMetadata, size_bytes: 10485761 }],
    ["image.completed", { ...imageMetadata, sha256: "g".repeat(64) }],
    ["image.completed", { ...imageMetadata, media_type: "image/svg+xml" }],
    ["image.completed", { ...imageMetadata, object_key: "private" }],
  ])("rejects invalid tool/image frame %s", async (name, data) => {
    await expect(
      collect(readLavieStream(bytes([encoded(wire(String(name), data))]))),
    ).rejects.toThrow("Invalid Lavie event payload");
  });
  it.each([
    { tool_executions: [execution, execution] },
    { tool_executions: [{ ...execution, status: "unknown" }] },
    { tool_executions: [{ ...execution, stderr_excerpt: "đ".repeat(8193) }] },
    { tool_executions: [{ ...execution, duration_ms: 15001 }] },
    { tool_executions: [{ ...execution, full_file: "hidden" }] },
    { generated_images: [{ ...imageMetadata, message_offset: prefix.length }] },
    {
      generated_images: [
        { ...imageMetadata, message_offset: encoded(prefix).length + 1 },
      ],
    },
    {
      generated_images: [
        {
          ...imageMetadata,
          message_offset: encoded(prefix).length,
          storage_version_id: "private",
        },
      ],
    },
    {
      generated_images: [
        {
          ...imageMetadata,
          image_id: tenant,
          message_offset: encoded(prefix).length,
        },
      ],
    },
  ])(
    "rejects invalid stored tool or image projections on SSE and on reload",
    async (overrides) => {
      const badMessage = { ...resultMessage, ...overrides };
      await expect(
        collect(
          readLavieStream(
            bytes([
              encoded(
                wire("run.completed", {
                  ...done.data,
                  assistant_message: badMessage,
                }),
              ),
            ]),
          ),
        ),
      ).rejects.toThrow("Invalid Lavie event payload");
      await expect(
        getLavieThread(tenant, thread, {
          fetch: async () => Response.json({ messages: [badMessage] }),
        }),
      ).rejects.toThrow("Invalid Lavie message projection");
    },
  );
  it("decodes the bounded terminal payload including JSON-expanded tool output", async () => {
    const entries = [1, 2, 3].map((round) => ({
      ...execution,
      round,
      call_id: "call_" + round,
      stdout_excerpt: "\u0001".repeat(65536),
    }));
    const payload = frame({
      ...done,
      data: {
        ...done.data,
        assistant_message: {
          ...done.data.assistant_message,
          tool_executions: entries,
        },
      },
    });
    expect(payload.length).toBeGreaterThan(1024 * 1024);
    expect(
      await collect(readLavieStream(bytes([encoded(payload)]))),
    ).toHaveLength(1);
  });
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
  it("sends tool results with CSRF on the assistant endpoint and surfaces a pending-call conflict", async () => {
    const requests: Request[] = [];
    const result = {
      call_id: "call_1",
      status: "completed",
      stdout: "42",
      stderr: "",
      duration_ms: 9,
    } as const;
    const options = {
      fetch: async (request: Request) => {
        requests.push(request);
        return new Response(null, { status: 204 });
      },
    };
    await submitLavieToolResult(tenant, assistant, result, "csrf", options);
    const req = requests[0]!;
    expect(new URL(req.url).pathname).toBe(
      `/api/v1/tenants/${tenant}/lavie/runs/${assistant}/tool-results`,
    );
    expect(req.headers.get("X-Active-Tenant-ID")).toBe(tenant);
    expect(req.headers.get("X-CSRF-Token")).toBe("csrf");
    expect(req.credentials).toBe("include");
    expect(await req.json()).toEqual(result);
    await expect(
      submitLavieToolResult(tenant, assistant, result, "", options),
    ).rejects.toThrow("CSRF");
    for (const invalid of [
      { duration_ms: -1 },
      { duration_ms: 15001 },
      { stdout: "đ".repeat(32769) },
      { stderr: "đ".repeat(8193) },
      { call_id: "" },
    ]) {
      await expect(
        submitLavieToolResult(
          tenant,
          assistant,
          { ...result, ...invalid },
          "csrf",
          options,
        ),
      ).rejects.toThrow("Invalid Lavie tool result");
    }
    expect(requests).toHaveLength(1);
    await expect(
      submitLavieToolResult(tenant, assistant, result, "csrf", {
        fetch: async () =>
          Response.json({ status: 409, title: "Not waiting" }, { status: 409 }),
      }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it.each(["inline", "attachment"] as const)(
    "issues a %s image capability and reads the signed inline URL",
    async (disposition) => {
      const baseUrl = "https://tutorhub.example/api";
      const path = `/api/v1/tenants/${tenant}/lavie/images/${assistant}`;
      const capability = {
        method: "GET",
        url: `${path}/content?cap=abc&disposition=${disposition}`,
        expires_at: "2026-12-03T10:00:00Z",
      } as const;
      const requests: Request[] = [];
      const options = {
        baseUrl,
        fetch: async (req: Request) => {
          requests.push(req);
          if (new URL(req.url).pathname.endsWith("/download-capability"))
            return Response.json(capability);
          return new Response(Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), {
            headers: { "Content-Type": "image/png" },
          });
        },
      };
      expect(
        await issueLavieImageDownload(tenant, assistant, disposition, options),
      ).toEqual(capability);
      const blob = await getLavieImageContent(
        tenant,
        assistant,
        capability,
        options,
      );
      expect(blob.type).toBe("image/png");
      expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual([
        137, 80, 78, 71, 13, 10, 26, 10,
      ]);
      const [issuance, read] = requests as [Request, Request];
      expect(new URL(issuance.url).pathname).toBe(
        path + "/download-capability",
      );
      expect(new URL(issuance.url).searchParams.get("disposition")).toBe(
        disposition,
      );
      expect(new URL(read.url).pathname + new URL(read.url).search).toBe(
        capability.url,
      );
      for (const req of requests) {
        expect(req.credentials).toBe("include");
        expect(req.headers.get("X-Active-Tenant-ID")).toBe(tenant);
      }
    },
  );
  it("keeps B2 image requests credential-free, enforces a bounded PNG and rejects confused inline capabilities", async () => {
    const baseUrl = "https://tutorhub.example/api";
    const cap = {
      method: "GET",
      url: "https://bucket.example/object.png?versionId=pin&sig=signed",
      expires_at: "2026-12-03T10:00:00Z",
    } as const;
    const fetch = vi.fn(async (req: Request) => {
      expect(req.url).toBe(cap.url);
      expect(req.credentials).toBe("omit");
      expect(req.headers.has("X-Active-Tenant-ID")).toBe(false);
      expect(req.redirect).toBe("error");
      return new Response("bad", { headers: { "Content-Type": "text/html" } });
    });
    await expect(
      getLavieImageContent(tenant, assistant, cap, { baseUrl, fetch }),
    ).rejects.toThrow("Invalid generated image content");
    for (const url of [
      "http://bucket.example/a",
      "/api/v1/other?cap=signed",
      `/api/v1/tenants/${tenant}/lavie/images/${assistant}/content`,
    ]) {
      await expect(
        getLavieImageContent(
          tenant,
          assistant,
          { ...cap, url },
          { baseUrl, fetch },
        ),
      ).rejects.toThrow();
    }
    expect(fetch).toHaveBeenCalledTimes(1);
    await expect(
      getLavieImageContent(tenant, assistant, cap, {
        baseUrl,
        fetch: async () =>
          new Response("not PNG", { headers: { "Content-Type": "image/png" } }),
      }),
    ).rejects.toThrow("Invalid generated image content");
    const tooLarge = new Uint8Array(10485761);
    await expect(
      getLavieImageContent(tenant, assistant, cap, {
        baseUrl,
        fetch: async () =>
          new Response(tooLarge, { headers: { "Content-Type": "image/png" } }),
      }),
    ).rejects.toThrow("size limit");
    await expect(
      issueLavieImageDownload(tenant, assistant, "inline", {
        baseUrl,
        fetch: async () => Response.json({ ...cap, expires_at: "bad" }),
      }),
    ).rejects.toThrow("Invalid generated image capability");
  });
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
            client_tools: ["run_python"],
            image_generation: { aspect_ratio: "1:1" },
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
    expect(await requests[5]!.json()).toMatchObject({
      client_tools: ["run_python"],
      image_generation: { aspect_ratio: "1:1" },
    });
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
