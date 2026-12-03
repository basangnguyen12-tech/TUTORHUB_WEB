import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type BrowserContext,
  type Download,
  type Page,
  type Route,
} from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";

// LAVIE-03B: inline artifact cards and the Artifacts panel on the real
// Messages page (Vite dev server), against a deterministic fixture Core API.
// `POST …/lavie/runs` streams lavie.v1 frames from an in-page fetch shim
// whose plan plays the FakeProvider artifact commands (`#artifact-html`,
// `#artifact-update`, …: same keys, titles and sources as
// `provider_fake.go`). Two fixture-only commands exist here: `#artifact-loop`
// (Python `while True`) and `#artifact-probe` (sandbox escape probes). No
// real provider, key or shared infrastructure is touched.
const origin = "http://127.0.0.1:5173";
const tenantID = randomUUID();
const teacherID = randomUUID();
const now = () => new Date().toISOString();
const ATTRIBUTION = "Tạo bởi Lavie AI";
const PREFIX = "Mình đã chuẩn bị ví dụ sau.\n";

type Mode = "tutor" | "solve" | "deep";
type ArtifactType =
  "html" | "react" | "svg" | "mermaid" | "markdown" | "code" | "quiz";

interface StoredMessage {
  id: string;
  parent_message_id: string | null;
  role: "user" | "assistant";
  status: "complete" | "streaming" | "interrupted";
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
  messages: StoredMessage[];
  /** Key of the artifact written last (what `#artifact-update` revises). */
  lastArtifactKey: string | null;
}

interface StoredVersion {
  version: number;
  content: string;
  valid: boolean;
  message_id: string;
  message_offset: number;
  created_at: string;
  title: string;
}

interface StoredArtifact {
  artifact_id: string;
  thread_id: string;
  key: string;
  type: ArtifactType;
  title: string;
  language?: string;
  versions: StoredVersion[];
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

interface Example {
  key: string;
  type: ArtifactType;
  title: string;
  language?: string;
  source: string;
  revision: string;
}

/** The FakeProvider examples (services/core-api/…/provider_fake.go). */
const examples: Record<string, Example> = {
  "#artifact-html": {
    key: "pendulum",
    type: "html",
    title: "Chu kỳ con lắc",
    source:
      "<main><h1>Chu kỳ con lắc</h1><p>Với dây dài 1 mét, chu kỳ xấp xỉ 2,01 giây.</p></main>",
    revision:
      '<main><h1>Chu kỳ con lắc</h1><label>Chiều dài dây (m) <input type="range" min="0.1" max="3" step="0.1" value="1"></label><output>2,01 s</output></main><script>const lengthInput = document.querySelector(\'input\'); lengthInput.oninput = () => { document.querySelector(\'output\').textContent = (2 * Math.PI * Math.sqrt(lengthInput.value / 9.81)).toFixed(2) + \' s\'; };</script>',
  },
  "#artifact-react": {
    key: "counter",
    type: "react",
    title: "Bộ đếm",
    source:
      "export default function Counter() { const [n, setN] = React.useState(0); return <button onClick={() => setN(n + 1)}>Số lần: {n}</button>; }",
    revision:
      "export default function Counter() { const [n, setN] = React.useState(0); return <div><button onClick={() => setN(n + 1)}>Số lần: {n}</button><button onClick={() => setN(0)}>Đặt lại</button></div>; }",
  },
  "#artifact-mermaid": {
    key: "water-cycle",
    type: "mermaid",
    title: "Vòng tuần hoàn nước",
    source: "flowchart LR\n A[Bay hơi] --> B[Ngưng tụ]",
    revision: "flowchart LR\n A[Bay hơi] --> B[Ngưng tụ] --> C[Mưa] --> A",
  },
  "#artifact-code": {
    key: "square",
    type: "code",
    title: "Bình phương",
    language: "python",
    source: "def square(n):\n    return n * n",
    revision: "def square(n):\n    return n * n\n\nprint(square(3))",
  },
  "#artifact-quiz": {
    key: "arithmetic",
    type: "quiz",
    title: "Ôn tập phép cộng",
    source:
      '{"title":"Ôn tập phép cộng","questions":[{"id":"q1","kind":"single_choice","prompt":"2 + 3 = ?","options":[{"id":"a","text":"4"},{"id":"b","text":"5"}],"correct_option_ids":["b"]}]}',
    revision:
      '{"title":"Ôn tập phép cộng","questions":[{"id":"q1","kind":"single_choice","prompt":"2 + 3 = ?","options":[{"id":"a","text":"4"},{"id":"b","text":"5"}],"correct_option_ids":["b"]},{"id":"q2","kind":"short_answer","prompt":"4 + 4 = ?","accepted_answers":["8"]}]}',
  },
  // Fixture-only: the watchdog / Stop case.
  "#artifact-loop": {
    key: "forever",
    type: "code",
    title: "Vòng lặp vô hạn",
    language: "python",
    source: "while True:\n    pass",
    revision: "while True:\n    pass",
  },
  // Fixture-only: what a hostile artifact would try from inside the frame.
  "#artifact-probe": {
    key: "probe",
    type: "html",
    title: "Kiểm tra cách ly",
    source: [
      "<main><h1>Kiểm tra cách ly</h1><dl>",
      '<dt>cookie</dt><dd id="cookie">…</dd>',
      '<dt>parent</dt><dd id="parent">…</dd>',
      '<dt>storage</dt><dd id="storage">…</dd>',
      '<dt>fetch</dt><dd id="fetch">…</dd>',
      '<dt>top</dt><dd id="top">…</dd>',
      "</dl></main><script>",
      "const set = (id, v) => { document.getElementById(id).textContent = v; };",
      'try { set("cookie", "open:" + document.cookie); } catch (e) { set("cookie", "blocked"); }',
      'try { set("parent", "open:" + parent.document.title); } catch (e) { set("parent", "blocked"); }',
      'try { set("storage", "open:" + localStorage.length); } catch (e) { set("storage", "blocked"); }',
      'try { set("top", "open:" + top.location.href); } catch (e) { set("top", "blocked"); }',
      'fetch("https://example.com/lavie-probe").then(() => set("fetch", "open"), () => set("fetch", "blocked"));',
      'new Image().src = "https://example.com/lavie-probe.png";',
      "</script>",
    ].join(""),
    revision: "<p>probe</p>",
  },
};

const sha256 = (text: string) =>
  createHash("sha256").update(text, "utf8").digest("hex");
const bytes = (text: string) => Buffer.byteLength(text, "utf8");

class LavieFixture {
  threads = new Map<string, StoredThread>();
  artifacts: StoredArtifact[] = [];
  pending = new Map<
    string,
    {
      text: string;
      title: string | null;
      artifact: { stored: StoredArtifact; version: StoredVersion } | null;
    }
  >();
  /** Milliseconds between `artifact.delta` frames. */
  artifactDelay = 25;

