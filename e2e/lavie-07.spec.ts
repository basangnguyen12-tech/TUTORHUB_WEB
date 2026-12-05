import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

// LAVIE-07B: read-only skills, follow-up chips, confirmed class actions,
// the learning memory and the mistake notebook on the real Messages page
// (Vite dev server), against a deterministic fixture Core API that follows
// the LAVIE-07A contract. The run stream is served in the page; every
// decision, memory and notebook write goes through the fixture with its
// CSRF token and `If-Match` version. No provider, storage or shared
// infrastructure is touched.
const origin = "http://127.0.0.1:5173";
const tenantID = randomUUID();
const userID = randomUUID();
const staffClassID = randomUUID();
const studentClassID = randomUUID();
const fakeProposalID = randomUUID();
const now = () => new Date().toISOString();
const DAY = 86_400_000;

const SCHEDULE_REPLY =
  "Tuần này bạn có 2 buổi: Toán 10A (thứ Ba) và Ôn tập Phân số (thứ Năm).";
const SUGGESTIONS = [
  "Buổi nào gần nhất?",
  "Cần chuẩn bị gì cho buổi thứ Ba?",
  "Có bình chọn nào đang mở không?",
];
const ANNOUNCEMENT_BEFORE = "Mình soạn sẵn thông báo cho lớp Toán 10A ✏️:";
const ANNOUNCEMENT_AFTER = `Ví dụ minh họa [[action:${fakeProposalID}]] chỉ là văn bản.`;
const SESSION_BEFORE = "Đề xuất buổi học bù cho lớp Ôn tập Phân số 📅:";
const MISTAKE_REPLY =
  "Chưa đúng rồi: không cộng thẳng tử với tử, mẫu với mẫu. Hãy quy đồng mẫu số trước nhé.";
const PRACTICE_REPLY =
  "Bài tương tự: Tính 1/3 + 1/4. Bạn thử quy đồng mẫu số trước nhé!";

type Mode = "tutor" | "solve" | "deep";
type Subject = "math" | "general";

interface StoredMessage {
  id: string;
  parent_message_id: string | null;
  role: "user" | "assistant";
  status: "complete" | "streaming";
  mode: Mode;
  model_alias: "standard";
  content: string;
  created_at: string;
  extras: Record<string, unknown>;
  proposalIDs: string[];
}

interface StoredThread {
  id: string;
  client_thread_id: string;
  title: string;
  mode: Mode;
  current_leaf_message_id: string | null;
  last_message_at: string;
  created_at: string;
  version: number;
  messages: StoredMessage[];
}

interface Proposal {
  id: string;
  kind: "class_announcement" | "class_poll" | "class_session";
  target_class_id: string;
  message_offset: number;
  payload: Record<string, unknown>;
  status: "pending" | "confirmed" | "dismissed";
  version: number;
  decided_at?: string;
  result_resource_id?: string;
}

interface Memory {
  id: string;
  subject: Subject;
  content: string;
  enabled: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

interface Mistake {
  id: string;
  subject: Subject;
  topic: string;
  prompt_summary: string;
  mistake_summary: string;
  correction_hint: string;
  source_thread_id?: string;
  source_message_id?: string;
  mastery_level: number;
  review_count: number;
  last_reviewed_at?: string;
  next_review_at: string;
  archived: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

interface Frame {
  event: string;
  data: unknown;
  delay: number;
}

interface RunPlan {
  status: number;
  problem?: unknown;
  assistantID?: string;
  frames?: Frame[];
}

interface RecordedCall {
  method: string;
  path: string;
  query: string;
  body: unknown;
  ifMatch?: string;
}

function problemBody(status: number, code: string) {
  return { type: "about:blank", title: code, status, code, detail: code };
}

function utf8Length(text: string) {
  return Buffer.byteLength(text, "utf8");
}

/** `YYYY-MM-DD` in Asia/Ho_Chi_Minh, `days` from today. */
function hcmDay(days: number) {
  return new Date(Date.now() + 7 * 3_600_000 + days * DAY)
    .toISOString()
    .slice(0, 10);
}

class Lavie07Fixture {
  threads = new Map<string, StoredThread>();
  proposals = new Map<string, Proposal>();
  calls: RecordedCall[] = [];
  runs: Record<string, unknown>[] = [];
  pending = new Map<
    string,
    { content: string; extras: Record<string, unknown>; proposalIDs: string[] }
  >();
  memory = { enabled: false, version: 1, items: [] as Memory[] };
  mistakes: Mistake[] = [];

  constructor() {
    // One entry already due (two days old), so the 📓 badge shows 1.
    this.mistakes.push(
      this.mistake({
        next_review_at: new Date(Date.now() - 2 * DAY).toISOString(),
        topic: "Rút gọn phân số",
      }),
    );
  }

  mistake(partial: Partial<Mistake>): Mistake {
    return {
      id: randomUUID(),
      subject: "math",
      topic: "Quy đồng mẫu số",
      prompt_summary: "Tính 1/2 + 1/3.",
      mistake_summary: "Cộng thẳng tử với tử, mẫu với mẫu.",
      correction_hint: "Quy đồng mẫu số rồi mới cộng các tử số.",
      mastery_level: 0,
      review_count: 0,
      next_review_at: new Date(Date.now() + DAY).toISOString(),
      archived: false,
      version: 1,
      created_at: now(),
      updated_at: now(),
      ...partial,
    };
  }

