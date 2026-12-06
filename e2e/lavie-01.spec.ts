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

// LAVIE-01B: the real Messages page and Lavie workspace on the Vite dev
// server, against a deterministic fixture Core API. JSON endpoints are
// served by `page.route`; `POST …/lavie/runs` streams lavie.v1 frames from a
// small in-page fetch shim whose plan comes from the Node fixture (it plays
// the FakeProvider: `#slow` streams slowly, `#math` adds formulas). No real
// provider, OpenAI key or shared infrastructure is touched.
const origin = "http://127.0.0.1:5173";
const tenantID = randomUUID();
const teacherID = randomUUID();
const conversationID = randomUUID();
const now = () => new Date().toISOString();

type Mode = "tutor" | "solve" | "deep";
type Status = "complete" | "streaming" | "interrupted" | "failed" | "blocked";

interface StoredMessage {
  id: string;
  parent_message_id: string | null;
  role: "user" | "assistant";
  status: Status;
  mode: Mode;
  model_alias: "standard" | "deep";
  content: string;
  created_at: string;
  feedback_rating: -1 | 1 | null;
  feedback_reason: string | null;
  reasoning_summary: string | null;
}

interface StoredThread {
  id: string;
  client_thread_id: string;
  title: string;
  title_source: "auto" | "user";
  default_mode: Mode;
  pinned_at: string | null;
  current_leaf_message_id: string | null;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  version: number;
  hidden: boolean;
  messages: StoredMessage[];
}

interface Frame {
  event: string;
  data: unknown;
  delay: number;
}

interface RunPlan {
  status: number;
  retryAfter?: number;
  problem?: unknown;
  assistantID?: string;
  frames?: Frame[];
}

interface RecordedCall {
  method: string;
  path: string;
  body: unknown;
}

const answers = {
  first: [
    "## Lời giải",
    "",
    "Phương trình $x^2 - 4 = 0$ đưa về $(x-2)(x+2) = 0$, nên:",
    "",
    "$$",
    "x = \\pm 2",
    "$$",
    "",
    "| x | x² |",
    "| --- | --- |",
    "| -2 | 4 |",
    "| 2 | 4 |",
    "",
    "```python",
    "print([x for x in range(-3, 4) if x * x == 4])",
    "```",
    "",
    "Kiểm tra lại: giá $5 không phải công thức.",
  ].join("\n"),
  regenerate:
    "Cách khác: dùng hằng đẳng thức \\(a^2 - b^2 = (a-b)(a+b)\\), ta được **x = 2** hoặc **x = -2**.",
  slow: Array.from(
    { length: 40 },
    (_, index) => `Bước ${index + 1}: phân tích tiếp phần ${index + 1}.`,
  ).join("\n\n"),
};

class LavieFixture {
  lavieEnabled = true;
  quotaRetryAfter = 0;
  threads = new Map<string, StoredThread>();
  keys = new Map<string, { threadID: string; assistantID: string }>();
  calls: RecordedCall[] = [];
  usage = { runs: { used: 0, limit: 50 }, deep_runs: { used: 0, limit: 5 } };

  siblings(thread: StoredThread, message: StoredMessage) {
    return thread.messages
      .filter((item) => item.parent_message_id === message.parent_message_id)
      .map((item) => item.id);
  }

  project(thread: StoredThread, message: StoredMessage) {
    return { ...message, sibling_ids: this.siblings(thread, message) };
  }

  threadView(thread: StoredThread) {
    return {
      id: thread.id,
      title: thread.title,
      title_source: thread.title_source,
      default_mode: thread.default_mode,
      pinned_at: thread.pinned_at,
      current_leaf_message_id: thread.current_leaf_message_id,
      last_message_at: thread.last_message_at,
      created_at: thread.created_at,
      updated_at: thread.updated_at,
      version: thread.version,
    };
  }

  path(thread: StoredThread, leaf: string | null) {
    const result: StoredMessage[] = [];
    let current = thread.messages.find((item) => item.id === leaf);
    while (current) {
      result.unshift(current);
      const parent = current.parent_message_id;
      current = thread.messages.find((item) => item.id === parent);
    }
    return result.map((item) => this.project(thread, item));
  }

  detail(thread: StoredThread) {
    return {
      thread: this.threadView(thread),
      messages: this.path(thread, thread.current_leaf_message_id),
    };
  }

  list(query: string) {
    return [...this.threads.values()]
      .filter(
        (thread) =>
          !thread.hidden &&
          thread.title.toLowerCase().includes(query.toLowerCase()),
      )
      .sort((a, b) => {
        if (Boolean(a.pinned_at) !== Boolean(b.pinned_at))
          return a.pinned_at ? -1 : 1;
        return b.last_message_at.localeCompare(a.last_message_at);
      })
      .map((thread) => this.threadView(thread));
  }

  findMessage(id: string) {
    for (const thread of this.threads.values()) {
      const message = thread.messages.find((item) => item.id === id);
      if (message) return { message, thread };
    }
    return null;
  }

