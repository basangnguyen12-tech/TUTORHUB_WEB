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
  LavieClass,
  LavieClassDocument,
  LavieDailyUsage,
  LavieMessage,
  LavieThreadDetail,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { SessionProvider } from "../../app/session";
import { tenantCapabilityQueryKeys } from "../../app/tenantCapabilities";
import { availableTenantCapabilities } from "../../test/tenantCapabilities";
import { lavieRunStore } from "./lavieRunController";
import { LavieWorkspace } from "./LavieWorkspace";

/** LAVIE-04B: Lavie inside a class — picker, exam lock, policy, citations. */

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const threadID = "7d6f3c1a-2b4e-4f5a-8c9d-0e1f2a3b4c5d";
const userMessageID = "11111111-1111-4111-8111-111111111111";
const assistantID = "22222222-2222-4222-8222-222222222222";
const classID = "8c1f4d2e-3a5b-4c6d-8e7f-9a0b1c2d3e4f";
const fileID = "0f9c2a41-6b0e-4d7c-9a51-2f6e8d3b1c70";
const now = "2026-12-02T08:00:00Z";

type Role = "student" | "teacher";

function session(role: Role): CurrentUser {
  return {
    user: {
      id: userID,
      email: "user@example.com",
      display_name: "Minh Anh",
      locale: "vi",
      timezone: "Asia/Ho_Chi_Minh",
    },
    active_tenant: {
      id: tenantID,
      slug: "tutorhub-test",
      name: "TutorHub Test",
      role,
      is_active: true,
      status: "active",
      version: 1,
    },
    memberships: [],
    permissions: ["tenant.view"],
  };
}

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

function classroom(
  role: LavieClass["role"],
  policy: Partial<LavieClass["policy"]> = {},
): LavieClass {
  return {
    class_code: "TOAN10A",
    class_id: classID,
    class_title: "Toán 10A",
    role,
    policy: {
      allow_full_solutions: true,
      exam_lock_mode: "off",
      exam_lock_until: null,
      version: 2,
      ...policy,
    },
  };
}

const baseUsage: LavieDailyUsage = {
  runs: { used: 1, limit: 50 },
  deep_runs: { used: 0, limit: 5 },
  voice_seconds: { used: 0, limit: 600 },
  images_out: { used: 0, limit: 5 },
  reset_at: "2026-12-04T00:00:00+07:00",
};

function message(overrides: Partial<LavieMessage>): LavieMessage {
  return {
    id: userMessageID,
    parent_message_id: null,
    role: "user",
    status: "complete",
    mode: "tutor",
    model_alias: "standard",
    content: "Định lý Pi-ta-go là gì?",
    created_at: now,
    sibling_ids: [overrides.id ?? userMessageID],
    ...overrides,
  };
}

const citeToken = `[[cite:${fileID}#p3]]`;
const answerText = `Theo tài liệu lớp ${citeToken}, a² + b² = c².`;

function detail(threadClassID: string | null): LavieThreadDetail {
  return {
    thread: {
      id: threadID,
      title: "Pi-ta-go",
      title_source: "auto",
      default_mode: "tutor",
      pinned_at: null,
      current_leaf_message_id: assistantID,
      last_message_at: now,
      created_at: now,
      updated_at: now,
      version: 2,
      ...(threadClassID
        ? {
            class_id: threadClassID,
            class_title: "Toán 10A",
            class_code: "TOAN10A",
          }
        : {}),
    },
    messages: [
      message({}),
      message({
        id: assistantID,
        parent_message_id: userMessageID,
        role: "assistant",
        content: answerText,
        citations: [
          {
            display_name: "Hình học 10.pdf",
            file_id: fileID,
            message_offset: new TextEncoder().encode(
              answerText.slice(0, answerText.indexOf(citeToken)),
            ).byteLength,
            page: 3,
          },
        ],
      }),
    ],
  };
}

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

function problem(code: string, status: number, headers = {}) {
  return json(
    { code, status, title: code, type: "about:blank" },
    status,
    headers,
  );
}

