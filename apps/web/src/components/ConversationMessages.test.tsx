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
  ConversationPage,
  LavieMessageShareDetail,
  LavieMessageShareSummary,
  Message,
  MessageDeletionKind,
  MessagePage,
  MessageReactionKey,
  MessageReactionListPage,
  MessageReactionsSummary,
  MessageReplyReference,
  PinnedMessageItem,
  PollEmbed,
  PollEmbedInput,
} from "@tutorhub/api-client";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { defaultCoverTheme } from "../app/classroomPreferences";
import {
  conversationQueryKeys,
  resetViewerHiddenSnapshotsForTests,
  useConversation,
} from "../app/conversations";
import { I18nProvider } from "../app/i18n";
import {
  ConversationAvatar,
  ConversationMessages,
} from "./ConversationMessages";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const teacherID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const studentID = "53f0dac5-6c10-46ff-bcb8-da03d07bc142";

const conversation: Conversation = {
  id: conversationID,
  kind: "direct",
  title: "TutorHub Student",
  participants: [
    { user_id: teacherID, display_name: "TutorHub Teacher" },
    { user_id: studentID, display_name: "TutorHub Student" },
  ],
  viewer_access: { can_post_messages: true },
  unread_count: 2,
  unread_count_capped: false,
  created_at: "2026-08-03T09:00:00Z",
  updated_at: "2026-08-03T09:03:00Z",
};

function message(
  sequence: number,
  content: string | null,
  options: { deleted?: boolean; edited?: boolean; own?: boolean } = {},
): Message {
  const timestamp = `2026-08-03T09:0${sequence}:00Z`;
  const common = {
    id: `10000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    conversation_id: conversationID,
    client_message_id: `20000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    sequence,
    author: {
      user_id: options.own ? teacherID : studentID,
      display_name: options.own ? "TutorHub Teacher" : "TutorHub Student",
    },
    version: options.edited || options.deleted ? 2 : 1,
    created_at: timestamp,
    updated_at: timestamp,
    ...(options.edited ? { edited_at: timestamp } : {}),
  };
  if (options.deleted) {
    return { ...common, state: "deleted", deleted_at: timestamp };
  }
  if (content === null) {
    throw new Error("active message fixtures require content");
  }
  return { ...common, state: "active", content };
}

/** MSG-SYNC-01: an active reply-by-ID message. */
function replyMessage(
  sequence: number,
  content: string,
  reference: MessageReplyReference,
  options: { own?: boolean } = {},
): Message {
  const base = message(sequence, content, options);
  if (base.state !== "active") throw new Error("replies are active");
  return { ...base, reply_to: reference };
}

/** MSG-SYNC-01: a recalled or moderated tombstone. */
function tombstone(sequence: number, kind: MessageDeletionKind): Message {
  const base = message(sequence, null, { deleted: true });
  if (base.state !== "deleted") throw new Error("tombstones are deleted");
  return { ...base, deletion_kind: kind };
}