  dueCount() {
    const midnight = Date.parse(`${hcmDay(1)}T00:00:00+07:00`);
    return this.mistakes.filter(
      (item) => !item.archived && Date.parse(item.next_review_at) < midnight,
    ).length;
  }

  usage() {
    return {
      runs: { used: 1, limit: 50 },
      deep_runs: { used: 0, limit: 5 },
      voice_seconds: { used: 0, limit: 600 },
      images_out: { used: 0, limit: 5 },
      reset_at: new Date(Date.now() + 3 * 3_600_000).toISOString(),
    };
  }

  classes() {
    const policy = {
      allow_full_solutions: true,
      exam_lock_mode: "off",
      exam_lock_until: null,
      version: 1,
    };
    return [
      {
        class_id: staffClassID,
        class_title: "Toán 10A",
        class_code: "TOAN10A",
        role: "staff",
        policy,
      },
      {
        class_id: studentClassID,
        class_title: "Ôn tập Phân số",
        class_code: "ONTAP7",
        role: "student",
        policy,
      },
    ];
  }

  project(thread: StoredThread, message: StoredMessage) {
    const { extras, proposalIDs, ...rest } = message;
    const proposals = proposalIDs
      .map((id) => this.proposals.get(id))
      .filter((item): item is Proposal => item !== undefined);
    return {
      ...rest,
      feedback_rating: null,
      feedback_reason: null,
      reasoning_summary: null,
      sibling_ids: thread.messages
        .filter((item) => item.parent_message_id === message.parent_message_id)
        .map((item) => item.id),
      ...extras,
      ...(proposals.length > 0 ? { action_proposals: proposals } : {}),
    };
  }

  threadView(thread: StoredThread) {
    return {
      id: thread.id,
      title: thread.title,
      title_source: "auto",
      default_mode: thread.mode,
      pinned_at: null,
      current_leaf_message_id: thread.current_leaf_message_id,
      last_message_at: thread.last_message_at,
      created_at: thread.created_at,
      updated_at: thread.last_message_at,
      version: thread.version,
    };
  }

  detail(thread: StoredThread) {
    const chain: StoredMessage[] = [];
    let current = thread.messages.find(
      (item) => item.id === thread.current_leaf_message_id,
    );
    while (current) {
      chain.unshift(current);
      const parent = current.parent_message_id;
      current = thread.messages.find((item) => item.id === parent);
    }
    return {
      thread: this.threadView(thread),
      messages: chain.map((item) => this.project(thread, item)),
    };
  }

  message(
    partial: Pick<
      StoredMessage,
      "role" | "content" | "parent_message_id" | "mode"
    > &
      Partial<StoredMessage>,
  ): StoredMessage {
    return {
      id: randomUUID(),
      status: "complete",
      model_alias: "standard",
      created_at: now(),
      extras: {},
      proposalIDs: [],
      ...partial,
    };
  }

  run(body: Record<string, unknown>): RunPlan {
    this.runs.push(body);
    const mode = (["tutor", "solve", "deep"] as const).find(
      (item) => item === body.mode,
    );
    if (!mode)
      return { status: 422, problem: problemBody(422, "validation_error") };
    let thread: StoredThread | undefined;
    let created = false;
    if (typeof body.thread_id === "string") {
      thread = this.threads.get(body.thread_id);
    } else if (typeof body.client_thread_id === "string") {
      thread = [...this.threads.values()].find(
        (item) => item.client_thread_id === body.client_thread_id,
      );
      if (!thread) {
        created = true;
        thread = {
          id: randomUUID(),
          client_thread_id: body.client_thread_id,
          title: "Học cùng Lavie",
          mode,
          current_leaf_message_id: null,
          last_message_at: now(),
          created_at: now(),
          version: 1,
          messages: [],
        };
        this.threads.set(thread.id, thread);
      }
    }
    if (!thread) return { status: 404, problem: problemBody(404, "not_found") };

    const user = this.message({
      role: "user",
      content: String(body.text ?? ""),
      parent_message_id: thread.current_leaf_message_id,
      mode,
    });
    thread.messages.push(user);
    const assistant = this.message({
      role: "assistant",
      content: "",
      parent_message_id: user.id,
      status: "streaming",
      mode,
    });
    thread.messages.push(assistant);
    thread.current_leaf_message_id = assistant.id;
    thread.last_message_at = now();
    thread.version += 1;

    const frames: Frame[] = [
      {
        event: "run.started",
        data: {
          run_id: randomUUID(),
          thread_id: thread.id,
          thread_created: created,
          assistant_message_id: assistant.id,
          mode,
          model_alias: "standard",
          user_message: this.project(thread, user),
        },
        delay: 30,
      },
    ];
    const command = user.content.split(/\s/)[0] ?? "";
    let deltas: string[];
    const extras: Record<string, unknown> = {};
    const proposalIDs: string[] = [];

    if (command === "#schedule") {
      deltas = [SCHEDULE_REPLY];
      extras.skill_executions = [
        { skill: "list_upcoming_schedule", status: "completed", item_count: 2 },
        { skill: "list_my_classes", status: "completed", item_count: 2 },
      ];
      extras.follow_up_suggestions = SUGGESTIONS;
    } else if (command === "#propose-announcement") {
      const proposal: Proposal = {
        id: randomUUID(),
        kind: "class_announcement",
        target_class_id: staffClassID,
        message_offset: utf8Length(ANNOUNCEMENT_BEFORE),
        payload: {
          title: "Nhắc kiểm tra",
          content: "Thứ Ba lớp kiểm tra 15 phút chương Phân số.",
          pin_on_create: true,
        },
        status: "pending",
        version: 1,
      };
      this.proposals.set(proposal.id, proposal);
      proposalIDs.push(proposal.id);
      deltas = [
        ANNOUNCEMENT_BEFORE,
        `\n[[action:${proposal.id}]]\n`,
        ANNOUNCEMENT_AFTER,
      ];
      extras.skill_executions = [
        { skill: "list_my_classes", status: "completed", item_count: 2 },
      ];
    } else if (command === "#propose-session") {
      const day = hcmDay(2);
      const proposal: Proposal = {
        id: randomUUID(),
        kind: "class_session",
        target_class_id: studentClassID,
        message_offset: utf8Length(SESSION_BEFORE),
        payload: {
          title: "Học bù Phân số",
          starts_at: `${day}T19:00:00+07:00`,
          ends_at: `${day}T20:30:00+07:00`,
          timezone: "Asia/Ho_Chi_Minh",
        },
        status: "pending",
        version: 1,
      };
      this.proposals.set(proposal.id, proposal);
      proposalIDs.push(proposal.id);
      deltas = [SESSION_BEFORE, `\n[[action:${proposal.id}]]\n`];
    } else if (command === "#mistake" && mode === "tutor") {
      deltas = [MISTAKE_REPLY];
      const captured = this.mistake({
        source_thread_id: thread.id,
        source_message_id: assistant.id,
      });
      this.mistakes.push(captured);
      extras.captured_mistakes = [captured];
      extras.follow_up_suggestions = ["Cho mình thêm một ví dụ"];
    } else {
      deltas = [PRACTICE_REPLY];
    }
    for (const [index, text] of deltas.entries())
      frames.push({
        event: "text.delta",
        data: { seq: index, text },
        delay: 40,
      });
    frames.push({ event: "run.completed", data: null, delay: 0 });
    this.pending.set(assistant.id, {
      content: deltas.join(""),
      extras,
      proposalIDs,
    });
    return { status: 200, assistantID: assistant.id, frames };
  }

