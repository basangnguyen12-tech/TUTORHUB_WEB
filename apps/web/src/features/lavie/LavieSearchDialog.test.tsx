import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { LavieClass, LavieThread } from "@tutorhub/api-client";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import {
  LavieSearchDialog,
  type LavieSearchDialogProps,
} from "./LavieSearchDialog";

/** LAVIE-SEARCH-01: the search panel against a fixture thread list. */
const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const now = new Date().toISOString();

function thread(id: string, overrides: Partial<LavieThread> = {}): LavieThread {
  return {
    id,
    title: `Cuộc trò chuyện ${id}`,
    title_source: "auto",
    default_mode: "solve",
    pinned_at: null,
    current_leaf_message_id: null,
    last_message_at: now,
    created_at: now,
    updated_at: now,
    version: 1,
    ...overrides,
  };
}

const quadratic = thread("t-quadratic", {
  title: "Phương trình bậc hai",
  pinned_at: now,
});
const physics = thread("t-physics", {
  title: "Động lực học",
  class_id: "c-physics",
  class_code: "LY10",
  class_title: "Vật lý 10",
});

const classes: LavieClass[] = [
  {
    class_code: "KTMT",
    class_id: "c-arch",
    class_title: "Kiến trúc máy tính",
    role: "student",
    policy: {
      allow_full_solutions: true,
      exam_lock_mode: "off",
      exam_lock_until: null,
      version: 1,
    },
  },
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function problem(status: number) {
  return json(
    { code: "error", status, title: "Error", type: "about:blank" },
    status,
  );
}

type ThreadsHandler = (query: string | null) => Response;

function setup(
  options: {
    threads?: ThreadsHandler;
    props?: Partial<LavieSearchDialogProps>;
  } = {},
) {
  const queries: (string | null)[] = [];
  const handler: ThreadsHandler =
    options.threads ??
    ((query) =>
      json({
        items: [quadratic, physics].filter(
          (item) => !query || item.title.toLowerCase().includes(query),
        ),
        next_cursor: null,
      }));
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/lavie/threads")) {
      queries.push(url.searchParams.get("q"));
      return handler(url.searchParams.get("q"));
    }
    return problem(404);
  });
  vi.stubGlobal("fetch", fetchMock);
  const onOpenChange = vi.fn();
  const onOpenThread = vi.fn();
  const onOpenClass = vi.fn();
  const onAction = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  function Harness() {
    const [open, setOpen] = useState(true);
    return (
      <>
        <button onClick={() => setOpen(true)} type="button">
          Mở tìm kiếm
        </button>
        <LavieSearchDialog
          activeThreadID={physics.id}
          classes={classes}
          dueCount={3}
          memoryEnabled
          onAction={onAction}
          onOpenChange={(next) => {
            onOpenChange(next);
            setOpen(next);
          }}
          onOpenClass={onOpenClass}
          onOpenThread={onOpenThread}
          open={open}
          returnFocus={null}
          tenantID={tenantID}
          {...options.props}
        />
      </>
    );
  }

  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="vi">
        <Harness />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return {
    fetchMock,
    onAction,
    onOpenChange,
    onOpenClass,
    onOpenThread,
    queries,
  };
}

function field() {
  return screen.getByRole("combobox", {
    name: "Tìm cuộc trò chuyện, lớp học, thao tác",
  });
}

function activeOption() {
  const id = field().getAttribute("aria-activedescendant");
  return id ? document.getElementById(id) : null;
}