  message(
    partial: Pick<
      StoredMessage,
      "role" | "content" | "parent_message_id" | "mode"
    >,
    status: Status = "complete",
  ): StoredMessage {
    return {
      id: randomUUID(),
      status,
      model_alias: partial.mode === "deep" ? "deep" : "standard",
      created_at: now(),
      feedback_rating: null,
      feedback_reason: null,
      reasoning_summary: null,
      ...partial,
    };
  }

  run(body: Record<string, unknown>): RunPlan {
    if (!this.lavieEnabled)
      return {
        status: 403,
        problem: {
          status: 403,
          title: "Forbidden",
          type: "about:blank",
          code: "feature_disabled",
        },
      };
    if (this.quotaRetryAfter > 0) {
      const retryAfter = this.quotaRetryAfter;
      this.quotaRetryAfter = 0;
      return {
        status: 429,
        retryAfter,
        problem: {
          status: 429,
          title: "Too Many Requests",
          type: "about:blank",
          code: "quota_exceeded",
        },
      };
    }
    const action = String(body.action);
    const mode = (body.mode as Mode | undefined) ?? "solve";
    const key = String(body.idempotency_key);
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
          title: "",
          title_source: "auto",
          default_mode: mode,
          pinned_at: null,
          current_leaf_message_id: null,
          last_message_at: now(),
          created_at: now(),
          updated_at: now(),
          version: 1,
          hidden: false,
          messages: [],
        };
        this.threads.set(thread.id, thread);
      }
    }
    if (!thread)
      return {
        status: 404,
        problem: {
          status: 404,
          title: "Not found",
          type: "about:blank",
          code: "not_found",
        },
      };
    const replay = this.keys.get(key);
    if (replay) {
      const saved = thread.messages.find(
        (item) => item.id === replay.assistantID,
      );
      const user = thread.messages.find(
        (item) => item.id === saved?.parent_message_id,
      );
      if (!saved || !user)
        return {
          status: 409,
          problem: { status: 409, title: "Conflict", type: "about:blank" },
        };
      return {
        status: 200,
        assistantID: saved.id,
        frames: [
          {
            event: "run.started",
            data: this.started(thread, user, saved, false),
            delay: 0,
          },
          {
            event: "run.completed",
            data: this.completed(thread, saved),
            delay: 0,
          },
        ],
      };
    }

    let user: StoredMessage;
    let text: string;
    if (action === "regenerate") {
      const old = thread.messages.find(
        (item) => item.id === body.parent_message_id,
      );
      const question = thread.messages.find(
        (item) => item.id === old?.parent_message_id,
      );
      if (!old || old.role !== "assistant" || !question)
        return {
          status: 422,
          problem: {
            status: 422,
            title: "Invalid",
            type: "about:blank",
            code: "validation_error",
          },
        };
      user = question;
      text = answers.regenerate;
    } else {
      let parent: string | null;
      if (action === "edit") {
        const original = thread.messages.find(
          (item) => item.id === body.parent_message_id,
        );
        if (!original || original.role !== "user")
          return {
            status: 422,
            problem: {
              status: 422,
              title: "Invalid",
              type: "about:blank",
              code: "validation_error",
            },
          };
        parent = original.parent_message_id;
      } else {
        parent =
          typeof body.parent_message_id === "string"
            ? body.parent_message_id
            : thread.current_leaf_message_id;
      }
      const question = String(body.text ?? "");
      user = this.message({
        role: "user",
        content: question,
        parent_message_id: parent,
        mode,
      });
      thread.messages.push(user);
      text = question.startsWith("#slow")
        ? answers.slow
        : action === "edit"
          ? `Với đề mới «${question}», ta làm tương tự và kiểm tra **từng bước**.`
          : answers.first;
    }
    const assistant = this.message(
      { role: "assistant", content: "", parent_message_id: user.id, mode },
      "streaming",
    );
    thread.messages.push(assistant);
    thread.current_leaf_message_id = assistant.id;
    thread.last_message_at = now();
    thread.version += 1;
    this.keys.set(key, { threadID: thread.id, assistantID: assistant.id });
    this.usage.runs.used += 1;

    const slow = text === answers.slow;
    const frames: Frame[] = [
      {
        event: "run.started",
        data: this.started(thread, user, assistant, created),
        delay: 30,
      },
    ];
    const chunks = text.match(slow ? /[^\n]+\n*/g : /[\s\S]{1,18}/g) ?? [];
    chunks.forEach((chunk, seq) =>
      frames.push({
        event: "text.delta",
        data: { seq, text: chunk },
        delay: slow ? 220 : 12,
      }),
    );
    if (created) {
      frames.push({
        event: "thread.updated",
        data: { thread_id: thread.id, title: "Giải phương trình bậc hai" },
        delay: 10,
      });
    }
    frames.push({ event: "run.completed", data: null, delay: 0 });
    pendingText.set(assistant.id, {
      text,
      title: created ? "Giải phương trình bậc hai" : null,
    });
    return { status: 200, assistantID: assistant.id, frames };
  }

  started(
    thread: StoredThread,
    user: StoredMessage,
    assistant: StoredMessage,
    created: boolean,
  ) {
    return {
      run_id: randomUUID(),
      thread_id: thread.id,
      thread_created: created,
      assistant_message_id: assistant.id,
      mode: assistant.mode,
      model_alias: assistant.model_alias,
      user_message: this.project(thread, user),
    };
  }

  completed(thread: StoredThread, assistant: StoredMessage) {
    return {
      status: assistant.status === "interrupted" ? "interrupted" : "complete",
      finish_reason: "stop",
      usage: {
        input_tokens: 120,
        cached_input_tokens: 0,
        output_tokens: 80,
        reasoning_tokens: 0,
        cost_micros_usd: 90,
      },
      assistant_message: this.project(thread, assistant),
    };
  }

  /** The shim reached run.completed: save the answer, return the frame. */
  finish(assistantID: string) {
    const found = this.findMessage(assistantID);
    const pending = pendingText.get(assistantID);
    if (!found || !pending) return null;
    found.message.content = pending.text;
    found.message.status = "complete";
    if (pending.title && found.thread.title_source === "auto")
      found.thread.title = pending.title;
    found.thread.version += 1;
    return this.completed(found.thread, found.message);
  }

  /** The stream was aborted: keep what reached the reader (interrupted). */
  abort(assistantID: string, delivered: string) {
    const found = this.findMessage(assistantID);
    if (!found || found.message.status !== "streaming") return;
    found.message.content = delivered;
    found.message.status = "interrupted";
    found.thread.version += 1;
  }
}