  /** The shim reached run.completed: save the answer. */
  finish(assistantID: string) {
    const pending = this.pending.get(assistantID);
    const thread = [...this.threads.values()].find((item) =>
      item.messages.some((message) => message.id === assistantID),
    );
    const message = thread?.messages.find((item) => item.id === assistantID);
    if (!pending || !thread || !message) return null;
    message.content = pending.content;
    message.status = "complete";
    message.extras = pending.extras;
    message.proposalIDs = pending.proposalIDs;
    thread.version += 1;
    return {
      status: "complete",
      finish_reason: "stop",
      usage: {
        input_tokens: 120,
        cached_input_tokens: 0,
        output_tokens: 80,
        reasoning_tokens: 0,
        cost_micros_usd: 90,
      },
      assistant_message: this.project(thread, message),
    };
  }

  decide(id: string, confirm: boolean, body: Record<string, unknown>) {
    const proposal = this.proposals.get(id);
    if (!proposal) return { status: 404, data: problemBody(404, "not_found") };
    if (proposal.status !== "pending")
      return {
        status: 409,
        data: problemBody(409, "proposal_already_decided"),
      };
    if (
      confirm &&
      proposal.kind === "class_session" &&
      proposal.target_class_id === studentClassID
    )
      return { status: 403, data: problemBody(403, "forbidden") };
    if (confirm && body.payload !== undefined) {
      if (JSON.stringify(body.payload).includes("null"))
        return { status: 422, data: problemBody(422, "validation_error") };
      proposal.payload = body.payload as Record<string, unknown>;
    }
    proposal.status = confirm ? "confirmed" : "dismissed";
    proposal.version += 1;
    proposal.decided_at = now();
    if (confirm) proposal.result_resource_id = randomUUID();
    return { status: 200, data: proposal };
  }

  review(id: string, outcome: unknown) {
    const item = this.mistakes.find((entry) => entry.id === id);
    if (!item || item.archived) return null;
    const level =
      outcome === "again"
        ? Math.max(0, item.mastery_level - 1)
        : outcome === "good"
          ? Math.min(3, item.mastery_level + 1)
          : 3;
    const days =
      outcome === "again"
        ? 1
        : outcome === "mastered"
          ? 21
          : [1, 1, 3, 7][level]!;
    item.mastery_level = level;
    item.review_count += 1;
    item.last_reviewed_at = now();
    item.next_review_at = new Date(Date.now() + days * DAY).toISOString();
    item.version += 1;
    item.updated_at = now();
    return item;
  }
}

function capabilities() {
  const on = { configured_enabled: true, enabled: true };
  return {
    tenant_id: tenantID,
    version: 0,
    can_manage_overrides: false,
    features: {
      conversations: on,
      file_uploads: on,
      lavie_ai: on,
      lavie_student_full_solutions: on,
      lavie_image_generation: { configured_enabled: false, enabled: false },
    },
    operations: {
      create_conversation: { available: true, reason: "available" },
    },
    quotas: {},
  };
}

async function serveApi(page: Page, fixture: Lavie07Fixture) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    const headers = request.headers();
    const csrf = headers["x-csrf-token"];
    let body: unknown = null;
    if (
      method !== "GET" &&
      (headers["content-type"] ?? "").startsWith("application/json")
    ) {
      try {
        body = request.postDataJSON() as unknown;
      } catch {
        body = null;
      }
    }
    const ifMatch = headers["if-match"];
    const json = (data: unknown, status = 200) =>
      route.fulfill({
        body: JSON.stringify(data),
        contentType:
          status >= 400 ? "application/problem+json" : "application/json",
        headers: { "cache-control": "no-store" },
        status,
      });
    const problem = (status: number, code: string) =>
      json(problemBody(status, code), status);
    if (path === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && csrf !== "fixture") return problem(403, "csrf");
    if (path === `tenants/${tenantID}/capabilities`)
      return json(capabilities());
    if (path === "conversations" && method === "GET")
      return json({ items: [], next_cursor: null });
    const lavie = path.startsWith(`tenants/${tenantID}/lavie/`)
      ? path.slice(`tenants/${tenantID}/lavie/`.length)
      : null;
    if (lavie === null)
      return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
    fixture.calls.push({
      body,
      ifMatch,
      method,
      path: lavie,
      query: url.search,
    });
    const input = (body ?? {}) as Record<string, unknown>;
    const versionOK = (version: number) => ifMatch === `"${version}"`;

