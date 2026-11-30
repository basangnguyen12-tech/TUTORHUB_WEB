import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Conversation, Message } from "@tutorhub/api-client";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InfiniteData } from "@tanstack/react-query";
import type { MessagePage } from "@tutorhub/api-client";
import {
  conversationQueryKeys,
  useConversations,
  useCreateDirectConversation,
  useDeleteConversationMessage,
  useEnsureClassConversation,
  useEnsureMediaSpaceConversation,
  useMarkConversationListRead,
  useMarkConversationReactionsRead,
  useSendConversationMessage,
  useUpdateClassConversationSettings,
  useUpdateRoomConversationSettings,
  useUploadConversationAttachment,
} from "./conversations";
import type { ConversationPage } from "@tutorhub/api-client";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const classID = "a912f628-f3d2-4c18-84c6-42a9e858dc8d";
const mediaSpaceID = "3b96de90-4d8b-460f-aafd-a1e814b0a6bf";

const conversation: Conversation = {
  id: conversationID,
  kind: "direct",
  title: "TutorHub Student",
  participants: [
    {
      user_id: "be85eb92-0f18-4163-85ba-50e4d343d632",
      display_name: "TutorHub Teacher",
    },
    {
      user_id: "53f0dac5-6c10-46ff-bcb8-da03d07bc142",
      display_name: "TutorHub Student",
    },
  ],
  viewer_access: { can_post_messages: true },
  unread_count: 0,
  unread_count_capped: false,
  created_at: "2026-08-03T09:00:00Z",
  updated_at: "2026-08-03T09:00:00Z",
};

const sentMessage = {
  id: "bd7375d9-0588-4b14-9567-06b230974975",
  conversation_id: conversationID,
  client_message_id: "78c0f30f-c4f8-4b66-bac3-e31db5062fb8",
  sequence: 1,
  author: conversation.participants[0]!,
  state: "active",
  content: "Retry safely",
  version: 1,
  created_at: "2026-08-08T12:00:00Z",
  updated_at: "2026-08-08T12:00:00Z",
} satisfies Message;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function ListProbe() {
  const query = useConversations(tenantID);
  if (!query.data) {
    return <span>loading</span>;
  }
  return (
    <>
      <span>{query.data.pages.flatMap((page) => page.items).length}</span>
      {query.hasNextPage && (
        <button onClick={() => void query.fetchNextPage()} type="button">
          next
        </button>
      )}
    </>
  );
}

function MutationProbe() {
  const direct = useCreateDirectConversation(tenantID);
  const classConversation = useEnsureClassConversation(tenantID);
  const roomConversation = useEnsureMediaSpaceConversation(tenantID);
  return (
    <>
      <button
        onClick={() =>
          direct.mutate({ target_member_email: "student@example.com" })
        }
        type="button"
      >
        direct
      </button>
      <button onClick={() => classConversation.mutate(classID)} type="button">
        class
      </button>
      <button
        onClick={() => roomConversation.mutate(mediaSpaceID)}
        type="button"
      >
        room
      </button>
      <output>
        {direct.data?.id ??
          classConversation.data?.id ??
          roomConversation.data?.id ??
          "none"}
      </output>
    </>
  );
}

function MessageMutationProbe() {
  const send = useSendConversationMessage(tenantID, conversationID);
  return (
    <>
      <button
        onClick={() =>
          send.mutate({
            client_message_id: sentMessage.client_message_id,
            content: sentMessage.content ?? "",
          })
        }
        type="button"
      >
        send
      </button>
      <output>{send.data?.id ?? "none"}</output>
    </>
  );
}

function renderProbe(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  });
  render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  return queryClient;
}

