import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type {
  CurrentUser,
  LavieMessage,
  LavieThread,
  LavieThreadDetail,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { SessionProvider } from "../../app/session";
import { tenantCapabilityQueryKeys } from "../../app/tenantCapabilities";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import { lavieRunStore } from "./lavieRunController";
import { LavieWorkspace } from "./LavieWorkspace";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const userMessageID = "11111111-1111-4111-8111-111111111111";
const assistantID = "22222222-2222-4222-8222-222222222222";
const now = "2026-12-02T08:00:00Z";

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

function capabilities(): TenantCapabilities {
  const base = availableTenantCapabilities(tenantID);
  return {
    ...base,
    features: {
      ...base.features,
      lavie_ai: { configured_enabled: true, enabled: true },
    },
  };
}

function message(overrides: Partial<LavieMessage>): LavieMessage {
  return {
    id: userMessageID,
    parent_message_id: null,
    role: "user",
    status: "complete",
    mode: "solve",
    model_alias: "standard",
    content: "Giải x^2 = 4",
    created_at: now,
    sibling_ids: [overrides.id ?? userMessageID],
    ...overrides,
  };
}

function thread(overrides: Partial<LavieThread> = {}): LavieThread {
  return {
    id: threadID,
    title: "Phương trình bậc hai",
    title_source: "auto",
    default_mode: "solve",
    pinned_at: null,
    current_leaf_message_id: assistantID,
    last_message_at: now,
    created_at: now,
    updated_at: now,
    version: 3,
    ...overrides,
  };
}

const userTurn = message({});
const answerTurn = message({
  id: assistantID,
  parent_message_id: userMessageID,
  role: "assistant",
  content: "Nghiệm là **x = ±2**.",
});

function json(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
      ...headers,
    },
  });
}

function frame(name: string, data: unknown) {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** An SSE body; `hold` keeps it open until the request is aborted. */
function sse(request: Request, frames: string[], hold = false) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const item of frames) controller.enqueue(encoder.encode(item));
      if (!hold) controller.close();
      else
        request.signal.addEventListener("abort", () =>
          controller.error(new DOMException("Aborted", "AbortError")),
        );
    },
  });
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

const usage = {
  runs: { used: 1, limit: 50 },
  deep_runs: { used: 0, limit: 5 },
  reset_at: "2026-12-03T00:00:00+07:00",
};

interface Call {
  method: string;
  path: string;
  body: unknown;
}

type RunHandler = (request: Request, body: Record<string, unknown>) => Response;