function page(
  items: readonly Message[],
  options: {
    nextCursor?: string;
    unreadCount?: number;
    unreadCountCapped?: boolean;
  } = {},
): MessagePage {
  return {
    items,
    next_cursor: options.nextCursor,
    read_state: null,
    unread_count: options.unreadCount ?? 0,
    unread_count_capped: options.unreadCountCapped ?? false,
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

/**
 * MSG-SYNC-01: own messages may be recalled within 24 hours, so tests that
 * unsend pin "now" an hour after the fixtures (only Date is faked; the clock
 * keeps advancing so timers and polling behave normally).
 */
function pinRecallWindowClock(now = "2026-08-03T10:00:00Z") {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
}

/** MSG-ACTIONS-ZALO-01: opens a message's "…" menu with the keyboard. */
async function openMessageMenu(item: HTMLElement) {
  const trigger = within(item).getByRole("button", { name: "More" });
  act(() => trigger.focus());
  fireEvent.keyDown(trigger, { key: "Enter" });
  return screen.findByRole("menu");
}

/**
 * Picks an item. The action runs once the menu has closed (Radix restores
 * focus on a zero-delay timer), so flush that timer before returning.
 */
async function chooseMenuItem(item: HTMLElement, name: string) {
  const menu = await openMessageMenu(item);
  fireEvent.click(within(menu).getByRole("menuitem", { name }));
  await waitFor(() =>
    expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
  );
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
}

function renderMessages(
  fetchMock: ReturnType<typeof vi.fn>,
  options: {
    canPostMessages?: boolean;
    conversation?: Conversation;
    hiddenThroughSequence?: number;
  } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  });
  // MSG-SYNC-03: every open thread reads the shared pins (and the Board its
  // polls). A mock that does not model them gets empty lists, so it never
  // has to know these endpoints exist.
  const servesSharedBoard =
    (fetchMock as { servesSharedBoard?: boolean }).servesSharedBoard === true;
  const forward = fetchMock as unknown as (
    request: Request,
  ) => Promise<Response>;
  vi.stubGlobal(
    "fetch",
    servesSharedBoard
      ? fetchMock
      : vi.fn((request: Request) => {
          const url = new URL(request.url);
          if (
            request.method === "GET" &&
            /\/conversations\/[^/]+\/(pins|polls|viewer-marks)$/.test(
              url.pathname,
            )
          ) {
            return Promise.resolve(jsonResponse({ items: [] }));
          }
          return forward(request);
        }),
  );
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="en">
        <MemoryRouter>
          <ConversationMessages
            actorID={teacherID}
            canPostMessages={options.canPostMessages ?? true}
            conversation={options.conversation}
            conversationID={conversationID}
            formatter={
              new Intl.DateTimeFormat("en-US", {
                timeZone: "UTC",
                dateStyle: "medium",
                timeStyle: "short",
              })
            }
            hiddenThroughSequence={options.hiddenThroughSequence}
            tenantID={tenantID}
          />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

describe("ConversationMessages", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
    resetViewerHiddenSnapshotsForTests();
  });

  it("orders newest-first pages chronologically, loads older history, and marks the visible newest message read", async () => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    const newest = message(3, "Newest edited message", {
      edited: true,
      own: true,
    });
    const deleted = message(2, null, { deleted: true });
    const oldest = message(1, "Oldest message");
    const requests: Request[] = [];
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      requests.push(request);
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "read-csrf" }));
      }
      if (
        url.pathname.endsWith(`/api/v1/conversations/${conversationID}/read`)
      ) {
        return Promise.resolve(
          jsonResponse({
            last_read_message_id: newest.id,
            last_read_sequence: newest.sequence,
            updated_at: "2026-08-03T09:04:00Z",
          }),
        );
      }
      if (
        request.method === "GET" &&
        url.pathname.endsWith(
          `/api/v1/conversations/${conversationID}/messages`,
        )
      ) {
        return Promise.resolve(
          jsonResponse(
            url.searchParams.get("cursor")
              ? page([oldest])
              : page([newest, deleted], {
                  nextCursor: "older+/cursor",
                  unreadCount: 2,
                }),
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    const queryClient = renderMessages(fetchMock);
    queryClient.setQueryData(
      conversationQueryKeys.detail(tenantID, conversationID),
      conversation,
    );
    queryClient.setQueryData<InfiniteData<ConversationPage>>(
      conversationQueryKeys.list(tenantID),
      {
        pages: [{ items: [conversation], next_cursor: undefined }],
        pageParams: [undefined],
      },
    );

    expect(
      await screen.findByText("Newest edited message"),
    ).toBeInTheDocument();
    expect(screen.getByText("This message was unsent.")).toBeInTheDocument();
    expect(screen.getByText("Edited")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        requests.some((request) =>
          request.url.endsWith(`/api/v1/conversations/${conversationID}/read`),
        ),
      ).toBe(true),
    );

    const loadOlderButton = screen.getByRole("button", {
      name: "Load older messages",
    });
    loadOlderButton.focus();
    fireEvent.click(loadOlderButton);
    expect(await screen.findByText("Oldest message")).toBeInTheDocument();

    const history = screen.getByRole("list", {
      name: "Persistent message history",
    });
    expect(
      within(history)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      expect.stringContaining("Oldest message"),
      expect.stringContaining("This message was unsent."),
      expect.stringContaining("Newest edited message"),
    ]);
    await waitFor(() =>
      expect(within(history).getAllByRole("listitem")[0]).toHaveFocus(),
    );

    const messageRequests = requests.filter((request) =>
      request.url.includes(`/api/v1/conversations/${conversationID}/messages`),
    );
    expect(
      new URL(messageRequests[0]?.url ?? "http://localhost").searchParams.get(
        "limit",
      ),
    ).toBe("50");
    const olderRequest = messageRequests.find(
      (request) =>
        new URL(request.url).searchParams.get("cursor") === "older+/cursor",
    );
    expect(olderRequest).toBeDefined();
    expect(
      messageRequests.filter(
        (request) => !new URL(request.url).searchParams.has("cursor"),
      ).length,
    ).toBeGreaterThanOrEqual(2);
    const readRequest = requests.find((request) =>
      request.url.endsWith(`/api/v1/conversations/${conversationID}/read`),
    );
    expect(readRequest?.headers.get("X-CSRF-Token")).toBe("read-csrf");
    expect(readRequest?.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
      tenantID,
    );
    await expect(readRequest?.clone().json()).resolves.toEqual({
      message_id: newest.id,
    });
    expect(
      queryClient.getQueryData<Conversation>(
        conversationQueryKeys.detail(tenantID, conversationID),
      )?.unread_count,
    ).toBe(0);
    expect(
      queryClient.getQueryData<InfiniteData<ConversationPage>>(
        conversationQueryKeys.list(tenantID),
      )?.pages[0]?.items[0]?.unread_count,
    ).toBe(0);
  });

  it("automatically retries Ctrl+Enter delivery with the same memory-only client message id", async () => {
    const sendRequests: Request[] = [];
    let sendAttempts = 0;
    let sent = false;
    let refreshAfterSendStarted = false;
    const sentMessage = message(1, "Retry me", { own: true });
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "message-csrf" }));
      }
      if (
        url.pathname.endsWith(
          `/api/v1/conversations/${conversationID}/messages`,
        )
      ) {
        if (request.method === "GET") {
          if (sent) {
            refreshAfterSendStarted = true;
            return new Promise<Response>(() => undefined);
          }
          return Promise.resolve(jsonResponse(page(sent ? [sentMessage] : [])));
        }
        sendRequests.push(request);
        sendAttempts += 1;
        if (sendAttempts === 1) {
          return Promise.resolve(
            jsonResponse(
              {
                type: "urn:tutorhub:problem:http-503",
                title: "Temporarily unavailable",
                status: 503,
              },
              503,
            ),
          );
        }
        sent = true;
        return Promise.resolve(jsonResponse(sentMessage, 201));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderMessages(fetchMock);

    const composer = await screen.findByRole("textbox", {
      name: "New message",
    });
    fireEvent.change(composer, { target: { value: "  Retry me\r\n" } });
    fireEvent.keyDown(composer, { ctrlKey: true, key: "Enter" });

    expect(await screen.findByText("Message saved.")).toBeInTheDocument();
    await waitFor(() => expect(refreshAfterSendStarted).toBe(true));
    await waitFor(() => expect(composer).toHaveFocus());
    expect(sendRequests).toHaveLength(2);
    const firstBody = await sendRequests[0]?.clone().json();
    const secondBody = await sendRequests[1]?.clone().json();
    expect(firstBody).toEqual({
      client_message_id: expect.any(String),
      content: "Retry me",
    });
    expect(secondBody).toEqual(firstBody);
    expect(composer).toHaveValue("");
  });

  it("reconciles queries when the read marker trails the loaded newest message", async () => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    const newest = message(2, "A newer message committed");
    const older = message(1, "Read marker target");
    let messageReads = 0;
    let readRequests = 0;
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "read-csrf" }));
      }
      if (
        url.pathname.endsWith(`/api/v1/conversations/${conversationID}/read`)
      ) {
        readRequests += 1;
        return Promise.resolve(
          jsonResponse({
            last_read_message_id: older.id,
            last_read_sequence: older.sequence,
            updated_at: "2026-08-03T09:04:00Z",
          }),
        );
      }
      if (
        request.method === "GET" &&
        url.pathname.endsWith(
          `/api/v1/conversations/${conversationID}/messages`,
        )
      ) {
        messageReads += 1;
        return Promise.resolve(
          jsonResponse(page([newest], { unreadCount: 1 })),
        );
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    const queryClient = renderMessages(fetchMock);
    queryClient.setQueryData(
      conversationQueryKeys.detail(tenantID, conversationID),
      conversation,
    );
    queryClient.setQueryData<InfiniteData<ConversationPage>>(
      conversationQueryKeys.list(tenantID),
      {
        pages: [{ items: [conversation], next_cursor: undefined }],
        pageParams: [undefined],
      },
    );

    expect(
      await screen.findByText("A newer message committed"),
    ).toBeInTheDocument();
    await waitFor(() => expect(readRequests).toBe(1));
    await waitFor(() => expect(messageReads).toBeGreaterThanOrEqual(2));
    await waitFor(() =>
      expect(
        queryClient.getQueryState(
          conversationQueryKeys.detail(tenantID, conversationID),
        )?.isInvalidated,
      ).toBe(true),
    );
    expect(
      queryClient.getQueryState(conversationQueryKeys.list(tenantID))
        ?.isInvalidated,
    ).toBe(true);
  });

  it("accepts 4,000 Unicode code points within the 16 KiB UTF-8 limit", async () => {
    const content = "🙂".repeat(4000);
    let sent = false;
    const sentMessage = message(1, content, { own: true });
    const sendRequests: Request[] = [];
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "message-csrf" }));
      }
      if (
        url.pathname.endsWith(
          `/api/v1/conversations/${conversationID}/messages`,
        )
      ) {
        if (request.method === "GET") {
          return Promise.resolve(jsonResponse(page(sent ? [sentMessage] : [])));
        }
        sendRequests.push(request);
        sent = true;
        return Promise.resolve(jsonResponse(sentMessage, 201));
      }
      return Promise.reject(new Error(`Unexpected request: ${request.url}`));
    });

    renderMessages(fetchMock);

    const composer = await screen.findByRole("textbox", {
      name: "New message",
    });
    expect(composer).not.toHaveAttribute("maxlength");
    fireEvent.change(composer, { target: { value: content } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText("Message saved.")).toBeInTheDocument();
    const body = await sendRequests[0]?.clone().json();
    expect([...body.content]).toHaveLength(4000);
    expect(new TextEncoder().encode(body.content)).toHaveLength(16000);
  });

  it("waits for an explicit retry after a read-marker failure", async () => {
    const newest = message(1, "Unread message");
    let readAttempts = 0;
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return Promise.resolve(jsonResponse({ csrf_token: "read-csrf" }));
      }
      if (
        url.pathname.endsWith(`/api/v1/conversations/${conversationID}/read`)
      ) {
        readAttempts += 1;
        return Promise.resolve(
          jsonResponse(
            {
              type: "urn:tutorhub:problem:http-503",
              title: "Temporarily unavailable",
              status: 503,
            },
            503,
          ),
        );
      }
      return Promise.resolve(jsonResponse(page([newest], { unreadCount: 1 })));
    });

    renderMessages(fetchMock);

    expect(
      await screen.findByText(/read marker could not be updated/i),
    ).toBeInTheDocument();
    expect(readAttempts).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(readAttempts).toBe(2));
  });

  it("serializes automatic read and send CSRF mutation chains", async () => {
    const incoming = message(1, "Unread before reply");
    const sent = message(2, "Queued reply", { own: true });
    let csrfRequests = 0;
    let readRequests = 0;
    let sendRequests = 0;
    let resolveRead: ((response: Response) => void) | undefined;
    const pendingRead = new Promise<Response>((resolve) => {
      resolveRead = resolve;
    });
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        csrfRequests += 1;
        return Promise.resolve(
          jsonResponse({ csrf_token: `conversation-csrf-${csrfRequests}` }),
        );
      }
      if (
        url.pathname.endsWith(`/api/v1/conversations/${conversationID}/read`)
      ) {
        readRequests += 1;
        return pendingRead;
      }
      if (
        request.method === "POST" &&
        url.pathname.endsWith(
          `/api/v1/conversations/${conversationID}/messages`,
        )
      ) {
        sendRequests += 1;
        return Promise.resolve(jsonResponse(sent, 201));
      }
      return Promise.resolve(
        jsonResponse(page([incoming], { unreadCount: 1 })),
      );
    });

    renderMessages(fetchMock);

    expect(await screen.findByText("Unread before reply")).toBeInTheDocument();
    await waitFor(() => expect(readRequests).toBe(1));
    fireEvent.change(screen.getByRole("textbox", { name: "New message" }), {
      target: { value: "Queued reply" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await screen.findByRole("button", { name: "Sending..." });
    expect(csrfRequests).toBe(1);
    expect(sendRequests).toBe(0);

    act(() => {
      resolveRead?.(
        jsonResponse({
          last_read_message_id: incoming.id,
          last_read_sequence: incoming.sequence,
          updated_at: "2026-08-03T09:05:00Z",
        }),
      );
    });

    await waitFor(() => expect(csrfRequests).toBe(2));
    await waitFor(() => expect(sendRequests).toBe(1));
    expect(await screen.findByText("Message saved.")).toBeInTheDocument();
  });

  it("shows one stable retry control when loading older history fails", async () => {
    const newest = message(2, "Newest page");
    const oldest = message(1, "Recovered older page");
    let olderAttempts = 0;
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.searchParams.has("cursor")) {
        olderAttempts += 1;
        if (olderAttempts <= 2) {
          return Promise.resolve(
            jsonResponse(
              {
                type: "urn:tutorhub:problem:http-503",
                title: "Temporarily unavailable",
                status: 503,
              },
              503,
            ),
          );
        }
        return Promise.resolve(jsonResponse(page([oldest])));
      }
      return Promise.resolve(
        jsonResponse(page([newest], { nextCursor: "older-cursor" })),
      );
    });

    renderMessages(fetchMock);

    expect(await screen.findByText("Newest page")).toBeInTheDocument();
    const loadOlderButton = screen.getByRole("button", {
      name: "Load older messages",
    });
    loadOlderButton.focus();
    fireEvent.click(loadOlderButton);

    expect(
      await screen.findByText(
        "Older history could not be loaded. Try again.",
        undefined,
        { timeout: 3_000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Messages could not be refreshed. Loaded history is still available.",
      ),
    ).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "Try again" });
    expect(retry).toHaveFocus();
    expect(screen.getAllByRole("alert")).toHaveLength(1);

    fireEvent.click(retry);
    expect(await screen.findByText("Recovered older page")).toBeInTheDocument();
  });

  it("shows a forbidden state and can retry into an empty history", async () => {
    let attempts = 0;
    const fetchMock = vi.fn().mockImplementation(() => {
      attempts += 1;
      if (attempts === 1) {
        return Promise.resolve(
          jsonResponse(
            {
              type: "urn:tutorhub:problem:http-403",
              title: "Forbidden",
              status: 403,
            },
            403,
          ),
        );
      }
      return Promise.resolve(jsonResponse(page([])));
    });

    renderMessages(fetchMock);

    expect(
      await screen.findByText("This session can no longer read this history."),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No messages yet")).toBeInTheDocument();
  });

  it("hides cached private history and the composer after access is revoked", async () => {
    const privateMessage = message(1, "Private cached message");
    let attempts = 0;
    const fetchMock = vi.fn().mockImplementation(() => {
      attempts += 1;
      if (attempts === 1) {
        return Promise.resolve(jsonResponse(page([privateMessage])));
      }
      return Promise.resolve(
        jsonResponse(
          {
            type: "urn:tutorhub:problem:http-403",
            title: "Forbidden",
            status: 403,
          },
          403,
        ),
      );
    });

    const queryClient = renderMessages(fetchMock);

    expect(
      await screen.findByText("Private cached message"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "New message" }),
    ).toBeInTheDocument();
    // MSG-UX-POLISH-01 removed the manual Refresh button: the thread
    // refetches on its own (focus, polling, realtime invalidations).
    await act(async () => {
      await queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.messages(tenantID, conversationID),
      });
    });

    expect(
      await screen.findByText("This session can no longer read this history."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Private cached message"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "New message" }),
    ).not.toBeInTheDocument();
  });

  it("groups consecutive messages by author and keeps one list item per message", async () => {
    const first = message(1, "First line");
    const second = message(2, "Second line");
    const reply = message(3, "Teacher reply", { own: true });
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(jsonResponse(page([reply, second, first]))),
      );

    renderMessages(fetchMock);

    const history = await screen.findByRole("list", {
      name: "Persistent message history",
    });
    const items = within(history).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(history.querySelectorAll(".conversation-day-divider")).toHaveLength(
      1,
    );
    expect(items[0]?.querySelector(".conversation-day-divider")).not.toBeNull();
    expect(items[0]).toHaveClass("conversation-message--continued");
    expect(items[1]).toHaveClass("conversation-message--grouped");
    expect(items[2]).toHaveClass("conversation-message--own");
    expect(items[2]).not.toHaveClass("conversation-message--grouped");
    // The grouped item still names its author for assistive technology.
    expect(
      within(items[1] as HTMLElement).getByText("TutorHub Student"),
    ).toBeInTheDocument();
    // MSG-AVATAR-SEARCH-CLASSIN-01: incoming messages carry the Zalo-style
    // default avatar (no initials), own messages none.
    const incomingAvatar = items[0]?.querySelector(
      ".conversation-message__avatar",
    );
    expect(incomingAvatar).toHaveClass("user-avatar");
    expect(incomingAvatar).toHaveAttribute("aria-hidden", "true");
    expect(incomingAvatar).toHaveAttribute("data-avatar", "default");
    expect(incomingAvatar).toHaveTextContent("");
    expect(items[2]?.querySelector(".conversation-message__avatar")).toBeNull();
    expect(screen.getByText("Second line", { exact: true })).toHaveClass(
      "conversation-message__content",
    );
  });

  it("closes each author group with one time and keeps the hover bar beside the bubble", async () => {
    const first = message(1, "First line");
    const second = message(2, "Second line");
    const reply = message(3, "Teacher reply", { own: true });
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(jsonResponse(page([reply, second, first]))),
      );

    renderMessages(fetchMock);

    const history = await screen.findByRole("list", {
      name: "Persistent message history",
    });
    const items = within(history).getAllByRole("listitem");
    const times = items.map((item) =>
      item.querySelector("time.conversation-message__time"),
    );
    // Every message keeps a machine-readable time for assistive technology;
    // only the last message of each author group shows it.
    times.forEach((time, index) => {
      expect(time).not.toBeNull();
      expect(time).toHaveAttribute(
        "dateTime",
        [first, second, reply][index]!.created_at,
      );
      expect(time?.getAttribute("title")).toBeTruthy();
    });
    expect(times[0]).toHaveClass("visually-hidden");
    expect(times[1]).not.toHaveClass("visually-hidden");
    expect(times[2]).not.toHaveClass("visually-hidden");
    // The action bar sits inside the bubble wrap, next to the bubble.
    items.forEach((item) => {
      const actions = item.querySelector(".conversation-message__actions");
      expect(actions?.parentElement).toHaveClass(
        "conversation-message__bubble-wrap",
      );
    });
    // MSG-UX-POLISH-01: no manual refresh; Board explains itself on hover.
    expect(
      screen.queryByRole("button", { name: "Refresh messages" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Board" })).toHaveAttribute(
      "data-tooltip",
      "Board",
    );
  });

  it("draws one to three emoji alone as a jumbo message", async () => {
    const single = message(1, "👍");
    const triple = message(2, "😀 🎉 👍");
    const four = message(3, "😀😀😀😀");
    const mixed = message(4, "Hi 👋");
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(jsonResponse(page([mixed, four, triple, single]))),
      );

    renderMessages(fetchMock);

    const history = await screen.findByRole("list", {
      name: "Persistent message history",
    });
    const bubbles = within(history)
      .getAllByRole("listitem")
      .map((item) => item.querySelector(".conversation-message__bubble"));
    expect(bubbles.map((bubble) => bubble?.getAttribute("data-jumbo"))).toEqual(
      ["1", "2-3", null, null],
    );
    // Jumbo emoji dock their chips on the bubble's bottom edge.
    expect(
      bubbles[0]?.closest(".conversation-message__bubble-wrap"),
    ).toHaveAttribute("data-docked", "true");
    expect(
      bubbles[3]?.closest(".conversation-message__bubble-wrap"),
    ).not.toHaveAttribute("data-docked");
  });

  it("replies by ID without a quote prefix and jumps to the original from the quote", async () => {
    const question = message(1, "Original question about vectors");
    let current: Message[] = [question];
    const sendRequests: Request[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "reply-csrf" });
      }
      if (request.method === "POST") {
        sendRequests.push(request);
        const body = (await request.clone().json()) as {
          content: string;
          reply_to_message_id?: string;
        };
        const sent = replyMessage(
          2,
          body.content,
          {
            author: question.author,
            excerpt: "**Original** question about vectors",
            kind: "text",
            message_id: body.reply_to_message_id ?? "",
            state: "active",
          },
          { own: true },
        );
        current = [question, sent];
        return jsonResponse(sent, 201);
      }
      return jsonResponse(page([...current].reverse()));
    });

    renderMessages(fetchMock);

    const original = await screen.findByText("Original question about vectors");
    const item = original.closest("li") as HTMLElement;
    fireEvent.click(within(item).getByRole("button", { name: "Reply" }));
    expect(
      screen.getByText("Replying to TutorHub Student"),
    ).toBeInTheDocument();
    const composer = screen.getByRole("textbox", { name: "New message" });
    await waitFor(() => expect(composer).toHaveFocus());
    fireEvent.change(composer, { target: { value: "Use the dot product" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText("Message saved.")).toBeInTheDocument();
    // MSG-SYNC-01: the content is the body only; the quote is by reference.
    await expect(sendRequests[0]?.clone().json()).resolves.toEqual({
      client_message_id: expect.any(String),
      content: "Use the dot product",
      reply_to_message_id: question.id,
    });
    const body = await screen.findByText("Use the dot product", {
      exact: true,
    });
    expect(body).toHaveClass("conversation-message__content");
    const replyRow = body.closest("li") as HTMLElement;
    const quote = within(replyRow).getByRole("button", {
      name: "View original from TutorHub Student: Original question about vectors",
    });
    expect(quote).toHaveClass("conversation-message__quote");
    expect(quote).toHaveTextContent("TutorHub Student");
    expect(
      screen.queryByText("Replying to TutorHub Student"),
    ).not.toBeInTheDocument();

    fireEvent.click(quote);
    await waitFor(() =>
      expect(item).toHaveAttribute("data-highlighted", "true"),
    );
    expect(item).toHaveFocus();
  });

  it("shows only the state of a recalled, removed or self-deleted original in reply quotes", async () => {
    const recalled = tombstone(1, "recalled");
    const moderated = tombstone(2, "moderated");
    const kept = message(3, "Kept for others");
    const visible = message(4, "Still visible");
    const replies = [
      replyMessage(5, "Reply to a recall", {
        message_id: recalled.id,
        state: "recalled",
      }),
      replyMessage(6, "Reply to a removal", {
        message_id: moderated.id,
        state: "moderated",
      }),
      replyMessage(7, "Reply to a kept message", {
        author: kept.author,
        excerpt: "Kept for others",
        kind: "text",
        message_id: kept.id,
        state: "active",
      }),
      replyMessage(8, "Reply to a visible message", {
        author: visible.author,
        excerpt: "> Old: nested\n\n**Still** visible",
        kind: "text",
        message_id: visible.id,
        state: "active",
      }),
    ];
    renderMessages(
      threadFetch([recalled, moderated, kept, visible, ...replies]),
    );

    const recallRow = await rowOf("Reply to a recall");
    const recallQuote = recallRow.querySelector(
      ".conversation-message__quote",
    ) as HTMLElement;
    expect(recallQuote).toHaveTextContent("This message was unsent.");
    expect(recallQuote.tagName).toBe("BLOCKQUOTE");
    expect(
      within(recallRow).queryByRole("button", { name: /View original/ }),
    ).toBeNull();

    const removalRow = await rowOf("Reply to a removal");
    expect(
      removalRow.querySelector(".conversation-message__quote"),
    ).toHaveTextContent("Message removed by teacher");
    // The removed original's own tombstone says who removed it, too.
    expect(screen.getAllByText("Message removed by teacher")).toHaveLength(2);

    const visibleRow = await rowOf("Reply to a visible message");
    expect(
      within(visibleRow).getByRole("button", {
        name: "View original from TutorHub Student: Still visible",
      }),
    ).toBeInTheDocument();

    const keptRow = await rowOf("Reply to a kept message");
    expect(
      within(keptRow).getByRole("button", {
        name: "View original from TutorHub Student: Kept for others",
      }),
    ).toBeInTheDocument();
    await chooseMenuItem(
      document.querySelector(`li[data-message-id="${kept.id}"]`) as HTMLElement,
      "Delete for me",
    );
    // MSG-SYNC-04: the cache re-projects the quote as soon as the
    // optimistic mark applies (the server answers the same on reload).
    await waitFor(() =>
      expect(
        keptRow.querySelector(".conversation-message__quote"),
      ).toHaveTextContent("You deleted this message for yourself"),
    );
    expect(
      within(keptRow).queryByRole("button", { name: /View original/ }),
    ).toBeNull();
    // Zero characters of a recalled, removed or self-deleted original remain.
    expect(document.body).not.toHaveTextContent("Kept for others");
  });

  it("lets a moderator remove a student's message and explains the 24-hour recall window", async () => {
    pinRecallWindowClock("2026-08-04T09:00:30Z");
    const requests: Request[] = [];
    const student = message(1, "Off-topic link");
    const ownRecent = message(2, "Teacher note", { own: true });
    const fetchMock = threadFetch([student, ownRecent], {
      deleteProblem: (id) =>
        id === ownRecent.id
          ? {
              code: "message_recall_window_expired",
              status: 409,
              title: "Recall window expired",
              type: "about:blank",
            }
          : null,
      requests,
    });
    renderMessages(fetchMock, {
      conversation: {
        ...conversation,
        kind: "class",
        participants: [],
        viewer_access: {
          can_moderate_messages: true,
          can_post_messages: true,
        },
      },
    });

    await chooseMenuItem(await rowOf("Off-topic link"), "Remove message");
    const confirm = await screen.findByRole("group", {
      name: "Remove this message for everyone?",
    });
    fireEvent.click(
      within(confirm).getByRole("button", { name: "Remove message" }),
    );
    expect(
      await screen.findByText("Message removed by teacher"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Off-topic link")).not.toBeInTheDocument();
    expect(
      requests
        .filter((request) => request.method === "DELETE")
        .map((request) => new URL(request.url).pathname.split("/").pop()),
    ).toEqual([student.id]);

    // The server's 409 explains the window instead of a generic failure.
    const ownRow = await rowOf("Teacher note");
    await chooseMenuItem(ownRow, "Unsend");
    const ownConfirm = await screen.findByRole("group", {
      name: "Unsend this message for everyone?",
    });
    fireEvent.click(within(ownConfirm).getByRole("button", { name: "Unsend" }));
    expect(await within(ownRow).findByRole("alert")).toHaveTextContent(
      "Messages can only be unsent within 24 hours of sending.",
    );
  });

  it("hides Unsend on own messages older than 24 hours for regular members", async () => {
    pinRecallWindowClock("2026-08-04T09:02:30Z");
    renderMessages(
      threadFetch([
        message(1, "Yesterday's answer", { own: true }),
        message(4, "Fresh answer", { own: true }),
      ]),
    );
    let menu = await openMessageMenu(await rowOf("Yesterday's answer"));
    expect(
      within(menu).queryByRole("menuitem", { name: "Unsend" }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
    );
    menu = await openMessageMenu(await rowOf("Fresh answer"));
    expect(
      within(menu).getByRole("menuitem", { name: "Unsend" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
  });

  it("opens a context window for a quoted message outside the loaded history and returns with ↓", async () => {
    const threadScroll = stubThreadScroll();
    const ancient = message(1, "Very old question");
    const neighbour = message(2, "Old follow-up");
    const latest = replyMessage(5, "Answering the old question", {
      author: ancient.author,
      excerpt: "Very old question",
      kind: "text",
      message_id: ancient.id,
      state: "active",
    });
    const newest = message(6, "Newest message");
    const contextRequests: URL[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith(`/messages/${ancient.id}/context`)) {
        contextRequests.push(url);
        return jsonResponse({
          has_newer: true,
          items: [neighbour, ancient],
          target_message_id: ancient.id,
        });
      }
      return jsonResponse(page([newest, latest], { nextCursor: "older" }));
    });
    renderMessages(fetchMock);

    const replyRow = await rowOf("Answering the old question");
    fireEvent.click(
      within(replyRow).getByRole("button", {
        name: "View original from TutorHub Student: Very old question",
      }),
    );

    expect(await screen.findByText("Viewing earlier messages")).toBeVisible();
    const target = await rowOf("Very old question");
    await waitFor(() =>
      expect(target).toHaveAttribute("data-highlighted", "true"),
    );
    expect(target).toHaveFocus();
    // MSG-SYNC-05C: only the thread scroller moves, never the page.
    expect(threadScroll.scrollerCalls()).toContainEqual(
      expect.objectContaining({ behavior: "smooth", top: expect.any(Number) }),
    );
    expect(contextRequests).toHaveLength(1);
    expect(contextRequests[0]?.searchParams.get("before")).toBe("20");
    expect(contextRequests[0]?.searchParams.get("after")).toBe("20");
    expect(screen.getByText("Old follow-up")).toBeInTheDocument();
    expect(screen.queryByText("Newest message")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Load older messages" }),
    ).not.toBeInTheDocument();

    const latestButton = document.querySelector(
      ".conversation-scroll-latest",
    ) as HTMLButtonElement;
    expect(latestButton).toHaveAccessibleName("Jump to the latest message");
    fireEvent.click(latestButton);
    expect(await screen.findByText("Newest message")).toBeInTheDocument();
    // The reply's quote still names the original; its row has left.
    expect(target).not.toBeInTheDocument();
    expect(screen.queryByText("Old follow-up")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Viewing earlier messages"),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: "New message" }),
      ).toHaveFocus(),
    );
    threadScroll.restore();
  });

  it("formats a message with the Format text toolbar and renders it", async () => {
    const announcement = message(
      1,
      "::: center\n**Thông báo**\n:::\n- Hạn nộp [thứ Sáu]{.red}",
    );
    let current: Message[] = [announcement];
    const sendRequests: Request[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "format-csrf" });
      }
      if (request.method === "POST") {
        sendRequests.push(request);
        const body = (await request.clone().json()) as { content: string };
        const sent = message(2, body.content, { own: true });
        current = [announcement, sent];
        return jsonResponse(sent, 201);
      }
      return jsonResponse(page([...current].reverse()));
    });

    renderMessages(fetchMock);

    const heading = await screen.findByText("Thông báo");
    expect(heading.tagName).toBe("STRONG");
    expect(heading.closest("[data-align]")).toHaveAttribute(
      "data-align",
      "center",
    );
    expect(screen.getByText("thứ Sáu")).toHaveClass("chat-fmt-color--red");
    expect(screen.getByText("thứ Sáu").closest("li")).not.toBeNull();

    const toggle = screen.getByRole("button", { name: "Format text" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("toolbar", { name: "Text formatting" }),
    ).toBeInTheDocument();
    const editor = screen.getByRole("textbox", { name: "New message" });
    expect(editor).toHaveAttribute("contenteditable", "true");

    // Test fixture only: the DOM the browser's Bold/Center commands produce.
    editor.innerHTML =
      '<div style="text-align: center;"><b>Chúc mừng</b> cả lớp</div>';
    fireEvent.input(editor);
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText("Message saved.")).toBeInTheDocument();
    await expect(sendRequests[0]?.clone().json()).resolves.toEqual({
      client_message_id: expect.any(String),
      content: "::: center\n**Chúc mừng** cả lớp\n:::",
    });
    expect(await screen.findByText("Chúc mừng")).toHaveProperty(
      "tagName",
      "STRONG",
    );
    // The toolbar stays open for the next message; the editor is cleared.
    expect(
      screen.getByRole("textbox", { name: "New message" }),
    ).toBeEmptyDOMElement();

    // Hiding the toolbar with nothing formatted returns the plain textarea.
    fireEvent.click(toggle);
    expect(
      screen.queryByRole("toolbar", { name: "Text formatting" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "New message" }).tagName).toBe(
      "TEXTAREA",
    );
  });

  it("unsends an own message with DELETE from the … menu", async () => {
    pinRecallWindowClock();
    const original = message(1, "Draft answer", { own: true });
    let current: Message = original;
    const requests: Request[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "unsend-csrf" });
      }
      if (url.pathname.endsWith(`/messages/${original.id}`)) {
        requests.push(request);
        current = {
          id: original.id,
          conversation_id: original.conversation_id,
          client_message_id: original.client_message_id,
          sequence: original.sequence,
          author: original.author,
          created_at: original.created_at,
          updated_at: "2026-08-03T09:06:00Z",
          deleted_at: "2026-08-03T09:06:00Z",
          state: "deleted",
          version: 2,
        };
        return jsonResponse(current);
      }
      return jsonResponse(page([current]));
    });

    renderMessages(fetchMock);

    const item = (await screen.findByText("Draft answer")).closest(
      "li",
    ) as HTMLElement;
    // MSG-FORWARD-01: in-place editing is gone from the quick bar.
    expect(
      within(item).queryByRole("button", { name: "Edit" }),
    ).not.toBeInTheDocument();
    // MSG-ACTIONS-ZALO-01: Unsend lives in the Zalo "…" menu.
    await chooseMenuItem(item, "Unsend");
    const confirm = await screen.findByRole("group", {
      name: "Unsend this message for everyone?",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "Unsend" }));

    expect(
      await screen.findByText("This message was unsent."),
    ).toBeInTheDocument();
    const removal = requests.find((request) => request.method === "DELETE");
    expect(removal?.headers.get("X-CSRF-Token")).toBe("unsend-csrf");
    await expect(removal?.clone().json()).resolves.toEqual({
      expected_version: 1,
    });
  });

  it("forwards a message to another conversation from the quick bar", async () => {
    const incoming = message(
      1,
      "> TutorHub Teacher: Câu hỏi cũ\n\nBài tập tuần này",
    );
    const targetID = "e1f5c0de-5d2a-4a8f-9a57-3c0f0b6a1d11";
    const target: Conversation = {
      ...conversation,
      class_id: "0ce0994b-1d0c-4125-9ad0-dfba33f70322",
      id: targetID,
      kind: "class",
      title: "Lớp Toán 9",
      unread_count: 0,
    };
    const readOnly: Conversation = {
      ...conversation,
      id: "f2a6d1ef-6e3b-4b9f-8b68-4d1f1c7b2e22",
      kind: "room",
      title: "Phòng chỉ xem",
      viewer_access: { can_post_messages: false },
    };
    const sends: Request[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "forward-csrf" });
      }
      if (url.pathname === "/api/v1/conversations") {
        return jsonResponse({
          items: [target, readOnly, conversation],
        } satisfies ConversationPage);
      }
      if (url.pathname.endsWith("/read")) {
        return jsonResponse({
          last_read_message_id: incoming.id,
          last_read_sequence: 1,
          updated_at: "2026-08-03T09:09:00Z",
        });
      }
      if (
        request.method === "POST" &&
        url.pathname.endsWith(`/conversations/${targetID}/messages`)
      ) {
        sends.push(request.clone());
        const body = (await request.clone().json()) as { content: string };
        return jsonResponse(
          {
            ...message(9, body.content, { own: true }),
            conversation_id: targetID,
          },
          201,
        );
      }
      return jsonResponse(page([incoming]));
    });

    renderMessages(fetchMock);
    const item = (await screen.findByText("Bài tập tuần này")).closest(
      "li",
    ) as HTMLElement;
    // Anyone who can read a message may forward it; the server re-checks.
    const trigger = within(item).getByRole("button", { name: "Forward" });
    fireEvent.click(trigger);

    const dialog = await screen.findByRole("dialog", { name: "Forward" });
    expect(dialog).toHaveTextContent("Message from TutorHub Student");
    // A forward copies the body only, never the quote of a reply.
    expect(dialog).toHaveTextContent("Bài tập tuần này");
    expect(dialog).not.toHaveTextContent("Câu hỏi cũ");
    expect(await within(dialog).findByText("Lớp Toán 9")).toBeVisible();
    // Conversations the viewer cannot post in are not offered.
    expect(within(dialog).queryByText("Phòng chỉ xem")).not.toBeInTheDocument();

    fireEvent.change(
      within(dialog).getByRole("searchbox", { name: "Search conversations" }),
      { target: { value: "toan" } },
    );
    expect(within(dialog).queryByText("TutorHub Student")).toBeNull();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send to Lớp Toán 9" }),
    );

    const sent = await within(dialog).findByRole("button", {
      name: "Sent to Lớp Toán 9",
    });
    expect(sent).toHaveAttribute("aria-disabled", "true");
    expect(dialog).toHaveTextContent("Forwarded to Lớp Toán 9.");
    expect(sends).toHaveLength(1);
    expect(sends[0]?.headers.get("X-CSRF-Token")).toBe("forward-csrf");
    await expect(sends[0]?.json()).resolves.toEqual({
      client_message_id: expect.any(String),
      content: "Bài tập tuần này",
    });

    // A sent row cannot be sent twice.
    fireEvent.click(sent);
    expect(sends).toHaveLength(1);

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Forward" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("re-stages forwarded files in the target and retries without uploading twice", async () => {
    const source = {
      id: "30000000-0000-4000-8000-000000000009",
      conversation_id: conversationID,
      created_at: "2026-08-03T09:10:00Z",
      display_name: "de-bai.pdf",
      kind: "file" as const,
      media_type: "application/pdf",
      size_bytes: 8,
    };
    const incoming = {
      ...message(1, ""),
      attachments: [source],
    } as Message;
    const filesID = "a7b8c9d0-1e2f-4a3b-8c4d-5e6f7a8b9c01";
    const noFilesID = "b8c9d0e1-2f3a-4b4c-9d5e-6f7a8b9c0d12";
    const withFiles: Conversation = {
      ...conversation,
      id: filesID,
      title: "Nhóm học",
      unread_count: 0,
      viewer_access: { can_post_messages: true, can_upload_attachments: true },
    };
    const withoutFiles: Conversation = {
      ...conversation,
      id: noFilesID,
      title: "Chỉ nhắn tin",
      unread_count: 0,
      viewer_access: { can_post_messages: true },
    };
    let downloads = 0;
    let uploads = 0;
    const sends: Request[] = [];
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "files-csrf" });
      }
      if (url.pathname === "/api/v1/conversations") {
        return jsonResponse({
          items: [withFiles, withoutFiles],
        } satisfies ConversationPage);
      }
      if (url.pathname.endsWith(`/attachments/${source.id}/content`)) {
        downloads += 1;
        return new Response(new Blob(["%PDF-1.7"]), {
          headers: { "Content-Type": "application/pdf" },
        });
      }
      if (url.pathname.endsWith(`/conversations/${filesID}/attachments`)) {
        uploads += 1;
        return jsonResponse(
          {
            ...source,
            conversation_id: filesID,
            id: "30000000-0000-4000-8000-000000000010",
          },
          201,
        );
      }
      if (url.pathname.endsWith(`/conversations/${filesID}/messages`)) {
        sends.push(request.clone());
        if (sends.length === 1) {
          return jsonResponse(
            { status: 500, title: "Internal Server Error" },
            500,
          );
        }
        return jsonResponse(
          { ...message(9, "", { own: true }), conversation_id: filesID },
          201,
        );
      }
      if (url.pathname.endsWith("/read")) {
        return jsonResponse({
          last_read_message_id: incoming.id,
          last_read_sequence: 1,
          updated_at: "2026-08-03T09:09:00Z",
        });
      }
      return jsonResponse(page([incoming]));
    });

    renderMessages(fetchMock);
    const file = await screen.findByText("de-bai.pdf");
    const item = file.closest("li[data-message-id]") as HTMLElement;
    fireEvent.click(within(item).getByRole("button", { name: "Forward" }));
    const dialog = await screen.findByRole("dialog", { name: "Forward" });
    expect(dialog).toHaveTextContent("Attachments (1)");

    // A conversation without upload permission is listed but blocked.
    await within(dialog).findByText("Chỉ nhắn tin");
    const blocked = within(dialog).getByRole("button", {
      name: "Send to Chỉ nhắn tin",
    });
    expect(blocked).toBeDisabled();
    expect(blocked).toHaveAccessibleDescription(
      "Files can't be sent to this conversation",
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send to Nhóm học" }),
    );
    const retry = await within(dialog).findByRole("button", {
      name: "Retry sending to Nhóm học",
    });
    expect(retry).toHaveAccessibleDescription("Could not forward. Try again.");
    expect(uploads).toBe(1);

    fireEvent.click(retry);
    await within(dialog).findByRole("button", { name: "Sent to Nhóm học" });
    // The staged file is reused and the retry keeps its idempotency key.
    expect(downloads).toBe(1);
    expect(uploads).toBe(1);
    const [first, second] = (await Promise.all(
      sends.map((request) => request.json()),
    )) as {
      attachment_ids: string[];
      client_message_id: string;
      content: string;
    }[];
    expect(second).toEqual({
      attachment_ids: ["30000000-0000-4000-8000-000000000010"],
      client_message_id: first?.client_message_id,
      content: "",
    });
  });

  it("offers Forward but never Edit on others' messages, and Remove only to moderators", async () => {
    const incoming = message(1, "Student note");
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(jsonResponse(page([incoming]))),
      );

    renderMessages(fetchMock);
    let item = (await screen.findByText("Student note")).closest(
      "li",
    ) as HTMLElement;
    expect(within(item).getByRole("button", { name: "Reply" })).toBeVisible();
    expect(within(item).getByRole("button", { name: "Forward" })).toBeVisible();
    expect(
      within(item).queryByRole("button", { name: "Edit" }),
    ).not.toBeInTheDocument();
    // MSG-ACTIONS-ZALO-01: Copy and Unsend moved into the "…" menu.
    let menu = await openMessageMenu(item);
    expect(
      within(menu).getByRole("menuitem", { name: "Copy message" }),
    ).toBeInTheDocument();
    expect(
      within(menu).queryByRole("menuitem", { name: "Unsend" }),
    ).not.toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "Delete for me" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
    cleanup();

    renderMessages(fetchMock, {
      conversation: {
        ...conversation,
        viewer_access: { can_post_messages: true, can_moderate_chat: true },
      },
    });
    item = (await screen.findByText("Student note")).closest(
      "li",
    ) as HTMLElement;
    expect(
      within(item).queryByRole("button", { name: "Edit" }),
    ).not.toBeInTheDocument();
    menu = await openMessageMenu(item);
    // MSG-SYNC-01: a moderator removes someone else's message ("Gỡ tin
    // nhắn"); "Unsend" is only for one's own.
    expect(
      within(menu).getByRole("menuitem", { name: "Remove message" }),
    ).toHaveClass("th-menu-item--danger");
    expect(
      within(menu).queryByRole("menuitem", { name: "Unsend" }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
  });

  it("inserts a picked emoji at the composer caret", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() => Promise.resolve(jsonResponse(page([]))));

    renderMessages(fetchMock);

    const composer = (await screen.findByRole("textbox", {
      name: "New message",
    })) as HTMLTextAreaElement;
    fireEvent.change(composer, { target: { value: "ab" } });
    composer.setSelectionRange(1, 1);
    fireEvent.select(composer);
    fireEvent.click(screen.getByRole("button", { name: "Emoji" }));
    const picker = screen.getByRole("dialog", { name: "Pick an emoji" });
    fireEvent.click(
      await within(picker).findByRole("button", { name: "grinning face" }),
    );
    expect(composer).toHaveValue("a😀b");
  });

  it("mentions known members by display name only", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(jsonResponse(page([message(1, "Hello teacher")]))),
      );

    renderMessages(fetchMock, { conversation });

    const composer = await screen.findByRole("textbox", {
      name: "New message",
    });
    await screen.findByText("Hello teacher");
    const trigger = screen.getByRole("button", { name: "Mention a member" });
    act(() => trigger.focus());
    fireEvent.keyDown(trigger, { key: "Enter" });
    const options = await screen.findAllByRole("menuitem");
    // MSG-AVATAR-SEARCH-CLASSIN-01: the avatar is a decorative silhouette,
    // so the item reads as the display name only.
    expect(options.map((option) => option.textContent)).toEqual([
      "TutorHub Student",
    ]);
    expect(
      options[0]?.querySelector(
        '.user-avatar--xs[aria-hidden="true"][data-avatar="default"] svg',
      ),
    ).not.toBeNull();
    expect(document.body.textContent).not.toContain("@example.com");
    fireEvent.click(options[0] as HTMLElement);
    await waitFor(() => expect(composer).toHaveValue("@TutorHub Student "));
  });

  it("stages uploads only where the server allows them and sends their ids", async () => {
    const attachment = {
      id: "30000000-0000-4000-8000-000000000001",
      conversation_id: conversationID,
      created_at: "2026-08-03T09:10:00Z",
      display_name: "notes.pdf",
      kind: "file" as const,
      media_type: "application/pdf",
      size_bytes: 8,
    };
    const sendRequests: Request[] = [];
    let uploads = 0;
    const fetchMock = vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "upload-csrf" });
      }
      if (url.pathname.endsWith("/attachments")) {
        uploads += 1;
        return jsonResponse(attachment, 201);
      }
      if (request.method === "POST") {
        sendRequests.push(request);
        return jsonResponse(
          {
            ...message(1, "", { own: true }),
            attachments: [attachment],
          },
          201,
        );
      }
      return jsonResponse(page([]));
    });

    renderMessages(fetchMock, {
      conversation: {
        ...conversation,
        kind: "room",
        media_space_id: "dd060149-e85d-43c2-98d0-110f6e3ead29",
        media_space_status: "open",
        participants: [],
        viewer_access: {
          can_post_messages: true,
          can_upload_attachments: true,
        },
      },
    });

    await screen.findByRole("textbox", { name: "New message" });
    const fileMenu = screen.getByRole("button", { name: "Send file" });
    act(() => fileMenu.focus());
    fireEvent.keyDown(fileMenu, { key: "Enter" });
    expect(
      await screen.findByRole("menuitem", { name: "Send from this device" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? fileMenu, { key: "Escape" });
    const input = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    fireEvent.change(input, {
      target: {
        files: [
          new File(["%PDF-1.4"], "notes.pdf", { type: "application/pdf" }),
        ],
      },
    });
    expect(await screen.findByText("8 B")).toBeInTheDocument();
    expect(uploads).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText("Message saved.")).toBeInTheDocument();
    await expect(sendRequests[0]?.clone().json()).resolves.toEqual({
      attachment_ids: [attachment.id],
      client_message_id: expect.any(String),
      content: "",
    });
  });

  describe("MSG-COMPOSER-TOOLS-01 composer tools", () => {
    const roomConversation: Conversation = {
      ...conversation,
      kind: "room",
      media_space_id: "dd060149-e85d-43c2-98d0-110f6e3ead29",
      media_space_status: "open",
      participants: [],
      viewer_access: { can_post_messages: true, can_upload_attachments: true },
    };
    const classConversation: Conversation = {
      ...conversation,
      class_id: "8f6b8a9e-31c7-4b8e-9d6f-0a0e3a1c2b11",
      kind: "class",
      participants: [],
    };

    function uploadingFetch(uploads: string[]) {
      return vi.fn().mockImplementation(async (request: Request) => {
        const url = new URL(request.url);
        if (url.pathname.endsWith("/api/v1/auth/csrf")) {
          return jsonResponse({ csrf_token: "tools-csrf" });
        }
        if (url.pathname.endsWith("/attachments")) {
          uploads.push(request.method);
          return jsonResponse(
            {
              conversation_id: conversationID,
              created_at: "2026-08-03T09:10:00Z",
              display_name: "notes.txt",
              id: `30000000-0000-4000-8000-00000000000${uploads.length}`,
              kind: "file",
              media_type: "text/plain",
              size_bytes: 5,
            },
            201,
          );
        }
        return jsonResponse(page([]));
      });
    }

    function stubDisplayMedia(getDisplayMedia: () => Promise<MediaStream>) {
      const spy = vi.fn(getDisplayMedia);
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getDisplayMedia: spy },
      });
      return spy;
    }

    afterEach(() => {
      Reflect.deleteProperty(navigator, "mediaDevices");
    });

    it("hides upload tools where the server forbids them but keeps class materials", async () => {
      stubDisplayMedia(() => Promise.reject(new Error("unused")));
      const fetchMock = vi
        .fn()
        .mockImplementation(() => Promise.resolve(jsonResponse(page([]))));

      renderMessages(fetchMock, { conversation: classConversation });
      await screen.findByRole("textbox", { name: "New message" });
      expect(
        screen.queryByRole("button", { name: /^Screenshot/ }),
      ).not.toBeInTheDocument();
      // Without upload access a one-item menu would be a wasted step.
      expect(
        screen.queryByRole("button", { name: "Send file" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Open class materials" }),
      ).toHaveAttribute(
        "href",
        `/app/classrooms/${classConversation.class_id}?tab=materials`,
      );
      expect(document.querySelector('input[type="file"]')).toBeNull();
    });

    it("offers no file or screenshot tools in a direct chat without upload access", async () => {
      stubDisplayMedia(() => Promise.reject(new Error("unused")));
      const fetchMock = vi
        .fn()
        .mockImplementation(() => Promise.resolve(jsonResponse(page([]))));

      renderMessages(fetchMock, { conversation });
      await screen.findByRole("textbox", { name: "New message" });
      expect(
        screen.queryByRole("button", { name: "Send file" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /^Screenshot/ }),
      ).not.toBeInTheDocument();
    });

    it("stages pasted and dropped files through the normal upload path", async () => {
      const uploads: string[] = [];
      renderMessages(uploadingFetch(uploads), {
        conversation: roomConversation,
      });
      const composer = await screen.findByRole("textbox", {
        name: "New message",
      });

      fireEvent.paste(composer, {
        clipboardData: {
          files: [new File(["hello"], "pasted.txt", { type: "text/plain" })],
          getData: () => "",
        },
      });
      await waitFor(() => expect(uploads).toHaveLength(1));
      expect(screen.getByText("pasted.txt")).toBeInTheDocument();

      const region = screen.getByRole("region", { name: "Message history" });
      const dataTransfer = {
        dropEffect: "none",
        files: [new File(["hello"], "dropped.txt", { type: "text/plain" })],
        types: ["Files"],
      };
      fireEvent.dragEnter(region, { dataTransfer });
      expect(region).toHaveAttribute("data-dragging", "true");
      fireEvent.drop(region, { dataTransfer });
      expect(region).not.toHaveAttribute("data-dragging");
      await waitFor(() => expect(uploads).toHaveLength(2));
      expect(screen.getByText("dropped.txt")).toBeInTheDocument();
    });

    it("hides the screenshot tool when the browser cannot capture the screen", async () => {
      const fetchMock = vi
        .fn()
        .mockImplementation(() => Promise.resolve(jsonResponse(page([]))));

      renderMessages(fetchMock, { conversation: roomConversation });
      await screen.findByRole("textbox", { name: "New message" });
      expect(
        screen.queryByRole("button", { name: /^Screenshot/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Send file" }),
      ).toBeInTheDocument();
    });

    it("announces a dismissed picker and offers retry after a capture failure", async () => {
      const getDisplayMedia = stubDisplayMedia(() =>
        Promise.reject(new DOMException("dismissed", "NotAllowedError")),
      );
      const fetchMock = vi
        .fn()
        .mockImplementation(() => Promise.resolve(jsonResponse(page([]))));

      renderMessages(fetchMock, { conversation: roomConversation });
      await screen.findByRole("textbox", { name: "New message" });
      const trigger = screen.getByRole("button", {
        name: "Screenshot (Ctrl+Alt+X)",
      });
      expect(trigger).toHaveAttribute("aria-keyshortcuts", "Control+Alt+X");
      act(() => trigger.focus());
      fireEvent.keyDown(trigger, { key: "Enter" });
      const items = await screen.findAllByRole("menuitem");
      expect(items.map((item) => item.textContent)).toEqual([
        "Take screenshotPick the screen, window or tab to capture",
        "Capture in 3 secondsLeaves out the TutorHub tab · time to switch to the window you want",
      ]);
      fireEvent.click(items[0] as HTMLElement);
      expect(
        await screen.findByText("Screenshot cancelled."),
      ).toBeInTheDocument();
      expect(getDisplayMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          audio: false,
          selfBrowserSurface: "include",
        }),
      );

      getDisplayMedia.mockImplementation(() =>
        Promise.reject(new Error("capture failed")),
      );
      fireEvent.keyDown(window, {
        altKey: true,
        code: "KeyX",
        ctrlKey: true,
        key: "x",
      });
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent("Could not take a screenshot.");
      expect(getDisplayMedia).toHaveBeenCalledTimes(2);
      fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
      await waitFor(() => expect(getDisplayMedia).toHaveBeenCalledTimes(3));
    });

    it("ignores AltGr+X so it can still type characters", async () => {
      const getDisplayMedia = stubDisplayMedia(() =>
        Promise.reject(new DOMException("dismissed", "NotAllowedError")),
      );
      const fetchMock = vi
        .fn()
        .mockImplementation(() => Promise.resolve(jsonResponse(page([]))));

      renderMessages(fetchMock, { conversation: roomConversation });
      await screen.findByRole("textbox", { name: "New message" });
      const altGraph = new KeyboardEvent("keydown", {
        altKey: true,
        bubbles: true,
        code: "KeyX",
        ctrlKey: true,
        key: "»",
      });
      Object.defineProperty(altGraph, "getModifierState", {
        value: (key: string) => key === "AltGraph",
      });
      act(() => {
        window.dispatchEvent(altGraph);
      });
      expect(getDisplayMedia).not.toHaveBeenCalled();
    });
  });

  describe("MSG-COMPOSER-TOOLS-01 cards", () => {
    const classConversation: Conversation = {
      ...conversation,
      class_id: "8f6b8a9e-31c7-4b8e-9d6f-0a0e3a1c2b11",
      kind: "class",
      participants: [],
    };
    const spaceID = "d3b3a0b2-6b5e-4f5e-9a51-1c0f0e6d2c11";

    function cardMessage(
      sequence: number,
      embed: unknown,
      own = false,
    ): Message {
      const base = message(sequence, "", { own });
      return { ...base, embed } as Message;
    }

    function capabilities(enabled: boolean) {
      return {
        can_manage_overrides: false,
        features: {
          classroom_media_rooms: { enabled },
          instant_study_rooms: { enabled },
        },
        operations: {},
        quotas: {},
        tenant_id: tenantID,
      };
    }

    function cardFetch(
      items: readonly Message[],
      options: {
        canStartSpace?: boolean;
        capabilitiesEnabled?: boolean;
        conversations?: Conversation[];
        requests?: Request[];
      } = {},
    ) {
      return vi.fn().mockImplementation(async (request: Request) => {
        const url = new URL(request.url);
        options.requests?.push(request.clone());
        if (url.pathname.endsWith("/api/v1/auth/csrf")) {
          return jsonResponse({ csrf_token: "cards-csrf" });
        }
        if (url.pathname.endsWith("/capabilities")) {
          return jsonResponse(
            capabilities(options.capabilitiesEnabled ?? false),
          );
        }
        if (
          url.pathname.endsWith("/api/v1/conversations") &&
          request.method === "GET"
        ) {
          return jsonResponse({
            items: options.conversations ?? [],
          } satisfies ConversationPage);
        }
        if (url.pathname.endsWith("/api/v1/conversations/direct")) {
          return jsonResponse(
            { ...conversation, id: "6f1f2c1e-2a51-4a5c-8f3c-0f6a3c2b1d10" },
            201,
          );
        }
        if (url.pathname.endsWith(`/api/v1/media/spaces/${spaceID}/start`)) {
          return jsonResponse({ id: spaceID, status: "open", version: 2 }, 200);
        }
        if (
          url.pathname.endsWith(`/api/v1/media/spaces/${spaceID}`) &&
          request.method === "GET"
        ) {
          return jsonResponse(
            {
              id: spaceID,
              status: "scheduled",
              version: 1,
              viewer_operations: { can_start: options.canStartSpace ?? true },
            },
            200,
          );
        }
        if (url.pathname.endsWith("/api/v1/media/spaces")) {
          return jsonResponse(
            {
              id: spaceID,
              status: "scheduled",
              version: 1,
              viewer_operations: { can_start: options.canStartSpace ?? true },
            },
            201,
          );
        }
        if (url.pathname.endsWith("/messages") && request.method === "POST") {
          return jsonResponse(
            cardMessage(9, { available: true, kind: "contact_card" }, true),
            201,
          );
        }
        return jsonResponse(page(items));
      });
    }

    it("renders contact cards from the server embed and opens a direct chat from them", async () => {
      const requests: Request[] = [];
      renderMessages(
        cardFetch(
          [
            cardMessage(1, {
              available: true,
              display_name: "Nguyễn Văn An",
              kind: "contact_card",
              user_id: "0d6e7a51-5d3c-4c1b-8a6f-7e8a9b0c1d2e",
            }),
            cardMessage(2, { available: false, kind: "contact_card" }),
            cardMessage(
              3,
              {
                available: true,
                display_name: "TutorHub Teacher",
                kind: "contact_card",
                user_id: teacherID,
              },
              true,
            ),
            message(4, "[Danh thiếp] Giả mạo Nhắn tin"),
          ],
          { requests },
        ),
        { conversation: classConversation },
      );

      const card = await screen.findByRole("region", {
        name: "Contact card for Nguyễn Văn An",
      });
      // The card shows the default avatar, never initials.
      expect(
        card.querySelector('.user-avatar[data-avatar="default"]'),
      ).not.toBeNull();
      expect(card).not.toHaveTextContent("NA");
      // MSG-CONTACT-CARD-PORTRAIT-01: the portrait and the engraved band are
      // decoration beside the name.
      expect(
        card.querySelector(
          '.conversation-card__portrait[aria-hidden="true"] .user-avatar',
        ),
      ).not.toBeNull();
      expect(
        card.querySelector('.conversation-card__band[aria-hidden="true"] path'),
      ).not.toBeNull();
      expect(within(card).getByText("Contact card")).toBeVisible();
      const unavailable = screen.getByRole("region", {
        name: "This person is no longer available",
      });
      expect(unavailable).not.toHaveTextContent("Message");
      // Nobody to show: the default portrait, and a band without engraving.
      expect(
        unavailable.querySelector('.user-avatar[data-avatar="default"]'),
      ).not.toBeNull();
      expect(
        unavailable.querySelector(".conversation-card__band path"),
      ).toBeNull();
      const own = screen.getByRole("region", {
        name: "Contact card for TutorHub Teacher",
      });
      expect(within(own).queryByRole("button")).not.toBeInTheDocument();
      expect(within(own).getByText("Your contact card")).toBeVisible();
      // Message text never produces an actionable card.
      expect(
        screen.getAllByRole("region", { name: /^Contact card for/ }),
      ).toHaveLength(2);

      fireEvent.click(within(card).getByRole("button", { name: "Message" }));
      await waitFor(() =>
        expect(
          requests.some((request) =>
            request.url.endsWith("/api/v1/conversations/direct"),
          ),
        ).toBe(true),
      );
      const direct = requests.find((request) =>
        request.url.endsWith("/api/v1/conversations/direct"),
      );
      await expect(direct?.json()).resolves.toEqual({
        source_message_id: "10000000-0000-4000-8000-000000000001",
      });
    });

    it("offers a retry on a failed contact card and drops the button without permission", async () => {
      const base = cardFetch([
        cardMessage(1, {
          available: true,
          display_name: "Nguyễn Văn An",
          kind: "contact_card",
          user_id: "0d6e7a51-5d3c-4c1b-8a6f-7e8a9b0c1d2e",
        }),
        cardMessage(2, {
          available: true,
          display_name: "Trần Thị Bình",
          kind: "contact_card",
          user_id: "1e7f8b62-6e4d-4d2c-9b70-8f9a0b1c2d3f",
        }),
      ]);
      const fetchMock = vi.fn(async (request: Request) => {
        const url = new URL(request.url);
        if (url.pathname.endsWith("/api/v1/conversations/direct")) {
          const body = (await request.clone().json()) as {
            source_message_id: string;
          };
          return body.source_message_id.endsWith("1")
            ? jsonResponse(
                { status: 500, title: "Server error", type: "about:blank" },
                500,
              )
            : jsonResponse(
                { status: 403, title: "Forbidden", type: "about:blank" },
                403,
              );
        }
        return (base as (request: Request) => Promise<Response>)(request);
      });
      renderMessages(fetchMock, { conversation: classConversation });

      const failing = await screen.findByRole("region", {
        name: "Contact card for Nguyễn Văn An",
      });
      fireEvent.click(within(failing).getByRole("button", { name: "Message" }));
      expect(await within(failing).findByRole("alert")).toHaveTextContent(
        "Something went wrong. Try again.",
      );
      expect(
        within(failing).getByRole("button", { name: "Try again" }),
      ).toBeVisible();

      const forbidden = screen.getByRole("region", {
        name: "Contact card for Trần Thị Bình",
      });
      fireEvent.click(
        within(forbidden).getByRole("button", { name: "Message" }),
      );
      expect(await within(forbidden).findByRole("alert")).toHaveTextContent(
        "You don't have permission to do this.",
      );
      expect(within(forbidden).queryByRole("button")).not.toBeInTheDocument();
    });

    it("shows the instant class countdown, join link and closed states", async () => {
      renderMessages(
        cardFetch([
          cardMessage(1, {
            ends_at: "2026-08-03T09:16:00Z",
            kind: "instant_class",
            media_space_id: spaceID,
            remaining_seconds: 592,
            status: "scheduled",
            title: "Ôn tập chương 3",
            viewer_can_join: true,
          }),
          cardMessage(2, {
            ends_at: "2026-08-03T09:16:00Z",
            kind: "instant_class",
            media_space_id: spaceID,
            remaining_seconds: 300,
            status: "open",
            title: "Không được mời",
            viewer_can_join: false,
          }),
          cardMessage(3, {
            ends_at: "2026-08-03T09:16:00Z",
            kind: "instant_class",
            media_space_id: spaceID,
            remaining_seconds: 0,
            status: "ended",
            title: "Đã xong",
            viewer_can_join: true,
          }),
        ]),
        { conversation: classConversation },
      );

      const live = await screen.findByRole("region", {
        name: "Instant class Ôn tập chương 3",
      });
      expect(within(live).getByText("09:52")).toBeInTheDocument();
      expect(
        within(live).getByText("Waiting for the host"),
      ).toBeInTheDocument();
      expect(
        within(live).getByRole("link", { name: "Join class" }),
      ).toHaveAttribute("href", `/app/media/spaces/${spaceID}/prejoin`);
      const notInvited = screen.getByRole("region", {
        name: "Instant class Không được mời",
      });
      expect(within(notInvited).queryByRole("link")).not.toBeInTheDocument();
      expect(notInvited).toHaveTextContent("You are not on this class list.");
      const ended = screen.getByRole("region", {
        name: "Instant class Đã xong",
      });
      expect(within(ended).queryByRole("link")).not.toBeInTheDocument();
      expect(ended).toHaveTextContent("Ended");
    });

    it("sends a contact card picked from you and your direct contacts", async () => {
      const requests: Request[] = [];
      const studentConversation: Conversation = {
        ...conversation,
        id: "a1b2c3d4-1111-4222-8333-944455566677",
      };
      renderMessages(
        cardFetch([], { conversations: [studentConversation], requests }),
        { conversation: classConversation },
      );
      await screen.findByRole("textbox", { name: "New message" });
      expect(
        screen.queryByRole("button", { name: "Instant class" }),
      ).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Share contact" }));
      const dialog = await screen.findByRole("dialog", {
        name: "Share a contact",
      });
      // You first, then the direct counterpart once the list loads.
      await waitFor(() =>
        expect(within(dialog).getAllByRole("radio")).toHaveLength(2),
      );
      expect(within(dialog).getAllByRole("radio")[0]).toHaveAccessibleName(
        /TutorHub Teacher/,
      );
      const send = within(dialog).getByRole("button", { name: "Send contact" });
      expect(send).toBeDisabled();
      fireEvent.change(
        within(dialog).getByRole("searchbox", { name: "Search contacts" }),
        {
          target: { value: "student" },
        },
      );
      fireEvent.click(
        within(dialog).getByRole("radio", { name: /TutorHub Student/ }),
      );
      // MSG-CONTACT-CARD-PORTRAIT-01: the preview is the card the thread will
      // show, without the recipients' action.
      const preview = within(dialog).getByRole("region", {
        name: /^Contact card for TutorHub Student/,
      });
      expect(preview).toHaveTextContent("Contact card");
      expect(
        preview.querySelector(".conversation-card__band path"),
      ).not.toBeNull();
      expect(within(preview).queryByRole("button")).not.toBeInTheDocument();
      fireEvent.click(send);
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
      const sent = requests.find(
        (request) =>
          request.method === "POST" && request.url.endsWith("/messages"),
      );
      await expect(sent?.json()).resolves.toEqual({
        client_message_id: expect.any(String),
        content: "",
        embed: { kind: "contact_card", user_id: studentID },
      });
    });

    it("creates an instant class, then shares it as a card", async () => {
      const requests: Request[] = [];
      renderMessages(cardFetch([], { capabilitiesEnabled: true, requests }), {
        conversation: classConversation,
      });
      fireEvent.click(
        await screen.findByRole("button", { name: "Instant class" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "15-minute instant class",
      });
      const name = within(dialog).getByRole("textbox", { name: "Class name" });
      expect(name).toHaveValue("15-minute instant class");
      fireEvent.click(within(dialog).getByRole("radio", { name: "30 min" }));
      expect(name).toHaveValue("30-minute instant class");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Clear class name" }),
      );
      fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "Enter a class name",
      );
      fireEvent.change(name, { target: { value: "Ôn thi cuối kỳ" } });
      fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
      expect(await screen.findByText("Class created.")).toBeInTheDocument();
      const created = requests.find((request) =>
        request.url.endsWith("/api/v1/media/spaces"),
      );
      await expect(created?.json()).resolves.toMatchObject({
        idempotency_key: expect.stringMatching(/^instant-class-/),
        source: {
          duration_minutes: 30,
          kind: "instant",
          timezone: expect.any(String),
          title: "Ôn thi cuối kỳ",
        },
      });
      const started = requests.find((request) =>
        request.url.endsWith(`/api/v1/media/spaces/${spaceID}/start`),
      );
      await expect(started?.json()).resolves.toMatchObject({
        expected_version: 1,
        idempotency_key: expect.stringMatching(/^instant-class-.*:start$/),
        reason_code: "product_launch",
      });
      const shared = requests.find(
        (request) =>
          request.method === "POST" && request.url.endsWith("/messages"),
      );
      await expect(shared?.json()).resolves.toEqual({
        client_message_id: expect.any(String),
        content: "",
        embed: { kind: "instant_class", media_space_id: spaceID },
      });
    });

    it("starts a still-scheduled instant class when the owner clicks Join class", async () => {
      const requests: Request[] = [];
      renderMessages(
        cardFetch(
          [
            cardMessage(1, {
              ends_at: "2026-08-03T09:16:00Z",
              kind: "instant_class",
              media_space_id: spaceID,
              remaining_seconds: 592,
              status: "scheduled",
              title: "Ôn tập nhanh",
              viewer_can_join: true,
            }),
          ],
          { canStartSpace: true, requests },
        ),
        { conversation: classConversation },
      );

      const card = await screen.findByRole("region", {
        name: "Instant class Ôn tập nhanh",
      });
      fireEvent.click(within(card).getByRole("link", { name: "Join class" }));
      await waitFor(() =>
        expect(
          requests.some((request) =>
            request.url.endsWith(`/api/v1/media/spaces/${spaceID}/start`),
          ),
        ).toBe(true),
      );
    });
  });
});