const pendingText = new Map<string, { text: string; title: string | null }>();

const classConversation = {
  id: conversationID,
  kind: "class",
  class_id: randomUUID(),
  class_status: "active",
  title: "Lớp Toán 9A",
  participants: [],
  viewer_access: { can_post_messages: true },
  unread_count: 0,
  unread_count_capped: false,
  created_at: now(),
  updated_at: now(),
};

function capabilities(fixture: LavieFixture) {
  const available = { available: true, reason: "available" };
  return {
    tenant_id: tenantID,
    version: 0,
    can_manage_overrides: false,
    features: {
      conversations: { configured_enabled: true, enabled: true },
      lavie_ai: {
        configured_enabled: fixture.lavieEnabled,
        enabled: fixture.lavieEnabled,
      },
      lavie_student_full_solutions: { configured_enabled: true, enabled: true },
    },
    operations: { create_conversation: available },
    quotas: {},
  };
}

async function serveApi(page: Page, fixture: LavieFixture) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    const body = request.postData()
      ? (request.postDataJSON() as unknown)
      : null;
    fixture.calls.push({ body, method, path });
    const json = (
      data: unknown,
      status = 200,
      headers: Record<string, string> = {},
    ) =>
      route.fulfill({
        body: JSON.stringify(data),
        contentType:
          status >= 400 ? "application/problem+json" : "application/json",
        headers: { "cache-control": "no-store", ...headers },
        status,
      });
    const problem = (status: number, code: string) =>
      json({ code, status, title: code, type: "about:blank" }, status);
    if (path === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && request.headers()["x-csrf-token"] !== "fixture")
      return problem(403, "csrf");
    if (path === `tenants/${tenantID}/capabilities`)
      return json(capabilities(fixture));
    if (path === "conversations" && method === "GET")
      return json({ items: [classConversation], next_cursor: null });
    const lavie = path.startsWith(`tenants/${tenantID}/lavie/`)
      ? path.slice(`tenants/${tenantID}/lavie/`.length)
      : null;
    if (lavie !== null && !fixture.lavieEnabled)
      return problem(403, "feature_disabled");
    if (lavie === "usage")
      return json({
        ...fixture.usage,
        reset_at: new Date(Date.now() + 864e5).toISOString(),
      });
    if (lavie === "threads" && method === "GET")
      return json({
        items: fixture.list(url.searchParams.get("q") ?? ""),
        next_cursor: null,
      });
    const threadMatch = lavie
      ? /^threads\/([^/]+)(\/branch)?$/.exec(lavie)
      : null;
    if (threadMatch) {
      const thread = fixture.threads.get(threadMatch[1] ?? "");
      if (!thread || thread.hidden) return problem(404, "not_found");
      if (threadMatch[2] && method === "POST") {
        const target = String((body as { message_id?: string }).message_id);
        let leaf = target;
        for (;;) {
          const children = thread.messages
            .filter((item) => item.parent_message_id === leaf)
            .sort((a, b) => b.created_at.localeCompare(a.created_at));
          if (!children[0]) break;
          leaf = children[0].id;
        }
        thread.current_leaf_message_id = leaf;
        thread.version += 1;
        return json(fixture.detail(thread));
      }
      if (method === "GET") return json(fixture.detail(thread));
      if (method === "DELETE") {
        thread.hidden = true;
        return route.fulfill({ status: 204 });
      }
      if (method === "PATCH") {
        const version = Number(
          (request.headers()["if-match"] ?? "").replaceAll('"', ""),
        );
        if (version !== thread.version) return problem(409, "version_conflict");
        const patch = body as { title?: string; pinned?: boolean };
        if (patch.title !== undefined) {
          thread.title = patch.title;
          thread.title_source = "user";
        }
        if (patch.pinned !== undefined)
          thread.pinned_at = patch.pinned ? now() : null;
        thread.version += 1;
        thread.updated_at = now();
        return json(fixture.threadView(thread));
      }
    }
    const cancel = lavie ? /^runs\/([^/]+)\/cancel$/.exec(lavie) : null;
    if (cancel && method === "POST") return route.fulfill({ status: 204 });
    const feedback = lavie ? /^messages\/([^/]+)\/feedback$/.exec(lavie) : null;
    if (feedback && method === "PUT") {
      const found = fixture.findMessage(feedback[1] ?? "");
      if (!found) return problem(404, "not_found");
      const input = body as { rating: -1 | 1 | null; reason?: string };
      found.message.feedback_rating = input.rating;
      found.message.feedback_reason =
        input.rating === null ? null : (input.reason ?? null);
      return route.fulfill({ status: 204 });
    }
    if (method === "GET") return json({ items: [] });
    return problem(404, "not_found");
  });
}

