import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { MessageReactionListPage } from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { ChatReactionDetailsDialog } from "./ChatReactionDetailsDialog";
import { chatReactionSummary } from "./chatReactions";

// MSG-SYNC-02 (ADR-0048 v2 §3): the server-paged "Biểu cảm" sheet.

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const messageID = "10000000-0000-4000-8000-000000000001";
const viewerID = "be85eb92-0f18-4163-85ba-50e4d343d632";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function renderDialog(
  fetchMock: ReturnType<typeof vi.fn>,
  options: {
    language?: "en" | "vi";
    mine?: boolean;
    onClear?: () => void;
    onGone?: () => void;
  } = {},
) {
  vi.stubGlobal("fetch", fetchMock);
  const summary = chatReactionSummary(
    {
      counts: { like: 2, love: 31 },
      mine:
        options.mine === false
          ? { counts: {} }
          : { counts: { love: 1 }, last: "love" },
      total: 33,
    },
    [],
    viewerID,
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage={options.language ?? "en"}>
        <ChatReactionDetailsDialog
          authorName="TutorHub Student"
          avatar={() => <span aria-hidden="true">•</span>}
          conversationID={conversationID}
          messageID={messageID}
          onClear={options.onClear ?? vi.fn()}
          onClose={onClose}
          onGone={options.onGone ?? vi.fn()}
          summary={summary}
          tenantID={tenantID}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

function member(index: number) {
  return {
    active_member: true,
    counts: { love: 1 },
    display_name: `Học sinh ${index}`,
    total: 1,
    user_id: `30000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  };
}

describe("ChatReactionDetailsDialog (MSG-SYNC-02)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("pins You first, pages other members with Show more and names former members", async () => {
    const first: MessageReactionListPage = {
      items: Array.from({ length: 30 }, (_, index) => member(index + 1)),
      next_cursor: "threactv1_next",
    };
    const second: MessageReactionListPage = {
      items: [{ active_member: false, counts: { like: 2 }, total: 2 }],
    };
    const urls: URL[] = [];
    const fetchMock = vi.fn().mockImplementation((request: Request) => {
      const url = new URL(request.url);
      urls.push(url);
      return Promise.resolve(
        jsonResponse(url.searchParams.get("cursor") ? second : first),
      );
    });
    const onClear = vi.fn();
    renderDialog(fetchMock, { onClear });
    const dialog = await screen.findByRole("dialog", { name: "Reactions" });
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Loading reactions…",
    );
    expect(await within(dialog).findByText("Học sinh 30")).toBeVisible();
    const rows = within(dialog).getAllByRole("listitem");
    expect(rows).toHaveLength(31);
    expect(rows[0]).toHaveTextContent("You");
    fireEvent.click(
      within(rows[0] as HTMLElement).getByRole("button", {
        name: "Remove your reactions",
      }),
    );
    expect(onClear).toHaveBeenCalledTimes(1);

    fireEvent.click(within(dialog).getByRole("button", { name: "Show more" }));
    expect(await within(dialog).findByText("Former member")).toBeVisible();
    expect(
      within(dialog).queryByRole("button", { name: "Show more" }),
    ).not.toBeInTheDocument();
    expect(urls.map((url) => url.searchParams.get("cursor"))).toEqual([
      null,
      "threactv1_next",
    ]);
    expect(urls[0]?.pathname).toBe(
      `/api/v1/conversations/${conversationID}/messages/${messageID}/reactions`,
    );
  });

  it("shows an error with Try again and recovers", async () => {
    let fail = true;
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          fail
            ? jsonResponse(
                { code: "conversation_unavailable", status: 503 },
                503,
              )
            : jsonResponse({ items: [member(1)] }),
        ),
      );
    renderDialog(fetchMock, { language: "vi" });
    const dialog = await screen.findByRole("dialog", { name: "Biểu cảm" });
    // Server errors are retried once by the shared query policy first.
    const alert = await within(dialog).findByRole(
      "alert",
      {},
      { timeout: 4000 },
    );
    expect(alert).toHaveTextContent("Không tải được danh sách biểu cảm.");
    fail = false;
    fireEvent.click(within(alert).getByRole("button", { name: "Thử lại" }));
    expect(await within(dialog).findByText("Học sinh 1")).toBeVisible();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains a forbidden sheet without a retry, and an empty one", async () => {
    renderDialog(
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ code: "conversation_forbidden", status: 403 }, 403),
        ),
      { mine: false },
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "You can no longer see the reactions on this message.",
    );
    expect(within(alert).queryByRole("button")).not.toBeInTheDocument();
    cleanup();
    vi.unstubAllGlobals();

    renderDialog(vi.fn().mockResolvedValue(jsonResponse({ items: [] })), {
      mine: false,
    });
    expect(
      await screen.findByText("No one has reacted with this yet."),
    ).toBeVisible();
  });

  it("closes through onGone when the message was recalled (404)", async () => {
    const onGone = vi.fn();
    renderDialog(
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ code: "message_not_found", status: 404 }, 404),
        ),
      { onGone },
    );
    await waitFor(() => expect(onGone).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