    if (lavie === "usage") return json(fixture.usage());
    if (lavie === "classes") return json({ items: fixture.classes() });
    if (lavie === "threads" && method === "GET")
      return json({
        items: [...fixture.threads.values()]
          .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
          .map((thread) => fixture.threadView(thread)),
        next_cursor: null,
      });
    const threadMatch = /^threads\/([^/]+)$/.exec(lavie);
    if (threadMatch && method === "GET") {
      const thread = fixture.threads.get(threadMatch[1] ?? "");
      return thread ? json(fixture.detail(thread)) : problem(404, "not_found");
    }
    if (/^threads\/[^/]+\/artifacts$/.test(lavie)) return json({ items: [] });

    const action = /^actions\/([^/]+)\/(confirm|dismiss)$/.exec(lavie);
    if (action && method === "POST") {
      const result = fixture.decide(
        action[1] ?? "",
        action[2] === "confirm",
        input,
      );
      return json(result.data, result.status);
    }

    const memory = fixture.memory;
    if (lavie === "memories" && method === "GET") return json(memory);
    if (lavie === "memories/preferences" && method === "PUT") {
      if (!versionOK(memory.version)) return problem(412, "version_conflict");
      memory.enabled = input.enabled === true;
      memory.version += 1;
      return json(memory);
    }
    if (lavie === "memories" && method === "POST") {
      if (memory.items.length >= 50) return problem(409, "learning_limit");
      const item: Memory = {
        id: randomUUID(),
        subject: input.subject === "math" ? "math" : "general",
        content: String(input.content ?? ""),
        enabled: true,
        version: 1,
        created_at: now(),
        updated_at: now(),
      };
      memory.items.unshift(item);
      return json(item, 201);
    }
    if (lavie === "memories/clear" && method === "POST") {
      const cleared = memory.items.length;
      memory.items = [];
      return json({ cleared_count: cleared });
    }
    const memoryItem = /^memories\/([^/]+)$/.exec(lavie);
    if (memoryItem) {
      const item = memory.items.find((entry) => entry.id === memoryItem[1]);
      if (!item) return problem(404, "not_found");
      if (method === "DELETE") {
        memory.items = memory.items.filter((entry) => entry !== item);
        return route.fulfill({ status: 204 });
      }
      if (method === "PATCH") {
        if (!versionOK(item.version)) return problem(412, "version_conflict");
        if (typeof input.content === "string") item.content = input.content;
        if (typeof input.enabled === "boolean") item.enabled = input.enabled;
        item.version += 1;
        item.updated_at = now();
        return json(item);
      }
    }

    if (lavie === "mistakes" && method === "GET") {
      const archived = url.searchParams.get("archived") === "true";
      const dueOnly = url.searchParams.get("due_only") === "true";
      const midnight = Date.parse(`${hcmDay(1)}T00:00:00+07:00`);
      const items = fixture.mistakes
        .filter((item) => item.archived === archived)
        .filter(
          (item) => !dueOnly || Date.parse(item.next_review_at) < midnight,
        )
        .sort((a, b) => a.next_review_at.localeCompare(b.next_review_at));
      const limit = Number(url.searchParams.get("limit") ?? "20");
      return json({
        due_count: fixture.dueCount(),
        items: items.slice(0, limit),
      });
    }
    const review = /^mistakes\/([^/]+)\/review$/.exec(lavie);
    if (review && method === "POST") {
      const item = fixture.review(review[1] ?? "", input.outcome);
      return item ? json(item) : problem(404, "not_found");
    }
    const mistakeItem = /^mistakes\/([^/]+)$/.exec(lavie);
    if (mistakeItem) {
      const item = fixture.mistakes.find(
        (entry) => entry.id === mistakeItem[1],
      );
      if (!item) return problem(404, "not_found");
      if (method === "DELETE") {
        fixture.mistakes = fixture.mistakes.filter((entry) => entry !== item);
        return route.fulfill({ status: 204 });
      }
      if (method === "PATCH") {
        if (!versionOK(item.version)) return problem(412, "version_conflict");
        item.archived = input.archived === true;
        item.version += 1;
        return json(item);
      }
    }
    if (/^runs\/[^/]+\/cancel$/.test(lavie) && method === "POST")
      return route.fulfill({ status: 204 });
    return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
  });
}

