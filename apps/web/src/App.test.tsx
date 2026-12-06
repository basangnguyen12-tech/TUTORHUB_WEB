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
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider, LANGUAGE_STORAGE_KEY, useI18n } from "./app/i18n";
import { createAppRoutes, getVisibleNavigationItems } from "./app/routes";
import { SessionProvider } from "./app/session";
import { tenantCapabilityQueryKeys } from "./app/tenantCapabilities";
import { THEME_STORAGE_KEY, ThemeProvider } from "./app/theme";
import { SIDEBAR_COLLAPSED_KEY } from "./components/AppSidebar";
import {
  availableTenantCapabilities,
  withAvailableTenantCapabilities,
} from "./test/tenantCapabilities";
import type { CurrentUser, Tenant } from "@tutorhub/api-client";

const activeMembership = {
  id: "4b18543a-74de-419f-9fe8-d0c3dfc991eb",
  slug: "tutorhub-test",
  name: "TutorHub Test",
  role: "teacher" as const,
  is_active: true,
  status: "active" as const,
  version: 1,
};

const testSession: CurrentUser = {
  user: {
    id: "be85eb92-0f18-4163-85ba-50e4d343d632",
    email: "teacher@example.com",
    display_name: "TutorHub Teacher",
    locale: "vi",
    timezone: "Asia/Ho_Chi_Minh",
  },
  active_tenant: activeMembership,
  memberships: [activeMembership],
  permissions: ["tenant.view", "class.view"],
};

