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
  LavieActionProposal,
  LavieClass,
  LavieDailyUsage,
  LavieMemory,
  LavieMemoryList,
  LavieMessage,
  LavieMistake,
  LavieThread,
  LavieThreadDetail,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { SessionProvider } from "../../app/session";
import { tenantCapabilityQueryKeys } from "../../app/tenantCapabilities";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import { lavieActionReference, utf8ByteLength } from "./lavieArtifactModel";
import { lavieRunStore } from "./lavieRunController";
import { LavieWorkspace } from "./LavieWorkspace";

/**
 * LAVIE-07B: skills, follow-up chips, class action cards, the learning
 * memory and the mistake notebook on the real workspace with a fixture API.
 */
const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const questionID = "11111111-1111-4111-8111-111111111111";
const answerID = "22222222-2222-4222-8222-222222222222";
const classID = "7d9f0e1a-2b3c-4d5e-8f60-718293a4b5c6";
const proposalID = "4c1d2e3f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const fakeID = "5e2f3a4b-6c7d-4e8f-9a0b-1c2d3e4f5a6b";
const mistakeID = "8a7b6c5d-4e3f-4a1b-9c8d-7e6f5a4b3c2d";
const now = "2026-12-03T08:00:00Z";

const session: CurrentUser = {
  user: {
    id: userID,
    email: "student@example.com",
    display_name: "Minh Anh",
    locale: "vi",
    timezone: "Asia/Ho_Chi_Minh",
  },
  active_tenant: {
    id: tenantID,
    slug: "tutorhub-test",
    name: "TutorHub Test",
    role: "student",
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

const baseUsage: LavieDailyUsage = {
  deep_runs: { limit: 5, used: 0 },
  images_out: { limit: 5, used: 0 },
  reset_at: new Date(Date.now() + 3 * 3_600_000).toISOString(),
  runs: { limit: 50, used: 1 },
  voice_seconds: { limit: 600, used: 0 },
};

function classroom(role: LavieClass["role"]): LavieClass {
  return {
    class_code: "TOAN10A",
    class_id: classID,
    class_title: "Toán 10A",
    policy: {
      allow_full_solutions: true,
      exam_lock_mode: "off",
      exam_lock_until: null,
      version: 2,
    },
    role,
  };
}

function message(overrides: Partial<LavieMessage>): LavieMessage {
  return {
    content: "Tuần này mình có lịch gì?",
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

function answer(overrides: Partial<LavieMessage>): LavieMessage {
  return message({
    content: "Tuần này bạn có 3 buổi học.",
    id: answerID,
    parent_message_id: questionID,
    role: "assistant",
    ...overrides,
  });
}

function thread(): LavieThread {
  return {
    created_at: now,
    current_leaf_message_id: answerID,
    default_mode: "solve",
    id: threadID,
    last_message_at: now,
    pinned_at: null,
    title: "Lịch học",
    title_source: "auto",
    updated_at: now,
    version: 2,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
    status,
  });
}

function problem(code: string, status: number) {
  return json({ code, status, title: code, type: "about:blank" }, status);
}

function frame(name: string, data: unknown) {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

const usageTotals = {
  cached_input_tokens: 0,
  cost_micros_usd: 1,
  input_tokens: 1,
  output_tokens: 1,
  reasoning_tokens: 0,
};

/** A finished run that echoes the question. */
function runResponse(body: Record<string, unknown>) {
  const mode = String(body.mode ?? "solve");
  const user = message({
    content: String(body.text ?? ""),
    id: "33333333-3333-4333-8333-333333333333",
    mode: mode as LavieMessage["mode"],
  });
  const reply = message({
    content: "Được, mình gửi bài tương tự.",
    id: "44444444-4444-4444-8444-444444444444",
    mode: mode as LavieMessage["mode"],
    parent_message_id: user.id,
    role: "assistant",
  });
  const text = [
    frame("run.started", {
      assistant_message_id: reply.id,
      mode,
      model_alias: "standard",
      run_id: "55555555-5555-4555-8555-555555555555",
      thread_created: !body.thread_id,
      thread_id: threadID,
      user_message: user,
    }),
    frame("text.delta", { seq: 0, text: reply.content }),
    frame("run.completed", {
      assistant_message: reply,
      finish_reason: "stop",
      status: "complete",
      usage: usageTotals,
    }),
  ].join("");
  return new Response(text, {
    headers: { "Content-Type": "text/event-stream" },
    status: 200,
  });
}

interface Call {
  method: string;
  path: string;
  query: string;
  body: Record<string, unknown>;
  ifMatch: string | null;
}

type Handler = (
  call: Call,
  request: Request,
) => Response | Promise<Response> | undefined;

function createApi(options: {
  detail?: LavieThreadDetail;
  classes?: LavieClass[];
  usage?: LavieDailyUsage;
  memories?: LavieMemoryList;
  mistakes?: LavieMistake[];
  dueCount?: number;
  handle?: Handler;
}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1\//, "");
    const method = request.method;
    const text = method === "GET" ? "" : await request.clone().text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    const lavie = path.replace(`tenants/${tenantID}/lavie/`, "");
    const call: Call = {
      body,
      ifMatch: request.headers.get("If-Match"),
      method,
      path: lavie,
      query: url.search,
    };
    calls.push(call);
    if (path === "auth/csrf") return json({ csrf_token: "csrf-fixture" });
    if (
      method !== "GET" &&
      request.headers.get("X-CSRF-Token") !== "csrf-fixture"
    )
      return problem("csrf", 403);
    const handled = await options.handle?.(call, request);
    if (handled) return handled;
    if (lavie === "usage") return json(options.usage ?? baseUsage);
    if (lavie === "classes") return json({ items: options.classes ?? [] });
    if (lavie === "threads" && method === "GET")
      return json({
        items: options.detail ? [options.detail.thread] : [],
        next_cursor: null,
      });
    if (lavie === `threads/${threadID}` && options.detail)
      return json(options.detail);
    if (lavie === "memories" && method === "GET")
      return json(
        options.memories ?? { enabled: false, items: [], version: 1 },
      );
    if (lavie === "mistakes" && method === "GET") {
      const archived = url.searchParams.get("archived") === "true";
      const items = (options.mistakes ?? []).filter(
        (item) => item.archived === archived,
      );
      return json({ due_count: options.dueCount ?? 0, items });
    }
    if (lavie === "runs" && method === "POST") return runResponse(body);
    return problem("not_found", 404);
  });
  return {
    calls,
    fetchMock,
    find: (method: string, path: string) =>
      calls.filter((call) => call.method === method && call.path === path),
  };
}

function renderWorkspace(path: string, api: ReturnType<typeof createApi>) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  queryClient.setQueryData(
    tenantCapabilityQueryKeys.detail(tenantID),
    capabilities(),
  );
  vi.stubGlobal("fetch", api.fetchMock);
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

const threadPath = `/app/messages/lavie/${threadID}`;

afterEach(() => {
  cleanup();
  lavieRunStore.clear();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

describe("LAVIE-07B skills and follow-up chips", () => {
  it("shows the skills used and sends a chip in the current mode", async () => {
    const reply = answer({
      follow_up_suggestions: [
        "Buổi nào gần nhất?",
        "Lớp nào có bài tập?",
        "Có bình chọn nào mới?",
      ],
      skill_executions: [
        { item_count: 3, skill: "list_upcoming_schedule", status: "completed" },
        { item_count: 0, skill: "list_my_classes", status: "denied" },
      ],
    });
    const api = createApi({
      detail: { messages: [message({}), reply], thread: thread() },
    });
    renderWorkspace(threadPath, api);

    const skills = await screen.findByRole("list", {
      name: "Kỹ năng Lavie đã dùng",
    });
    const items = within(skills).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "📅 Lịch sắp tới · 3 mục",
      "🏫 Lớp của bạn · không có quyền",
    ]);

    const chips = screen.getByRole("list", { name: "Gợi ý hỏi tiếp" });
    const buttons = within(chips).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Buổi nào gần nhất?",
      "Lớp nào có bài tập?",
      "Có bình chọn nào mới?",
    ]);
    fireEvent.click(buttons[0]!);
    await waitFor(() => expect(api.find("POST", "runs")).toHaveLength(1));
    expect(api.find("POST", "runs")[0]!.body).toMatchObject({
      action: "send",
      mode: "solve",
      text: "Buổi nào gần nhất?",
      thread_id: threadID,
    });
    // Chips belong to the last finished answer only.
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Lớp nào có bài tập?" }),
      ).not.toBeInTheDocument(),
    );
  });
});