describe("MSG-AVATAR-SEARCH-CLASSIN-01 ConversationAvatar", () => {
  afterEach(() => cleanup());

  const classID = "8f6b8a9e-31c7-4b8e-9d6f-0a0e3a1c2b11";
  const spaceID = "d3b3a0b2-6b5e-4f5e-9a51-1c0f0e6d2c11";

  function coverOf(container: HTMLElement) {
    return container
      .querySelector(".conversation-avatar--cover > .class-cover-art")
      ?.getAttribute("data-cover");
  }

  it("draws a direct chat as the Zalo-style default avatar", () => {
    const { container } = render(
      <ConversationAvatar conversation={conversation} size="sm" />,
    );
    const avatar = container.firstElementChild;
    expect(avatar).toHaveClass(
      "user-avatar",
      "conversation-avatar",
      "conversation-avatar--sm",
    );
    expect(avatar).toHaveAttribute("aria-hidden", "true");
    expect(avatar).toHaveAttribute("data-avatar", "default");
    expect(avatar).toHaveTextContent("");
    expect(container.querySelector(".class-cover-art")).toBeNull();
  });

  it("draws a direct chat with peer_avatar_url as a photo avatar", () => {
    const { container } = render(
      <ConversationAvatar
        conversation={{
          ...conversation,
          peer_avatar_url: "/api/v1/users/peer-1/avatar?v=abcd1234",
        }}
        size="md"
      />,
    );
    const avatar = container.firstElementChild;
    expect(avatar).toHaveAttribute("data-avatar", "photo");
    const img = container.querySelector("img.user-avatar__photo");
    expect(img).toHaveAttribute(
      "src",
      "/api/v1/users/peer-1/avatar?v=abcd1234",
    );
  });

  it("uses the class cover for a class and for a room of that class", () => {
    const classView = render(
      <ConversationAvatar
        conversation={{ ...conversation, class_id: classID, kind: "class" }}
        coverTheme="coral-bay"
      />,
    );
    expect(coverOf(classView.container)).toBe("coral-bay");
    expect(
      classView.container.querySelector(".conversation-avatar__badge svg"),
    ).not.toBeNull();
    classView.unmount();

    const roomView = render(
      <ConversationAvatar
        conversation={{
          ...conversation,
          class_id: classID,
          kind: "room",
          media_space_id: spaceID,
        }}
        coverTheme="coral-bay"
        size="lg"
      />,
    );
    expect(coverOf(roomView.container)).toBe("coral-bay");
    expect(roomView.container.firstElementChild).toHaveClass(
      "conversation-avatar--room",
      "conversation-avatar--lg",
    );
    // No pastel video tile any more.
    expect(roomView.container.querySelector("[data-tone]")).toBeNull();
  });

  it("gives a standalone room a stable cover from its media space", () => {
    const standalone = {
      ...conversation,
      kind: "room" as const,
      media_space_id: spaceID,
    };
    const first = render(
      <ConversationAvatar
        conversation={standalone}
        // A class cover never applies to a room without a class.
        coverTheme="minimal-studio"
      />,
    );
    expect(coverOf(first.container)).toBe(defaultCoverTheme(spaceID));
    first.unmount();

    const withoutSpace = render(
      <ConversationAvatar
        conversation={{ ...standalone, media_space_id: undefined }}
      />,
    );
    expect(coverOf(withoutSpace.container)).toBe(
      defaultCoverTheme(conversationID),
    );
  });
});

