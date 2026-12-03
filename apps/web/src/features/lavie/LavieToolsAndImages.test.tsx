import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type {
  CurrentUser,
  LavieDailyUsage,
  LavieMessage,
  LavieThread,
  LavieThreadDetail,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { SessionProvider } from "../../app/session";
import { tenantCapabilityQueryKeys } from "../../app/tenantCapabilities";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import { utf8ByteLength } from "./lavieArtifactModel";
import type { LaviePythonOutcome, LaviePythonRound } from "./laviePythonTool";
import { lavieRunStore } from "./lavieRunController";
import { LavieWorkspace } from "./LavieWorkspace";

/**
 * LAVIE-06B: the browser `run_python` loop and 🎨 pictures on the real
 * workspace with a fixture API. The Pyodide round itself is replaced here
 * (it runs for real in e2e/lavie-06.spec.ts).
 */
const python = vi.hoisted(() => ({
  round: vi.fn<(round: LaviePythonRound) => Promise<LaviePythonOutcome>>(),
}));
vi.mock("./laviePythonTool", () => ({ runLaviePythonRound: python.round }));

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const questionID = "11111111-1111-4111-8111-111111111111";
const answerID = "22222222-2222-4222-8222-222222222222";
const imageID = "9b2f6c1e-3d4a-4b5c-8d6e-7f8091a2b3c4";
const csvID = "55555555-5555-4555-8555-555555555555";
const now = "2026-12-03T08:00:00Z";
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);

const session: CurrentUser = {
  user: {
    id: userID,
    email: "teacher@example.com",
    display_name: "Minh Anh",
    locale: "vi",
    timezone: "Asia/Ho_Chi_Minh",
  },
  active_tenant: {
    id: tenantID,
    slug: "tutorhub-test",
    name: "TutorHub Test",
    role: "teacher",
    is_active: true,
    status: "active",
    version: 1,
  },
  memberships: [],
  permissions: ["tenant.view"],
};

function capabilities(images: boolean): TenantCapabilities {
  const base = availableTenantCapabilities(tenantID);
  return {
    ...base,
    features: {
      ...base.features,
      lavie_ai: { configured_enabled: true, enabled: true },
      lavie_image_generation: { configured_enabled: images, enabled: images },
    },
  };
}

function usage(overrides: Partial<LavieDailyUsage> = {}): LavieDailyUsage {
  return {
    deep_runs: { limit: 5, used: 0 },
    images_out: { limit: 5, used: 1 },
    reset_at: new Date(Date.now() + 3 * 3_600_000).toISOString(),
    runs: { limit: 50, used: 1 },
    voice_seconds: { limit: 600, used: 0 },
    ...overrides,
  };
}

function message(overrides: Partial<LavieMessage>): LavieMessage {
  return {
    content: "#analyze Hãy thống kê dữ liệu",
    created_at: now,
    id: questionID,
    mode: "solve",
    model_alias: "standard",
    parent_message_id: null,
    role: "user",
    sibling_ids: [overrides.id ?? questionID],
    status: "complete",
    ...overrides,
  };
}

function thread(): LavieThread {
  return {
    created_at: now,
    current_leaf_message_id: answerID,
    default_mode: "solve",
    id: threadID,
    last_message_at: now,
    pinned_at: null,
    title: "Thống kê",
    title_source: "auto",
    updated_at: now,
    version: 2,
  };
}

const csv = {
  display_name: "diem-lop-9A.csv",
  id: csvID,
  kind: "text",
  media_type: "text/csv",
  size_bytes: 24,
  status: "ready",
  version: 1,
} as LavieMessage["attachments"] extends readonly (infer T)[] | undefined
  ? T
  : never;

const toolCode =
  "import csv\nprint(len(list(csv.reader(open('/data/data-1.csv'))))-1)";
const analysedAnswer = message({
  content: "| Số dòng | 3 |\n|---|---|\n\nDữ liệu có 3 dòng.",
  id: answerID,
  parent_message_id: questionID,
  role: "assistant",
  tool_executions: [
    {
      call_id: "call_analysis_1",
      code: toolCode,
      duration_ms: 12,
      purpose: "Tính thống kê mô tả",
      round: 1,
      status: "completed",
      stderr_excerpt: "",
      stdout_excerpt: "3\n",
      tool_name: "run_python",
    },
  ],
});

