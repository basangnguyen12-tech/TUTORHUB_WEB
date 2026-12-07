import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import {
  ChatBoardPanel,
  type ChatBoardPinEntry,
  type ChatBoardPollEntry,
  type ChatBoardSource,
  type ChatBoardStarEntry,
} from "./ChatBoardPanel";

// MSG-SYNC-03 (ADR-0048 v2 §4, research §5.2): shared vs. private regions.
// MSG-SYNC-04 (ADR-0048 v2 §5): "My stars" is a paged server source too.

const star: ChatBoardStarEntry = {
  authorName: "Trần Minh Anh",
  createdAt: "2026-11-28T08:00:00Z",
  excerpt: "Công thức nghiệm",
  messageID: "m-star",
  poll: null,
};

const pin: ChatBoardPinEntry = {
  authorName: "Cô Mai",
  createdAt: "2026-11-29T08:00:00Z",
  excerpt: "Nộp bài trước thứ Sáu",
  messageID: "m-pin",
  pinnedByName: "Cô Mai",
  sequence: 4,
};

const poll: ChatBoardPollEntry = {
  card: <div role="group" aria-label="Poll: Đi đâu?" />,
  createdAt: "2026-11-29T09:00:00Z",
  messageID: "m-poll",
  sequence: 7,
};

function source<Entry>(
  entries: readonly Entry[],
  overrides: Partial<ChatBoardSource<Entry>> = {},
): ChatBoardSource<Entry> {
  return {
    entries,
    forbidden: false,
    onRetry: vi.fn(),
    status: "success",
    ...overrides,
  };
}

function renderBoard(
  props: Partial<ComponentProps<typeof ChatBoardPanel>> = {},
  language: "en" | "vi" = "en",
) {
  const all: ComponentProps<typeof ChatBoardPanel> = {
    avatar: () => <span aria-hidden="true">•</span>,
    formatTime: (value) => value.slice(0, 10),
    onOpenChange: vi.fn(),
    onUnstar: vi.fn(),
    onViewOriginal: vi.fn(),
    open: true,
    pins: source([pin]),
    polls: source([poll]),
    starred: source([star]),
    ...props,
  };
  render(
    <I18nProvider initialLanguage={language}>
      <ChatBoardPanel {...all} />
    </I18nProvider>,
  );
  return { board: screen.getByRole("dialog"), props: all };
}

