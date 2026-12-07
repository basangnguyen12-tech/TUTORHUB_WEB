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
  Conversation,
  CurrentUser,
  Message,
  MessagePage,
  TenantCapabilities,
} from "@tutorhub/api-client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultCoverTheme } from "../app/classroomPreferences";
import { conversationQueryKeys } from "../app/conversations";
import { I18nProvider } from "../app/i18n";
import { SessionProvider } from "../app/session";
import { tenantCapabilityQueryKeys } from "../app/tenantCapabilities";
import { availableTenantCapabilities } from "../test/tenantCapabilities";
import { ConversationsPage } from "./ConversationsPage";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const teacherID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const studentID = "53f0dac5-6c10-46ff-bcb8-da03d07bc142";
const directID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const classConversationID = "4cbcb21e-008f-4693-ab95-a5bc952802df";
const roomConversationID = "6a8b229d-b4ee-4464-bb94-b0c0af8828a6";
const activeClassID = "f3b8c2a1-5d6e-4f70-8a9b-0c1d2e3f4a5b";
const activeClassConversationID = "9e7d6c5b-4a3f-4e2d-9c1b-0a9f8e7d6c5b";
const preferencesKey = `tutorhub.conversation-prefs:${tenantID}:${teacherID}`;
/** MSG-SYNC-04: the key an older build kept device-only marks under. */
const legacyThreadStateKey = (conversationID: string) =>
  `tutorhub:chat-thread-state:v1:${tenantID}:${teacherID}:${conversationID}`;