const pictureQuestion = message({ content: "Vẽ sơ đồ quang hợp" });
const pictureBefore = "Đây là sơ đồ quang hợp 🌿:";
const pictureAnswer = message({
  content: `${pictureBefore}\n[[image:${imageID}]]\nLá cây hấp thụ ánh sáng.`,
  generated_images: [
    {
      ai_generated: true,
      aspect_ratio: "16:9",
      height_px: 90,
      image_id: imageID,
      media_type: "image/png",
      message_offset: utf8ByteLength(pictureBefore),
      sha256: "a".repeat(64),
      size_bytes: 2048,
      width_px: 160,
    },
  ],
  id: answerID,
  parent_message_id: questionID,
  role: "assistant",
});

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
      ...headers,
    },
    status,
  });
}

function frame(name: string, data: unknown) {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** An SSE body: `first` at once, then `rest` once it resolves. */
function sse(request: Request, first: string[], rest?: Promise<string[]>) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const item of first) controller.enqueue(encoder.encode(item));
      request.signal.addEventListener("abort", () => {
        try {
          controller.error(new DOMException("Aborted", "AbortError"));
        } catch {
          // Already closed.
        }
      });
      if (!rest) {
        controller.close();
        return;
      }
      void rest.then((items) => {
        if (request.signal.aborted) return;
        for (const item of items) controller.enqueue(encoder.encode(item));
        controller.close();
      });
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "text/event-stream" },
    status: 200,
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const usageTotals = {
  cached_input_tokens: 0,
  cost_micros_usd: 1,
  input_tokens: 1,
  output_tokens: 1,
  reasoning_tokens: 0,
};

function started(user: LavieMessage, created = false) {
  return frame("run.started", {
    assistant_message_id: answerID,
    mode: "solve",
    model_alias: "standard",
    run_id: "33333333-3333-4333-8333-333333333333",
    thread_created: created,
    thread_id: threadID,
    user_message: user,
  });
}

interface Call {
  method: string;
  path: string;
  query: string;
  body: Record<string, unknown>;
  csrf: string | null;
}

type RunHandler = (request: Request, body: Record<string, unknown>) => Response;

function createApi(options: {
  detail?: LavieThreadDetail;
  run?: RunHandler;
  usage?: LavieDailyUsage;
  onToolResult?: (body: Record<string, unknown>) => void;
}) {
  const calls: Call[] = [];
  let detail = options.detail;
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1\//, "");
    const method = request.method;
    const text = method === "GET" ? "" : await request.clone().text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    calls.push({
      body,
      csrf: request.headers.get("X-CSRF-Token"),
      method,
      path,
      query: url.search,
    });
    if (path === "auth/csrf") return json({ csrf_token: "csrf-fixture" });
    if (
      method !== "GET" &&
      request.headers.get("X-CSRF-Token") !== "csrf-fixture"
    )
      return json(
        { code: "csrf", status: 403, title: "CSRF", type: "about:blank" },
        403,
      );
    const lavie = path.replace(`tenants/${tenantID}/lavie/`, "");
    if (lavie === "usage") return json(options.usage ?? usage());
    if (lavie === "threads" && method === "GET")
      return json({ items: detail ? [detail.thread] : [], next_cursor: null });
    if (lavie === `threads/${threadID}` && method === "GET" && detail)
      return json(detail);
    if (lavie === "runs" && method === "POST" && options.run)
      return options.run(request, body);
    if (lavie === `runs/${answerID}/tool-results` && method === "POST") {
      options.onToolResult?.(body);
      return new Response(null, { status: 204 });
    }
    if (/^runs\/[^/]+\/cancel$/.test(lavie))
      return new Response(null, { status: 204 });
    if (lavie === `images/${imageID}/download-capability`)
      return json({
        expires_at: new Date(Date.now() + 120_000).toISOString(),
        method: "GET",
        url: `/api/v1/tenants/${tenantID}/lavie/images/${imageID}/content?cap=${url.searchParams.get("disposition")}`,
      });
    if (lavie === `images/${imageID}/content`)
      return new Response(PNG, {
        headers: {
          "Content-Length": String(PNG.byteLength),
          "Content-Type": "image/png",
        },
        status: 200,
      });
    return json(
      { code: "not_found", status: 404, title: "x", type: "about:blank" },
      404,
    );
  });
  return {
    calls,
    fetchMock,
    runs: () =>
      calls.filter(
        (call) => call.method === "POST" && call.path.endsWith("/lavie/runs"),
      ),
    setDetail(next: LavieThreadDetail) {
      detail = next;
    },
    toolResults: () =>
      calls.filter((call) => call.path.endsWith("/tool-results")),
  };
}