describe("LavieSearchDialog", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("lists recents, classes and actions, and opens the active row with Enter", async () => {
    const { onOpenChange, onOpenThread } = setup();
    const dialog = screen.getByRole("dialog", { name: "Tìm kiếm trong Lavie" });
    await waitFor(() => expect(field()).toHaveFocus());
    const listbox = await within(dialog).findByRole("listbox");
    expect(
      within(listbox)
        .getAllByRole("group")
        .map((group) => group.getAttribute("aria-labelledby"))
        .map((id) => (id ? document.getElementById(id)?.textContent : null)),
    ).toEqual(["Gần đây", "Lớp học", "Thao tác"]);
    await within(listbox).findByRole("option", {
      name: /Phương trình bậc hai/,
    });
    // The open chat, its class and the notebook's due count are named.
    const physicsRow = within(listbox).getByRole("option", {
      name: /Động lực học/,
    });
    expect(physicsRow).toHaveTextContent("Đang mở");
    expect(physicsRow).toHaveTextContent("LY10");
    expect(
      within(listbox).getByRole("option", { name: /Sổ lỗi sai/ }),
    ).toHaveTextContent("3 mục cần ôn hôm nay");

    expect(field()).toHaveAttribute("aria-expanded", "true");
    expect(activeOption()).toHaveTextContent("Phương trình bậc hai");
    expect(activeOption()).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    expect(activeOption()).toHaveTextContent("Động lực học");
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    fireEvent.keyDown(field(), { key: "ArrowUp" });
    // Wraps around to the last action.
    expect(activeOption()).toHaveTextContent("Bộ nhớ học tập");
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    fireEvent.keyDown(field(), { key: "ArrowDown" });
    fireEvent.keyDown(field(), { key: "Enter" });
    expect(onOpenThread).toHaveBeenCalledWith(
      expect.objectContaining({ id: physics.id }),
    );
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("searches titles on the server and bolds the match", async () => {
    const { queries } = setup();
    await screen.findByRole("option", { name: /Phương trình bậc hai/ });
    fireEvent.change(field(), { target: { value: "bậc" } });
    await waitFor(() => expect(queries).toContain("bậc"));
    const listbox = screen.getByRole("listbox");
    await waitFor(() =>
      expect(
        within(listbox).queryByRole("option", { name: /Động lực học/ }),
      ).toBeNull(),
    );
    const row = within(listbox).getByRole("option", {
      name: /Phương trình bậc hai/,
    });
    expect(row.querySelector("mark")).toHaveTextContent("bậc");
    expect(
      within(listbox)
        .getAllByRole("group")
        .map((group) => group.getAttribute("aria-labelledby"))
        .map((id) => (id ? document.getElementById(id)?.textContent : null)),
    ).toEqual(["Cuộc trò chuyện"]);
    expect(screen.getByRole("status")).toHaveTextContent("1 kết quả");
  });

  it("matches classes and actions without marks", async () => {
    const { onAction, onOpenClass } = setup();
    fireEvent.change(field(), { target: { value: "kien truc" } });
    const classRow = await screen.findByRole("option", {
      name: /Kiến trúc máy tính/,
    });
    await waitFor(() =>
      expect(classRow.querySelector("mark")).toHaveTextContent("Kiến trúc"),
    );
    fireEvent.click(classRow);
    expect(onOpenClass).toHaveBeenCalledWith(classes[0]);
    expect(onAction).not.toHaveBeenCalled();
  });

  it("opens an action from the list", async () => {
    const { onAction } = setup();
    fireEvent.change(field(), { target: { value: "so loi" } });
    fireEvent.click(await screen.findByRole("option", { name: /Sổ lỗi sai/ }));
    expect(onAction).toHaveBeenCalledWith("notebook");
  });

  it("clears the term with Esc first, then closes", async () => {
    const { onOpenChange } = setup();
    fireEvent.change(field(), { target: { value: "bậc" } });
    expect(
      screen.getByRole("button", { name: "Xóa tìm kiếm" }),
    ).toHaveTextContent("Xóa");
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(field()).toHaveValue("");
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.keyDown(field(), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("keeps the last term, selected, when it opens again", async () => {
    setup();
    fireEvent.change(field(), { target: { value: "bậc" } });
    fireEvent.click(screen.getByRole("button", { name: "Đóng tìm kiếm" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Mở tìm kiếm" }));
    const input = await screen.findByRole("combobox");
    expect(input).toHaveValue("bậc");
    await waitFor(() => expect(input).toHaveFocus());
    expect((input as HTMLInputElement).selectionStart).toBe(0);
    expect((input as HTMLInputElement).selectionEnd).toBe(3);
  });

  it("says when nothing matches", async () => {
    setup();
    fireEvent.change(field(), { target: { value: "zzz" } });
    expect(
      await screen.findByText("Không tìm thấy kết quả cho “zzz”", {
        selector: ".lavie-search__empty-title",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(field()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Không tìm thấy kết quả cho “zzz”",
    );
  });

  it("shows a retry when the chats fail and keeps classes and actions", async () => {
    let fail = true;
    setup({
      threads: () =>
        fail ? problem(500) : json({ items: [quadratic], next_cursor: null }),
    });
    // A server error is retried once (after a second) before it shows.
    expect(
      await screen.findByText(
        "Không tải được cuộc trò chuyện.",
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: /Kiến trúc máy tính/ }),
    ).toBeInTheDocument();
    fail = false;
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(
      await screen.findByRole("option", { name: /Phương trình bậc hai/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Không tải được cuộc trò chuyện.")).toBeNull();
  });

  it("says when the history is not available to the user", async () => {
    setup({ threads: () => problem(403) });
    expect(
      await screen.findByText(
        "Bạn không có quyền xem lịch sử Lavie trong không gian này.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
  });

  it("filters by type and opens every chat from See all", async () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      thread(`t${index}`, { title: `Bài ${index + 1}` }),
    );
    setup({ threads: () => json({ items: many, next_cursor: null }) });
    const seeAll = await screen.findByRole("option", {
      name: "Xem tất cả cuộc trò chuyện",
    });
    expect(
      screen
        .getAllByRole("option")
        .filter((option) => option.textContent?.startsWith("Bài")),
    ).toHaveLength(6);
    fireEvent.click(seeAll);
    const chatsTab = screen.getByRole("tab", { name: "Cuộc trò chuyện" });
    expect(chatsTab).toHaveAttribute("aria-selected", "true");
    expect(field()).toHaveFocus();
    expect(screen.getAllByRole("option")).toHaveLength(8);
    expect(screen.queryByRole("option", { name: /Kiến trúc/ })).toBeNull();

    // Arrow keys move between the filters, which keep a single tab stop.
    fireEvent.keyDown(chatsTab, { key: "ArrowRight" });
    const classesTab = screen.getByRole("tab", { name: "Lớp học" });
    expect(classesTab).toHaveAttribute("aria-selected", "true");
    expect(classesTab).toHaveFocus();
    expect(classesTab).toHaveAttribute("tabindex", "0");
    expect(chatsTab).toHaveAttribute("tabindex", "-1");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    fireEvent.keyDown(classesTab, { key: "Home" });
    expect(screen.getByRole("tab", { name: "Tất cả" })).toHaveFocus();
  });

  it("hides the Classes filter for a user without classes", async () => {
    setup({ props: { classes: [] } });
    await screen.findByRole("option", { name: /Phương trình bậc hai/ });
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Tất cả",
      "Cuộc trò chuyện",
    ]);
  });
});
