import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "./Menu";

function renderMenu(onSelect = vi.fn()) {
  render(
    <div data-testid="clipping-column" style={{ overflow: "hidden" }}>
      <Menu>
        <MenuTrigger>Tùy chọn</MenuTrigger>
        <MenuContent className="row-menu">
          <MenuItem>Ghim hội thoại</MenuItem>
          <MenuSub>
            <MenuSubTrigger>Tắt thông báo</MenuSubTrigger>
            <MenuSubContent className="mute-menu">
              <MenuItem onSelect={() => onSelect("1h")}>Trong 1 giờ</MenuItem>
              <MenuItem onSelect={() => onSelect("forever")}>
                Cho đến khi được mở lại
              </MenuItem>
            </MenuSubContent>
          </MenuSub>
          <MenuSeparator />
          <MenuItem tone="danger">Xóa hội thoại</MenuItem>
        </MenuContent>
      </Menu>
    </div>,
  );
  return onSelect;
}

describe("Menu", () => {
  it("portals a flyout submenu out of a clipping column (Zalo)", async () => {
    const onSelect = renderMenu();
    const trigger = screen.getByRole("button", { name: "Tùy chọn" });
    act(() => trigger.focus());
    fireEvent.keyDown(trigger, { key: "Enter" });

    const subTrigger = await screen.findByRole("menuitem", {
      name: "Tắt thông báo",
    });
    expect(subTrigger).toHaveAttribute("aria-haspopup", "menu");
    expect(subTrigger.querySelector(".th-menu-item__end-icon")).not.toBeNull();
    act(() => subTrigger.focus());
    fireEvent.keyDown(subTrigger, { key: "ArrowRight" });

    const option = await screen.findByRole("menuitem", {
      name: "Trong 1 giờ",
    });
    const submenu = option.closest('[role="menu"]') as HTMLElement;
    expect(submenu).toHaveClass("th-menu-content", "th-menu-content--sub");
    expect(submenu).toHaveClass("mute-menu");
    // Rendered in a portal: outside the column and outside the parent menu.
    expect(screen.getByTestId("clipping-column").contains(submenu)).toBe(false);
    expect(
      (subTrigger.closest('[role="menu"]') as HTMLElement).contains(submenu),
    ).toBe(false);
    expect(subTrigger).toHaveAttribute("data-state", "open");

    fireEvent.click(option);
    expect(onSelect).toHaveBeenCalledWith("1h");
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
    );
  });

  it("keeps the danger tone and separators", async () => {
    renderMenu();
    const trigger = screen.getByRole("button", { name: "Tùy chọn" });
    act(() => trigger.focus());
    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(
      await screen.findByRole("menuitem", { name: "Xóa hội thoại" }),
    ).toHaveClass("th-menu-item--danger");
    expect(screen.getByRole("separator")).toHaveClass("th-menu-separator");
  });
});
