import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { APIRequestError, type PollEmbed } from "@tutorhub/api-client";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import {
  ChatLegacyPollCard,
  ChatPollCard,
  type ChatPollCardActions,
} from "./ChatPollCard";

// MSG-SYNC-03 (ADR-0048 v2 §4): the server poll card.

function serverPoll(overrides: Partial<PollEmbed> = {}): PollEmbed {
  return {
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
    tally: { counts: [2, 1], mine: [], visible: true, voters: 3 },
    viewer: {
      can_add_option: false,
      can_close: false,
      can_view_voters: true,
      can_vote: true,
      has_voted: false,
    },
    voter_visibility: "public",
    ...overrides,
  };
}

function actionsMock() {
  return {
    onAddOption: vi.fn<(label: string) => Promise<void>>(async () => undefined),
    onClose: vi.fn<() => Promise<void>>(async () => undefined),
    onShowVoters: vi.fn<(trigger: HTMLButtonElement) => void>(),
    onVote: vi.fn<(optionIndexes: number[]) => Promise<void>>(
      async () => undefined,
    ),
  } satisfies ChatPollCardActions;
}

function wrap(element: ReactElement, language: "en" | "vi" = "en") {
  return <I18nProvider initialLanguage={language}>{element}</I18nProvider>;
}

function renderCard(poll: PollEmbed, actions = actionsMock()) {
  const view = render(wrap(<ChatPollCard actions={actions} poll={poll} />));
  const card = () =>
    screen.getByRole("group", { name: `Poll: ${poll.question}` });
  return {
    actions,
    card,
    rerender: (next: PollEmbed) =>
      view.rerender(wrap(<ChatPollCard actions={actions} poll={next} />)),
  };
}