describe("ConversationMessages stickers and blue mentions (MSG-STICKER-03, MSG-MENTION-BLUE-01)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
    sessionStorage.clear();
  });

  const tearsOfJoy = {
    id: "noto_animated:1f602",
    labels: { vi: "Cười ra nước mắt", en: "Tears of joy" },
    keywords: { vi: ["buồn cười"], en: ["lol"] },
    animated: true,
    asset: {
      animated_url: "/stickers/noto_animated/v1/1f602.webp",
      static_url: "/stickers/noto_animated/v1/1f602.static.webp",
      width: 160,
      height: 160,
    },
  };
  const stickerCatalog = {
    catalog_version: "2026-11-28.1",
    packs: [
      {
        id: "noto_animated",
        version: "v1",
        title: { vi: "Biểu cảm Noto", en: "Noto Animated" },
        attribution: {
          text: "Noto Emoji Animation by Google, licensed under CC BY 4.0.",
          license: "CC BY 4.0",
          url: "https://creativecommons.org/licenses/by/4.0/",
          notices_path: "/THIRD_PARTY_NOTICES.txt",
        },
        stickers: [tearsOfJoy],
      },
    ],
  };
  const availableEmbed = {
    kind: "sticker",
    available: true,
    sticker_id: tearsOfJoy.id,
    pack_id: "noto_animated",
    labels: tearsOfJoy.labels,
    asset: tearsOfJoy.asset,
  };

  function stickerMessage(sequence: number, embed: unknown, own = false) {
    return { ...message(sequence, "", { own }), embed } as Message;
  }

  function stickerFetch(
    items: readonly Message[],
    options: { requests?: Request[]; sendStatus?: number[] } = {},
  ) {
    let sends = 0;
    return vi.fn().mockImplementation(async (request: Request) => {
      const url = new URL(request.url);
      options.requests?.push(request.clone());
      if (url.pathname.endsWith("/api/v1/auth/csrf")) {
        return jsonResponse({ csrf_token: "sticker-csrf" });
      }
      if (url.pathname.endsWith("/capabilities")) {
        return jsonResponse({
          can_manage_overrides: false,
          features: { chat_stickers: { enabled: true } },
          operations: {},
          quotas: {},
          tenant_id: tenantID,
        });
      }
      if (url.pathname.endsWith("/api/v1/conversations/sticker-packs")) {
        return jsonResponse(stickerCatalog);
      }
      if (url.pathname.endsWith("/messages") && request.method === "POST") {
        const status = options.sendStatus?.[sends] ?? 201;
        sends += 1;
        if (status >= 400) {
          return jsonResponse(
            {
              code: "conversation_read_only",
              status,
              title: "Conversation is read only",
            },
            status,
          );
        }
        return jsonResponse(stickerMessage(9, availableEmbed, true), 201);
      }
      return jsonResponse(page(items));
    });
  }

  it("renders stickers without a bubble and removed stickers as a quiet card", async () => {
    renderMessages(
      stickerFetch([
        stickerMessage(1, availableEmbed, true),
        stickerMessage(2, { kind: "sticker", available: false }),
      ]),
      { conversation },
    );
    const image = await screen.findByRole("img", { name: "Tears of joy" });
    expect(image).toHaveAttribute("width", "140");
    expect(image).toHaveAttribute("height", "140");
    expect(image.closest(".conversation-message__bubble")).toHaveClass(
      "conversation-message__bubble--sticker",
    );
    expect(
      screen.getByText("Sticker is no longer available"),
    ).toBeInTheDocument();
    // Sticker messages are immutable: no edit action. A live sticker can be
    // forwarded; a removed one has nothing left to share.
    const own = image.closest("li") as HTMLElement;
    expect(within(own).queryByRole("button", { name: /edit/i })).toBeNull();
    expect(within(own).getByRole("button", { name: "Forward" })).toBeVisible();
    const removed = screen
      .getByText("Sticker is no longer available")
      .closest("li") as HTMLElement;
    expect(
      within(removed).queryByRole("button", { name: "Forward" }),
    ).toBeNull();
  });

  it("sends a picked sticker as its own message, keeps the draft and retries with the same key", async () => {
    const requests: Request[] = [];
    renderMessages(stickerFetch([], { requests, sendStatus: [409, 201] }), {
      conversation,
    });
    const composer = await screen.findByRole("textbox", {
      name: "New message",
    });
    fireEvent.change(composer, { target: { value: "Bài 3 đáp án là" } });
    fireEvent.click(screen.getByRole("button", { name: "Emoji" }));
    fireEvent.click(await screen.findByRole("tab", { name: "Sticker" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Tears of joy" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't send the Tears of joy sticker.");
    expect(composer).toHaveValue("Bài 3 đáp án là");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(
        requests.filter(
          (request) =>
            request.method === "POST" && request.url.endsWith("/messages"),
        ),
      ).toHaveLength(2),
    );
    const bodies = await Promise.all(
      requests
        .filter(
          (request) =>
            request.method === "POST" && request.url.endsWith("/messages"),
        )
        .map((request) => request.json()),
    );
    expect(bodies[0]).toEqual({
      client_message_id: expect.any(String),
      content: "",
      embed: { kind: "sticker", sticker_id: "noto_animated:1f602" },
    });
    expect(bodies[1]).toEqual(bodies[0]);
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(composer).toHaveValue("Bài 3 đáp án là");
  });

  it("paints known @names blue in sent bubbles but not inside emails", async () => {
    renderMessages(
      stickerFetch([
        message(1, "@TutorHub Teacher làm xong rồi, mail ta@example.com nhé"),
      ]),
      { conversation },
    );
    await screen.findByText(/làm xong rồi/);
    const mentions = document.querySelectorAll(
      ".conversation-message .conversation-mention",
    );
    expect([...mentions].map((node) => node.textContent)).toEqual([
      "@TutorHub Teacher",
    ]);
  });

  it("paints @names blue inside the composer through an aria-hidden mirror", async () => {
    renderMessages(stickerFetch([]), { conversation });
    const composer = await screen.findByRole("textbox", {
      name: "New message",
    });
    expect(
      screen.queryByTestId("conversation-composer-mirror"),
    ).not.toBeInTheDocument();
    fireEvent.change(composer, {
      target: { value: "@TutorHub Student làm xong đốt hết bao nhiêu?" },
    });
    const mirror = screen.getByTestId("conversation-composer-mirror");
    expect(mirror).toHaveAttribute("aria-hidden", "true");
    expect(mirror.querySelector(".conversation-mention")).toHaveTextContent(
      "@TutorHub Student",
    );
    expect(mirror).toHaveTextContent(
      "@TutorHub Student làm xong đốt hết bao nhiêu?",
    );
    expect(composer).toHaveAttribute("spellcheck", "false");
    expect(composer).toHaveValue(
      "@TutorHub Student làm xong đốt hết bao nhiêu?",
    );
    expect(composer.parentElement).toHaveAttribute("data-mentions", "true");

    fireEvent.change(composer, { target: { value: "không nhắc ai" } });
    expect(
      screen.queryByTestId("conversation-composer-mirror"),
    ).not.toBeInTheDocument();
    expect(composer).not.toHaveAttribute("spellcheck");
  });
});

// ---- MSG-ACTIONS-ZALO-01: Zalo × Telegram message actions -----------------

const threadStateKey = `tutorhub:chat-thread-state:v1:${tenantID}:${teacherID}:${conversationID}`;