const session: CurrentUser = {
  user: {
    id: teacherID,
    email: "teacher@example.com",
    display_name: "TutorHub Teacher",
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
  memberships: [
    {
      id: tenantID,
      slug: "tutorhub-test",
      name: "TutorHub Test",
      role: "teacher",
      is_active: true,
      status: "active",
      version: 1,
    },
  ],
  permissions: ["tenant.view"],
};

const directConversation: Conversation = {
  id: directID,
  kind: "direct",
  title: "TutorHub Student",
  participants: [
    { user_id: teacherID, display_name: "TutorHub Teacher" },
    { user_id: studentID, display_name: "TutorHub Student" },
  ],
  viewer_access: { can_post_messages: true },
  unread_count: 100,
  unread_count_capped: true,
  created_at: "2026-08-03T09:00:00Z",
  updated_at: "2026-08-03T09:00:00Z",
};

const archivedClassConversation: Conversation = {
  id: classConversationID,
  kind: "class",
  class_id: "a912f628-f3d2-4c18-84c6-42a9e858dc8d",
  class_status: "archived",
  title: "Cơ sở An toàn thông tin",
  participants: [],
  viewer_access: { can_post_messages: false },
  unread_count: 0,
  unread_count_capped: false,
  created_at: "2026-08-03T08:00:00Z",
  updated_at: "2026-08-03T10:00:00Z",
};

const endedRoomConversation: Conversation = {
  id: roomConversationID,
  kind: "room",
  media_space_id: "dd060149-e85d-43c2-98d0-110f6e3ead29",
  media_space_status: "ended",
  title: "Phòng ôn tập Toán",
  participants: [],
  viewer_access: { can_post_messages: false },
  unread_count: 0,
  unread_count_capped: false,
  created_at: "2026-08-03T08:00:00Z",
  updated_at: "2026-08-03T11:00:00Z",
};

const activeClassConversation: Conversation = {
  id: activeClassConversationID,
  kind: "class",
  class_id: activeClassID,
  class_status: "active",
  title: "Đại số tuyến tính",
  participants: [],
  viewer_access: { can_post_messages: true },
  unread_count: 0,
  unread_count_capped: false,
  created_at: "2026-08-03T08:00:00Z",
  updated_at: "2026-08-03T12:00:00Z",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function renderPage(
  path: string,
  fetchMock: ReturnType<typeof vi.fn>,
  capabilities: TenantCapabilities = availableTenantCapabilities(tenantID),
  seed?: (queryClient: QueryClient) => void,
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  });
  queryClient.setQueryData(
    tenantCapabilityQueryKeys.detail(tenantID),
    capabilities,
  );
  seed?.(queryClient);
  vi.stubGlobal("fetch", fetchMock);
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="vi">
        <SessionProvider mode={{ kind: "static", currentUser: session }}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route element={<ConversationsPage />} path="/app/messages" />
              <Route
                element={<ConversationsPage />}
                path="/app/messages/lavie"
              />
              <Route
                element={<ConversationsPage />}
                path="/app/messages/lavie/:threadId"
              />
              <Route
                element={<ConversationsPage />}
                path="/app/messages/:conversationId"
              />
            </Routes>
          </MemoryRouter>
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

function listResponse(items: Conversation[] = [directConversation]) {
  return jsonResponse({ items, next_cursor: null });
}

/** Picks a conversation kind from the Zalo-style "Phân loại" menu. */
async function pickCategory(filters: HTMLElement, label: string) {
  const trigger = within(filters).getByRole("button", { name: /^Phân loại/ });
  act(() => trigger.focus());
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitemradio", { name: label }));
  await waitFor(() =>
    expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
  );
}

/**
 * MSG-TEAMS-CODE-ZALO-MENU-01: opens a row's Zalo "…" menu and picks an
 * item (or an item of its "Tắt thông báo ▸" flyout).
 */
async function chooseRowAction(title: string, item: string, sub?: string) {
  const trigger = screen.getByRole("button", { name: `Tùy chọn cho ${title}` });
  act(() => trigger.focus());
  fireEvent.keyDown(trigger, { key: "Enter" });
  const entry = await screen.findByRole("menuitem", { name: item });
  if (sub) {
    act(() => entry.focus());
    fireEvent.keyDown(entry, { key: "ArrowRight" });
    fireEvent.click(await screen.findByRole("menuitem", { name: sub }));
  } else {
    fireEvent.click(entry);
  }
  await waitFor(() =>
    expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
  );
  // The action runs as the menu hands focus back; let React and the focus
  // frame settle before the next step.
  await act(
    () => new Promise<void>((resolve) => window.setTimeout(resolve, 30)),
  );
}

function emptyMessagePageResponse() {
  return jsonResponse({
    items: [],
    next_cursor: null,
    read_state: null,
    unread_count: 0,
    unread_count_capped: false,
  });
}

describe("ConversationsPage", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("renders class history as read-only and focuses the selected heading", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (
        path.endsWith(`/api/v1/conversations/${classConversationID}/messages`)
      ) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/conversations/${classConversationID}`)) {
        return Promise.resolve(jsonResponse(archivedClassConversation));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(
          listResponse([directConversation, archivedClassConversation]),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderPage(`/app/messages/${classConversationID}`, fetchMock);

    const heading = await screen.findByRole("heading", {
      name: "Cơ sở An toàn thông tin",
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByText("Chỉ đọc", { exact: true })).toBeInTheDocument();
    expect(screen.getByText(/Lịch sử được giữ lại/)).toBeInTheDocument();
    expect(
      heading.closest("header")?.querySelector(".conversation-presence-dot"),
    ).toBeNull();
    expect(
      screen.queryByRole("textbox", { name: "Tin nhắn mới" }),
    ).not.toBeInTheDocument();
  });

  it("keeps ended room history in the canonical conversation surface", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (
        path.endsWith(`/api/v1/conversations/${roomConversationID}/messages`)
      ) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/conversations/${roomConversationID}`)) {
        return Promise.resolve(jsonResponse(endedRoomConversation));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(listResponse([endedRoomConversation]));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderPage(`/app/messages/${roomConversationID}`, fetchMock);

    const heading = await screen.findByRole("heading", {
      name: "Phòng ôn tập Toán",
    });
    // The kind label stays in the list row only; the header shows status.
    expect(screen.getAllByText("Phòng học")).toHaveLength(1);
    expect(heading.closest("header")?.textContent).not.toContain("Phòng học");
    expect(screen.getByText("Chỉ đọc", { exact: true })).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Tin nhắn mới" }),
    ).not.toBeInTheDocument();
  });

  it("folds ended rooms into a collapsed, remembered section with session labels (MSG-UX-POLISH-01)", async () => {
    const liveRoomID = "0b5c9a3e-7d21-4f6a-9e48-2c1d3b4a5f60";
    const liveRoom: Conversation = {
      ...endedRoomConversation,
      id: liveRoomID,
      media_space_id: "4f1e2d3c-5b6a-4798-8a9b-0c1d2e3f4a5b",
      media_space_source_kind: "class_session",
      media_space_status: "open",
      room_session_at: "2026-12-05T05:00:00Z",
      title: "Toán 10A",
      updated_at: "2026-08-03T13:00:00Z",
    };
    const endedRoom: Conversation = {
      ...endedRoomConversation,
      room_ended_at: "2026-12-01T07:00:00Z",
      room_session_at: "2026-12-01T05:00:00Z",
    };
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "rooms-csrf" }));
      }
      if (path.endsWith("/api/v1/conversations/presence")) {
        return Promise.resolve(
          jsonResponse({ heartbeat_after_ms: 60000, share_presence: true }),
        );
      }
      return Promise.resolve(
        listResponse([
          directConversation,
          activeClassConversation,
          liveRoom,
          endedRoom,
        ]),
      );
    });

    renderPage("/app/messages", fetchMock);

    const liveTitle = await screen.findByText("Toán 10A");
    const liveRow = liveTitle.closest("li") as HTMLElement;
    // "Buổi dd/MM · <title>" plus a visible kind chip.
    expect(
      liveRow.querySelector(".conversation-list__title"),
    ).toHaveTextContent(/^Buổi \d{2}\/\d{2} · Toán 10A/);
    expect(liveRow.querySelector(".conversation-list__kind")).toHaveTextContent(
      "Phòng học",
    );
    const classRow = screen
      .getByText("Đại số tuyến tính")
      .closest("li") as HTMLElement;
    expect(
      classRow.querySelector(".conversation-list__kind"),
    ).toHaveTextContent("Lớp");
    expect(
      screen
        .getByText("TutorHub Student")
        .closest("li")
        ?.querySelector(".conversation-list__kind"),
    ).toBeNull();

    // Ended rooms start collapsed, with a count and a controlled list.
    const toggle = screen.getByRole("button", {
      name: /^Phòng học đã kết thúc/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("1");
    const endedList = document.getElementById(
      toggle.getAttribute("aria-controls") ?? "",
    );
    expect(endedList).not.toBeNull();
    expect(endedList).not.toBeVisible();
    expect(
      within(endedList as HTMLElement).getByText("Phòng ôn tập Toán"),
    ).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(endedList).toBeVisible();
    expect(
      JSON.parse(localStorage.getItem(preferencesKey) ?? "{}"),
    ).toMatchObject({ expanded: ["endedRooms"] });

    // Search still finds an ended room, outside the folded section.
    fireEvent.click(toggle);
    const search = screen.getByRole("searchbox", {
      name: "Tìm cuộc trò chuyện",
    });
    fireEvent.change(search, { target: { value: "on tap" } });
    expect(screen.getByText("Phòng ôn tập Toán")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /^Phòng học đã kết thúc/ }),
    ).toBeNull();
  });

  it("remembers an expanded ended-rooms section across visits (MSG-UX-POLISH-01)", async () => {
    localStorage.setItem(
      preferencesKey,
      JSON.stringify({ collapsed: [], expanded: ["endedRooms"], pinned: [] }),
    );
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          listResponse([directConversation, endedRoomConversation]),
        ),
      );

    renderPage("/app/messages", fetchMock);

    const toggle = await screen.findByRole("button", {
      name: /^Phòng học đã kết thúc/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Phòng ôn tập Toán")).toBeVisible();
    localStorage.clear();
  });

  it("nests a class's ended sessions under its row (MSG-UX-SESSIONS-NEST-01)", async () => {
    const session = (day: number): Conversation => ({
      ...endedRoomConversation,
      class_id: activeClassID,
      id: `5a0e0000-0000-4000-8000-0000000000${String(day).padStart(2, "0")}`,
      media_space_id: `6b1f0000-0000-4000-8000-0000000000${String(day).padStart(2, "0")}`,
      room_ended_at: `2026-12-${String(day).padStart(2, "0")}T13:30:00Z`,
      room_session_at: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z`,
      title: "Đại số tuyến tính",
      updated_at: `2026-12-${String(day).padStart(2, "0")}T13:00:00Z`,
    });
    const sessions = [1, 2, 3, 4, 5, 6].map(session);
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "nest-csrf" }));
      }
      if (path.endsWith("/api/v1/conversations/presence")) {
        return Promise.resolve(
          jsonResponse({ heartbeat_after_ms: 60000, share_presence: true }),
        );
      }
      return Promise.resolve(
        listResponse([
          directConversation,
          activeClassConversation,
          ...sessions,
          // A room without a class keeps the "Ended class rooms" section.
          endedRoomConversation,
        ]),
      );
    });

    renderPage("/app/messages", fetchMock);

    const toggle = await screen.findByRole("button", {
      name: /^6 buổi đã kết thúc/,
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const group = document.getElementById(
      toggle.getAttribute("aria-controls") ?? "",
    ) as HTMLElement;
    expect(group).not.toBeVisible();
    // The group sits right under its class row.
    const classRow = screen
      .getByText("Đại số tuyến tính")
      .closest("li") as HTMLElement;
    expect(classRow.nextElementSibling).toContainElement(toggle);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(group).toBeVisible();
    // Newest first, five before "Show more", each with its date and time.
    const links = within(group).getAllByRole("link");
    expect(links).toHaveLength(5);
    expect(links[0]).toHaveAccessibleName(
      /^Buổi 06\/12 · \d{2}:\d{2}, Đại số tuyến tính/,
    );
    expect(links[0]).toHaveAttribute(
      "href",
      `/app/messages/${sessions[5]!.id}`,
    );
    fireEvent.click(
      within(group).getByRole("button", { name: "Xem thêm 1 buổi" }),
    );
    expect(within(group).getAllByRole("link")).toHaveLength(6);

    // Only the classless room is left in the ended section.
    const ended = screen.getByRole("button", {
      name: /^Phòng học đã kết thúc/,
    });
    expect(ended).toHaveTextContent("1");

    // Search lists every match flat, without the nested group.
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Tìm cuộc trò chuyện" }),
      { target: { value: "dai so" } },
    );
    expect(
      screen.queryByRole("button", { name: /buổi đã kết thúc/ }),
    ).toBeNull();
  });

  it("beats presence while open and turns sharing off from Messages options (MSG-UX-POLISH-01)", async () => {
    const presenceRequests: { body: string; method: string }[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "presence-csrf" });
      }
      if (path.endsWith("/api/v1/conversations/presence")) {
        const body = request.method === "PUT" ? await request.text() : "";
        presenceRequests.push({ body, method: request.method });
        return jsonResponse({
          heartbeat_after_ms: 60000,
          share_presence: request.method === "PUT" ? false : true,
        });
      }
      return listResponse([directConversation]);
    });

    renderPage("/app/messages", fetchMock);

    await waitFor(() =>
      expect(presenceRequests.map((entry) => entry.method)).toEqual(["POST"]),
    );
    const options = screen.getByRole("button", { name: "Tùy chọn Tin nhắn" });
    act(() => options.focus());
    fireEvent.keyDown(options, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    const toggle = within(menu).getByRole("menuitemcheckbox", {
      name: /Hiển thị trạng thái hoạt động/,
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle);

    await waitFor(() => expect(presenceRequests.at(-1)?.method).toBe("PUT"));
    expect(JSON.parse(presenceRequests.at(-1)?.body ?? "{}")).toEqual({
      share_presence: false,
    });
  });

  it("keeps history visible while feature controls disable creation", async () => {
    const base = availableTenantCapabilities(tenantID);
    const capabilities: TenantCapabilities = {
      ...base,
      features: {
        ...base.features,
        conversations: {
          configured_enabled: false,
          enabled: false,
        },
      },
      operations: {
        ...base.operations,
        create_conversation: {
          available: false,
          reason: "feature_disabled",
        },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue(listResponse());

    renderPage("/app/messages", fetchMock, capabilities);

    expect(await screen.findByText("TutorHub Student")).toBeInTheDocument();
    expect(screen.getByText("100+ chưa đọc")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Bắt đầu trò chuyện" }),
    ).toBeDisabled();
    expect(screen.getByText(/Tính năng này đang bị tắt/)).toBeInTheDocument();
  });

  it("restores focus to the opener when Escape closes the create dialog", async () => {
    const fetchMock = vi.fn().mockResolvedValue(listResponse());

    renderPage("/app/messages", fetchMock);

    const trigger = await screen.findByRole("button", {
      name: "Bắt đầu trò chuyện",
    });
    fireEvent.click(trigger);
    const email = await screen.findByRole("textbox", {
      name: "Email thành viên",
    });
    await waitFor(() => expect(email).toHaveFocus());

    fireEvent.keyDown(email, { code: "Escape", key: "Escape" });

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(trigger).toHaveFocus();
  });

  it("validates, normalizes, creates, announces, and opens a direct conversation", async () => {
    const requests: Request[] = [];
    const capabilities = availableTenantCapabilities(tenantID);
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      requests.push(request);
      const path = new URL(request.url).pathname;
      if (path.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(
          jsonResponse({ csrf_token: "conversation-csrf" }),
        );
      }
      if (
        path.endsWith("/api/v1/conversations/direct") &&
        request.method === "POST"
      ) {
        return Promise.resolve(jsonResponse(directConversation, 201));
      }
      if (
        path.endsWith(`/api/v1/conversations/${directID}/messages`) &&
        request.method === "GET"
      ) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/tenants/${tenantID}/capabilities`)) {
        return Promise.resolve(jsonResponse(capabilities));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(listResponse([]));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderPage("/app/messages", fetchMock, capabilities);

    fireEvent.click(
      await screen.findByRole("button", { name: "Bắt đầu trò chuyện" }),
    );
    const submit = screen.getByRole("button", { name: "Tạo trò chuyện" });
    fireEvent.click(submit);
    expect(await screen.findByText("Hãy nhập email thành viên.")).toBeVisible();

    fireEvent.change(screen.getByLabelText("Email thành viên"), {
      target: { value: " Student@Example.COM " },
    });
    fireEvent.click(submit);

    expect(
      await screen.findByText("Đã mở cuộc trò chuyện TutorHub Student."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "TutorHub Student" }),
      ).toHaveFocus(),
    );
    const createRequest = requests.find(
      (request) =>
        request.method === "POST" &&
        new URL(request.url).pathname.endsWith("/api/v1/conversations/direct"),
    );
    await expect(createRequest?.clone().json()).resolves.toEqual({
      target_member_email: "student@example.com",
    });
  });

  it("filters by accent-insensitive search, Zalo-style tabs and the category menu", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          listResponse([
            directConversation,
            activeClassConversation,
            endedRoomConversation,
          ]),
        ),
      );

    renderPage("/app/messages", fetchMock);

    expect(await screen.findByText("Đại số tuyến tính")).toBeInTheDocument();
    const search = screen.getByRole("searchbox", {
      name: "Tìm cuộc trò chuyện",
    });
    fireEvent.change(search, { target: { value: "  DAI SO " } });
    expect(screen.getByText("Đại số tuyến tính")).toBeInTheDocument();
    expect(screen.queryByText("TutorHub Student")).not.toBeInTheDocument();
    expect(screen.queryByText("Phòng ôn tập Toán")).not.toBeInTheDocument();
    expect(screen.getByText("1 cuộc trò chuyện phù hợp")).toBeInTheDocument();
    fireEvent.change(search, { target: { value: "" } });

    const filters = screen.getByRole("group", {
      name: "Lọc cuộc trò chuyện",
    });
    const unread = within(filters).getByRole("button", { name: /^Chưa đọc/ });
    expect(unread).toHaveTextContent("1");
    fireEvent.click(unread);
    expect(unread).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("TutorHub Student")).toBeInTheDocument();
    expect(screen.queryByText("Đại số tuyến tính")).not.toBeInTheDocument();

    // Only the two tabs and the category menu sit in the row.
    expect(
      within(filters)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Tất cả", "Chưa đọc1", "Phân loại"]);
    const trigger = within(filters).getByRole("button", { name: "Phân loại" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    act(() => trigger.focus());
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(
      (await screen.findAllByRole("menuitemradio")).map(
        (item) => item.textContent,
      ),
    ).toEqual(["Lớp học", "Trực tiếp", "Phòng trực tuyến"]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
    );

    await pickCategory(filters, "Lớp học");
    expect(screen.getByText("Đại số tuyến tính")).toBeInTheDocument();
    expect(screen.queryByText("TutorHub Student")).not.toBeInTheDocument();
    // The menu button now names the chosen kind and is the active tab.
    const active = within(filters).getByRole("button", {
      name: "Phân loại: Lớp học",
    });
    expect(active).toHaveTextContent("Lớp học");
    expect(active).toHaveAttribute("data-active", "true");
    expect(unread).toHaveAttribute("aria-pressed", "false");

    await pickCategory(filters, "Trực tiếp");
    expect(screen.getByText("TutorHub Student")).toBeInTheDocument();
    expect(screen.queryByText("Đại số tuyến tính")).not.toBeInTheDocument();

    await pickCategory(filters, "Phòng trực tuyến");
    expect(screen.getByText("Phòng ôn tập Toán")).toBeInTheDocument();
    expect(screen.queryByText("TutorHub Student")).not.toBeInTheDocument();

    // "Tất cả" clears the category.
    fireEvent.click(within(filters).getByRole("button", { name: "Tất cả" }));
    expect(
      within(filters).getByRole("button", { name: "Phân loại" }),
    ).not.toHaveAttribute("data-active");
    expect(screen.getByText("TutorHub Student")).toBeInTheDocument();
  });

  it("pins conversations into a collapsible Favorites group only after a click", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          listResponse([directConversation, activeClassConversation]),
        ),
      );

    renderPage("/app/messages", fetchMock);

    expect(await screen.findByText("Đại số tuyến tính")).toBeInTheDocument();
    expect(
      setItem.mock.calls.some(([key]) =>
        String(key).startsWith("tutorhub.conversation-prefs:"),
      ),
    ).toBe(false);
    expect(localStorage.getItem(preferencesKey)).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^Đã ghim/ }),
    ).not.toBeInTheDocument();

    await chooseRowAction("Đại số tuyến tính", "Ghim hội thoại");
    expect(JSON.parse(localStorage.getItem(preferencesKey) ?? "{}")).toEqual({
      pinned: [activeClassConversationID],
      collapsed: [],
    });
    const favorites = screen.getByRole("button", { name: /^Đã ghim/ });
    expect(favorites).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /^Trò chuyện/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    const favoritesList = document.getElementById(
      favorites.getAttribute("aria-controls") ?? "",
    );
    expect(favoritesList).not.toBeNull();
    expect(
      within(favoritesList as HTMLElement).getByText("Đại số tuyến tính"),
    ).toBeInTheDocument();
    expect(
      within(favoritesList as HTMLElement).queryByText("TutorHub Student"),
    ).not.toBeInTheDocument();

    fireEvent.click(favorites);
    expect(favorites).toHaveAttribute("aria-expanded", "false");
    expect(favoritesList).not.toBeVisible();
    expect(JSON.parse(localStorage.getItem(preferencesKey) ?? "{}")).toEqual({
      pinned: [activeClassConversationID],
      collapsed: ["favorites"],
    });

    fireEvent.click(favorites);
    await chooseRowAction("Đại số tuyến tính", "Bỏ ghim hội thoại");
    expect(localStorage.getItem(preferencesKey)).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^Đã ghim/ }),
    ).not.toBeInTheDocument();
  });

  it("shows search shortcuts on focus and opens a prefilled direct conversation", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => Promise.resolve(listResponse()));

    renderPage("/app/messages", fetchMock);

    const search = await screen.findByRole("searchbox", {
      name: "Tìm cuộc trò chuyện",
    });
    expect(screen.queryByText("Lối tắt")).not.toBeInTheDocument();
    act(() => search.focus());
    expect(screen.getByText("Lối tắt")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Tìm hoặc tham gia lớp học/ }),
    ).toHaveAttribute("href", "/app/classrooms");

    fireEvent.keyDown(search, { key: "Escape" });
    expect(screen.queryByText("Lối tắt")).not.toBeInTheDocument();
    expect(search).toHaveFocus();

    fireEvent.change(search, { target: { value: " Student@Example.com " } });
    expect(
      screen.getByText("Không có cuộc trò chuyện phù hợp"),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Nhắn tin trực tiếp bằng email/ }),
    );
    const email = await screen.findByRole("textbox", {
      name: "Email thành viên",
    });
    expect(email).toHaveValue("student@example.com");

    fireEvent.keyDown(email, { code: "Escape", key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Bắt đầu trò chuyện" }),
    ).toHaveFocus();
  });

  describe("MSG-AVATAR-SEARCH-CLASSIN-01 ClassIn search", () => {
    function renderList() {
      const fetchMock = vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            listResponse([
              directConversation,
              activeClassConversation,
              endedRoomConversation,
            ]),
          ),
        );
      renderPage("/app/messages", fetchMock);
    }

    const filtersGroup = () =>
      screen.queryByRole("group", { name: "Lọc cuộc trò chuyện" });
    const listPanel = () =>
      document.querySelector(".conversation-list-panel__scroll");

    it("swaps the chips and list for a full shortcut panel on an empty focus", async () => {
      renderList();
      const search = await screen.findByRole("searchbox", {
        name: "Tìm cuộc trò chuyện",
      });
      await screen.findByText("Đại số tuyến tính");
      // Idle: chips and list, no panel, no clear button.
      expect(filtersGroup()).toBeInTheDocument();
      expect(listPanel()).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "Xóa tìm kiếm" }),
      ).not.toBeInTheDocument();

      act(() => search.focus());
      const panel = document.querySelector(".conversation-shortcuts--panel");
      expect(panel).not.toBeNull();
      expect(
        within(panel as HTMLElement).getByText("Lối tắt"),
      ).toBeInTheDocument();
      expect(filtersGroup()).not.toBeInTheDocument();
      expect(listPanel()).not.toBeVisible();
      const clear = screen.getByRole("button", { name: "Xóa tìm kiếm" });

      // Moving focus inside the search area keeps the panel open, and a
      // click on its empty space does not blur the search.
      fireEvent.focusOut(search, { relatedTarget: clear });
      expect(filtersGroup()).not.toBeInTheDocument();
      expect(
        fireEvent.mouseDown(within(panel as HTMLElement).getByText("Lối tắt")),
      ).toBe(false);

      // The clear button closes search mode and keeps focus on the input.
      fireEvent.click(clear);
      expect(document.querySelector(".conversation-shortcuts")).toBeNull();
      expect(filtersGroup()).toBeInTheDocument();
      expect(listPanel()).toBeVisible();
      expect(search).toHaveFocus();

      // Escape does the same.
      act(() => search.blur());
      act(() => search.focus());
      expect(filtersGroup()).not.toBeInTheDocument();
      fireEvent.keyDown(search, { key: "Escape" });
      expect(filtersGroup()).toBeInTheDocument();
      expect(search).toHaveFocus();

      // Leaving the search area closes the panel too.
      act(() => search.blur());
      act(() => search.focus());
      expect(filtersGroup()).not.toBeInTheDocument();
      fireEvent.focusOut(search, { relatedTarget: null });
      expect(filtersGroup()).toBeInTheDocument();
      expect(screen.getByText("Đại số tuyến tính")).toBeVisible();
    });

    it("keeps chips over the results and puts the shortcuts inside the scroller while typing", async () => {
      renderList();
      const search = await screen.findByRole("searchbox", {
        name: "Tìm cuộc trò chuyện",
      });
      await screen.findByText("Đại số tuyến tính");

      act(() => search.focus());
      fireEvent.change(search, { target: { value: "dai so" } });
      const filters = filtersGroup();
      expect(filters).toBeInTheDocument();
      const scroller = listPanel() as HTMLElement;
      expect(scroller).toBeVisible();
      expect(within(scroller).getByText("Đại số tuyến tính")).toBeVisible();
      expect(scroller.lastElementChild).toHaveClass(
        "conversation-shortcuts--results",
      );
      expect(
        within(scroller).getByRole("link", {
          name: /Tìm hoặc tham gia lớp học/,
        }),
      ).toHaveAttribute("href", "/app/classrooms");
      expect(
        document.querySelector(".conversation-shortcuts--panel"),
      ).toBeNull();
      // The filters still narrow the results.
      await pickCategory(filters as HTMLElement, "Trực tiếp");
      expect(
        screen.getByText("Không có cuộc trò chuyện phù hợp"),
      ).toBeInTheDocument();
      fireEvent.click(
        within(filters as HTMLElement).getByRole("button", { name: "Tất cả" }),
      );

      // Deleting the text while focused returns to the shortcut panel (the
      // menu took focus, so come back to the search first).
      act(() => search.focus());
      expect(
        document.querySelector(".conversation-shortcuts--panel"),
      ).toBeNull();
      fireEvent.change(search, { target: { value: "" } });
      expect(
        document.querySelector(".conversation-shortcuts--panel"),
      ).not.toBeNull();
      expect(filtersGroup()).not.toBeInTheDocument();

      // A value reset while the input is not focused never opens the panel.
      fireEvent.focusOut(search, { relatedTarget: null });
      act(() => search.blur());
      fireEvent.change(search, { target: { value: "toan" } });
      fireEvent.change(search, { target: { value: "" } });
      expect(document.querySelector(".conversation-shortcuts")).toBeNull();
      expect(filtersGroup()).toBeInTheDocument();
    });
  });

  it("draws people as Zalo avatars and classes and rooms as ClassIn covers", async () => {
    const roomWithClass: Conversation = {
      ...endedRoomConversation,
      id: "0b7c2d1e-3f4a-4b5c-8d6e-7f8091a2b3c4",
      class_id: activeClassID,
      media_space_id: "7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918",
      // Still open: an ended session would fold under its class row.
      media_space_status: "open",
      title: "Phòng học Đại số",
    };
    localStorage.setItem(
      `tutorhub.classroom-prefs:${tenantID}:${teacherID}`,
      JSON.stringify({ pinned: [], covers: { [activeClassID]: "lilac-dusk" } }),
    );
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          listResponse([
            directConversation,
            activeClassConversation,
            roomWithClass,
            endedRoomConversation,
          ]),
        ),
      );
    renderPage("/app/messages", fetchMock);

    const avatarOf = async (title: string) => {
      const link = (await screen.findByText(title)).closest("a");
      expect(link).not.toBeNull();
      return (link as HTMLElement).querySelector(".conversation-avatar");
    };

    const person = await avatarOf("TutorHub Student");
    expect(person).toHaveClass("user-avatar");
    expect(person).toHaveAttribute("aria-hidden", "true");
    expect(person).toHaveAttribute("data-avatar", "default");
    expect(person).toHaveTextContent("");

    // The class and its room share the cover chosen for the class.
    for (const title of ["Đại số tuyến tính", "Phòng học Đại số"]) {
      const cover = await avatarOf(title);
      expect(cover).toHaveClass("conversation-avatar--cover");
      expect(cover?.querySelector(".class-cover-art")).toHaveAttribute(
        "data-cover",
        "lilac-dusk",
      );
      expect(
        cover?.querySelector(".conversation-avatar__badge"),
      ).not.toBeNull();
    }

    // A standalone room gets a stable cover from its media space.
    const standalone = await avatarOf("Phòng ôn tập Toán");
    expect(standalone?.querySelector(".class-cover-art")).toHaveAttribute(
      "data-cover",
      defaultCoverTheme(endedRoomConversation.media_space_id ?? ""),
    );
    expect(document.querySelector(".conversation-list [data-tone]")).toBeNull();
  });

  it("shows the presence dot only while the direct peer is online (MSG-UX-POLISH-01)", async () => {
    const online: Conversation = {
      ...directConversation,
      peer_presence: { status: "online" },
    };
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith(`/api/v1/conversations/${directID}/messages`)) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/conversations/${directID}`)) {
        return Promise.resolve(jsonResponse(online));
      }
      return Promise.resolve(listResponse([online]));
    });
    renderPage(`/app/messages/${directID}`, fetchMock);

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "TutorHub Student",
    });
    const header = heading.closest("header") as HTMLElement;
    const avatar = header.querySelector(
      ".conversation-detail-panel__avatar .user-avatar",
    );
    expect(avatar).toHaveClass("conversation-avatar--sm");
    expect(avatar).toHaveAttribute("data-avatar", "default");
    expect(
      header.querySelector(
        '.conversation-detail-panel__avatar .conversation-presence-dot[aria-hidden="true"]',
      ),
    ).not.toBeNull();
    expect(
      within(header).getByText("Đang hoạt động", { exact: true }),
    ).toHaveAttribute("data-state", "online");
    // The list row carries the same dot, and says it in words.
    const row = screen.getByRole("link", { name: /TutorHub Student/ });
    expect(row.querySelector(".conversation-presence-dot")).not.toBeNull();
    expect(row).toHaveAccessibleName(/Đang hoạt động/);
    // Online gets the dot, never the recent-activity pill.
    expect(document.querySelector(".conversation-presence-badge")).toBeNull();
    // The welcome block uses the large size of the same avatar.
    await waitFor(() =>
      expect(
        document.querySelector(
          ".conversation-welcome .user-avatar.conversation-avatar--lg",
        ),
      ).not.toBeNull(),
    );
  });

  it("welcomes a new class conversation with real class shortcuts", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (
        path.endsWith(
          `/api/v1/conversations/${activeClassConversationID}/messages`,
        )
      ) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/conversations/${activeClassConversationID}`)) {
        return Promise.resolve(jsonResponse(activeClassConversation));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(listResponse([activeClassConversation]));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderPage(`/app/messages/${activeClassConversationID}`, fetchMock);

    const heading = await screen.findByRole("heading", {
      name: "Đại số tuyến tính",
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(
      await screen.findByRole("heading", {
        name: "Lớp học mới bắt đầu từ đây",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Thêm thành viên/ }),
    ).toHaveAttribute("href", `/app/classrooms/${activeClassID}?tab=members`);
    expect(
      screen.getByRole("link", { name: /Quản lý buổi học & tài liệu/ }),
    ).toHaveAttribute("href", `/app/classrooms/${activeClassID}`);
    for (const link of screen.getAllByRole("link", { name: /^Vào lớp học/ })) {
      expect(link).toHaveAttribute("href", `/app/classrooms/${activeClassID}`);
    }
    expect(
      screen.getByRole("link", { name: /^Kho tài liệu lớp/ }),
    ).toHaveAttribute("href", `/app/classrooms/${activeClassID}?tab=materials`);
    expect(
      screen.getByRole("link", { name: "Mở kho tài liệu lớp" }),
    ).toHaveAttribute("href", `/app/classrooms/${activeClassID}?tab=materials`);
    expect(
      screen.getByRole("textbox", { name: "Tin nhắn mới" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Đính kèm tệp hoặc ảnh" }),
    ).not.toBeInTheDocument();
  });

  it("shows the real presence line, no fake dot and no header pin (MSG-UX-POLISH-01)", async () => {
    const recent: Conversation = {
      ...directConversation,
      peer_presence: { inactive_minutes: 15, status: "recent" },
    };
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith(`/api/v1/conversations/${directID}/messages`)) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/conversations/${directID}`)) {
        return Promise.resolve(jsonResponse(recent));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(listResponse([recent]));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderPage(`/app/messages/${directID}`, fetchMock);

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: "TutorHub Student",
    });
    const header = heading.closest("header");
    expect(header).not.toBeNull();
    // Presence reads as a plain status line under the name; the kind label
    // ("Trực tiếp") and the participant chips are gone from the header. A
    // peer who is not online right now gets no green dot.
    expect(
      within(header as HTMLElement).getByText("Hoạt động 15 phút trước", {
        exact: true,
      }),
    ).toHaveClass("conversation-detail-panel__meta");
    expect(header?.textContent).not.toContain("Trực tiếp");
    expect(header?.textContent).not.toContain("Đang hoạt động");
    expect(header?.querySelector(".conversation-presence-dot")).toBeNull();
    // Messenger-style: the avatar carries a green "15 phút" pill instead,
    // hidden from assistive technology (the status line says it in words).
    const headerBadge = header?.querySelector(
      ".conversation-detail-panel__avatar .conversation-presence-badge",
    );
    expect(headerBadge).toHaveTextContent("15 phút");
    expect(headerBadge).toHaveAttribute("aria-hidden", "true");
    // The list row gets the same pill and says the full line in words.
    const row = screen.getByRole("link", { name: /TutorHub Student/ });
    expect(
      row.querySelector(
        ".conversation-list__avatar .conversation-presence-badge",
      ),
    ).toHaveTextContent("15 phút");
    expect(row).toHaveAccessibleName(/Hoạt động 15 phút trước/);
    expect(
      screen.queryByRole("list", { name: "Thành viên" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("TutorHub Teacher")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("teacher@example.com");

    // Pinning lives in the info panel and the row menu, not the header; a
    // direct chat has no one-tab sub-bar either.
    expect(
      screen.queryByRole("button", { name: "Ghim cuộc trò chuyện" }),
    ).not.toBeInTheDocument();
    expect(document.querySelector(".conversation-subbar")).toBeNull();
  });

  it("shows the viewer's nickname in the list, the header and search (MSG-NICKNAME-01)", async () => {
    const named: Conversation = {
      ...directConversation,
      viewer_nickname: "Cô My",
    };
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith(`/api/v1/conversations/${directID}/messages`)) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/conversations/${directID}`)) {
        return Promise.resolve(jsonResponse(named));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(listResponse([named]));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderPage(`/app/messages/${directID}`, fetchMock);

    expect(
      await screen.findByRole("heading", { level: 2, name: "Cô My" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Cô My/ })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tùy chọn cho Cô My" }),
    ).toBeInTheDocument();

    // The member's own name still finds the conversation.
    fireEvent.change(screen.getByRole("searchbox", { name: /Tìm/ }), {
      target: { value: "tutorhub student" },
    });
    expect(
      await screen.findByRole("link", { name: /Cô My/ }),
    ).toBeInTheDocument();
  });

  it("opens the conversation info panel from the header and hands search to the thread (MSG-INFO-PANEL-01)", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith(`/api/v1/conversations/${directID}/messages`)) {
        return Promise.resolve(emptyMessagePageResponse());
      }
      if (path.endsWith(`/api/v1/conversations/${directID}`)) {
        return Promise.resolve(jsonResponse(directConversation));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(listResponse([directConversation]));
      }
      if (/\/conversations\/[^/]+\/(pins|polls|viewer-marks)$/.test(path)) {
        return Promise.resolve(jsonResponse({ items: [] }));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderPage(`/app/messages/${directID}`, fetchMock);
    await screen.findByRole("heading", { level: 2, name: "TutorHub Student" });

    const toggle = screen.getByRole("button", { name: "Thông tin hội thoại" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);

    const panel = await screen.findByRole("complementary", {
      name: "Thông tin hội thoại",
    });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-controls", panel.id);
    await waitFor(() =>
      expect(
        within(panel).getByRole("heading", {
          level: 2,
          name: "Thông tin hội thoại",
        }),
      ).toHaveFocus(),
    );
    expect(
      await within(panel).findByText("Chưa có ảnh nào trong cuộc trò chuyện."),
    ).toBeVisible();

    // The delete row reuses the page's confirmation.
    fireEvent.click(
      within(panel).getByRole("button", { name: /Xóa cuộc trò chuyện/ }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Xóa cuộc trò chuyện?",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "Hủy" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Search stays in the thread header, and the panel has neither a
    // Search tile nor a ⋮ menu.
    expect(
      within(panel).queryByRole("button", { name: "Tìm" }),
    ).not.toBeInTheDocument();
    expect(
      within(panel).queryByRole("button", { name: "Tùy chọn hội thoại" }),
    ).not.toBeInTheDocument();

    // Not docked (this test viewport): the panel covers the toggle, so ✕
    // stays and hands focus back to the toggle.
    fireEvent.click(
      within(panel).getByRole("button", {
        name: "Đóng thông tin hội thoại",
      }),
    );
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    await waitFor(() => expect(toggle).toHaveFocus());
  });

  it("conceals a foreign or missing conversation without rendering cached detail", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith(`/api/v1/conversations/${directID}`)) {
        return Promise.resolve(
          jsonResponse(
            {
              type: "urn:tutorhub:problem:http-404",
              title: "Not found",
              status: 404,
            },
            404,
          ),
        );
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(listResponse());
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    const queryClient = renderPage(`/app/messages/${directID}`, fetchMock);
    queryClient.setQueryData(
      ["conversations", tenantID, "detail", directID],
      directConversation,
    );
    await queryClient.invalidateQueries({
      queryKey: ["conversations", tenantID, "detail", directID],
    });

    expect(
      await screen.findByRole("heading", {
        name: "Cuộc trò chuyện không khả dụng",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("TutorHub Teacher")).not.toBeInTheDocument();
  });

  describe("MSG-WELCOME-3D-01 welcome carousel", () => {
    const carouselName = "Giới thiệu tính năng TutorHub";

    function stubViewport(wide: boolean) {
      vi.stubGlobal("matchMedia", (query: string) => ({
        addEventListener: vi.fn(),
        addListener: vi.fn(),
        dispatchEvent: vi.fn(),
        matches: query === "(min-width: 860px)" ? wide : false,
        media: query,
        onchange: null,
        removeEventListener: vi.fn(),
        removeListener: vi.fn(),
      }));
    }

    function slideLabels(carousel: HTMLElement) {
      return within(carousel)
        .getAllByRole("group", { hidden: true })
        .filter(
          (group) => group.getAttribute("aria-roledescription") === "slide",
        )
        .map((group) => group.getAttribute("aria-label"));
    }

    it("welcomes desktop users with real, capability-filtered features while no conversation is open", async () => {
      stubViewport(true);
      renderPage("/app/messages", vi.fn().mockResolvedValue(listResponse()));

      const carousel = await screen.findByRole("region", {
        name: carouselName,
      });
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: "Chào mừng đến với TutorHub!",
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Chọn một cuộc trò chuyện ở danh sách bên trái để bắt đầu nhắn tin.",
        ),
      ).toBeInTheDocument();
      // The fixture enables the Code tool but not whiteboards or files.
      expect(slideLabels(carousel)).toEqual([
        "1 / 4: Nhắn tin lớp học & trò chuyện riêng",
        "2 / 4: Phòng học trực tuyến",
        "3 / 4: Lịch học & nhắc lịch",
        "4 / 4: Code cùng nhau trong lớp",
      ]);
      expect(
        within(carousel).queryByText("Bảng trắng cộng tác"),
      ).not.toBeInTheDocument();
      expect(
        within(carousel).queryByText("Tài liệu & trình chiếu PDF"),
      ).not.toBeInTheDocument();
      expect(localStorage.length).toBe(0);
    });

    it("keeps the compact prompt and skips the carousel below 860px", async () => {
      stubViewport(false);
      renderPage("/app/messages", vi.fn().mockResolvedValue(listResponse()));

      expect(await screen.findByText("TutorHub Student")).toBeInTheDocument();
      expect(screen.getByText("Chọn một cuộc trò chuyện")).toBeInTheDocument();
      expect(
        screen.queryByRole("region", { name: carouselName }),
      ).not.toBeInTheDocument();
    });

    it("opens the existing create dialog from the carousel and returns focus to it", async () => {
      stubViewport(true);
      renderPage("/app/messages", vi.fn().mockResolvedValue(listResponse()));

      const carousel = await screen.findByRole("region", {
        name: carouselName,
      });
      const cta = within(carousel).getByRole("button", {
        name: "Bắt đầu trò chuyện",
      });
      fireEvent.click(cta);

      const email = await screen.findByRole("textbox", {
        name: "Email thành viên",
      });
      await waitFor(() => expect(email).toHaveFocus());
      fireEvent.keyDown(email, { code: "Escape", key: "Escape" });

      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
      expect(cta).toHaveFocus();
    });

    it("blocks the carousel start action with the same reason as the header", async () => {
      stubViewport(true);
      const base = availableTenantCapabilities(tenantID);
      renderPage("/app/messages", vi.fn().mockResolvedValue(listResponse()), {
        ...base,
        operations: {
          ...base.operations,
          create_conversation: {
            available: false,
            reason: "feature_disabled",
          },
        },
      });

      const carousel = await screen.findByRole("region", {
        name: carouselName,
      });
      const cta = within(carousel).getByRole("button", {
        name: "Bắt đầu trò chuyện",
      });
      expect(cta).toBeDisabled();
      expect(cta).toHaveAccessibleDescription(
        "Tính năng này đang bị tắt cho workspace hiện tại.",
      );
    });

    it("does not show the carousel once a conversation is selected", async () => {
      stubViewport(true);
      const fetchMock = vi.fn().mockImplementation((request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith(`/api/v1/conversations/${directID}/messages`)) {
          return Promise.resolve(emptyMessagePageResponse());
        }
        if (path.endsWith(`/api/v1/conversations/${directID}`)) {
          return Promise.resolve(jsonResponse(directConversation));
        }
        if (path.endsWith("/api/v1/conversations")) {
          return Promise.resolve(listResponse([directConversation]));
        }
        return Promise.reject(new Error(`Unexpected request: ${request.url}`));
      });

      renderPage(`/app/messages/${directID}`, fetchMock);

      expect(
        await screen.findByRole("heading", {
          level: 2,
          name: "TutorHub Student",
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("region", { name: carouselName }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Chào mừng đến với", { exact: false }),
      ).not.toBeInTheDocument();
    });
  });

  it("previews card messages as cards in the conversation list", async () => {
    const card = (
      id: string,
      conversationID: string,
      own: boolean,
      embed: unknown,
    ) =>
      ({
        id,
        conversation_id: conversationID,
        sequence: 3,
        client_message_id: id,
        author: own
          ? { user_id: teacherID, display_name: "TutorHub Teacher" }
          : { user_id: studentID, display_name: "TutorHub Student" },
        content: "",
        attachments: [],
        embed,
        state: "active",
        version: 1,
        created_at: "2026-08-03T12:00:00Z",
        updated_at: "2026-08-03T12:00:00Z",
      }) as Message;
    const seedPage = (
      queryClient: QueryClient,
      conversationID: string,
      item: Message,
    ) =>
      queryClient.setQueryData(
        conversationQueryKeys.messages(tenantID, conversationID),
        {
          pageParams: [undefined],
          pages: [
            {
              items: [item],
              read_state: null,
              unread_count: 0,
              unread_count_capped: false,
            } satisfies MessagePage,
          ],
        },
      );
    renderPage(
      "/app/messages",
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            listResponse([directConversation, activeClassConversation]),
          ),
        ),
      availableTenantCapabilities(tenantID),
      (queryClient) => {
        seedPage(
          queryClient,
          directID,
          card("10000000-0000-4000-8000-000000000031", directID, false, {
            kind: "contact_card",
            available: true,
            user_id: "0d6e7a51-5d3c-4c1b-8a6f-7e8a9b0c1d2e",
            display_name: "Lê Thu Hà",
          }),
        );
        seedPage(
          queryClient,
          activeClassConversationID,
          card(
            "10000000-0000-4000-8000-000000000032",
            activeClassConversationID,
            true,
            {
              kind: "instant_class",
              media_space_id: "d3b3a0b2-6b5e-4f5e-9a51-1c0f0e6d2c11",
              title: "Ôn tập chương 3",
              status: "scheduled",
              ends_at: "2026-08-03T12:15:00Z",
              remaining_seconds: 900,
              viewer_can_join: true,
            },
          ),
        );
      },
    );

    expect(
      await screen.findByText("[Danh thiếp] Lê Thu Hà"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Bạn: [Lớp học tạm thời] Ôn tập chương 3"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Đã gửi tệp đính kèm/)).not.toBeInTheDocument();
  });

  it("previews sticker messages as [Sticker] with the localized label (MSG-STICKER-03)", async () => {
    const sticker = (
      id: string,
      conversationID: string,
      own: boolean,
      embed: unknown,
    ) =>
      ({
        id,
        conversation_id: conversationID,
        sequence: 4,
        client_message_id: id,
        author: own
          ? { user_id: teacherID, display_name: "TutorHub Teacher" }
          : { user_id: studentID, display_name: "TutorHub Student" },
        content: "",
        attachments: [],
        embed,
        state: "active",
        version: 1,
        created_at: "2026-08-03T12:00:00Z",
        updated_at: "2026-08-03T12:00:00Z",
      }) as Message;
    const seed = (
      queryClient: QueryClient,
      conversationID: string,
      item: Message,
    ) =>
      queryClient.setQueryData(
        conversationQueryKeys.messages(tenantID, conversationID),
        {
          pageParams: [undefined],
          pages: [
            {
              items: [item],
              read_state: null,
              unread_count: 0,
              unread_count_capped: false,
            } satisfies MessagePage,
          ],
        },
      );
    renderPage(
      "/app/messages",
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            listResponse([directConversation, activeClassConversation]),
          ),
        ),
      availableTenantCapabilities(tenantID),
      (queryClient) => {
        seed(
          queryClient,
          directID,
          sticker("10000000-0000-4000-8000-000000000041", directID, false, {
            kind: "sticker",
            available: true,
            sticker_id: "noto_animated:1f602",
            pack_id: "noto_animated",
            labels: { vi: "Cười ra nước mắt", en: "Tears of joy" },
            asset: {
              animated_url: "/stickers/noto_animated/v1/1f602.webp",
              static_url: "/stickers/noto_animated/v1/1f602.static.webp",
              width: 160,
              height: 160,
            },
          }),
        );
        seed(
          queryClient,
          activeClassConversationID,
          sticker(
            "10000000-0000-4000-8000-000000000042",
            activeClassConversationID,
            true,
            { kind: "sticker", available: false },
          ),
        );
      },
    );

    expect(
      await screen.findByText("[Sticker] Cười ra nước mắt"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Bạn: Sticker không còn khả dụng"),
    ).toBeInTheDocument();
  });
  it("previews polls as [Bình chọn] and ignores device-only hidden IDs of an older build (MSG-SYNC-04)", async () => {
    const text = (id: string, sequence: number, content: string) =>
      ({
        id,
        conversation_id: directID,
        sequence,
        client_message_id: id,
        author: { user_id: studentID, display_name: "TutorHub Student" },
        content,
        attachments: [],
        state: "active",
        version: 1,
        created_at: `2026-08-03T12:0${sequence}:00Z`,
        updated_at: `2026-08-03T12:0${sequence}:00Z`,
      }) as Message;
    const older = text(
      "10000000-0000-4000-8000-000000000051",
      1,
      "Hẹn mai nhé",
    );
    const poll = {
      ...text(
        "10000000-0000-4000-8000-000000000053",
        3,
        "::: poll multiple\nĐi tham quan ở đâu?\n- Đà Lạt\n- Vũng Tàu\n:::",
      ),
      conversation_id: activeClassConversationID,
    } as Message;
    // The server leaves messages deleted for me out of every page, so the
    // cache never holds them; a stale local list changes nothing.
    localStorage.setItem(
      legacyThreadStateKey(directID),
      JSON.stringify({ hidden: [older.id] }),
    );
    const seed = (
      queryClient: QueryClient,
      conversationID: string,
      items: Message[],
    ) =>
      queryClient.setQueryData(
        conversationQueryKeys.messages(tenantID, conversationID),
        {
          pageParams: [undefined],
          pages: [
            {
              items,
              read_state: null,
              unread_count: 0,
              unread_count_capped: false,
            } satisfies MessagePage,
          ],
        },
      );
    renderPage(
      "/app/messages",
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(
            listResponse([directConversation, activeClassConversation]),
          ),
        ),
      availableTenantCapabilities(tenantID),
      (queryClient) => {
        seed(queryClient, directID, [older]);
        seed(queryClient, activeClassConversationID, [poll]);
      },
    );

    expect(await screen.findByText("Hẹn mai nhé")).toBeInTheDocument();
    expect(
      screen.getByText("TutorHub Student: [Bình chọn] Đi tham quan ở đâu?"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/::: poll/)).not.toBeInTheDocument();
  });

  it("previews the server's per-viewer last_message and its tombstone kind (MSG-SYNC-01/04)", async () => {
    const student = { user_id: studentID, display_name: "TutorHub Student" };
    const teacher = { user_id: teacherID, display_name: "TutorHub Teacher" };
    const cachedOlder = {
      id: "10000000-0000-4000-8000-000000000063",
      conversation_id: roomConversationID,
      sequence: 3,
      client_message_id: "20000000-0000-4000-8000-000000000063",
      author: student,
      content: "Tin cũ còn thấy",
      attachments: [],
      state: "active",
      version: 1,
      created_at: "2026-08-03T11:03:00Z",
      updated_at: "2026-08-03T11:03:00Z",
    } as Message;
    // A stale device-only list of an older build is never consulted.
    localStorage.setItem(
      legacyThreadStateKey(roomConversationID),
      JSON.stringify({ hidden: [cachedOlder.id] }),
    );
    const items: Conversation[] = [
      {
        ...directConversation,
        last_message: {
          author: student,
          created_at: "2026-08-03T09:05:00Z",
          excerpt: "**Hẹn** gặp lúc 7h",
          kind: "text",
          message_id: "10000000-0000-4000-8000-000000000061",
          sequence: 5,
          state: "active",
        },
      },
      {
        ...activeClassConversation,
        last_message: {
          author: student,
          created_at: "2026-08-03T12:05:00Z",
          deletion_kind: "moderated",
          message_id: "10000000-0000-4000-8000-000000000062",
          sequence: 9,
          state: "deleted",
        },
      },
      {
        ...archivedClassConversation,
        last_message: {
          author: teacher,
          created_at: "2026-08-03T10:05:00Z",
          excerpt: "",
          kind: "sticker",
          message_id: "10000000-0000-4000-8000-000000000065",
          sequence: 4,
          state: "active",
        },
      },
      {
        // MSG-SYNC-04: the server already skipped the newer message this
        // viewer deleted for themselves.
        ...endedRoomConversation,
        last_message: {
          author: student,
          created_at: "2026-08-03T11:03:00Z",
          excerpt: "Tin cũ còn thấy",
          kind: "text",
          message_id: cachedOlder.id,
          sequence: 3,
          state: "active",
        },
      },
    ];
    renderPage(
      "/app/messages",
      vi.fn().mockImplementation(() => Promise.resolve(listResponse(items))),
      availableTenantCapabilities(tenantID),
      (queryClient) =>
        queryClient.setQueryData(
          conversationQueryKeys.messages(tenantID, roomConversationID),
          {
            pageParams: [undefined],
            pages: [
              {
                items: [cachedOlder],
                read_state: null,
                unread_count: 0,
                unread_count_capped: false,
              } satisfies MessagePage,
            ],
          },
        ),
    );

    // Markup is stripped; a direct chat shows no author prefix.
    expect(await screen.findByText("Hẹn gặp lúc 7h")).toBeInTheDocument();
    expect(screen.queryByText(/\*\*Hẹn/)).not.toBeInTheDocument();
    // A moderated tombstone says so, with zero characters of the original.
    expect(
      screen.getByText("TutorHub Student: Tin nhắn đã bị giáo viên gỡ"),
    ).toBeInTheDocument();
    // Card kinds read as cards.
    expect(screen.getByText("Bạn: [Sticker]")).toBeInTheDocument();
    // The preview is the newest message this viewer still sees.
    expect(
      screen.getByText("TutorHub Student: Tin cũ còn thấy"),
    ).toBeInTheDocument();
  });

  it("previews a server poll as [Bình chọn] question (MSG-SYNC-03)", async () => {
    const teacher = { user_id: teacherID, display_name: "TutorHub Teacher" };
    const student = { user_id: studentID, display_name: "TutorHub Student" };
    const items: Conversation[] = [
      {
        ...activeClassConversation,
        last_message: {
          author: student,
          created_at: "2026-08-03T12:05:00Z",
          // The server's excerpt of a poll is its question.
          excerpt: "Đi tham quan\nở đâu?",
          kind: "poll",
          message_id: "10000000-0000-4000-8000-000000000071",
          sequence: 9,
          state: "active",
        },
      },
      {
        ...archivedClassConversation,
        last_message: {
          author: teacher,
          created_at: "2026-08-03T10:05:00Z",
          excerpt: "",
          kind: "poll",
          message_id: "10000000-0000-4000-8000-000000000072",
          sequence: 4,
          state: "active",
        },
      },
    ];
    renderPage(
      "/app/messages",
      vi.fn().mockImplementation(() => Promise.resolve(listResponse(items))),
      availableTenantCapabilities(tenantID),
    );
    expect(
      await screen.findByText(
        "TutorHub Student: [Bình chọn] Đi tham quan ở đâu?",
      ),
    ).toBeInTheDocument();
    // Without a question the kind alone still reads as a poll.
    expect(screen.getByText("Bạn: [Bình chọn]")).toBeInTheDocument();
  });

  it("shows Zalo's '<emoji> <name>' line for all six reactions, apart from unread (MSG-SYNC-05C)", async () => {
    const reactor = { display_name: "Nguyễn Minh Anh", user_id: studentID };
    const sixReactions = [
      ["like", "👍", "Thích"],
      ["love", "❤️", "Yêu thích"],
      ["haha", "🤣", "Haha"],
      ["wow", "😮", "Wow"],
      ["sad", "😭", "Buồn"],
      ["angry", "😡", "Phẫn nộ"],
    ] as const;
    const reacted: Conversation[] = sixReactions.map(([key], index) => ({
      ...activeClassConversation,
      id: `7e000000-0000-4000-8000-00000000000${index}`,
      title: `Lớp cảm xúc ${key}`,
      unseen_reaction_actor: reactor,
      unseen_reaction_count: 1,
      unseen_reaction_key: key,
      unseen_reaction_message_id: `7f000000-0000-4000-8000-00000000000${index}`,
    }));
    const items: Conversation[] = [
      ...reacted,
      // Several messages: still only the newest reaction is drawn.
      {
        ...directConversation,
        unseen_reaction_actor: reactor,
        unseen_reaction_count: 120,
        unseen_reaction_key: "haha",
      },
      // The reactor left the class: the reaction without a name.
      {
        ...archivedClassConversation,
        unseen_reaction_count: 2,
        unseen_reaction_key: "wow",
      },
      // An older server names no reaction: ❤️ like before.
      { ...endedRoomConversation, unseen_reaction_count: 1 },
    ];
    renderPage(
      "/app/messages",
      vi.fn().mockImplementation(() => Promise.resolve(listResponse(items))),
    );
    const lineOf = async (title: RegExp) => {
      const link = await screen.findByRole("link", { name: title });
      return {
        line: link.querySelector<HTMLElement>(
          ".conversation-list__reaction-line",
        ),
        link,
      };
    };

    for (const [key, emoji, label] of sixReactions) {
      const { line, link } = await lineOf(new RegExp(`Lớp cảm xúc ${key}`));
      expect(line).toHaveAttribute("data-reaction", key);
      expect(line).toHaveTextContent(`${emoji}Nguyễn Minh Anh`);
      expect(
        line?.querySelector(".conversation-reaction-emoji"),
      ).toHaveTextContent(emoji);
      expect(line?.querySelector("svg")).toBeNull();
      // The third line sits under the preview, never inside it.
      expect(
        line?.closest(".conversation-list__line--reaction"),
      ).not.toBeNull();
      expect(link).toHaveAccessibleName(
        expect.stringContaining(
          `Nguyễn Minh Anh đã thả cảm xúc ${label} vào tin nhắn của bạn`,
        ),
      );
      // Never counted as unread: no unread pill, so the row is not bold.
      expect(link.querySelector(".conversation-list__unread")).toBeNull();
    }

    const many = await lineOf(/^TutorHub Student/);
    expect(many.line).toHaveTextContent(/^🤣Nguyễn Minh Anh/);
    expect(many.link).toHaveAccessibleName(
      expect.stringContaining(
        "Có cảm xúc mới trên 99+ tin nhắn của bạn, mới nhất: Nguyễn Minh Anh đã thả Haha",
      ),
    );
    expect(
      many.link.querySelector(".conversation-list__unread"),
    ).toHaveTextContent("99+");

    const unnamed = await lineOf(/Cơ sở An toàn thông tin/);
    expect(unnamed.line).toHaveTextContent("😮Ai đó");
    // MSG-UX-POLISH-01: the ended room waits in its folded section.
    fireEvent.click(
      screen.getByRole("button", { name: /^Phòng học đã kết thúc/ }),
    );
    const fallback = await lineOf(/Phòng ôn tập Toán/);
    expect(fallback.line).toHaveAttribute("data-reaction", "love");
    expect(fallback.line).toHaveTextContent("❤️Ai đó");
  });

  it("clears the reaction line as soon as the conversation is opened and read (MSG-SYNC-05C)", async () => {
    const reactor = { display_name: "Nguyễn Minh Anh", user_id: studentID };
    const reads: Request[] = [];
    const open: Conversation = {
      ...directConversation,
      unread_count: 0,
      unread_count_capped: false,
      unseen_reaction_actor: reactor,
      unseen_reaction_count: 1,
      unseen_reaction_key: "haha",
    };
    const other: Conversation = {
      ...activeClassConversation,
      unseen_reaction_actor: reactor,
      unseen_reaction_count: 1,
      unseen_reaction_key: "like",
    };
    let seen = false;
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "seen-csrf" }));
      }
      if (
        request.method === "POST" &&
        path.endsWith(`/api/v1/conversations/${directID}/reactions/read`)
      ) {
        reads.push(request);
        seen = true;
        return Promise.resolve(
          jsonResponse({
            seen_at: "2026-08-03T12:00:00Z",
            unseen_reaction_count: 0,
          }),
        );
      }
      const unseen = seen
        ? { unseen_reaction_count: 0 }
        : {
            unseen_reaction_actor: reactor,
            unseen_reaction_count: 1,
            unseen_reaction_key: "haha",
          };
      if (path.endsWith(`/api/v1/conversations/${directID}/messages`)) {
        return Promise.resolve(
          jsonResponse({
            activity_seq: 4,
            items: [],
            read_state: null,
            unread_count: 0,
            unread_count_capped: false,
            ...unseen,
          }),
        );
      }
      if (path.endsWith(`/api/v1/conversations/${directID}`)) {
        return Promise.resolve(jsonResponse({ ...open, ...unseen }));
      }
      if (path.endsWith("/api/v1/conversations")) {
        return Promise.resolve(
          listResponse([
            seen
              ? {
                  ...directConversation,
                  unread_count: 0,
                  unread_count_capped: false,
                  unseen_reaction_count: 0,
                }
              : open,
            other,
          ]),
        );
      }
      return Promise.resolve(jsonResponse({ items: [] }));
    });
    renderPage(`/app/messages/${directID}`, fetchMock);

    await waitFor(() => expect(reads).toHaveLength(1));
    expect(reads[0]?.headers.get("X-CSRF-Token")).toBe("seen-csrf");
    const openLink = await screen.findByRole("link", {
      name: /^TutorHub Student/,
    });
    await waitFor(() =>
      expect(
        openLink.querySelector(".conversation-list__reaction-line"),
      ).toBeNull(),
    );
    // Only the conversation being read is acknowledged.
    expect(
      screen
        .getByRole("link", { name: /Đại số tuyến tính/ })
        .querySelector(".conversation-list__reaction-line"),
    ).toHaveTextContent("👍Nguyễn Minh Anh");
    expect(
      screen.queryByRole("button", { name: /Xem cảm xúc mới/ }),
    ).not.toBeInTheDocument();
    expect(reads).toHaveLength(1);
  });
});