describe("ChatPollCard (MSG-SYNC-03)", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows counts, opens N voted ▸ and votes through the server", async () => {
    const { actions, card, rerender } = renderCard(serverPoll());
    expect(card()).toHaveTextContent("Allow multiple answers");
    expect(
      [...card().querySelectorAll(".chat-poll-option__count")].map(
        (item) => item.textContent,
      ),
    ).toEqual(["2", "1"]);
    const voters = within(card()).getByRole("button", { name: "3 voted" });
    fireEvent.click(voters);
    expect(actions.onShowVoters).toHaveBeenCalledWith(voters);

    fireEvent.click(within(card()).getByRole("button", { name: "Vote" }));
    const submit = within(card()).getByRole("button", { name: "Submit vote" });
    expect(submit).toBeDisabled();
    fireEvent.click(within(card()).getByRole("checkbox", { name: "Vũng Tàu" }));
    fireEvent.click(submit);
    await waitFor(() => expect(actions.onVote).toHaveBeenCalledWith([1]));
    rerender(
      serverPoll({
        tally: { counts: [2, 2], mine: [1], visible: true, voters: 4 },
        viewer: { ...serverPoll().viewer, has_voted: true },
      }),
    );
    expect(
      await within(card()).findByRole("button", { name: "Change vote" }),
    ).toBeVisible();
    expect(within(card()).getByText(/your choice/)).toBeInTheDocument();
  });

  it("withdraws a vote: untick everything and submit, or Withdraw on a single-answer poll", async () => {
    const voted = serverPoll({
      tally: { counts: [3, 1], mine: [0], visible: true, voters: 3 },
      viewer: { ...serverPoll().viewer, has_voted: true },
    });
    const first = renderCard(voted);
    fireEvent.click(
      within(first.card()).getByRole("button", { name: "Change vote" }),
    );
    fireEvent.click(
      within(first.card()).getByRole("checkbox", { name: "Đà Lạt" }),
    );
    const submit = within(first.card()).getByRole("button", {
      name: "Submit vote",
    });
    expect(submit).toBeEnabled();
    expect(submit).toHaveAccessibleDescription("Submit to withdraw your vote.");
    fireEvent.click(submit);
    await waitFor(() => expect(first.actions.onVote).toHaveBeenCalledWith([]));
    cleanup();

    const single = renderCard({ ...voted, allow_multiple: false });
    expect(single.card()).toHaveTextContent("One answer only");
    fireEvent.click(
      within(single.card()).getByRole("button", { name: "Change vote" }),
    );
    expect(within(single.card()).getAllByRole("radio")).toHaveLength(2);
    fireEvent.click(
      within(single.card()).getByRole("button", { name: "Withdraw vote" }),
    );
    await waitFor(() => expect(single.actions.onVote).toHaveBeenCalledWith([]));
  });

  it("keeps editing and explains a failed vote", async () => {
    const actions = actionsMock();
    actions.onVote.mockRejectedValueOnce(
      new APIRequestError(409, {
        code: "poll_closed",
        status: 409,
        title: "Conflict",
        type: "about:blank",
      }),
    );
    const { card } = renderCard(serverPoll(), actions);
    fireEvent.click(within(card()).getByRole("button", { name: "Vote" }));
    fireEvent.click(within(card()).getByRole("checkbox", { name: "Đà Lạt" }));
    fireEvent.click(
      within(card()).getByRole("button", { name: "Submit vote" }),
    );
    expect(await within(card()).findByRole("alert")).toHaveTextContent(
      "This poll is closed.",
    );
    expect(
      within(card()).getByRole("checkbox", { name: "Đà Lạt" }),
    ).toBeChecked();
  });

  it("hides counts until the viewer votes when the poll says so", () => {
    const { card } = renderCard(
      serverPoll({
        hide_results_until_voted: true,
        tally: { mine: [], visible: false, voters: 5 },
      }),
    );
    expect(card().querySelector(".chat-poll-option__count")).toBeNull();
    expect(card().querySelector(".chat-poll-option__bar")).toBeNull();
    expect(card()).toHaveTextContent("Vote to see the results");
    expect(
      within(card()).getByRole("button", { name: "5 voted" }),
    ).toBeVisible();
  });

  it("adds a member option, refusing a duplicate before and after the server", async () => {
    const actions = actionsMock();
    actions.onAddOption.mockRejectedValueOnce(
      new APIRequestError(409, {
        code: "poll_option_duplicate",
        status: 409,
        title: "Conflict",
        type: "about:blank",
      }),
    );
    const { card } = renderCard(
      serverPoll({
        allow_member_options: true,
        viewer: { ...serverPoll().viewer, can_add_option: true },
      }),
      actions,
    );
    fireEvent.click(
      within(card()).getByRole("button", { name: "Add an option" }),
    );
    const field = within(card()).getByRole("textbox", { name: "New option" });
    await waitFor(() => expect(field).toHaveFocus());
    fireEvent.change(field, { target: { value: " da lat " } });
    fireEvent.click(within(card()).getByRole("button", { name: "Add" }));
    expect(within(card()).getByRole("alert")).toHaveTextContent(
      "That option is already in the poll.",
    );
    expect(actions.onAddOption).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: "Nha Trang" } });
    fireEvent.click(within(card()).getByRole("button", { name: "Add" }));
    expect(await within(card()).findByRole("alert")).toHaveTextContent(
      "That option is already in the poll.",
    );
    fireEvent.click(within(card()).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(actions.onAddOption).toHaveBeenCalledTimes(2));
    expect(actions.onAddOption).toHaveBeenLastCalledWith("Nha Trang");
    await waitFor(() =>
      expect(
        within(card()).getByRole("button", { name: "Add an option" }),
      ).toHaveFocus(),
    );
  });

  it("closes a poll after a short confirmation, then shows Closed", async () => {
    const { actions, card, rerender } = renderCard(
      serverPoll({ viewer: { ...serverPoll().viewer, can_close: true } }),
    );
    fireEvent.click(within(card()).getByRole("button", { name: "Close poll" }));
    const confirm = within(card()).getByRole("group", {
      name: "Close this poll? It can't be reopened.",
    });
    fireEvent.click(
      within(confirm).getByRole("button", { name: "Close poll" }),
    );
    await waitFor(() => expect(actions.onClose).toHaveBeenCalledTimes(1));
    rerender(
      serverPoll({
        close_reason: "manual",
        state: "closed",
        viewer: { ...serverPoll().viewer, can_close: false, can_vote: false },
      }),
    );
    expect(card()).toHaveTextContent("Closed");
    expect(card()).toHaveAttribute("data-closed", "true");
    expect(within(card()).queryByRole("button", { name: "Vote" })).toBeNull();
    expect(
      within(card()).queryByRole("button", { name: "Close poll" }),
    ).toBeNull();
  });

  it("labels anonymous polls and counts down on the monotonic clock until it locks", async () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "performance"],
    });
    const { card } = renderCard(
      serverPoll({
        closes_at: "2026-11-29T10:00:00Z",
        remaining_seconds: 65,
        voter_visibility: "anonymous",
      }),
    );
    // One tick per act: each render schedules the next tick.
    const seconds = async (count: number) => {
      for (let index = 0; index < count; index += 1) {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1_000);
        });
      }
    };
    expect(card()).toHaveTextContent("Anonymous poll");
    expect(card()).toHaveTextContent("Ends in 1:05");
    await seconds(5);
    expect(card()).toHaveTextContent("Ends in 1:00");
    await seconds(61);
    expect(card()).toHaveTextContent("Closed");
    expect(within(card()).queryByRole("button", { name: "Vote" })).toBeNull();
  });

  it("renders a historical ::: poll read-only", () => {
    render(
      wrap(
        <ChatLegacyPollCard
          poll={{ multiple: false, options: ["A", "B"], question: "Cũ?" }}
        />,
        "vi",
      ),
    );
    const card = screen.getByRole("group", { name: "Bình chọn: Cũ?" });
    expect(card).toHaveTextContent("Bình chọn cũ — không còn nhận phiếu");
    expect(within(card).queryByRole("button")).toBeNull();
  });
});