describe("conversation queries", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("uses tenant-scoped keyset pagination without losing the first page", async () => {
    const requests: Request[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        const cursor = new URL(request.url).searchParams.get("cursor");
        return Promise.resolve(
          jsonResponse({
            items: cursor
              ? [{ ...conversation, id: crypto.randomUUID() }]
              : [conversation],
            next_cursor: cursor ? null : "next+/cursor",
          }),
        );
      }),
    );

    renderProbe(<ListProbe />);

    expect(await screen.findByText("1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "next" }));
    expect(await screen.findByText("2")).toBeInTheDocument();

    expect(requests).toHaveLength(2);
    expect(requests[0]?.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
      tenantID,
    );
    expect(
      new URL(requests[0]?.url ?? "http://localhost").searchParams.get("limit"),
    ).toBe("25");
    expect(
      new URL(requests[1]?.url ?? "http://localhost").searchParams.get(
        "cursor",
      ),
    ).toBe("next+/cursor");
  });

  it("rotates CSRF, sends only the direct target email, and seeds detail cache", async () => {
    const requests: Request[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        if (new URL(request.url).pathname.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(
            jsonResponse({ csrf_token: "conversation-csrf" }),
          );
        }
        return Promise.resolve(jsonResponse(conversation, 201));
      }),
    );
    const queryClient = renderProbe(<MutationProbe />);

    fireEvent.click(screen.getByRole("button", { name: "direct" }));
    expect(await screen.findByText(conversationID)).toBeInTheDocument();

    const createRequest = requests[1];
    expect(createRequest?.headers.get("X-CSRF-Token")).toBe(
      "conversation-csrf",
    );
    expect(createRequest?.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
      tenantID,
    );
    await expect(createRequest?.clone().json()).resolves.toEqual({
      target_member_email: "student@example.com",
    });
    expect(
      queryClient.getQueryData(
        conversationQueryKeys.detail(tenantID, conversationID),
      ),
    ).toEqual(conversation);
  });

  it("ensures a class conversation with class scope and no participant body", async () => {
    const requests: Request[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        if (new URL(request.url).pathname.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(jsonResponse({ csrf_token: "class-csrf" }));
        }
        return Promise.resolve(
          jsonResponse({
            ...conversation,
            kind: "class",
            class_id: classID,
            class_status: "active",
            title: "Cơ sở An toàn thông tin",
          }),
        );
      }),
    );
    renderProbe(<MutationProbe />);

    fireEvent.click(screen.getByRole("button", { name: "class" }));
    await waitFor(() => expect(requests).toHaveLength(2));

    const ensureRequest = requests[1];
    expect(new URL(ensureRequest?.url ?? "http://localhost").pathname).toBe(
      `/api/v1/classes/${classID}/conversation`,
    );
    expect(ensureRequest?.headers.get("X-CSRF-Token")).toBe("class-csrf");
    expect(await ensureRequest?.clone().text()).toBe("");
  });

  it("ensures the canonical room conversation with media-space scope and no message payload", async () => {
    const requests: Request[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        if (new URL(request.url).pathname.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(jsonResponse({ csrf_token: "room-csrf" }));
        }
        return Promise.resolve(
          jsonResponse({
            ...conversation,
            kind: "room",
            media_space_id: mediaSpaceID,
            media_space_status: "open",
            title: "Weekly tutoring room",
          }),
        );
      }),
    );
    renderProbe(<MutationProbe />);

    fireEvent.click(screen.getByRole("button", { name: "room" }));
    await waitFor(() => expect(requests).toHaveLength(2));

    const ensureRequest = requests[1];
    expect(new URL(ensureRequest?.url ?? "http://localhost").pathname).toBe(
      `/api/v1/media/spaces/${mediaSpaceID}/conversation`,
    );
    expect(ensureRequest?.headers.get("X-CSRF-Token")).toBe("room-csrf");
    expect(ensureRequest?.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
      tenantID,
    );
    expect(await ensureRequest?.clone().text()).toBe("");
  });

  it("retries one transient message failure with the same idempotency key", async () => {
    const requests: Request[] = [];
    let messageAttempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        const path = new URL(request.url).pathname;
        if (path.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(
            jsonResponse({ csrf_token: `message-csrf-${requests.length}` }),
          );
        }
        messageAttempts += 1;
        return Promise.resolve(
          messageAttempts === 1
            ? jsonResponse(
                {
                  type: "urn:tutorhub:problem:http-503",
                  title: "Temporarily unavailable",
                  status: 503,
                },
                503,
              )
            : jsonResponse(sentMessage, 201),
        );
      }),
    );
    renderProbe(<MessageMutationProbe />);

    fireEvent.click(screen.getByRole("button", { name: "send" }));
    expect(await screen.findByText(sentMessage.id)).toBeInTheDocument();

    const messageRequests = requests.filter((request) =>
      new URL(request.url).pathname.endsWith(
        `/api/v1/conversations/${conversationID}/messages`,
      ),
    );
    expect(messageRequests).toHaveLength(2);
    await expect(messageRequests[0]?.clone().json()).resolves.toEqual({
      client_message_id: sentMessage.client_message_id,
      content: sentMessage.content,
    });
    await expect(messageRequests[1]?.clone().json()).resolves.toEqual({
      client_message_id: sentMessage.client_message_id,
      content: sentMessage.content,
    });
    expect(
      requests.filter((request) =>
        new URL(request.url).pathname.endsWith("/api/v1/auth/csrf"),
      ),
    ).toHaveLength(2);
  });

  it("ROOM-CHAT-01 seeds the sent message into the newest cached page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(jsonResponse({ csrf_token: "send-csrf" }));
        }
        if (request.method === "GET") {
          return new Promise<Response>(() => undefined);
        }
        return Promise.resolve(jsonResponse(sentMessage, 201));
      }),
    );
    const queryClient = new QueryClient({
      defaultOptions: {
        mutations: { retry: false },
        queries: { retry: false },
      },
    });
    queryClient.setQueryData<InfiniteData<MessagePage>>(
      conversationQueryKeys.messages(tenantID, conversationID),
      {
        pageParams: [undefined],
        pages: [
          {
            items: [],
            read_state: null,
            unread_count: 0,
            unread_count_capped: false,
          },
        ],
      },
    );
    render(
      <QueryClientProvider client={queryClient}>
        <MessageMutationProbe />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "send" }));
    expect(await screen.findByText(sentMessage.id)).toBeInTheDocument();
    const cached = queryClient.getQueryData<InfiniteData<MessagePage>>(
      conversationQueryKeys.messages(tenantID, conversationID),
    );
    expect(cached?.pages[0]?.items.map((item) => item.id)).toEqual([
      sentMessage.id,
    ]);
  });

  it("ROOM-CHAT-01 updates the room posting switch, uploads with CSRF and tombstones messages", async () => {
    const requests: Request[] = [];
    const paused = {
      ...conversation,
      kind: "room" as const,
      participant_chat_enabled: false,
      participants: [],
      viewer_access: {
        can_moderate_chat: true,
        can_post_messages: true,
        can_upload_attachments: true,
      },
    };
    const tombstone = {
      ...sentMessage,
      content: undefined,
      deleted_at: "2026-08-08T12:05:00Z",
      state: "deleted" as const,
      version: 2,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        const path = new URL(request.url).pathname;
        if (path.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(
            jsonResponse({ csrf_token: `csrf-${requests.length}` }),
          );
        }
        if (path.endsWith("/room-settings")) {
          return Promise.resolve(jsonResponse(paused));
        }
        if (path.endsWith("/attachments")) {
          return Promise.resolve(
            jsonResponse(
              {
                conversation_id: conversationID,
                created_at: "2026-08-08T12:00:00Z",
                display_name: "de.pdf",
                id: "0c7f6a4e-7f0e-4a3e-9c55-0b5b1c7d0a11",
                kind: "file",
                media_type: "application/pdf",
                size_bytes: 4,
              },
              201,
            ),
          );
        }
        return Promise.resolve(jsonResponse(tombstone));
      }),
    );
    function RoomChatProbe() {
      const settings = useUpdateRoomConversationSettings(
        tenantID,
        conversationID,
      );
      const upload = useUploadConversationAttachment(tenantID, conversationID);
      const remove = useDeleteConversationMessage(tenantID, conversationID);
      return (
        <>
          <button onClick={() => settings.mutate(false)} type="button">
            pause
          </button>
          <button
            onClick={() =>
              upload.mutate({
                clientAttachmentID: "d4c2b0a1-1e2f-4a5b-8c9d-0e1f2a3b4c5d",
                file: new Blob(["%PDF"], { type: "application/pdf" }),
                fileName: "de.pdf",
              })
            }
            type="button"
          >
            upload
          </button>
          <button
            onClick={() =>
              remove.mutate({ expectedVersion: 1, messageID: sentMessage.id })
            }
            type="button"
          >
            delete
          </button>
          <output>
            {[
              settings.data?.participant_chat_enabled === false ? "paused" : "",
              upload.data?.display_name ?? "",
              remove.data?.state ?? "",
            ].join("|")}
          </output>
        </>
      );
    }
    const queryClient = renderProbe(<RoomChatProbe />);
    fireEvent.click(screen.getByRole("button", { name: "pause" }));
    expect(await screen.findByText("paused||")).toBeInTheDocument();
    expect(
      queryClient.getQueryData<Conversation>(
        conversationQueryKeys.detail(tenantID, conversationID),
      )?.participant_chat_enabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "upload" }));
    expect(await screen.findByText("paused|de.pdf|")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "delete" }));
    expect(
      await screen.findByText("paused|de.pdf|deleted"),
    ).toBeInTheDocument();

    const settingsRequest = requests.find((request) =>
      new URL(request.url).pathname.endsWith("/room-settings"),
    );
    expect(settingsRequest?.method).toBe("PATCH");
    expect(settingsRequest?.headers.get("X-CSRF-Token")).toMatch(/^csrf-/u);
    await expect(settingsRequest?.clone().json()).resolves.toEqual({
      participant_chat_enabled: false,
    });
    const uploadRequest = requests.find((request) =>
      new URL(request.url).pathname.endsWith("/attachments"),
    );
    expect(uploadRequest?.headers.get("Content-Type")).toMatch(
      /^multipart\/form-data/u,
    );
    expect(uploadRequest?.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
      tenantID,
    );
    const deleteRequest = requests.find(
      (request) => request.method === "DELETE",
    );
    await expect(deleteRequest?.clone().json()).resolves.toEqual({
      expected_version: 1,
    });
  });

  it("MSG-SYNC-05B merges settings responses into detail and list rows without losing projections", async () => {
    const requests: Request[] = [];
    const classConversation: Conversation = {
      ...conversation,
      allow_member_pins: false,
      kind: "class",
      last_message: {
        author: conversation.participants[0]!,
        created_at: "2026-08-08T12:00:00Z",
        excerpt: "Chào cả lớp",
        kind: "text",
        message_id: sentMessage.id,
        sequence: 1,
        state: "active",
      },
      participants: [],
      unseen_reaction_count: 2,
      unseen_reaction_message_id: sentMessage.id,
      viewer_access: {
        can_manage_pin_settings: true,
        can_pin_messages: true,
        can_post_messages: true,
      },
    };
    // The PUT answer repeats neither last_message nor the indicator.
    const {
      last_message: _last,
      unseen_reaction_count: _count,
      unseen_reaction_message_id: _id,
      ...bare
    } = classConversation;
    void _last;
    void _count;
    void _id;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        const path = new URL(request.url).pathname;
        if (path.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(jsonResponse({ csrf_token: "pins-csrf" }));
        }
        return Promise.resolve(
          jsonResponse({ ...bare, allow_member_pins: true }),
        );
      }),
    );
    function ClassSettingsProbe() {
      const settings = useUpdateClassConversationSettings(
        tenantID,
        conversationID,
      );
      return (
        <>
          <button onClick={() => settings.mutate(true)} type="button">
            allow
          </button>
          <output>{settings.isSuccess ? "saved" : "idle"}</output>
        </>
      );
    }
    const queryClient = renderProbe(<ClassSettingsProbe />);
    queryClient.setQueryData(
      conversationQueryKeys.detail(tenantID, conversationID),
      classConversation,
    );
    queryClient.setQueryData<InfiniteData<ConversationPage>>(
      conversationQueryKeys.list(tenantID),
      { pageParams: [undefined], pages: [{ items: [classConversation] }] },
    );
    fireEvent.click(screen.getByRole("button", { name: "allow" }));
    expect(await screen.findByText("saved")).toBeInTheDocument();
    const detail = queryClient.getQueryData<Conversation>(
      conversationQueryKeys.detail(tenantID, conversationID),
    );
    expect(detail?.allow_member_pins).toBe(true);
    expect(detail?.last_message?.excerpt).toBe("Chào cả lớp");
    expect(detail?.unseen_reaction_count).toBe(2);
    const row = queryClient.getQueryData<InfiniteData<ConversationPage>>(
      conversationQueryKeys.list(tenantID),
    )?.pages[0]?.items[0];
    expect(row?.allow_member_pins).toBe(true);
    expect(row?.unseen_reaction_message_id).toBe(sentMessage.id);
    const put = requests.find((request) => request.method === "PUT");
    expect(new URL(put?.url ?? "").pathname).toBe(
      `/api/v1/conversations/${conversationID}/class-settings`,
    );
    expect(put?.headers.get("X-CSRF-Token")).toBe("pins-csrf");
    await expect(put?.clone().json()).resolves.toEqual({
      allow_member_pins: true,
    });
  });

  it("MSG-SYNC-05B clears the unseen-reaction indicator everywhere and restores it on failure", async () => {
    let fail = false;
    const requests: Request[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        requests.push(request);
        const path = new URL(request.url).pathname;
        if (path.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(jsonResponse({ csrf_token: "seen-csrf" }));
        }
        return Promise.resolve(
          fail
            ? jsonResponse({ code: "conversation_not_found", status: 404 }, 404)
            : jsonResponse({
                seen_at: "2026-08-08T12:10:00Z",
                unseen_reaction_count: 0,
              }),
        );
      }),
    );
    function SeenProbe() {
      const seen = useMarkConversationReactionsRead(tenantID, conversationID);
      return (
        <>
          <button onClick={() => seen.mutate()} type="button">
            seen
          </button>
          <output>{seen.status}</output>
        </>
      );
    }
    const queryClient = renderProbe(<SeenProbe />);
    const reactor = { display_name: "Nguyễn Minh Anh", user_id: "u-reactor" };
    const seed = () => {
      const flagged = {
        // MSG-SYNC-05C: Zalo's newest reaction and its reactor.
        unseen_reaction_actor: reactor,
        unseen_reaction_count: 3,
        unseen_reaction_key: "sad" as const,
        unseen_reaction_message_id: sentMessage.id,
      };
      queryClient.setQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, conversationID),
        {
          pageParams: [undefined],
          pages: [
            {
              items: [sentMessage],
              read_state: null,
              unread_count: 1,
              unread_count_capped: false,
              ...flagged,
            },
          ],
        },
      );
      queryClient.setQueryData(
        conversationQueryKeys.detail(tenantID, conversationID),
        { ...conversation, unread_count: 1, ...flagged },
      );
      queryClient.setQueryData<InfiniteData<ConversationPage>>(
        conversationQueryKeys.list(tenantID),
        {
          pageParams: [undefined],
          pages: [
            { items: [{ ...conversation, unread_count: 1, ...flagged }] },
          ],
        },
      );
    };
    const read = () => ({
      detail: queryClient.getQueryData<Conversation>(
        conversationQueryKeys.detail(tenantID, conversationID),
      ),
      page: queryClient.getQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, conversationID),
      )?.pages[0],
      row: queryClient.getQueryData<InfiniteData<ConversationPage>>(
        conversationQueryKeys.list(tenantID),
      )?.pages[0]?.items[0],
    });

    seed();
    fireEvent.click(screen.getByRole("button", { name: "seen" }));
    expect(await screen.findByText("success")).toBeInTheDocument();
    const cleared = read();
    for (const value of [cleared.page, cleared.detail, cleared.row]) {
      expect(value?.unseen_reaction_count).toBe(0);
      expect(value?.unseen_reaction_message_id).toBeUndefined();
      expect(value?.unseen_reaction_key).toBeUndefined();
      expect(value?.unseen_reaction_actor).toBeUndefined();
    }
    // Acknowledging reactions never touches unread state.
    expect(cleared.page?.unread_count).toBe(1);
    expect(cleared.row?.unread_count).toBe(1);
    const post = requests.find((request) => request.method === "POST");
    expect(new URL(post?.url ?? "").pathname).toBe(
      `/api/v1/conversations/${conversationID}/reactions/read`,
    );
    expect(post?.headers.get("X-CSRF-Token")).toBe("seen-csrf");

    fail = true;
    seed();
    fireEvent.click(screen.getByRole("button", { name: "seen" }));
    expect(await screen.findByText("error")).toBeInTheDocument();
    const restored = read();
    for (const value of [restored.page, restored.detail, restored.row]) {
      expect(value?.unseen_reaction_count).toBe(3);
      expect(value?.unseen_reaction_message_id).toBe(sentMessage.id);
      expect(value?.unseen_reaction_key).toBe("sad");
      expect(value?.unseen_reaction_actor).toEqual(reactor);
    }
  });

  it("MSG-SYNC-05C never lets a list refresh read before the acknowledgement bring the line back", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith("/api/v1/auth/csrf")) {
          return Promise.resolve(jsonResponse({ csrf_token: "seen-csrf" }));
        }
        return Promise.resolve(
          jsonResponse({
            seen_at: "2026-08-08T12:10:00Z",
            unseen_reaction_count: 0,
          }),
        );
      }),
    );
    function SeenProbe() {
      const seen = useMarkConversationReactionsRead(tenantID, conversationID);
      return (
        <>
          <button onClick={() => seen.mutate()} type="button">
            seen
          </button>
          <output>{seen.status}</output>
        </>
      );
    }
    const queryClient = renderProbe(<SeenProbe />);
    const stale: Conversation = {
      ...conversation,
      unseen_reaction_actor: { display_name: "Lê Thu Hà", user_id: "u-2" },
      unseen_reaction_count: 1,
      unseen_reaction_key: "angry",
    };
    const listKey = conversationQueryKeys.list(tenantID);
    queryClient.setQueryData<InfiniteData<ConversationPage>>(listKey, {
      pageParams: [undefined],
      pages: [{ items: [stale] }],
    });
    // A list refresh started before the acknowledgement answers late with
    // the old line.
    let answer: (page: ConversationPage) => void = () => undefined;
    const late = queryClient
      .fetchInfiniteQuery({
        initialPageParam: undefined as string | undefined,
        queryFn: () =>
          new Promise<ConversationPage>((resolve) => {
            answer = resolve;
          }),
        queryKey: listKey,
        staleTime: 0,
      })
      .catch(() => undefined);
    await waitFor(() =>
      expect(queryClient.getQueryState(listKey)?.fetchStatus).toBe("fetching"),
    );

    fireEvent.click(screen.getByRole("button", { name: "seen" }));
    expect(await screen.findByText("success")).toBeInTheDocument();
    answer({ items: [stale] });
    await late;
    const row =
      queryClient.getQueryData<InfiniteData<ConversationPage>>(listKey)
        ?.pages[0]?.items[0];
    expect(row?.unseen_reaction_count).toBe(0);
    expect(row?.unseen_reaction_key).toBeUndefined();
    expect(row?.unseen_reaction_actor).toBeUndefined();
  });

  it("MSG-TEAMS-CODE-ZALO-MENU-01 marks a list row read without opening it", async () => {
    let fail = false;
    const posts: { body: string; path: string; token: string | null }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith("/api/v1/auth/csrf")) {
          return jsonResponse({ csrf_token: "row-csrf" });
        }
        if (request.method === "POST") {
          posts.push({
            body: await request.text(),
            path,
            token: request.headers.get("X-CSRF-Token"),
          });
          if (fail) {
            return jsonResponse(
              { code: "conversation_not_found", status: 404 },
              404,
            );
          }
          return path.endsWith("/reactions/read")
            ? jsonResponse({
                seen_at: "2026-08-08T12:10:00Z",
                unseen_reaction_count: 0,
              })
            : jsonResponse({
                last_read_message_id: sentMessage.id,
                last_read_sequence: 4,
                updated_at: "2026-08-08T12:10:00Z",
              });
        }
        return jsonResponse({ items: [] });
      }),
    );
    const row: Conversation = {
      ...conversation,
      last_message: {
        author: conversation.participants[1]!,
        created_at: "2026-08-08T12:00:00Z",
        message_id: sentMessage.id,
        sequence: 4,
        state: "active",
      },
      unread_count: 4,
      unseen_reaction_count: 2,
      unseen_reaction_key: "like",
    };
    function ListReadProbe() {
      const read = useMarkConversationListRead(tenantID);
      return (
        <>
          <button onClick={() => read.mutate(row)} type="button">
            read
          </button>
          <output>{read.status}</output>
        </>
      );
    }
    const queryClient = renderProbe(<ListReadProbe />);
    const seed = () =>
      queryClient.setQueryData<InfiniteData<ConversationPage>>(
        conversationQueryKeys.list(tenantID),
        { pageParams: [undefined], pages: [{ items: [row] }] },
      );
    const listRow = () =>
      queryClient.getQueryData<InfiniteData<ConversationPage>>(
        conversationQueryKeys.list(tenantID),
      )?.pages[0]?.items[0];
    seed();

    fireEvent.click(screen.getByRole("button", { name: "read" }));
    // 0 ms: the badge and the reaction line clear before any request ends.
    expect(listRow()?.unread_count).toBe(0);
    expect(listRow()?.unseen_reaction_count).toBe(0);
    await waitFor(() =>
      expect(screen.getByText("success")).toBeInTheDocument(),
    );
    expect(posts.map((post) => post.path)).toEqual([
      `/api/v1/conversations/${conversationID}/read`,
      `/api/v1/conversations/${conversationID}/reactions/read`,
    ]);
    expect(JSON.parse(posts[0]?.body ?? "{}")).toEqual({
      message_id: sentMessage.id,
    });
    expect(posts.every((post) => post.token === "row-csrf")).toBe(true);

    // A failure puts the row back as it was.
    fail = true;
    seed();
    fireEvent.click(screen.getByRole("button", { name: "read" }));
    await waitFor(() => expect(screen.getByText("error")).toBeInTheDocument());
    expect(listRow()?.unread_count).toBe(4);
  });
});