/** In-page stand-in for the SSE body of POST …/lavie/runs. */
function installShim() {
  if (window !== window.top) return;
  type Plan = {
    status: number;
    problem?: unknown;
    assistantID?: string;
    frames?: { event: string; data: unknown; delay: number }[];
  };
  const bridge = window as unknown as {
    __lavieRun: (body: string, csrf: string | null) => Promise<Plan>;
    __lavieFinish: (assistantID: string) => Promise<unknown>;
  };
  const original = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    if (request.method !== "POST" || !/\/lavie\/runs$/.test(url.pathname))
      return original(input, init);
    const plan = await bridge.__lavieRun(
      await request.clone().text(),
      request.headers.get("X-CSRF-Token"),
    );
    if (plan.status !== 200 || !plan.frames || !plan.assistantID)
      return new Response(JSON.stringify(plan.problem), {
        status: plan.status,
        headers: { "Content-Type": "application/problem+json" },
      });
    const assistantID = plan.assistantID;
    const frames = [...plan.frames];
    const encoder = new TextEncoder();
    let timer = 0;
    let finished = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let index = 0;
        const step = async () => {
          const frame = frames[index++];
          if (!frame || finished) return;
          let data = frame.data;
          if (frame.event === "run.completed" && data === null)
            data = await bridge.__lavieFinish(assistantID);
          if (finished) return;
          controller.enqueue(
            encoder.encode(
              `event: ${frame.event}\ndata: ${JSON.stringify(data)}\n\n`,
            ),
          );
          if (frame.event === "run.completed") {
            finished = true;
            controller.close();
            return;
          }
          timer = window.setTimeout(() => void step(), frame.delay);
        };
        request.signal.addEventListener("abort", () => {
          if (finished) return;
          finished = true;
          window.clearTimeout(timer);
          try {
            controller.error(new DOMException("Aborted", "AbortError"));
          } catch {
            // Already closed.
          }
        });
        timer = window.setTimeout(() => void step(), frames[0]?.delay ?? 0);
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  };
}

async function openMessages(
  context: BrowserContext,
  fixture: Lavie07Fixture,
  start = "/app/messages",
) {
  const page = await context.newPage();
  await page.routeWebSocket("ws://127.0.0.1:5173/**", () => {});
  await page.exposeFunction(
    "__lavieRun",
    (body: string, csrf: string | null) =>
      csrf === "fixture"
        ? fixture.run(JSON.parse(body) as Record<string, unknown>)
        : { status: 403, problem: problemBody(403, "csrf") },
  );
  await page.exposeFunction("__lavieFinish", (assistantID: string) =>
    fixture.finish(assistantID),
  );
  await page.addInitScript(installShim);
  await serveApi(page, fixture);
  await page.route(
    (url) => url.pathname.startsWith("/app/messages"),
    async (route) => {
      if (!route.request().isNavigationRequest()) return route.fallback();
      const source = await (
        await page.request.get(origin + "/src/pages/ConversationsPage.tsx")
      ).text();
      const dep = (suffix: string) => {
        for (const match of source.matchAll(/from\s+"([^"]+)"/g)) {
          const url = match[1] ?? "";
          if (url.split("?")[0]?.endsWith("/" + suffix))
            return JSON.stringify(url);
        }
        throw new Error("Vite dependency is missing: " + suffix);
      };
      const data = JSON.stringify({
        session: {
          user: {
            id: userID,
            email: "minh.anh@example.test",
            display_name: "Minh Anh",
            locale: "vi",
            timezone: "Asia/Ho_Chi_Minh",
          },
          active_tenant: {
            id: tenantID,
            slug: "tutorhub-e2e",
            name: "TutorHub E2E",
            role: "teacher",
            is_active: true,
            status: "active",
            version: 1,
          },
          memberships: [],
          permissions: ["tenant.view"],
        },
      });
      const bootstrap = [
        'import Refresh from "/@react-refresh"; Refresh.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => t => t; window.__vite_plugin_react_preamble_installed__ = true;',
        "const React=(await import(" + dep("react.js") + ")).default;",
        "const router=await import(" + dep("react-router.js") + ");",
        "const query=await import(" + dep("@tanstack_react-query.js") + ");",
        "const {I18nProvider}=await import(" + dep("i18n.tsx") + ");",
        "const {SessionProvider}=await import(" + dep("session.tsx") + ");",
        'const {ConversationsPage}=await import("/src/pages/ConversationsPage.tsx");',
        'const {createRoot}=(await import("/@id/react-dom/client")).default;',
        'await Promise.all([import("/src/styles.css"),import("/@id/@tutorhub/design-tokens/tokens.css"),import("/@id/@tutorhub/ui/styles.css")]);',
        "const data=" + data + "; const h=React.createElement;",
        'document.documentElement.lang="vi";',
        'const page=h(ConversationsPage); const routes=h(router.Routes,null,h(router.Route,{path:"/app/messages",element:page}),h(router.Route,{path:"/app/messages/lavie",element:page}),h(router.Route,{path:"/app/messages/lavie/:threadId",element:page}),h(router.Route,{path:"/app/messages/:conversationId",element:page}));',
        'createRoot(document.getElementById("root")).render(h(query.QueryClientProvider,{client:new query.QueryClient({defaultOptions:{queries:{retry:false}}})},h(I18nProvider,{initialLanguage:"vi"},h(SessionProvider,{mode:{kind:"static",currentUser:data.session}},h(router.BrowserRouter,null,h("div",{className:"e2e-shell"},h("div",{className:"e2e-shell__topbar","aria-hidden":"true"}),h("main",{className:"e2e-shell__main"},routes)))))));',
      ].join("\n");
      await route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html lang="vi"><head><title>Tin nhắn</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>.e2e-shell{display:flex;height:100dvh;flex-direction:column;background:#fff}.e2e-shell__topbar{display:none}.e2e-shell__main{display:flex;min-height:0;flex:1 1 auto}@media (max-width:680px){.e2e-shell__topbar{display:block;flex:0 0 70px;border-bottom:1px solid #e5e7eb}}</style></head><body style="margin:0"><div id="root"></div><script type="module">' +
          bootstrap +
          "</script></body></html>",
      });
    },
  );
  await page.goto(origin + start);
  return page;
}