describe("ChatBoardPanel (MSG-SYNC-03)", () => {
  afterEach(cleanup);

  it("opens beside the conversation without dimming it", async () => {
    const elsewhere = document.createElement("button");
    const toolbarToggle = document.createElement("button");
    toolbarToggle.setAttribute("data-chat-board-toggle", "");
    document.body.append(elsewhere, toolbarToggle);
    const { board, props } = renderBoard();

    // Non-modal: no scrim over the page and not announced as modal.
    expect(document.querySelector(".th-dialog-overlay")).toBeNull();
    expect(board).not.toHaveAttribute("aria-modal", "true");

    // Radix listens for outside presses from the next tick on, and settles a
    // primary-button press on its click.
    await new Promise((resolve) => setTimeout(resolve, 0));
    // The toolbar's Board button toggles the panel itself.
    fireEvent.pointerDown(toolbarToggle, { button: 0 });
    fireEvent.click(toolbarToggle);
    expect(props.onOpenChange).not.toHaveBeenCalled();
    // A press anywhere else closes it.
    fireEvent.pointerDown(elsewhere, { button: 0 });
    fireEvent.click(elsewhere);
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
    elsewhere.remove();
    toolbarToggle.remove();
  });

  it("separates the shared board from the viewer's own stars", () => {
    const onUnpin = vi.fn();
    const onCreatePoll = vi.fn();
    const { board, props } = renderBoard({ onCreatePoll, onUnpin });
    const shared = within(board).getByRole("region", { name: "Shared board" });
    const mine = within(board).getByRole("region", { name: "My stars" });
    expect(shared).toHaveTextContent("Everyone in the chat sees this");
    expect(mine).toHaveTextContent("Only you see this");
    expect(
      within(shared)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["All", "Pinned 1", "Polls 1"]);
    // "All" holds only shared things, newest first: the poll, then the pin.
    const all = within(shared).getByRole("tabpanel", { name: "All" });
    const cards = within(all).getAllByRole("listitem");
    expect(
      within(cards[0]!).getByRole("group", { name: "Poll: Đi đâu?" }),
    ).toBeInTheDocument();
    expect(cards[1]).toHaveTextContent("Pinned by Cô Mai");
    expect(within(all).queryByText("Công thức nghiệm")).toBeNull();
    fireEvent.click(within(cards[1]!).getByRole("button", { name: "Unpin" }));
    expect(onUnpin).toHaveBeenCalledWith("m-pin");

    expect(within(mine).getByRole("article")).toHaveTextContent(
      "Công thức nghiệm",
    );
    // MSG-SYNC-04: stars are server-synced, so no device-only note remains.
    expect(mine).not.toHaveTextContent(/this device/i);
    fireEvent.click(within(mine).getByRole("button", { name: "Unstar" }));
    expect(props.onUnstar).toHaveBeenCalledWith("m-star");
    const toggle = within(mine).getByRole("button", {
      name: "My stars, 1 message(s)",
    });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(mine).queryByRole("article")).toBeNull();

    fireEvent.click(within(board).getByRole("button", { name: "Create poll" }));
    expect(onCreatePoll).toHaveBeenCalled();
  });

  it("drops Polls and Create poll in a direct chat, and Unpin without the right", () => {
    const { board } = renderBoard({ onCreatePoll: vi.fn(), polls: null });
    const shared = within(board).getByRole("region", { name: "Shared board" });
    expect(
      within(shared)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["All", "Pinned 1"]);
    expect(
      within(board).queryByRole("button", { name: "Create poll" }),
    ).toBeNull();
    expect(within(board).queryByRole("button", { name: "Unpin" })).toBeNull();
  });

  it("shows loading, empty and error + Try again for the shared lists", () => {
    const retry = vi.fn();
    renderBoard({
      pins: source<ChatBoardPinEntry>([], { status: "pending" }),
      polls: source<ChatBoardPollEntry>([], {
        onRetry: retry,
        status: "error",
      }),
    });
    const shared = screen.getByRole("region", { name: "Shared board" });
    const all = within(shared).getByRole("tabpanel", { name: "All" });
    expect(within(all).getByRole("status")).toHaveTextContent("Loading…");
    const alert = within(all).getByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load the shared board.");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
    cleanup();

    renderBoard({ pins: source([]), polls: source([]) }, "vi");
    const empty = screen.getByRole("region", { name: "Bảng tin chung" });
    expect(empty).toHaveTextContent("Chưa có tin ghim hay bình chọn nào.");
    expect(
      screen.getByRole("region", { name: "Đánh dấu của tôi" }),
    ).toHaveTextContent("Chỉ mình bạn thấy");
  });

  it("pages My stars from the server with loading, empty, error and Show more (MSG-SYNC-04)", () => {
    renderBoard({
      starred: source<ChatBoardStarEntry>([], { status: "pending" }),
    });
    expect(
      within(screen.getByRole("region", { name: "My stars" })).getByRole(
        "status",
      ),
    ).toHaveTextContent("Loading…");
    cleanup();

    const retry = vi.fn();
    renderBoard({
      starred: source<ChatBoardStarEntry>([], {
        onRetry: retry,
        status: "error",
      }),
    });
    const alert = within(
      screen.getByRole("region", { name: "My stars" }),
    ).getByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load your starred messages.");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
    cleanup();

    renderBoard({
      starred: source<ChatBoardStarEntry>([], {
        forbidden: true,
        status: "error",
      }),
    });
    const denied = within(
      screen.getByRole("region", { name: "My stars" }),
    ).getByRole("alert");
    expect(denied).toHaveTextContent(
      "You no longer have access to this part of the conversation.",
    );
    expect(within(denied).queryByRole("button")).toBeNull();
    cleanup();

    const more = vi.fn();
    renderBoard({
      starred: source([star], { hasMore: true, onLoadMore: more }),
    });
    const mine = screen.getByRole("region", { name: "My stars" });
    fireEvent.click(
      within(mine).getByRole("button", { name: "Show more starred messages" }),
    );
    expect(more).toHaveBeenCalled();
    cleanup();

    renderBoard({ starred: source<ChatBoardStarEntry>([]) }, "vi");
    const empty = screen.getByRole("region", { name: "Đánh dấu của tôi" });
    expect(empty).toHaveTextContent("Chưa có tin nhắn nào được đánh dấu.");
    expect(empty).not.toHaveTextContent("Chỉ lưu trên thiết bị này");
    expect(empty).not.toHaveTextContent("trên thiết bị này");
  });

  it("offers class moderators the students-may-pin switch (MSG-SYNC-05B)", () => {
    const onChange = vi.fn();
    renderBoard({
      memberPinSetting: {
        allowed: false,
        error: null,
        onChange,
        pending: false,
      },
    });
    const shared = screen.getByRole("region", { name: "Shared board" });
    const toggle = within(shared).getByRole("switch", {
      name: "Allow students to pin messages",
    });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(
      "Members who can post in the class can pin and unpin",
    );
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(true);
    cleanup();

    // Saving: the new value shows, a second press is ignored, focus stays.
    const busy = vi.fn();
    renderBoard({
      memberPinSetting: {
        allowed: true,
        error: "Could not update who can pin. Try again.",
        onChange: busy,
        pending: true,
      },
    });
    const saving = screen.getByRole("switch", {
      name: "Allow students to pin messages",
    });
    expect(saving).toBeChecked();
    expect(saving).toHaveAttribute("aria-disabled", "true");
    saving.focus();
    fireEvent.click(saving);
    expect(busy).not.toHaveBeenCalled();
    expect(saving).toHaveFocus();
    expect(
      within(screen.getByRole("region", { name: "Shared board" })).getByRole(
        "alert",
      ),
    ).toHaveTextContent("Could not update who can pin. Try again.");
    cleanup();

    // Everyone else never sees it.
    renderBoard({}, "vi");
    expect(
      screen.queryByRole("switch", { name: "Cho phép học sinh ghim tin nhắn" }),
    ).toBeNull();
  });

  it("says when the viewer lost access instead of offering Try again", () => {
    renderBoard({
      pins: source<ChatBoardPinEntry>([], { forbidden: true, status: "error" }),
    });
    const alert = within(
      screen.getByRole("region", { name: "Shared board" }),
    ).getByRole("alert");
    expect(alert).toHaveTextContent(
      "You no longer have access to this part of the conversation.",
    );
    expect(within(alert).queryByRole("button")).toBeNull();
  });
});
