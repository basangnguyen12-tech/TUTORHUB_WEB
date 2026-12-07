import {
  QueryClient,
  QueryClientProvider,
  type InfiniteData,
} from "@tanstack/react-query";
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
  Message,
  MessageAttachment,
  MessagePage,
} from "@tutorhub/api-client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConversationMuteDuration } from "../app/conversationPreferences";
import { conversationQueryKeys } from "../app/conversations";
import { I18nProvider } from "../app/i18n";
import {
  ConversationInfoPanel,
  type ConversationInfoPanelProps,
} from "./ConversationInfoPanel";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const teacherID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const studentID = "53f0dac5-6c10-46ff-bcb8-da03d07bc142";
const classID = "6f430f0e-061c-43b7-9f46-5aba222c4a7a";

const directConversation: Conversation = {
  id: conversationID,
  kind: "direct",
  title: "TutorHub Student",
  participants: [
    { user_id: teacherID, display_name: "TutorHub Teacher" },
    { user_id: studentID, display_name: "TutorHub Student" },
  ],
  viewer_access: { can_post_messages: true },
  unread_count: 0,
  unread_count_capped: false,
  created_at: "2026-08-03T09:00:00Z",
  updated_at: "2026-08-03T09:03:00Z",
};

const classConversation: Conversation = {
  ...directConversation,
  kind: "class",
  title: "Kiến trúc máy tính",
  class_id: classID,
  class_status: "active",
  participants: [],
};

function attachment(
  id: string,
  kind: MessageAttachment["kind"],
  name: string,
): MessageAttachment {
  return {
    id,
    conversation_id: conversationID,
    kind,
    display_name: name,
    media_type: kind === "image" ? "image/png" : "application/pdf",
    size_bytes: 4096,
    created_at: "2026-11-03T09:00:00Z",
  };
}

function message(
  sequence: number,
  content: string,
  attachments: MessageAttachment[] = [],
  own = false,
): Message {
  const timestamp = `2026-11-0${Math.min(sequence, 9)}T09:00:00Z`;
  return {
    id: `10000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    conversation_id: conversationID,
    client_message_id: `20000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    sequence,
    author: {
      user_id: own ? teacherID : studentID,
      display_name: own ? "TutorHub Teacher" : "TutorHub Student",
    },
    version: 1,
    created_at: timestamp,
    updated_at: timestamp,
    state: "active",
    content,
    attachments,
  };
}

function page(items: Message[], nextCursor?: string): MessagePage {
  return {
    items,
    next_cursor: nextCursor,
    read_state: null,
    unread_count: 0,
    unread_count_capped: false,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

const photoA = attachment(
  "30000000-0000-4000-8000-00000000000a",
  "image",
  "graph.png",
);
const photoB = attachment(
  "30000000-0000-4000-8000-00000000000b",
  "image",
  "board.png",
);
const sheet = attachment(
  "30000000-0000-4000-8000-00000000000c",
  "file",
  "worksheet.pdf",
);

const sharedMessages = [
  message(3, "Đề cương https://lms.example.edu/de-cuong", [photoA, sheet]),
  message(2, "", [photoB], true),
  message(1, "Chào thầy"),
];

type Callbacks = Pick<
  ConversationInfoPanelProps,
  | "onClose"
  | "onDeleteHistory"
  | "onMute"
  | "onSearch"
  | "onShowMessage"
  | "onTogglePin"
  | "onUnmute"
>;

function callbacks() {
  return {
    onClose: vi.fn<() => void>(),
    onDeleteHistory: vi.fn<() => void>(),
    onMute: vi.fn<(duration: ConversationMuteDuration) => void>(),
    onSearch: vi.fn<() => void>(),
    onShowMessage: vi.fn<(messageID: string) => void>(),
    onTogglePin: vi.fn<() => void>(),
    onUnmute: vi.fn<() => void>(),
  } satisfies Callbacks;
}

function renderPanel(
  options: {
    conversation?: Conversation;
    fetchMock?: ReturnType<typeof vi.fn>;
    muted?: boolean;
    pages?: MessagePage[];
    pinned?: boolean;
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });
  if (options.pages) {
    queryClient.setQueryData<InfiniteData<MessagePage, string | undefined>>(
      conversationQueryKeys.messages(tenantID, conversationID),
      {
        pages: options.pages,
        pageParams: options.pages.map((_, index) =>
          index === 0 ? undefined : `cursor-${index}`,
        ),
      },
    );
  }
  const fetchMock =
    options.fetchMock ??
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/content")) {
        return new Response(new Blob(["png"]), {
          headers: { "Content-Type": "image/png" },
        });
      }
      return jsonResponse(page([]));
    });
  vi.stubGlobal("fetch", fetchMock);
  const handlers = callbacks();
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="en">
        <MemoryRouter>
          <ConversationInfoPanel
            actorID={teacherID}
            conversation={options.conversation ?? directConversation}
            id="conversation-info-panel"
            muted={options.muted ?? false}
            pinned={options.pinned ?? false}
            tenantID={tenantID}
            {...handlers}
          />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { fetchMock, handlers, queryClient };
}