async function expectNoSeriousAxeViolations(page: Page, label: string) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming();
          return (
            timing !== undefined &&
            typeof timing.endTime === "number" &&
            Number.isFinite(timing.endTime)
          );
        })
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    // Radix menus and dialogs aria-hide the page while they own focus.
    .disableRules(["aria-hidden-focus"])
    .analyze();
  expect(
    report.violations
      .filter(
        (violation) =>
          violation.impact === "serious" || violation.impact === "critical",
      )
      .map(
        (violation) =>
          `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
      ),
    label,
  ).toEqual([]);
}

/** Evidence screenshots only when LAVIE_EVIDENCE_DIR is set. */
async function evidence(page: Page, name: string) {
  const directory = process.env.LAVIE_EVIDENCE_DIR?.trim();
  if (!directory) return;
  mkdirSync(directory, { recursive: true });
  await page.screenshot({ path: path.resolve(directory, `${name}.png`) });
}

function composer(page: Page) {
  return page.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function liveStatus(page: Page) {
  return page.locator('.lavie-chat__body > [aria-live="polite"]');
}

async function openLavie(page: Page) {
  await page.getByRole("link", { name: /Lavie AI/ }).click();
  await expect(
    page.getByText(/Chào buổi (sáng|chiều|tối), Minh Anh/),
  ).toBeVisible();
}

async function ask(page: Page, text: string) {
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

async function answered(page: Page, count: number) {
  await expect(
    page.locator('.lavie-turn--assistant[data-status="complete"]'),
  ).toHaveCount(count);
  await expect(liveStatus(page)).toHaveText("Lavie đã trả lời xong");
}

async function fitsWidth(page: Page, locator: Locator, width: number) {
  const box = await locator.boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= width + 0.5).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

test.skip(
  process.env.E2E_MODE?.trim() === "staging",
  "The Lavie fixture harness runs only against the local Vite server.",
);

test.describe("LAVIE-07 skills, class actions, memory and notebook", () => {
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      locale: "vi-VN",
      reducedMotion: "reduce",
      timezoneId: "Asia/Ho_Chi_Minh",
      viewport: { width: 1440, height: 900 },
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("skill badges and follow-up chips: a chip asks in the same mode, then the chips move on", async () => {
    test.setTimeout(120_000);
    const fixture = new Lavie07Fixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);

    await ask(page, "#schedule Tuần này mình học những gì?");
    await answered(page, 1);
    await expect(page.getByText(SCHEDULE_REPLY)).toBeVisible();
    const skills = page.getByRole("list", { name: "Kỹ năng Lavie đã dùng" });
    await expect(skills.getByRole("listitem")).toHaveText([
      "Lịch sắp tới · 2 mục",
      "Lớp của bạn · 2 mục",
    ]);
    const chips = page.getByRole("list", { name: "Gợi ý hỏi tiếp" });
    await expect(chips.getByRole("button")).toHaveText(SUGGESTIONS);
    await expectNoSeriousAxeViolations(page, "skills and chips");
    await evidence(page, "01-skills-and-chips");

    await chips.getByRole("button", { name: SUGGESTIONS[0] }).click();
    await answered(page, 2);
    expect(fixture.runs).toHaveLength(2);
    expect(fixture.runs[1]).toMatchObject({
      action: "send",
      mode: fixture.runs[0]!.mode,
      text: SUGGESTIONS[0],
    });
    await expect(page.getByText(PRACTICE_REPLY)).toBeVisible();
    // Only the last finished answer may show chips (this one has none).
    await expect(
      page.getByRole("list", { name: "Gợi ý hỏi tiếp" }),
    ).toHaveCount(0);
    await expect(composer(page)).toHaveValue("");
  });

  test("class action cards: only the server line acts, an edit is confirmed without null, a student's session is refused", async () => {
    test.setTimeout(150_000);
    const fixture = new Lavie07Fixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);

    await ask(page, "#propose-announcement Soạn thông báo nhắc lớp kiểm tra");
    await answered(page, 1);
    const announcementID = [...fixture.proposals.keys()][0]!;
    const card = page.locator(
      `.lavie-action-card[data-proposal-id="${announcementID}"]`,
    );
    await expect(card).toBeVisible();
    await expect(page.locator(".lavie-action-card")).toHaveCount(1);
    await expect(card.getByText("Đề xuất thông báo lớp")).toBeVisible();
    await expect(card.getByText("Chờ bạn xác nhận")).toBeVisible();
    await expect(card.getByText("Lớp: Toán 10A")).toBeVisible();
    // The model-written token is plain text and never a card.
    await expect(
      page.getByText(`[[action:${fakeProposalID}]]`, { exact: false }),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page, "pending action card");
    await evidence(page, "02-action-card-pending");

    await card.getByRole("button", { name: "Chỉnh sửa" }).click();
    await card
      .getByLabel("Nội dung")
      .fill("Thứ Ba lớp kiểm tra 20 phút chương Phân số, mang máy tính.");
    await card.getByRole("button", { name: "Xác nhận" }).click();
    await expect(card.getByText("✓ Đã xác nhận")).toBeVisible();
    await expect(card.getByRole("link", { name: "Mở lớp" })).toHaveAttribute(
      "href",
      `/app/classrooms/${staffClassID}`,
    );
    const confirm = fixture.calls.find(
      (call) => call.path === `actions/${announcementID}/confirm`,
    );
    expect(confirm?.body).toEqual({
      payload: {
        content: "Thứ Ba lớp kiểm tra 20 phút chương Phân số, mang máy tính.",
        pin_on_create: true,
        title: "Nhắc kiểm tra",
      },
    });
    expect(JSON.stringify(confirm?.body)).not.toContain("null");
    await evidence(page, "03-action-card-confirmed");

    await ask(page, "#propose-session Đề xuất một buổi học bù");
    await answered(page, 2);
    const sessionID = [...fixture.proposals.keys()][1]!;
    const sessionCard = page.locator(
      `.lavie-action-card[data-proposal-id="${sessionID}"]`,
    );
    await expect(sessionCard.getByText("Đề xuất buổi học")).toBeVisible();
    await expect(sessionCard.getByText("(Asia/Ho_Chi_Minh)")).toBeVisible();
    await sessionCard.getByRole("button", { name: "Xác nhận" }).click();
    await expect(sessionCard.getByRole("alert")).toHaveText(
      "Bạn không có quyền thực hiện hành động này trong lớp.",
    );
    await expect(sessionCard.getByText("Chờ bạn xác nhận")).toBeVisible();
    expect(
      fixture.calls.find((call) => call.path === `actions/${sessionID}/confirm`)
        ?.body,
    ).toEqual({});
    await expectNoSeriousAxeViolations(page, "refused session card");
    await evidence(page, "04-action-card-forbidden");

    // A reload shows the decision the server kept.
    await page.reload();
    await expect(card.getByText("✓ Đã xác nhận")).toBeVisible();
    await expect(sessionCard.getByText("Chờ bạn xác nhận")).toBeVisible();
    await expect(
      page.getByText(`[[action:${fakeProposalID}]]`, { exact: false }),
    ).toBeVisible();
  });

  test("memory and mistake notebook on desktop: opt-in, add, clear, review, archive, practise; Escape returns focus", async () => {
    test.setTimeout(180_000);
    const fixture = new Lavie07Fixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);

    const memoryButton = page.getByRole("button", {
      name: /Bộ nhớ học tập\s*Tắt/,
    });
    await memoryButton.click();
    const memory = page.getByRole("dialog", { name: "Bộ nhớ học tập" });
    await expect(
      memory.getByText(
        "Mặc định tắt. Khi bật, Lavie chỉ ghi nhớ các ghi chú học tập bạn cho phép và bạn có thể tắt hoặc xóa bất cứ lúc nào.",
      ),
    ).toBeVisible();
    const master = memory.getByRole("switch", {
      name: "Cho phép Lavie dùng Bộ nhớ học tập",
    });
    await expect(master).not.toBeChecked();
    await master.click();
    await expect(master).toBeChecked();
    expect(
      fixture.calls.find((call) => call.path === "memories/preferences")
        ?.ifMatch,
    ).toBe('"1"');
    await memory
      .getByLabel("Ghi chú", { exact: true })
      .fill("Mình hay quên đổi dấu khi chuyển vế.");
    await expect(memory.getByText("36/280")).toBeVisible();
    await memory.getByRole("button", { name: "Thêm ghi chú" }).click();
    await expect(memory.locator(".lavie-learning-dialog__text")).toHaveText([
      "Mình hay quên đổi dấu khi chuyển vế.",
    ]);
    await memory.getByRole("switch", { name: "Dùng ghi chú môn Toán" }).click();
    await expect(
      memory.getByRole("switch", { name: "Dùng ghi chú môn Toán" }),
    ).not.toBeChecked();
    await expectNoSeriousAxeViolations(page, "memory dialog");
    await evidence(page, "05-memory-dialog");
    await memory.getByRole("button", { name: "Xóa tất cả bộ nhớ" }).click();
    await memory
      .getByRole("button", { name: "Xóa tất cả", exact: true })
      .click();
    await expect(memory.getByText("Đã xóa 1 ghi chú.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(memory).toBeHidden();
    await expect(
      page.getByRole("button", { name: /Bộ nhớ học tập\s*Bật/ }),
    ).toBeFocused();

    const notebookButton = page.getByRole("button", {
      name: /Sổ lỗi sai\s*1 mục cần ôn hôm nay/,
    });
    await notebookButton.click();
    const notebook = page.getByRole("dialog", { name: "Sổ lỗi sai" });
    const dueTab = notebook.getByRole("tab", { name: "Cần ôn hôm nay (1)" });
    await expect(dueTab).toHaveAttribute("aria-selected", "true");
    const card = notebook.getByRole("listitem", { name: "Rút gọn phân số" });
    await expect(card.getByText("Cần ôn hôm nay")).toBeVisible();
    await expect(
      card.getByRole("img", { name: "Mức thành thạo 0/3" }),
    ).toBeVisible();
    await card.getByRole("button", { name: "Xem gợi ý khắc phục" }).click();
    await expect(
      card.getByText("Quy đồng mẫu số rồi mới cộng các tử số."),
    ).toBeVisible();
    await expectNoSeriousAxeViolations(page, "notebook due tab");
    await evidence(page, "06-notebook-due");
    await card.getByRole("button", { name: "Đã nhớ" }).click();
    await expect(notebook.getByRole("status").first()).toContainText(
      "Đã ghi nhận “Đã nhớ”",
    );
    await expect(
      notebook.getByRole("tab", { name: "Cần ôn hôm nay (0)" }),
    ).toBeVisible();
    await expect(
      notebook.getByText("Hôm nay không có mục cần ôn"),
    ).toBeVisible();

    await notebook.getByRole("tab", { name: "Tất cả" }).click();
    const all = notebook.getByRole("listitem", { name: "Rút gọn phân số" });
    await expect(
      all.getByRole("img", { name: "Mức thành thạo 1/3" }),
    ).toBeVisible();
    await all.getByRole("button", { name: "Lưu trữ" }).click();
    await expect(all).toBeHidden();
    await notebook.getByRole("tab", { name: "Đã lưu trữ" }).click();
    const archived = notebook.getByRole("listitem", {
      name: "Rút gọn phân số",
    });
    await expect(
      archived.getByText("Đã lưu trữ · không nhắc ôn"),
    ).toBeVisible();
    await archived.getByRole("button", { name: "Bỏ lưu trữ" }).click();
    await expect(archived).toBeHidden();
    await notebook.getByRole("tab", { name: "Tất cả" }).click();
    await page.keyboard.press("Escape");
    await expect(notebook).toBeHidden();
    // Nothing is due any more: the notebook button has lost its badge.
    const plainNotebook = page.getByRole("button", {
      name: "Sổ lỗi sai",
      exact: true,
    });
    await expect(plainNotebook).toBeFocused();

    // 🎓 practise: a new tutor chat asks for one similar exercise.
    await plainNotebook.click();
    await notebook.getByRole("tab", { name: "Tất cả" }).click();
    await notebook
      .getByRole("listitem", { name: "Rút gọn phân số" })
      .getByRole("button", { name: "Luyện lại cùng Gia sư" })
      .click();
    await expect(notebook).toBeHidden();
    await answered(page, 1);
    expect(fixture.runs.at(-1)).toMatchObject({
      action: "send",
      mode: "tutor",
    });
    expect(String(fixture.runs.at(-1)!.text)).toContain("“Rút gọn phân số”");
    await expect(page.getByText(PRACTICE_REPLY)).toBeVisible();

    // A tutor answer that captured a mistake links to its entry.
    await ask(page, "#mistake 1/2 + 1/3 = 2/5 đúng không?");
    await answered(page, 2);
    const strip = page.getByRole("button", {
      name: "Đã lưu vào Sổ lỗi sai: Quy đồng mẫu số",
    });
    await expect(strip).toBeVisible();
    await evidence(page, "07-mistake-strip");
    await strip.click();
    await expect(notebook.getByRole("tab", { name: "Tất cả" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      notebook.getByRole("listitem", { name: "Quy đồng mẫu số" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(strip).toBeFocused();
  });

  test("on a 390×844 phone the memory and notebook dialogs fit and return focus", async () => {
    test.setTimeout(150_000);
    await context.close();
    context = await context.browser()!.newContext({
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      locale: "vi-VN",
      reducedMotion: "reduce",
      timezoneId: "Asia/Ho_Chi_Minh",
      viewport: { width: 390, height: 844 },
    });
    const fixture = new Lavie07Fixture();
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    await expect(
      page.getByText(/Chào buổi (sáng|chiều|tối), Minh Anh/),
    ).toBeVisible();

    // LAVIE-UI-REDESIGN-01: the notebook lives in the studio sidebar (a
    // drawer on a phone); closing it returns focus to the drawer toggle.
    const toggle = page.getByRole("button", { name: "Mở lịch sử trò chuyện" });
    await toggle.click();
    await page
      .getByRole("dialog", { name: "Lịch sử trò chuyện" })
      .getByRole("button", { name: /Sổ lỗi sai\s*1 mục cần ôn hôm nay/ })
      .click();
    const notebook = page.getByRole("dialog", { name: "Sổ lỗi sai" });
    await expect(
      notebook.getByRole("listitem", { name: "Rút gọn phân số" }),
    ).toBeVisible();
    await fitsWidth(page, notebook, 390);
    await expectNoSeriousAxeViolations(page, "phone notebook");
    await evidence(page, "08-mobile-notebook");
    await page.keyboard.press("Escape");
    await expect(notebook).toBeHidden();
    await expect(toggle).toBeFocused();

    await toggle.click();
    await page.getByRole("button", { name: /Bộ nhớ học tập\s*Tắt/ }).click();
    const memory = page.getByRole("dialog", { name: "Bộ nhớ học tập" });
    await expect(
      memory.getByRole("switch", {
        name: "Cho phép Lavie dùng Bộ nhớ học tập",
      }),
    ).toBeVisible();
    await memory
      .getByLabel("Ghi chú", { exact: true })
      .fill("Ôn bảng cửu chương 7.");
    await memory.getByRole("button", { name: "Thêm ghi chú" }).click();
    await expect(memory.getByText("Ôn bảng cửu chương 7.")).toBeVisible();
    await fitsWidth(page, memory, 390);
    await expectNoSeriousAxeViolations(page, "phone memory");
    await evidence(page, "09-mobile-memory");
    await page.keyboard.press("Escape");
    await expect(memory).toBeHidden();
    await expect(toggle).toBeFocused();
  });
});