/** In-page stand-in for the SSE body of POST …/lavie/runs. */
function installRunShim() {
  type Plan = {
    status: number;
    retryAfter?: number;
    problem?: unknown;
    assistantID?: string;
    frames?: { event: string; data: unknown; delay: number }[];
  };
  const bridge = window as unknown as {
    __lavieRun: (body: string, csrf: string | null) => Promise<Plan>;
    __lavieFinish: (assistantID: string) => Promise<unknown>;
    __lavieAbort: (assistantID: string, delivered: string) => Promise<void>;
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
      const headers: Record<string, string> = {
        "Content-Type": "application/problem+json",
      };
      if (plan.retryAfter) headers["Retry-After"] = String(plan.retryAfter);
      return new Response(JSON.stringify(plan.problem), {
        status: plan.status,
        headers,
      });
    }
    const assistantID = plan.assistantID;
    const frames = plan.frames;
    const encoder = new TextEncoder();
    let delivered = "";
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
          if (frame.event === "text.delta")
            delivered += (data as { text: string }).text;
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
          void bridge.__lavieAbort(assistantID, delivered);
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
  fixture: LavieFixture,
  path = "/app/messages",
) {
  const page = await context.newPage();
  await page.routeWebSocket("ws://127.0.0.1:5173/**", () => {});
  await page.exposeFunction(
    "__lavieRun",
    (body: string, csrf: string | null) =>
      csrf === "fixture"
        ? fixture.run(JSON.parse(body) as Record<string, unknown>)
        : {
            status: 403,
            problem: { status: 403, title: "csrf", type: "about:blank" },
          },
  );
  await page.exposeFunction("__lavieFinish", (assistantID: string) =>
    fixture.finish(assistantID),
  );
  await page.exposeFunction(
    "__lavieAbort",
    (assistantID: string, delivered: string) =>
      fixture.abort(assistantID, delivered),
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
            id: teacherID,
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
        'createRoot(document.getElementById("root")).render(h(query.QueryClientProvider,{client:new query.QueryClient({defaultOptions:{queries:{retry:false}}})},h(I18nProvider,{initialLanguage:"vi"},h(SessionProvider,{mode:{kind:"static",currentUser:data.session}},h(router.BrowserRouter,null,h("main",{style:{display:"flex",height:"100dvh"}},routes))))));',
      ].join("\n");
      await route.fulfill({
        contentType: "text/html",
        body:
          '<!doctype html><html lang="vi"><head><title>Tin nhắn</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div id="root"></div><script type="module">' +
          bootstrap +
          "</script></body></html>",
      });
    },
  );
  await page.goto(origin + path);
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

/**
 * Evidence screenshots only when LAVIE_EVIDENCE_DIR is set; with a target,
 * just that element (MSG-LAVIE-UI-SYNC-01 keeps the caret for focus shots).
 */
async function evidence(page: Page, name: string, target?: Locator) {
  const directory = process.env.LAVIE_EVIDENCE_DIR?.trim();
  if (!directory) return;
  mkdirSync(directory, { recursive: true });
  const file = path.resolve(directory, `${name}.png`);
  if (target) await target.screenshot({ caret: "initial", path: file });
  else await page.screenshot({ path: file });
}

/** MSG-LAVIE-UI-SYNC-01: flips the page theme like the app's theme switch. */
async function setTheme(page: Page, theme: "light" | "dark") {
  await page.evaluate((next) => {
    if (next === "dark") document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
  }, theme);
}

