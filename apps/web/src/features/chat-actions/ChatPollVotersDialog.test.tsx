import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { PollEmbed, PollVotersPage } from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { ChatPollVotersDialog } from "./ChatPollVotersDialog";

// MSG-SYNC-03 (ADR-0048 v2 D2): "N người bình chọn ▸".

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const messageID = "10000000-0000-4000-8000-000000000001";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

const publicPoll: PollEmbed = {
  allow_member_options: false,
  allow_multiple: true,
  available: true,
  hide_results_until_voted: false,
  kind: "poll",
  options: [
    { added_by_member: false, index: 0, label: "Đà Lạt" },
    { added_by_member: false, index: 1, label: "Vũng Tàu" },
  ],
  question: "Đi tham quan ở đâu?",
  state: "open",
  tally: { counts: [2, 1], mine: [0], visible: true, voters: 3 },
  viewer: {
    can_add_option: false,
    can_close: false,
    can_view_voters: true,
    can_vote: true,
    has_voted: true,
  },
  voter_visibility: "public",
};

function voter(index: number, options: number[], active = true) {
  return {
    active_member: active,
    option_indexes: options,
    voted_at: "2026-11-29T09:00:00Z",
    ...(active
      ? {
          display_name: `Học sinh ${index}`,
          user_id: `30000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
        }
      : {}),
  };
}

function renderDialog(poll: PollEmbed, fetchMock = vi.fn()) {
  vi.stubGlobal("fetch", fetchMock);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLanguage="en">
        <ChatPollVotersDialog
          avatar={() => <span aria-hidden="true">•</span>}
          conversationID={conversationID}
          messageID={messageID}
          onClose={onClose}
          poll={poll}
          tenantID={tenantID}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return {
    dialog: screen.getByRole("dialog", { name: "Voters" }),
    fetchMock,
    onClose,
  };
}

describe("ChatPollVotersDialog (MSG-SYNC-03)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("lists who chose what, You first, former members unnamed, paged from the server", async () => {
    const requests: URL[] = [];
    const fetchMock = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      requests.push(url);
      expect(
        url.pathname.endsWith(
          `/api/v1/conversations/${conversationID}/messages/${messageID}/poll/voters`,
        ),
      ).toBe(true);
      const option = url.searchParams.get("option_index");
      if (option === "1") {
        const page: PollVotersPage = { items: [voter(2, [1])] };
        return jsonResponse(page);
      }
      if (url.searchParams.get("cursor") === "next") {
        return jsonResponse({ items: [voter(3, [0])] });
      }
      const page: PollVotersPage = {
        items: [voter(1, [0, 1]), voter(9, [0], false)],
        next_cursor: "next",
        viewer: voter(0, [0]),
      };
      return jsonResponse(page);
    });
    const { dialog } = renderDialog(publicPoll, fetchMock);
    expect(dialog).toHaveTextContent("Đi tham quan ở đâu?");
    const tabs = within(dialog).getAllByRole("tab");
    expect(tabs.map((tab) => tab.getAttribute("aria-label"))).toEqual([
      "All, 3 voters",
      "Đà Lạt, 2 vote(s)",
      "Vũng Tàu, 1 vote(s)",
    ]);
    const panel = within(dialog).getByRole("tabpanel");
    await within(panel).findByText("Học sinh 1");
    expect(
      within(panel)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "•YouChose: Đà Lạt",
      "•Học sinh 1Chose: Đà Lạt, Vũng Tàu",
      "•Former memberChose: Đà Lạt",
    ]);
    fireEvent.click(within(panel).getByRole("button", { name: "Show more" }));
    await within(panel).findByText("Học sinh 3");
    expect(requests[1]?.searchParams.get("cursor")).toBe("next");

    // Arrow keys move between tabs; an option tab lists only its voters.
    fireEvent.keyDown(tabs[0]!, { key: "ArrowDown" });
    fireEvent.keyDown(within(dialog).getAllByRole("tab")[1]!, {
      key: "ArrowDown",
    });
    const optionTab = within(dialog).getByRole("tab", {
      name: "Vũng Tàu, 1 vote(s)",
    });
    expect(optionTab).toHaveAttribute("aria-selected", "true");
    expect(optionTab).toHaveFocus();
    await within(dialog).findByText("Học sinh 2");
    expect(within(dialog).queryByText("You")).toBeNull();
    expect(requests.at(-1)?.searchParams.get("option_index")).toBe("1");
  });

  it("shows loading, then an error with Try again", async () => {
    let fail = true;
    const fetchMock = vi.fn(async () =>
      fail
        ? jsonResponse({ status: 500, title: "Down", type: "about:blank" }, 500)
        : jsonResponse({ items: [] }),
    );
    const { dialog } = renderDialog(publicPoll, fetchMock);
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Loading voters…",
    );
    // A 5xx is retried once before the sheet gives up.
    const alert = await within(dialog).findByRole(
      "alert",
      {},
      { timeout: 4000 },
    );
    expect(alert).toHaveTextContent("Couldn't load the voters.");
    fail = false;
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(dialog).toHaveTextContent("Nobody has voted yet."),
    );
  });

  it("explains an anonymous poll and shows only the projected counts, without asking the server", () => {
    const fetchMock = vi.fn();
    const { dialog } = renderDialog(
      {
        ...publicPoll,
        viewer: { ...publicPoll.viewer, can_view_voters: false },
        voter_visibility: "anonymous",
      },
      fetchMock,
    );
    expect(dialog).toHaveTextContent(
      "Anonymous poll — no one, not even teachers, can see who chose what.",
    );
    expect(
      within(within(dialog).getByRole("list", { name: "Votes per option" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Đà Lạt2 vote(s)", "Vũng Tàu1 vote(s)"]);
    expect(within(dialog).queryByRole("tab")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("explains why names are hidden from a student or before voting", () => {
    renderDialog({
      ...publicPoll,
      tally: { mine: [], visible: false, voters: 4 },
      viewer: {
        ...publicPoll.viewer,
        can_view_voters: false,
        has_voted: false,
      },
      voter_visibility: "moderators",
    });
    const dialog = screen.getByRole("dialog", { name: "Voters" });
    expect(dialog).toHaveTextContent("Only teachers can see who voted.");
    expect(
      within(dialog).queryByRole("list", { name: "Votes per option" }),
    ).toBeNull();
  });
});
