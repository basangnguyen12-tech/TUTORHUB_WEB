import { TooltipProvider } from "@tutorhub/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../app/i18n";
import { getVisibleNavigationItems, type NavigationItem } from "../app/routes";
import {
  AppSidebar,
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

function renderWithProviders(ui: ReactElement, path = "/app/home") {
  return render(
    <I18nProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </TooltipProvider>
    </I18nProvider>,
  );
}

function renderSidebar(
  props: Partial<AppSidebarProps> = {},
  path = "/app/home",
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
  );
  return { ...view, onClose };
}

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
    expect(within(navigation).getAllByRole("link")).toHaveLength(6);
    const learning = within(navigation).getByRole("group", {
      name: "Học tập",
    });
    expect(
      within(learning)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Lớp học", "Tin nhắn", "Lịch"]);
    expect(
      within(navigation).getByRole("group", { name: "Quản lý" }),
    ).toBeInTheDocument();
    expect(
      within(navigation).getByRole("link", { name: "Lớp học" }),
    ).toHaveAttribute("aria-current", "page");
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
    // NAV-SIDEBAR-SAAS-02: the Claude glyph, never lucide's panel icons.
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

  it("links the identity footer to account settings", () => {
    renderSidebar();

    const footer = screen.getByRole("link", { name: /Nguyễn Văn An/ });
    expect(footer).toHaveAttribute("href", "/app/settings");
    expect(footer).toHaveAttribute("title", "Thiết lập tài khoản");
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
      footer.closest(".app-sidebar__bottom")!.querySelector("button"),
    ).toBeNull();
  });

  it("shows the connection state as a dot on the avatar and in the name", () => {
    const { rerender } = renderSidebar();

    const footer = screen.getByRole("link", { name: /Nguyễn Văn An/ });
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
      screen
        .getByRole("link", { name: /Nguyễn Văn An/ })
        .querySelector(".app-sidebar__status"),
    ).toHaveAttribute("data-online", "false");
    expect(
      screen.getByRole("link", { name: /Nguyễn Văn An/ }),
    ).toHaveAccessibleName(/Ngoại tuyến/);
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

    const footer = screen.getByRole("link", { name: /Nguyễn Văn An/ });
    expect(footer).not.toHaveAttribute("title");
    act(() => footer.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Nguyễn Văn An · Đang hoạt động",
    );
  });
});

describe("SidebarToggleIcon", () => {
  it("draws the Claude frame with a detached bar on the panel side", () => {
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
