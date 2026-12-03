import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Route,
} from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";

// LAVIE-04B: Lavie inside a class on the real Messages page (Vite dev
// server), against a deterministic fixture Core API: the class picker and
// deep links, class PDFs (indexed by ID, others read in the browser with
// pdfjs), verified citations that open the PDF at the cited page, the exam
// lock, the staff policy dialog with AI indexing, and sharing a turn into
// the class conversation as a Lavie card. `POST …/lavie/runs` streams
// lavie.v1 frames from an in-page fetch shim. The PDFs are built here; no
// provider, storage or shared infrastructure is touched.
const origin = "http://127.0.0.1:5173";
const tenantID = randomUUID();
const userID = randomUUID();
const classID = randomUUID();
const conversationID = randomUUID();
const directID = randomUUID();
const indexedFileID = randomUUID();
const readFileID = randomUUID();
const now = () => new Date().toISOString();

type Role = "student" | "teacher";
type Mode = "tutor" | "solve" | "deep";

const sha256 = (data: string | Buffer) =>
  createHash("sha256").update(data).digest("hex");
const bytes = (text: string) => Buffer.byteLength(text, "utf8");

/** A small, valid PDF with one line of text per page (Helvetica). */
function buildPdf(pages: readonly string[]) {
  const objects: string[] = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pages
    .map((_, index) => `${4 + index * 2} 0 R`)
    .join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  pages.forEach((text, index) => {
    const pageID = 4 + index * 2;
    const stream = `BT /F1 28 Tf 72 700 Td (${text}) Tj ET`;
    objects[pageID] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${pageID + 1} 0 R >>`;
    objects[pageID + 1] =
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1)
    out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const pdfs: Record<string, { name: string; bytes: Buffer; pages: number }> = {
  [indexedFileID]: {
    name: "Hinh hoc 10.pdf",
    bytes: buildPdf([
      "Chuong 1: Vecto",
      "Chuong 2: Tam giac",
      "Dinh ly Pythagoras: a2 + b2 = c2",
      "Bai tap cuoi chuong",
    ]),
    pages: 4,
  },
  [readFileID]: {
    name: "De cuong on tap.pdf",
    bytes: buildPdf([
      "On tap hoc ky 1",
      "Pythagoras trong tam giac vuong",
      "Phuong trinh bac hai",
    ]),
    pages: 3,
  },
};

interface StoredMessage {
  id: string;
  parent_message_id: string | null;
  role: "user" | "assistant";
  status: "complete" | "streaming";
  mode: Mode;
  model_alias: "standard";
  content: string;
  created_at: string;
  feedback_rating: null;
  feedback_reason: null;
  reasoning_summary: null;
}

interface StoredThread {
  id: string;
  client_thread_id: string;
  class_id: string | null;
  title: string;
  current_leaf_message_id: string | null;
  last_message_at: string;
  created_at: string;
  version: number;
  messages: StoredMessage[];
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

interface Call {
  method: string;
  path: string;
  body: unknown;
  ifMatch?: string;
}

const citeToken = `[[cite:${indexedFileID}#p3]]`;
const answerText = `Theo tài liệu lớp ${citeToken}, ta có a² + b² = c² trong tam giác vuông.`;

function problemBody(status: number, code: string) {
  return { code, status, title: code, type: "about:blank" };
}

class LavieClassFixture {
  role: Role;
  calls: Call[] = [];
  threads = new Map<string, StoredThread>();
  pending = new Map<string, string>();
  /** The exam lock in usage, and when it ends (epoch ms). */
  examLockUntil: number | null = null;
  allowFullSolutions = true;
  policyVersion = 2;
  lockMode: "off" | "hints_only" | "locked" = "off";
  lockUntil: string | null = null;
  instructions = "";
  indexedPages: Record<string, number> = {
    [indexedFileID]: 4,
    [readFileID]: 0,
  };
  classMessages: Record<string, unknown>[] = [];

  constructor(role: Role) {
    this.role = role;
  }

  classView() {
    return {
      class_code: "TOAN10A",
      class_id: classID,
      class_title: "Toán 10A",
      role: this.role === "teacher" ? "staff" : "student",
      policy: {
        allow_full_solutions: this.allowFullSolutions,
        exam_lock_mode: this.lockMode,
        exam_lock_until: this.lockUntil,
        version: this.policyVersion,
        ...(this.role === "teacher"
          ? { custom_instructions: this.instructions }
          : {}),
      },
    };
  }

  documents() {
    return Object.entries(pdfs).map(([fileID, pdf]) => ({
      display_name: pdf.name,
      file_id: fileID,
      indexed_pages: this.indexedPages[fileID] ?? 0,
      page_count: pdf.pages,
      size_bytes: pdf.bytes.byteLength,
      updated_at: now(),
    }));
  }

  capability(fileID: string) {
    const pdf = pdfs[fileID];
    if (!pdf) return null;
    return {
      active_content: false,
      content_length_bytes: pdf.bytes.byteLength,
      expires_at: new Date(Date.now() + 300_000).toISOString(),
      first_page_aspect: 612 / 792,
      media_type: "application/pdf",
      method: "GET",
      page_count: pdf.pages,
      sha256: sha256(pdf.bytes),
      url: `${origin}/__fixture/class-pdf/${fileID}`,
      version_id: `v-${fileID.slice(0, 8)}`,
    };
  }

  usage() {
    const remaining =
      this.examLockUntil === null
        ? 0
        : Math.ceil((this.examLockUntil - Date.now()) / 1000);
    return {
      runs: { used: 1, limit: 50 },
      deep_runs: { used: 0, limit: 5 },
      reset_at: new Date(Date.now() + 864e5).toISOString(),
      ...(remaining > 0
        ? {
            active_exam_lock: {
              class_id: classID,
              class_title: "Toán 10A",
              mode: "locked",
              remaining_seconds: remaining,
              until: new Date(this.examLockUntil ?? 0).toISOString(),
            },
          }
        : {}),
    };
  }

  citations(message: StoredMessage) {
    const at = message.content.indexOf(citeToken);
    if (message.role !== "assistant" || at < 0) return undefined;
    return [
      {
        display_name: pdfs[indexedFileID]?.name ?? "",
        file_id: indexedFileID,
        message_offset: bytes(message.content.slice(0, at)),
        page: 3,
      },
    ];
  }

  project(thread: StoredThread, message: StoredMessage) {
    const citations = this.citations(message);
    return {
      ...message,
      sibling_ids: thread.messages
        .filter((item) => item.parent_message_id === message.parent_message_id)
        .map((item) => item.id),
      ...(citations ? { citations } : {}),
    };
  }

  threadView(thread: StoredThread) {
    return {
      id: thread.id,
      title: thread.title,
      title_source: "auto",
      default_mode: "tutor",
      pinned_at: null,
      current_leaf_message_id: thread.current_leaf_message_id,
      last_message_at: thread.last_message_at,
      created_at: thread.created_at,
      updated_at: thread.last_message_at,
      version: thread.version,
      ...(thread.class_id
        ? { class_id: classID, class_title: "Toán 10A", class_code: "TOAN10A" }
        : {}),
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
    partial: Pick<StoredMessage, "role" | "content" | "parent_message_id">,
    status: StoredMessage["status"] = "complete",
  ): StoredMessage {
    return {
      id: randomUUID(),
      status,
      mode: "tutor",
      model_alias: "standard",
      created_at: now(),
      feedback_rating: null,
      feedback_reason: null,
      reasoning_summary: null,
      ...partial,
    };
  }

  /** A class conversation that already holds a cited answer. */
  seedClassThread() {
    const thread: StoredThread = {
      id: randomUUID(),
      client_thread_id: randomUUID(),
      class_id: classID,
      title: "Định lý Pythagoras",
      current_leaf_message_id: null,
      last_message_at: now(),
      created_at: now(),
      version: 3,
      messages: [],
    };
    const question = this.message({
      role: "user",
      content: "Định lý Pythagoras nói gì?",
      parent_message_id: null,
    });
    const answer = this.message({
      role: "assistant",
      content: answerText,
      parent_message_id: question.id,
    });
    thread.messages.push(question, answer);
    thread.current_leaf_message_id = answer.id;
    this.threads.set(thread.id, thread);
    return thread;
  }

  run(body: Record<string, unknown>): RunPlan {
    if (this.examLockUntil !== null && this.examLockUntil > Date.now())
      return { status: 403, problem: problemBody(403, "exam_locked") };
    let thread: StoredThread | undefined;
    let created = false;
    if (typeof body.thread_id === "string") {
      thread = this.threads.get(body.thread_id);
    } else if (typeof body.client_thread_id === "string") {
      created = true;
      thread = {
        id: randomUUID(),
        client_thread_id: body.client_thread_id,
        class_id: typeof body.class_id === "string" ? body.class_id : null,
        title: "",
        current_leaf_message_id: null,
        last_message_at: now(),
        created_at: now(),
        version: 1,
        messages: [],
      };
      this.threads.set(thread.id, thread);
    }
    if (!thread) return { status: 404, problem: problemBody(404, "not_found") };
    const mode = (body.mode as Mode | undefined) ?? "tutor";
    const user = this.message({
      role: "user",
      content: String(body.text ?? ""),
      parent_message_id: thread.current_leaf_message_id,
    });
    const assistant = this.message(
      { role: "assistant", content: "", parent_message_id: user.id },
      "streaming",
    );
    thread.messages.push(user, assistant);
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
        delay: 20,
      },
    ];
    // The citation arrives in two pieces: the half token never shows.
    const split = answerText.indexOf(citeToken) + 20;
    [answerText.slice(0, split), answerText.slice(split)].forEach((text, seq) =>
      frames.push({
        event: "text.delta",
        data: { seq, text },
        delay: 300,
      }),
    );
    if (created)
      frames.push({
        event: "thread.updated",
        data: { thread_id: thread.id, title: "Định lý Pythagoras" },
        delay: 10,
      });
    frames.push({ event: "run.completed", data: null, delay: 0 });
    this.pending.set(assistant.id, answerText);
    return { status: 200, assistantID: assistant.id, frames };
  }

  finish(assistantID: string) {
    const text = this.pending.get(assistantID);
    const thread = [...this.threads.values()].find((item) =>
      item.messages.some((message) => message.id === assistantID),
    );
    const message = thread?.messages.find((item) => item.id === assistantID);
    if (text === undefined || !thread || !message) return null;
    message.content = text;
    message.status = "complete";
    if (!thread.title) thread.title = "Định lý Pythagoras";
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

  share(body: Record<string, unknown>) {
    const turn = body.turn as
      { thread_id: string; assistant_message_id: string } | undefined;
    const thread = turn ? this.threads.get(turn.thread_id) : undefined;
    const answer = thread?.messages.find(
      (item) => item.id === turn?.assistant_message_id,
    );
    const question = thread?.messages.find(
      (item) => item.id === answer?.parent_message_id,
    );
    if (!thread || !answer || !question) return null;
    const message = {
      id: randomUUID(),
      conversation_id: body.conversation_id,
      client_message_id: body.client_message_id,
      sequence: this.classMessages.length + 1,
      author: { user_id: userID, display_name: "Minh Anh" },
      version: 1,
      created_at: now(),
      updated_at: now(),
      state: "active",
      content: "",
      lavie_share: {
        class_id: classID,
        share_kind: "turn",
        student_note: String(body.note ?? ""),
        title: thread.title,
      },
    };
    this.classMessages.push(message);
    return {
      message,
      detail: {
        answer_text: answer.content,
        class_id: classID,
        mode: answer.mode,
        question_text: question.content,
        share_kind: "turn",
        student_note: String(body.note ?? ""),
        title: thread.title,
      },
    };
  }

  shares = new Map<string, unknown>();
}

function conversation(id: string, kind: "class" | "direct", title: string) {
  return {
    id,
    kind,
    ...(kind === "class" ? { class_id: classID, class_status: "active" } : {}),
    title,
    participants: [],
    viewer_access: { can_post_messages: true },
    unread_count: 0,
    unread_count_capped: false,
    created_at: now(),
    updated_at: now(),
  };
}

const conversations = [
  conversation(directID, "direct", "Cô Hạnh"),
  conversation(conversationID, "class", "Lớp Toán 10A"),
];

function capabilities() {
  const available = { available: true, reason: "available" };
  return {
    tenant_id: tenantID,
    version: 0,
    can_manage_overrides: false,
    features: {
      conversations: { configured_enabled: true, enabled: true },
      lavie_ai: { configured_enabled: true, enabled: true },
      lavie_student_full_solutions: { configured_enabled: true, enabled: true },
    },
    operations: { create_conversation: available },
    quotas: {},
  };
}

async function serveApi(page: Page, fixture: LavieClassFixture) {
  await page.route("**/__fixture/class-pdf/**", async (route) => {
    const fileID = new URL(route.request().url()).pathname.split("/").pop();
    const pdf = pdfs[fileID ?? ""];
    if (!pdf) return route.fulfill({ status: 404 });
    return route.fulfill({
      body: pdf.bytes,
      contentType: "application/pdf",
      headers: { "cache-control": "no-store" },
      status: 200,
    });
  });
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    let body: unknown = null;
    if (method !== "GET") {
      try {
        body = request.postDataJSON() as unknown;
      } catch {
        body = null;
      }
    }
    fixture.calls.push({
      body,
      method,
      path,
      ifMatch: request.headers()["if-match"],
    });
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
    if (method !== "GET" && request.headers()["x-csrf-token"] !== "fixture")
      return problem(403, "csrf");
    if (path === `tenants/${tenantID}/capabilities`)
      return json(capabilities());
    if (path === "conversations" && method === "GET")
      return json({ items: conversations, next_cursor: null });
    const known = conversations.find(
      (item) => path === `conversations/${item.id}`,
    );
    if (known && method === "GET") return json(known);
    if (path === `conversations/${conversationID}/messages` && method === "GET")
      return json({
        items: [...fixture.classMessages].reverse(),
        read_state: null,
        unread_count: 0,
        unread_count_capped: false,
      });
    if (path.startsWith("conversations/") && method !== "GET")
      return route.fulfill({ status: 204 });

    const lavie = path.startsWith(`tenants/${tenantID}/lavie/`)
      ? path.slice(`tenants/${tenantID}/lavie/`.length)
      : null;
    if (lavie === null)
      return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
    const input = (body ?? {}) as Record<string, unknown>;
    if (lavie === "usage") return json(fixture.usage());
    if (lavie === "classes") return json({ items: [fixture.classView()] });
    if (lavie === `classes/${classID}/documents`)
      return json({ items: fixture.documents() });
    const capability =
      /^classes\/[^/]+\/documents\/([^/]+)\/view-capability$/.exec(lavie);
    if (capability && method === "POST") {
      const view = fixture.capability(capability[1] ?? "");
      return view ? json(view) : problem(404, "not_found");
    }
    const pages = /^classes\/[^/]+\/documents\/([^/]+)\/pages$/.exec(lavie);
    if (pages && method === "PUT") {
      const fileID = pages[1] ?? "";
      const batch = Array.isArray(body) ? body : [];
      fixture.indexedPages[fileID] = Math.max(
        fixture.indexedPages[fileID] ?? 0,
        ...batch.map((page: { page_number?: number }) => page.page_number ?? 0),
      );
      return route.fulfill({ status: 204 });
    }
    if (lavie === `classes/${classID}/policy` && method === "GET")
      return json(fixture.classView().policy);
    if (lavie === `classes/${classID}/policy` && method === "PUT") {
      if (request.headers()["if-match"] !== `"${fixture.policyVersion}"`)
        return problem(412, "precondition_failed");
      fixture.allowFullSolutions = input.allow_full_solutions === true;
      fixture.lockMode = input.exam_lock_mode as typeof fixture.lockMode;
      fixture.lockUntil = (input.exam_lock_until as string | null) ?? null;
      fixture.instructions = String(input.custom_instructions ?? "");
      fixture.policyVersion += 1;
      return json(fixture.classView().policy);
    }
    if (lavie === "shares" && method === "POST") {
      const shared = fixture.share(input);
      if (!shared) return problem(404, "not_found");
      fixture.shares.set(String(shared.message.id), shared.detail);
      return json(shared.message, 201);
    }
    const shareMatch = /^shares\/([^/]+)$/.exec(lavie);
    if (shareMatch && method === "GET") {
      const detail = fixture.shares.get(shareMatch[1] ?? "");
      return detail ? json(detail) : problem(404, "not_found");
    }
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
    if (/^runs\/[^/]+\/cancel$/.test(lavie))
      return route.fulfill({ status: 204 });
    return method === "GET" ? json({ items: [] }) : problem(404, "not_found");
  });
}

/** In-page stand-in for the SSE body of POST …/lavie/runs. */
function installRunShim() {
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
    if (request.method !== "POST" || !/\/lavie\/runs$/.test(url.pathname)) {
      return original(input, init);
    }
    const plan = await bridge.__lavieRun(
      await request.clone().text(),
      request.headers.get("X-CSRF-Token"),
    );
    if (plan.status !== 200 || !plan.frames || !plan.assistantID) {
      return new Response(JSON.stringify(plan.problem), {
        status: plan.status,
        headers: { "Content-Type": "application/problem+json" },
      });
    }
    const assistantID = plan.assistantID;
    const frames = plan.frames;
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
          if (frame.event === "run.completed" && data === null) {
            data = await bridge.__lavieFinish(assistantID);
          }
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
        void step();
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
  fixture: LavieClassFixture,
  start: string,
) {
  const page = await context.newPage();
  await page.routeWebSocket("ws://127.0.0.1:5173/**", () => {});
  await page.exposeFunction(
    "__lavieRun",
    (body: string, csrf: string | null) => {
      const input = JSON.parse(body) as Record<string, unknown>;
      fixture.calls.push({ body: input, method: "POST", path: "lavie/runs" });
      return csrf === "fixture"
        ? fixture.run(input)
        : { status: 403, problem: problemBody(403, "csrf") };
    },
  );
  await page.exposeFunction("__lavieFinish", (assistantID: string) =>
    fixture.finish(assistantID),
  );
  await page.addInitScript(installRunShim);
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
            role: fixture.role,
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

function runBodies(fixture: LavieClassFixture) {
  return fixture.calls
    .filter((call) => call.path === "lavie/runs")
    .map((call) => call.body as Record<string, unknown>);
}

function citation(page: Page) {
  return page.locator(
    `button.lavie-cite[data-file-id="${indexedFileID}"][data-page="3"]`,
  );
}

test.describe("LAVIE-04 Lavie in a class", () => {
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      locale: "vi-VN",
      viewport: { width: 1440, height: 900 },
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("a student asks from the class link with class PDFs; the verified citation opens page 3", async () => {
    const fixture = new LavieClassFixture("student");
    fixture.allowFullSolutions = false;
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie?class=${classID}`,
    );
    await expect(
      page.getByRole("button", {
        name: "Lớp của cuộc trò chuyện: Toán 10A · TOAN10A",
      }),
    ).toBeVisible();

    // A class without full solutions: Tutor only for its students, with why.
    await page.getByRole("button", { name: "Chế độ: Gia sư" }).click();
    await expect(
      page.getByRole("menuitemradio", { name: /Giải chi tiết/ }),
    ).toHaveCount(0);
    await expect(
      page.getByText(
        "Lớp Toán 10A chỉ cho phép Lavie gợi ý từng bước, không đưa lời giải đầy đủ.",
      ),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    await page
      .getByRole("button", { name: "Chọn tài liệu PDF của lớp" })
      .click();
    const docs = page.getByRole("dialog", {
      name: "Tài liệu PDF của lớp Toán 10A",
    });
    await expect(docs.getByText("Đã lập chỉ mục")).toBeVisible();
    await expectNoSeriousAxeViolations(page, "class documents dialog");
    await docs.getByRole("checkbox", { name: /^Hinh hoc 10\.pdf/ }).check();
    await docs.getByRole("checkbox", { name: /^De cuong on tap\.pdf/ }).check();
    await evidence(page, "01-class-documents-dialog");
    await docs.getByRole("button", { name: "Xong" }).click();

    // The document without an index is read here (pdfjs), then is ready.
    const chips = page.getByRole("list", {
      name: "Tài liệu lớp đi kèm câu hỏi",
    });
    await expect(
      chips.locator('li[data-kind="class-document"][data-status="ready"]'),
    ).toHaveCount(2);
    await expect(chips).toContainText("Đã đọc trên máy này");
    await evidence(page, "02-class-documents-chips");

    await composer(page).fill("Pythagoras là gì?");
    await composer(page).press("Enter");
    await expect(liveStatus(page)).toHaveText("Lavie đã trả lời xong");

    const [run] = runBodies(fixture);
    expect(run?.class_id).toBe(classID);
    expect(run?.mode).toBe("tutor");
    const sent = run?.class_documents as {
      file_id: string;
      pages?: { page_number: number; text: string }[];
    }[];
    expect(sent[0]).toEqual({ file_id: indexedFileID });
    expect(sent[1]?.file_id).toBe(readFileID);
    expect(sent[1]?.pages).toContainEqual({
      page_number: 2,
      text: "Pythagoras trong tam giac vuong",
    });

    await expect(citation(page)).toBeVisible();
    await expect(citation(page)).toContainText("Hinh hoc 10.pdf");
    await expect(citation(page)).toContainText("· tr. 3");
    await expect(page.locator(".lavie-chat__body")).not.toContainText(
      "[[cite:",
    );
    await expect(page.locator(".lavie-chat__class")).toContainText("Toán 10A");
    await expect(page.locator(".lavie-thread__class").first()).toContainText(
      "TOAN10A",
    );
    await evidence(page, "03-cited-answer");
    await expectNoSeriousAxeViolations(page, "cited answer");

    await citation(page).click();
    const viewer = page.getByRole("dialog", { name: /Hinh hoc 10\.pdf/ });
    await expect(viewer).toBeVisible();
    await expect(
      viewer.locator(".classroom-files-topbar__page input"),
    ).toHaveValue("3");
    await expect(viewer.locator("canvas").first()).toBeVisible();
    await evidence(page, "04-cited-pdf-page-3");
    await expectNoSeriousAxeViolations(page, "cited PDF dialog");
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expect(citation(page)).toBeFocused();
  });

  test("an exam lock blocks every conversation, keeps the draft and lifts at 00:00", async () => {
    const fixture = new LavieClassFixture("student");
    const thread = fixture.seedClassThread();
    fixture.examLockUntil = Date.now() + 12_000;
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie/${thread.id}`,
    );
    const banner = page.locator(".lavie-lock");
    await expect(banner).toContainText(
      /🔒 Lớp Toán 10A đang trong giờ kiểm tra — Lavie tạm khóa còn 0:(0[0-9]|1[0-2])/,
    );
    await composer(page).fill("Gợi ý bài 3 giúp em");
    await expect(
      page.getByRole("button", { name: "Gửi", exact: true }),
    ).toBeDisabled();
    await composer(page).press("Enter");
    expect(runBodies(fixture)).toHaveLength(0);
    await evidence(page, "05-exam-lock-banner");
    await expectNoSeriousAxeViolations(page, "exam lock");

    // At 00:00 the usage is asked again; the lock is over and the text stays.
    await expect(banner).toBeHidden({ timeout: 15_000 });
    await expect(composer(page)).toHaveValue("Gợi ý bài 3 giúp em");
    await expect(
      page.getByRole("button", { name: "Gửi", exact: true }),
    ).toBeEnabled();
  });

  test("staff open the policy from the class link, save with If-Match and index a PDF", async () => {
    const fixture = new LavieClassFixture("teacher");
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie?class=${classID}&policy=1`,
    );
    const dialog = page.getByRole("dialog", {
      name: "Chính sách Lavie · Toán 10A",
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("switch", {
        name: "Cho phép lời giải đầy đủ cho học sinh",
      }),
    ).toBeChecked();
    await dialog
      .getByRole("switch", { name: "Cho phép lời giải đầy đủ cho học sinh" })
      .uncheck();
    await dialog.getByRole("radio", { name: /Chỉ gợi ý/ }).check();
    await dialog.getByRole("button", { name: "45 phút" }).click();
    await dialog
      .getByRole("textbox", { name: "Hướng dẫn riêng cho Lavie trong lớp" })
      .fill("Luôn hỏi lại học sinh đã thử bước nào.");
    await expect(dialog.locator(".lavie-policy__counter")).toContainText(
      "/2.048 byte.",
    );
    await evidence(page, "06-policy-dialog");
    await expectNoSeriousAxeViolations(page, "policy dialog");
    await dialog.getByRole("button", { name: "Lưu chính sách" }).click();
    await expect(dialog.getByText("Đã lưu chính sách của lớp.")).toBeVisible();
    const put = fixture.calls.find(
      (call) =>
        call.method === "PUT" &&
        call.path.endsWith(`/classes/${classID}/policy`),
    );
    expect(put?.ifMatch).toBe('"2"');
    expect(put?.body).toMatchObject({
      allow_full_solutions: false,
      exam_lock_mode: "hints_only",
      custom_instructions: "Luôn hỏi lại học sinh đã thử bước nào.",
    });

    await dialog
      .getByRole("button", { name: "Lập chỉ mục AI cho De cuong on tap.pdf" })
      .click();
    await expect(dialog.getByText("Đã lập chỉ mục 3 trang")).toBeVisible();
    const writes = fixture.calls.filter(
      (call) =>
        call.method === "PUT" &&
        call.path.endsWith(`/documents/${readFileID}/pages`),
    );
    expect(writes).toHaveLength(1);
    expect(
      (writes[0]?.body as { page_number: number }[]).map(
        (page) => page.page_number,
      ),
    ).toEqual([1, 2, 3]);
    await evidence(page, "07-policy-indexed");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`\\?class=${classID}$`));
  });

  test("a student shares a turn into the class; the card opens a read-only view", async () => {
    const fixture = new LavieClassFixture("student");
    const thread = fixture.seedClassThread();
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie/${thread.id}`,
    );
    await expect(citation(page)).toBeVisible();
    await page
      .getByRole("button", { name: "Gửi cho giáo viên / Chia sẻ" })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Gửi hỏi đáp cho giáo viên / Chia sẻ",
    });
    const targets = dialog.getByRole("radiogroup", {
      name: "Gửi vào cuộc trò chuyện",
    });
    await expect(targets.locator("label").first()).toContainText(
      "Lớp của cuộc trò chuyện này",
    );
    await targets.getByRole("radio").first().check();
    await dialog
      .getByRole("textbox", { name: "Lời nhắn (không bắt buộc)" })
      .fill("Cô xem giúp em bước 2 ạ");
    await evidence(page, "08-share-dialog");
    await expectNoSeriousAxeViolations(page, "share dialog");
    await dialog.getByRole("button", { name: "Gửi", exact: true }).click();
    await expect(dialog).toBeHidden();
    const share = fixture.calls.find(
      (call) => call.method === "POST" && call.path.endsWith("/lavie/shares"),
    );
    expect(share?.body).toMatchObject({
      conversation_id: conversationID,
      note: "Cô xem giúp em bước 2 ạ",
      turn: { thread_id: thread.id },
    });

    const toast = page.locator(".lavie-toast");
    await expect(toast).toContainText("Đã gửi vào “Lớp Toán 10A”.");
    await toast.getByRole("link", { name: "Mở cuộc trò chuyện" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/app/messages/${conversationID}$`),
    );

    const card = page.getByRole("region", {
      name: "Chia sẻ từ Lavie AI: Định lý Pythagoras",
    });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Cô xem giúp em bước 2 ạ");
    await evidence(page, "09-share-card");
    const open = card.getByRole("button", { name: "Xem hỏi đáp" });
    await open.click();
    const viewer = page.getByRole("dialog", { name: "Định lý Pythagoras" });
    await expect(viewer).toContainText("Định lý Pythagoras nói gì?");
    await expect(viewer).toContainText("a² + b² = c²");
    await expect(viewer).not.toContainText("[[cite:");
    await evidence(page, "10-share-viewer");
    await expectNoSeriousAxeViolations(page, "share viewer");
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expect(open).toBeFocused();
  });

  test("375×812: the cited PDF opens full screen and the lock banner fits", async ({
    browser,
  }) => {
    const fixture = new LavieClassFixture("student");
    const thread = fixture.seedClassThread();
    await context.close();
    context = await browser.newContext({
      locale: "vi-VN",
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await openMessages(
      context,
      fixture,
      `/app/messages/lavie/${thread.id}`,
    );
    await expect(citation(page)).toBeVisible();
    await citation(page).click();
    const viewer = page.getByRole("dialog", { name: /Hinh hoc 10\.pdf/ });
    await expect(
      viewer.locator(".classroom-files-topbar__page input"),
    ).toHaveValue("3");
    const box = await viewer.boundingBox();
    expect(box?.width).toBe(375);
    expect(box?.height).toBe(812);
    await evidence(page, "11-mobile-cited-pdf");
    await viewer.getByRole("button", { name: "Đóng tài liệu" }).click();
    await expect(viewer).toBeHidden();

    fixture.examLockUntil = Date.now() + 120_000;
    await page.reload();
    const banner = page.locator(".lavie-lock");
    // Counted from the usage fetch: never more than the server said.
    await expect(banner).toContainText(
      /Lavie tạm khóa còn (2:00|1:[0-5][0-9])/,
    );
    const bannerBox = await banner.boundingBox();
    expect((bannerBox?.x ?? 0) + (bannerBox?.width ?? 999)).toBeLessThanOrEqual(
      375,
    );
    await evidence(page, "12-mobile-exam-lock");
    await expectNoSeriousAxeViolations(page, "mobile exam lock");
  });
});