function renderWorkspace(
  path: string,
  fetchMock: ReturnType<typeof vi.fn>,
  images = true,
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  queryClient.setQueryData(
    tenantCapabilityQueryKeys.detail(tenantID),
    capabilities(images),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="vi">
        <SessionProvider mode={{ kind: "static", currentUser: session }}>
          <MemoryRouter initialEntries={[path]}>
            <div className="conversations-page">
              <Routes>
                <Route
                  element={<LavieWorkspace />}
                  path="/app/messages/lavie"
                />
                <Route
                  element={<LavieWorkspace />}
                  path="/app/messages/lavie/:threadId"
                />
              </Routes>
            </div>
          </MemoryRouter>
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function composer() {
  return screen.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function type(text: string) {
  fireEvent.change(composer(), { target: { value: text } });
}

/** The visible chip of an active 🎨 request (a hidden copy names it too). */
function chip(ratio: string) {
  return screen.getByText(`🎨 Tạo ảnh · ${ratio}`, {
    selector: ".lavie-image-mode__label",
  });
}

function queryChip(ratio: string) {
  return screen.queryByText(`🎨 Tạo ảnh · ${ratio}`, {
    selector: ".lavie-image-mode__label",
  });
}

function imageToggle() {
  return screen.getByRole("button", { name: "Tạo ảnh minh họa bằng AI" });
}

function threadPath() {
  return `/app/messages/lavie/${threadID}`;
}

const blobURLs = { created: 0, revoked: 0 };

beforeEach(() => {
  blobURLs.created = 0;
  blobURLs.revoked = 0;
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: () => {
      blobURLs.created += 1;
      return `blob:lavie-test-${blobURLs.created}`;
    },
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: () => {
      blobURLs.revoked += 1;
    },
  });
});

afterEach(() => {
  cleanup();
  lavieRunStore.clear();
  vi.unstubAllGlobals();
  python.round.mockReset();
  window.sessionStorage.clear();
});

describe("LAVIE-06B run_python tool loop", () => {
  it("runs the round in the browser, posts the result and shows the card", async () => {
    const toolPosted = deferred<string[]>();
    const round = deferred<LaviePythonOutcome>();
    python.round.mockImplementation(() => round.promise);
    const user = message({ attachments: [csv] });
    const api = createApi({
      onToolResult: () =>
        toolPosted.resolve([
          frame("text.delta", {
            seq: 0,
            text: "| Số dòng | 3 |\n|---|---|\n\nDữ liệu có 3 dòng.",
          }),
          frame("run.completed", {
            assistant_message: analysedAnswer,
            finish_reason: "stop",
            status: "complete",
            usage: usageTotals,
          }),
        ]),
      run: (request) =>
        sse(
          request,
          [
            started(user, true),
            frame("tool.call", {
              call_id: "call_analysis_1",
              input: { code: toolCode, purpose: "Tính thống kê mô tả" },
              name: "run_python",
              round: 1,
            }),
          ],
          toolPosted.promise,
        ),
    });
    api.setDetail({ messages: [user, analysedAnswer], thread: thread() });
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    type("#analyze Hãy thống kê dữ liệu");
    fireEvent.keyDown(composer(), { key: "Enter" });

    // Live progress: purpose and round while the browser runs it.
    expect(
      await screen.findByText("🐍 Đang phân tích dữ liệu bằng Python…", {
        selector: ".lavie-tool__title",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Lượt 1/3").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Tính thống kê mô tả").length).toBeGreaterThan(
      0,
    );
    const runBody = api.runs()[0]?.body;
    expect(runBody).toMatchObject({ client_tools: ["run_python"] });
    expect(runBody).not.toHaveProperty("image_generation");

    await waitFor(() => expect(python.round).toHaveBeenCalledTimes(1));
    const input = python.round.mock.calls[0]![0];
    expect(input.code).toBe(toolCode);
    expect(input.tenantID).toBe(tenantID);
    expect(input.frameTitle).toBe("Hộp cát chạy Python của Lavie");
    expect(input.attachments.map((file) => file.id)).toEqual([csvID]);
    expect(input.signal.aborted).toBe(false);

    round.resolve({
      result: {
        duration_ms: 12,
        status: "completed",
        stderr: "",
        stdout: "3\n",
      },
      truncated: false,
    });

    await waitFor(() => expect(api.toolResults()).toHaveLength(1));
    const posted = api.toolResults()[0]!;
    // Only the result: no file name, no cookie, the CSRF header only.
    expect(posted.body).toEqual({
      call_id: "call_analysis_1",
      duration_ms: 12,
      status: "completed",
      stderr: "",
      stdout: "3\n",
    });
    expect(posted.csrf).toBe("csrf-fixture");
    expect(JSON.stringify(posted.body)).not.toContain("diem-lop");

    expect(
      await screen.findByText("🐍 Đã phân tích dữ liệu bằng Python"),
    ).toBeInTheDocument();
    expect(await screen.findByText("Dữ liệu có 3 dòng.")).toBeInTheDocument();
    // Collapsed by default; opening shows purpose, code and output.
    const card = document.querySelector<HTMLDetailsElement>(".lavie-tool")!;
    expect(card.open).toBe(false);
    fireEvent.click(
      within(card).getByText("🐍 Đã phân tích dữ liệu bằng Python"),
    );
    expect(card.querySelector(".lavie-tool__code")).toHaveTextContent(
      "import csv",
    );
    expect(card.querySelector(".lavie-tool__output")).toHaveTextContent("3");
    expect(python.round).toHaveBeenCalledTimes(1);
  });

  it("shows saved rounds from history without running them again", async () => {
    const api = createApi({
      detail: { messages: [message({}), analysedAnswer], thread: thread() },
    });
    renderWorkspace(threadPath(), api.fetchMock);
    expect(
      await screen.findByText("🐍 Đã phân tích dữ liệu bằng Python"),
    ).toBeInTheDocument();
    const card = document.querySelector<HTMLDetailsElement>(".lavie-tool")!;
    expect(within(card).getByText("Lượt 1/3 · 0,01 giây")).toBeInTheDocument();
    expect(card.querySelector(".lavie-tool__output")).toHaveTextContent("3");
    expect(python.round).not.toHaveBeenCalled();
    expect(api.toolResults()).toHaveLength(0);
  });

  it("cancels a round on Stop and posts nothing", async () => {
    python.round.mockImplementation(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => reject(new Error("abort")));
        }),
    );
    const api = createApi({
      detail: { messages: [message({}), analysedAnswer], thread: thread() },
      run: (request) =>
        sse(
          request,
          [
            started(message({ id: "66666666-6666-4666-8666-666666666666" })),
            frame("tool.call", {
              call_id: "call_analysis_2",
              input: { code: "print(1)" },
              name: "run_python",
              round: 1,
            }),
          ],
          new Promise<string[]>(() => undefined),
        ),
    });
    renderWorkspace(threadPath(), api.fetchMock);
    await screen.findByText("🐍 Đã phân tích dữ liệu bằng Python");
    type("Tính lại giúp em");
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() => expect(python.round).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Dừng" }));
    await waitFor(() =>
      expect(python.round.mock.calls[0]![0].signal.aborted).toBe(true),
    );
    expect(api.toolResults()).toHaveLength(0);
  });
});