/** A small Core API: list, send, unsend and read, with every request kept. */
function threadFetch(
  initial: readonly Message[],
  options: {
    /** MSG-SYNC-01: a problem body to fail one DELETE with. */
    deleteProblem?: (
      id: string | undefined,
    ) => (Record<string, unknown> & { status: number }) | null;
    /** MSG-SYNC-02: a problem body to fail one reaction POST with. */
    reactionProblem?: (
      body: Record<string, unknown>,
    ) => (Record<string, unknown> & { status: number }) | null;
    /** MSG-SYNC-02: the "who reacted" pages, per request URL. */
    reactors?: (
      url: URL,
    ) =>
      MessageReactionListPage | (Record<string, unknown> & { status: number });
    requests?: Request[];
    /** MSG-SYNC-03: a problem body to fail one pin PUT with. */
    pinProblem?: (
      body: Record<string, unknown>,
    ) => (Record<string, unknown> & { status: number }) | null;
    /** MSG-SYNC-04: a problem body to fail one viewer-marks PUT with. */
    marksProblem?: (
      body: Record<string, unknown>,
    ) => (Record<string, unknown> & { status: number }) | null;
    unreadCount?: number;
  } = {},
) {
  let current = [...initial];
  let pinClock = 0;
  // MSG-SYNC-04: the viewer's own marks, projected on reads like the server
  // (hidden messages are left out, a reply to one says only "hidden").
  const marks = new Map<string, { hidden: boolean; starredAt?: string }>();
  let markClock = 0;
  const projectMarks = (item: Message): Message => {
    if (item.state !== "active") return item;
    const starredAt = marks.get(item.id)?.starredAt;
    const replyHidden =
      item.reply_to && marks.get(item.reply_to.message_id)?.hidden;
    return {
      ...item,
      ...(starredAt
        ? { viewer_marks: { starred: true, starred_at: starredAt } }
        : {}),
      ...(replyHidden && item.reply_to
        ? {
            reply_to: {
              message_id: item.reply_to.message_id,
              state: "hidden" as const,
            },
          }
        : {}),
    };
  };
  const visible = () =>
    current
      .filter((item) => !marks.get(item.id)?.hidden)
      .map((item) => projectMarks(item));
  const teacher = { display_name: "TutorHub Teacher", user_id: teacherID };
  const replacePoll = (id: string, poll: PollEmbed) => {
    current = current.map((item) =>
      item.id === id && item.state === "active" ? { ...item, poll } : item,
    );
    return poll;
  };
  const mock = vi.fn().mockImplementation(async (request: Request) => {
    options.requests?.push(request.clone());
    const url = new URL(request.url);
    if (url.pathname.endsWith("/api/v1/auth/csrf")) {
      return jsonResponse({ csrf_token: "zalo-csrf" });
    }
    // MSG-SYNC-04: the viewer's stars and "delete for me" marks.
    if (
      url.pathname.endsWith(`/conversations/${conversationID}/viewer-marks`)
    ) {
      if (request.method === "GET") {
        return jsonResponse({
          items: visible()
            .flatMap((item) =>
              item.state === "active" && item.viewer_marks
                ? [
                    {
                      attachment_count: item.attachments?.length ?? 0,
                      author: item.author,
                      created_at: item.created_at,
                      excerpt: item.poll?.question ?? item.content,
                      kind: item.poll ? ("poll" as const) : ("text" as const),
                      message_id: item.id,
                      ...(item.poll ? { poll: item.poll } : {}),
                      sequence: item.sequence,
                      starred_at: item.viewer_marks.starred_at,
                    },
                  ]
                : [],
            )
            .sort((left, right) =>
              right.starred_at.localeCompare(left.starred_at),
            ),
        });
      }
      const body = (await request.clone().json()) as {
        hidden?: boolean;
        message_ids: string[];
        starred?: boolean;
      };
      const problem = options.marksProblem?.(body);
      if (problem) return jsonResponse(problem, problem.status);
      markClock += 1;
      const items = body.message_ids.map((id) => {
        const previous = marks.get(id) ?? { hidden: false };
        const hidden = body.hidden ?? previous.hidden;
        const starred =
          !hidden && (body.starred ?? Boolean(previous.starredAt));
        const next = {
          hidden,
          ...(starred
            ? {
                starredAt:
                  previous.starredAt ??
                  `2026-08-03T11:00:${String(markClock).padStart(2, "0")}Z`,
              }
            : {}),
        };
        marks.set(id, next);
        return {
          hidden,
          message_id: id,
          starred,
          ...(next.starredAt ? { starred_at: next.starredAt } : {}),
        };
      });
      return jsonResponse({ items, marks_cursor: `thmarksv1_${markClock}` });
    }
    // MSG-SYNC-03: shared pins (10 at most, newest first) and server polls.
    if (
      request.method === "GET" &&
      url.pathname.endsWith(`/conversations/${conversationID}/pins`)
    ) {
      const items: PinnedMessageItem[] = visible()
        .flatMap((item) =>
          item.state === "active" && item.pinned
            ? [
                {
                  attachment_count: item.attachments?.length ?? 0,
                  author: item.author,
                  created_at: item.created_at,
                  excerpt: item.poll?.question ?? item.content,
                  kind: item.poll ? ("poll" as const) : ("text" as const),
                  message_id: item.id,
                  pinned_at: item.pinned.pinned_at,
                  ...(item.pinned.pinned_by
                    ? { pinned_by: item.pinned.pinned_by }
                    : {}),
                  sequence: item.sequence,
                },
              ]
            : [],
        )
        .sort((left, right) => right.pinned_at.localeCompare(left.pinned_at));
      return jsonResponse({ items });
    }
    if (
      request.method === "GET" &&
      url.pathname.endsWith(`/conversations/${conversationID}/polls`)
    ) {
      return jsonResponse({
        items: visible()
          .flatMap((item) =>
            item.state === "active" && item.poll
              ? [
                  {
                    author: item.author,
                    created_at: item.created_at,
                    message_id: item.id,
                    poll: item.poll,
                    sequence: item.sequence,
                  },
                ]
              : [],
          )
          .sort((left, right) => right.sequence - left.sequence),
      });
    }
    const pinPath = /\/messages\/([^/]+)\/pin$/.exec(url.pathname);
    if (pinPath && request.method === "PUT") {
      const body = (await request.clone().json()) as { pinned: boolean };
      const problem = options.pinProblem?.(body);
      if (problem) return jsonResponse(problem, problem.status);
      const id = pinPath[1] ?? "";
      let result: Record<string, unknown> = { message_id: id };
      current = current.map((item) => {
        if (item.id !== id || item.state !== "active") return item;
        const { pinned: previous, ...rest } = item;
        if (!body.pinned) return rest;
        pinClock += 1;
        const pinned = previous ?? {
          pinned_at: `2026-08-03T10:00:${String(pinClock).padStart(2, "0")}Z`,
          pinned_by: teacher,
        };
        result = { message_id: id, pinned };
        return { ...rest, pinned };
      });
      return jsonResponse(result);
    }
    const pollPath =
      /\/messages\/([^/]+)\/poll\/(vote|options|close|voters)$/.exec(
        url.pathname,
      );
    if (pollPath) {
      const id = pollPath[1] ?? "";
      const target = current.find((item) => item.id === id);
      if (!target || target.state !== "active" || !target.poll) {
        return jsonResponse({ code: "message_not_found", status: 404 }, 404);
      }
      const poll = target.poll;
      if (pollPath[2] === "voters") {
        return jsonResponse({
          items: [],
          ...(poll.tally.mine.length > 0
            ? {
                viewer: {
                  active_member: true,
                  display_name: teacher.display_name,
                  option_indexes: poll.tally.mine,
                  user_id: teacherID,
                  voted_at: "2026-08-03T10:00:00Z",
                },
              }
            : {}),
        });
      }
      if (pollPath[2] === "close") {
        return jsonResponse(
          replacePoll(id, {
            ...poll,
            close_reason: "manual",
            state: "closed",
            viewer: { ...poll.viewer, can_close: false, can_vote: false },
          }),
        );
      }
      const body = (await request.clone().json()) as {
        label?: string;
        option_indexes?: number[];
      };
      if (pollPath[2] === "options") {
        const index = poll.options.length;
        return jsonResponse(
          replacePoll(id, {
            ...poll,
            options: [
              ...poll.options,
              { added_by_member: true, index, label: body.label ?? "" },
            ],
            tally: {
              ...poll.tally,
              ...(poll.tally.counts
                ? { counts: [...poll.tally.counts, 0] }
                : {}),
            },
          }),
        );
      }
      const mine = [...(body.option_indexes ?? [])].sort((a, b) => a - b);
      const before = poll.tally.mine;
      const counts = poll.options.map(
        (_, index) =>
          (poll.tally.counts?.[index] ?? 0) -
          (before.includes(index) ? 1 : 0) +
          (mine.includes(index) ? 1 : 0),
      );
      return jsonResponse(
        replacePoll(id, {
          ...poll,
          tally: {
            counts,
            mine,
            visible: true,
            voters:
              poll.tally.voters -
              (before.length > 0 ? 1 : 0) +
              (mine.length > 0 ? 1 : 0),
          },
          viewer: { ...poll.viewer, has_voted: mine.length > 0 },
        }),
      );
    }
    // MSG-SYNC-02: a Core API that accumulates the viewer's taps (99 cap),
    // keeps other members' taps and projects them on the listed messages.
    const reactionPath = /\/messages\/([^/]+)\/reactions$/.exec(url.pathname);
    if (reactionPath && request.method === "GET") {
      const result = options.reactors?.(url) ?? { items: [] };
      return "status" in result && typeof result.status === "number"
        ? jsonResponse(result, result.status)
        : jsonResponse(result);
    }
    if (reactionPath && request.method === "POST") {
      const body = (await request.clone().json()) as Record<string, unknown>;
      const problem = options.reactionProblem?.(body);
      if (problem) return jsonResponse(problem, problem.status);
      const id = reactionPath[1];
      const target = current.find((item) => item.id === id);
      if (!target || target.state !== "active") {
        return jsonResponse({ code: "message_deleted", status: 409 }, 409);
      }
      const base = target.reactions;
      const mine: Record<string, number> = { ...(base?.mine.counts ?? {}) };
      const others: Record<string, number> = {};
      for (const [key, count] of Object.entries(base?.counts ?? {})) {
        const left = (count ?? 0) - (mine[key] ?? 0);
        if (left > 0) others[key] = left;
      }
      let last = base?.mine.last as string | undefined;
      let applied: number | undefined;
      if (body.operation === "add") {
        const used = Object.values(mine).reduce((sum, count) => sum + count, 0);
        applied = Math.min(Number(body.taps), 99 - used);
        if (applied > 0) {
          const key = String(body.reaction_key);
          mine[key] = (mine[key] ?? 0) + applied;
          last = key;
        }
      } else {
        for (const key of Object.keys(mine)) delete mine[key];
        last = undefined;
      }
      const counts: Record<string, number> = { ...others };
      for (const [key, count] of Object.entries(mine)) {
        counts[key] = (counts[key] ?? 0) + count;
      }
      const total = Object.values(counts).reduce(
        (sum, count) => sum + count,
        0,
      );
      const summary = {
        counts,
        mine: last ? { counts: mine, last } : { counts: mine },
        total,
      } as MessageReactionsSummary;
      current = current.map((item) => {
        if (item.id !== id || item.state !== "active") return item;
        const { reactions: _previous, ...rest } = item;
        void _previous;
        return total > 0 ? { ...rest, reactions: summary } : rest;
      });
      return jsonResponse(
        applied === undefined ? summary : { ...summary, applied_taps: applied },
      );
    }
    if (url.pathname.endsWith("/read")) {
      const newest = current[current.length - 1];
      return jsonResponse({
        last_read_message_id: newest?.id,
        last_read_sequence: newest?.sequence ?? 0,
        updated_at: "2026-08-03T09:09:00Z",
      });
    }
    if (request.method === "POST" && url.pathname.endsWith("/messages")) {
      const body = (await request.clone().json()) as {
        client_message_id: string;
        content: string;
        embed?: PollEmbedInput;
      };
      let sent: Message = {
        ...message(current.length + 1, body.content, { own: true }),
        client_message_id: body.client_message_id,
      };
      // MSG-SYNC-03: a poll embed becomes the reader's poll projection.
      const embed = body.embed;
      if (embed?.kind === "poll" && sent.state === "active") {
        sent = {
          ...sent,
          poll: {
            allow_member_options: embed.allow_member_options,
            allow_multiple: embed.allow_multiple,
            available: true,
            hide_results_until_voted: embed.hide_results_until_voted,
            kind: "poll",
            options: embed.options.map((label, index) => ({
              added_by_member: false,
              index,
              label,
            })),
            question: embed.question,
            state: "open",
            tally: {
              counts: embed.options.map(() => 0),
              mine: [],
              visible: true,
              voters: 0,
            },
            viewer: {
              can_add_option: embed.allow_member_options,
              can_close: true,
              can_view_voters: embed.voter_visibility !== "anonymous",
              can_vote: true,
              has_voted: false,
            },
            voter_visibility: embed.voter_visibility,
          },
          ...(embed.pin_on_create
            ? {
                pinned: {
                  pinned_at: "2026-08-03T10:00:00Z",
                  pinned_by: teacher,
                },
              }
            : {}),
        };
      }
      current = [...current, sent];
      return jsonResponse(sent, 201);
    }
    if (request.method === "DELETE") {
      const id = url.pathname.split("/").pop();
      const target = current.find((item) => item.id === id);
      if (!target) return jsonResponse({ code: "not_found" }, 404);
      const problem = options.deleteProblem?.(id);
      if (problem) return jsonResponse(problem, problem.status);
      const deleted: Message = {
        id: target.id,
        conversation_id: target.conversation_id,
        client_message_id: target.client_message_id,
        sequence: target.sequence,
        author: target.author,
        created_at: target.created_at,
        updated_at: "2026-08-03T09:09:00Z",
        deleted_at: "2026-08-03T09:09:00Z",
        // MSG-SYNC-01: removing someone else's message is moderation.
        deletion_kind:
          target.author.user_id === teacherID ? "recalled" : "moderated",
        state: "deleted",
        version: target.version + 1,
      };
      current = current.map((item) => (item.id === id ? deleted : item));
      return jsonResponse(deleted);
    }
    return jsonResponse(
      page([...visible()].reverse(), {
        unreadCount: options.unreadCount ?? 0,
      }),
    );
  });
  // renderMessages leaves /pins, /polls and /viewer-marks to this mock.
  return Object.assign(mock, { servesSharedBoard: true });
}

/** MSG-SYNC-03: the JSON bodies of requests matching a method and suffix. */
async function requestBodies(
  requests: readonly Request[],
  method: string,
  suffix: string,
) {
  return Promise.all(
    requests
      .filter(
        (request) =>
          request.method === method &&
          new URL(request.url).pathname.endsWith(suffix),
      )
      .map(
        (request) => request.clone().json() as Promise<Record<string, unknown>>,
      ),
  );
}

/** MSG-SYNC-02: the reaction deltas the thread posted, in order. */
async function reactionBodies(requests: readonly Request[]) {
  return Promise.all(
    requests
      .filter(
        (request) =>
          request.method === "POST" &&
          new URL(request.url).pathname.endsWith("/reactions"),
      )
      .map(
        (request) => request.clone().json() as Promise<Record<string, unknown>>,
      ),
  );
}

/** An active message that already carries server-projected reactions. */
function reactedMessage(
  sequence: number,
  content: string,
  reactions: MessageReactionsSummary,
): Message {
  const base = message(sequence, content);
  if (base.state !== "active")
    throw new Error("reactions need an active message");
  return { ...base, reactions };
}

/**
 * MSG-SYNC-05C: jsdom has no Element.scrollTo. Records the calls made on
 * the thread scroller (`this`), so a jump is proven to move only it.
 */
function stubThreadScroll() {
  const scrollTo = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value: scrollTo,
    writable: true,
  });
  const restore = () => {
    delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo;
  };
  onTestFinished(restore);
  return {
    restore,
    scrollTo,
    /** Options of every call made on `.conversation-messages__scroller`. */
    scrollerCalls: () =>
      scrollTo.mock.calls
        .filter((_call, index) =>
          (scrollTo.mock.contexts[index] as Element | undefined)?.matches?.(
            ".conversation-messages__scroller",
          ),
        )
        .map(([options]) => options as ScrollToOptions),
  };
}

async function rowOf(text: string) {
  return (await screen.findByText(text, { exact: true })).closest(
    "li",
  ) as HTMLElement;
}