function composer(page: Page) {
  return page.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function liveStatus(page: Page) {
  return page.locator('.lavie-chat__body > [aria-live="polite"]');
}

async function sendFirstQuestion(page: Page) {
  await page.getByRole("link", { name: /Lavie AI/ }).click();
  await expect(
    page.getByText(/Chào buổi (sáng|chiều|tối), Minh Anh/),
  ).toBeVisible();
  await composer(page).fill("Giải phương trình x^2 - 4 = 0");
  await composer(page).press("Enter");
  await expect(page).toHaveURL(/\/app\/messages\/lavie\/[0-9a-f-]{36}$/);
  await expect(liveStatus(page)).toHaveText("Lavie đã trả lời xong");
  return new URL(page.url()).pathname.split("/").pop() ?? "";
}

test.skip(
  process.env.E2E_MODE?.trim() === "staging",
  "The Lavie fixture harness runs only against the local Vite server.",
);

test.describe("LAVIE-01 Lavie AI in Messages", () => {
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      locale: "vi-VN",
      reducedMotion: "reduce",
      viewport: { width: 1366, height: 860 },
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin,
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("pinned entry → welcome → streamed Markdown, KaTeX and code → titled thread URL", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);

    const entry = page.getByRole("link", { name: /Lavie AI/ });
    await expect(entry).toBeVisible();
    await expect(entry).toContainText("Trợ lý học tập & giảng dạy");
    // Pinned above the regular list, without an unread badge.
    const listRow = page.getByRole("link", { name: /^Lớp Toán 9A/ });
    await expect(listRow).toBeVisible();
    expect(
      await entry.evaluate(
        (node, other) =>
          Boolean(
            other &&
            node.compareDocumentPosition(other) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        await listRow.elementHandle(),
      ),
    ).toBe(true);
    await expect(entry.locator(".conversation-list__unread")).toHaveCount(0);

    await entry.click();
    await expect(page).toHaveURL(/\/app\/messages\/lavie$/);
    // LAVIE-UI-REDESIGN-01: the studio takes the page. The Messages list (and
    // its pinned row) gives way to the studio sidebar, which leads back.
    await expect(page.locator(".conversation-list-panel")).toHaveCount(0);
    await expect(entry).toHaveCount(0);
    await expect(
      page
        .getByRole("navigation", { name: "Lịch sử trò chuyện" })
        .getByRole("link", { name: "Về Tin nhắn" }),
    ).toBeVisible();
    await expect(
      page.getByText(/Chào buổi (sáng|chiều|tối), Minh Anh/),
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Gợi ý để bắt đầu" }).getByRole("button"),
    ).toHaveCount(4);
    await expect(
      page.getByText(
        "Lavie là AI và có thể nhầm lẫn. Hãy kiểm tra lại các thông tin quan trọng.",
      ),
    ).toBeVisible();
    expect(
      fixture.calls.filter(
        (call) => call.method !== "GET" && !call.path.startsWith("auth"),
      ),
    ).toEqual([]);
    await evidence(page, "01-welcome-desktop");
    await expectNoSeriousAxeViolations(page, "welcome");

    await page
      .getByRole("list", { name: "Gợi ý để bắt đầu" })
      .getByRole("button", { name: /Soạn dàn ý bài giảng/ })
      .click();
    await expect(composer(page)).toBeFocused();
    await expect(composer(page)).toHaveValue(/^Soạn dàn ý bài giảng/);
    await composer(page).fill("Giải phương trình x^2 - 4 = 0");
    await composer(page).press("Enter");

    await expect(page).toHaveURL(/\/app\/messages\/lavie\/[0-9a-f-]{36}$/);
    const answer = page.locator(".lavie-turn--assistant").last();
    await expect(
      answer.getByRole("heading", { name: "Lời giải" }),
    ).toBeVisible();
    await expect(
      answer.locator('.lavie-math[data-state="ready"] .katex'),
    ).toHaveCount(3);
    await expect(answer.locator(".katex-mathml math").first()).toBeAttached();
    await expect(answer.getByRole("region", { name: "Bảng" })).toBeVisible();
    await expect(answer.locator("figure.chat-code")).toContainText(
      "print([x for x in range(-3, 4) if x * x == 4])",
    );
    await expect(answer).toContainText("giá $5 không phải công thức");
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "Giải phương trình bậc hai",
      }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Lịch sử trò chuyện" })
        .getByRole("link", {
          name: "Giải phương trình bậc hai",
        }),
    ).toHaveAttribute("aria-current", "page");
    await expect(liveStatus(page)).toHaveText("Lavie đã trả lời xong");
    await expect(composer(page)).toBeFocused();
    // MSG-LAVIE-UI-SYNC-01 (once the answer has finished): Lavie's code card
    // now comes straight from the shared chat-format card (white, one
    // surface, no header divider), the same card Messages shows, with its
    // #1e232d dark twin.
    const code = answer.locator("figure.chat-code");
    const codeSurface = () =>
      code.evaluate((figure) => {
        const header = figure.querySelector(".chat-code__header");
        return {
          card: getComputedStyle(figure).backgroundColor,
          header: header ? getComputedStyle(header).backgroundColor : null,
          headerDivider: header
            ? getComputedStyle(header).borderBottomWidth
            : null,
        };
      });
    await expect.poll(codeSurface).toEqual({
      card: "rgb(255, 255, 255)",
      header: "rgb(255, 255, 255)",
      headerDivider: "0px",
    });
    await evidence(page, "msg-lavie-ui-sync-01-lavie-code-light", code);
    await setTheme(page, "dark");
    await expect.poll(codeSurface).toEqual({
      card: "rgb(30, 35, 45)",
      header: "rgb(30, 35, 45)",
      headerDivider: "0px",
    });
    await evidence(page, "msg-lavie-ui-sync-01-lavie-code-dark", code);
    await setTheme(page, "light");
    await evidence(page, "02-answer-desktop");
    await expectNoSeriousAxeViolations(
      page,
      "answer with math, table and code",
    );
  });

  test("Stop (button and Escape) aborts, cancels and keeps the partial answer", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    await sendFirstQuestion(page);

    await composer(page).fill("#slow Phân tích thật kỹ từng bước");
    await composer(page).press("Enter");
    const streaming = page.locator('.lavie-turn--assistant[aria-busy="true"]');
    await expect(streaming).toContainText("Bước 2");
    await expect(liveStatus(page)).toHaveText("Lavie đang trả lời…");
    await page.getByRole("button", { name: "Dừng" }).click();

    await expect
      .poll(() =>
        fixture.calls.some((call) =>
          /\/lavie\/runs\/[^/]+\/cancel$/.test(call.path),
        ),
      )
      .toBe(true);
    const stopped = page.locator(
      '.lavie-turn--assistant[data-status="interrupted"]',
    );
    await expect(stopped).toContainText("Bước 2");
    await expect(stopped).not.toContainText("Bước 40");
    await expect(stopped.getByText("Đã dừng phản hồi")).toBeVisible();
    await evidence(page, "03-stopped");
    await expect(
      page.getByRole("button", { name: "Gửi", exact: true }),
    ).toBeVisible();
    await expect(composer(page)).toBeFocused();

    await composer(page).fill("#slow Thêm một lần nữa");
    await composer(page).press("Enter");
    await expect(
      page.locator('.lavie-turn--assistant[aria-busy="true"]'),
    ).toContainText("Bước 1");
    await composer(page).press("Escape");
    await expect(
      page.locator('.lavie-turn--assistant[data-status="interrupted"]'),
    ).toHaveCount(2);
    await expect
      .poll(
        () =>
          fixture.calls.filter((call) =>
            /\/lavie\/runs\/[^/]+\/cancel$/.test(call.path),
          ).length,
      )
      .toBe(2);
    await expect(composer(page)).toBeFocused();
  });

  test("Retry creates branch 2/2 and ‹ › switches between answers", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    await sendFirstQuestion(page);

    const answer = page.locator(".lavie-turn--assistant").last();
    await answer.getByRole("button", { name: "Thử lại" }).click();
    await expect(page.locator(".lavie-turn--assistant").last()).toContainText(
      "Cách khác",
    );
    const versions = page.getByRole("group", { name: "Phiên bản 2 trên 2" });
    await expect(versions).toBeVisible();
    await expect(versions).toContainText("2/2");
    await evidence(page, "04-branch-2-of-2");

    await versions.getByRole("button", { name: "Phiên bản trước" }).click();
    await expect(
      page.getByRole("group", { name: "Phiên bản 1 trên 2" }),
    ).toContainText("1/2");
    await expect(page.locator(".lavie-turn--assistant").last()).toContainText(
      "Lời giải",
    );
    await page
      .getByRole("group", { name: "Phiên bản 1 trên 2" })
      .getByRole("button", { name: "Phiên bản sau" })
      .click();
    await expect(page.locator(".lavie-turn--assistant").last()).toContainText(
      "Cách khác",
    );
  });

  test("Edit sends the changed question as a new branch from the same root", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    await sendFirstQuestion(page);

    const question = page.locator(".lavie-turn--user").first();
    await question.getByRole("button", { name: "Sửa" }).click();
    const editor = page.getByRole("textbox", { name: "Sửa câu hỏi" });
    await expect(editor).toBeFocused();
    // MSG-LAVIE-UI-SYNC-01: a borderless textarea — no inner blue rectangle,
    // no resize grip — while the rounded card carries a soft focus ring.
    const editFocus = () =>
      editor.evaluate((element) => {
        const style = getComputedStyle(element);
        const card = element.closest(".lavie-edit");
        const cardStyle = card ? getComputedStyle(card) : null;
        return {
          borderTopWidth: style.borderTopWidth,
          boxShadow: style.boxShadow,
          cardBorder: cardStyle?.borderTopColor,
          cardRing: cardStyle?.boxShadow ?? "",
          outlineStyle: style.outlineStyle,
          resize: style.resize,
        };
      });
    const lightFocus = await editFocus();
    expect(lightFocus).toMatchObject({
      borderTopWidth: "0px",
      boxShadow: "none",
      cardBorder: "rgb(107, 114, 128)",
      outlineStyle: "none",
      resize: "none",
    });
    expect(lightFocus.cardRing).toContain("0px 0px 0px 3px");
    await editor.fill("Giải phương trình x^2 - 9 = 0");
    await expect(editor).toBeFocused();
    // The whole question turn, so the ring outside the card shows too.
    const editCard = page.locator(".lavie-turn--user").first();
    await evidence(page, "msg-lavie-ui-sync-01-lavie-edit-light", editCard);
    await setTheme(page, "dark");
    expect(await editFocus()).toMatchObject({
      borderTopWidth: "0px",
      boxShadow: "none",
      cardBorder: "rgb(156, 163, 175)",
      outlineStyle: "none",
      resize: "none",
    });
    await evidence(page, "msg-lavie-ui-sync-01-lavie-edit-dark", editCard);
    await setTheme(page, "light");
    await editor.press("Enter");

    await expect(page.locator(".lavie-turn--user").first()).toContainText(
      "x^2 - 9 = 0",
    );
    await expect(page.locator(".lavie-turn--assistant").last()).toContainText(
      "Với đề mới",
    );
    await expect(
      page.getByRole("group", { name: "Phiên bản 2 trên 2" }),
    ).toBeVisible();
    await page
      .getByRole("group", { name: "Phiên bản 2 trên 2" })
      .getByRole("button", { name: "Phiên bản trước" })
      .click();
    await expect(page.locator(".lavie-turn--user").first()).toContainText(
      "x^2 - 4 = 0",
    );
  });

  test("feedback, pin, rename, delete and reload restore the thread", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    const threadID = await sendFirstQuestion(page);
    const assistantID =
      fixture.threads.get(threadID)?.current_leaf_message_id ?? "";

    const answer = page.locator(".lavie-turn--assistant").last();
    await answer.getByRole("button", { name: "Câu trả lời hữu ích" }).click();
    await expect(
      answer.getByRole("button", { name: "Câu trả lời hữu ích" }),
    ).toHaveAttribute("aria-pressed", "true");
    await answer.getByRole("button", { name: "Câu trả lời chưa tốt" }).click();
    await answer.getByRole("button", { name: "Chưa chính xác" }).click();
    await expect
      .poll(() => fixture.findMessage(assistantID)?.message.feedback_reason)
      .toBe("inaccurate");
    expect(fixture.findMessage(assistantID)?.message.feedback_rating).toBe(-1);

    // Reload keeps the thread (URL) and the saved feedback.
    await page.reload();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "Giải phương trình bậc hai",
      }),
    ).toBeVisible();
    await expect(
      page
        .locator(".lavie-turn--assistant")
        .last()
        .getByRole("button", { name: "Câu trả lời chưa tốt" }),
    ).toHaveAttribute("aria-pressed", "true");

    const history = page.getByRole("navigation", {
      name: "Lịch sử trò chuyện",
    });
    const more = history.getByRole("button", {
      name: "Tùy chọn cho Giải phương trình bậc hai",
    });
    await more.click();
    await page.getByRole("menuitem", { name: "Ghim" }).click();
    await expect(
      history.getByRole("heading", { name: "Đã ghim" }),
    ).toBeVisible();

    await history
      .getByRole("button", { name: "Tùy chọn cho Giải phương trình bậc hai" })
      .click();
    await page.getByRole("menuitem", { name: "Đổi tên" }).click();
    const rename = history.getByRole("textbox", {
      name: "Tên cuộc trò chuyện",
    });
    await expect(rename).toBeFocused();
    await rename.fill("Ôn tập phương trình");
    await rename.press("Enter");
    await expect(
      history.getByRole("link", { name: "Ôn tập phương trình" }),
    ).toBeFocused();
    await expect(
      page.getByRole("heading", { level: 2, name: "Ôn tập phương trình" }),
    ).toBeVisible();

    await history
      .getByRole("button", { name: "Tùy chọn cho Ôn tập phương trình" })
      .click();
    await page.getByRole("menuitem", { name: "Xóa cuộc trò chuyện" }).click();
    const dialog = page.getByRole("dialog", { name: "Xóa cuộc trò chuyện?" });
    await expect(dialog).toContainText("“Ôn tập phương trình”");
    await evidence(page, "05-delete-dialog");
    await expectNoSeriousAxeViolations(page, "delete dialog");
    await dialog.getByRole("button", { name: "Xóa" }).click();
    await expect(page).toHaveURL(/\/app\/messages\/lavie$/);
    await expect(
      history.getByText("Chưa có cuộc trò chuyện nào."),
    ).toBeVisible();
    expect(fixture.threads.get(threadID)?.hidden).toBe(true);
  });

  test("feature off fails closed; 429 counts down and keeps the typed text", async () => {
    const off = new LavieFixture();
    off.lavieEnabled = false;
    const closed = await openMessages(context, off);
    await expect(
      closed.getByRole("link", { name: /^Lớp Toán 9A/ }),
    ).toBeVisible();
    await expect(closed.getByRole("link", { name: /Lavie AI/ })).toHaveCount(0);
    await closed.goto(origin + "/app/messages/lavie");
    await expect(
      closed.getByRole("heading", { name: "Lavie AI chưa được bật" }),
    ).toBeVisible();
    await expect(composer(closed)).toHaveCount(0);
    await closed.close();

    const fixture = new LavieFixture();
    fixture.quotaRetryAfter = 75;
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    await composer(page).fill("Câu hỏi riêng của em về bài 5");
    await composer(page).press("Enter");
    const notice = page.locator(".lavie-notice");
    await expect(notice).toContainText(
      "Bạn đã dùng hết lượt hỏi Lavie hiện tại.",
    );
    await expect(notice).toContainText(/Có thể gửi lại sau 1:1[45]\./);
    await expect(composer(page)).toHaveValue("Câu hỏi riêng của em về bài 5");
    await expect(page.getByRole("button", { name: "Gửi" })).toBeDisabled();
    await evidence(page, "06-quota-429");
    await expect(page).toHaveURL(/\/app\/messages\/lavie$/);
  });

  test("keyboard only, 375px drawer, axe and no chat text in localStorage", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    // Keyboard: reach the pinned entry, open Lavie, send, open the row menu.
    const entry = page.getByRole("link", { name: /Lavie AI/ });
    await entry.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/app\/messages\/lavie$/);
    await page.getByRole("button", { name: "Cuộc trò chuyện mới" }).focus();
    await page.keyboard.press("Enter");
    await expect(composer(page)).toBeFocused();
    await page.keyboard.type("Giải phương trình x^2 - 4 = 0");
    await page.keyboard.press("Enter");
    await expect(liveStatus(page)).toHaveText("Lavie đã trả lời xong");
    await expect(composer(page)).toBeFocused();
    // LAVIE-UI-REDESIGN-01: the toolbar reads "+" first, then the mode.
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "Đính kèm tệp" }),
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /^Chế độ:/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("menuitemradio", { name: /Suy luận sâu/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("menuitemradio", { name: /Suy luận sâu/ }),
    ).toContainText("Còn 5/5 lượt hôm nay");
    await page.keyboard.press("Escape");
    const options = page
      .getByRole("navigation", { name: "Lịch sử trò chuyện" })
      .getByRole("button", { name: "Tùy chọn cho Giải phương trình bậc hai" });
    await options.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Ghim" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(options).toBeFocused();

    // Nothing from the chat in localStorage; the draft lives in sessionStorage.
    await composer(page).fill("Nháp bí mật của học sinh");
    const storage = await page.evaluate(() => ({
      local: Object.entries(localStorage),
      session: Object.entries(sessionStorage),
    }));
    expect(JSON.stringify(storage.local)).not.toMatch(
      /Nháp bí mật|Giải phương trình|x\^2/,
    );
    expect(JSON.stringify(storage.session)).toContain(
      "Nháp bí mật của học sinh",
    );

    // Mobile 375px: the thread fills the screen, history opens as a drawer.
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByRole("link", { name: /^Lớp Toán 9A/ })).toBeHidden();
    const toggle = page.getByRole("button", { name: "Mở lịch sử trò chuyện" });
    await toggle.click();
    const drawer = page.getByRole("dialog", { name: "Lịch sử trò chuyện" });
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole("button", { name: "Cuộc trò chuyện mới" }),
    ).toBeVisible();
    await evidence(page, "07-mobile-drawer");
    await expectNoSeriousAxeViolations(page, "mobile drawer");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(toggle).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true);
    await evidence(page, "08-mobile-thread");
    await expectNoSeriousAxeViolations(page, "mobile thread");
    await page.locator(".lavie-chat__back").click();
    await expect(page).toHaveURL(/\/app\/messages$/);
  });

  test("a long answer streams without long tasks over 50ms", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture, "/app/messages/lavie");
    await composer(page).fill("#slow Một câu trả lời dài");
    await page.evaluate(() => {
      const store = window as unknown as { __longTasks: number[] };
      store.__longTasks = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          store.__longTasks.push(entry.duration);
      }).observe({ type: "longtask", buffered: false });
    });
    await composer(page).press("Enter");
    await expect(page.locator(".lavie-turn--assistant").last()).toContainText(
      "Bước 12",
      {
        timeout: 30_000,
      },
    );
    const longTasks = await page.evaluate(
      () => (window as unknown as { __longTasks: number[] }).__longTasks,
    );
    test.info().annotations.push({
      type: "long tasks during streaming (ms)",
      description: JSON.stringify(longTasks),
    });
    expect(longTasks.filter((duration) => duration > 50)).toEqual([]);
    await page.getByRole("button", { name: "Dừng" }).click();
  });
});
