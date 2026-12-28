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
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classroomPreferencesKey } from "../app/classroomPreferences";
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

function LocationProbe() {
  const { pathname, state } = useLocation();
  return (
    <output data-testid="location">
      {JSON.stringify({ pathname, state })}
    </output>
  );
}

function renderDashboard({
  permissions = currentUser.permissions,
  queryClient = createQueryClient(),
}: {
  permissions?: CurrentUser["permissions"];
  queryClient?: QueryClient;
} = {}) {
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <SessionProvider
          mode={{
            kind: "static",
            currentUser: { ...currentUser, permissions },
          }}
        >
          <MemoryRouter initialEntries={["/app/home"]}>
            <DashboardPage />
            <LocationProbe />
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
                class_id: classID,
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
      if (url.pathname.endsWith("/api/v1/classes")) {
        return Promise.resolve(json({ items: [], next_cursor: null }));
      }
      if (url.pathname.endsWith("/api/v1/conversations")) {
        return Promise.resolve(
          json({
            items: [
              {
                id: "conversation-1",
                kind: "direct",
                title: "Trần Minh Khôi",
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
    ).toHaveAttribute("href", "/app/calendar?date=2026-08-09");
    expect(screen.getByRole("link", { name: "bai-tap.pdf" })).toHaveAttribute(
      "href",
      `/app/classrooms/${classID}#class-files-title`,
    );
    expect(screen.getByText("3 mục chưa đọc")).toBeInTheDocument();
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
        // The class list takes its workspace from the server session alone.
        .filter(({ url }) => /\/api\/v1\/(?!classes\?)/.test(url));
      expect(privateRequests.length).toBeGreaterThanOrEqual(5);
      for (const request of privateRequests) {
        expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
          tenantID,
        );
      }
    });
  });
});