interface Call {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

function createApi(options: {
  classes: LavieClass[];
  documents?: LavieClassDocument[];
  usage?: LavieDailyUsage;
  detail?: LavieThreadDetail;
  run?: () => Response;
}) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname
      .replace(/^\/api\/v1\//, "")
      .replace(`tenants/${tenantID}/lavie/`, "");
    const text = request.method === "GET" ? "" : await request.clone().text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    calls.push({ body, method: request.method, path });
    if (path === "auth/csrf") return json({ csrf_token: "csrf" });
    if (path === "usage") return json(options.usage ?? baseUsage);
    if (path === "classes") return json({ items: options.classes });
    if (path === `classes/${classID}/documents`)
      return json({
        items: options.documents ?? [
          {
            display_name: "Hình học 10.pdf",
            file_id: fileID,
            indexed_pages: 12,
            page_count: 12,
            size_bytes: 120_000,
            updated_at: now,
          },
        ],
      });
    if (path === `classes/${classID}/documents/${fileID}/view-capability`)
      return problem("forbidden", 403);
    if (path === "threads" && request.method === "GET")
      return json({
        items: options.detail ? [options.detail.thread] : [],
        next_cursor: null,
      });
    if (path === `threads/${threadID}` && options.detail)
      return json(options.detail);
    if (path === "runs" && request.method === "POST" && options.run)
      return options.run();
    return problem("not_found", 404);
  });
  return { calls, fetchMock };
}