describe("ConversationMessages Zalo actions (MSG-ACTIONS-ZALO-01)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    resetViewerHiddenSnapshotsForTests();
  });

  function stubClipboard() {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    return writeText;
  }

  it("reacts like Zalo: taps show at once, batch into one delta per key and ✕ clears on the server", async () => {
    const note = message(1, "Pro giá sao Shop");
    const requests: Request[] = [];
    renderMessages(threadFetch([note], { requests }));
    const item = await rowOf("Pro giá sao Shop");
    const trigger = within(item).getByRole("button", {
      name: "React with Like",
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAccessibleDescription(
      "Hover, press and hold, or press Arrow Up to pick another reaction.",
    );

    // MSG-REACT-ZALO-02: a click sends Zalo's quick 👍; every click adds one
    // and shows at once (MSG-SYNC-02: before the server answers).
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(
      within(item).queryByRole("group", { name: "Choose a reaction" }),
    ).not.toBeInTheDocument();
    let badge = within(item).getByRole("button", {
      name: "2 reactions 👍. See who reacted",
    });
    expect(badge).toHaveTextContent("👍2");
    expect(trigger).toHaveTextContent("👍");
    expect(screen.getByText("Reacted with Like.")).toBeInTheDocument();
    expect(await reactionBodies(requests)).toEqual([]);

    // Arrow Up opens the six-reaction bar on the quick reaction.
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    const picker = within(item).getByRole("group", {
      name: "Choose a reaction",
    });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const options = within(picker).getAllByRole("button");
    expect(options.map((option) => option.getAttribute("aria-label"))).toEqual([
      "Like",
      "Love",
      "Haha",
      "Wow",
      "Sad",
      "Angry",
      "Remove reaction",
    ]);
    expect(options.slice(0, 6).map((option) => option.textContent)).toEqual([
      "👍",
      "❤️",
      "🤣",
      "😮",
      "😭",
      "😡",
    ]);
    await waitFor(() => expect(options[0]).toHaveFocus());
    fireEvent.keyDown(options[0] as HTMLElement, { key: "ArrowRight" });
    expect(options[1]).toHaveFocus();

    fireEvent.click(within(picker).getByRole("button", { name: "Love" }));
    expect(picker).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    // The round button now sends and shows the last reaction.
    expect(trigger).toHaveAccessibleName("React with Love");
    expect(trigger).toHaveTextContent("❤️");
    fireEvent.click(trigger);
    badge = within(item).getByRole("button", {
      name: "4 reactions 👍❤️. See who reacted",
    });
    expect(badge).toHaveTextContent("👍❤️4");

    // One idempotent delta per key, sent one at a time after 300 ms.
    await waitFor(async () =>
      expect(await reactionBodies(requests)).toHaveLength(2),
    );
    const [likes, loves] = await reactionBodies(requests);
    expect(likes).toMatchObject({
      operation: "add",
      reaction_key: "like",
      taps: 2,
    });
    expect(loves).toMatchObject({
      operation: "add",
      reaction_key: "love",
      taps: 2,
    });
    expect(likes?.client_mutation_id).not.toBe(loves?.client_mutation_id);
    await waitFor(() =>
      expect(
        within(item).getByRole("button", {
          name: "4 reactions 👍❤️. See who reacted",
        }),
      ).toBeInTheDocument(),
    );

    // Escape closes the bar and returns focus to the round button.
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    const reopened = within(item).getByRole("group", {
      name: "Choose a reaction",
    });
    fireEvent.keyDown(reopened, { key: "Escape" });
    expect(reopened).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    // Zalo's ✕ at the end of the bar takes every reaction back.
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    fireEvent.click(
      within(item).getByRole("button", { name: "Remove reaction" }),
    );
    expect(
      within(item).queryByRole("button", { name: /See who reacted/ }),
    ).not.toBeInTheDocument();
    expect(trigger).toHaveAccessibleName("React with Like");
    expect(trigger).toHaveFocus();
    expect(screen.getByText("Reaction removed.")).toBeInTheDocument();
    await waitFor(async () =>
      expect(await reactionBodies(requests)).toHaveLength(3),
    );
    expect((await reactionBodies(requests))[2]).toEqual({
      client_mutation_id: expect.any(String),
      operation: "clear",
    });
    // Reactions are server-synced: nothing is kept on the device.
    expect(localStorage.getItem(threadStateKey)).toBeNull();
  });

  it("opens Zalo's who-reacted sheet from the badge, pins You and pages other members", async () => {
    const note = reactedMessage(1, "Ai đi học thêm?", {
      counts: { like: 1, love: 1 },
      mine: { counts: {} },
      total: 2,
    });
    const listed: URL[] = [];
    const requests: Request[] = [];
    renderMessages(
      threadFetch([note], {
        requests,
        reactors: (url) => {
          listed.push(url);
          const love = {
            active_member: true,
            counts: { love: 1 },
            display_name: "TutorHub Student",
            total: 1,
            user_id: studentID,
          };
          return url.searchParams.get("reaction_key") === "love"
            ? { items: [love] }
            : {
                items: [
                  love,
                  { active_member: false, counts: { like: 1 }, total: 1 },
                ],
              };
        },
      }),
    );
    const item = await rowOf("Ai đi học thêm?");
    const trigger = within(item).getByRole("button", {
      name: "React with Like",
    });
    fireEvent.click(trigger);
    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    fireEvent.click(within(item).getByRole("button", { name: "Love" }));
    fireEvent.click(trigger);

    const badge = within(item).getByRole("button", {
      name: "5 reactions ❤️👍. See who reacted",
    });
    expect(badge).toHaveAttribute("aria-haspopup", "dialog");
    fireEvent.click(badge);
    let dialog = await screen.findByRole("dialog", { name: "Reactions" });
    const tabs = within(dialog).getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-label"))).toEqual([
      "All, 5 reactions",
      "Love 3",
      "Like 2",
    ]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    const panel = within(dialog).getByRole("tabpanel");
    expect(within(panel).getByText("You")).toBeVisible();
    expect(
      within(panel).getByRole("img", { name: "Love 2, Like 1" }),
    ).toBeInTheDocument();
    expect(await within(panel).findByText("TutorHub Student")).toBeVisible();
    expect(within(panel).getByText("Former member")).toBeVisible();
    const names = within(panel)
      .getAllByRole("listitem")
      .map(
        (row) => row.querySelector(".chat-reaction-person__name")?.textContent,
      );
    expect(names).toEqual(["You", "TutorHub Student", "Former member"]);

    // Arrow keys move between tabs and filter the list on the server.
    act(() => (tabs[0] as HTMLElement).focus());
    fireEvent.keyDown(tabs[0] as HTMLElement, { key: "ArrowDown" });
    expect(tabs[1]).toHaveAttribute("aria-selected", "true");
    expect(tabs[1]).toHaveFocus();
    expect(
      within(panel).getByRole("img", { name: "Love 2" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(panel).queryByText("Former member"),
      ).not.toBeInTheDocument(),
    );
    expect(listed.map((url) => url.searchParams.get("reaction_key"))).toEqual([
      null,
      "love",
    ]);
    expect(listed.every((url) => url.searchParams.get("limit") === "30")).toBe(
      true,
    );

    // Closing returns to the badge that opened the sheet.
    const closeButtons = within(dialog).getAllByRole("button", {
      name: "Close",
    });
    fireEvent.click(closeButtons[closeButtons.length - 1] as HTMLElement);
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Reactions" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(badge).toHaveFocus());

    // Taking the reactions back from the "You" row lands on the round
    // button; other members' reactions stay on the badge.
    fireEvent.click(badge);
    dialog = await screen.findByRole("dialog", { name: "Reactions" });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove your reactions" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Reactions" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(item).getByRole("button", {
        name: "2 reactions 👍❤️. See who reacted",
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(item).getByRole("button", { name: "React with Like" }),
      ).toHaveFocus(),
    );
    await waitFor(async () =>
      expect((await reactionBodies(requests)).at(-1)).toMatchObject({
        operation: "clear",
      }),
    );
  });

  it("rolls back to the server reactions and explains when the server rejects a tap", async () => {
    const requests: Request[] = [];
    renderMessages(
      threadFetch([message(1, "Tin sắp bị thu hồi")], {
        reactionProblem: () => ({
          code: "message_deleted",
          status: 409,
          title: "Message recalled",
          type: "about:blank",
        }),
        requests,
      }),
    );
    const item = await rowOf("Tin sắp bị thu hồi");
    fireEvent.click(
      within(item).getByRole("button", { name: "React with Like" }),
    );
    expect(
      within(item).getByRole("button", {
        name: "1 reactions 👍. See who reacted",
      }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This message was recalled, so it can't take reactions.",
    );
    expect(
      within(item).queryByRole("button", { name: /See who reacted/ }),
    ).not.toBeInTheDocument();
    expect(
      within(item).getByRole("button", { name: "React with Like" }),
    ).not.toHaveAttribute("data-reacted");
    // A rejected delta is not retried.
    expect(await reactionBodies(requests)).toHaveLength(1);
  });

  it("stops at 99 taps and announces it", async () => {
    const requests: Request[] = [];
    renderMessages(
      threadFetch(
        [
          reactedMessage(1, "Đủ lượt", {
            counts: { like: 98 },
            mine: { counts: { like: 98 }, last: "like" },
            total: 98,
          }),
        ],
        { requests },
      ),
    );
    const item = await rowOf("Đủ lượt");
    const trigger = within(item).getByRole("button", {
      name: "React with Like",
    });
    expect(trigger).toHaveAttribute("data-reacted", "true");
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    fireEvent.click(trigger);
    expect(
      within(item).getByRole("button", {
        name: "99 reactions 👍. See who reacted",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Reached the maximum of 99 taps"),
    ).toBeInTheDocument();
    await waitFor(async () =>
      expect(await reactionBodies(requests)).toHaveLength(1),
    );
    expect((await reactionBodies(requests))[0]).toMatchObject({
      operation: "add",
      reaction_key: "like",
      taps: 1,
    });
  });

  it("locks reacting when can_react_messages is false but keeps who-reacted", async () => {
    renderMessages(
      threadFetch(
        [
          reactedMessage(1, "Lớp đã lưu trữ", {
            counts: { wow: 2 },
            mine: { counts: {} },
            total: 2,
          }),
        ],
        {
          reactors: () => ({
            items: [
              {
                active_member: true,
                counts: { wow: 2 },
                display_name: "TutorHub Student",
                total: 2,
                user_id: studentID,
              },
            ],
          }),
        },
      ),
      {
        canPostMessages: false,
        conversation: {
          ...conversation,
          viewer_access: {
            can_post_messages: false,
            can_react_messages: false,
          },
        },
      },
    );
    const item = await rowOf("Lớp đã lưu trữ");
    expect(
      within(item).queryByRole("button", { name: /^React with/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(item).getByRole("button", {
        name: "2 reactions 😮. See who reacted",
      }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Reactions" });
    expect(
      within(dialog).queryByRole("button", { name: "Remove your reactions" }),
    ).not.toBeInTheDocument();
    expect(await within(dialog).findByText("TutorHub Student")).toBeVisible();
    expect(within(dialog).queryByText("You")).not.toBeInTheDocument();
  });

  it("keeps reacting while room posting is paused (D7)", async () => {
    const requests: Request[] = [];
    renderMessages(
      threadFetch([message(1, "Chat đang tạm khóa")], { requests }),
      {
        canPostMessages: false,
        conversation: {
          ...conversation,
          kind: "room",
          participant_chat_enabled: false,
          viewer_access: { can_post_messages: false, can_react_messages: true },
        },
      },
    );
    const item = await rowOf("Chat đang tạm khóa");
    fireEvent.click(
      within(item).getByRole("button", { name: "React with Like" }),
    );
    expect(
      within(item).getByRole("button", {
        name: "1 reactions 👍. See who reacted",
      }),
    ).toBeInTheDocument();
    await waitFor(async () =>
      expect(await reactionBodies(requests)).toHaveLength(1),
    );
  });

  it("opens the … menu in Zalo order, copies clean text and shows details", async () => {
    pinRecallWindowClock();
    const writeText = stubClipboard();
    // MSG-SYNC-03 (D5): both members of a direct chat may pin.
    renderMessages(
      threadFetch([
        message(1, "**Bài 3** đã xong", { edited: true, own: true }),
      ]),
      { conversation },
    );
    const item = (await screen.findByText("Bài 3")).closest(
      "li",
    ) as HTMLElement;
    // Quick round buttons: Reply, Forward, More (Copy and Unsend moved).
    const quick = within(item).getByRole("group", {
      name: "Actions for the message from TutorHub Teacher",
    });
    expect(
      within(quick)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Reply", "Forward", "More"]);

    let menu = await openMessageMenu(item);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((entry) => entry.textContent),
    ).toEqual([
      "Copy message",
      "Pin message",
      "Star message",
      "Select messages",
      "View details",
      "Unsend",
      "Delete for me",
    ]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    for (const name of ["Unsend", "Delete for me"]) {
      expect(within(menu).getByRole("menuitem", { name })).toHaveClass(
        "th-menu-item--danger",
      );
    }
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Copy message" }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("Bài 3 đã xong"),
    );

    menu = await openMessageMenu(item);
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "View details" }),
    );
    const details = await screen.findByRole("dialog", {
      name: "Message details",
    });
    expect(details).toHaveTextContent("SenderTutorHub Teacher");
    expect(details).toHaveTextContent("ContentText");
    expect(details).toHaveTextContent("Edited");
    expect(details).toHaveTextContent("Your reactionNone");
    fireEvent.click(
      within(details).getAllByRole("button", { name: "Close" })[0]!,
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Message details" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(within(item).getByRole("button", { name: "More" })).toHaveFocus(),
    );
  });

  it("pins for everyone through the server, jumps to pins and lists them on the shared Board (MSG-SYNC-03)", async () => {
    const threadScroll = stubThreadScroll();
    const requests: Request[] = [];
    const question = message(1, "Thầy ơi bài 3");
    const answer = message(2, "Đã nộp bài", { own: true });
    // D5: both members of a direct chat may pin.
    renderMessages(threadFetch([question, answer], { requests }), {
      conversation,
    });
    const first = await rowOf("Thầy ơi bài 3");
    const second = await rowOf("Đã nộp bài");

    await chooseMenuItem(first, "Pin message");
    const banner = await screen.findByRole("region", {
      name: "Pinned messages",
    });
    expect(banner).toHaveTextContent("MessageTutorHub Student: Thầy ơi bài 3");
    await waitFor(() => expect(first).toHaveAttribute("data-pinned", "true"));
    expect(
      within(banner).queryByRole("button", { name: /pinned$/ }),
    ).toBeNull();
    expect(await screen.findByText("Message pinned.")).toBeInTheDocument();

    await chooseMenuItem(second, "Pin message");
    await waitFor(() =>
      expect(banner).toHaveTextContent("TutorHub Teacher: Đã nộp bài"),
    );
    const more = await within(banner).findByRole("button", {
      name: "+1 pinned",
    });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    // Shared state lives on the server only, never in this device's storage.
    expect(await requestBodies(requests, "PUT", "/pin")).toEqual([
      { pinned: true },
      { pinned: true },
    ]);
    expect(localStorage.getItem(threadStateKey)).toBeNull();

    // The older pin (unfolded list) jumps to its message and flashes it.
    fireEvent.click(
      within(banner).getByRole("button", {
        name: /TutorHub Student: Thầy ơi bài 3/,
      }),
    );
    await waitFor(() =>
      expect(first).toHaveAttribute("data-highlighted", "true"),
    );
    expect(threadScroll.scrollerCalls()).toContainEqual(
      expect.objectContaining({ behavior: "smooth" }),
    );
    expect(first).toHaveFocus();

    // Board: a shared region (All | Pinned, no Polls in a direct chat, D4)
    // and the viewer's own stars.
    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    const board = await screen.findByRole("dialog", { name: "Board" });
    const shared = within(board).getByRole("region", { name: "Shared board" });
    expect(
      within(board).getByRole("region", { name: "My stars" }),
    ).toBeVisible();
    await waitFor(() =>
      expect(
        within(shared)
          .getAllByRole("tab")
          .map((tab) => tab.textContent),
      ).toEqual(["All", "Pinned 2"]),
    );
    expect(
      within(board).queryByRole("button", { name: "Create poll" }),
    ).toBeNull();
    fireEvent.mouseDown(within(shared).getByRole("tab", { name: "Pinned 2" }));
    const pinnedPanel = within(shared).getByRole("tabpanel", {
      name: "Pinned 2",
    });
    expect(
      within(pinnedPanel)
        .getAllByRole("article")
        .map((card) => card.getAttribute("aria-label")),
    ).toEqual([
      "TutorHub Teacher: Đã nộp bài",
      "TutorHub Student: Thầy ơi bài 3",
    ]);
    expect(pinnedPanel).toHaveTextContent("Pinned by TutorHub Teacher");
    // MSG-SYNC-04: stars are server-synced; no device-only note remains.
    expect(board).not.toHaveTextContent(/this device/i);
    fireEvent.click(
      within(pinnedPanel).getAllByRole("button", { name: "Unpin" })[0]!,
    );
    await waitFor(() =>
      expect(
        within(
          within(shared).getByRole("tabpanel", { name: "Pinned 1" }),
        ).getAllByRole("article"),
      ).toHaveLength(1),
    );
    expect(await requestBodies(requests, "PUT", "/pin")).toEqual([
      { pinned: true },
      { pinned: true },
      { pinned: false },
    ]);
    fireEvent.click(
      within(board).getByRole("button", { name: "View original message" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Board" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(first).toHaveFocus());
    expect(second).not.toHaveAttribute("data-pinned");
  });

  it("shows shared pins to everyone but Pin and Unpin only to members who may pin", async () => {
    const pinned = message(1, "Lịch kiểm tra tuần sau");
    if (pinned.state !== "active") throw new Error("pins are active");
    renderMessages(
      threadFetch([
        {
          ...pinned,
          pinned: {
            pinned_at: "2026-08-03T09:30:00Z",
            pinned_by: { display_name: "Cô Mai", user_id: studentID },
          },
        },
      ]),
      {
        conversation: {
          ...conversation,
          kind: "class",
          participants: [],
          viewer_access: { can_pin_messages: false, can_post_messages: true },
        },
      },
    );
    const banner = await screen.findByRole("region", {
      name: "Pinned messages",
    });
    expect(banner).toHaveTextContent("Lịch kiểm tra tuần sau");
    const item = await rowOf("Lịch kiểm tra tuần sau");
    expect(item).toHaveAttribute("data-pinned", "true");
    const menu = await openMessageMenu(item);
    expect(
      within(menu).queryByRole("menuitem", { name: /pin/i }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
    );
    fireEvent.keyDown(
      within(banner).getByRole("button", { name: "Pinned message options" }),
      { key: "Enter" },
    );
    const options = await screen.findByRole("menu");
    expect(
      within(options)
        .getAllByRole("menuitem")
        .map((entry) => entry.textContent),
    ).toEqual(["Board"]);
  });

  it("explains the 10-pin limit instead of replacing an older pin", async () => {
    renderMessages(
      threadFetch([message(1, "Tin thứ 11")], {
        pinProblem: () => ({
          code: "conversation_pin_limit_reached",
          status: 409,
          title: "Conflict",
          type: "about:blank",
        }),
      }),
      { conversation },
    );
    await chooseMenuItem(await rowOf("Tin thứ 11"), "Pin message");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "10 messages are already pinned — unpin one to pin another.",
    );
    expect(
      screen.queryByRole("region", { name: "Pinned messages" }),
    ).not.toBeInTheDocument();
  });

  it("never reads or uploads stars and hidden IDs an older build kept on this device (MSG-SYNC-04)", async () => {
    const requests: Request[] = [];
    const old = message(1, "Tin cũ trên máy này");
    localStorage.setItem(
      threadStateKey,
      JSON.stringify({
        hidden: [old.id],
        pinned: [old.id],
        starred: [old.id],
      }),
    );
    renderMessages(threadFetch([old], { requests }));
    const item = await rowOf("Tin cũ trên máy này");
    // The server decides: the message is shown, unstarred and unpinned.
    expect(item.querySelector(".conversation-message__star")).toBeNull();
    expect(
      screen.queryByRole("region", { name: "Pinned messages" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/kept only on this device/i),
    ).not.toBeInTheDocument();
    expect(
      requests.some((request) =>
        new URL(request.url).pathname.endsWith("/viewer-marks"),
      ),
    ).toBe(false);
  });

  it("stars a message on the server with a star mark and an entry in My stars (MSG-SYNC-04)", async () => {
    const requests: Request[] = [];
    const note = message(1, "Ghi nhớ công thức");
    renderMessages(threadFetch([note], { requests }));
    const item = await rowOf("Ghi nhớ công thức");
    await chooseMenuItem(item, "Star message");
    // 0 ms: the star shows before the server answers.
    expect(item.querySelector(".conversation-message__star")).toHaveTextContent(
      "Starred",
    );
    await waitFor(async () =>
      expect(await requestBodies(requests, "PUT", "/viewer-marks")).toEqual([
        { message_ids: [note.id], starred: true },
      ]),
    );
    expect(localStorage.getItem(threadStateKey)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    const board = await screen.findByRole("dialog", { name: "Board" });
    const mine = within(board).getByRole("region", { name: "My stars" });
    expect(mine).toHaveTextContent("Only you see this");
    expect(mine).not.toHaveTextContent(/this device/i);
    expect(await within(mine).findByRole("article")).toHaveTextContent(
      "Ghi nhớ công thức",
    );
    // Stars never show in the shared region.
    expect(
      within(
        within(board).getByRole("region", { name: "Shared board" }),
      ).queryByText("Ghi nhớ công thức"),
    ).toBeNull();
    fireEvent.click(within(mine).getByRole("button", { name: "Unstar" }));
    await waitFor(() =>
      expect(mine).toHaveTextContent("No starred messages yet."),
    );
    expect(item.querySelector(".conversation-message__star")).toBeNull();
    await waitFor(async () =>
      expect(
        (await requestBodies(requests, "PUT", "/viewer-marks")).at(-1),
      ).toEqual({ message_ids: [note.id], starred: false }),
    );
  });

  it("deletes a message for me only through viewer-marks and offers Undo (MSG-SYNC-04)", async () => {
    const requests: Request[] = [];
    const hidden = message(2, "Tin cần ẩn");
    renderMessages(threadFetch([message(1, "Tin cũ"), hidden], { requests }));
    const item = await rowOf("Tin cần ẩn");

    await chooseMenuItem(item, "Delete for me");
    await waitFor(() =>
      expect(screen.queryByText("Tin cần ẩn")).not.toBeInTheDocument(),
    );
    const undo = screen.getByRole("button", { name: "Undo" });
    await waitFor(() => expect(undo).toHaveFocus());
    expect(
      screen.getAllByText("Deleted for you: 1 message(s).").length,
    ).toBeGreaterThan(0);
    expect(requests.some((request) => request.method === "DELETE")).toBe(false);
    await waitFor(async () =>
      expect(await requestBodies(requests, "PUT", "/viewer-marks")).toEqual([
        { hidden: true, message_ids: [hidden.id] },
      ]),
    );
    expect(localStorage.getItem(threadStateKey)).toBeNull();

    // Hidden messages stay out of in-thread search too.
    fireEvent.click(
      screen.getByRole("button", { name: "Search in conversation" }),
    );
    fireEvent.change(
      screen.getByRole("searchbox", { name: "Search loaded messages" }),
      { target: { value: "Tin" } },
    );
    expect(screen.getByText("1 matching messages")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Close message search" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    // Undo puts the message back at once, at its place, without a reload.
    expect(await screen.findByText("Tin cần ẩn")).toBeInTheDocument();
    const rows = screen
      .getAllByRole("listitem")
      .filter((row) => row.hasAttribute("data-message-id"));
    expect(rows.map((row) => row.getAttribute("data-message-id"))).toEqual([
      message(1, "Tin cũ").id,
      hidden.id,
    ]);
    await waitFor(async () =>
      expect(
        (await requestBodies(requests, "PUT", "/viewer-marks")).at(-1),
      ).toEqual({ hidden: false, message_ids: [hidden.id] }),
    );
    expect(localStorage.getItem(threadStateKey)).toBeNull();
  });

  it("rolls a refused delete-for-me back and says why (MSG-SYNC-04)", async () => {
    const kept = message(2, "Tin vẫn còn");
    renderMessages(
      threadFetch([message(1, "Tin cũ"), kept], {
        marksProblem: () => ({ code: "message_not_found", status: 404 }),
      }),
    );
    const item = await rowOf("Tin vẫn còn");
    await chooseMenuItem(item, "Delete for me");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the message for you. It is still shown; try again.",
    );
    expect(await screen.findByText("Tin vẫn còn")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("quotes a reply whose original the viewer deleted as deleted for you, also on tombstones (MSG-SYNC-04)", async () => {
    const original = message(1, "Câu hỏi gốc");
    const base = message(2, "Em trả lời");
    if (base.state !== "active") throw new Error("reply must be active");
    const reply: Message = {
      ...base,
      reply_to: {
        author: original.author,
        excerpt: "Câu hỏi gốc",
        kind: "text",
        message_id: original.id,
        state: "active",
      },
    };
    const recalled = message(3, null, { deleted: true });
    renderMessages(threadFetch([original, reply, recalled]));
    const item = document.querySelector(
      `li[data-message-id="${original.id}"]`,
    ) as HTMLElement | null;
    await waitFor(() =>
      expect(
        document.querySelector(`li[data-message-id="${original.id}"]`),
      ).not.toBeNull(),
    );
    await chooseMenuItem(
      item ??
        (document.querySelector(
          `li[data-message-id="${original.id}"]`,
        ) as HTMLElement),
      "Delete for me",
    );
    await waitFor(() =>
      expect(screen.queryByText("Câu hỏi gốc")).not.toBeInTheDocument(),
    );
    const replyRow = await rowOf("Em trả lời");
    expect(
      replyRow.querySelector('[data-reply-state="hidden"]'),
    ).toHaveTextContent("You deleted this message for yourself");
    expect(replyRow).not.toHaveTextContent("Câu hỏi gốc");

    // A recalled message can be deleted for the viewer too.
    const tombstone = document.querySelector(
      `li[data-message-id="${recalled.id}"]`,
    ) as HTMLElement;
    fireEvent.click(
      within(tombstone).getByRole("button", { name: "Delete for me" }),
    );
    await waitFor(() =>
      expect(
        document.querySelector(`li[data-message-id="${recalled.id}"]`),
      ).toBeNull(),
    );
  });

  it("selects several messages, copies them as [Name - HH:mm] blocks and unsends only when allowed", async () => {
    pinRecallWindowClock();
    const writeText = stubClipboard();
    const requests: Request[] = [];
    const first = message(1, "Câu 1");
    const second = message(2, "Câu 2", { own: true });
    const third = message(3, "Câu 3", { own: true });
    renderMessages(threadFetch([first, second, third], { requests }));
    const secondRow = await rowOf("Câu 2");
    const thirdRow = await rowOf("Câu 3");
    const firstRow = await rowOf("Câu 1");

    await chooseMenuItem(secondRow, "Select messages");
    const bar = await screen.findByRole("group", {
      name: "Selected message actions",
    });
    expect(bar).toHaveTextContent("1Selected");
    const secondBox = within(secondRow).getByRole("checkbox", {
      name: "Select TutorHub Teacher's message: Câu 2",
    });
    expect(secondBox).toBeChecked();
    await waitFor(() => expect(secondBox).toHaveFocus());
    // Quick actions and reactions step aside while selecting.
    expect(
      within(secondRow).queryByRole("button", { name: "More" }),
    ).toBeNull();

    fireEvent.click(thirdRow);
    expect(bar).toHaveTextContent("2Selected");
    expect(within(bar).getByRole("button", { name: "Unsend" })).toBeEnabled();
    fireEvent.click(within(firstRow).getByRole("checkbox"));
    expect(bar).toHaveTextContent("3Selected");
    // A student's message cannot be unsent by this teacher.
    expect(within(bar).getByRole("button", { name: "Unsend" })).toBeDisabled();

    const time = (value: string) =>
      new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      }).format(new Date(value));
    fireEvent.click(within(bar).getByRole("button", { name: "Copy" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        [
          `[TutorHub Student - ${time(first.created_at)}]\nCâu 1`,
          `[TutorHub Teacher - ${time(second.created_at)}]\nCâu 2`,
          `[TutorHub Teacher - ${time(third.created_at)}]\nCâu 3`,
        ].join("\n\n"),
      ),
    );

    fireEvent.click(within(firstRow).getByRole("checkbox"));
    fireEvent.click(within(bar).getByRole("button", { name: "Unsend" }));
    expect(bar).toHaveTextContent("Unsend 2 message(s) for everyone?");
    fireEvent.click(within(bar).getByRole("button", { name: "Unsend" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("group", { name: "Selected message actions" }),
      ).not.toBeInTheDocument(),
    );
    expect(
      requests
        .filter((request) => request.method === "DELETE")
        .map((request) => new URL(request.url).pathname.split("/").pop()),
    ).toEqual([second.id, third.id]);
    expect(await screen.findAllByText("This message was unsent.")).toHaveLength(
      2,
    );

    // Escape leaves selection mode.
    await chooseMenuItem(await rowOf("Câu 1"), "Select messages");
    const box = await screen.findByRole("checkbox", {
      name: "Select TutorHub Student's message: Câu 1",
    });
    fireEvent.keyDown(box, { key: "Escape" });
    expect(
      screen.queryByRole("group", { name: "Selected message actions" }),
    ).not.toBeInTheDocument();
  });

  it("keeps reaction badges visible but inert while selecting messages", async () => {
    const requests: Request[] = [];
    renderMessages(threadFetch([message(1, "Có ai nộp chưa?")], { requests }));
    const item = await rowOf("Có ai nộp chưa?");
    fireEvent.keyDown(
      within(item).getByRole("button", { name: "React with Like" }),
      { key: "ArrowUp" },
    );
    fireEvent.click(within(item).getByRole("button", { name: "Wow" }));
    await chooseMenuItem(item, "Select messages");
    await screen.findByRole("group", { name: "Selected message actions" });
    expect(
      within(item).queryByRole("button", { name: /See who reacted/ }),
    ).not.toBeInTheDocument();
    expect(
      within(item).queryByRole("button", { name: /^React with/ }),
    ).not.toBeInTheDocument();
    expect(
      item.querySelector(".conversation-reaction-summary"),
    ).toHaveTextContent("1 reactions 😮");
    await waitFor(async () =>
      expect(await reactionBodies(requests)).toHaveLength(1),
    );
  });

  it("shows a Telegram-style jump-to-latest button once scrolled up", async () => {
    renderMessages(
      threadFetch([message(1, "Đầu"), message(2, "Cuối")], { unreadCount: 3 }),
    );
    await screen.findByText("Cuối");
    const scroller = document.querySelector(
      ".conversation-messages__scroller",
    ) as HTMLElement;
    Object.defineProperty(scroller, "scrollHeight", {
      configurable: true,
      value: 2000,
    });
    Object.defineProperty(scroller, "clientHeight", {
      configurable: true,
      value: 500,
    });
    expect(
      screen.queryByRole("button", { name: /^Jump to the latest message/ }),
    ).not.toBeInTheDocument();

    scroller.scrollTop = 1420; // 80 px from the end: still "at the bottom".
    fireEvent.scroll(scroller);
    expect(
      screen.queryByRole("button", { name: /^Jump to the latest message/ }),
    ).not.toBeInTheDocument();

    scroller.scrollTop = 600;
    fireEvent.scroll(scroller);
    const jump = screen.getByRole("button", {
      name: "Jump to the latest message, 3 unread",
    });
    expect(jump).toHaveTextContent("3");
    fireEvent.click(jump);
    expect(jump).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("textbox", { name: "New message" }),
      ).toHaveFocus(),
    );
  });

  it("creates a server poll with ⚙️ settings, pins it on create and votes through the Core API (MSG-SYNC-03)", async () => {
    const requests: Request[] = [];
    const classConversation: Conversation = {
      ...conversation,
      kind: "class",
      participants: [],
      viewer_access: {
        can_create_polls: true,
        can_moderate_messages: true,
        can_pin_messages: true,
        can_post_messages: true,
      },
    };
    renderMessages(threadFetch([message(1, "Chào cả lớp")], { requests }), {
      conversation: classConversation,
    });
    await screen.findByText("Chào cả lớp");

    fireEvent.click(screen.getByRole("button", { name: "Create poll" }));
    const dialog = await screen.findByRole("dialog", { name: "Create poll" });
    const create = within(dialog).getByRole("button", { name: "Create poll" });
    expect(create).toBeDisabled();
    const question = within(dialog).getByRole("textbox", {
      name: "Poll question",
    });
    expect(question).toHaveAttribute("maxlength", "200");
    expect(within(dialog).getByText("0/200")).toBeInTheDocument();
    fireEvent.change(question, { target: { value: "Đi tham quan ở đâu?" } });
    expect(within(dialog).getByText("19/200")).toBeInTheDocument();

    const option1 = within(dialog).getByRole("textbox", { name: "Option 1" });
    const option2 = within(dialog).getByRole("textbox", { name: "Option 2" });
    fireEvent.change(option1, { target: { value: "Đà Lạt" } });
    fireEvent.change(option2, { target: { value: "da lat" } });
    expect(create).toBeDisabled();
    expect(
      within(dialog).getByText(
        "Enter at least 2 different options without duplicates.",
      ),
    ).toBeInTheDocument();
    fireEvent.change(option2, { target: { value: "Vũng Tàu" } });
    expect(create).toBeEnabled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Add option" }));
    const option3 = within(dialog).getByRole("textbox", { name: "Option 3" });
    await waitFor(() => expect(option3).toHaveFocus());
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove option 3" }),
    );
    expect(
      within(dialog).queryByRole("textbox", { name: "Option 3" }),
    ).not.toBeInTheDocument();

    expect(
      within(dialog).getByRole("switch", { name: "Allow multiple answers" }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole("switch", { name: "Hide voters" }),
    ).not.toBeChecked();
    const pin = within(dialog).getByRole("switch", {
      name: "Pin to the top of the chat",
    });
    expect(pin).not.toBeChecked();
    fireEvent.click(pin);
    fireEvent.click(create);

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Create poll" }),
      ).not.toBeInTheDocument(),
    );
    const posts = await requestBodies(requests, "POST", "/messages");
    expect(posts).toEqual([
      {
        client_message_id: expect.any(String),
        content: "",
        embed: {
          kind: "poll",
          question: "Đi tham quan ở đâu?",
          options: ["Đà Lạt", "Vũng Tàu"],
          allow_multiple: true,
          voter_visibility: "public",
          hide_results_until_voted: false,
          allow_member_options: false,
          pin_on_create: true,
        },
      },
    ]);

    const card = await screen.findByRole("group", {
      name: "Poll: Đi tham quan ở đâu?",
    });
    expect(card).toHaveTextContent("Allow multiple answers");
    expect(within(card).getByRole("button", { name: "0 voted" })).toBeVisible();
    const banner = await screen.findByRole("region", {
      name: "Pinned messages",
    });
    await waitFor(() =>
      expect(banner).toHaveTextContent(
        "PollTutorHub Teacher: [Poll] Đi tham quan ở đâu?",
      ),
    );
    // A poll is never edited in place nor forwarded (D6).
    const pollRow = card.closest("li") as HTMLElement;
    expect(
      within(pollRow).queryByRole("button", { name: "Edit" }),
    ).not.toBeInTheDocument();
    expect(
      within(pollRow).queryByRole("button", { name: "Forward" }),
    ).not.toBeInTheDocument();

    fireEvent.click(within(card).getByRole("button", { name: "Vote" }));
    const choice = within(card).getByRole("checkbox", { name: "Đà Lạt" });
    await waitFor(() => expect(choice).toHaveFocus());
    fireEvent.click(choice);
    fireEvent.click(within(card).getByRole("button", { name: "Submit vote" }));
    expect(
      await within(card).findByRole("button", { name: "Change vote" }),
    ).toBeVisible();
    expect(within(card).getByRole("button", { name: "1 voted" })).toBeVisible();
    expect(await requestBodies(requests, "PUT", "/poll/vote")).toEqual([
      { option_indexes: [0] },
    ]);
    expect(screen.getByText("Vote saved.")).toBeInTheDocument();
    // Votes are server state: nothing about the poll is stored locally.
    expect(localStorage.getItem(threadStateKey)).toBeNull();

    // "1 voted ▸" lists You first.
    fireEvent.click(within(card).getByRole("button", { name: "1 voted" }));
    const voters = await screen.findByRole("dialog", { name: "Voters" });
    expect(
      await within(voters).findByText("You", { exact: true }),
    ).toBeInTheDocument();
    expect(voters).toHaveTextContent("Chose: Đà Lạt");
    fireEvent.click(
      within(voters).getAllByRole("button", { name: "Close" })[0]!,
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Voters" }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        within(card).getByRole("button", { name: "1 voted" }),
      ).toHaveFocus(),
    );

    // The creator closes it; the card locks.
    fireEvent.click(within(card).getByRole("button", { name: "Close poll" }));
    fireEvent.click(
      within(
        within(card).getByRole("group", {
          name: "Close this poll? It can't be reopened.",
        }),
      ).getByRole("button", { name: "Close poll" }),
    );
    await waitFor(() => expect(card).toHaveTextContent("Closed"));
    expect(
      within(card).queryByRole("button", { name: "Change vote" }),
    ).toBeNull();

    // The Board lists it under Polls.
    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    const board = await screen.findByRole("dialog", { name: "Board" });
    const shared = within(board).getByRole("region", { name: "Shared board" });
    const pollsTab = await within(shared).findByRole("tab", {
      name: "Polls 1",
    });
    fireEvent.mouseDown(pollsTab);
    expect(
      within(
        within(shared).getByRole("tabpanel", { name: "Polls 1" }),
      ).getByRole("group", { name: "Poll: Đi tham quan ở đâu?" }),
    ).toHaveTextContent("Closed");
  });

  it("hides Create poll in a direct chat (D4) and renders a historical ::: poll read-only", async () => {
    const legacy = message(
      1,
      "::: poll multiple\nĐi đâu?\n- Đà Lạt\n- Vũng Tàu\n:::",
    );
    renderMessages(threadFetch([legacy]), { conversation });
    const card = await screen.findByRole("group", { name: "Poll: Đi đâu?" });
    expect(card).toHaveTextContent("Old poll — no longer takes votes");
    expect(within(card).queryByRole("button")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Create poll" }),
    ).not.toBeInTheDocument();
    const row = card.closest("li") as HTMLElement;
    expect(
      within(row).queryByRole("button", { name: "Forward" }),
    ).not.toBeInTheDocument();
  });
});

// ---- MSG-SYNC-05B (ADR-0048 v2 §6): Slice 5 web ------------------------------

/** MSG-SYNC-05B/05C: the author's unseen reactions a fixture serves. */
interface SliceUnseen {
  actor?: { display_name: string; user_id: string };
  count: number;
  key?: MessageReactionKey;
  messageID?: string;
}

/**
 * Wraps a thread mock with the Slice 5 endpoints: the author's unseen
 * reactions on message pages, POST …/reactions/read, PUT …/class-settings,
 * GET …/conversations/{id}, the forward targets and their message POSTs.
 */
function slice5Fetch(
  inner: ReturnType<typeof threadFetch>,
  options: {
    detail?: Conversation;
    forwardTargets?: readonly Conversation[];
    /** A problem body to fail POST …/reactions/read with. */
    reactionsReadProblem?: Record<string, unknown> & { status: number };
    unseen?: SliceUnseen;
  } = {},
) {
  const state = {
    detail: options.detail,
    forwards: [] as { content: string; conversationID: string }[],
    reactionReads: [] as Request[],
    settings: [] as Record<string, unknown>[],
    unseen: (options.unseen ?? { count: 0 }) as SliceUnseen,
  };
  const mock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (
      request.method === "POST" &&
      url.pathname.endsWith(`/conversations/${conversationID}/reactions/read`)
    ) {
      state.reactionReads.push(request.clone());
      const problem = options.reactionsReadProblem;
      if (problem) return jsonResponse(problem, problem.status);
      state.unseen = { count: 0 };
      return jsonResponse({
        seen_at: "2026-08-03T10:00:00Z",
        unseen_reaction_count: 0,
      });
    }
    if (
      request.method === "PUT" &&
      url.pathname.endsWith(`/conversations/${conversationID}/class-settings`)
    ) {
      const body = (await request.clone().json()) as {
        allow_member_pins: boolean;
      };
      state.settings.push(body);
      if (!state.detail) return jsonResponse({ status: 404 }, 404);
      state.detail = {
        ...state.detail,
        allow_member_pins: body.allow_member_pins,
      };
      return jsonResponse(state.detail);
    }
    if (
      request.method === "GET" &&
      url.pathname.endsWith(`/conversations/${conversationID}`) &&
      state.detail
    ) {
      return jsonResponse(state.detail);
    }
    if (url.pathname === "/api/v1/conversations") {
      return jsonResponse({
        items: [...(options.forwardTargets ?? [])],
      } satisfies ConversationPage);
    }
    const target = options.forwardTargets?.find((item) =>
      url.pathname.endsWith(`/conversations/${item.id}/messages`),
    );
    if (target && request.method === "POST") {
      const body = (await request.clone().json()) as {
        client_message_id: string;
        content: string;
      };
      state.forwards.push({
        content: body.content,
        conversationID: target.id,
      });
      return jsonResponse(
        {
          ...message(90 + state.forwards.length, body.content, { own: true }),
          client_message_id: body.client_message_id,
          conversation_id: target.id,
        },
        201,
      );
    }
    const response = await inner(request);
    if (request.method === "GET" && url.pathname.endsWith("/messages")) {
      const body = (await response.clone().json()) as MessagePage;
      return jsonResponse({
        ...body,
        unseen_reaction_count: state.unseen.count,
        ...(state.unseen.messageID
          ? { unseen_reaction_message_id: state.unseen.messageID }
          : {}),
        // MSG-SYNC-05C: Zalo's newest reaction and its reactor.
        ...(state.unseen.key ? { unseen_reaction_key: state.unseen.key } : {}),
        ...(state.unseen.actor
          ? { unseen_reaction_actor: state.unseen.actor }
          : {}),
      } satisfies MessagePage);
    }
    return response;
  });
  return { mock: Object.assign(mock, { servesSharedBoard: true }), state };
}

/** The thread as the page wires it: the detail query feeds the projection. */
function LiveThread({ fallback }: { fallback: Conversation }) {
  const detail = useConversation(tenantID, conversationID);
  return (
    <ConversationMessages
      actorID={teacherID}
      canPostMessages
      conversation={detail.data ?? fallback}
      conversationID={conversationID}
      formatter={
        new Intl.DateTimeFormat("en-US", {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "UTC",
        })
      }
      tenantID={tenantID}
    />
  );
}

const slice5Class: Conversation = {
  ...conversation,
  class_id: "0ce0994b-1d0c-4125-9ad0-dfba33f70322",
  kind: "class",
  participants: [],
  title: "Lớp Toán 9A",
  viewer_access: {
    can_create_polls: true,
    can_moderate_messages: true,
    can_pin_messages: true,
    can_post_messages: true,
  },
};

const slice5Poll: PollEmbed = {
  allow_member_options: true,
  allow_multiple: false,
  available: true,
  close_reason: "manual",
  hide_results_until_voted: true,
  kind: "poll",
  options: [
    { added_by_member: false, index: 0, label: "Đà Lạt" },
    { added_by_member: false, index: 1, label: "Vũng Tàu" },
    { added_by_member: true, index: 2, label: "Nha Trang" },
  ],
  question: "Đi tham quan ở đâu?",
  state: "closed",
  tally: { counts: [3, 1, 2], mine: [0], visible: true, voters: 6 },
  viewer: {
    can_add_option: false,
    can_close: false,
    can_view_voters: false,
    can_vote: false,
    has_voted: true,
  },
  voter_visibility: "anonymous",
};

describe("ConversationMessages Slice 5 (MSG-SYNC-05B)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    resetViewerHiddenSnapshotsForTests();
  });

  it("acknowledges unseen reactions once as soon as the open thread is visible (MSG-SYNC-05C)", async () => {
    const mine = message(1, "Bài của cô đây", { own: true });
    const api = slice5Fetch(
      threadFetch([mine, message(2, "Em cảm ơn cô"), message(3, "Dạ")]),
      {
        unseen: {
          actor: { display_name: "TutorHub Student", user_id: studentID },
          count: 2,
          key: "haha",
          messageID: mine.id,
        },
      },
    );
    const queryClient = renderMessages(api.mock);
    await rowOf("Bài của cô đây");
    await waitFor(() => expect(api.state.reactionReads).toHaveLength(1));
    expect(api.state.reactionReads[0]?.headers.get("X-CSRF-Token")).toBe(
      "zalo-csrf",
    );
    // Zalo: reading the conversation clears it — no pill stays behind.
    expect(
      screen.queryByRole("button", { name: /See new reactions/ }),
    ).not.toBeInTheDocument();
    const cached = () =>
      queryClient.getQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, conversationID),
      )?.pages[0];
    await waitFor(() => expect(cached()?.unseen_reaction_count).toBe(0));
    expect(cached()).not.toHaveProperty("unseen_reaction_key");
    expect(cached()).not.toHaveProperty("unseen_reaction_actor");
    expect(cached()).not.toHaveProperty("unseen_reaction_message_id");
    // Unread state and the ↓ button are untouched.
    expect(
      screen.queryByRole("button", { name: "Jump to the latest message" }),
    ).not.toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    });
    expect(api.state.reactionReads).toHaveLength(1);

    // A new wave while reading (a delta, a refetch) is cleared again.
    act(() => {
      queryClient.setQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, conversationID),
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((item, index) =>
              index === 0
                ? {
                    ...item,
                    unseen_reaction_count: 1,
                    unseen_reaction_key: "like",
                    unseen_reaction_message_id: mine.id,
                  }
                : item,
            ),
          },
      );
    });
    await waitFor(() => expect(api.state.reactionReads).toHaveLength(2));
    await waitFor(() => expect(cached()?.unseen_reaction_count).toBe(0));
  });

  it("waits for a hidden tab to become visible before acknowledging (MSG-SYNC-05C)", async () => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    onTestFinished(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible",
      });
    });
    const mine = message(1, "Bài của cô đây", { own: true });
    const api = slice5Fetch(threadFetch([mine]), {
      unseen: { count: 1, key: "wow", messageID: mine.id },
    });
    renderMessages(api.mock);
    await rowOf("Bài của cô đây");
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    });
    expect(api.state.reactionReads).toHaveLength(0);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(api.state.reactionReads).toHaveLength(1));
  });

  it("never loops on a failed acknowledgement and keeps a Noto emoji pill as the retry (MSG-SYNC-05C)", async () => {
    const mine = message(1, "Bài của cô đây", { own: true });
    const api = slice5Fetch(threadFetch([mine, message(2, "Dạ")]), {
      reactionsReadProblem: { code: "conversation_not_found", status: 404 },
      unseen: { count: 1, key: "wow", messageID: mine.id },
    });
    renderMessages(api.mock);
    const pill = await screen.findByRole("button", {
      name: "See new reactions on 1 of your messages",
    });
    expect(api.state.reactionReads).toHaveLength(1);
    // The pill draws the reaction itself (😮), never a hardcoded heart.
    expect(pill).toHaveAttribute("data-reaction", "wow");
    expect(pill).toHaveTextContent("😮");
    expect(pill.querySelector("svg")).toBeNull();
    // An automatic failure stays quiet: no alert, no second request.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 80));
    });
    expect(api.state.reactionReads).toHaveLength(1);

    // The pill jumps to the newest reacted message and retries on demand.
    fireEvent.click(pill);
    const row = await rowOf("Bài của cô đây");
    await waitFor(() =>
      expect(row).toHaveAttribute("data-highlighted", "true"),
    );
    await waitFor(() => expect(api.state.reactionReads).toHaveLength(2));
    expect(
      await screen.findByText(
        "Could not mark the reactions as seen. Try again.",
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", {
        name: "See new reactions on 1 of your messages",
      }),
    ).toHaveTextContent("😮");
  });

  it("falls back to ❤️ when an older server names no reaction (MSG-SYNC-05C)", async () => {
    const mine = message(1, "Bài của cô đây", { own: true });
    const api = slice5Fetch(threadFetch([mine]), {
      reactionsReadProblem: { code: "conversation_not_found", status: 404 },
      unseen: { count: 3, messageID: mine.id },
    });
    renderMessages(api.mock);
    const pill = await screen.findByRole("button", {
      name: "See new reactions on 3 of your messages",
    });
    expect(pill).toHaveAttribute("data-reaction", "love");
    expect(pill).toHaveTextContent("❤️3");
  });

  it("acknowledges when the author opens Reactions on an own message", async () => {
    const mine: Message = {
      ...message(1, "Bài của cô đây", { own: true }),
      reactions: { counts: { love: 2 }, mine: { counts: {} }, total: 2 },
    } as Message;
    const api = slice5Fetch(threadFetch([mine]), {
      unseen: { count: 1, messageID: mine.id },
    });
    renderMessages(api.mock);
    const row = await rowOf("Bài của cô đây");
    fireEvent.click(
      within(row).getByRole("button", {
        name: "2 reactions ❤️. See who reacted",
      }),
    );
    await screen.findByRole("dialog", { name: "Reactions" });
    await waitFor(() => expect(api.state.reactionReads).toHaveLength(1));
  });

  it("forwards selected messages oldest first, skips the poll and leaves selection once delivered", async () => {
    const target: Conversation = {
      ...conversation,
      id: "e1f5c0de-5d2a-4a8f-9a57-3c0f0b6a1d11",
      kind: "class",
      title: "Lớp Toán 9B",
      unread_count: 0,
    };
    const api = slice5Fetch(
      threadFetch([
        message(1, "Câu 1"),
        message(2, "::: poll multiple\nĐi đâu?\n- Đà Lạt\n- Vũng Tàu\n:::"),
        message(3, "Câu 3", { own: true }),
      ]),
      { forwardTargets: [target] },
    );
    renderMessages(api.mock);
    const third = await rowOf("Câu 3");
    await chooseMenuItem(third, "Select messages");
    const bar = await screen.findByRole("group", {
      name: "Selected message actions",
    });
    const pollRow = (
      await screen.findByRole("group", { name: "Poll: Đi đâu?" })
    ).closest("li") as HTMLElement;
    fireEvent.click(within(pollRow).getByRole("checkbox"));
    fireEvent.click(within(await rowOf("Câu 1")).getByRole("checkbox"));
    expect(bar).toHaveTextContent("3Selected");
    expect(
      within(bar)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Copy", "Forward", "Star", "Unsend", "Delete", "Cancel"]);

    const forward = within(bar).getByRole("button", { name: "Forward" });
    fireEvent.click(forward);
    const dialog = await screen.findByRole("dialog", { name: "Forward" });
    expect(dialog).toHaveTextContent("Forward 2 messages");
    expect(dialog).toHaveTextContent("TutorHub Student: Câu 1");
    expect(dialog).toHaveTextContent("TutorHub Teacher: Câu 3");
    expect(dialog).toHaveTextContent("Skipped 1 messages");
    fireEvent.change(
      within(dialog).getByRole("textbox", { name: "Accompanying note" }),
      { target: { value: "Bài về nhà" } },
    );
    fireEvent.click(
      await within(dialog).findByRole("button", {
        name: "Send to Lớp Toán 9B",
      }),
    );
    await within(dialog).findByRole("button", { name: "Sent to Lớp Toán 9B" });
    expect(api.state.forwards).toEqual([
      { content: "Câu 1", conversationID: target.id },
      { content: "Câu 3", conversationID: target.id },
      { content: "Bài về nhà", conversationID: target.id },
    ]);

    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("group", { name: "Selected message actions" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("disables Forward past 20 messages and when nothing selected can be forwarded", async () => {
    // message() stamps 09:0N, so give later fixtures their own minutes.
    const many = Array.from({ length: 21 }, (_, index) => {
      const stamp = `2026-08-03T10:${String(index).padStart(2, "0")}:00Z`;
      return {
        ...message(index + 1, `Tin ${index + 1}`),
        created_at: stamp,
        updated_at: stamp,
      } as Message;
    });
    renderMessages(threadFetch(many));
    await chooseMenuItem(await rowOf("Tin 1"), "Select messages");
    const bar = await screen.findByRole("group", {
      name: "Selected message actions",
    });
    for (let index = 2; index <= 21; index += 1) {
      fireEvent.click(
        within(await rowOf(`Tin ${index}`)).getByRole("checkbox"),
      );
    }
    expect(bar).toHaveTextContent("21Selected");
    const forward = within(bar).getByRole("button", { name: "Forward" });
    expect(forward).toBeDisabled();
    expect(forward).toHaveAccessibleDescription(
      "You can forward up to 20 messages at a time",
    );
    fireEvent.click(within(await rowOf("Tin 21")).getByRole("checkbox"));
    expect(forward).toBeEnabled();
    expect(bar).not.toHaveTextContent("up to 20 messages");
    cleanup();

    renderMessages(
      threadFetch([message(1, "::: poll single\nHọc bù?\n- Có\n- Không\n:::")]),
      { conversation: slice5Class },
    );
    const row = (
      await screen.findByRole("group", { name: "Poll: Học bù?" })
    ).closest("li") as HTMLElement;
    await chooseMenuItem(row, "Select messages");
    expect(
      within(
        await screen.findByRole("group", { name: "Selected message actions" }),
      ).getByRole("button", { name: "Forward" }),
    ).toBeDisabled();
  });

  it("recreates a closed server poll as a new 0-vote poll pre-filled with its settings", async () => {
    const requests: Request[] = [];
    const closed: Message = {
      ...message(1, ""),
      poll: slice5Poll,
    } as Message;
    renderMessages(threadFetch([closed], { requests }), {
      conversation: slice5Class,
    });
    const card = await screen.findByRole("group", {
      name: "Poll: Đi tham quan ở đâu?",
    });
    const row = card.closest("li") as HTMLElement;
    const menu = await openMessageMenu(row);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent)
        .slice(0, 3),
    ).toEqual(["Copy message", "Recreate poll", "Pin message"]);
    fireEvent.click(
      within(menu).getByRole("menuitem", { name: "Recreate poll" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Recreate poll" });
    expect(
      within(dialog).getByRole("textbox", { name: "Poll question" }),
    ).toHaveValue("Đi tham quan ở đâu?");
    expect(
      within(dialog).getByRole("textbox", { name: "Option 3" }),
    ).toHaveValue("Nha Trang");
    expect(
      within(dialog).getByRole("switch", { name: "Hide voters" }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole("switch", { name: "Set a deadline" }),
    ).not.toBeChecked();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Create poll" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Recreate poll" }),
      ).not.toBeInTheDocument(),
    );
    expect(await requestBodies(requests, "POST", "/messages")).toEqual([
      {
        client_message_id: expect.any(String),
        content: "",
        embed: {
          allow_member_options: true,
          allow_multiple: false,
          hide_results_until_voted: true,
          kind: "poll",
          options: ["Đà Lạt", "Vũng Tàu", "Nha Trang"],
          pin_on_create: false,
          question: "Đi tham quan ở đâu?",
          voter_visibility: "anonymous",
        },
      },
    ]);
    // The new poll starts with zero votes.
    const fresh = await screen.findAllByRole("group", {
      name: "Poll: Đi tham quan ở đâu?",
    });
    expect(fresh).toHaveLength(2);
  });

  it("offers Recreate poll on a historical ::: poll only where polls can be created", async () => {
    const legacy = message(
      1,
      "::: poll single\nĐi đâu?\n- Đà Lạt\n- Vũng Tàu\n:::",
    );
    renderMessages(threadFetch([legacy]), { conversation: slice5Class });
    const row = (
      await screen.findByRole("group", { name: "Poll: Đi đâu?" })
    ).closest("li") as HTMLElement;
    await chooseMenuItem(row, "Recreate poll");
    const dialog = await screen.findByRole("dialog", { name: "Recreate poll" });
    expect(
      within(dialog).getByRole("switch", { name: "Allow multiple answers" }),
    ).not.toBeChecked();
    expect(
      within(dialog).getByRole("switch", { name: "Hide voters" }),
    ).not.toBeChecked();
    cleanup();

    // D4: no polls in a direct chat, so nothing to recreate there.
    renderMessages(threadFetch([legacy]), { conversation });
    const direct = (
      await screen.findByRole("group", { name: "Poll: Đi đâu?" })
    ).closest("li") as HTMLElement;
    const menu = await openMessageMenu(direct);
    expect(
      within(menu).queryByRole("menuitem", { name: "Recreate poll" }),
    ).toBeNull();
  });

  it("lets a class moderator allow students to pin from the Board, through the detail cache", async () => {
    const moderatorClass: Conversation = {
      ...slice5Class,
      allow_member_pins: false,
      viewer_access: {
        ...slice5Class.viewer_access,
        can_manage_pin_settings: true,
      },
    };
    const api = slice5Fetch(threadFetch([message(1, "Chào cả lớp")]), {
      detail: moderatorClass,
    });
    vi.stubGlobal("fetch", api.mock);
    const queryClient = new QueryClient({
      defaultOptions: {
        mutations: { retry: false },
        queries: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <I18nProvider initialLanguage="en">
          <MemoryRouter>
            <LiveThread fallback={moderatorClass} />
          </MemoryRouter>
        </I18nProvider>
      </QueryClientProvider>,
    );
    await screen.findByText("Chào cả lớp");
    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    const board = await screen.findByRole("dialog", { name: "Board" });
    const toggle = within(board).getByRole("switch", {
      name: "Allow students to pin messages",
    });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(api.state.settings).toEqual([{ allow_member_pins: true }]),
    );
    await waitFor(() => expect(toggle).toBeChecked());
    expect(toggle).not.toHaveAttribute("aria-disabled");
    expect(
      queryClient.getQueryData<Conversation>(
        conversationQueryKeys.detail(tenantID, conversationID),
      )?.allow_member_pins,
    ).toBe(true);
    expect(
      screen.getByText("Students can now pin messages."),
    ).toBeInTheDocument();
  });

  it("shows the pin switch to class moderators only", async () => {
    renderMessages(threadFetch([message(1, "Chào cả lớp")]), {
      conversation: slice5Class,
    });
    await screen.findByText("Chào cả lớp");
    fireEvent.click(screen.getByRole("button", { name: "Board" }));
    const board = await screen.findByRole("dialog", { name: "Board" });
    expect(
      within(board).queryByRole("switch", {
        name: "Allow students to pin messages",
      }),
    ).toBeNull();
  });
});

// ---- MSG-SYNC-05C (ADR-0048 v2 §6): Zalo reply jump ---------------------------

describe("ConversationMessages reply jump (MSG-SYNC-05C)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    resetViewerHiddenSnapshotsForTests();
  });

  const originalOf = (id: string) =>
    document.querySelector<HTMLLIElement>(
      `li.conversation-message[data-message-id="${id}"]`,
    );

  it("scrolls only the thread and restarts the flash on every click, even on a short thread", async () => {
    const threadScroll = stubThreadScroll();
    const original = message(1, "Đáp án là 42");
    const reply = replyMessage(
      2,
      "Hay quá",
      {
        author: original.author,
        excerpt: "Đáp án là 42",
        kind: "text",
        message_id: original.id,
        state: "active",
      },
      { own: true },
    );
    renderMessages(
      vi.fn().mockResolvedValue(jsonResponse(page([reply, original]))),
    );
    const replyRow = await rowOf("Hay quá");
    const quote = within(replyRow).getByRole("button", {
      name: "View original from TutorHub Student: Đáp án là 42",
    });
    const target = originalOf(original.id);

    fireEvent.click(quote);
    await waitFor(() =>
      expect(target).toHaveAttribute("data-highlighted", "true"),
    );
    expect(target).toHaveAttribute("data-highlight-cycle", "1");
    expect(target).toHaveFocus();
    expect(threadScroll.scrollerCalls()).toEqual([
      // jsdom lays nothing out: the clamped centre of a short thread is 0.
      { behavior: "smooth", top: 0 },
    ]);

    // A second click while it still flashes restarts it at once.
    fireEvent.click(quote);
    await waitFor(() =>
      expect(target).toHaveAttribute("data-highlight-cycle", "0"),
    );
    expect(target).toHaveAttribute("data-highlighted", "true");
    expect(threadScroll.scrollerCalls()).toHaveLength(2);
    fireEvent.click(quote);
    await waitFor(() =>
      expect(target).toHaveAttribute("data-highlight-cycle", "1"),
    );
  });

  it("jumps from a historical `> Name: excerpt` reply to its loaded original", async () => {
    stubThreadScroll();
    const older = message(1, "Đáp án là 42 nhé cả lớp, xem lại bài 3");
    const original = message(2, "Đáp án là 42 nhé cả lớp");
    const legacy = message(
      3,
      "> TutorHub Student: Đáp án là 42 nhé cả lớp\n\nCảm ơn bạn",
      { own: true },
    );
    const unmatched = message(
      4,
      "> Ai đó: Một tin không còn trong lịch sử\n\nỪ",
      { own: true },
    );
    renderMessages(
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(page([unmatched, legacy, original, older])),
        ),
    );
    const legacyRow = await rowOf("Cảm ơn bạn");
    const quote = within(legacyRow).getByRole("button", {
      name: "View original from TutorHub Student: Đáp án là 42 nhé cả lớp",
    });
    expect(quote).toHaveAttribute("data-reply-source", "legacy");
    fireEvent.click(quote);
    // The nearest earlier match wins, not the older look-alike.
    await waitFor(() =>
      expect(originalOf(original.id)).toHaveAttribute(
        "data-highlighted",
        "true",
      ),
    );
    expect(originalOf(older.id)).not.toHaveAttribute("data-highlighted");

    // No loaded match: the quote stays a static block, no button.
    const unmatchedRow = await rowOf("Ừ");
    expect(
      within(unmatchedRow).queryByRole("button", { name: /View original/ }),
    ).toBeNull();
    expect(
      unmatchedRow.querySelector("blockquote.conversation-message__quote"),
    ).toHaveTextContent("Ai đó");
  });

  it("opens the original from the bare reply bubble, but not from its text, a double click or a selection", async () => {
    stubThreadScroll();
    const original = message(1, "Câu hỏi gốc");
    const reply = replyMessage(2, "Trả lời nè", {
      author: original.author,
      excerpt: "Câu hỏi gốc",
      kind: "text",
      message_id: original.id,
      state: "active",
    });
    renderMessages(
      vi.fn().mockResolvedValue(jsonResponse(page([reply, original]))),
    );
    const replyRow = await rowOf("Trả lời nè");
    const bubble = replyRow.querySelector<HTMLElement>(
      ".conversation-message__bubble",
    );
    expect(bubble).toHaveAttribute("data-reply-jump", "true");
    const target = originalOf(original.id);
    const settle = () =>
      act(async () => {
        await new Promise((resolve) => window.setTimeout(resolve, 30));
      });

    // Text keeps its own behaviour (select, copy).
    fireEvent.click(within(replyRow).getByText("Trả lời nè"));
    await settle();
    expect(target).not.toHaveAttribute("data-highlighted");
    // Double-clicking to select a word never jumps.
    fireEvent.click(bubble!, { detail: 2 });
    await settle();
    expect(target).not.toHaveAttribute("data-highlighted");
    // A modifier click is left to the browser.
    fireEvent.click(bubble!, { ctrlKey: true, detail: 1 });
    await settle();
    expect(target).not.toHaveAttribute("data-highlighted");
    // Dragging to select text never jumps.
    const selection = vi.spyOn(window, "getSelection").mockReturnValue({
      isCollapsed: false,
      toString: () => "Trả lời",
    } as Selection);
    fireEvent.click(bubble!, { detail: 1 });
    await settle();
    expect(target).not.toHaveAttribute("data-highlighted");
    selection.mockRestore();

    fireEvent.click(bubble!, { detail: 1 });
    await waitFor(() =>
      expect(target).toHaveAttribute("data-highlighted", "true"),
    );
  });

  it("keeps recalled, removed and hidden originals unclickable with no former text", async () => {
    stubThreadScroll();
    const recalled = tombstone(1, "recalled");
    const replies = [
      replyMessage(2, "Trả lời tin thu hồi", {
        message_id: recalled.id,
        state: "recalled",
      }),
      replyMessage(3, "Trả lời tin bị gỡ", {
        message_id: "10000000-0000-4000-8000-000000000099",
        state: "moderated",
      }),
      replyMessage(4, "Trả lời tin đã ẩn", {
        message_id: "10000000-0000-4000-8000-000000000098",
        state: "hidden",
      }),
    ];
    renderMessages(
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(page([...replies].reverse().concat(recalled))),
        ),
    );
    for (const [text, label] of [
      ["Trả lời tin thu hồi", "This message was unsent."],
      ["Trả lời tin bị gỡ", "Message removed by teacher"],
      ["Trả lời tin đã ẩn", null],
    ] as const) {
      const row = await rowOf(text);
      const quote = row.querySelector(
        ".conversation-message__quote--unavailable",
      );
      expect(quote).not.toBeNull();
      expect(quote?.querySelector("em")).not.toBeNull();
      if (label) expect(quote).toHaveTextContent(label);
      expect(
        within(row).queryByRole("button", { name: /View original/ }),
      ).toBeNull();
      const bubble = row.querySelector(".conversation-message__bubble");
      expect(bubble).not.toHaveAttribute("data-reply-jump");
      fireEvent.click(bubble!, { detail: 1 });
    }
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 30));
    });
    expect(document.querySelector("li[data-highlighted='true']")).toBeNull();
  });
});

