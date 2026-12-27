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
import type { CurrentUser } from "@tutorhub/api-client";
import { TooltipProvider } from "@tutorhub/ui";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../app/i18n";
import { getVisibleNavigationItems } from "../app/routes";
import { SessionProvider } from "../app/session";
import { tenantCapabilityQueryKeys } from "../app/tenantCapabilities";
import { AppSidebar } from "../components/AppSidebar";
import { availableTenantCapabilities } from "../test/tenantCapabilities";
import { DashboardPage } from "./AppPages";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const classID = "fda36d51-27ef-4b0c-a1cb-7c78b3d899ec";

const currentUser: CurrentUser = {
  user: {
    id: userID,
    email: "teacher@example.test",
    display_name: "TutorHub Teacher",
    locale: "vi",
    timezone: "Asia/Ho_Chi_Minh",
  },
  active_tenant: {
    id: tenantID,
    slug: "p3-12",
    name: "P3-12 Workspace",
    role: "teacher",
    is_active: true,
    status: "active",
    version: 1,
  },
  memberships: [],
  permissions: ["tenant.view", "class.view"],
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
}

function renderDashboard(queryClient = createQueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <SessionProvider mode={{ kind: "static", currentUser }}>
          <MemoryRouter>
            <DashboardPage />
          </MemoryRouter>
        </SessionProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe("P3-12 Home dashboard", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("keeps healthy cards usable when notifications fail and searches authorized metadata", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url, "https://tutorhub.test");
      if (url.pathname.endsWith("/health")) {
        return Promise.resolve(
          json({
            status: "ok",
            service: "tutorhub-core-api",
            environment: "test",
            timestamp: "2026-08-08T08:00:00Z",
          }),
        );
      }
      if (url.pathname.endsWith("/api/v1/calendar/items")) {
        return Promise.resolve(
          json({
            items: [
              {
                id: "session-1",
                title: "Đại số nâng cao",
                class_title: "Toán 12",
                starts_at: "2026-08-09T01:00:00Z",
              },
            ],
            next_cursor: null,
          }),
        );
      }
      if (url.pathname.endsWith("/api/v1/notifications/unread-count")) {
        return Promise.resolve(
          json(
            {
              type: "about:blank",
              title: "Forbidden",
              status: 403,
              code: "notification_forbidden",
            },
            403,
          ),
        );
      }
      if (url.pathname.endsWith("/api/v1/conversations")) {
        return Promise.resolve(
          json({
            items: [
              {
                id: "conversation-1",
                unread_count: 3,
                unread_count_capped: false,
              },
            ],
          }),
        );
      }
      if (url.pathname.endsWith("/api/v1/home/recent-files")) {
        return Promise.resolve(
          json({
            items: [
              {
                id: "file-1",
                class_id: classID,
                class_title: "Toán 12",
                display_name: "bai-tap.pdf",
                declared_media_type: "application/pdf",
                size_bytes: 42000,
                updated_at: "2026-08-08T08:00:00Z",
              },
            ],
          }),
        );
      }
      if (url.pathname.endsWith("/api/v1/search")) {
        return Promise.resolve(
          json({
            items: [
              {
                kind: "session",
                id: "7ff59f62-5647-4d68-a221-3a2135a2fd74",
                class_id: classID,
                title: "Đại số nâng cao",
                context: "Toán 12",
                occurred_at: "2026-08-08T08:00:00Z",
              },
            ],
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderDashboard();

    expect(
      await screen.findByRole("link", { name: "Đại số nâng cao" }),
    ).toHaveAttribute("href", "/app/calendar");
    expect(screen.getByRole("link", { name: "bai-tap.pdf" })).toHaveAttribute(
      "href",
      `/app/classrooms/${classID}#class-files-title`,
    );
    expect(screen.getByLabelText("3 mục chưa đọc")).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Thử lại Thông báo" }),
    ).toBeInTheDocument();

    const search = screen.getByRole("searchbox", { name: "Từ khóa tìm kiếm" });
    fireEvent.change(search, { target: { value: "Đại số" } });
    expect(
      await screen.findByRole("list", {
        name: "Kết quả tìm kiếm được phép",
      }),
    ).toBeInTheDocument();

    await waitFor(() => {
      const privateRequests = fetchMock.mock.calls
        .map((call) => call[0] as Request)
        .filter((request) => request.url.includes("/api/v1/"));
      expect(privateRequests.length).toBeGreaterThanOrEqual(5);
      for (const request of privateRequests) {
        expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
          tenantID,
        );
      }
    });
  });
});