describe("MSG-TEAMS-CODE-ZALO-MENU-01 Zalo row menu", () => {
  const student = { user_id: studentID, display_name: "TutorHub Student" };
  const lastMessage = (sequence: number) => ({
    author: student,
    created_at: "2026-08-03T09:05:00Z",
    excerpt: `Tin số ${sequence}`,
    kind: "text" as const,
    message_id: `10000000-0000-4000-8000-0000000000${String(sequence).padStart(2, "0")}`,
    sequence,
    state: "active" as const,
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });

  /** A fixture Core API whose list can change between refreshes. */
  function listApi(initial: Conversation[]) {
    const state = { items: initial };
    const posts: { body: unknown; path: string }[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "row-csrf" });
      }
      // MSG-UX-POLISH-01: the presence heartbeat is not a row action.
      if (path.endsWith("/api/v1/conversations/presence")) {
        return jsonResponse({
          heartbeat_after_ms: 60000,
          share_presence: true,
        });
      }
      if (request.method === "POST") {
        const text = await request.text();
        posts.push({ body: text ? JSON.parse(text) : null, path });
        if (path.endsWith("/reactions/read")) {
          return jsonResponse({
            seen_at: "2026-08-03T12:00:00Z",
            unseen_reaction_count: 0,
          });
        }
        return jsonResponse({
          last_read_message_id: "10000000-0000-4000-8000-000000000007",
          last_read_sequence: 7,
          updated_at: "2026-08-03T12:00:00Z",
        });
      }
      if (path.endsWith("/api/v1/conversations")) {
        return listResponse(state.items);
      }
      if (path.endsWith("/messages")) {
        return emptyMessagePageResponse();
      }
      const detail = state.items.find((item) => path.endsWith(item.id));
      if (detail) return jsonResponse(detail);
      return jsonResponse({ items: [] });
    });
    return { fetchMock, posts, state };
  }

  it("replaces the hover pin with a '…' menu that never opens the row", async () => {
    const { fetchMock } = listApi([activeClassConversation]);
    renderPage("/app/messages", fetchMock);
    const trigger = await screen.findByRole("button", {
      name: "Tùy chọn cho Đại số tuyến tính",
    });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger.closest("a")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Ghim Đại số tuyến tính" }),
    ).not.toBeInTheDocument();
    act(() => trigger.focus());
    fireEvent.keyDown(trigger, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Ghim hội thoại",
      "Đánh dấu chưa đọc",
      "Tắt thông báo",
      "Xóa cuộc trò chuyện",
    ]);
    expect(
      within(menu).getByRole("menuitem", { name: "Xóa cuộc trò chuyện" }),
    ).toHaveClass("th-menu-item--danger");
    expect(within(menu).getAllByRole("separator")).toHaveLength(3);
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(
      screen.getByRole("heading", { name: "Tin nhắn", level: 1 }),
    ).toBeInTheDocument();
  });

  it("marks read without opening: badge and reaction line clear at once", async () => {
    const unread: Conversation = {
      ...directConversation,
      last_message: lastMessage(7),
      unread_count: 3,
      unread_count_capped: false,
      unseen_reaction_actor: student,
      unseen_reaction_count: 1,
      unseen_reaction_key: "love",
    };
    const api = listApi([unread]);
    renderPage("/app/messages", api.fetchMock);
    const link = await screen.findByRole("link", { name: /^TutorHub Student/ });
    expect(link.querySelector(".conversation-list__unread")).toHaveTextContent(
      "3",
    );
    api.state.items = [
      {
        ...directConversation,
        last_message: lastMessage(7),
        unread_count: 0,
        unread_count_capped: false,
        unseen_reaction_count: 0,
      },
    ];
    await chooseRowAction("TutorHub Student", "Đánh dấu đã đọc");
    expect(link.querySelector(".conversation-list__unread")).toBeNull();
    expect(link.querySelector(".conversation-list__reaction-line")).toBeNull();
    await waitFor(() => expect(api.posts).toHaveLength(2));
    expect(api.posts[0]).toEqual({
      body: { message_id: "10000000-0000-4000-8000-000000000007" },
      path: `/api/v1/conversations/${directID}/read`,
    });
    expect(api.posts[1]?.path).toBe(
      `/api/v1/conversations/${directID}/reactions/read`,
    );
    expect(
      screen.getByText("Đã đánh dấu đã đọc TutorHub Student."),
    ).toHaveAttribute("role", "status");
    // Focus goes back to the row's "…" button.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Tùy chọn cho TutorHub Student" }),
      ).toHaveFocus(),
    );
  });

  it("marks unread on this device, counts it in 'Chưa đọc' and clears on open", async () => {
    const api = listApi([activeClassConversation]);
    renderPage("/app/messages", api.fetchMock);
    await screen.findByText("Đại số tuyến tính");
    await chooseRowAction("Đại số tuyến tính", "Đánh dấu chưa đọc");
    const link = screen.getByRole("link", { name: /Đại số tuyến tính/ });
    expect(
      link.querySelector(".conversation-list__unread--dot"),
    ).toHaveTextContent("Đánh dấu chưa đọc");
    expect(api.posts).toEqual([]);
    expect(
      JSON.parse(localStorage.getItem(preferencesKey) ?? "{}").markedUnread,
    ).toEqual([activeClassConversationID]);
    const filters = screen.getByRole("group", { name: "Lọc cuộc trò chuyện" });
    const unreadTab = within(filters).getByRole("button", { name: /Chưa đọc/ });
    expect(unreadTab).toHaveTextContent("1");
    fireEvent.click(unreadTab);
    expect(
      screen.getByRole("link", { name: /Đại số tuyến tính/ }),
    ).toBeInTheDocument();

    // Opening it clears the flag, so it leaves the "Chưa đọc" filter (Zalo).
    fireEvent.click(screen.getByRole("link", { name: /Đại số tuyến tính/ }));
    await waitFor(() =>
      expect(localStorage.getItem(preferencesKey)).toBeNull(),
    );
    expect(
      screen.queryByRole("link", { name: /Đại số tuyến tính/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(within(filters).getByRole("button", { name: "Tất cả" }));
    expect(
      screen
        .getByRole("link", { name: /Đại số tuyến tính/ })
        .querySelector(".conversation-list__unread"),
    ).toBeNull();
    expect(
      within(filters).getByRole("button", { name: /Chưa đọc/ }),
    ).not.toHaveTextContent("1");
  });

  it("mutes from Zalo's flyout with a muted bell and grey badge, then unmutes", async () => {
    const api = listApi([
      {
        ...activeClassConversation,
        unread_count: 2,
        unread_count_capped: false,
      },
    ]);
    renderPage("/app/messages", api.fetchMock);
    await screen.findByText("Đại số tuyến tính");
    const before = Date.now();
    await chooseRowAction("Đại số tuyến tính", "Tắt thông báo", "Trong 4 giờ");
    const row = screen
      .getByRole("link", { name: /Đại số tuyến tính/ })
      .closest("li") as HTMLElement;
    expect(row).toHaveAttribute("data-muted", "true");
    expect(row.querySelector(".conversation-list__status")).toHaveTextContent(
      "Đã tắt thông báo",
    );
    expect(row.querySelector(".conversation-list__unread")).toHaveAttribute(
      "data-muted",
      "true",
    );
    const until = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}")
      .muted[activeClassConversationID] as number;
    expect(until - before).toBeGreaterThanOrEqual(4 * 3_600_000 - 50);
    expect(until - before).toBeLessThan(4 * 3_600_000 + 5_000);

    await chooseRowAction("Đại số tuyến tính", "Mở lại thông báo");
    expect(row).not.toHaveAttribute("data-muted");
    expect(localStorage.getItem(preferencesKey)).toBeNull();

    await chooseRowAction(
      "Đại số tuyến tính",
      "Tắt thông báo",
      "Cho đến khi được mở lại",
    );
    expect(
      JSON.parse(localStorage.getItem(preferencesKey) ?? "{}").muted,
    ).toEqual({ [activeClassConversationID]: "forever" });
  });

  it("deletes for the viewer after a confirmation and comes back with a newer message", async () => {
    const withHistory: Conversation = {
      ...directConversation,
      last_message: lastMessage(7),
      unread_count: 1,
      unread_count_capped: false,
    };
    const api = listApi([withHistory, activeClassConversation]);
    const queryClient = renderPage(`/app/messages/${directID}`, api.fetchMock);
    await screen.findByRole("link", { name: /^TutorHub Student/ });
    await chooseRowAction("TutorHub Student", "Xóa cuộc trò chuyện");
    const dialog = await screen.findByRole("dialog", {
      name: "Xóa cuộc trò chuyện?",
    });
    expect(dialog).toHaveTextContent(
      "sẽ bị xóa ở phía bạn. Các thành viên khác vẫn giữ nguyên tin nhắn.",
    );
    // Cancel keeps everything.
    fireEvent.click(within(dialog).getByRole("button", { name: "Hủy" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(localStorage.getItem(preferencesKey)).toBeNull();

    await chooseRowAction("TutorHub Student", "Xóa cuộc trò chuyện");
    fireEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Xóa cuộc trò chuyện?" }),
      ).getByRole("button", { name: "Xóa" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: /^TutorHub Student/ }),
      ).not.toBeInTheDocument(),
    );
    const stored = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
    expect(stored.deleted[directID]).toMatchObject({ lastSequence: 7 });
    expect(Object.keys(stored.deleted[directID]).sort()).toEqual([
      "deletedAt",
      "lastSequence",
    ]);
    // The open conversation closes; unread is marked read on the server.
    expect(
      screen.queryByRole("heading", { level: 2, name: "TutorHub Student" }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.posts.map((post) => post.path)).toContain(
        `/api/v1/conversations/${directID}/read`,
      ),
    );
    expect(
      screen.getByText("Đã xóa cuộc trò chuyện TutorHub Student."),
    ).toBeInTheDocument();

    // Search still finds it.
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "student" },
    });
    expect(
      await screen.findByRole("link", { name: /^TutorHub Student/ }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });

    // A newer message brings the row back.
    api.state.items = [
      { ...withHistory, last_message: lastMessage(8), unread_count: 1 },
      activeClassConversation,
    ];
    // MSG-UX-POLISH-01: no Refresh button; the list's own refresh
    // (MSG-SYNC-01 polling) brings it back.
    expect(
      screen.queryByRole("button", { name: "Làm mới" }),
    ).not.toBeInTheDocument();
    await act(() =>
      queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.lists(tenantID),
      }),
    );
    expect(
      await screen.findByRole("link", { name: /^TutorHub Student/ }),
    ).toBeInTheDocument();
  });
});