describe("ConversationMessages Zalo delete and Teams code (MSG-TEAMS-CODE-ZALO-MENU-01)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
    resetViewerHiddenSnapshotsForTests();
  });

  it("hides history up to the deletion watermark and stops loading older pages", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/messages")) {
        return Promise.resolve(
          jsonResponse(
            page([message(6, "Tin mới sau khi xóa"), message(5, "Tin cũ")], {
              nextCursor: "older",
            }),
          ),
        );
      }
      return Promise.resolve(jsonResponse({ items: [] }));
    });
    renderMessages(fetchMock, { hiddenThroughSequence: 5 });
    expect(await screen.findByText("Tin mới sau khi xóa")).toBeInTheDocument();
    expect(screen.queryByText("Tin cũ")).not.toBeInTheDocument();
    // Everything older than the watermark is deleted history.
    expect(
      screen.queryByRole("button", { name: "Load older messages" }),
    ).not.toBeInTheDocument();
  });

  it("greets an empty thread when every loaded message was deleted", async () => {
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/messages")) {
        return Promise.resolve(
          jsonResponse(page([message(3, "Đã xóa ở phía tôi")])),
        );
      }
      return Promise.resolve(jsonResponse({ items: [] }));
    });
    renderMessages(fetchMock, { hiddenThroughSequence: 3 });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() =>
      expect(
        screen.queryByRole("list", { name: "Persistent message history" }),
      ).toBeNull(),
    );
    expect(screen.queryByText("Đã xóa ở phía tôi")).not.toBeInTheDocument();
  });

  it("shows a sent code block as a Teams card in the thread", async () => {
    const code = "for i in range(3):\n    print(i)";
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      if (url.pathname.endsWith("/messages")) {
        return Promise.resolve(
          jsonResponse(
            page([message(2, "Mẫu:\n```python\n" + code + "\n```")]),
          ),
        );
      }
      return Promise.resolve(jsonResponse({ items: [] }));
    });
    renderMessages(fetchMock);
    const card = await screen.findByRole("figure", {
      name: "Python code block, 2 lines",
    });
    expect(card.querySelector("pre code")?.textContent).toBe(code);
    expect(card.querySelector(".chat-code__gutter")?.textContent).toBe("1\n2");
    expect(within(card).getByRole("button", { name: "Copy" })).toBeEnabled();
  });
});