describe("HOME-BENTO-COLOR-01 Home dashboard", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const emptyHome = {
    "/health": {
      status: "ok",
      service: "tutorhub-core-api",
      environment: "test",
      timestamp: "2026-12-28T03:00:00Z",
    },
    "/api/v1/calendar/items": { items: [], next_cursor: null },
    "/api/v1/conversations": { items: [], next_cursor: null },
    "/api/v1/home/recent-files": { items: [] },
    "/api/v1/notifications/unread-count": { count: 0, is_capped: false },
  };

  /**
   * Answers the given paths and rejects every other URL. A number is a
   * failing status; `null` never answers.
   */
  function stubHomeApi(overrides: Record<string, unknown> = {}) {
    const answers: Record<string, unknown> = { ...emptyHome, ...overrides };
    const paths: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        const { pathname } = new URL(request.url, "https://tutorhub.test");
        const path = pathname.replace(/^\/api(?=\/(?:api\/|health))/, "");
        paths.push(path);
        if (!(path in answers)) {
          return Promise.reject(new Error(`Unexpected request: ${path}`));
        }
        const answer = answers[path];
        if (answer === null) return new Promise(() => undefined);
        return Promise.resolve(
          typeof answer === "number"
            ? json({ title: "Unavailable", status: answer }, answer)
            : json(answer),
        );
      }),
    );
    return paths;
  }

  /** Fakes only `Date`, so queries and timers keep running. */
  function setNow(instant: string) {
    vi.useFakeTimers({ now: new Date(instant), toFake: ["Date"] });
  }

  it("mounts with exactly the five dashboard requests", async () => {
    const paths = stubHomeApi();
    renderDashboard();

    await screen.findByText("Lịch học đang trống");
    await screen.findByText("Chưa có tệp nào");
    await screen.findByText("TutorHub API đã sẵn sàng · test");
    // One character is not a search yet, however long the pause.
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "đ" } });
    await new Promise((resolve) => window.setTimeout(resolve, 300));

    expect([...paths].sort()).toEqual(Object.keys(emptyHome).sort());
  });

  it.each([
    ["2026-12-27T23:30:00Z", "Chào buổi sáng, TutorHub Teacher"],
    ["2026-12-28T04:30:00Z", "Chào buổi trưa, TutorHub Teacher"],
    ["2026-12-28T08:00:00Z", "Chào buổi chiều, TutorHub Teacher"],
    ["2026-12-28T13:00:00Z", "Chào buổi tối, TutorHub Teacher"],
  ])("greets at %s by the hour in the profile time zone", (now, greeting) => {
    stubHomeApi();
    setNow(now);
    renderDashboard();

    expect(screen.getByText(greeting)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Tổng quan hôm nay" }),
    ).toBeInTheDocument();
    // 23:30 UTC on Sunday is already Monday for this user.
    expect(screen.getByText("Thứ Hai, 28 tháng 12")).toHaveAttribute(
      "datetime",
      "2026-12-28",
    );
    expect(screen.getAllByText("P3-12 Workspace")).toHaveLength(1);
    expect(screen.getByText("Giáo viên")).toBeInTheDocument();
  });

  it("invites the next step when there is nothing to show", async () => {
    stubHomeApi();
    renderDashboard();

    expect(
      await screen.findByRole("link", { name: "Xem lịch" }),
    ).toHaveAttribute("href", "/app/calendar");
    expect(
      await screen.findByRole("link", { name: "Xem lớp học" }),
    ).toHaveAttribute("href", "/app/classrooms");
    await waitFor(() =>
      expect(screen.getAllByLabelText("0 mục chưa đọc")).toHaveLength(2),
    );
    expect(screen.getAllByText("Đã xem hết")).toHaveLength(2);
    expect(screen.queryByText("Chờ bạn xem")).toBeNull();
  });

  it("writes sessions as calendar pages in the profile time zone", async () => {
    const session = (id: string, starts: string, ends: string, more = {}) => ({
      id,
      title: `Buổi ${id}`,
      class_title: "Toán 12",
      starts_at: starts,
      ends_at: ends,
      status: "scheduled",
      ...more,
    });
    stubHomeApi({
      "/api/v1/calendar/items": {
        items: [
          session("một", "2026-12-28T02:00:00Z", "2026-12-28T03:30:00Z", {
            status: "live",
          }),
          session("hai", "2026-12-28T12:00:00Z", "2026-12-28T13:30:00Z"),
          // 18:00 UTC on Monday is 01:00 on Tuesday in Viet Nam.
          session("ba", "2026-12-28T18:00:00Z", "2026-12-28T19:00:00Z"),
          session("bốn", "2027-01-03T12:30:00Z", "2027-01-03T14:00:00Z"),
        ],
        next_cursor: null,
      },
    });
    setNow("2026-12-28T03:12:00Z");
    renderDashboard();

    const row = async (name: string) => {
      const link = await screen.findByRole("link", { name });
      expect(link).toHaveAttribute("href", "/app/calendar");
      return link.closest("li") as HTMLElement;
    };
    const live = await row("Buổi một");
    expect(live).toHaveTextContent("Đang diễn ra");
    expect(live.querySelector("time")).toHaveTextContent(/^09:00 – 10:30$/);
    expect(live.querySelector(".home-day")).toHaveTextContent(/28$/);
    expect((await row("Buổi hai")).querySelector("time")).toHaveTextContent(
      "Hôm nay, 19:00 – 20:30",
    );
    const tomorrow = await row("Buổi ba");
    expect(tomorrow.querySelector("time")).toHaveTextContent(
      "Ngày mai, 01:00 – 02:00",
    );
    expect(tomorrow.querySelector(".home-day")).toHaveTextContent(/29$/);
    const later = await row("Buổi bốn");
    expect(later.querySelector(".home-day")).toHaveTextContent("CN03");
    expect(within(later).getByText("Toán 12")).toBeInTheDocument();
  });

  it("matches each recent file with the artwork of its format", async () => {
    const files = [
      ["de-thi.pdf", "application/pdf", "pdf"],
      ["phieu-bai-tap.docx", "application/octet-stream", "doc"],
      ["bang-diem", "application/vnd.ms-excel", "xls"],
      ["so-do.png", "image/png", "png"],
      ["bai-giang.html", "text/html", "html"],
      ["slide.pptx", "application/octet-stream", null],
      ["anh-bang.jpg", "image/jpeg", null],
    ] as const;
    stubHomeApi({
      "/api/v1/home/recent-files": {
        items: files.map(([display_name, declared_media_type], index) => ({
          id: `file-${index}`,
          class_id: classID,
          class_title: "Toán 12",
          declared_media_type,
          display_name,
          size_bytes: 1_840_000,
          updated_at: "2026-12-27T08:00:00Z",
        })),
      },
    });
    renderDashboard();

    for (const [name, , artwork] of files) {
      const link = await screen.findByRole("link", { name });
      const row = link.closest("li") as HTMLElement;
      expect(row).toHaveTextContent("1,8 MB");
      if (artwork) {
        expect(row.querySelector("img")).toHaveAttribute(
          "src",
          `/images/file-types/${artwork}.svg`,
        );
      } else {
        // No artwork carries this format's name: the shared tile stands in.
        expect(row.querySelector("img")).toBeNull();
        expect(row.querySelector(".file-type-icon")).not.toBeNull();
      }
    }
  });

  it("labels search results by kind and puts them away on request", async () => {
    const result = (kind: string, title: string, context: string) => ({
      kind,
      id: `7ff59f62-5647-4d68-a221-${kind}`,
      class_id: classID,
      title,
      context,
      occurred_at: "2026-12-28T03:00:00Z",
    });
    stubHomeApi({
      "/api/v1/search": {
        items: [
          result("session", "Ôn tập đại số", "Toán 12"),
          result("conversation", "Nhóm đại số", "class"),
          result("file", "dai-so.pdf", "Toán 12"),
        ],
      },
    });
    renderDashboard();
    const search = screen.getByRole("searchbox", { name: "Từ khóa tìm kiếm" });
    const results = () =>
      screen.queryByRole("list", { name: "Kết quả tìm kiếm được phép" });

    fireEvent.change(search, { target: { value: "đại số" } });
    // Still asking: never "no results" before the answer is in.
    expect(screen.getByText("Đang tìm...")).toBeInTheDocument();
    expect(screen.queryByText(/Không có kết quả phù hợp/)).toBeNull();

    const list = await screen.findByRole("list", {
      name: "Kết quả tìm kiếm được phép",
    });
    expect(screen.getByText("3 kết quả")).toBeInTheDocument();
    expect(
      [...list.querySelectorAll("[data-kind]")].map((label) => [
        label.getAttribute("data-kind"),
        label.textContent,
        label.closest("li")?.getAttribute("data-tone"),
      ]),
    ).toEqual([
      ["session", "Phiên học", "sky"],
      ["conversation", "Tin nhắn", "indigo"],
      ["file", "Tệp", "rose"],
    ]);

    // Moving on closes the panel but keeps the words for later.
    fireEvent.pointerDown(document.body);
    expect(results()).toBeNull();
    expect(search).toHaveValue("đại số");
    fireEvent.focus(search);
    expect(results()).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Xóa từ khóa" }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(results()).toBeNull();

    fireEvent.change(search, { target: { value: "đại số" } });
    fireEvent.keyDown(search, { key: "Escape" });
    expect(search).toHaveValue("");
  });

  it("keeps saying it is searching until an answer arrives", async () => {
    const paths = stubHomeApi({ "/api/v1/search": null });
    renderDashboard();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "đại số" },
    });

    // Past the typing pause, with the request still open.
    await waitFor(() => expect(paths).toContain("/api/v1/search"));
    expect(screen.getByText("Đang tìm...")).toBeInTheDocument();
    expect(screen.queryByText(/kết quả/)).toBeNull();
  });

  it("offers a retry when the search fails", async () => {
    const paths = stubHomeApi({ "/api/v1/search": 503 });
    renderDashboard();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "đại số" },
    });

    const retry = await screen.findByRole("button", {
      name: "Thử lại Tìm trong workspace",
    });
    const attempts = () =>
      paths.filter((path) => path === "/api/v1/search").length;
    const before = attempts();
    fireEvent.click(retry);
    await waitFor(() => expect(attempts()).toBeGreaterThan(before));
  });

  it("links every permitted area, and Lavie AI only while its cached capability is on", async () => {
    const paths = stubHomeApi();
    const queryClient = createQueryClient();
    renderDashboard(queryClient);
    const launch = screen.getByRole("navigation", { name: "Khám phá nhanh" });
    const areas = () =>
      within(launch)
        .getAllByRole("link")
        .map((link) => [link.getAttribute("href"), link.ariaLabel]);
    const withoutLavie = [
      ["/app/classrooms", "Mở Lớp học"],
      ["/app/messages", "Mở Tin nhắn"],
      ["/app/calendar", "Mở Lịch"],
      ["/app/workspace", "Mở Workspace"],
      ["/app/settings", "Mở Thiết lập"],
    ];
    expect(areas()).toEqual(withoutLavie);
    expect(
      within(launch).getByRole("link", { name: "Mở Lớp học" }),
    ).toHaveAccessibleDescription("Vào lớp, xem bài học");

    const capabilities = availableTenantCapabilities(tenantID);
    const cacheLavie = (enabled: boolean) =>
      act(() => {
        queryClient.setQueryData(tenantCapabilityQueryKeys.detail(tenantID), {
          ...capabilities,
          features: {
            ...capabilities.features,
            lavie_ai: { configured_enabled: enabled, enabled },
          },
        });
      });
    // The shell's answer lands after Home is on screen.
    cacheLavie(true);
    const lavie = await within(launch).findByRole("link", {
      name: "Mở Lavie AI",
    });
    expect(lavie).toHaveAttribute("href", "/app/messages/lavie");
    expect(lavie.querySelector("svg.lavie-mark")).not.toBeNull();
    expect(areas().map(([href]) => href)).toEqual([
      "/app/classrooms",
      "/app/messages",
      "/app/messages/lavie",
      "/app/calendar",
      "/app/workspace",
      "/app/settings",
    ]);

    cacheLavie(false);
    await waitFor(() => expect(areas()).toEqual(withoutLavie));
    // Reading the cache is all Home does: it never asks for capabilities.
    expect(paths.some((path) => path.includes("capabilities"))).toBe(false);
  });
});