describe("HOME-PLATFORM-01 Home dashboard", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    window.localStorage.clear();
  });

  const emptyHome = {
    "/health": {
      status: "ok",
      service: "tutorhub-core-api",
      environment: "test",
      timestamp: "2026-12-28T03:00:00Z",
    },
    "/api/v1/calendar/items": { items: [], next_cursor: null },
    "/api/v1/classes": { items: [], next_cursor: null },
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
    const urls: URL[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        const url = new URL(request.url, "https://tutorhub.test");
        const path = url.pathname.replace(/^\/api(?=\/(?:api\/|health))/, "");
        paths.push(path);
        urls.push(url);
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
    return { paths, urls };
  }

  /** Fakes only `Date`, so queries and timers keep running. */
  function setNow(instant: string) {
    vi.useFakeTimers({ now: new Date(instant), toFake: ["Date"] });
  }

  const session = (id: string, starts: string, ends: string, more = {}) => ({
    class_id: classID,
    class_title: "Toán 12",
    ends_at: ends,
    id: `class_session:${id}`,
    occurrence_key: id,
    series_id: null,
    source_id: id,
    source_type: "class_session",
    starts_at: starts,
    status: "scheduled",
    title: `Buổi ${id}`,
    viewer_capabilities: { can_edit: false },
    ...more,
  });
  const calendar = (...items: unknown[]) => ({
    "/api/v1/calendar/items": { items, next_cursor: null },
  });

  const classroom = (id: string, title: string, more = {}) => ({
    code: `MA-${title.toUpperCase()}`,
    description: "",
    id,
    status: "active",
    title,
    ...more,
  });

  function cacheRooms(queryClient: QueryClient, enabled: boolean) {
    const capabilities = availableTenantCapabilities(tenantID);
    act(() => {
      queryClient.setQueryData(tenantCapabilityQueryKeys.detail(tenantID), {
        ...capabilities,
        features: {
          ...capabilities.features,
          classroom_media_rooms: { configured_enabled: enabled, enabled },
        },
      });
    });
  }

  it("mounts with exactly the six dashboard requests", async () => {
    const { paths } = stubHomeApi();
    renderDashboard();

    await screen.findByText("Lịch học đang trống");
    await screen.findByText("Chưa có tệp nào");
    await screen.findByText("Hệ thống hoạt động bình thường");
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
  });

  it.each([
    [["class.view", "class.create"], "Tạo hoặc tham gia lớp"],
    [["class.view"], "Tham gia lớp bằng mã"],
  ] as const)(
    "points a new workspace with %j to its first class",
    async (permissions, action) => {
      stubHomeApi();
      renderDashboard({ permissions: [...permissions] });

      expect(await screen.findByRole("link", { name: action })).toHaveAttribute(
        "href",
        "/app/classrooms",
      );
      expect(screen.getByText("Bạn chưa có lớp học nào")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /Xem tất cả/ })).toBeNull();
      expect(screen.getByRole("link", { name: "Xem lịch" })).toHaveAttribute(
        "href",
        "/app/calendar",
      );
      await waitFor(() =>
        expect(screen.getAllByText("Đã xem hết")).toHaveLength(2),
      );
      // The empty calendar already says it.
      expect(screen.queryByText(/^Hôm nay (còn|không còn)/)).toBeNull();
    },
  );

  it("puts the live session forward and lists the rest by day in the profile time zone", async () => {
    stubHomeApi(
      calendar(
        // Over since 10:00 in Viet Nam: an answer from before that.
        session("cũ", "2026-12-28T01:00:00Z", "2026-12-28T03:00:00Z"),
        session("một", "2026-12-28T01:30:00Z", "2026-12-28T04:00:00Z"),
        session("hai", "2026-12-28T02:00:00Z", "2026-12-28T03:30:00Z", {
          status: "live",
        }),
        // 18:00 UTC on Monday is 01:00 on Tuesday in Viet Nam.
        session("ba", "2026-12-28T18:00:00Z", "2026-12-28T19:00:00Z"),
        session("bốn", "2027-01-03T12:30:00Z", "2027-01-03T14:00:00Z"),
      ),
    );
    setNow("2026-12-28T03:12:00Z");
    renderDashboard();

    const next = await screen.findByRole("article", { name: "Buổi hai" });
    expect(next).toHaveTextContent("Đang diễn ra");
    expect(next.querySelector("time")).toHaveTextContent(/^09:00 – 10:30$/);
    expect(within(next).getByText("Toán 12")).toBeInTheDocument();
    expect(
      within(next).getByRole("link", { name: "Mở lớp học" }),
    ).toHaveAttribute("href", `/app/classrooms/${classID}`);
    expect(screen.getByText("Hôm nay còn 2 phiên học.")).toBeInTheDocument();
    expect(screen.queryByText("Buổi cũ")).toBeNull();

    const days = [...document.querySelectorAll(".home-agenda__day")].map(
      (day) => [
        day.querySelector(".home-agenda__date")?.textContent,
        day.querySelector(".sr-only")?.textContent,
        ...[...day.querySelectorAll("li")].map((item) => [
          item.querySelector("a")?.textContent,
          item.querySelector("time")?.textContent,
          item.querySelector("a")?.getAttribute("href"),
        ]),
      ],
    );
    expect(days).toEqual([
      [
        expect.stringMatching(/^28/),
        "Hôm nay",
        ["Buổi một", "08:30", "/app/calendar?date=2026-12-28"],
      ],
      [
        expect.stringMatching(/^29/),
        "Ngày mai",
        ["Buổi ba", "01:00", "/app/calendar?date=2026-12-29"],
      ],
      // Another month needs its number too.
      [
        "3/1CN",
        "Chủ Nhật, 3 tháng 1",
        ["Buổi bốn", "19:30", "/app/calendar?date=2027-01-03"],
      ],
    ]);
  });

  it.each([
    ["2026-12-27T12:00:00Z", "Ngày mai", false],
    ["2026-12-28T10:00:00Z", "Hôm nay", false],
    ["2026-12-28T11:35:00Z", "Bắt đầu sau 25 phút", true],
    ["2026-12-28T12:05:00Z", "Đã đến giờ học", true],
  ])(
    "says at %s when the session starts and opens its room from an hour before",
    async (now, label, canOpen) => {
      stubHomeApi(
        calendar(
          session("tối", "2026-12-28T12:00:00Z", "2026-12-28T13:30:00Z"),
        ),
      );
      setNow(now);
      const queryClient = createQueryClient();
      cacheRooms(queryClient, true);
      renderDashboard({ queryClient });

      const next = await screen.findByRole("article", { name: "Buổi tối" });
      expect(within(next).getByText(label)).toBeInTheDocument();
      expect(
        within(next).queryAllByRole("button", { name: "Vào phòng học" }),
      ).toHaveLength(canOpen ? 1 : 0);
      expect(document.querySelector(".home-agenda")).toBeNull();
    },
  );

  it.each([
    ["one-off", {}, { class_session_id: "sáng", kind: "class_session" }],
    [
      "recurring",
      { occurrence_key: "2026-12-28T09:00", series_id: "series-1" },
      {
        kind: "class_session_occurrence",
        occurrence_key: "2026-12-28T09:00",
        series_id: "series-1",
      },
    ],
  ])(
    "opens the room of a %s session once the cached capability is on",
    async (_kind, more, query) => {
      const { paths, urls } = stubHomeApi({
        ...calendar(
          session("sáng", "2026-12-28T02:00:00Z", "2026-12-28T03:30:00Z", {
            status: "live",
            ...more,
          }),
        ),
        "/api/v1/media/spaces/resolve": { id: "space-1", status: "open" },
      });
      setNow("2026-12-28T03:12:00Z");
      const queryClient = createQueryClient();
      renderDashboard({ queryClient });
      const next = await screen.findByRole("article", { name: "Buổi sáng" });
      const button = () =>
        within(next).queryByRole("button", { name: "Vào phòng học" });
      expect(button()).toBeNull();

      // The shell's answer lands after Home is on screen.
      cacheRooms(queryClient, true);
      await waitFor(() => expect(button()).not.toBeNull());
      cacheRooms(queryClient, false);
      await waitFor(() => expect(button()).toBeNull());
      cacheRooms(queryClient, true);
      await waitFor(() => expect(button()).not.toBeNull());
      // Reading the cache is all Home does: it never asks for capabilities.
      expect(paths.some((path) => path.includes("capabilities"))).toBe(false);

      fireEvent.click(button() as HTMLElement);
      await waitFor(() =>
        expect(screen.getByTestId("location")).toHaveTextContent(
          JSON.stringify({
            pathname: "/app/media/spaces/space-1/prejoin",
            state: { classTitle: "Toán 12", returnTo: "/app/home" },
          }),
        ),
      );
      const asked = urls.find((url) => url.pathname.endsWith("/resolve"));
      expect(Object.fromEntries(asked?.searchParams ?? [])).toEqual(query);
    },
  );

  it("tells a student that the teacher has not opened the room", async () => {
    stubHomeApi({
      ...calendar(
        session("sáng", "2026-12-28T03:00:00Z", "2026-12-28T04:30:00Z"),
      ),
      "/api/v1/media/spaces/resolve": 404,
    });
    setNow("2026-12-28T03:12:00Z");
    const queryClient = createQueryClient();
    cacheRooms(queryClient, true);
    renderDashboard({ queryClient });

    fireEvent.click(
      await screen.findByRole("button", { name: "Vào phòng học" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Phòng học chưa được giáo viên mở.",
    );
    expect(screen.getByTestId("location")).toHaveTextContent("/app/home");
  });

  it("shows classes pinned first, in their covers, with when they meet next", async () => {
    window.localStorage.setItem(
      classroomPreferencesKey(tenantID, userID),
      JSON.stringify({
        covers: { [classID]: "starry-night" },
        pinned: ["class-hoa"],
      }),
    );
    stubHomeApi({
      ...calendar(
        session("tối", "2026-12-29T12:00:00Z", "2026-12-29T13:30:00Z"),
      ),
      "/api/v1/classes": {
        items: [
          classroom("class-cu", "Lớp cũ", { status: "archived" }),
          classroom(classID, "Toán 12"),
          classroom("class-li", "Vật lí 10", { status: "draft" }),
          classroom("class-hoa", "Hoá 11"),
        ],
        next_cursor: null,
      },
    });
    setNow("2026-12-28T03:12:00Z");
    renderDashboard();

    await screen.findByRole("article", { name: "Buổi tối" });
    const section = await screen.findByRole("region", { name: "Lớp học" });
    await within(section).findByRole("link", { name: "Toán 12" });
    const rows = within(section).getAllByRole("listitem");
    expect(
      rows.map((row) => [
        row.querySelector("a")?.getAttribute("href"),
        row.querySelector(".home-class__meta")?.textContent,
      ]),
    ).toEqual([
      ["/app/classrooms/class-hoa", "Chưa xếp lịch"],
      [`/app/classrooms/${classID}`, "Phiên học tới: Ngày mai, 19:00"],
      ["/app/classrooms/class-li", "MA-VẬT LÍ 10"],
    ]);
    expect(rows[2]).toHaveTextContent("Bản nháp");
    expect(
      within(section).getByRole("link", { name: "Xem tất cả lớp học" }),
    ).toHaveAttribute("href", "/app/classrooms");
    // The class wears the same cover on its card and on its next session.
    expect(rows[1]?.querySelector("[data-cover]")).toHaveAttribute(
      "data-cover",
      "starry-night",
    );
    expect(
      screen.getByRole("article").querySelector("[data-cover]"),
    ).toHaveAttribute("data-cover", "starry-night");
  });

  it("does not call a class unscheduled when more sessions may follow", async () => {
    stubHomeApi({
      ...calendar(
        ...[1, 2, 3, 4, 5].map((day) =>
          session(
            `${day}`,
            `2027-01-0${day}T02:00:00Z`,
            `2027-01-0${day}T03:00:00Z`,
          ),
        ),
      ),
      "/api/v1/classes": {
        items: [classroom("class-hoa", "Hoá 11")],
        next_cursor: null,
      },
    });
    setNow("2026-12-28T03:12:00Z");
    renderDashboard();

    await screen.findByRole("article", { name: "Buổi 1" });
    const section = screen.getByRole("region", { name: "Lớp học" });
    expect(await within(section).findByText("MA-HOÁ 11")).toBeInTheDocument();
    expect(screen.queryByText("Chưa xếp lịch")).toBeNull();
    // One class leaves room for the way to a second one.
    expect(
      within(section).getByRole("link", { name: "Tham gia lớp bằng mã" }),
    ).toHaveAttribute("href", "/app/classrooms");
  });

  it("names who is waiting, without what they wrote", async () => {
    const conversation = (id: string, title: string, unread: number) => ({
      id,
      kind: "direct",
      last_message: { excerpt: `Tin riêng của ${title}` },
      title,
      unread_count: unread,
      unread_count_capped: false,
    });
    stubHomeApi({
      "/api/v1/conversations": {
        items: [
          { ...conversation("c-1", "Trần Khôi", 2), viewer_nickname: "Khôi" },
          conversation("c-2", "Lê An", 0),
          {
            ...conversation("c-3", "Toán 12", 99),
            class_id: classID,
            kind: "class",
            unread_count_capped: true,
          },
          conversation("c-4", "Phạm Vy", 1),
          conversation("c-5", "Đỗ Minh", 1),
        ],
        next_cursor: null,
      },
      "/api/v1/notifications/unread-count": { count: 3, is_capped: false },
    });
    renderDashboard();

    const inbox = screen.getByRole("region", { name: "Chưa đọc" });
    await within(inbox).findByRole("link", { name: "Khôi" });
    await within(inbox).findByText("3 mục chưa đọc");
    expect(
      within(inbox)
        .getAllByRole("listitem")
        .map((row) => [
          row.querySelector("a")?.getAttribute("href"),
          row.querySelector("a")?.textContent,
          row.querySelector(".home-count [aria-hidden]")?.textContent,
        ]),
    ).toEqual([
      ["/app/messages/c-1", "Khôi", "2"],
      ["/app/messages/c-3", "Toán 12", "99+"],
      ["/app/messages/c-4", "Phạm Vy", "1"],
      ["/app/notifications", "Thông báo", "3"],
    ]);
    expect(screen.queryByText(/Tin riêng/)).toBeNull();
  });

  it("keeps every other block when one fails, and asks again for that one", async () => {
    const { paths } = stubHomeApi({ "/api/v1/classes": 503 });
    renderDashboard();

    const retry = await screen.findByRole("button", {
      name: "Thử lại Lớp học",
    });
    expect(await screen.findByText("Lịch học đang trống")).toBeInTheDocument();
    expect(await screen.findByText("Chưa có tệp nào")).toBeInTheDocument();
    const attempts = () =>
      paths.filter((path) => path === "/api/v1/classes").length;
    const before = attempts();
    fireEvent.click(retry);
    await waitFor(() => expect(attempts()).toBeGreaterThan(before));
  });

  it("matches each recent file with the artwork of its format and dates it", async () => {
    const files = [
      ["de-thi.pdf", "application/pdf", "pdf", "2026-12-28T01:20:00Z"],
      ["phieu.docx", "application/octet-stream", "doc", "2026-12-27T08:00:00Z"],
      // 18:00 UTC on the 26th is already the 27th for this user.
      ["bang-diem", "application/vnd.ms-excel", "xls", "2026-12-26T18:00:00Z"],
      ["so-do.png", "image/png", "png", "2026-12-20T08:00:00Z"],
      ["bai-giang.html", "text/html", "html", "2025-12-20T08:00:00Z"],
      ["slide.pptx", "application/octet-stream", null, "2026-01-02T08:00:00Z"],
      ["anh-bang.jpg", "image/jpeg", null, "2026-01-02T08:00:00Z"],
    ] as const;
    stubHomeApi({
      "/api/v1/home/recent-files": {
        items: files.map(
          ([display_name, declared_media_type, , updated_at], index) => ({
            id: `file-${index}`,
            class_id: classID,
            class_title: "Toán 12",
            declared_media_type,
            display_name,
            size_bytes: 1_840_000,
            updated_at,
          }),
        ),
      },
    });
    setNow("2026-12-28T03:12:00Z");
    renderDashboard();

    const dates: (string | undefined)[] = [];
    for (const [name, , artwork] of files) {
      const link = await screen.findByRole("link", { name });
      const row = link.closest("li") as HTMLElement;
      expect(row).toHaveTextContent("1,8 MB");
      dates.push(row.querySelector("time")?.lastChild?.textContent ?? "");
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
    expect(dates).toEqual([
      "Hôm nay, 08:20",
      "Hôm qua",
      "Hôm qua",
      "20 thg 12",
      "20 thg 12, 2025",
      "2 thg 1",
      "2 thg 1",
    ]);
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
      ]),
    ).toEqual([
      ["session", "Phiên học"],
      ["conversation", "Tin nhắn"],
      ["file", "Tệp"],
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
    const { paths } = stubHomeApi({ "/api/v1/search": null });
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
    const { paths } = stubHomeApi({ "/api/v1/search": 503 });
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