describe("LAVIE-06B 🎨 pictures", () => {
  it("shows 🎨 only while lavie_image_generation is on", async () => {
    const api = createApi({
      detail: {
        messages: [
          message({ content: "#image Vẽ sơ đồ quang hợp" }),
          message({
            content:
              "Gợi ý mô tả ảnh: một hình minh họa cho bài học. Chọn 🎨 Tạo ảnh để xác nhận.",
            id: answerID,
            parent_message_id: questionID,
            role: "assistant",
          }),
        ],
        thread: thread(),
      },
    });
    renderWorkspace(threadPath(), api.fetchMock, false);
    await screen.findByText(/Chọn 🎨 Tạo ảnh để xác nhận\./);
    expect(
      screen.queryByRole("button", { name: "Tạo ảnh minh họa bằng AI" }),
    ).toBeNull();
    expect(screen.queryByText("🎨 Tạo ảnh minh họa")).toBeNull();
  });

  it("confirms a suggestion: the question goes back with 🎨 on", async () => {
    const api = createApi({
      detail: {
        messages: [
          message({ content: "#image Vẽ sơ đồ quang hợp" }),
          message({
            content:
              "Gợi ý mô tả ảnh: một hình minh họa cho bài học. Chọn 🎨 Tạo ảnh để xác nhận.",
            id: answerID,
            parent_message_id: questionID,
            role: "assistant",
          }),
        ],
        thread: thread(),
      },
    });
    renderWorkspace(threadPath(), api.fetchMock);
    const confirm = await screen.findByRole("button", {
      name: "Tạo ảnh minh họa: đưa câu hỏi vào ô nhập và bật chế độ tạo ảnh",
    });
    await waitFor(() => expect(confirm).not.toHaveAttribute("aria-disabled"));
    fireEvent.click(confirm);
    expect(composer()).toHaveValue("#image Vẽ sơ đồ quang hợp");
    expect(chip("1:1")).toBeInTheDocument();
    expect(imageToggle()).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(composer()).toHaveFocus());
    // Nothing was sent: the user still confirms with Send.
    expect(api.runs()).toHaveLength(0);
  });

  it("creates a 16:9 picture, then opens, downloads, regenerates and edits it", async () => {
    const generated = deferred<string[]>();
    let attempt = 0;
    const api = createApi({
      run: (request) => {
        attempt += 1;
        if (attempt > 1)
          return json(
            {
              code: "lavie_unavailable",
              status: 503,
              title: "x",
              type: "about:blank",
            },
            503,
          );
        return sse(
          request,
          [
            started(pictureQuestion, true),
            frame("image.started", { aspect_ratio: "16:9", image_id: imageID }),
          ],
          generated.promise,
        );
      },
    });
    api.setDetail({
      messages: [pictureQuestion, pictureAnswer],
      thread: thread(),
    });
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    await waitFor(() =>
      expect(imageToggle()).not.toHaveAttribute("aria-disabled"),
    );
    fireEvent.click(imageToggle());
    expect(chip("1:1")).toBeInTheDocument();
    expect(screen.getByText("Còn 4/5 ảnh hôm nay")).toBeInTheDocument();
    const ratios = screen.getByRole("radiogroup", { name: "Tỉ lệ ảnh" });
    fireEvent.click(
      within(ratios).getByRole("radio", { name: "16:9 · Ngang" }),
    );
    expect(chip("16:9")).toBeInTheDocument();
    // Keyboard: arrows move the choice.
    const landscape = within(ratios).getByRole("radio", {
      name: "16:9 · Ngang",
    });
    fireEvent.keyDown(landscape, { key: "ArrowRight" });
    expect(chip("9:16")).toBeInTheDocument();
    fireEvent.keyDown(
      within(ratios).getByRole("radio", { name: "9:16 · Dọc" }),
      { key: "ArrowLeft" },
    );
    expect(landscape).toHaveAttribute("aria-checked", "true");
    // A picture needs a description.
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled();
    type("Vẽ sơ đồ quang hợp");
    fireEvent.keyDown(composer(), { key: "Enter" });

    expect(
      await screen.findByText("Đang tạo ảnh minh họa…"),
    ).toBeInTheDocument();
    expect(
      document.querySelector('.lavie-gen-image[data-state="generating"]'),
    ).toHaveAttribute("data-ratio", "16:9");
    const body = api.runs()[0]?.body;
    expect(body).toMatchObject({
      action: "send",
      image_generation: { aspect_ratio: "16:9" },
      text: "Vẽ sơ đồ quang hợp",
    });
    expect(body).not.toHaveProperty("client_tools");
    // 🎨 is used up by the question.
    expect(queryChip("16:9")).toBeNull();

    generated.resolve([
      frame("image.completed", {
        ai_generated: true,
        aspect_ratio: "16:9",
        height_px: 90,
        image_id: imageID,
        media_type: "image/png",
        sha256: "a".repeat(64),
        size_bytes: 2048,
        width_px: 160,
      }),
      frame("text.delta", { seq: 1, text: pictureAnswer.content }),
      frame("run.completed", {
        assistant_message: pictureAnswer,
        finish_reason: "stop",
        status: "complete",
        usage: usageTotals,
      }),
    ]);

    const open = await screen.findByRole("button", {
      name: "Phóng to ảnh do AI tạo",
    });
    expect(screen.queryByText("Đang tạo ảnh minh họa…")).toBeNull();
    const card = open.closest("figure")!;
    expect(within(card).getByText("✨ Ảnh do AI tạo")).toBeInTheDocument();
    expect(
      within(card).getByText("160×90 px · 16:9 · 2 KB"),
    ).toBeInTheDocument();
    expect(
      within(card).getByRole("img", {
        name: "Hình minh họa do AI tạo, tỉ lệ 16:9",
      }),
    ).toHaveAttribute("src", expect.stringMatching(/^blob:lavie-test-/));
    expect(
      api.calls.some(
        (call) =>
          call.path.endsWith(`images/${imageID}/download-capability`) &&
          call.query === "?disposition=inline",
      ),
    ).toBe(true);
    expect(screen.getByText("Lá cây hấp thụ ánh sáng.")).toBeInTheDocument();
    // The token itself is never shown.
    expect(document.body.textContent).not.toContain("[[image:");

    // Lightbox: Escape closes it and focus goes back to the picture.
    fireEvent.click(open);
    const dialog = await screen.findByRole("dialog", {
      name: "Ảnh do AI tạo · 16:9",
    });
    expect(within(dialog).getByText("✨ Ảnh do AI tạo")).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(open).toHaveFocus());

    // Download: an attachment capability and a PNG named by the picture.
    const clicked: string[] = [];
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push(this.download);
      });
    fireEvent.click(
      within(card).getByRole("button", {
        name: "Tải ảnh do AI tạo xuống (PNG)",
      }),
    );
    await waitFor(() => expect(clicked).toEqual(["lavie-image-9b2f6c1e.png"]));
    expect(
      api.calls.some((call) => call.query === "?disposition=attachment"),
    ).toBe(true);
    click.mockRestore();

    // Regenerate: the same picture request again, at its ratio.
    const regenerate = within(card).getByRole("button", {
      name: "Tạo lại ảnh với tỉ lệ 16:9",
    });
    await waitFor(() =>
      expect(regenerate).not.toHaveAttribute("aria-disabled"),
    );
    fireEvent.click(regenerate);
    await waitFor(() => expect(api.runs()).toHaveLength(2));
    expect(api.runs()[1]?.body).toMatchObject({
      action: "regenerate",
      image_generation: { aspect_ratio: "16:9" },
      parent_message_id: answerID,
    });
    expect(api.runs()[1]?.body).not.toHaveProperty("client_tools");

    // Edit: the question back in the composer with 🎨 16:9 on.
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Sửa mô tả rồi tạo ảnh mới",
      }),
    );
    expect(composer()).toHaveValue("Vẽ sơ đồ quang hợp");
    expect(chip("16:9")).toBeInTheDocument();
    await waitFor(() => expect(composer()).toHaveFocus());
  });

  it("locks 🎨 when no picture is left and keeps the draft", async () => {
    const api = createApi({
      usage: usage({ images_out: { limit: 5, used: 5 } }),
    });
    renderWorkspace("/app/messages/lavie", api.fetchMock);
    type("Vẽ chu trình nước");
    await waitFor(() =>
      expect(imageToggle()).toHaveAttribute(
        "data-tooltip",
        expect.stringMatching(/dùng hết 5 lượt/),
      ),
    );
    expect(imageToggle()).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(imageToggle());
    expect(
      await screen.findByText(
        /^Bạn đã dùng hết 5 lượt tạo ảnh hôm nay\. Lượt mới có lại lúc \d{2}:\d{2}\.$/,
        { selector: "p" },
      ),
    ).toBeInTheDocument();
    expect(imageToggle()).toHaveAttribute("aria-pressed", "false");
    expect(composer()).toHaveValue("Vẽ chu trình nước");
    expect(api.runs()).toHaveLength(0);
  });

  it("locks 🎨 during an exam", async () => {
    const api = createApi({
      usage: usage({
        active_exam_lock: {
          class_id: "77777777-7777-4777-8777-777777777777",
          class_title: "Sinh 9A",
          mode: "locked",
          remaining_seconds: 1800,
          until: new Date(Date.now() + 1_800_000).toISOString(),
        },
      }),
    });
    renderWorkspace("/app/messages/lavie", api.fetchMock);
    await waitFor(() =>
      expect(imageToggle()).toHaveAttribute(
        "data-tooltip",
        "Không thể tạo ảnh trong giờ kiểm tra.",
      ),
    );
    expect(imageToggle()).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(imageToggle());
    expect(
      await screen.findByText("Không thể tạo ảnh trong giờ kiểm tra.", {
        selector: "p",
      }),
    ).toBeInTheDocument();
  });

  it("keeps text, 🎨 and the ratio when the picture cannot start", async () => {
    const api = createApi({
      run: () =>
        json(
          {
            code: "quota_exceeded",
            status: 429,
            title: "Too Many Requests",
            type: "about:blank",
          },
          429,
          { "Retry-After": "60" },
        ),
    });
    renderWorkspace("/app/messages/lavie", api.fetchMock);
    await waitFor(() =>
      expect(imageToggle()).not.toHaveAttribute("aria-disabled"),
    );
    fireEvent.click(imageToggle());
    fireEvent.click(screen.getByRole("radio", { name: "9:16 · Dọc" }));
    type("Vẽ tế bào thực vật");
    const usageReads = () =>
      api.calls.filter((call) => call.path.endsWith("/lavie/usage")).length;
    const before = usageReads();
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() => expect(api.runs()).toHaveLength(1));
    await waitFor(() => expect(composer()).toHaveValue("Vẽ tế bào thực vật"));
    expect(chip("9:16")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "9:16 · Dọc" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.queryByText("Đang tạo ảnh minh họa…")).toBeNull();
    // Only 🎨 is out: usage is read again, and no run-wide countdown
    // holds back ordinary questions.
    await waitFor(() => expect(usageReads()).toBeGreaterThan(before));
    expect(screen.queryByText(/Có thể gửi lại sau/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tắt chế độ tạo ảnh" }));
    expect(screen.getByRole("button", { name: "Gửi" })).toBeEnabled();
  });

  it("removes the placeholder and shows the reason when a picture is blocked", async () => {
    const blocked = message({
      content: "Lavie không thể tạo hình ảnh này.",
      id: answerID,
      parent_message_id: questionID,
      role: "assistant",
      status: "blocked",
    });
    const question = message({ content: "#unsafe-image Vẽ cảnh bạo lực" });
    const release = deferred<string[]>();
    const api = createApi({
      run: (request) =>
        sse(request, [started(question, true)], release.promise),
    });
    api.setDetail({ messages: [question, blocked], thread: thread() });
    renderWorkspace("/app/messages/lavie", api.fetchMock);
    await waitFor(() =>
      expect(imageToggle()).not.toHaveAttribute("aria-disabled"),
    );
    fireEvent.click(imageToggle());
    type("#unsafe-image Vẽ cảnh bạo lực");
    fireEvent.keyDown(composer(), { key: "Enter" });
    expect(
      await screen.findByText("Đang tạo ảnh minh họa…"),
    ).toBeInTheDocument();
    release.resolve([
      frame("text.delta", { seq: 0, text: blocked.content }),
      frame("run.completed", {
        assistant_message: blocked,
        finish_reason: "content_filter",
        status: "blocked",
        usage: usageTotals,
      }),
    ]);
    expect(
      await screen.findByText(
        "Lavie dừng câu trả lời này để giữ an toàn cho bạn.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Lavie không thể tạo hình ảnh này."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Đang tạo ảnh minh họa…")).toBeNull();
    expect(document.querySelector(".lavie-gen-image")).toBeNull();
  });
});