function createApi(options: {
  detail?: LavieThreadDetail;
  run?: RunHandler;
  branch?: (messageID: string) => LavieThreadDetail;
}) {
  const calls: Call[] = [];
  let detail = options.detail;
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1\//, "");
    const method = request.method;
    const text = method === "GET" ? "" : await request.clone().text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    calls.push({ body, method, path });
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
    if (lavie === "usage") return json(usage);
    if (lavie === "threads" && method === "GET")
      return json({ items: detail ? [detail.thread] : [], next_cursor: null });
    if (lavie === "runs" && method === "POST" && options.run)
      return options.run(request, body);
    if (/^runs\/[^/]+\/cancel$/.test(lavie))
      return new Response(null, { status: 204 });
    if (/^messages\/[^/]+\/feedback$/.test(lavie))
      return new Response(null, { status: 204 });
    if (lavie === `threads/${threadID}/branch` && options.branch) {
      detail = options.branch(String(body.message_id));
      return json(detail);
    }
    if (lavie === `threads/${threadID}` && method === "GET" && detail)
      return json(detail);
    return json(
      {
        code: "not_found",
        status: 404,
        title: "Not found",
        type: "about:blank",
      },
      404,
    );
  });
  return {
    calls,
    fetchMock,
    setDetail(next: LavieThreadDetail) {
      detail = next;
    },
  };
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function renderWorkspace(path: string, fetchMock: ReturnType<typeof vi.fn>) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  queryClient.setQueryData(
    tenantCapabilityQueryKeys.detail(tenantID),
    capabilities(),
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
            <LocationProbe />
          </MemoryRouter>
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

function composer() {
  return screen.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

function type(text: string) {
  fireEvent.change(composer(), { target: { value: text } });
}

function liveRegion() {
  return document.querySelector('[aria-live="polite"]');
}

const started = {
  run_id: "33333333-3333-4333-8333-333333333333",
  thread_id: threadID,
  thread_created: true,
  assistant_message_id: assistantID,
  mode: "solve",
  model_alias: "standard",
  user_message: userTurn,
};

describe("LavieWorkspace", () => {
  afterEach(() => {
    cleanup();
    lavieRunStore.clear();
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it("greets on the client and offers four role-based starters", async () => {
    const api = createApi({});
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    expect(await screen.findByText(/Minh Anh/)).toBeInTheDocument();
    // LAVIE-UI-REDESIGN-01: one greeting line, no second subtitle.
    expect(
      screen.queryByText("Hôm nay mình cùng chuẩn bị bài gì nhé?"),
    ).not.toBeInTheDocument();
    const starters = within(
      screen.getByRole("list", { name: "Gợi ý để bắt đầu" }),
    );
    expect(starters.getAllByRole("button")).toHaveLength(4);
    fireEvent.click(
      starters.getByRole("button", { name: /Soạn dàn ý bài giảng/ }),
    );
    expect(composer()).toHaveValue(
      "Soạn dàn ý bài giảng 45 phút về chủ đề … cho học sinh lớp …, có mục tiêu, hoạt động và câu hỏi kiểm tra.",
    );
    expect(
      screen.getByText(
        "Lavie là AI và có thể nhầm lẫn. Hãy kiểm tra lại các thông tin quan trọng.",
      ),
    ).toBeInTheDocument();
    // Nothing is created on the server before the first message.
    expect(api.calls.some((call) => call.method !== "GET")).toBe(false);
  });

  it("creates the thread on first send, streams, and moves to its URL", async () => {
    const api = createApi({
      run: (request) =>
        sse(request, [
          ": ka\n\n",
          frame("run.started", started),
          frame("text.delta", { seq: 0, text: "Nghiệm là " }),
          frame("text.delta", { seq: 1, text: "**x = ±2**." }),
          frame("thread.updated", {
            thread_id: threadID,
            title: "Phương trình bậc hai",
          }),
          frame("run.completed", {
            status: "complete",
            finish_reason: "stop",
            usage: {
              input_tokens: 1,
              cached_input_tokens: 0,
              output_tokens: 1,
              reasoning_tokens: 0,
              cost_micros_usd: 1,
            },
            assistant_message: answerTurn,
          }),
        ]),
    });
    api.setDetail({ thread: thread(), messages: [userTurn, answerTurn] });
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    type("Giải x^2 = 4");
    fireEvent.keyDown(composer(), { key: "Enter" });

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        `/app/messages/lavie/${threadID}`,
      ),
    );
    expect(await screen.findByText("x = ±2")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Phương trình bậc hai" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(liveRegion()).toHaveTextContent("Lavie đã trả lời xong"),
    );
    const run = api.calls.find((call) => call.path.endsWith("/lavie/runs"));
    expect(run?.body).toMatchObject({
      action: "send",
      mode: "solve",
      text: "Giải x^2 = 4",
    });
    expect(run?.body).toHaveProperty("client_thread_id");
    expect(run?.body).toHaveProperty("idempotency_key");
    expect(run?.body).not.toHaveProperty("thread_id");
    expect(composer()).toHaveValue("");
    expect(composer()).toHaveFocus();
  });

  it("keeps the typed text and counts down on 429 without touching localStorage", async () => {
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
          { "Retry-After": "90" },
        ),
    });
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    type("Câu hỏi riêng tư của em");
    fireEvent.keyDown(composer(), { key: "Enter" });

    await waitFor(() =>
      expect(document.querySelector(".lavie-notice")).toHaveTextContent(
        "Bạn đã dùng hết lượt hỏi Lavie hiện tại.",
      ),
    );
    expect(liveRegion()).toHaveTextContent(
      "Bạn đã dùng hết lượt hỏi Lavie hiện tại.",
    );
    expect(composer()).toHaveValue("Câu hỏi riêng tư của em");
    expect(
      screen.getAllByText(/Có thể gửi lại sau 1:(30|29)\./).length,
    ).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled();

    const session = Object.keys(window.sessionStorage).map(
      (key) => window.sessionStorage.getItem(key) ?? "",
    );
    expect(
      session.some((value) => value.includes("Câu hỏi riêng tư của em")),
    ).toBe(true);
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index) ?? "";
      expect(window.localStorage.getItem(key) ?? "").not.toContain("Câu hỏi");
    }
  });

  it("retries a failed send with the same idempotency key", async () => {
    let attempt = 0;
    const api = createApi({
      run: (request) => {
        attempt += 1;
        if (attempt === 1) throw new TypeError("Failed to fetch");
        return sse(request, [
          frame("run.started", started),
          frame("run.completed", {
            status: "complete",
            finish_reason: "stop",
            usage: {
              input_tokens: 1,
              cached_input_tokens: 0,
              output_tokens: 1,
              reasoning_tokens: 0,
              cost_micros_usd: 1,
            },
            assistant_message: answerTurn,
          }),
        ]);
      },
    });
    api.setDetail({ thread: thread(), messages: [userTurn, answerTurn] });
    renderWorkspace("/app/messages/lavie", api.fetchMock);

    type("Giải x^2 = 4");
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() =>
      expect(document.querySelector(".lavie-notice")).toHaveTextContent(
        "Chưa gửi được. Kiểm tra kết nối rồi thử lại.",
      ),
    );
    expect(composer()).toHaveValue("Giải x^2 = 4");

    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(threadID),
    );
    const runs = api.calls.filter((call) => call.path.endsWith("/lavie/runs"));
    expect(runs).toHaveLength(2);
    expect(runs[1]?.body).toEqual(runs[0]?.body);
  });

  it("stops a streaming answer: aborts, calls cancel and keeps the text", async () => {
    const interrupted = {
      ...answerTurn,
      content: "Bước 1",
      status: "interrupted" as const,
    };
    const api = createApi({
      detail: {
        thread: thread({ current_leaf_message_id: assistantID }),
        messages: [userTurn, answerTurn],
      },
      run: (request) =>
        sse(
          request,
          [
            frame("run.started", {
              ...started,
              thread_created: false,
              assistant_message_id: "44444444-4444-4444-8444-444444444444",
              user_message: message({
                id: "55555555-5555-4555-8555-555555555555",
                parent_message_id: assistantID,
                content: "Câu tiếp",
              }),
            }),
            frame("text.delta", { seq: 0, text: "Bước 1" }),
          ],
          true,
        ),
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);
    expect(await screen.findByText("x = ±2")).toBeInTheDocument();

    type("Câu tiếp");
    fireEvent.keyDown(composer(), { key: "Enter" });
    expect(await screen.findByText("Bước 1")).toBeInTheDocument();
    const runBody = api.calls.find((call) =>
      call.path.endsWith("/lavie/runs"),
    )?.body;
    expect(runBody).toMatchObject({
      action: "send",
      parent_message_id: assistantID,
      thread_id: threadID,
    });

    api.setDetail({
      thread: thread(),
      messages: [
        userTurn,
        answerTurn,
        message({
          id: "55555555-5555-4555-8555-555555555555",
          parent_message_id: assistantID,
          content: "Câu tiếp",
        }),
        { ...interrupted, id: "44444444-4444-4444-8444-444444444444" },
      ],
    });
    fireEvent.keyDown(composer(), { key: "Escape" });

    await waitFor(() =>
      expect(
        api.calls.some((call) =>
          call.path.endsWith(
            "/runs/44444444-4444-4444-8444-444444444444/cancel",
          ),
        ),
      ).toBe(true),
    );
    expect(await screen.findAllByText("Đã dừng phản hồi")).not.toHaveLength(0);
    expect(screen.getByText("Bước 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gửi" })).toBeInTheDocument();
  });

  it("switches branches with ‹ n/m › and regenerates the answer", async () => {
    const otherUser = message({
      id: "66666666-6666-4666-8666-666666666666",
      content: "Giải x^2 = 9",
      sibling_ids: [userMessageID, "66666666-6666-4666-8666-666666666666"],
    });
    const otherAnswer = message({
      id: "77777777-7777-4777-8777-777777777777",
      parent_message_id: otherUser.id,
      role: "assistant",
      content: "Nghiệm là x = ±3.",
    });
    const branchedUser = {
      ...userTurn,
      sibling_ids: [userMessageID, otherUser.id],
    };
    const api = createApi({
      detail: { thread: thread(), messages: [branchedUser, answerTurn] },
      branch: () => ({
        thread: thread({ version: 4 }),
        messages: [otherUser, otherAnswer],
      }),
      run: (request) => sse(request, [], true),
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);

    const versions = await screen.findByRole("group", {
      name: "Phiên bản 1 trên 2",
    });
    fireEvent.click(
      within(versions).getByRole("button", { name: "Phiên bản sau" }),
    );
    expect(await screen.findByText("Nghiệm là x = ±3.")).toBeInTheDocument();
    expect(
      api.calls.find((call) => call.path.endsWith("/branch"))?.body,
    ).toEqual({ message_id: otherUser.id });
    expect(
      screen.getByRole("group", { name: "Phiên bản 2 trên 2" }),
    ).toBeInTheDocument();

    const answer = screen.getByText("Nghiệm là x = ±3.").closest("article");
    expect(answer).not.toBeNull();
    fireEvent.click(
      within(answer as HTMLElement).getByRole("button", { name: "Thử lại" }),
    );
    await waitFor(() =>
      expect(
        api.calls.find((call) => call.path.endsWith("/lavie/runs"))?.body,
      ).toMatchObject({
        action: "regenerate",
        parent_message_id: otherAnswer.id,
        thread_id: threadID,
      }),
    );
  });

  it("edits a question inline into a new branch", async () => {
    const api = createApi({
      detail: { thread: thread(), messages: [userTurn, answerTurn] },
      run: (request) => sse(request, [], true),
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);

    const question = (await screen.findByText("Giải x^2 = 4")).closest(
      "article",
    );
    fireEvent.click(
      within(question as HTMLElement).getByRole("button", { name: "Sửa" }),
    );
    const editor = screen.getByRole("textbox", { name: "Sửa câu hỏi" });
    expect(editor).toHaveFocus();
    fireEvent.keyDown(editor, { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "Sửa câu hỏi" })).toBeNull();

    fireEvent.click(
      within(question as HTMLElement).getByRole("button", { name: "Sửa" }),
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Sửa câu hỏi" }), {
      target: { value: "Giải x^2 = 16" },
    });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Sửa câu hỏi" }), {
      key: "Enter",
    });
    await waitFor(() =>
      expect(
        api.calls.find((call) => call.path.endsWith("/lavie/runs"))?.body,
      ).toMatchObject({
        action: "edit",
        parent_message_id: userMessageID,
        text: "Giải x^2 = 16",
        thread_id: threadID,
      }),
    );
    expect(await screen.findByText("Giải x^2 = 16")).toBeInTheDocument();
  });

  it("rates answers and offers quick reasons after thumbs down", async () => {
    const api = createApi({
      detail: { thread: thread(), messages: [userTurn, answerTurn] },
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);

    fireEvent.click(
      await screen.findByRole("button", { name: "Câu trả lời chưa tốt" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Quá tắt" }));
    await waitFor(() =>
      expect(
        api.calls
          .filter((call) =>
            call.path.endsWith(`/messages/${assistantID}/feedback`),
          )
          .map((call) => call.body),
      ).toEqual([{ rating: -1 }, { rating: -1, reason: "too_short" }]),
    );
  });

  it("lets go of the bottom when the reader scrolls up and offers a jump button", async () => {
    const api = createApi({
      detail: { thread: thread(), messages: [userTurn, answerTurn] },
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);
    const scroller = await screen.findByRole("region", {
      name: "Nội dung cuộc trò chuyện",
    });
    const scrollTo = vi.fn();
    Object.assign(scroller, { scrollTo });
    Object.defineProperties(scroller, {
      clientHeight: { configurable: true, value: 400 },
      scrollHeight: { configurable: true, value: 2000 },
      scrollTop: { configurable: true, value: 1600, writable: true },
    });

    act(() => {
      scroller.scrollTop = 1500;
      scroller.dispatchEvent(new Event("scroll"));
    });
    const jump = await screen.findByRole("button", {
      name: "Xuống nội dung mới nhất",
    });

    act(() => {
      scroller.scrollTop = 1560;
      scroller.dispatchEvent(new Event("scroll"));
    });
    expect(
      screen.queryByRole("button", { name: "Xuống nội dung mới nhất" }),
    ).toBeNull();

    act(() => {
      scroller.scrollTop = 900;
      scroller.dispatchEvent(new Event("scroll"));
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Xuống nội dung mới nhất" }),
    );
    expect(scrollTo).toHaveBeenCalledWith(
      expect.objectContaining({ top: 2000 }),
    );
    expect(jump).not.toBeInTheDocument();
  });
});

// LAVIE-SIDEBAR-02: the Claude / ChatGPT sidebar and its icon rail.
describe("LavieWorkspace sidebar", () => {
  afterEach(() => {
    cleanup();
    lavieRunStore.clear();
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  function workspace() {
    return document.querySelector(".lavie-workspace");
  }

  it("collapses into an icon rail whose search opens the search panel", async () => {
    // Focus opens the rail tooltip, whose arrow measures itself; jsdom has
    // no ResizeObserver.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const api = createApi({
      detail: { thread: thread(), messages: [userTurn, answerTurn] },
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);
    const history = await screen.findByRole("navigation", {
      name: "Lịch sử trò chuyện",
    });
    const recents = await within(history).findByRole("region", {
      name: "Gần đây",
    });
    expect(
      within(recents).getByRole("link", { name: "Phương trình bậc hai" }),
    ).toBeInTheDocument();
    // LAVIE-SEARCH-01: a Search row like Claude's, no search field.
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(
      within(history).getByRole("button", { name: "Tìm kiếm" }),
    ).toHaveAttribute("aria-keyshortcuts", "Control+K Meta+K");

    fireEvent.click(
      within(history).getByRole("button", { name: "Thu gọn lịch sử" }),
    );
    expect(workspace()).toHaveAttribute("data-history", "closed");
    expect(workspace()).toHaveAttribute("data-rail", "true");
    const rail = screen.getByRole("navigation", { name: "Lịch sử trò chuyện" });
    const expand = within(rail).getByRole("button", { name: "Mở lịch sử" });
    await waitFor(() => expect(expand).toHaveFocus());
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(
      within(rail).getByRole("button", { name: "Cuộc trò chuyện mới" }),
    ).toBeInTheDocument();
    // The rail shows icons only: no thread list.
    expect(
      within(rail).queryByRole("link", { name: "Phương trình bậc hai" }),
    ).toBeNull();

    const railSearch = within(rail).getByRole("button", { name: "Tìm kiếm" });
    expect(railSearch).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(railSearch);
    // The panel opens over the rail; the column stays collapsed.
    const panel = await screen.findByRole("dialog", {
      name: "Tìm kiếm trong Lavie",
    });
    expect(workspace()).toHaveAttribute("data-rail", "true");
    const field = within(panel).getByRole("combobox");
    await waitFor(() => expect(field).toHaveFocus());
    fireEvent.keyDown(field, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(railSearch).toHaveFocus());
  });

  it("opens a chat from the search panel and opens it again with Ctrl K", async () => {
    const api = createApi({
      detail: { thread: thread(), messages: [userTurn, answerTurn] },
    });
    renderWorkspace("/app/messages/lavie", api.fetchMock);
    const history = await screen.findByRole("navigation", {
      name: "Lịch sử trò chuyện",
    });
    fireEvent.click(within(history).getByRole("button", { name: "Tìm kiếm" }));
    const panel = await screen.findByRole("dialog", {
      name: "Tìm kiếm trong Lavie",
    });
    const field = within(panel).getByRole("combobox");
    await within(panel).findByRole("option", { name: /Phương trình bậc hai/ });
    expect(field).toHaveAttribute(
      "aria-activedescendant",
      within(panel)
        .getByRole("option", { name: /Phương trình bậc hai/ })
        .getAttribute("id"),
    );
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        `/app/messages/lavie/${threadID}`,
      ),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.keyDown(document.body, { ctrlKey: true, key: "k" });
    expect(
      await screen.findByRole("dialog", { name: "Tìm kiếm trong Lavie" }),
    ).toBeInTheDocument();
  });

  it("starts a new chat from the rail", async () => {
    window.localStorage.setItem("tutorhub.lavie.history", "collapsed");
    const api = createApi({
      detail: { thread: thread(), messages: [userTurn, answerTurn] },
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);
    const rail = await screen.findByRole("navigation", {
      name: "Lịch sử trò chuyện",
    });
    expect(workspace()).toHaveAttribute("data-rail", "true");
    fireEvent.click(
      within(rail).getByRole("button", { name: "Cuộc trò chuyện mới" }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        /^\/app\/messages\/lavie$/,
      ),
    );
  });

  it("folds the Recents section and remembers it", async () => {
    const api = createApi({
      detail: { thread: thread(), messages: [userTurn, answerTurn] },
    });
    renderWorkspace(`/app/messages/lavie/${threadID}`, api.fetchMock);
    const history = await screen.findByRole("navigation", {
      name: "Lịch sử trò chuyện",
    });
    const fold = await within(history).findByRole("button", {
      name: "Gần đây",
    });
    expect(fold).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(fold);
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(
      within(history).queryByRole("link", { name: "Phương trình bậc hai" }),
    ).toBeNull();
    expect(window.localStorage.getItem("tutorhub.lavie.sections")).toBe(
      "recent",
    );

    fireEvent.click(fold);
    expect(
      within(history).getByRole("link", { name: "Phương trình bậc hai" }),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem("tutorhub.lavie.sections")).toBeNull();
  });
});