describe("ConversationInfoPanel", () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    let next = 0;
    URL.createObjectURL = vi.fn(() => `blob:preview-${(next += 1)}`);
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    cleanup();
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the hero, quick actions and only real conversation details", async () => {
    const { handlers } = renderPanel({ pages: [page(sharedMessages)] });

    const panel = screen.getByRole("complementary", {
      name: "Conversation info",
    });
    expect(
      within(panel).getByRole("heading", { name: "TutorHub Student" }),
    ).toBeInTheDocument();
    expect(within(panel).getByText("Direct chat")).toBeInTheDocument();
    // No presence projection: no dot.
    expect(panel.querySelector(".conversation-info__presence-dot")).toBeNull();
    const details = within(panel).getByRole("region", {
      name: "Conversation details",
    });
    // MSG-UX-POLISH-01: the header already names a direct chat's members
    // and posting is the normal case, so neither gets a row.
    expect(within(details).queryByText("TutorHub Student")).toBeNull();
    expect(within(details).queryByText("TutorHub Teacher")).toBeNull();
    expect(within(details).getByText("Conversation started")).toBeVisible();
    expect(within(details).queryByText("Your access")).toBeNull();
    expect(within(details).queryByText("Can send messages")).toBeNull();
    // Every row icon is neutral; only Delete is red.
    expect(
      [...details.querySelectorAll(".conversation-info__row-icon")].map(
        (icon) => icon.getAttribute("data-tone"),
      ),
    ).toEqual(["neutral"]);

    // Profile → quick actions → shared media → details → delete, last.
    const actions = within(panel).getByRole("group", { name: "Quick actions" });
    const sharedContent = within(panel).getByRole("region", {
      name: "Shared content",
    });
    const deleteRow = within(panel).getByRole("button", {
      name: /Delete conversation/,
    });
    const order = [actions, sharedContent, details, deleteRow];
    order.slice(1).forEach((node, index) => {
      expect(
        order[index]!.compareDocumentPosition(node) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    // Search lives in ⋮, not in the quick actions.
    expect(
      within(actions).queryByRole("button", { name: "Search" }),
    ).toBeNull();
    fireEvent.click(within(actions).getByRole("button", { name: "Pin" }));
    expect(handlers.onTogglePin).toHaveBeenCalledTimes(1);
    const more = within(panel).getByRole("button", {
      name: "Conversation options",
    });
    act(() => more.focus());
    fireEvent.keyDown(more, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Search in conversation" }),
    );
    await waitFor(() => expect(handlers.onSearch).toHaveBeenCalledTimes(1));
    fireEvent.click(deleteRow);
    expect(handlers.onDeleteHistory).toHaveBeenCalledTimes(1);
  });

  it("links a class conversation to its class page tabs", () => {
    renderPanel({ conversation: classConversation, pages: [page([])] });

    expect(screen.getByText("Class group · Active")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Session schedule/ }),
    ).toHaveAttribute("href", `/app/classrooms/${classID}?tab=sessions`);
    expect(
      screen.getByRole("link", { name: /Class materials/ }),
    ).toHaveAttribute("href", `/app/classrooms/${classID}?tab=materials`);
    expect(screen.getByRole("link", { name: /Class members/ })).toHaveAttribute(
      "href",
      `/app/classrooms/${classID}?tab=members`,
    );
    expect(screen.getByRole("link", { name: "Class" })).toHaveAttribute(
      "href",
      `/app/classrooms/${classID}`,
    );
  });

  it("mutes through the duration menu and unmutes from the pressed tile", async () => {
    const first = renderPanel({ pages: [page([])] });
    const muteTile = screen.getByRole("button", { name: "Mute" });
    act(() => muteTile.focus());
    fireEvent.keyDown(muteTile, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "For 1 hour" }));
    await waitFor(() =>
      expect(first.handlers.onMute).toHaveBeenCalledWith("1h"),
    );
    cleanup();

    const second = renderPanel({ muted: true, pages: [page([])] });
    fireEvent.click(screen.getByRole("button", { name: "Unmute" }));
    expect(second.handlers.onUnmute).toHaveBeenCalledTimes(1);
  });

  it("lists photos by month, then files and links with keyboard tabs", async () => {
    const { handlers } = renderPanel({ pages: [page(sharedMessages)] });

    const tablist = screen.getByRole("tablist", { name: "Shared content" });
    const photosTab = within(tablist).getByRole("tab", { name: /Photos/ });
    expect(photosTab).toHaveAttribute("aria-selected", "true");
    expect(photosTab).toHaveTextContent("2");
    expect(
      screen.getByRole("heading", { name: "November 2026" }),
    ).toBeVisible();
    const thumbs = screen.getAllByRole("button", { name: /^Open photo/ });
    expect(thumbs.map((thumb) => thumb.getAttribute("aria-label"))).toEqual([
      "Open photo graph.png",
      "Open photo board.png",
    ]);
    // Thumbnails load through the authenticated content endpoint.
    await waitFor(() =>
      expect(
        document.querySelectorAll(".conversation-info__thumb img"),
      ).toHaveLength(2),
    );

    act(() => photosTab.focus());
    fireEvent.keyDown(photosTab, { key: "ArrowRight" });
    const filesTab = within(tablist).getByRole("tab", { name: /Files/ });
    expect(filesTab).toHaveAttribute("aria-selected", "true");
    expect(filesTab).toHaveFocus();
    const tabpanel = screen.getByRole("tabpanel");
    expect(within(tabpanel).getByText("worksheet.pdf")).toBeVisible();
    fireEvent.click(
      within(tabpanel).getByRole("button", {
        name: "Show worksheet.pdf in the chat",
      }),
    );
    expect(handlers.onShowMessage).toHaveBeenCalledWith(sharedMessages[0]?.id);

    fireEvent.keyDown(filesTab, { key: "End" });
    const linksPanel = screen.getByRole("tabpanel");
    const link = within(linksPanel).getByRole("link", {
      name: /lms\.example\.edu\/de-cuong/,
    });
    expect(link).toHaveAttribute("href", "https://lms.example.edu/de-cuong");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(within(linksPanel).getByText(/TutorHub Student ·/)).toBeVisible();
  });

  it("downloads a file through the content endpoint", async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const { fetchMock } = renderPanel({ pages: [page(sharedMessages)] });
    fireEvent.click(screen.getByRole("tab", { name: /Files/ }));
    fireEvent.click(
      screen.getByRole("button", { name: "Download worksheet.pdf" }),
    );
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const requested = fetchMock.mock.calls.map(
      ([request]) => new URL((request as Request).url).pathname,
    );
    expect(requested).toContain(
      `/api/v1/conversations/${conversationID}/attachments/${sheet.id}/content`,
    );
  });

  it("selects photos, shows the count and leaves select mode with Escape", async () => {
    renderPanel({ pages: [page(sharedMessages)] });
    const options = screen.getByRole("button", {
      name: "Conversation options",
    });
    act(() => options.focus());
    fireEvent.keyDown(options, { key: "Enter" });
    fireEvent.click(
      within(await screen.findByRole("menu")).getByRole("menuitem", {
        name: "Select photos",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
    );

    expect(screen.getByRole("heading", { name: "0 selected" })).toBeVisible();
    const first = screen.getByRole("button", {
      name: "Select photo graph.png",
    });
    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(
      screen.getByRole("button", { name: "Select photo board.png" }),
    );
    expect(screen.getByRole("heading", { name: "2 selected" })).toBeVisible();
    const toolbar = screen.getByRole("toolbar", {
      name: "Selected photo actions",
    });
    expect(
      within(toolbar).getByRole("button", { name: "Show in chat" }),
    ).toBeDisabled();

    fireEvent.keyDown(first, { key: "Escape" });
    expect(screen.queryByRole("toolbar")).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Conversation info" }),
    ).toBeVisible();
  });

  it("opens the photo viewer, steps with the arrow keys and jumps to the chat", async () => {
    const { handlers } = renderPanel({ pages: [page(sharedMessages)] });
    fireEvent.click(
      screen.getByRole("button", { name: "Open photo graph.png" }),
    );

    const viewer = await screen.findByRole("dialog", {
      name: "Photo viewer: graph.png",
    });
    expect(within(viewer).getByText("1 / 2")).toBeVisible();
    expect(within(viewer).getByText("TutorHub Student")).toBeVisible();
    fireEvent.keyDown(viewer, { key: "ArrowRight" });
    const next = await screen.findByRole("dialog", {
      name: "Photo viewer: board.png",
    });
    expect(within(next).getByText("2 / 2")).toBeVisible();
    // The sender of one's own photo reads "You".
    expect(within(next).getByText("You")).toBeVisible();
    expect(
      within(next).getByRole("button", { name: "Next photo" }),
    ).toBeDisabled();

    fireEvent.click(within(next).getByRole("button", { name: "Show in chat" }));
    await waitFor(() =>
      expect(handlers.onShowMessage).toHaveBeenCalledWith(
        sharedMessages[1]?.id,
      ),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes on Escape outside select mode", () => {
    const { handlers } = renderPanel({ pages: [page([])] });
    fireEvent.keyDown(screen.getByRole("button", { name: "Pin" }), {
      key: "Escape",
    });
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
  });

  it("offers older history when the loaded messages have nothing yet", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(page([message(1, "", [photoB])])),
    );
    renderPanel({
      fetchMock,
      pages: [page([message(5, "Không có tệp")], "older")],
    });

    expect(screen.getByText("No photos yet")).toBeVisible();
    expect(
      screen.getByText(/Load older messages to keep looking/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(
      await screen.findByRole("button", { name: "Open photo board.png" }),
    ).toBeVisible();
    const url = new URL(
      (fetchMock.mock.calls[0] as unknown as [Request])[0].url,
    );
    expect(url.searchParams.get("cursor")).toBe("older");
  });

  it("shows loading, then an error with its request ID and a retry", async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () => {
      calls += 1;
      // A server error is retried once by the conversation queries.
      if (calls <= 2) {
        return jsonResponse(
          {
            status: 500,
            title: "Internal Server Error",
            type: "about:blank",
            request_id: "req_7f3a19c2",
          },
          500,
        );
      }
      return jsonResponse(page([message(2, "", [photoA])]));
    });
    renderPanel({ fetchMock });

    expect(
      screen.getByRole("status", { name: "Loading shared content" }),
    ).toBeInTheDocument();
    const alert = await screen.findByRole("alert", {}, { timeout: 4000 });
    expect(alert).toHaveTextContent("Couldn't load shared content");
    expect(alert).toHaveTextContent("Request ID: req_7f3a19c2");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("button", { name: "Open photo graph.png" }),
    ).toBeVisible();
  });

  it("shows the forbidden state when access to the conversation is gone", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        { status: 403, title: "Forbidden", type: "about:blank" },
        403,
      ),
    );
    renderPanel({ fetchMock });
    expect(
      await screen.findByText("You can't view this content"),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("shows exact server counts and a read-only access row", () => {
    renderPanel({
      conversation: {
        ...directConversation,
        shared_media_counts: { files: 3, images: 12 },
        viewer_access: { can_post_messages: false },
      },
      // More history to load: links stay uncounted until it is all here.
      pages: [page(sharedMessages, "older")],
    });

    const tablist = screen.getByRole("tablist", { name: "Shared content" });
    const tabs = within(tablist).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Photos12",
      "Files3",
      "Links",
    ]);
    expect(tablist.textContent).not.toContain("+");
    const details = screen.getByRole("region", {
      name: "Conversation details",
    });
    expect(within(details).getByText("Your access")).toBeVisible();
    expect(within(details).getByText("Read only")).toBeVisible();
    expect(screen.getByText("Direct chat · Read only")).toBeInTheDocument();
  });

  it("shows the peer's presence and turns sharing off from the options menu", async () => {
    const requests: { method: string; path: string; body: string }[] = [];
    const fetchMock = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      requests.push({
        body: request.method === "GET" ? "" : await request.clone().text(),
        method: request.method,
        path: url.pathname,
      });
      if (url.pathname.endsWith("/auth/csrf")) {
        return jsonResponse({ csrf_token: "csrf-presence" });
      }
      if (url.pathname.endsWith("/conversations/presence")) {
        return jsonResponse({
          heartbeat_after_ms: 60000,
          share_presence: false,
        });
      }
      return jsonResponse(page([]));
    });
    const { queryClient } = renderPanel({
      conversation: {
        ...directConversation,
        peer_presence: { status: "online" },
      },
      fetchMock,
      pages: [page([])],
    });

    const panel = screen.getByRole("complementary", {
      name: "Conversation info",
    });
    expect(within(panel).getByText("Active now")).toBeInTheDocument();
    expect(
      panel.querySelector(".conversation-info__presence-dot"),
    ).not.toBeNull();

    const more = within(panel).getByRole("button", {
      name: "Conversation options",
    });
    act(() => more.focus());
    fireEvent.keyDown(more, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    const toggle = within(menu).getByRole("menuitemcheckbox", {
      name: "Show activity status",
    });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    fireEvent.click(toggle);

    await waitFor(() =>
      expect(requests.find((entry) => entry.method === "PUT")).toBeDefined(),
    );
    const put = requests.find((entry) => entry.method === "PUT")!;
    expect(put.path).toBe("/api/v1/conversations/presence");
    expect(JSON.parse(put.body)).toEqual({ share_presence: false });
    await waitFor(() =>
      expect(
        queryClient.getQueryData([
          ...conversationQueryKeys.tenant(tenantID),
          "presence",
        ]),
      ).toEqual({ heartbeat_after_ms: 60000, share_presence: false }),
    );
  });

  it("keeps the presence switch out of group conversations", async () => {
    renderPanel({ conversation: classConversation, pages: [page([])] });
    const more = screen.getByRole("button", { name: "Conversation options" });
    act(() => more.focus());
    fireEvent.keyDown(more, { key: "Enter" });
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByRole("menuitemcheckbox")).toBeNull();
  });
});
