import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import {
  ChatMessageMoreMenu,
  type ChatMessageMenuActions,
} from "./ChatMessageMoreMenu";

function renderMenu(overrides: Partial<ChatMessageMenuActions> = {}) {
  const actions: ChatMessageMenuActions = {
    onCopy: vi.fn(),
    onDetails: vi.fn(),
    onHide: vi.fn(),
    onSelectMany: vi.fn(),
    onToggleStar: vi.fn(),
    ...overrides,
  };
  render(
    <I18nProvider initialLanguage="vi">
      <ChatMessageMoreMenu actions={actions} pinned={false} starred={false} />
    </I18nProvider>,
  );
  return actions;
}

async function openMenu() {
  const trigger = screen.getByRole("button", { name: "Thêm" });
  act(() => trigger.focus());
  fireEvent.keyDown(trigger, { key: "Enter" });
  return screen.findByRole("menu");
}

describe("ChatMessageMoreMenu — ✨ Hỏi Lavie AI (LAVIE-02B)", () => {
  afterEach(cleanup);

  it("puts Hỏi Lavie AI first, with the Sparkles icon, when offered", async () => {
    const onAskLavie = vi.fn();
    renderMenu({ onAskLavie });
    const menu = await openMenu();
    const [first] = within(menu).getAllByRole("menuitem");
    expect(first).toHaveTextContent("Hỏi Lavie AI");
    expect(first?.querySelector("svg.lucide-sparkles")).not.toBeNull();

    fireEvent.click(first as HTMLElement);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(onAskLavie).toHaveBeenCalledTimes(1);
  });

  it("leaves it out when the message or tenant does not allow it", async () => {
    renderMenu();
    const menu = await openMenu();
    expect(
      within(menu).queryByRole("menuitem", { name: "Hỏi Lavie AI" }),
    ).toBeNull();
    expect(within(menu).getAllByRole("menuitem")[0]).toHaveTextContent(
      "Copy tin nhắn",
    );
  });
});