describe("ConversationsPage — LAVIE-01B pinned Lavie AI", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function withLavie(enabled: boolean): TenantCapabilities {
    const base = availableTenantCapabilities(tenantID);
    return {
      ...base,
      features: {
        ...base.features,
        lavie_ai: { configured_enabled: enabled, enabled },
      },
    };
  }

  it("hides the pinned row while lavie_ai is off", async () => {
    renderPage(
      "/app/messages",
      vi.fn().mockResolvedValue(listResponse()),
      withLavie(false),
    );

    expect(await screen.findByText("TutorHub Student")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Lavie AI/ }),
    ).not.toBeInTheDocument();
  });

  it("pins Lavie AI above the list without an unread badge when enabled", async () => {
    renderPage(
      "/app/messages",
      vi.fn().mockResolvedValue(listResponse()),
      withLavie(true),
    );

    const entry = await screen.findByRole("link", { name: /Lavie AI/ });
    expect(entry).toHaveAttribute("href", "/app/messages/lavie");
    expect(entry).toHaveTextContent("Trợ lý học tập & giảng dạy");
    expect(entry).not.toHaveAttribute("aria-current");
    expect(entry.querySelector(".conversation-list__unread")).toBeNull();
    // The row sits before the conversation list.
    const list = await screen.findByText("TutorHub Student");
    expect(
      entry.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("fails closed with ForbiddenState on a direct Lavie URL when off", async () => {
    renderPage(
      "/app/messages/lavie",
      vi.fn().mockResolvedValue(listResponse()),
      withLavie(false),
    );

    expect(
      await screen.findByRole("heading", { name: "Lavie AI chưa được bật" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Lavie AI/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Nhắn cho Lavie" }),
    ).toBeNull();
  });

  // LAVIE-UI-REDESIGN-01: the Lavie studio takes the whole page; the
  // Messages list (and its pinned row) is not rendered on Lavie URLs.
  it("hides the Messages list on a Lavie URL", async () => {
    renderPage(
      "/app/messages/lavie/0b0c3a9e-6f55-4d4e-9d5e-6b7f6d0c1a2b",
      vi.fn().mockResolvedValue(listResponse()),
      withLavie(true),
    );

    expect(
      await screen.findByRole(
        "navigation",
        { name: "Lịch sử trò chuyện" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    const page = document.querySelector(".conversations-page");
    expect(page?.getAttribute("data-lavie")).toBe("true");
    expect(page?.getAttribute("data-view")).toBe("detail");
    expect(document.querySelector(".conversation-list-panel")).toBeNull();
    expect(
      screen.queryByRole("link", { name: /Lavie AI/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("TutorHub Student")).not.toBeInTheDocument();
  });
});