const lavieHandoff = vi.hoisted(() => ({ staged: [] as unknown[] }));

vi.mock("../features/lavie/lavieQuoteHandoff", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../features/lavie/lavieQuoteHandoff")
    >();
  return {
    ...actual,
    stageLavieQuote: (draft: Parameters<typeof actual.stageLavieQuote>[0]) => {
      lavieHandoff.staged.push(draft);
      return actual.stageLavieQuote(draft);
    },
  };
});

describe("ConversationMessages ✨ Ask Lavie AI (LAVIE-02B)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    lavieHandoff.staged = [];
    resetViewerHiddenSnapshotsForTests();
  });

  function withLavie(
    mock: ReturnType<typeof threadFetch>,
    lavie: boolean,
  ): ReturnType<typeof threadFetch> {
    const forward = mock as unknown as (request: Request) => Promise<Response>;
    const wrapped = vi.fn((request: Request) => {
      if (new URL(request.url).pathname.endsWith("/capabilities")) {
        return Promise.resolve(
          jsonResponse({
            can_manage_overrides: false,
            features: {
              file_uploads: { enabled: true },
              lavie_ai: { enabled: lavie },
            },
            operations: {},
            quotas: {},
            tenant_id: tenantID,
          }),
        );
      }
      return forward(request);
    });
    return Object.assign(wrapped, { servesSharedBoard: true });
  }

  it("offers Ask Lavie AI first on a text message and hands over its quote", async () => {
    renderMessages(
      withLavie(
        threadFetch([message(1, "Cho tam giác **ABC** vuông tại A")]),
        true,
      ),
    );
    const item = await rowOf("ABC");
    await waitFor(async () => {
      const menu = await openMessageMenu(item);
      expect(within(menu).getAllByRole("menuitem")[0]).toHaveTextContent(
        "Ask Lavie AI",
      );
      fireEvent.keyDown(menu, { key: "Escape" });
    });
    await chooseMenuItem(item, "Ask Lavie AI");
    expect(lavieHandoff.staged).toEqual([
      {
        conversationID,
        excerpt: "Cho tam giác ABC vuông tại A",
        kind: "text",
        messageID: message(1, "x").id,
      },
    ]);
    for (let index = 0; index < localStorage.length; index += 1) {
      expect(
        localStorage.getItem(localStorage.key(index) ?? "") ?? "",
      ).not.toContain("tam giác");
    }
  });

  it("quotes a message that is one code block as code", async () => {
    renderMessages(
      withLavie(
        threadFetch([message(1, "```python\nprint(sum(range(10)))\n```")]),
        true,
      ),
    );
    const item = (await screen.findByText(/print\(sum/)).closest(
      "li",
    ) as HTMLElement;
    await waitFor(async () => {
      const menu = await openMessageMenu(item);
      expect(
        within(menu).queryByRole("menuitem", { name: "Ask Lavie AI" }),
      ).not.toBeNull();
      fireEvent.keyDown(menu, { key: "Escape" });
    });
    await chooseMenuItem(item, "Ask Lavie AI");
    expect(lavieHandoff.staged).toEqual([
      expect.objectContaining({
        excerpt: "print(sum(range(10)))",
        kind: "code",
      }),
    ]);
  });

  it("hides Ask Lavie AI when Lavie is off for the organization", async () => {
    renderMessages(
      withLavie(threadFetch([message(1, "Bài 2 làm sao?")]), false),
    );
    const item = await rowOf("Bài 2 làm sao?");
    const menu = await openMessageMenu(item);
    expect(within(menu).getAllByRole("menuitem").length).toBeGreaterThan(0);
    expect(
      within(menu).queryByRole("menuitem", { name: "Ask Lavie AI" }),
    ).toBeNull();
  });

  it("never offers it on a recalled message", async () => {
    renderMessages(
      withLavie(
        threadFetch([
          message(1, null, { deleted: true }),
          message(2, "Còn tin này"),
        ]),
        true,
      ),
    );
    const active = await rowOf("Còn tin này");
    const rows = screen
      .getAllByRole("listitem")
      .filter((row) => row.classList.contains("conversation-message--deleted"));
    expect(rows).toHaveLength(1);
    expect(
      within(rows[0] as HTMLElement).queryByRole("button", { name: "More" }),
    ).toBeNull();
    await waitFor(async () => {
      const menu = await openMessageMenu(active);
      expect(
        within(menu).queryByRole("menuitem", { name: "Ask Lavie AI" }),
      ).not.toBeNull();
    });
  });
});

describe("ConversationMessages Lavie share cards (LAVIE-04B)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    resetViewerHiddenSnapshotsForTests();
  });

  const fileID = "0f9c2a41-6b0e-4d7c-9a51-2f6e8d3b1c70";

  function shareMessage(
    sequence: number,
    share: LavieMessageShareSummary,
  ): Message {
    const base = message(sequence, share.title);
    if (base.state !== "active") throw new Error("shares are active");
    return { ...base, content: "", lavie_share: share };
  }

  async function sha256(text: string) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(text),
    );
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  }

  /** Serves `GET …/lavie/shares/{message_id}` (a status for a problem). */
  function withShares(
    mock: ReturnType<typeof threadFetch>,
    details: Record<string, LavieMessageShareDetail | number>,
  ): ReturnType<typeof threadFetch> {
    const forward = mock as unknown as (request: Request) => Promise<Response>;
    const wrapped = vi.fn((request: Request) => {
      const match = /\/lavie\/shares\/([^/]+)$/.exec(
        new URL(request.url).pathname,
      );
      const detail = match ? details[match[1] ?? ""] : undefined;
      if (request.method === "GET" && detail !== undefined) {
        return Promise.resolve(
          typeof detail === "number"
            ? jsonResponse(
                {
                  code: "not_found",
                  status: detail,
                  title: "Not found",
                  type: "about:blank",
                },
                detail,
              )
            : jsonResponse(detail),
        );
      }
      return forward(request);
    });
    return Object.assign(wrapped, { servesSharedBoard: true });
  }

  it("shows a shared answer as a card and opens it read-only, then returns focus", async () => {
    const shared = shareMessage(1, {
      share_kind: "turn",
      student_note: "Em chưa hiểu bước 2",
      title: "Định lý Pi-ta-go",
    });
    renderMessages(
      withShares(threadFetch([shared]), {
        [shared.id]: {
          answer_text: `Bước 1 [[cite:${fileID}#p3]].\n[[artifact:demo@1]]\nBước 2.`,
          mode: "tutor",
          question_text: "Chứng minh định lý Pi-ta-go?",
          share_kind: "turn",
          student_note: "Em chưa hiểu bước 2",
          title: "Định lý Pi-ta-go",
        },
      }),
    );

    const card = await screen.findByRole("region", {
      name: "Shared from Lavie AI: Định lý Pi-ta-go",
    });
    expect(card).toHaveTextContent("Q&A");
    expect(card).toHaveTextContent("Em chưa hiểu bước 2");
    const open = within(card).getByRole("button", { name: "View Q&A" });
    open.focus();
    fireEvent.click(open);

    const dialog = await screen.findByRole(
      "dialog",
      {
        name: "Định lý Pi-ta-go",
      },
      { timeout: 5000 },
    );
    expect(
      await within(dialog).findByText("Chứng minh định lý Pi-ta-go?"),
    ).toBeInTheDocument();
    await waitFor(() => expect(dialog).toHaveTextContent("Bước 2."));
    // The artifact line is left out; the citation is a plain chip.
    expect(dialog).toHaveTextContent("(Artifact not included in this share)");
    expect(dialog.textContent).not.toContain("[[artifact:");
    expect(dialog.textContent).not.toContain("[[cite:");
    expect(dialog.querySelector("span.lavie-cite")).not.toBeNull();
    expect(dialog.querySelector("button.lavie-cite")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(open).toHaveFocus());
  });

  it("checks a shared artifact's SHA-256 before showing it", async () => {
    const content = "# Tóm tắt\n\nHai cạnh góc vuông.";
    const good = shareMessage(1, {
      artifact_type: "markdown",
      artifact_version: 2,
      share_kind: "artifact",
      student_note: "",
      title: "Tóm tắt bài học",
    });
    const tampered = shareMessage(2, {
      artifact_type: "markdown",
      artifact_version: 1,
      share_kind: "artifact",
      student_note: "",
      title: "Bản bị sửa",
    });
    const detail = {
      artifact_content: content,
      artifact_key: "summary",
      artifact_sha256: await sha256(content),
      artifact_type: "markdown",
      artifact_version: 2,
      share_kind: "artifact",
      student_note: "",
      title: "Tóm tắt bài học",
    } as const;
    renderMessages(
      withShares(threadFetch([good, tampered]), {
        [good.id]: detail,
        [tampered.id]: {
          ...detail,
          artifact_content: `${content} (đã sửa)`,
          title: "Bản bị sửa",
        },
      }),
    );

    const card = await screen.findByRole("region", {
      name: "Shared from Lavie AI: Tóm tắt bài học",
    });
    expect(card).toHaveTextContent("Artifact · Document v2");
    fireEvent.click(
      within(card).getByRole("button", { name: "View artifact" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Tóm tắt bài học",
    });
    expect(
      await within(dialog).findByRole("heading", { name: "Tóm tắt" }),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    const other = await screen.findByRole("region", {
      name: "Shared from Lavie AI: Bản bị sửa",
    });
    fireEvent.click(
      within(other).getByRole("button", { name: "View artifact" }),
    );
    const broken = await screen.findByRole("dialog", { name: "Bản bị sửa" });
    expect(await within(broken).findByRole("alert")).toBeInTheDocument();
    expect(broken).not.toHaveTextContent("(đã sửa)");
  });

  it("explains a recalled share (404) and keeps the card readable", async () => {
    const shared = shareMessage(1, {
      artifact_type: "quiz",
      artifact_version: 1,
      share_kind: "artifact",
      student_note: "",
      title: "Trắc nghiệm chương 1",
    });
    renderMessages(withShares(threadFetch([shared]), { [shared.id]: 404 }));
    const card = await screen.findByRole("region", {
      name: "Shared from Lavie AI: Trắc nghiệm chương 1",
    });
    fireEvent.click(
      within(card).getByRole("button", { name: "Take the quiz" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Trắc nghiệm chương 1",
    });
    expect(
      await within(dialog).findByText("This content was recalled"),
    ).toBeInTheDocument();
  });
});