const before = "Mình soạn thông báo cho lớp “Toán 10A” ✏️:";
const after = `Ví dụ token giả [[action:${fakeID}]] trong câu.`;
const actionLine = lavieActionReference(proposalID);

function announcementProposal(
  overrides: Partial<LavieActionProposal> = {},
): LavieActionProposal {
  return {
    id: proposalID,
    kind: "class_announcement",
    message_offset: utf8ByteLength(before),
    payload: {
      content: "Mai kiểm tra 15 phút chương Phân số.",
      title: "Nhắc lớp",
    },
    status: "pending",
    target_class_id: classID,
    version: 1,
    ...overrides,
  } as LavieActionProposal;
}

function actionDetail(proposal: LavieActionProposal): LavieThreadDetail {
  return {
    messages: [
      message({ content: "#propose-announcement Nhắc lớp kiểm tra" }),
      answer({
        action_proposals: [proposal],
        content: `${before}${actionLine}${after}`,
      }),
    ],
    thread: thread(),
  };
}

describe("LAVIE-07B class action proposal card", () => {
  it("renders only the server line, confirms an edit without null", async () => {
    const api = createApi({
      classes: [classroom("staff")],
      detail: actionDetail(announcementProposal()),
      handle: (call) =>
        call.path === `actions/${proposalID}/confirm`
          ? json(
              announcementProposal({
                decided_at: now,
                payload: { content: "Mai kiểm tra 20 phút." },
                result_resource_id: "99999999-9999-4999-8999-999999999999",
                status: "confirmed",
                version: 2,
              }),
            )
          : undefined,
    });
    renderWorkspace(threadPath, api);

    const card = await screen.findByRole("group", {
      name: "📣 Đề xuất thông báo lớp",
    });
    expect(within(card).getByText("Chờ bạn xác nhận")).toBeInTheDocument();
    expect(within(card).getByText("Lớp: Toán 10A")).toBeInTheDocument();
    expect(
      within(card).getByText("Mai kiểm tra 15 phút chương Phân số."),
    ).toBeInTheDocument();
    // The model-written token stays text and never becomes a card.
    expect(screen.getByText(after, { exact: false })).toBeInTheDocument();
    expect(document.querySelectorAll(".lavie-action-card")).toHaveLength(1);

    fireEvent.click(within(card).getByRole("button", { name: "Chỉnh sửa" }));
    fireEvent.change(within(card).getByLabelText("Tiêu đề (không bắt buộc)"), {
      target: { value: "  " },
    });
    fireEvent.change(within(card).getByLabelText("Nội dung"), {
      target: { value: " Mai kiểm tra 20 phút. " },
    });
    fireEvent.click(within(card).getByRole("button", { name: "Xác nhận" }));

    await waitFor(() =>
      expect(api.find("POST", `actions/${proposalID}/confirm`)).toHaveLength(1),
    );
    const sent = api.find("POST", `actions/${proposalID}/confirm`)[0]!.body;
    expect(sent).toEqual({ payload: { content: "Mai kiểm tra 20 phút." } });
    expect(JSON.stringify(sent)).not.toContain("null");
    const done = await screen.findByRole("group", {
      name: "📣 Đề xuất thông báo lớp",
    });
    expect(await within(done).findByText("✓ Đã xác nhận")).toBeInTheDocument();
    expect(within(done).getByRole("link", { name: "Mở lớp" })).toHaveAttribute(
      "href",
      `/app/classrooms/${classID}`,
    );
  });

  it("confirms an unedited proposal with {} and dismisses another", async () => {
    let decision = "";
    const api = createApi({
      classes: [classroom("staff")],
      detail: actionDetail(announcementProposal()),
      handle: (call) => {
        if (call.path === `actions/${proposalID}/dismiss`) {
          decision = "dismiss";
          return json(
            announcementProposal({
              decided_at: now,
              status: "dismissed",
              version: 2,
            }),
          );
        }
        return undefined;
      },
    });
    renderWorkspace(threadPath, api);
    const card = await screen.findByRole("group", {
      name: "📣 Đề xuất thông báo lớp",
    });
    fireEvent.click(within(card).getByRole("button", { name: "Bỏ qua" }));
    expect(await within(card).findByText("Đã bỏ qua")).toBeInTheDocument();
    expect(decision).toBe("dismiss");
    expect(api.find("POST", `actions/${proposalID}/dismiss`)[0]!.body).toEqual(
      {},
    );
    expect(
      within(card).queryByRole("button", { name: "Xác nhận" }),
    ).not.toBeInTheDocument();
  });

  it("keeps a student's edits on the card after a 403", async () => {
    const sessionProposal = {
      id: proposalID,
      kind: "class_session",
      message_offset: utf8ByteLength(before),
      payload: {
        ends_at: "2026-12-10T20:30:00+07:00",
        starts_at: "2026-12-10T19:00:00+07:00",
        timezone: "Asia/Ho_Chi_Minh",
        title: "Ôn tập Phân số",
      },
      status: "pending",
      target_class_id: classID,
      version: 1,
    } satisfies LavieActionProposal;
    const api = createApi({
      classes: [classroom("student")],
      detail: actionDetail(sessionProposal),
      handle: (call) =>
        call.path === `actions/${proposalID}/confirm`
          ? problem("forbidden", 403)
          : undefined,
    });
    renderWorkspace(threadPath, api);
    const card = await screen.findByRole("group", {
      name: "📅 Đề xuất buổi học",
    });
    expect(within(card).getByText("(Asia/Ho_Chi_Minh)")).toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Chỉnh sửa" }));
    expect(
      within(card).getByText("Giờ theo múi Asia/Ho_Chi_Minh"),
    ).toBeInTheDocument();
    fireEvent.change(within(card).getByLabelText("Tên buổi học"), {
      target: { value: "Ôn tập Phân số (bù)" },
    });
    fireEvent.change(within(card).getByLabelText("Bắt đầu"), {
      target: { value: "2026-12-10T19:30" },
    });
    fireEvent.click(within(card).getByRole("button", { name: "Xác nhận" }));
    expect(
      await within(card).findByText(
        "Bạn không có quyền thực hiện hành động này trong lớp.",
      ),
    ).toBeInTheDocument();
    expect(api.find("POST", `actions/${proposalID}/confirm`)[0]!.body).toEqual({
      payload: {
        ends_at: "2026-12-10T20:30:00+07:00",
        starts_at: "2026-12-10T19:30:00+07:00",
        timezone: "Asia/Ho_Chi_Minh",
        title: "Ôn tập Phân số (bù)",
      },
    });
    expect(within(card).getByLabelText("Tên buổi học")).toHaveValue(
      "Ôn tập Phân số (bù)",
    );
    expect(within(card).getByText("Chờ bạn xác nhận")).toBeInTheDocument();
  });
});