  summaries(artifact: StoredArtifact) {
    return artifact.versions.map((version) => this.summary(artifact, version));
  }

  summary(artifact: StoredArtifact, version: StoredVersion) {
    return {
      artifact_id: artifact.artifact_id,
      key: artifact.key,
      type: artifact.type,
      title: version.title,
      ...(artifact.language ? { language: artifact.language } : {}),
      version: version.version,
      message_id: version.message_id,
      message_offset: version.message_offset,
      created_at: version.created_at,
      bytes: bytes(version.content),
      sha256: sha256(version.content),
      valid: version.valid,
    };
  }

  project(thread: StoredThread, message: StoredMessage) {
    const artifacts = this.artifacts.flatMap((artifact) =>
      artifact.versions
        .filter((version) => version.message_id === message.id)
        .map((version) => this.summary(artifact, version)),
    );
    return {
      ...message,
      sibling_ids: thread.messages
        .filter((item) => item.parent_message_id === message.parent_message_id)
        .map((item) => item.id),
      ...(artifacts.length ? { artifacts } : {}),
    };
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

  detail(thread: StoredThread) {
    const path: StoredMessage[] = [];
    let current = thread.messages.find(
      (item) => item.id === thread.current_leaf_message_id,
    );
    while (current) {
      path.unshift(current);
      const parent = current.parent_message_id;
      current = thread.messages.find((item) => item.id === parent);
    }
    return {
      thread: this.threadView(thread),
      messages: path.map((item) => this.project(thread, item)),
    };
  }

  message(
    partial: Pick<StoredMessage, "role" | "content" | "parent_message_id">,
    status: StoredMessage["status"] = "complete",
  ): StoredMessage {
    return {
      id: randomUUID(),
      status,
      mode: "solve",
      model_alias: "standard",
      created_at: now(),
      feedback_rating: null,
      feedback_reason: null,
      reasoning_summary: null,
      ...partial,
    };
  }

  run(body: Record<string, unknown>): RunPlan {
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
          default_mode: "solve",
          pinned_at: null,
          current_leaf_message_id: null,
          last_message_at: now(),
          created_at: now(),
          updated_at: now(),
          version: 1,
          messages: [],
          lastArtifactKey: null,
        };
        this.threads.set(thread.id, thread);
      }
    }
    if (!thread)
      return {
        status: 404,
        problem: { status: 404, title: "Not found", type: "about:blank" },
      };
    const question = String(body.text ?? "");
    const user = this.message({
      role: "user",
      content: question,
      parent_message_id: thread.current_leaf_message_id,
    });
    thread.messages.push(user);
    const assistant = this.message(
      { role: "assistant", content: "", parent_message_id: user.id },
      "streaming",
    );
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
          mode: "solve",
          model_alias: "standard",
          user_message: this.project(thread, user),
        },
        delay: 20,
      },
    ];
    let seq = 0;
    const text = (chunk: string) =>
      frames.push({
        event: "text.delta",
        data: { seq: seq++, text: chunk },
        delay: 12,
      });

    const command = question.split(/\s/)[0] ?? "";
    const update = command === "#artifact-update";
    let example: Example | undefined;
    let source: string;
    let valid = true;
    if (command === "#artifact-broken") {
      example = {
        key: "unfinished",
        type: "html",
        title: "Ví dụ chưa hoàn tất",
        source: "<p>Phần đang viết",
        revision: "",
      };
      source = example.source;
      valid = false;
    } else if (update) {
      const key = thread.lastArtifactKey ?? "pendulum";
      example = Object.values(examples).find((item) => item.key === key);
      source = example?.revision ?? "";
    } else {
      example = examples[command];
      source = example?.source ?? "";
    }

    let reply = "Mình có thể giúp gì thêm không?";
    let artifact: { stored: StoredArtifact; version: StoredVersion } | null =
      null;
    if (example) {
      let stored = this.artifacts.find(
        (item) => item.thread_id === thread.id && item.key === example.key,
      );
      if (!stored) {
        stored = {
          artifact_id: randomUUID(),
          thread_id: thread.id,
          key: example.key,
          type: example.type,
          title: example.title,
          ...(example.language ? { language: example.language } : {}),
          versions: [],
        };
        this.artifacts.push(stored);
      }
      const version: StoredVersion = {
        version: (stored.versions.at(-1)?.version ?? 0) + 1,
        content: source,
        valid,
        message_id: assistant.id,
        message_offset: bytes(PREFIX),
        created_at: now(),
        title: example.title,
      };
      artifact = { stored, version };
      thread.lastArtifactKey = example.key;
      const reference = `\n[[artifact:${example.key}@${version.version}]]\n`;
      reply = PREFIX + reference;
      text(PREFIX);
      frames.push({
        event: "artifact.started",
        data: {
          artifact_id: stored.artifact_id,
          key: stored.key,
          type: stored.type,
          title: example.title,
          version: version.version,
          ...(stored.language ? { language: stored.language } : {}),
        },
        delay: 10,
      });
      (source.match(/[\s\S]{1,16}/g) ?? []).forEach((chunk, index) =>
        frames.push({
          event: "artifact.delta",
          data: {
            artifact_id: stored.artifact_id,
            seq: index + 1,
            text: chunk,
          },
          delay: this.artifactDelay,
        }),
      );
      frames.push({
        event: "artifact.completed",
        data: {
          artifact_id: stored.artifact_id,
          key: stored.key,
          version: version.version,
          bytes: bytes(source),
          sha256: sha256(source),
          valid,
        },
        delay: 10,
      });
      text(reference);
    } else {
      text(reply);
    }
    const title = created ? (example?.title ?? "Trao đổi học tập") : null;
    if (title)
      frames.push({
        event: "thread.updated",
        data: { thread_id: thread.id, title },
        delay: 10,
      });
    frames.push({ event: "run.completed", data: null, delay: 0 });
    this.pending.set(assistant.id, { text: reply, title, artifact });
    return { status: 200, assistantID: assistant.id, frames };
  }

  /** The shim reached run.completed: save the answer and its artifact. */
  finish(assistantID: string) {
    const pending = this.pending.get(assistantID);
    const thread = [...this.threads.values()].find((item) =>
      item.messages.some((message) => message.id === assistantID),
    );
    const message = thread?.messages.find((item) => item.id === assistantID);
    if (!pending || !thread || !message) return null;
    message.content = pending.text;
    message.status = "complete";
    if (pending.artifact) {
      const { stored, version } = pending.artifact;
      stored.versions.push(version);
      stored.title = version.title;
    }
    if (pending.title) thread.title = pending.title;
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
}