function renderRoute(
  path: string,
  session: CurrentUser | null = testSession,
  notificationsEnabled = false,
  seedCapabilities = true,
  capabilitiesOverride?: unknown,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  const tenantID = session?.active_tenant?.id;
  if (tenantID && seedCapabilities) {
    const capabilities = availableTenantCapabilities(tenantID);
    queryClient.setQueryData(
      tenantCapabilityQueryKeys.detail(tenantID),
      capabilitiesOverride ??
        (notificationsEnabled
          ? {
              ...capabilities,
              features: {
                ...capabilities.features,
                in_app_notifications: {
                  configured_enabled: true,
                  enabled: true,
                },
              },
            }
          : capabilities),
    );
    vi.stubGlobal(
      "fetch",
      withAvailableTenantCapabilities(globalThis.fetch, tenantID),
    );
  }
  const router = createMemoryRouter(createAppRoutes(), {
    initialEntries: [path],
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <ThemeProvider>
          <SessionProvider mode={{ kind: "static", currentUser: session }}>
            <RouterProvider router={router} />
          </SessionProvider>
        </ThemeProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

/** Any request is a test failure: the shell must work from fixtures. */
function stubNoNetwork() {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementation((request: Request) =>
        Promise.reject(new Error(`Unexpected request: ${request.url}`)),
      ),
  );
}

/** Tooltips and menus measure their arrow; jsdom has no ResizeObserver. */
function stubResizeObserver() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
}

function sidebar() {
  return screen.getByRole("complementary", { name: "Điều hướng chính" });
}

function LanguageProbe() {
  const { language, setLanguage, t } = useI18n();
  return (
    <>
      <button onClick={() => setLanguage("en")} type="button">
        English
      </button>
      <output>{`${language}:${t("nav.home")}`}</output>
    </>
  );
}

describe("web shell", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    window.localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    delete document.documentElement.dataset.theme;
  });

  it("adds Calendar to the primary workspace navigation", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "ok",
            service: "tutorhub-core-api",
            environment: "test",
            timestamp: "2026-07-19T00:00:00Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    renderRoute("/app/home");

    const navigation = screen.getByRole("navigation", {
      name: "Điều hướng chính",
    });
    expect(within(navigation).getAllByRole("link")).toHaveLength(6);
    expect(within(navigation).getByRole("link", { name: "Tổng quan" }));
    expect(within(navigation).getByRole("link", { name: "Lớp học" }));
    expect(within(navigation).getByRole("link", { name: "Workspace" }));
    expect(within(navigation).getByRole("link", { name: "Thiết lập" }));
    expect(within(navigation).getByRole("link", { name: "Lịch" }));
    expect(within(navigation).getByRole("link", { name: "Tin nhắn" }));
    expect(getVisibleNavigationItems([]).map((item) => item.to)).toEqual([
      "/app/home",
      "/app/classrooms",
      "/app/messages",
      "/app/calendar",
      "/app/settings",
    ]);
  });

  it("opens the account menu from the sidebar identity footer with the default avatar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "ok",
            service: "tutorhub-core-api",
            environment: "test",
            timestamp: "2026-11-22T00:00:00Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    renderRoute("/app/home");

    const footer = screen.getByRole("button", { name: /TutorHub Teacher/ });
    expect(footer).toHaveAttribute("aria-haspopup", "menu");
    expect(footer).toHaveClass("app-sidebar__footer");
    // The e2e helper reads the display name from the footer's <strong>.
    expect(footer.querySelector("strong")).toHaveTextContent(
      "TutorHub Teacher",
    );
    // MSG-AVATAR-SEARCH-CLASSIN-01: Zalo-style default avatar, no initials.
    const avatar = footer.querySelector(
      '.app-sidebar__avatar[aria-hidden="true"]',
    );
    expect(avatar).toHaveAttribute("data-avatar", "default");
    expect(avatar).toHaveTextContent("");
    // No top-bar controls outside Settings > System any more.
    expect(
      screen.queryByRole("combobox", { name: "Ngôn ngữ" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Đăng xuất" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Có kết nối")).not.toBeInTheDocument();
    // NAV-SIDEBAR-SAAS-03: only a presence dot on the avatar, not the
    // connection status itself (that stays in Settings > System).
    expect(footer.querySelector(".app-sidebar__status")).toHaveAttribute(
      "data-online",
      "true",
    );
    expect(footer).toHaveAccessibleName(/Đang hoạt động/);

    // NAV-SIDEBAR-SAAS-04: the footer opens the account menu.
    fireEvent.pointerDown(footer, { button: 0, ctrlKey: false });
    const menu = await screen.findByRole("menu", { name: "Tài khoản" });
    expect(menu).toHaveTextContent("teacher@example.com");
    expect(
      within(menu).getByRole("menuitem", { name: "Thiết lập tài khoản" }),
    ).toHaveAttribute("href", "/app/settings");
    expect(
      within(menu).getByRole("menuitem", { name: "Trợ giúp & phím tắt" }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "Đăng xuất" }),
    ).toBeInTheDocument();
    // Notifications are off for this workspace.
    expect(
      within(menu).queryByRole("menuitem", { name: "Thông báo" }),
    ).toBeNull();
    fireEvent.click(
      within(menu).getByRole("menuitemradio", { name: "English" }),
    );
    expect(
      await screen.findByRole("navigation", { name: "Primary navigation" }),
    ).toBeInTheDocument();
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("en");
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  });

  it("folds the sidebar with Ctrl+B except while typing", () => {
    stubNoNetwork();
    renderRoute("/app/home");

    expect(sidebar()).not.toHaveClass("app-sidebar--collapsed");
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(sidebar()).toHaveClass("app-sidebar--collapsed");
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("1");
    fireEvent.keyDown(window, { key: "B", metaKey: true });
    expect(sidebar()).not.toHaveClass("app-sidebar--collapsed");
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBeNull();

    // Bold in an editor, or a modified chord, is never taken.
    const input = document.createElement("input");
    document.body.append(input);
    try {
      fireEvent.keyDown(input, { key: "b", ctrlKey: true });
      fireEvent.keyDown(window, { key: "b", ctrlKey: true, shiftKey: true });
      expect(sidebar()).not.toHaveClass("app-sidebar--collapsed");
    } finally {
      input.remove();
    }
  });

  it("opens the command menu with Ctrl+K and jumps to a page", async () => {
    stubNoNetwork();
    stubResizeObserver();
    renderRoute("/app/home");

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const dialog = await screen.findByRole("dialog", {
      name: "Tìm kiếm và chuyển nhanh",
    });
    const input = within(dialog).getByRole("combobox", {
      name: "Tìm trang, thao tác hoặc nội dung",
    });
    await waitFor(() => expect(input).toHaveFocus());
    expect(
      within(dialog).getByRole("group", { name: "Điều hướng" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("group", { name: "Thao tác nhanh" }),
    ).toBeInTheDocument();

    // Diacritics are optional: "thiet lap" finds "Thiết lập tài khoản".
    fireEvent.change(input, { target: { value: "thiet lap" } });
    const option = within(dialog).getByRole("option", {
      name: "Thiết lập tài khoản",
    });
    expect(option).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", option.id);
    fireEvent.keyDown(input, { key: "Enter" });

    expect(
      await screen.findByRole("region", { name: "Hệ thống" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // The new page's main content takes focus, not the document body.
    await waitFor(() =>
      expect(document.getElementById("main-content")).toHaveFocus(),
    );
  });

  it("closes the command menu with Escape and returns focus to the search bar", async () => {
    stubNoNetwork();
    stubResizeObserver();
    renderRoute("/app/home");

    const search = screen.getByRole("button", { name: "Tìm kiếm" });
    act(() => search.focus());
    fireEvent.click(search);
    const dialog = await screen.findByRole("dialog", {
      name: "Tìm kiếm và chuyển nhanh",
    });
    const input = within(dialog).getByRole("combobox");
    await waitFor(() => expect(input).toHaveFocus());
    fireEvent.change(input, { target: { value: "khong co gi ca" } });
    expect(
      within(dialog).getByText(/Không có trang hay thao tác nào khớp/),
    ).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-activedescendant");
    // The workspace search fails (no network here): error with a retry.
    expect(
      await within(dialog).findByText(
        "Không tải được kết quả trong workspace.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Thử lại" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(search).toHaveFocus());
  });

  it("switches the shell to dark mode and leaves the document light outside it", async () => {
    stubNoNetwork();
    const view = renderRoute("/app/home");

    const toggle = screen.getByRole("switch", { name: "Chế độ tối" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    // Leaving the shell (sign-out, public routes) drops the attribute.
    view.unmount();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("keeps the appearance setting and the sidebar switch in step", async () => {
    stubNoNetwork();
    renderRoute("/app/settings");

    const system = await screen.findByRole("region", { name: "Hệ thống" });
    const appearance = within(system).getByRole("combobox", {
      name: "Giao diện",
    });
    expect(appearance).toHaveDisplayValue("Sáng");
    fireEvent.change(appearance, { target: { value: "dark" } });
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("switch", { name: "Chế độ tối" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    fireEvent.click(screen.getByRole("switch", { name: "Chế độ tối" }));
    expect(appearance).toHaveDisplayValue("Sáng");
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("opens Help & shortcuts and returns focus to the Help row", async () => {
    stubNoNetwork();
    renderRoute("/app/home");

    const help = screen.getByRole("button", { name: "Trợ giúp" });
    act(() => help.focus());
    fireEvent.click(help);
    const dialog = await screen.findByRole("dialog", {
      name: "Trợ giúp & phím tắt",
    });
    expect(help).toHaveAttribute("aria-expanded", "true");
    expect(
      within(dialog).getByRole("region", { name: "Phím tắt bàn phím" }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", { name: /Lớp học/ }),
    ).toHaveAttribute("href", "/app/classrooms");
    expect(within(dialog).getByText("TutorHub Test")).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(help).toHaveFocus());
    expect(help).toHaveAttribute("aria-expanded", "false");
  });

  it("moves language, connection and sign-out into Settings > System", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation((request: Request) =>
          Promise.reject(new Error(`Unexpected request: ${request.url}`)),
        ),
    );

    renderRoute("/app/settings");

    // Available even while the profile cannot load.
    const system = await screen.findByRole("region", { name: "Hệ thống" });
    const language = within(system).getByRole("combobox", {
      name: "Ngôn ngữ",
    });
    expect(language).toHaveDisplayValue("Tiếng Việt");
    expect(within(system).getByRole("status")).toHaveTextContent("Có kết nối");
    expect(
      within(system).getByRole("button", { name: "Đăng xuất" }),
    ).toBeEnabled();
    // Without the notification feature there is no notification row.
    expect(within(system).queryByRole("link")).not.toBeInTheDocument();

    fireEvent.change(language, { target: { value: "en" } });
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("en");
    expect(
      await screen.findByRole("region", { name: "System" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "System" })).getByRole(
        "button",
        { name: "Sign out" },
      ),
    ).toBeInTheDocument();

    fireEvent.change(
      within(screen.getByRole("region", { name: "System" })).getByRole(
        "combobox",
        { name: "Language" },
      ),
      { target: { value: "vi" } },
    );
    expect(window.localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it("shows Messages to a student without organization-level chat.send", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "ok",
            service: "tutorhub-core-api",
            environment: "test",
            timestamp: "2026-08-03T00:00:00Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    const studentMembership = {
      ...activeMembership,
      role: "student" as const,
    };

    renderRoute("/app/home", {
      ...testSession,
      active_tenant: studentMembership,
      memberships: [studentMembership],
      permissions: ["tenant.view"],
    });

    expect(screen.getByRole("link", { name: "Tin nhắn" })).toHaveAttribute(
      "href",
      "/app/messages",
    );
  });

  it("blocks the audit route before rendering it when audit.view is absent", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/workspace/audit");

    expect(
      await screen.findByRole("heading", {
        name: "Bạn chưa có quyền truy cập khu vực này",
      }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed before mounting notification queries when the feature is disabled", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/notifications");

    expect(
      await screen.findByRole("heading", {
        name: "Bạn chưa có quyền truy cập khu vực này",
      }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed before mounting availability-poll queries when the feature is disabled", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const capabilities = availableTenantCapabilities(activeMembership.id);

    renderRoute("/app/calendar/availability-polls", testSession, false, true, {
      ...capabilities,
      features: {
        ...capabilities.features,
        availability_polls: {
          configured_enabled: false,
          enabled: false,
        },
      },
    });

    expect(
      await screen.findByRole("heading", {
        name: "Bạn chưa có quyền truy cập khu vực này",
      }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed without crashing when an older capability response omits notifications", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const capabilities = availableTenantCapabilities(activeMembership.id);
    const { in_app_notifications: _notificationFeature, ...legacyFeatures } =
      capabilities.features;
    expect(_notificationFeature).toBeDefined();

    renderRoute("/app/notifications", testSession, false, true, {
      ...capabilities,
      features: legacyFeatures,
    });

    expect(
      await screen.findByRole("heading", {
        name: "Bạn chưa có quyền truy cập khu vực này",
      }),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows a retryable error when notification capabilities are unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          type: "https://tutorhub.dev/problems/service-unavailable",
          title: "Service unavailable",
          status: 503,
          detail: "Capabilities are temporarily unavailable.",
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/notifications", testSession, false, false);

    expect(
      await screen.findByRole("heading", {
        name: "Chưa thể kiểm tra trạng thái thông báo",
      }),
    ).toBeInTheDocument();
    const attemptsBeforeRetry = fetchMock.mock.calls.length;

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(attemptsBeforeRetry);
    });
  });

  it("shows a retryable error when availability-poll capabilities are unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          type: "https://tutorhub.dev/problems/service-unavailable",
          title: "Service unavailable",
          status: 503,
          detail: "Capabilities are temporarily unavailable.",
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/problem+json" },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/calendar/availability-polls", testSession, false, false);

    expect(
      await screen.findByRole("heading", {
        name: "Chưa thể kiểm tra trạng thái khảo sát thời gian",
      }),
    ).toBeInTheDocument();
    const attemptsBeforeRetry = fetchMock.mock.calls.length;

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(attemptsBeforeRetry);
    });
  });

  it("mounts the notification bell in Settings > System only after the feature becomes effective", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      if (request.url.endsWith("/api/v1/notifications/unread-count")) {
        return Promise.resolve(
          new Response(JSON.stringify({ count: 3, is_capped: false }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (request.url.endsWith("/health")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              status: "ok",
              service: "tutorhub-core-api",
              environment: "test",
              timestamp: "2026-07-25T00:00:00Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/settings", testSession, true);

    const system = await screen.findByRole("region", { name: "Hệ thống" });
    expect(
      await within(system).findByRole("link", {
        name: "Mở trung tâm thông báo, 3 chưa đọc",
      }),
    ).toHaveAttribute("href", "/app/notifications");
  });

  it("hiển thị trạng thái Core API từ TanStack Query", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "ok",
            service: "tutorhub-core-api",
            environment: "test",
            timestamp: "2026-07-13T00:00:00Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    renderRoute("/app/home");

    expect(
      await screen.findByText("TutorHub API đã sẵn sàng · test"),
    ).toBeInTheDocument();
  });

  it("chuyển route được bảo vệ sang trang đăng nhập khi chưa có session", async () => {
    renderRoute("/app/home", null);

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: "Nền tảng học online thông minh" },
        { timeout: 5000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Đăng nhập vào TutorHub" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Đăng nhập" }),
    ).toBeInTheDocument();
  });

  it("onboard người dùng mới và mở app shell sau khi tạo workspace", async () => {
    const createdSession: CurrentUser = {
      user: testSession.user,
      active_tenant: {
        ...activeMembership,
        name: "Khoa Công nghệ thông tin",
        slug: "khoa-cong-nghe-thong-tin",
        role: "org_admin",
      },
      memberships: [
        {
          ...activeMembership,
          name: "Khoa Công nghệ thông tin",
          slug: "khoa-cong-nghe-thong-tin",
          role: "org_admin",
        },
      ],
      permissions: ["tenant.manage"],
    };
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      if (request.url.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(
          new Response(JSON.stringify({ csrf_token: "csrf-token" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (request.url.endsWith("/api/v1/tenants")) {
        return Promise.resolve(
          new Response(JSON.stringify(createdSession), {
            status: 201,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (request.url.endsWith("/health")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              status: "ok",
              service: "tutorhub-core-api",
              environment: "test",
              timestamp: "2026-07-14T00:00:00Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/home", {
      ...testSession,
      active_tenant: null,
      memberships: [],
      permissions: [],
    });

    expect(
      await screen.findByRole("heading", { name: "Tạo workspace đầu tiên" }),
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Tên tổ chức hoặc nhóm học" }),
      { target: { value: "Khoa Công nghệ thông tin" } },
    );
    const slugInput = screen.getByRole("textbox", {
      name: "Địa chỉ workspace",
    });
    await waitFor(() =>
      expect(slugInput).toHaveValue("khoa-cong-nghe-thong-tin"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Tạo workspace" }));

    expect(
      await screen.findByRole("heading", { name: "Tổng quan hôm nay" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Khoa Công nghệ thông tin")).toHaveLength(2);

    const tenantRequest = fetchMock.mock.calls
      .map((call) => call[0] as Request)
      .find((request) => request.url.endsWith("/api/v1/tenants"));
    expect(tenantRequest?.headers.get("X-CSRF-Token")).toBe("csrf-token");
    await expect(tenantRequest?.clone().json()).resolves.toEqual({
      name: "Khoa Công nghệ thông tin",
      slug: "khoa-cong-nghe-thong-tin",
    });
  });

  it("yêu cầu chọn membership hợp lệ khi session chưa có active tenant", async () => {
    const secondMembership = {
      id: "d53466c6-fb22-49bb-8dcb-e0399896a6c8",
      slug: "second-workspace",
      name: "Second Workspace",
      role: "student" as const,
      is_active: false,
      status: "active" as const,
      version: 1,
    };
    const switchedSession: CurrentUser = {
      ...testSession,
      active_tenant: { ...secondMembership, is_active: true },
      memberships: [
        { ...activeMembership, is_active: false },
        { ...secondMembership, is_active: true },
      ],
      permissions: ["class.view"],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        if (request.url.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(
            new Response(JSON.stringify({ csrf_token: "csrf-token" }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }),
          );
        }
        if (request.url.endsWith("/api/v1/session/active-tenant")) {
          return Promise.resolve(
            new Response(JSON.stringify(switchedSession), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            }),
          );
        }
        if (request.url.endsWith("/health")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                status: "ok",
                service: "tutorhub-core-api",
                environment: "test",
                timestamp: "2026-07-14T00:00:00Z",
              }),
              {
                status: 200,
                headers: { "Content-Type": "application/json" },
              },
            ),
          );
        }
        return Promise.reject(new Error(`Unexpected request: ${request.url}`));
      }),
    );

    renderRoute("/app/home", {
      ...testSession,
      active_tenant: null,
      memberships: [activeMembership, secondMembership],
      permissions: [],
    });

    expect(
      await screen.findByRole("heading", {
        name: "Chọn workspace để tiếp tục",
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Second Workspace/ }));

    expect(
      await screen.findByRole("heading", { name: "Tổng quan hôm nay" }),
    ).toBeInTheDocument();
    // NAV-SIDEBAR-SAAS-02: the switcher face names the active workspace.
    expect(
      screen.getByRole("button", {
        name: "Workspace đang hoạt động: Second Workspace",
      }),
    ).toHaveAttribute("aria-haspopup", "menu");
  });

  it("thông báo pending, retry đúng workspace và về home sau khi switch", async () => {
    const secondMembership = {
      id: "d53466c6-fb22-49bb-8dcb-e0399896a6c8",
      slug: "second-workspace",
      name: "Second Workspace",
      role: "student" as const,
      is_active: false,
      status: "active" as const,
      version: 1,
    };
    const switchedSession: CurrentUser = {
      ...testSession,
      active_tenant: { ...secondMembership, is_active: true },
      memberships: [
        { ...activeMembership, is_active: false },
        { ...secondMembership, is_active: true },
      ],
      permissions: ["class.view"],
    };
    let switchAttempt = 0;
    let resolveFirstSwitch: ((response: Response) => void) | undefined;
    const firstSwitchResponse = new Promise<Response>((resolve) => {
      resolveFirstSwitch = resolve;
    });
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      if (request.url.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(
          new Response(JSON.stringify({ csrf_token: "csrf-token" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (request.url.endsWith("/api/v1/session/active-tenant")) {
        switchAttempt += 1;
        return switchAttempt === 1
          ? firstSwitchResponse
          : Promise.resolve(
              new Response(JSON.stringify(switchedSession), {
                status: 200,
                headers: { "Content-Type": "application/json" },
              }),
            );
      }
      if (request.url.endsWith("/health")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              status: "ok",
              service: "tutorhub-core-api",
              environment: "test",
              timestamp: "2026-07-18T00:00:00Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/home", {
      ...testSession,
      memberships: [activeMembership, secondMembership],
    });

    const workspaceTrigger = screen.getByRole("button", {
      name: "Workspace đang hoạt động: TutorHub Test",
    });
    fireEvent.pointerDown(workspaceTrigger, { button: 0, ctrlKey: false });
    fireEvent.click(
      within(await screen.findByRole("menu")).getByRole("menuitemradio", {
        name: "Second Workspace",
      }),
    );

    expect(
      await screen.findByText("Đang chuyển workspace..."),
    ).toBeInTheDocument();
    expect(workspaceTrigger).toBeDisabled();
    expect(workspaceTrigger).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("menu")).toBeNull();

    await waitFor(() => expect(switchAttempt).toBe(1));
    await act(async () => {
      resolveFirstSwitch?.(
        new Response(
          JSON.stringify({
            type: "about:blank",
            title: "Service unavailable",
            status: 503,
          }),
          {
            status: 503,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      );
    });

    expect(
      await screen.findByText(
        "Chưa thể chuyển workspace. Hãy thử lại hoặc kiểm tra membership.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(
      await screen.findByRole("heading", { name: "Tổng quan hôm nay" }),
    ).toBeInTheDocument();
    const switchRequests = fetchMock.mock.calls
      .map((call) => call[0] as Request)
      .filter((request) =>
        request.url.endsWith("/api/v1/session/active-tenant"),
      );
    expect(switchRequests).toHaveLength(2);
    await expect(
      Promise.all(switchRequests.map((request) => request.clone().json())),
    ).resolves.toEqual([
      { tenant_id: secondMembership.id },
      { tenant_id: secondMembership.id },
    ]);
  });

  it("đưa người dùng về bộ chọn workspace sau khi lưu trữ workspace đang hoạt động", async () => {
    const adminMembership = {
      ...activeMembership,
      role: "org_admin" as const,
      version: 3,
    };
    const remainingMembership = {
      id: "d53466c6-fb22-49bb-8dcb-e0399896a6c8",
      slug: "second-workspace",
      name: "Second Workspace",
      role: "teacher" as const,
      is_active: false,
      status: "active" as const,
      version: 1,
    };
    const activeTenant: Tenant = {
      ...adminMembership,
      locale: "vi",
      timezone: "Asia/Ho_Chi_Minh",
      created_at: "2026-07-18T01:00:00Z",
      updated_at: "2026-07-18T02:00:00Z",
      archived_at: null,
    };
    const remainingTenant: Tenant = {
      ...remainingMembership,
      locale: "vi",
      timezone: "Asia/Ho_Chi_Minh",
      created_at: "2026-07-18T01:00:00Z",
      updated_at: "2026-07-18T02:00:00Z",
      archived_at: null,
    };
    const archivedSession: CurrentUser = {
      ...testSession,
      active_tenant: null,
      memberships: [remainingMembership],
      permissions: [],
    };
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      if (request.url.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(
          new Response(JSON.stringify({ csrf_token: "archive-csrf" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (
        request.url.endsWith(`/api/v1/tenants/${activeTenant.id}/archive`) &&
        request.method === "POST"
      ) {
        return Promise.resolve(
          new Response(JSON.stringify(archivedSession), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (
        request.url.endsWith(`/api/v1/tenants/${activeTenant.id}`) &&
        request.method === "GET"
      ) {
        return Promise.resolve(
          new Response(JSON.stringify(activeTenant), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (request.url.endsWith("/api/v1/tenants") && request.method === "GET") {
        return Promise.resolve(
          new Response(
            JSON.stringify({ items: [activeTenant, remainingTenant] }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/workspace", {
      ...testSession,
      active_tenant: adminMembership,
      memberships: [adminMembership, remainingMembership],
      permissions: ["tenant.manage", "class.view"],
    });

    await screen.findByRole("heading", { name: "Thông tin workspace" });
    fireEvent.click(screen.getByRole("button", { name: "Lưu trữ workspace" }));
    expect(
      await screen.findByRole("dialog", {
        name: "Xác nhận lưu trữ workspace",
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lưu trữ" }));

    expect(
      await screen.findByRole("heading", {
        name: "Chọn workspace để tiếp tục",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Second Workspace/ }),
    ).toBeInTheDocument();

    const archiveRequest = fetchMock.mock.calls
      .map((call) => call[0] as Request)
      .find((request) => request.url.endsWith("/archive"));
    expect(archiveRequest?.headers.get("X-CSRF-Token")).toBe("archive-csrf");
    await expect(archiveRequest?.clone().json()).resolves.toEqual({
      expected_version: 3,
    });
  });

  it("tải danh sách lớp theo workspace đang hoạt động", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            items: [
              {
                id: "a912f628-f3d2-4c18-84c6-42a9e858dc8d",
                owner_user_id: testSession.user.id,
                code: "SEC101",
                title: "Cơ sở An toàn thông tin",
                description: "Lớp học kỳ 1",
                timezone: "Asia/Ho_Chi_Minh",
                status: "draft",
                version: 1,
                archived_at: null,
                created_at: "2026-07-14T04:00:00Z",
                updated_at: "2026-07-14T04:00:00Z",
                viewer_access: {
                  class_role: null,
                  enrollment_status: null,
                  can_update_class: true,
                  can_archive_class: true,
                  can_transfer_ownership: true,
                  can_manage_enrollments: true,
                  can_join_room: false,
                  can_publish_media: false,
                  can_leave: false,
                },
              },
            ],
            next_cursor: null,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    renderRoute("/app/classrooms");

    expect(
      await screen.findByRole("heading", { name: "Lớp học" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Cơ sở An toàn thông tin"),
    ).toBeInTheDocument();
    expect(screen.getByText("SEC101")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Tạo lớp học" }),
    ).not.toBeInTheDocument();
  });

  it("tạo lớp với CSRF rồi mở trang chi tiết", async () => {
    const createdClass = {
      id: "eaf3ae68-53a3-4f39-b34c-2fc3ad462a47",
      owner_user_id: testSession.user.id,
      code: "NET201",
      title: "Mạng máy tính nâng cao",
      description: "Thực hành theo nhóm",
      timezone: "Asia/Ho_Chi_Minh",
      status: "draft",
      version: 1,
      archived_at: null,
      created_at: "2026-07-14T05:00:00Z",
      updated_at: "2026-07-14T05:00:00Z",
      viewer_access: {
        class_role: null,
        enrollment_status: null,
        can_update_class: true,
        can_archive_class: true,
        can_transfer_ownership: true,
        can_manage_enrollments: true,
        can_join_room: false,
        can_publish_media: false,
        can_leave: false,
      },
    };
    let created = false;
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      if (request.url.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(
          new Response(JSON.stringify({ csrf_token: "class-csrf" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (
        request.url.endsWith(
          `/api/v1/tenants/${testSession.active_tenant?.id}`,
        ) &&
        request.method === "GET"
      ) {
        return Promise.resolve(
          new Response(JSON.stringify({ timezone: "Asia/Ho_Chi_Minh" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (
        request.url.endsWith(`/api/v1/classes/${createdClass.id}`) &&
        request.method === "PATCH"
      ) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ ...createdClass, status: "active", version: 2 }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          ),
        );
      }
      if (
        request.url.includes("/api/v1/classes") &&
        request.method === "POST"
      ) {
        created = true;
        return Promise.resolve(
          new Response(JSON.stringify(createdClass), {
            status: 201,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (request.url.includes("/api/v1/classes") && request.method === "GET") {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: created ? [createdClass] : [],
              next_cursor: null,
            }),
            {
              status: 200,
              headers: { "Content-Type": "application/json" },
            },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderRoute("/app/classrooms", {
      ...testSession,
      permissions: ["class.view", "class.create"],
    });

    await screen.findByText("Workspace chưa có lớp học");
    fireEvent.click(screen.getByRole("button", { name: "Tạo lớp học" }));
    fireEvent.click(screen.getByRole("button", { name: "Tùy chọn nâng cao" }));
    fireEvent.change(screen.getByRole("textbox", { name: /^Mã lớp/ }), {
      target: { value: "net201" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "Tên lớp" }), {
      target: { value: "Mạng máy tính nâng cao" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /^Mô tả/ }), {
      target: { value: "Thực hành theo nhóm" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Tạo lớp" }));

    expect(
      await screen.findByRole("heading", { name: "Mạng máy tính nâng cao" }),
    ).toBeInTheDocument();
    expect(screen.getByText("NET201")).toBeInTheDocument();
    expect(
      await screen.findByText("Đang hoạt động", {
        selector:
          '.classroom-detail__identity .class-status[data-status="active"]',
      }),
    ).toBeInTheDocument();
    const activateRequest = fetchMock.mock.calls
      .map((call) => call[0] as Request)
      .find((request) => request.method === "PATCH");
    await expect(activateRequest?.clone().json()).resolves.toEqual({
      expected_version: 1,
      status: "active",
    });

    const createRequest = fetchMock.mock.calls
      .map((call) => call[0] as Request)
      .find(
        (request) =>
          request.url.endsWith("/api/v1/classes") && request.method === "POST",
      );
    expect(createRequest?.headers.get("X-CSRF-Token")).toBe("class-csrf");
    await expect(createRequest?.clone().json()).resolves.toEqual({
      code: "NET201",
      title: "Mạng máy tính nâng cao",
      description: "Thực hành theo nhóm",
      timezone: "Asia/Ho_Chi_Minh",
    });
  });

  it("ẩn chi tiết lớp ngoài workspace dưới lỗi không tìm thấy", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            type: "about:blank",
            title: "Class not found",
            status: 404,
            detail: "The class does not exist in the active workspace.",
          }),
          {
            status: 404,
            headers: { "Content-Type": "application/problem+json" },
          },
        ),
      ),
    );

    renderRoute("/app/classrooms/a912f628-f3d2-4c18-84c6-42a9e858dc8d");

    expect(
      await screen.findByText("Không tìm thấy lớp học"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "← Danh sách lớp" }),
    ).toBeInTheDocument();
  });

  it("mở Pre-Join MediaSpace thành studio riêng ngoài AppShell", async () => {
    const spaceID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request =
          input instanceof Request ? input : new Request(input, init);
        const { pathname } = new URL(request.url);
        if (pathname === `/api/v1/media/spaces/${spaceID}`) {
          return new Response(
            JSON.stringify({
              id: spaceID,
              source: {
                kind: "class_session",
                class_session_id: "8477ee76-c4aa-431f-bb65-405f4b6575c9",
              },
              status: "open",
              version: 4,
              active_room_instance: {
                id: "c5f918a5-a09e-4f94-9fab-fb0ab5702a4d",
                status: "active",
                version: 2,
                created_at: "2030-08-03T00:00:00Z",
                updated_at: "2030-08-03T00:01:00Z",
              },
              recovery_room_instance: null,
              viewer_operations: {},
              created_at: "2030-08-03T00:00:00Z",
              updated_at: "2030-08-03T00:01:00Z",
            }),
            { headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ status: "ok" }), {
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    renderRoute(`/app/media/spaces/${spaceID}/prejoin`);

    expect(
      await screen.findByRole("heading", { name: "Vào phòng học" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: "Điều hướng chính" }),
    ).not.toBeInTheDocument();
    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("TutorHub Test")).toBeInTheDocument();
    expect(
      within(banner).getByRole("combobox", { name: "Ngôn ngữ" }),
    ).toBeInTheDocument();
    expect(
      within(banner).getByRole("link", { name: "← Về Trang chủ" }),
    ).toHaveAttribute("href", "/app/home");
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  it("hiển thị trang 404 cho route không tồn tại", async () => {
    renderRoute("/khong-ton-tai");

    expect(
      await screen.findByRole("heading", {
        name: "Không tìm thấy trang bạn yêu cầu",
      }),
    ).toBeInTheDocument();
  });

  it("hiển thị route error có thể phục hồi", async () => {
    renderRoute("/app/system-error");

    expect(
      await screen.findByRole("heading", {
        name: "Hệ thống chưa thể xử lý yêu cầu",
      }),
    ).toBeInTheDocument();
  });

  it("hiển thị trạng thái offline trước khi vào route được bảo vệ", async () => {
    vi.stubGlobal("navigator", { onLine: false });

    renderRoute("/app/home");

    expect(
      await screen.findByRole("heading", { name: "Bạn đang ngoại tuyến" }),
    ).toBeInTheDocument();
  });

  it("chuyển ngôn ngữ vi/en qua i18n provider", () => {
    render(
      <I18nProvider>
        <LanguageProbe />
      </I18nProvider>,
    );

    expect(screen.getByText("vi:Tổng quan")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "English" }));
    expect(screen.getByText("en:Overview")).toBeInTheDocument();
  });
});