describe("LAVIE-UI-REDESIGN-01 Lavie AI in the app sidebar", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  function renderSidebar(path: string, lavieEnabled: boolean) {
    return render(
      <I18nProvider>
        <TooltipProvider>
          <MemoryRouter initialEntries={[path]}>
            <AppSidebar
              displayName="TutorHub Teacher"
              isCompact={false}
              isOpen={false}
              items={getVisibleNavigationItems(["tenant.view"])}
              lavieEnabled={lavieEnabled}
              onClose={vi.fn()}
              roleLabel="Giáo viên"
              workspaceSwitcher={<div />}
            />
          </MemoryRouter>
        </TooltipProvider>
      </I18nProvider>,
    );
  }

  it("lists Lavie AI right after Messages only while lavie_ai is on", () => {
    renderSidebar("/app/home", false);
    expect(screen.queryByRole("link", { name: "Lavie AI" })).toBeNull();
    cleanup();

    renderSidebar("/app/home", true);
    const lavie = screen.getByRole("link", { name: "Lavie AI" });
    const messages = screen.getByRole("link", { name: "Tin nhắn" });
    expect(lavie).toHaveAttribute("href", "/app/messages/lavie");
    expect(lavie).not.toHaveAttribute("aria-current");
    // The Lavie brand mark, sized by the nav icon slot like the line icons.
    expect(
      lavie.querySelector("svg.lavie-mark.app-navigation__icon"),
    ).not.toBeNull();
    expect(lavie.closest("li")?.previousElementSibling).toBe(
      messages.closest("li"),
    );
  });

  it("marks only Lavie AI current on a Lavie URL", () => {
    renderSidebar(
      "/app/messages/lavie/0b0c3a9e-6f55-4d4e-9d5e-6b7f6d0c1a2b?class=x",
      true,
    );
    expect(screen.getByRole("link", { name: "Lavie AI" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Tin nhắn" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("keeps Messages current on a conversation, not Lavie AI", () => {
    renderSidebar("/app/messages/1f8c4d1e-9b0e-4c55-8f1e-0c6f4c2b7a10", true);
    expect(screen.getByRole("link", { name: "Tin nhắn" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Lavie AI" })).not.toHaveAttribute(
      "aria-current",
    );
    // A path that only starts with the Lavie prefix is not Lavie.
    cleanup();
    renderSidebar("/app/messages/lavie-notes", true);
    expect(screen.getByRole("link", { name: "Lavie AI" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("keeps NavLink behaviour for Messages when Lavie is off", () => {
    renderSidebar("/app/messages/lavie", false);
    expect(screen.getByRole("link", { name: "Tin nhắn" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