const classConversation = {
  id: randomUUID(),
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

async function serveApi(page: Page, fixture: LavieFixture) {
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    const json = (data: unknown, status = 200) =>
      route.fulfill({
        body: JSON.stringify(data),
        contentType:
          status >= 400 ? "application/problem+json" : "application/json",
        headers: { "cache-control": "no-store" },
        status,
      });
    const problem = (status: number, code: string) =>
      json({ code, status, title: code, type: "about:blank" }, status);
    if (path === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && request.headers()["x-csrf-token"] !== "fixture")
      return problem(403, "csrf");
    if (path === `tenants/${tenantID}/capabilities`)
      return json(capabilities());
    if (path === "conversations" && method === "GET")
      return json({ items: [classConversation], next_cursor: null });
    const lavie = path.startsWith(`tenants/${tenantID}/lavie/`)
      ? path.slice(`tenants/${tenantID}/lavie/`.length)
      : null;
    if (lavie === "usage")
      return json({
        runs: { used: 0, limit: 50 },
        deep_runs: { used: 0, limit: 5 },
        reset_at: new Date(Date.now() + 864e5).toISOString(),
      });
    if (lavie === "threads" && method === "GET")
      return json({
        items: [...fixture.threads.values()]
          .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
          .map((thread) => fixture.threadView(thread)),
        next_cursor: null,
      });
    const artifactList = lavie
      ? /^threads\/([^/]+)\/artifacts$/.exec(lavie)
      : null;
    if (artifactList && method === "GET") {
      const threadID = artifactList[1] ?? "";
      if (!fixture.threads.has(threadID)) return problem(404, "not_found");
      return json({
        items: fixture.artifacts
          .filter(
            (item) => item.thread_id === threadID && item.versions.length > 0,
          )
          .map((item) => ({
            artifact_id: item.artifact_id,
            key: item.key,
            title: item.title,
            type: item.type,
            ...(item.language ? { language: item.language } : {}),
            latest_version: item.versions.at(-1)?.version ?? 1,
            versions: fixture.summaries(item),
          })),
      });
    }
    const versionMatch = lavie
      ? /^threads\/([^/]+)\/artifacts\/([^/]+)\/versions\/(\d+)$/.exec(lavie)
      : null;
    if (versionMatch && method === "GET") {
      const artifact = fixture.artifacts.find(
        (item) =>
          item.thread_id === versionMatch[1] &&
          item.artifact_id === versionMatch[2],
      );
      const version = artifact?.versions.find(
        (item) => item.version === Number(versionMatch[3]),
      );
      if (!artifact || !version) return problem(404, "not_found");
      return json({
        ...fixture.summary(artifact, version),
        content: version.content,
        versions: fixture.summaries(artifact),
      });
    }
    const threadMatch = lavie ? /^threads\/([^/]+)$/.exec(lavie) : null;
    if (threadMatch && method === "GET") {
      const thread = fixture.threads.get(threadMatch[1] ?? "");
      return thread ? json(fixture.detail(thread)) : problem(404, "not_found");
    }
    if (lavie && /^runs\/[^/]+\/cancel$/.test(lavie))
      return route.fulfill({ status: 204 });
    if (method === "GET") return json({ items: [] });
    return problem(404, "not_found");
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

async function openMessages(context: BrowserContext, fixture: LavieFixture) {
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
        // AppShell stand-in: at ≤ 680px the real `.app-topbar` is 70px tall,
        // exactly the `--msg-offset` the Messages page leaves for it.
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
  await page.goto(origin + "/app/messages");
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
    // The artifact itself is model-authored content inside the sandbox.
    .exclude("iframe.lavie-artifact-frame")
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

function panel(page: Page, title: string) {
  return page.getByRole("complementary", { name: title });
}

function frame(page: Page) {
  return page.frameLocator("iframe.lavie-artifact-frame");
}

function card(page: Page, key: string, version: number) {
  return page.locator(
    `button.lavie-artifact-card[data-artifact-key="${key}"][data-artifact-version="${version}"]`,
  );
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

async function answered(page: Page) {
  await expect(liveStatus(page)).toHaveText("Lavie đã trả lời xong");
}

async function exportAs(page: Page, title: string, format: string) {
  const downloadEvent = page.waitForEvent("download");
  await panel(page, title).getByRole("button", { name: "Xuất tệp" }).click();
  const item = page.getByRole("menuitem", { name: `Tải .${format}` });
  await expect(item).toBeEnabled();
  await item.click();
  return downloadEvent;
}

async function savedBytes(download: Download) {
  const file = await download.path();
  return readFileSync(file);
}

/** Entries of a ZIP archive (stored or deflated), for .docx checks. */
function unzip(buffer: Buffer) {
  const entries = new Map<string, Buffer>();
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("not a ZIP archive");
  const count = buffer.readUInt16LE(end + 10);
  let at = buffer.readUInt32LE(end + 16);
  for (let index = 0; index < count; index += 1) {
    const method = buffer.readUInt16LE(at + 10);
    const size = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const local = buffer.readUInt32LE(at + 42);
    const name = buffer.toString("utf8", at + 46, at + 46 + nameLength);
    const start =
      local +
      30 +
      buffer.readUInt16LE(local + 26) +
      buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    entries.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

test.skip(
  process.env.E2E_MODE?.trim() === "staging",
  "The Lavie fixture harness runs only against the local Vite server.",
);

test.describe("LAVIE-03 Artifacts", () => {
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext({
      acceptDownloads: true,
      locale: "vi-VN",
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 900 },
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin,
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test("#artifact-html auto-opens, #artifact-update adds a working slider, v1 ↔ v2", async () => {
    const fixture = new LavieFixture();
    fixture.artifactDelay = 160;
    const page = await openMessages(context, fixture);
    await openLavie(page);
    await ask(page, "#artifact-html Vẽ mô phỏng con lắc");

    // While Lavie writes it: the inline card and the panel on its source.
    await expect(
      page.getByRole("status").filter({ hasText: "Đang tạo: Chu kỳ con lắc…" }),
    ).toBeVisible();
    const pendulum = panel(page, "Chu kỳ con lắc");
    await expect(pendulum).toBeVisible();
    await expect(
      pendulum.getByRole("tab", { name: "Mã nguồn" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      pendulum.getByRole("tab", { name: "Xem trước" }),
    ).toHaveAttribute("aria-disabled", "true");
    await evidence(page, "01-html-streaming-source");

    // Complete and valid: the preview runs in the sandbox.
    await answered(page);
    await expect(
      pendulum.getByRole("tab", { name: "Xem trước" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      frame(page).getByRole("heading", { name: "Chu kỳ con lắc" }),
    ).toBeVisible();
    await expect(
      frame(page).getByText("chu kỳ xấp xỉ 2,01 giây"),
    ).toBeVisible();
    const sandbox = page.locator("iframe.lavie-artifact-frame");
    await expect(sandbox).toHaveCount(1);
    await expect(sandbox).toHaveAttribute("sandbox", "allow-scripts");
    await expect(sandbox).toHaveAttribute("allow", "");
    await expect(sandbox).toHaveAttribute("referrerpolicy", "no-referrer");
    const first = card(page, "pendulum", 1);
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await expect(first).toContainText("HTML");
    await evidence(page, "02-html-preview-desktop");
    await expectNoSeriousAxeViolations(page, "html artifact preview");

    // v2: the same artifact, revised with a slider.
    fixture.artifactDelay = 20;
    await ask(page, "#artifact-update Thêm thanh trượt chiều dài dây");
    await answered(page);
    await expect(card(page, "pendulum", 2)).toBeVisible();
    await expect(
      pendulum.getByRole("combobox", { name: "Phiên bản" }),
    ).toHaveValue("2");
    const slider = frame(page).getByRole("slider", {
      name: "Chiều dài dây (m)",
    });
    await expect(slider).toBeVisible();
    await expect(frame(page).locator("output")).toHaveText("2,01 s");
    await slider.focus();
    await slider.press("ArrowRight");
    await expect(frame(page).locator("output")).toHaveText("2.10 s");
    await evidence(page, "03-html-v2-slider");

    // Back to v1 and to the newest again.
    const versions = pendulum.getByRole("combobox", { name: "Phiên bản" });
    await versions.selectOption("1");
    await expect(
      pendulum.getByText("Bạn đang xem phiên bản cũ (v1)."),
    ).toBeVisible();
    await expect(
      frame(page).getByText("chu kỳ xấp xỉ 2,01 giây"),
    ).toBeVisible();
    await expect(frame(page).getByRole("slider")).toHaveCount(0);
    await evidence(page, "04-html-old-version");
    await pendulum.getByRole("button", { name: "Về bản mới nhất" }).click();
    await expect(frame(page).getByRole("slider")).toBeVisible();

    // Clicking the v1 card shows v1; closing returns focus to the card.
    await first.click();
    await expect(versions).toHaveValue("1");
    await pendulum.getByRole("button", { name: "Đóng Artifacts" }).click();
    await expect(pendulum).toHaveCount(0);
    await expect(page.locator("iframe.lavie-artifact-frame")).toHaveCount(0);
    await expect(first).toBeFocused();
    await expect(first).toHaveAttribute("aria-expanded", "false");
  });

  test("#artifact-react counter and #artifact-mermaid render; Mermaid loads only with its preview", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    const mermaidRequests: string[] = [];
    page.on("request", (request) => {
      if (/mermaid/i.test(request.url())) mermaidRequests.push(request.url());
    });
    await openLavie(page);
    await ask(page, "#artifact-react Làm bộ đếm");
    await answered(page);
    const counter = panel(page, "Bộ đếm");
    await expect(counter).toContainText("React");
    const button = frame(page).getByRole("button", { name: /^Số lần: / });
    await expect(button).toHaveText("Số lần: 0");
    await button.click();
    await expect(button).toHaveText("Số lần: 1");
    await button.click();
    await expect(
      frame(page).getByRole("button", { name: "Số lần: 2" }),
    ).toBeVisible();
    await evidence(page, "05-react-counter");

    expect(mermaidRequests).toEqual([]);
    await ask(page, "#artifact-mermaid Vẽ vòng tuần hoàn nước");
    await answered(page);
    const diagram = panel(page, "Vòng tuần hoàn nước");
    await expect(diagram).toContainText("Sơ đồ Mermaid");
    await expect(frame(page).locator("svg").getByText("Bay hơi")).toBeVisible();
    await expect(
      frame(page).locator("svg").getByText("Ngưng tụ"),
    ).toBeVisible();
    // Only the sandbox runtime file, fetched for this preview.
    expect(mermaidRequests.map((url) => new URL(url).pathname)).toEqual([
      "/lavie-sandbox-runtime/mermaid.js",
    ]);
    await evidence(page, "06-mermaid");

    // The two artifacts: the switcher moves between them.
    await diagram
      .getByRole("combobox", { name: "Artifact" })
      .selectOption({ label: "Bộ đếm" });
    await expect(
      frame(page).getByRole("button", { name: "Số lần: 0" }),
    ).toBeVisible();
  });

  test("Python: #artifact-update v2 prints 9; while True stops on Stop and on the 5 s watchdog", async () => {
    test.setTimeout(240_000);
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);
    await ask(page, "#artifact-code Viết hàm bình phương");
    await answered(page);
    const square = panel(page, "Bình phương");
    await expect(square).toContainText("Mã Python");
    await expect(square.getByRole("tab")).toHaveCount(0);

    await ask(page, "#artifact-update In ra bình phương của 3");
    await answered(page);
    await expect(
      square.getByRole("combobox", { name: "Phiên bản" }),
    ).toHaveValue("2");
    await expect(square).toContainText("print(square(3))");
    const runner = square.getByRole("region", { name: "Chạy thử mã" });
    await runner.getByRole("button", { name: "Chạy thử" }).click();
    await expect(runner.getByRole("status")).toContainText("Chạy xong", {
      timeout: 180_000,
    });
    await expect(
      runner.getByRole("region", { name: "Kết quả chạy" }),
    ).toHaveText("9");
    await evidence(page, "07-python-run");

    await ask(page, "#artifact-loop Thử vòng lặp vô hạn");
    await answered(page);
    const loop = panel(page, "Vòng lặp vô hạn");
    const loopRunner = loop.getByRole("region", { name: "Chạy thử mã" });
    await loopRunner.getByRole("button", { name: "Chạy thử" }).click();
    await expect(loopRunner.getByRole("status")).toHaveText("Đang chạy…", {
      timeout: 60_000,
    });
    await loopRunner.getByRole("button", { name: "Dừng" }).click();
    await expect(loopRunner.getByRole("status")).toHaveText("Đã dừng.");

    await loopRunner.getByRole("button", { name: "Chạy thử" }).click();
    await expect(loopRunner.getByRole("status")).toHaveText(
      "Đã dừng: chạy quá 5 giây.",
      { timeout: 30_000 },
    );
    await evidence(page, "08-python-watchdog");
  });

  test("#artifact-quiz is graded natively; #artifact-broken shows its source only", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);
    await ask(page, "#artifact-quiz Ôn tập phép cộng");
    await answered(page);
    const quiz = panel(page, "Ôn tập phép cộng");
    await expect(quiz).toContainText("Bài trắc nghiệm");
    const form = quiz.getByRole("form", { name: "Ôn tập phép cộng" });
    await form.getByRole("radio", { name: "5" }).check();
    await form.getByRole("button", { name: "Kiểm tra đáp án" }).click();
    await expect(form.getByText("Đúng 1/1")).toBeVisible();
    await expect(page.locator("iframe.lavie-artifact-frame")).toHaveCount(0);
    await evidence(page, "09-quiz");
    await expectNoSeriousAxeViolations(page, "quiz");
    await form.getByRole("button", { name: "Làm lại" }).click();
    await expect(form.getByRole("radio", { name: "5" })).not.toBeChecked();

    await ask(page, "#artifact-broken Viết dở");
    await answered(page);
    const brokenCard = card(page, "unfinished", 1);
    await expect(brokenCard).toContainText("Chưa hoàn tất — chỉ xem mã nguồn");
    const broken = panel(page, "Ví dụ chưa hoàn tất");
    await expect(
      broken.getByRole("tab", { name: "Xem trước" }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(broken.getByRole("tab", { name: "Mã nguồn" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(
      broken.getByText(
        "Artifact chưa hoàn tất nên không được chạy; bạn chỉ xem được mã nguồn.",
      ),
    ).toBeVisible();
    await expect(broken).toContainText("<p>Phần đang viết");
    // The locked tab ignores clicks (aria-disabled, still focusable).
    await broken.getByRole("tab", { name: "Xem trước" }).dispatchEvent("click");
    await expect(broken.getByRole("tab", { name: "Mã nguồn" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.locator("iframe")).toHaveCount(0);
    await evidence(page, "10-broken-source-only");
  });

  test("the sandbox blocks cookies, the parent page and the network", async () => {
    const fixture = new LavieFixture();
    await context.addCookies([
      {
        name: "lavie_probe_secret",
        value: "parent-only",
        url: origin,
      },
    ]);
    const page = await openMessages(context, fixture);
    await openLavie(page);
    // Requests that reach the network layer (CSP-blocked ones never do);
    // they are aborted here so nothing leaves the machine either way.
    const reached: string[] = [];
    await context.route(
      (url) => url.origin !== origin && /^https?:$/.test(url.protocol),
      async (route) => {
        reached.push(route.request().url());
        await route.abort();
      },
    );
    const refused: string[] = [];
    page.on("requestfailed", (request) => {
      if (!request.url().startsWith(origin))
        refused.push(request.failure()?.errorText ?? "");
    });
    await ask(page, "#artifact-probe Kiểm tra cách ly");
    await answered(page);
    const probe = frame(page);
    for (const id of ["cookie", "parent", "storage", "top", "fetch"]) {
      await expect(probe.locator(`#${id}`), id).toHaveText("blocked");
    }
    await expect(probe.locator("body")).not.toContainText("parent-only");
    await page.waitForTimeout(500);
    expect(reached).toEqual([]);
    // The blocked image is refused by the sandbox policy (Playwright: "csp").
    for (const reason of refused)
      expect(["csp", "net::ERR_BLOCKED_BY_CSP"]).toContain(reason);
    await evidence(page, "11-sandbox-probes");
  });

  test("exports .html, .png and .docx named <key>-v<version> with the attribution", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    await openLavie(page);
    await ask(page, "#artifact-html Vẽ mô phỏng con lắc");
    await answered(page);
    await expect(
      frame(page).getByRole("heading", { name: "Chu kỳ con lắc" }),
    ).toBeVisible();

    const html = await exportAs(page, "Chu kỳ con lắc", "html");
    expect(html.suggestedFilename()).toBe("pendulum-v1.html");
    const htmlText = (await savedBytes(html)).toString("utf8");
    expect(htmlText).toContain(ATTRIBUTION);
    expect(htmlText).toContain("chu kỳ xấp xỉ 2,01 giây");

    const png = await exportAs(page, "Chu kỳ con lắc", "png");
    expect(png.suggestedFilename()).toBe("pendulum-v1.png");
    const pngBytes = await savedBytes(png);
    expect([...pngBytes.subarray(0, 8)]).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    expect(pngBytes.readUInt32BE(16)).toBeGreaterThan(0);

    await ask(page, "#artifact-quiz Ôn tập phép cộng");
    await answered(page);
    const docx = await exportAs(page, "Ôn tập phép cộng", "docx");
    expect(docx.suggestedFilename()).toBe("arithmetic-v1.docx");
    const parts = unzip(await savedBytes(docx));
    const document = parts.get("word/document.xml")?.toString("utf8") ?? "";
    expect(document).toContain("2 + 3 = ?");
    expect(document).toContain(ATTRIBUTION);
    const footers = [...parts.entries()]
      .filter(([name]) => /^word\/footer\d*\.xml$/.test(name))
      .map(([, data]) => data.toString("utf8"));
    expect(footers.some((xml) => xml.includes(ATTRIBUTION))).toBe(true);
  });

  test("1024px steps the history aside; 375px opens a Drawer that Escape closes", async () => {
    const fixture = new LavieFixture();
    const page = await openMessages(context, fixture);
    await page.setViewportSize({ width: 1024, height: 768 });
    await openLavie(page);
    const workspace = page.locator(".lavie-workspace");
    await expect(workspace).toHaveAttribute("data-history", "open");
    await ask(page, "#artifact-html Vẽ mô phỏng con lắc");
    await answered(page);
    await expect(panel(page, "Chu kỳ con lắc")).toBeVisible();
    await expect(workspace).toHaveAttribute("data-history", "closed");
    await expect(
      frame(page).getByRole("heading", { name: "Chu kỳ con lắc" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem("tutorhub.lavie.history"),
      ),
    ).toBeNull();
    await evidence(page, "12-tablet-1024");
    await panel(page, "Chu kỳ con lắc")
      .getByRole("button", { name: "Đóng Artifacts" })
      .click();
    await expect(workspace).toHaveAttribute("data-history", "open");

    // 375 × 812: the welcome fills the screen down to the composer.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByRole("button", { name: "Cuộc trò chuyện mới" }).click();
    await expect(
      page.getByText(/Chào buổi (sáng|chiều|tối), Minh Anh/),
    ).toBeVisible();
    const fill = await page.evaluate(() => {
      const chat = document
        .querySelector(".lavie-chat")!
        .getBoundingClientRect();
      const bottom = document.elementFromPoint(187, window.innerHeight - 2);
      return {
        chatBottom: Math.round(chat.bottom),
        height: window.innerHeight,
        bottomInChat: Boolean(bottom?.closest(".lavie-chat")),
      };
    });
    expect(fill).toEqual({ chatBottom: 812, height: 812, bottomInChat: true });
    await evidence(page, "13-mobile-welcome");

    await ask(page, "#artifact-html Vẽ mô phỏng con lắc");
    await answered(page);
    // No auto-open on a phone: the card opens the Drawer.
    await expect(page.getByRole("dialog", { name: "Artifacts" })).toHaveCount(
      0,
    );
    const opener = card(page, "pendulum", 1);
    await opener.click();
    const drawer = page.getByRole("dialog", { name: "Artifacts" });
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole("heading", { name: "Chu kỳ con lắc" }),
    ).toBeVisible();
    await expect(
      frame(page).getByRole("heading", { name: "Chu kỳ con lắc" }),
    ).toBeVisible();
    await evidence(page, "14-mobile-drawer");
    await expectNoSeriousAxeViolations(page, "mobile artifact drawer");
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(page.locator("iframe.lavie-artifact-frame")).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});