function renderWorkspace(
  path: string,
  fetchMock: ReturnType<typeof vi.fn>,
  role: Role,
) {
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
        <SessionProvider mode={{ kind: "static", currentUser: session(role) }}>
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

function runCalls(calls: Call[]) {
  return calls.filter((call) => call.method === "POST" && call.path === "runs");
}

afterEach(() => {
  cleanup();
  lavieRunStore.clear();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe("Lavie in a class (LAVIE-04B)", () => {
  it("locks every conversation during an exam and keeps what was typed", async () => {
    const api = createApi({
      classes: [classroom("student")],
      detail: detail(null),
      usage: {
        ...baseUsage,
        active_exam_lock: {
          class_id: classID,
          class_title: "Toán 10A",
          mode: "locked",
          remaining_seconds: 1800,
          until: "2026-12-02T08:30:00Z",
        },
      },
    });
    renderWorkspace(
      `/app/messages/lavie/${threadID}`,
      api.fetchMock,
      "student",
    );

    const banner = await screen.findByText(
      /^🔒 Lớp Toán 10A đang trong giờ kiểm tra — Lavie tạm khóa còn (30:0[0-9]|29:5[0-9])$/,
    );
    fireEvent.change(composer(), { target: { value: "Câu 3 làm sao?" } });
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled();
    expect(composer().getAttribute("aria-describedby")).toContain(banner.id);
    fireEvent.keyDown(composer(), { key: "Enter" });
    expect(runCalls(api.calls)).toHaveLength(0);
    expect(composer()).toHaveValue("Câu 3 làm sao?");
  });

  it("shows the lock from 403 exam_locked on send and keeps the draft", async () => {
    const api = createApi({
      classes: [],
      detail: detail(null),
      run: () => problem("exam_locked", 403, { "Retry-After": "120" }),
    });
    renderWorkspace(
      `/app/messages/lavie/${threadID}`,
      api.fetchMock,
      "student",
    );
    await screen.findByText(/a² \+ b² = c²/);
    fireEvent.change(composer(), { target: { value: "Gợi ý câu 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi" }));

    expect(
      await screen.findByText(
        /^🔒 Một lớp của bạn đang trong giờ kiểm tra — Lavie tạm khóa còn (2:0[0-9]|1:5[0-9])$/,
      ),
    ).toBeInTheDocument();
    expect(composer()).toHaveValue("Gợi ý câu 2");
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled();
    expect(runCalls(api.calls)).toHaveLength(1);
  });

  it("opens a new chat in the linked class and sends class_id with the first question", async () => {
    const api = createApi({
      classes: [classroom("student", { allow_full_solutions: false })],
      run: () => problem("unavailable", 503),
    });
    renderWorkspace(
      `/app/messages/lavie?class=${classID}`,
      api.fetchMock,
      "student",
    );
    expect(
      await screen.findByRole("button", {
        name: "Lớp của cuộc trò chuyện: Toán 10A · TOAN10A",
      }),
    ).toBeInTheDocument();

    // A student of a class without full solutions: Tutor only, with why.
    fireEvent.keyDown(screen.getByRole("button", { name: "Chế độ: Gia sư" }), {
      key: "Enter",
    });
    expect(
      screen.queryByRole("menuitemradio", { name: /Giải chi tiết/ }),
    ).toBeNull();
    expect(
      screen.getByText(
        "Lớp Toán 10A chỉ cho phép Lavie gợi ý từng bước, không đưa lời giải đầy đủ.",
      ),
    ).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });

    fireEvent.change(composer(), { target: { value: "Gợi ý câu 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi" }));
    await waitFor(() => expect(runCalls(api.calls)).toHaveLength(1));
    expect(runCalls(api.calls)[0]?.body).toMatchObject({
      class_id: classID,
      mode: "tutor",
    });
  });

  it("sends up to three chosen class PDFs, indexed ones by ID only", async () => {
    const documents = [1, 2, 3, 4].map((n): LavieClassDocument => ({
      display_name: `Chương ${n}.pdf`,
      file_id: `0f9c2a41-6b0e-4d7c-9a51-2f6e8d3b1c7${n}`,
      indexed_pages: 10,
      page_count: 10,
      size_bytes: 50_000,
      updated_at: now,
    }));
    const api = createApi({
      classes: [classroom("student")],
      documents,
      run: () => problem("unavailable", 503),
    });
    renderWorkspace(
      `/app/messages/lavie?class=${classID}`,
      api.fetchMock,
      "student",
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Chọn tài liệu PDF của lớp" }),
    );
    const dialog = within(
      await screen.findByRole("dialog", {
        name: "Tài liệu PDF của lớp Toán 10A",
      }),
    );
    const box = (n: number) =>
      dialog.findByRole("checkbox", {
        name: (name) => name.startsWith(`Chương ${n}.pdf`),
      });
    for (const n of [1, 2, 3]) fireEvent.click(await box(n));
    expect(await box(4)).toBeDisabled();
    expect(dialog.getByText("Đã chọn 3/3")).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Xong" }));

    expect(
      await screen.findByRole("button", {
        name: "Tài liệu PDF của lớp: đã chọn 3",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Tài liệu lớp đi kèm câu hỏi" }),
    ).toHaveTextContent("Chương 2.pdf");
    fireEvent.change(composer(), { target: { value: "Tóm tắt chương 2" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi" }));
    await waitFor(() => expect(runCalls(api.calls)).toHaveLength(1));
    expect(runCalls(api.calls)[0]?.body.class_documents).toEqual(
      documents.slice(0, 3).map((document) => ({ file_id: document.file_id })),
    );
  });

  it("keeps Full solution for the class's staff", async () => {
    const api = createApi({
      classes: [classroom("staff", { allow_full_solutions: false })],
    });
    renderWorkspace(
      `/app/messages/lavie?class=${classID}`,
      api.fetchMock,
      "teacher",
    );
    await screen.findByRole("button", {
      name: "Lớp của cuộc trò chuyện: Toán 10A · TOAN10A",
    });
    fireEvent.keyDown(
      screen.getByRole("button", { name: "Chế độ: Giải chi tiết" }),
      { key: "Enter" },
    );
    expect(
      screen.getByRole("menuitemradio", { name: /Giải chi tiết/ }),
    ).toBeVisible();
  });

  it("explains a class link that cannot be used", async () => {
    const api = createApi({ classes: [] });
    renderWorkspace(
      `/app/messages/lavie?class=${classID}`,
      api.fetchMock,
      "student",
    );
    expect(
      await screen.findByText(/Không mở được lớp này với Lavie/),
    ).toBeInTheDocument();
  });

  it("opens a verified citation from a class conversation and returns focus", async () => {
    const api = createApi({
      classes: [classroom("student")],
      detail: detail(classID),
    });
    renderWorkspace(
      `/app/messages/lavie/${threadID}`,
      api.fetchMock,
      "student",
    );

    const badge = await waitFor(() => {
      const element = document.querySelector(".lavie-chat__class");
      expect(element).not.toBeNull();
      return element!;
    });
    expect(badge).toHaveTextContent("Toán 10A");

    const cite = await waitFor(() => {
      const element = document.querySelector<HTMLButtonElement>(
        `button.lavie-cite[data-file-id="${fileID}"][data-page="3"]`,
      );
      expect(element).not.toBeNull();
      return element!;
    });
    expect(cite).toHaveTextContent("Hình học 10.pdf· tr. 3");
    expect(document.body.textContent).not.toContain("[[cite:");
    cite.focus();
    fireEvent.click(cite);

    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("Bạn không xem được tài liệu này"),
    ).toBeInTheDocument();
    expect(
      api.calls.some(
        (call) =>
          call.method === "POST" &&
          call.path ===
            `classes/${classID}/documents/${fileID}/view-capability`,
      ),
    ).toBe(true);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Đóng tài liệu" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(cite).toHaveFocus());
  });

  it("offers the class policy to staff from the class conversation", async () => {
    const api = createApi({
      classes: [classroom("staff")],
      detail: detail(classID),
    });
    renderWorkspace(
      `/app/messages/lavie/${threadID}`,
      api.fetchMock,
      "teacher",
    );
    expect(
      await screen.findByRole("button", { name: /Chính sách Lavie/ }),
    ).toBeInTheDocument();
  });
});
