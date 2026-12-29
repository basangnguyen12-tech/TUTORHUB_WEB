import {
  QueryClient,
  QueryClientProvider,
  type InfiniteData,
} from "@tanstack/react-query";
import type {
  CalendarItem,
  ClassListResponse,
  ConversationPage,
} from "@tutorhub/api-client";
import { TooltipProvider } from "@tutorhub/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { PropsWithChildren, ReactElement } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../app/i18n";
import { getVisibleNavigationItems, type NavigationItem } from "../app/routes";
import { classQueryKeys } from "../app/classes";
import { conversationQueryKeys } from "../app/conversations";
import { homeQueryKeys } from "../app/homeDashboard";
import {
  sidebarConversationListKey,
  useSidebarCounts,
  type SidebarCounts,
  type SidebarCountsInput,
} from "../app/sidebarCounts";
import { THEME_STORAGE_KEY, ThemeProvider } from "../app/theme";
import {
  AppSidebar,
  SIDEBAR_CLASSES_OPEN_KEY,
  SIDEBAR_COLLAPSED_KEY,
  WorkspaceSwitcher,
  type AppSidebarProps,
  type WorkspaceSwitcherProps,
} from "./AppSidebar";
import { SidebarToggleIcon } from "./SidebarToggleIcon";

const adminItems = getVisibleNavigationItems(["tenant.view"]);
const studentItems = getVisibleNavigationItems([]);
const tenantlessItems = getVisibleNavigationItems([], {
  hasActiveTenant: false,
});

function renderWithProviders(
  ui: ReactElement,
  path = "/app/home",
  { theme = false }: { theme?: boolean } = {},
) {
  const routed = <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>;
  return render(
    <I18nProvider>
      <TooltipProvider>
        {theme ? <ThemeProvider>{routed}</ThemeProvider> : routed}
      </TooltipProvider>
    </I18nProvider>,
  );
}