function memory(overrides: Partial<LavieMemory> = {}): LavieMemory {
  return {
    content: "Mình hay quên đổi dấu khi chuyển vế.",
    created_at: now,
    enabled: true,
    id: "66666666-6666-4666-8666-666666666666",
    subject: "math",
    updated_at: now,
    version: 1,
    ...overrides,
  };
}

describe("LAVIE-07B learning memory dialog", () => {
  it("turns memory on, adds, maps the 50-note limit and clears all", async () => {
    let added = 0;
    const api = createApi({
      handle: (call) => {
        if (call.path === "memories/preferences")
          return json({
            enabled: Boolean(call.body.enabled),
            items: [],
            version: 2,
          });
        if (call.path === "memories" && call.method === "POST") {
          added += 1;
          return added === 1
            ? json(memory({ content: String(call.body.content) }), 201)
            : problem("learning_limit", 409);
        }
        if (call.path === "memories/clear") return json({ cleared_count: 1 });
        return undefined;
      },
    });
    renderWorkspace("/app/messages/lavie", api);

    const open = await screen.findByRole("button", {
      name: /Bộ nhớ.*Đang tắt/,
    });
    fireEvent.click(open);
    const dialog = await screen.findByRole("dialog", {
      name: "🧠 Bộ nhớ học tập",
    });
    expect(
      within(dialog).getByText(
        "Mặc định tắt. Khi bật, Lavie chỉ ghi nhớ các ghi chú học tập bạn cho phép và bạn có thể tắt hoặc xóa bất cứ lúc nào.",
      ),
    ).toBeInTheDocument();
    const master = await within(dialog).findByRole("switch", {
      name: "Cho phép Lavie dùng Bộ nhớ học tập",
    });
    expect(master).not.toBeChecked();
    fireEvent.click(master);
    await waitFor(() => expect(master).toBeChecked());
    const prefs = api.find("PUT", "memories/preferences")[0]!;
    expect(prefs.body).toEqual({ enabled: true });
    expect(prefs.ifMatch).toBe('"1"');

    const note = within(dialog).getByLabelText("Ghi chú");
    fireEvent.change(note, { target: { value: "Mình hay quên đổi dấu." } });
    expect(within(dialog).getByText("22/280")).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Thêm ghi chú" }),
    );
    expect(
      await within(dialog).findByText("Mình hay quên đổi dấu."),
    ).toBeInTheDocument();
    expect(api.find("POST", "memories")[0]!.body).toEqual({
      content: "Mình hay quên đổi dấu.",
      subject: "math",
    });

    fireEvent.change(note, { target: { value: "Ghi chú thứ năm mươi mốt" } });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Thêm ghi chú" }),
    );
    expect(
      await within(dialog).findByText(
        "Bộ nhớ đã đủ 50 ghi chú. Hãy xóa bớt trước khi thêm.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Xóa tất cả bộ nhớ" }),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Xóa tất cả" }));
    expect(
      await within(dialog).findByText("Đã xóa 1 ghi chú."),
    ).toBeInTheDocument();
    expect(api.find("POST", "memories/clear")).toHaveLength(1);
    expect(within(dialog).getByText(/Chưa có ghi chú nào/)).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(open).toHaveFocus());
  });

  it("edits one note with If-Match and switches it off", async () => {
    const api = createApi({
      memories: { enabled: true, items: [memory()], version: 3 },
      handle: (call) =>
        call.path === `memories/${memory().id}` && call.method === "PATCH"
          ? json(
              memory({
                ...(call.body as Partial<LavieMemory>),
                version: 2,
              }),
            )
          : undefined,
    });
    renderWorkspace("/app/messages/lavie", api);
    fireEvent.click(
      await screen.findByRole("button", { name: /Bộ nhớ.*Đang bật/ }),
    );
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(
      await within(dialog).findByRole("button", { name: "Sửa ghi chú" }),
    );
    fireEvent.change(within(dialog).getAllByLabelText("Ghi chú")[1]!, {
      target: { value: "Đổi dấu khi chuyển vế!" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu" }));
    expect(
      await within(dialog).findByText("Đổi dấu khi chuyển vế!", {
        selector: "p",
      }),
    ).toBeInTheDocument();
    const patch = api.find("PATCH", `memories/${memory().id}`)[0]!;
    expect(patch.body).toEqual({ content: "Đổi dấu khi chuyển vế!" });
    expect(patch.ifMatch).toBe('"1"');

    fireEvent.click(
      within(dialog).getByRole("switch", { name: "Dùng ghi chú môn Toán" }),
    );
    await waitFor(() =>
      expect(api.find("PATCH", `memories/${memory().id}`)).toHaveLength(2),
    );
    expect(api.find("PATCH", `memories/${memory().id}`)[1]!.body).toEqual({
      enabled: false,
    });
    expect(api.find("PATCH", `memories/${memory().id}`)[1]!.ifMatch).toBe(
      '"2"',
    );
  });
});

function mistake(overrides: Partial<LavieMistake> = {}): LavieMistake {
  return {
    archived: false,
    correction_hint: "Quy đồng mẫu số trước khi cộng.",
    created_at: now,
    id: mistakeID,
    mastery_level: 1,
    mistake_summary: "Cộng thẳng tử với tử, mẫu với mẫu.",
    next_review_at: "2026-12-01T00:00:00Z",
    prompt_summary: "Tính 1/2 + 1/3.",
    review_count: 1,
    subject: "math",
    topic: "Quy đồng mẫu số",
    updated_at: now,
    version: 1,
    ...overrides,
  };
}

describe("LAVIE-07B mistake notebook", () => {
  it("reviews a due entry, archives it and practises with the tutor", async () => {
    const api = createApi({
      dueCount: 1,
      mistakes: [mistake()],
      handle: (call) => {
        if (call.path === `mistakes/${mistakeID}/review`)
          return json(
            mistake({
              mastery_level: 2,
              next_review_at: "2026-12-07T00:00:00Z",
              version: 2,
            }),
          );
        if (call.path === `mistakes/${mistakeID}` && call.method === "PATCH")
          return json(mistake({ archived: true, version: 2 }));
        return undefined;
      },
    });
    renderWorkspace("/app/messages/lavie", api);

    const open = await screen.findByRole("button", {
      name: /Sổ lỗi sai.*1 mục cần ôn hôm nay/,
    });
    fireEvent.click(open);
    const dialog = await screen.findByRole("dialog", { name: "📓 Sổ lỗi sai" });
    expect(
      await within(dialog).findByRole("tab", { name: "Cần ôn hôm nay (1)" }),
    ).toHaveAttribute("aria-selected", "true");
    const card = await within(dialog).findByRole("listitem", {
      name: "Quy đồng mẫu số",
    });
    expect(
      within(card).getByRole("img", { name: "Mức thành thạo 1/3" }),
    ).toBeInTheDocument();
    expect(within(card).getByText("Cần ôn hôm nay")).toBeInTheDocument();
    expect(
      within(card).queryByText("Quy đồng mẫu số trước khi cộng."),
    ).toBeNull();
    fireEvent.click(
      within(card).getByRole("button", { name: "Xem gợi ý khắc phục" }),
    );
    expect(
      within(card).getByText("Quy đồng mẫu số trước khi cộng."),
    ).toBeInTheDocument();

    fireEvent.click(within(card).getByRole("button", { name: "Đã nhớ" }));
    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      /Đã ghi nhận “Đã nhớ”/,
    );
    expect(api.find("POST", `mistakes/${mistakeID}/review`)[0]!.body).toEqual({
      outcome: "good",
    });
    // The list and the 📓 badge reload after the review.
    await waitFor(() =>
      expect(
        api
          .find("GET", "mistakes")
          .filter((call) => call.query.includes("due_only=true")).length,
      ).toBeGreaterThan(2),
    );

    fireEvent.click(within(card).getByRole("button", { name: "Lưu trữ" }));
    await waitFor(() =>
      expect(api.find("PATCH", `mistakes/${mistakeID}`)).toHaveLength(1),
    );
    const patch = api.find("PATCH", `mistakes/${mistakeID}`)[0]!;
    expect(patch.body).toEqual({ archived: true });
    expect(patch.ifMatch).toBe('"1"');

    fireEvent.click(within(dialog).getByRole("tab", { name: "Tất cả" }));
    const all = await within(dialog).findByRole("listitem", {
      name: "Quy đồng mẫu số",
    });
    // Outside the due tab the hint is shown at once.
    expect(
      within(all).getByText("Quy đồng mẫu số trước khi cộng."),
    ).toBeInTheDocument();
    fireEvent.click(
      within(all).getByRole("button", { name: "Luyện lại cùng Gia sư" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(api.find("POST", "runs")).toHaveLength(1));
    const run = api.find("POST", "runs")[0]!.body;
    expect(run).toMatchObject({ action: "send", mode: "tutor" });
    expect(String(run.text)).toContain("Quy đồng mẫu số");
    expect(String(run.text)).toContain("bài tập tương tự");
  });

  it("shows the saved strip under a tutor answer and opens that entry", async () => {
    const reply = answer({
      captured_mistakes: [
        mistake({
          next_review_at: "2026-12-05T00:00:00Z",
          source_message_id: answerID,
          source_thread_id: threadID,
        }),
      ],
      content: "Chưa đúng: cần quy đồng mẫu số.",
      mode: "tutor",
    });
    const api = createApi({
      detail: {
        messages: [
          message({ content: "1/2 + 1/3 = 2/5?", mode: "tutor" }),
          reply,
        ],
        thread: thread(),
      },
      mistakes: [mistake({ next_review_at: "2026-12-05T00:00:00Z" })],
    });
    renderWorkspace(threadPath, api);
    const strip = await screen.findByRole("button", {
      name: "Đã lưu vào Sổ lỗi sai: Quy đồng mẫu số",
    });
    expect(
      screen.queryByRole("button", { name: /Ghi vào Sổ lỗi sai/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(strip);
    const dialog = await screen.findByRole("dialog", { name: "📓 Sổ lỗi sai" });
    expect(within(dialog).getByRole("tab", { name: "Tất cả" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const card = await within(dialog).findByRole("listitem", {
      name: "Quy đồng mẫu số",
    });
    await waitFor(() => expect(card).toHaveFocus());
  });

  it("saves a tutor answer by hand and maps a duplicate", async () => {
    let posts = 0;
    const reply = answer({
      content: "Chưa đúng: cần quy đồng mẫu số rồi mới cộng.",
      mode: "tutor",
    });
    const api = createApi({
      detail: {
        messages: [
          message({ content: "Tính 1/2 + 1/3? Mình ra 2/5.", mode: "tutor" }),
          reply,
        ],
        thread: thread(),
      },
      handle: (call) => {
        if (call.path === "mistakes" && call.method === "POST") {
          posts += 1;
          return posts === 1
            ? problem("version_conflict", 409)
            : json(mistake({ topic: String(call.body.topic) }), 201);
        }
        return undefined;
      },
    });
    renderWorkspace(threadPath, api);
    fireEvent.click(
      await screen.findByRole("button", { name: "Ghi vào Sổ lỗi sai" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "📓 Ghi vào Sổ lỗi sai",
    });
    expect(within(dialog).getByLabelText("Chủ đề")).toHaveValue(
      "Tính 1/2 + 1/3?",
    );
    expect(within(dialog).getByLabelText("Gợi ý khắc phục")).toHaveValue(
      "Chưa đúng: cần quy đồng mẫu số rồi mới cộng.",
    );
    const save = within(dialog).getByRole("button", {
      name: "Lưu vào Sổ lỗi sai",
    });
    fireEvent.click(save);
    // The student's own description is required.
    expect(within(dialog).getByLabelText("Lỗi sai")).toHaveFocus();
    expect(posts).toBe(0);
    fireEvent.change(within(dialog).getByLabelText("Lỗi sai"), {
      target: { value: "Cộng thẳng tử và mẫu." },
    });
    fireEvent.click(save);
    expect(
      await within(dialog).findByText(
        "Câu trả lời này đã có trong Sổ lỗi sai.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(save);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(api.find("POST", "mistakes")[1]!.body).toMatchObject({
      mistake_summary: "Cộng thẳng tử và mẫu.",
      source_message_id: answerID,
      source_thread_id: threadID,
      subject: "general",
      topic: "Tính 1/2 + 1/3?",
    });
    expect(
      await screen.findByRole("button", {
        name: "Đã lưu vào Sổ lỗi sai: Tính 1/2 + 1/3?",
      }),
    ).toBeInTheDocument();
  });
});