function renderSidebar(
  props: Partial<AppSidebarProps> = {},
  path = "/app/home",
  options: { theme?: boolean } = {},
) {
  const onClose = vi.fn();
  const view = renderWithProviders(
    <AppSidebar
      displayName="Nguyễn Văn An"
      isCompact={false}
      isOpen={false}
      items={adminItems}
      onClose={onClose}
      roleLabel="Giáo viên"
      workspaceSwitcher={<div data-testid="workspace-switcher" />}
      {...props}
    />,
    path,
    options,
  );
  return { ...view, onClose };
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

function footerButton() {
  return screen.getByRole("button", { name: /Nguyễn Văn An/ });
}

function openAccountMenu() {
  fireEvent.pointerDown(footerButton(), { button: 0, ctrlKey: false });
  return screen.findByRole("menu", { name: "Tài khoản" });
}

const counts: SidebarCounts = {
  classes: { count: 6, more: false },
  messagesUnread: { count: 3, more: false },
  upcoming: { count: 2, more: false },
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

function navigationLinkTexts() {
  return within(screen.getByRole("navigation", { name: "Điều hướng chính" }))
    .getAllByRole("link")
    .map((link) => link.textContent);
}

describe("AppSidebar grouping", () => {
  it("keeps route order across the overview, learning and manage groups", () => {
    renderSidebar();

    expect(navigationLinkTexts()).toEqual([
      "Tổng quan",
      "Lớp học",
      "Tin nhắn",
      "Lịch",
      "Workspace",
      "Thiết lập",
    ]);
    const manage = screen.getByRole("group", { name: "Quản lý" });
    expect(
      within(manage)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Workspace", "Thiết lập"]);
  });

  it("keeps the manage group for a student with only account settings", () => {
    renderSidebar({ items: studentItems });

    const manage = screen.getByRole("group", { name: "Quản lý" });
    expect(
      within(manage)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Thiết lập"]);
  });

  it("puts an item no group claims into the first, unlabelled group", () => {
    const extra: NavigationItem = { to: "/app/tasks", labelKey: "nav.tasks" };
    renderSidebar({ items: [...studentItems, extra] });

    expect(navigationLinkTexts()).toEqual([
      "Tổng quan",
      "Nhiệm vụ",
      "Lớp học",
      "Tin nhắn",
      "Lịch",
      "Thiết lập",
    ]);
  });
});

describe("AppSidebar", () => {
  it("renders labelled groups and marks the current page", () => {
    renderSidebar({}, "/app/classrooms");

    const navigation = screen.getByRole("navigation", {
      name: "Điều hướng chính",
    });
    // NAV-SIDEBAR-SAAS-04: on Classrooms its three views open below it.
    expect(within(navigation).getAllByRole("link")).toHaveLength(9);
    const learning = within(navigation).getByRole("group", {
      name: "Học tập",
    });
    expect(
      within(learning)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([
      "Lớp học",
      "Tất cả lớp học",
      "Đang học",
      "Đã lưu trữ",
      "Tin nhắn",
      "Lịch",
    ]);
    expect(
      within(navigation).getByRole("group", { name: "Quản lý" }),
    ).toBeInTheDocument();
    // `aria-current` sits on the exact view; the parent keeps the card.
    expect(
      within(navigation).getByRole("link", { name: "Tất cả lớp học" }),
    ).toHaveAttribute("aria-current", "page");
    const classrooms = within(navigation).getByRole("link", {
      name: "Lớp học",
    });
    expect(classrooms).not.toHaveAttribute("aria-current");
    expect(classrooms).toHaveAttribute("data-active", "true");
    expect(
      within(navigation).getByRole("link", { name: "Tổng quan" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("hides a group label together with its filtered-out items", () => {
    renderSidebar({ items: tenantlessItems });

    const navigation = screen.getByRole("navigation", {
      name: "Điều hướng chính",
    });
    expect(
      within(navigation).queryByRole("group", { name: "Học tập" }),
    ).toBeNull();
    expect(
      within(navigation)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Thiết lập"]);
  });

  it("collapses to an icon rail, keeps accessible names and remembers it", () => {
    // Focus lands on the swapped-in toggle and opens its tooltip, whose
    // arrow measures itself; jsdom has no ResizeObserver.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    const { unmount } = renderSidebar();

    const collapse = screen.getByRole("button", { name: "Thu gọn thanh bên" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    // NAV-SIDEBAR-SAAS-03: the toggle sits in the header, beside the switcher.
    expect(collapse.closest(".app-sidebar__header")).not.toBeNull();
    expect(
      collapse
        .closest(".app-sidebar__header")!
        .contains(screen.getByTestId("workspace-switcher")),
    ).toBe(true);
    // NAV-SIDEBAR-SAAS-02: the custom studio glyph, never lucide's panel icons.
    expect(
      collapse.querySelector('svg.sidebar-toggle-icon[data-side="left"]'),
    ).not.toBeNull();
    expect(collapse.querySelector("[class*='lucide-panel']")).toBeNull();
    fireEvent.click(collapse);

    const expand = screen.getByRole("button", { name: "Mở rộng thanh bên" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(expand).toHaveClass("app-sidebar__expand");
    // Keyboard activation (detail 0) moves focus onto the swapped-in button.
    expect(expand).toHaveFocus();
    expect(
      expand.querySelector('svg.sidebar-toggle-icon[data-side="right"]'),
    ).not.toBeNull();
    // The rail shows the logo in the switcher's place, not the switcher.
    expect(
      expand.querySelector("img.app-sidebar__expand-logo"),
    ).toHaveAttribute("alt", "");
    expect(screen.queryByTestId("workspace-switcher")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Thu gọn thanh bên" }),
    ).toBeNull();
    expect(
      screen.getByRole("complementary", { name: "Điều hướng chính" }),
    ).toHaveClass("app-sidebar--collapsed");
    const overview = screen.getByRole("link", { name: "Tổng quan" });
    expect(overview).toHaveAttribute("aria-current", "page");
    expect(overview).toHaveClass("app-navigation__link");
    expect(overview.className).not.toContain("=>");
    expect(screen.getByRole("link", { name: "Lịch" })).toBeInTheDocument();
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBe("1");

    unmount();
    renderSidebar();
    expect(
      screen.getByRole("complementary", { name: "Điều hướng chính" }),
    ).toHaveClass("app-sidebar--collapsed");

    fireEvent.click(screen.getByRole("button", { name: "Mở rộng thanh bên" }));
    expect(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY)).toBeNull();
    expect(
      screen.getByRole("complementary", { name: "Điều hướng chính" }),
    ).not.toHaveClass("app-sidebar--collapsed");
    expect(screen.getByTestId("workspace-switcher")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Thu gọn thanh bên" }),
    ).toHaveFocus();
  });

  it("leaves focus alone when the toggle is clicked with the mouse", () => {
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: "Thu gọn thanh bên" }), {
      detail: 1,
    });
    expect(
      screen.getByRole("button", { name: "Mở rộng thanh bên" }),
    ).not.toHaveFocus();
  });

  it("uses the new glyphs for overview, classrooms and messages", () => {
    renderSidebar();

    const iconOf = (name: string) =>
      screen
        .getByRole("link", { name })
        .querySelector("svg.app-navigation__icon");
    expect(iconOf("Tổng quan")).toHaveClass("sidebar-nav-icon--home");
    expect(iconOf("Lớp học")).toHaveClass("sidebar-nav-icon--classroom");
    expect(iconOf("Tin nhắn")).toHaveClass("sidebar-nav-icon--messages");
    for (const name of ["Tổng quan", "Lớp học", "Tin nhắn"]) {
      const icon = iconOf(name)!;
      expect(icon).toHaveAttribute("aria-hidden", "true");
      expect(icon).toHaveAttribute("viewBox", "0 0 24 24");
      expect(icon).toHaveAttribute("stroke", "currentColor");
      expect(icon).toHaveAttribute("stroke-width", "1.8");
    }
    // The second message bubble is tinted, not filled solid.
    const tint = iconOf("Tin nhắn")!.querySelector('path[fill="currentColor"]');
    expect(tint).toHaveAttribute("fill-opacity", "0.16");
    // Lucide keeps the remaining items.
    expect(iconOf("Lịch")).toHaveClass("lucide");
  });

  it("falls back to expanded when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    try {
      renderSidebar();
      expect(
        screen.getByRole("complementary", { name: "Điều hướng chính" }),
      ).not.toHaveClass("app-sidebar--collapsed");
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("never collapses the mobile drawer", () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    renderSidebar({ isCompact: true, isOpen: true });

    expect(
      screen.getByRole("complementary", { name: "Điều hướng chính" }),
    ).not.toHaveClass("app-sidebar--collapsed");
  });

  it("focuses the drawer and closes it with Escape or the backdrop", () => {
    const { onClose } = renderSidebar({ isCompact: true, isOpen: true });

    expect(
      screen.getByRole("button", { name: "Đóng điều hướng" }),
    ).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByTestId("app-sidebar-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole("link", { name: "Lịch" }));
    expect(onClose).toHaveBeenLastCalledWith(false);
  });

  it("ignores Escape and shows no backdrop on desktop", () => {
    const { onClose } = renderSidebar({ isOpen: true });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId("app-sidebar-backdrop")).toBeNull();
  });

  it("opens the account menu from the identity footer", () => {
    renderSidebar();

    const footer = footerButton();
    expect(footer).toHaveClass("app-sidebar__footer");
    expect(footer).toHaveAttribute("aria-haspopup", "menu");
    expect(footer).toHaveAttribute("aria-expanded", "false");
    expect(footer.querySelector("strong")).toHaveTextContent("Nguyễn Văn An");
    expect(
      footer.querySelector(".app-sidebar__footer-chevron"),
    ).toHaveAttribute("aria-hidden", "true");
    // Role above the name.
    const role = footer.querySelector(".app-sidebar__role");
    expect(role).toHaveTextContent("Giáo viên");
    expect(role?.nextElementSibling).toHaveTextContent("Nguyễn Văn An");
    // MSG-AVATAR-SEARCH-CLASSIN-01: Zalo-style default avatar, no initials.
    const avatar = footer.querySelector(".app-sidebar__avatar");
    expect(avatar).toHaveClass("user-avatar", "user-avatar--sm");
    expect(avatar).toHaveAttribute("aria-hidden", "true");
    expect(avatar).toHaveAttribute("data-avatar", "default");
    expect(avatar?.querySelector("svg clipPath circle")).not.toBeNull();
    expect(avatar).toHaveTextContent("");
    // NAV-SIDEBAR-SAAS-03: the collapse toggle left the footer.
    expect(
      footer.closest(".app-sidebar__bottom")!.querySelectorAll("button"),
    ).toHaveLength(1);
  });

  it("shows the connection state as a dot on the avatar and in the name", () => {
    const { rerender } = renderSidebar();

    const footer = footerButton();
    const dot = footer.querySelector(".app-sidebar__status");
    expect(dot).toHaveAttribute("data-online", "true");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(footer).toHaveAccessibleName(/Đang hoạt động/);

    rerender(
      <I18nProvider>
        <TooltipProvider>
          <MemoryRouter initialEntries={["/app/home"]}>
            <AppSidebar
              displayName="Nguyễn Văn An"
              isCompact={false}
              isOnline={false}
              isOpen={false}
              items={adminItems}
              onClose={vi.fn()}
              roleLabel="Giáo viên"
              workspaceSwitcher={<div data-testid="workspace-switcher" />}
            />
          </MemoryRouter>
        </TooltipProvider>
      </I18nProvider>,
    );
    expect(
      footerButton().querySelector(".app-sidebar__status"),
    ).toHaveAttribute("data-online", "false");
    expect(footerButton()).toHaveAccessibleName(/Ngoại tuyến/);
  });

  it("names the avatar and status in a tooltip on the icon rail", async () => {
    // The tooltip arrow measures itself; jsdom has no ResizeObserver.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    renderSidebar();

    const footer = footerButton();
    expect(footer).not.toHaveAttribute("title");
    expect(footer.querySelector(".app-sidebar__footer-chevron")).toBeNull();
    act(() => footer.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Nguyễn Văn An · Đang hoạt động",
    );
  });
});

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">{`${location.pathname}${location.search}`}</output>
  );
}

describe("AppSidebar account menu", () => {
  it("lists account settings, notifications, language, help and sign out", async () => {
    const onSignOut = vi.fn();
    const onOpenHelp = vi.fn();
    renderSidebar({
      accountEmail: "an@example.edu.vn",
      notificationsEnabled: true,
      onOpenHelp,
      onSignOut,
    });

    const footer = footerButton();
    const menu = await openAccountMenu();
    expect(menu).toHaveClass("app-switcher-menu", "app-account-menu");
    expect(menu).toHaveAttribute("data-side", "top");
    expect(footer).toHaveAttribute("aria-expanded", "true");
    expect(menu).toHaveTextContent("an@example.edu.vn");
    expect(menu).toHaveTextContent("Giáo viên · Đang hoạt động");
    expect(
      within(menu).getByRole("menuitem", { name: "Thiết lập tài khoản" }),
    ).toHaveAttribute("href", "/app/settings");
    expect(
      within(menu).getByRole("menuitem", { name: "Thông báo" }),
    ).toHaveAttribute("href", "/app/notifications");
    expect(
      within(menu).getByRole("menuitemradio", { name: "Tiếng Việt" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      within(menu).getByRole("menuitemradio", { name: "English" }),
    ).toHaveAttribute("lang", "en");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Thiết lập tài khoản",
      "Thông báo",
      "Trợ giúp & phím tắt",
      "Đăng xuất",
    ]);

    fireEvent.click(within(menu).getByRole("menuitem", { name: "Đăng xuất" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("hides notifications, help and sign out when the shell offers none", async () => {
    renderSidebar();

    const menu = await openAccountMenu();
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Thiết lập tài khoản"]);
  });

  it("switches the interface language from the menu", async () => {
    renderSidebar();

    const menu = await openAccountMenu();
    fireEvent.click(
      within(menu).getByRole("menuitemradio", { name: "English" }),
    );
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(
      screen.getByRole("navigation", { name: "Primary navigation" }),
    ).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
    fireEvent.pointerDown(footerButton(), { button: 0, ctrlKey: false });
    const reopened = await screen.findByRole("menu", { name: "Account" });
    fireEvent.click(
      within(reopened).getByRole("menuitemradio", { name: "Tiếng Việt" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("navigation", { name: "Điều hướng chính" }),
      ).toBeInTheDocument(),
    );
  });

  it("opens Help after the menu has returned focus to the footer", async () => {
    const onOpenHelp = vi.fn();
    renderSidebar({ onOpenHelp });

    const menu = await openAccountMenu();
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Trợ giúp & phím tắt" }),
    );
    await waitFor(() => expect(onOpenHelp).toHaveBeenCalledTimes(1));
    expect(onOpenHelp).toHaveBeenCalledWith(footerButton());
  });

  it("opens to the right of the icon rail", async () => {
    stubResizeObserver();
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    renderSidebar();

    const menu = await openAccountMenu();
    expect(menu).toHaveAttribute("data-side", "right");
  });
});

describe("AppSidebar search, help and dark mode", () => {
  it("shows the search bar only when the shell offers the command menu", () => {
    const { unmount } = renderSidebar();
    expect(screen.queryByRole("button", { name: "Tìm kiếm" })).toBeNull();
    unmount();

    const onOpenSearch = vi.fn();
    renderSidebar({ onOpenSearch });
    const search = screen.getByRole("button", { name: "Tìm kiếm" });
    expect(search).toHaveClass("app-sidebar__search");
    expect(search).toHaveAttribute("aria-haspopup", "dialog");
    expect(search).toHaveAttribute("aria-keyshortcuts", "Control+K");
    expect(search).toHaveTextContent("Tìm kiếm…");
    const kbd = search.querySelector("kbd.app-sidebar__kbd");
    expect(kbd).toHaveTextContent("Ctrl K");
    expect(kbd).toHaveAttribute("aria-hidden", "true");
    // Outside the navigation landmark (one link list per landmark).
    expect(search.closest("nav")).toBeNull();

    fireEvent.click(search);
    expect(onOpenSearch).toHaveBeenCalledTimes(1);
  });

  it("leaves Ctrl K to Lavie inside the Lavie studio", () => {
    renderSidebar(
      { lavieEnabled: true, onOpenSearch: vi.fn() },
      "/app/messages/lavie",
    );

    expect(
      screen.getByRole("button", { name: "Tìm kiếm" }),
    ).not.toHaveAttribute("aria-keyshortcuts");
  });

  it("names the search button in a tooltip on the icon rail", async () => {
    stubResizeObserver();
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    renderSidebar({ onOpenSearch: vi.fn() });

    const search = screen.getByRole("button", { name: "Tìm kiếm" });
    expect(search).not.toHaveTextContent("Tìm kiếm…");
    expect(search.querySelector("kbd")).toBeNull();
    act(() => search.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Tìm kiếm (Ctrl K)",
    );
  });

  it("names the collapse shortcut in the toggle tooltip", async () => {
    stubResizeObserver();
    renderSidebar();

    const collapse = screen.getByRole("button", { name: "Thu gọn thanh bên" });
    expect(collapse).toHaveAttribute("aria-keyshortcuts", "Control+B");
    act(() => collapse.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Thu gọn thanh bên (Ctrl+B)",
    );
  });

  it("does not advertise Ctrl B in the mobile drawer", () => {
    renderSidebar({ isCompact: true, isOpen: true });

    expect(
      screen.getByRole("button", { name: "Thu gọn thanh bên" }),
    ).not.toHaveAttribute("aria-keyshortcuts");
  });

  it("opens Help with the row as the focus return target", () => {
    const onOpenHelp = vi.fn();
    const { rerender } = renderSidebar({ onOpenHelp });

    const help = screen.getByRole("button", { name: "Trợ giúp" });
    expect(help).toHaveAttribute("aria-haspopup", "dialog");
    expect(help).toHaveAttribute("aria-expanded", "false");
    expect(help.closest("nav")).toBeNull();
    fireEvent.click(help);
    expect(onOpenHelp).toHaveBeenCalledWith(help);

    rerender(
      <I18nProvider>
        <TooltipProvider>
          <MemoryRouter initialEntries={["/app/home"]}>
            <AppSidebar
              displayName="Nguyễn Văn An"
              helpOpen
              isCompact={false}
              isOpen={false}
              items={adminItems}
              onClose={vi.fn()}
              onOpenHelp={onOpenHelp}
              roleLabel="Giáo viên"
              workspaceSwitcher={<div data-testid="workspace-switcher" />}
            />
          </MemoryRouter>
        </TooltipProvider>
      </I18nProvider>,
    );
    const open = screen.getByRole("button", { name: "Trợ giúp" });
    expect(open).toHaveAttribute("aria-expanded", "true");
    expect(open).toHaveAttribute("data-active", "true");
  });

  it("toggles dark mode with a switch and remembers it", () => {
    renderSidebar({}, "/app/home", { theme: true });

    const toggle = screen.getByRole("switch", { name: "Chế độ tối" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(toggle.querySelector(".app-sidebar__switch-knob")).not.toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("keeps the switch inert outside the theme provider", () => {
    renderSidebar();

    const toggle = screen.getByRole("switch", { name: "Chế độ tối" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("keeps the switch name and drops the track on the icon rail", () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    renderSidebar();

    const toggle = screen.getByRole("switch", { name: "Chế độ tối" });
    expect(toggle.querySelector(".app-sidebar__switch")).toBeNull();
  });
});

describe("AppSidebar counts and badges", () => {
  it("shows counts, the unread badge and the New tag without renaming links", () => {
    renderSidebar({ counts, lavieEnabled: true });

    const messages = screen.getByRole("link", { name: "Tin nhắn" });
    expect(messages).toHaveAccessibleDescription("3 tin chưa đọc");
    const badge = messages.querySelector(".app-navigation__badge");
    expect(badge).toHaveTextContent("3");
    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(messages.querySelector(".app-navigation__dot")).toBeNull();

    const classrooms = screen.getByRole("link", { name: "Lớp học" });
    expect(classrooms).toHaveAccessibleDescription("Tổng 6 lớp học");
    expect(
      classrooms.querySelector(".app-navigation__count"),
    ).toHaveTextContent("6");

    const calendar = screen.getByRole("link", { name: "Lịch" });
    expect(calendar).toHaveAccessibleDescription("2 buổi học sắp tới");
    expect(calendar.querySelector(".app-navigation__count")).toHaveTextContent(
      "2",
    );

    const lavie = screen.getByRole("link", { name: "Lavie AI" });
    expect(lavie).toHaveAccessibleDescription("Tính năng mới");
    expect(lavie.querySelector(".app-navigation__tag")).toHaveTextContent(
      "Mới",
    );

    // Settings never carries a badge (tenantless Settings link stays plain).
    expect(screen.getByRole("link", { name: "Thiết lập" })).not.toHaveAttribute(
      "aria-describedby",
    );
  });

  it("caps the unread badge and marks lower-bound counts", () => {
    renderSidebar({
      counts: {
        classes: { count: 20, more: true },
        messagesUnread: { count: 150, more: false },
        upcoming: null,
      },
    });

    expect(
      screen
        .getByRole("link", { name: "Tin nhắn" })
        .querySelector(".app-navigation__badge"),
    ).toHaveTextContent("99+");
    expect(
      screen
        .getByRole("link", { name: "Lớp học" })
        .querySelector(".app-navigation__count"),
    ).toHaveTextContent("20+");
    const calendar = screen.getByRole("link", { name: "Lịch" });
    expect(calendar.querySelector(".app-navigation__count")).toBeNull();
    expect(calendar).not.toHaveAttribute("aria-describedby");
  });

  it("shows a dot instead of the badge on the icon rail", () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    renderSidebar({ counts });

    const messages = screen.getByRole("link", { name: "Tin nhắn" });
    expect(messages.querySelector(".app-navigation__badge")).toBeNull();
    expect(messages.querySelector(".app-navigation__dot")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(messages).toHaveAccessibleDescription("3 tin chưa đọc");
    expect(
      screen
        .getByRole("link", { name: "Lớp học" })
        .querySelector(".app-navigation__count"),
    ).toBeNull();
  });
});

describe("AppSidebar classrooms views", () => {
  function disclosure() {
    return screen.getByRole("button", { name: "Bộ lọc Lớp học" });
  }

  it("keeps the views closed away from Classrooms and remembers opening them", () => {
    const { unmount } = renderSidebar();

    const toggle = disclosure();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const list = document.getElementById(toggle.getAttribute("aria-controls")!);
    expect(list).not.toBeNull();
    expect(list).not.toBeVisible();
    expect(screen.queryByRole("link", { name: "Đang học" })).toBeNull();
    // The disclosure is a sibling of the link, never nested inside it.
    expect(toggle.closest("a")).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(window.localStorage.getItem(SIDEBAR_CLASSES_OPEN_KEY)).toBe("1");
    expect(screen.getByRole("link", { name: "Đang học" })).toHaveAttribute(
      "href",
      "/app/classrooms?filter=active",
    );
    expect(screen.getByRole("link", { name: "Đã lưu trữ" })).toHaveAttribute(
      "href",
      "/app/classrooms?filter=archived",
    );
    expect(
      screen.getByRole("link", { name: "Tất cả lớp học" }),
    ).toHaveAttribute("href", "/app/classrooms");
    unmount();

    renderSidebar();
    expect(disclosure()).toHaveAttribute("aria-expanded", "true");
  });

  it("marks the view that matches the URL filter", () => {
    renderSidebar({}, "/app/classrooms?filter=archived");

    expect(screen.getByRole("link", { name: "Đã lưu trữ" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Tất cả lớp học" }),
    ).not.toHaveAttribute("aria-current");
    const classrooms = screen.getByRole("link", { name: "Lớp học" });
    expect(classrooms).not.toHaveAttribute("aria-current");
    expect(classrooms).toHaveAttribute("data-active", "true");
  });

  it("marks Classrooms itself on a class page or with the views closed", () => {
    const { unmount } = renderSidebar({}, "/app/classrooms/class-1");
    expect(screen.getByRole("link", { name: "Lớp học" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    for (const name of ["Tất cả lớp học", "Đang học", "Đã lưu trữ"]) {
      expect(screen.getByRole("link", { name })).not.toHaveAttribute(
        "aria-current",
      );
    }
    unmount();

    window.localStorage.setItem(SIDEBAR_CLASSES_OPEN_KEY, "0");
    renderSidebar({}, "/app/classrooms?filter=active");
    expect(disclosure()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("link", { name: "Lớp học" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("navigates to a view and closes the drawer", () => {
    const onClose = vi.fn();
    renderWithProviders(
      <>
        <AppSidebar
          displayName="Nguyễn Văn An"
          isCompact
          isOpen
          items={adminItems}
          onClose={onClose}
          roleLabel="Giáo viên"
          workspaceSwitcher={<div data-testid="workspace-switcher" />}
        />
        <LocationProbe />
      </>,
      "/app/classrooms",
    );

    fireEvent.click(screen.getByRole("link", { name: "Đang học" }));
    expect(onClose).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/app/classrooms?filter=active",
    );
    expect(screen.getByRole("link", { name: "Đang học" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("hides the views and the disclosure on the icon rail", () => {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    renderSidebar({}, "/app/classrooms?filter=active");

    expect(screen.queryByRole("button", { name: "Bộ lọc Lớp học" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Đang học" })).toBeNull();
    expect(screen.getByRole("link", { name: "Lớp học" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("useSidebarCounts", () => {
  const tenantID = "tenant-1";
  const userID = "user-1";
  const timezone = "Asia/Ho_Chi_Minh";

  function classPages(
    ...pages: { ids: string[]; next?: string }[]
  ): InfiniteData<ClassListResponse> {
    return {
      pageParams: pages.map((_, index) => index),
      pages: pages.map(
        ({ ids, next }) =>
          ({
            items: ids.map((id) => ({ id })),
            next_cursor: next ?? null,
          }) as unknown as ClassListResponse,
      ),
    };
  }

  function conversationPages(
    ...unread: { count: number; capped?: boolean }[]
  ): InfiniteData<ConversationPage> {
    return {
      pageParams: [null],
      pages: [
        {
          items: unread.map(({ count, capped = false }, index) => ({
            id: `conversation-${index}`,
            unread_count: count,
            unread_count_capped: capped,
          })),
          next_cursor: null,
        } as unknown as ConversationPage,
      ],
    };
  }

  function renderCounts(
    queryClient: QueryClient,
    input: Partial<SidebarCountsInput> = {},
  ) {
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return renderHook(
      (props: Partial<SidebarCountsInput>) =>
        useSidebarCounts({
          tenantID,
          timezone,
          userID,
          ...props,
        }),
      { initialProps: input, wrapper },
    );
  }

  function newQueryClient() {
    return new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  }

  it("reads the Messages list cache by the same key conversations.ts uses", () => {
    expect(sidebarConversationListKey(tenantID)).toEqual(
      conversationQueryKeys.list(tenantID),
    );
  });

  it("reads tenant-scoped counts from the query cache without firing requests", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const queryClient = newQueryClient();
    queryClient.setQueryData(
      classQueryKeys.list(tenantID, "all"),
      classPages({ ids: ["a", "b"], next: "cursor" }, { ids: ["b", "c"] }),
    );
    queryClient.setQueryData(homeQueryKeys.messageUnread(tenantID, userID), {
      capped: false,
      count: 4,
    });
    queryClient.setQueryData(
      homeQueryKeys.upcoming(tenantID, userID, timezone),
      [{ id: "1" }, { id: "2" }] as unknown as CalendarItem[],
    );
    // Another workspace's cache never leaks in.
    queryClient.setQueryData(
      classQueryKeys.list("tenant-2", "all"),
      classPages({ ids: ["x", "y", "z", "w"] }),
    );

    const { result } = renderCounts(queryClient);

    expect(result.current).toEqual({
      classes: { count: 3, more: false },
      messagesUnread: { count: 4, more: false },
      upcoming: { count: 2, more: false },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("updates when the cache changes and hides zero counts", () => {
    const queryClient = newQueryClient();
    const { result } = renderCounts(queryClient);
    expect(result.current.messagesUnread).toBeNull();

    act(() => {
      queryClient.setQueryData(
        homeQueryKeys.messageUnread(tenantID, userID),
        { capped: true, count: 99 },
        { updatedAt: 1_000 },
      );
    });
    expect(result.current.messagesUnread).toEqual({
      count: 99,
      more: true,
    });

    // Reading in Messages updates its list cache, which is fresher.
    act(() => {
      queryClient.setQueryData(
        sidebarConversationListKey(tenantID),
        conversationPages({ count: 1 }, { count: 0 }),
        { updatedAt: 2_000 },
      );
    });
    expect(result.current.messagesUnread).toEqual({
      count: 1,
      more: false,
    });

    act(() => {
      queryClient.setQueryData(
        sidebarConversationListKey(tenantID),
        conversationPages({ count: 0 }),
        { updatedAt: 3_000 },
      );
      queryClient.setQueryData(
        homeQueryKeys.messageUnread(tenantID, userID),
        { capped: false, count: 0 },
        { updatedAt: 4_000 },
      );
    });
    expect(result.current.messagesUnread).toBeNull();
  });

  it("shows nothing for a concealed or tenantless workspace", () => {
    const queryClient = newQueryClient();
    queryClient.setQueryData(
      classQueryKeys.list(tenantID, "all"),
      classPages({ ids: ["a"] }),
    );

    const { rerender, result } = renderCounts(queryClient, {
      concealed: true,
    });
    expect(result.current.classes).toBeNull();

    rerender({ tenantID: undefined });
    expect(result.current.classes).toBeNull();
  });
});

describe("SidebarToggleIcon", () => {
  it("draws the studio sidebar frame with a detached bar on the panel side", () => {
    const { container, rerender } = render(<SidebarToggleIcon />);
    const icon = container.querySelector("svg")!;
    expect(icon).toHaveAttribute("viewBox", "0 0 24 24");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveAttribute("focusable", "false");
    expect(icon).toHaveAttribute("data-side", "left");
    // Landscape rounded frame; no divider or chevron path besides the bar.
    const frame = icon.querySelector("rect")!;
    expect(Number(frame.getAttribute("width"))).toBeGreaterThan(
      Number(frame.getAttribute("height")),
    );
    expect(frame).toHaveAttribute("rx", "3");
    const paths = icon.querySelectorAll("path");
    expect(paths).toHaveLength(1);
    expect(paths[0]).toHaveAttribute("d", "M7.5 9v6");

    rerender(<SidebarToggleIcon className="extra" side="right" />);
    expect(container.querySelector("svg")).toHaveClass(
      "sidebar-toggle-icon",
      "extra",
    );
    expect(container.querySelector("path")).toHaveAttribute("d", "M16.5 9v6");
  });
});

describe("WorkspaceSwitcher", () => {
  const first = { id: "tenant-1", name: "Trung tâm A" };
  const second = { id: "tenant-2", name: "Trung tâm B" };

  function renderSwitcher(props: Partial<WorkspaceSwitcherProps> = {}) {
    const onSelect = vi.fn();
    const view = renderWithProviders(
      <WorkspaceSwitcher
        activeTenant={first}
        isPending={false}
        onSelect={onSelect}
        options={[first, second]}
        {...props}
      />,
    );
    return { ...view, onSelect };
  }

  function trigger(name = "Trung tâm A") {
    return screen.getByRole("button", {
      name: `Workspace đang hoạt động: ${name}`,
    });
  }

  function openWithPointer(button: HTMLElement) {
    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    return screen.findByRole("menu");
  }

  it("shows TutorHub over a read-only name when only one workspace exists", () => {
    renderSwitcher({ options: [first] });

    expect(
      screen.queryByRole("button", { name: /Workspace đang hoạt động/ }),
    ).toBeNull();
    const switcher = document.querySelector(".workspace-select")!;
    expect(switcher).toHaveClass("app-switcher--static");
    expect(switcher.querySelector("strong")).toHaveTextContent("TutorHub");
    const subtitle = switcher.querySelector("small")!;
    expect(subtitle).toHaveTextContent("Workspace đang hoạt động: Trung tâm A");
    expect(subtitle).toHaveAttribute("title", "Trung tâm A");
    const logo = document.querySelector("img.app-switcher__logo");
    expect(logo).toHaveAttribute("src", "/images/brand/tutorhub-logo-64.png");
    expect(logo).toHaveAttribute("alt", "");
  });

  it("puts TutorHub first and the active workspace second on the trigger", () => {
    renderSwitcher();

    const button = trigger();
    expect(button).toHaveAttribute("aria-haspopup", "menu");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveClass("app-switcher__trigger");
    expect(button.closest(".workspace-select")).toHaveTextContent(
      "Trung tâm A",
    );
    const title = button.querySelector(".app-switcher__text > strong");
    const subtitle = button.querySelector(".app-switcher__text > small");
    // Title first, subtitle second.
    expect(title?.nextElementSibling).toBe(subtitle);
    expect(title).toHaveTextContent("TutorHub");
    expect(subtitle).toHaveTextContent("Trung tâm A");
    expect(subtitle).toHaveAttribute("title", "Trung tâm A");
    expect(button.querySelector(".app-switcher__chevron")).not.toBeNull();
    expect(document.querySelector("select")).toBeNull();
  });

  it("switches from the portalled white popover with the mouse", async () => {
    const { onSelect } = renderSwitcher();

    const button = trigger();
    const menu = await openWithPointer(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button.closest(".workspace-select")).toHaveClass(
      "app-switcher--open",
    );
    expect(menu).toHaveClass("th-menu-content", "app-switcher-menu");
    expect(menu).toHaveAttribute("data-side", "bottom");
    // Pointer: calm grey hover rows, no keyboard focus ring.
    expect(menu).toHaveAttribute("data-input", "pointer");
    // Portalled out of the sidebar, so its overflow never clips the card.
    expect(document.querySelector(".workspace-select")!.contains(menu)).toBe(
      false,
    );
    expect(within(menu).getByText("Không gian làm việc")).toHaveClass(
      "th-menu-label",
    );

    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((row) => row.textContent),
    ).toEqual(["TTrung tâm A", "TTrung tâm B"]);
    const activeRow = within(menu).getByRole("menuitemradio", {
      name: "Trung tâm A",
    });
    const otherRow = within(menu).getByRole("menuitemradio", {
      name: "Trung tâm B",
    });
    expect(activeRow).toHaveAttribute("aria-checked", "true");
    expect(activeRow.querySelector(".app-switcher-menu__check")).not.toBeNull();
    expect(otherRow).toHaveAttribute("aria-checked", "false");
    expect(otherRow.querySelector(".app-switcher-menu__check")).toBeNull();
    expect(otherRow.querySelector(".app-switcher-menu__name")).toHaveAttribute(
      "title",
      "Trung tâm B",
    );

    fireEvent.click(otherRow);
    expect(onSelect).toHaveBeenCalledWith("tenant-2");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("only closes the menu when the active workspace is picked again", async () => {
    const { onSelect } = renderSwitcher();

    const menu = await openWithPointer(trigger());
    fireEvent.click(
      within(menu).getByRole("menuitemradio", { name: "Trung tâm A" }),
    );

    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("works from the keyboard and returns focus to the trigger", async () => {
    const { onSelect } = renderSwitcher();

    const button = trigger();
    act(() => button.focus());
    fireEvent.keyDown(button, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    expect(menu).toHaveAttribute("data-input", "keyboard");
    const active = within(menu).getByRole("menuitemradio", {
      name: "Trung tâm A",
    });
    const other = within(menu).getByRole("menuitemradio", {
      name: "Trung tâm B",
    });
    await waitFor(() => expect(active).toHaveFocus());

    // Radix roving focus moves focus on the next task.
    fireEvent.keyDown(active, { key: "ArrowDown" });
    await waitFor(() => expect(other).toHaveFocus());
    fireEvent.keyDown(other, { key: "Home" });
    await waitFor(() => expect(active).toHaveFocus());
    fireEvent.keyDown(active, { key: "End" });
    await waitFor(() => expect(other).toHaveFocus());
    fireEvent.keyDown(other, { key: "ArrowDown" });
    await waitFor(() => expect(active).toHaveFocus());

    fireEvent.keyDown(active, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(button).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.keyDown(button, { key: "ArrowDown" });
    const reopened = await screen.findByRole("menu");
    const firstRow = within(reopened).getByRole("menuitemradio", {
      name: "Trung tâm A",
    });
    const secondRow = within(reopened).getByRole("menuitemradio", {
      name: "Trung tâm B",
    });
    await waitFor(() => expect(firstRow).toHaveFocus());
    fireEvent.keyDown(firstRow, { key: "ArrowDown" });
    await waitFor(() => expect(secondRow).toHaveFocus());
    fireEvent.keyDown(secondRow, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith("tenant-2");
    await waitFor(() => expect(button).toHaveFocus());
  });

  it("draws a Unicode-safe monogram for every row", async () => {
    const options = [
      { id: "a", name: "  đại học KMA" },
      { id: "b", name: "123 Trường" },
      { id: "c", name: "🎓 Ánh Dương" },
      { id: "d", name: "!!!" },
    ];
    renderSwitcher({ activeTenant: options[0], options });

    // Accessible names collapse the leading spaces.
    const menu = await openWithPointer(trigger("đại học KMA"));
    expect(
      Array.from(menu.querySelectorAll(".app-switcher-menu__monogram")).map(
        (badge) => badge.textContent,
      ),
    ).toEqual(["Đ", "1", "Á", "#"]);
    for (const badge of menu.querySelectorAll(".app-switcher-menu__monogram")) {
      expect(badge).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("locks the trigger while a switch is pending", () => {
    const { onSelect, rerender } = renderSwitcher();

    rerender(
      <I18nProvider>
        <TooltipProvider>
          <MemoryRouter>
            <WorkspaceSwitcher
              activeTenant={first}
              isPending
              onSelect={onSelect}
              options={[first, second]}
            />
          </MemoryRouter>
        </TooltipProvider>
      </I18nProvider>,
    );
    const button = trigger();
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.closest(".workspace-select")).toHaveClass(
      "app-switcher--busy",
    );
    expect(button).toHaveTextContent("Trung tâm A");

    fireEvent.pointerDown(button, { button: 0, ctrlKey: false });
    fireEvent.keyDown(button, { key: "Enter" });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("links to the workspace chooser when no workspace is active", () => {
    renderSwitcher({ activeTenant: null, options: [] });

    const link = screen.getByRole("link", { name: "Chọn hoặc tạo workspace" });
    expect(link).toHaveAttribute("href", "/app/home");
    expect(link.querySelector("strong")).toHaveTextContent("TutorHub");
    expect(link.querySelector("small")).toHaveTextContent(
      "Chọn hoặc tạo workspace",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("gives way to the logo expand button on the icon rail", async () => {
    // The tooltip arrow measures itself; jsdom has no ResizeObserver.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    const onSelect = vi.fn();
    renderSidebar({
      workspaceSwitcher: (
        <WorkspaceSwitcher
          activeTenant={first}
          isPending={false}
          onSelect={onSelect}
          options={[first, second]}
        />
      ),
    });

    expect(
      screen.getByRole("complementary", { name: "Điều hướng chính" }),
    ).toHaveClass("app-sidebar--collapsed");
    expect(
      screen.queryByRole("button", { name: /Workspace đang hoạt động/ }),
    ).toBeNull();
    const expand = screen.getByRole("button", { name: "Mở rộng thanh bên" });
    // The rail shows only the logo, so focus names the action beside it.
    act(() => expand.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Mở rộng thanh bên",
    );

    fireEvent.click(expand);
    const button = trigger();
    fireEvent.keyDown(button, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    expect(menu).toHaveAttribute("data-side", "bottom");
    fireEvent.click(
      within(menu).getByRole("menuitemradio", { name: "Trung tâm B" }),
    );
    expect(onSelect).toHaveBeenCalledWith("tenant-2");
  });
});
