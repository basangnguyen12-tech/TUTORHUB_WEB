import { describe, expect, it, vi } from "vitest";
import {
  addConversationPollOption,
  closeConversationPoll,
  listConversationPins,
  listConversationPolls,
  listConversationPollVoters,
  sendConversationMessage,
  setConversationMessagePin,
  voteConversationPoll,
} from "./index";
import type {
  ActiveMessage,
  ConversationLastMessage,
  ConversationPinsPage,
  ConversationPollsPage,
  ConversationViewerAccess,
  MessagePinResult,
  PollEmbed,
  PollEmbedInput,
  PollVotersPage,
  SendMessageRequest,
} from "./index";

// MSG-SYNC-03 (ADR-0048 v2 §4): server polls (vote, member options, close,
// voters sheet, board list) and shared pins.
const tenantID = "7f44c093-1cb2-46ae-8285-779b78728524";
const conversationID = "c2dc1048-1d90-4c90-ae50-5fb436bfb607";
const messageID = "b9170d5e-c354-44a8-9241-4571a5e26e57";
const actorID = "5391c8b2-1224-4105-a44e-452eb69d9884";
const baseUrl = "https://web.example.test/api";
const messagePath = `/api/v1/conversations/${conversationID}/messages/${messageID}`;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type":
        status >= 400 ? "application/problem+json" : "application/json",
    },
  });
}

function problem(code: string, status: number): Response {
  return jsonResponse(
    { code, detail: code, status, title: code, type: "about:blank" },
    status,
  );
}

const poll: PollEmbed = {
  allow_member_options: false,
  allow_multiple: true,
  available: true,
  hide_results_until_voted: false,
  kind: "poll",
  options: [
    { added_by_member: false, index: 0, label: "Đà Lạt" },
    { added_by_member: false, index: 1, label: "Vũng Tàu" },
  ],
  question: "Đi đâu cuối tuần?",
  state: "open",
  tally: { counts: [1, 0], mine: [0], visible: true, voters: 1 },
  viewer: {
    can_add_option: false,
    can_close: false,
    can_view_voters: true,
    can_vote: true,
    has_voted: true,
  },
  voter_visibility: "public",
};

describe("MSG-SYNC-03 polls and pins API", () => {
  it("sends a poll embed with every Zalo setting", async () => {
    const embed: PollEmbedInput = {
      allow_member_options: false,
      allow_multiple: true,
      closes_at: "2026-12-01T10:00:00+07:00",
      hide_results_until_voted: true,
      kind: "poll",
      options: ["Đà Lạt", "Vũng Tàu"],
      pin_on_create: true,
      question: "Đi đâu cuối tuần?",
      voter_visibility: "anonymous",
    };
    const input: SendMessageRequest = {
      client_message_id: "0d6c6b5e-0d1b-4c0c-9f0e-5d6a8a3b7a11",
      content: "",
      embed,
    };
    const sent: ActiveMessage = {
      author: { display_name: "Cô Mai", user_id: actorID },
      client_message_id: input.client_message_id,
      content: "",
      conversation_id: conversationID,
      created_at: "2026-11-29T01:00:00Z",
      id: messageID,
      pinned: {
        pinned_at: "2026-11-29T01:00:00Z",
        pinned_by: { display_name: "Cô Mai", user_id: actorID },
      },
      poll,
      sequence: 4,
      state: "active",
      updated_at: "2026-11-29T01:00:00Z",
      version: 1,
    };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(sent, 201));

    const result = await sendConversationMessage(
      tenantID,
      conversationID,
      input,
      "send-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    await expect(request.clone().json()).resolves.toEqual(input);
    expect(result.state === "active" && result.poll?.kind).toBe("poll");
    expect(result.state === "active" && result.pinned?.pinned_by?.user_id).toBe(
      actorID,
    );
  });

  it("votes with PUT, CSRF and tenant headers and returns the poll", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(poll));

    const result = await voteConversationPoll(
      tenantID,
      conversationID,
      messageID,
      { option_indexes: [0] },
      "vote-csrf",
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("PUT");
    expect(new URL(request.url).pathname).toBe(`${messagePath}/poll/vote`);
    expect(request.headers.get("X-CSRF-Token")).toBe("vote-csrf");
    expect(request.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(tenantID);
    await expect(request.clone().json()).resolves.toEqual({
      option_indexes: [0],
    });
    expect(result.tally.mine).toEqual([0]);
    expect(result.viewer.has_voted).toBe(true);
  });

  it("retracts with an empty vote and surfaces coded poll problems", async () => {
    const hidden: PollEmbed = {
      ...poll,
      hide_results_until_voted: true,
      tally: { mine: [], visible: false, voters: 0 },
      viewer: { ...poll.viewer, can_view_voters: false, has_voted: false },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(hidden))
      .mockResolvedValueOnce(problem("poll_closed", 409))
      .mockResolvedValueOnce(problem("message_not_a_poll", 409))
      .mockResolvedValueOnce(problem("quota_exceeded", 429));
    const options = { baseUrl, fetch: fetchMock };
    const vote = (indexes: number[]) =>
      voteConversationPoll(
        tenantID,
        conversationID,
        messageID,
        { option_indexes: indexes },
        "vote-csrf",
        options,
      );

    const retracted = await vote([]);
    expect(retracted.tally).not.toHaveProperty("counts");
    expect(retracted.tally.visible).toBe(false);
    await expect(vote([1])).rejects.toMatchObject({
      problem: { code: "poll_closed" },
      status: 409,
    });
    await expect(vote([1])).rejects.toMatchObject({
      problem: { code: "message_not_a_poll" },
      status: 409,
    });
    await expect(vote([1])).rejects.toMatchObject({ status: 429 });
  });

  it("adds an option and closes a poll with POST and CSRF", async () => {
    const withOption: PollEmbed = {
      ...poll,
      options: [
        ...poll.options,
        { added_by_member: true, index: 2, label: "Huế" },
      ],
      tally: { counts: [1, 0, 0], mine: [0], visible: true, voters: 1 },
    };
    const closed: PollEmbed = {
      ...poll,
      close_reason: "manual",
      state: "closed",
      viewer: { ...poll.viewer, can_vote: false },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(withOption))
      .mockResolvedValueOnce(problem("poll_option_duplicate", 409))
      .mockResolvedValueOnce(jsonResponse(closed))
      .mockResolvedValueOnce(problem("poll_close_forbidden", 403));
    const options = { baseUrl, fetch: fetchMock };

    const added = await addConversationPollOption(
      tenantID,
      conversationID,
      messageID,
      { label: "Huế" },
      "option-csrf",
      options,
    );
    const addRequest = fetchMock.mock.calls[0]?.[0] as Request;
    expect(addRequest.method).toBe("POST");
    expect(new URL(addRequest.url).pathname).toBe(
      `${messagePath}/poll/options`,
    );
    expect(addRequest.headers.get("X-CSRF-Token")).toBe("option-csrf");
    await expect(addRequest.clone().json()).resolves.toEqual({ label: "Huế" });
    expect(added.options[2]?.added_by_member).toBe(true);
    await expect(
      addConversationPollOption(
        tenantID,
        conversationID,
        messageID,
        { label: "hue" },
        "option-csrf",
        options,
      ),
    ).rejects.toMatchObject({
      problem: { code: "poll_option_duplicate" },
      status: 409,
    });

    const result = await closeConversationPoll(
      tenantID,
      conversationID,
      messageID,
      "close-csrf",
      options,
    );
    const closeRequest = fetchMock.mock.calls[2]?.[0] as Request;
    expect(new URL(closeRequest.url).pathname).toBe(
      `${messagePath}/poll/close`,
    );
    await expect(closeRequest.clone().json()).resolves.toEqual({});
    expect(result.state).toBe("closed");
    expect(result.close_reason).toBe("manual");
    await expect(
      closeConversationPoll(
        tenantID,
        conversationID,
        messageID,
        "close-csrf",
        options,
      ),
    ).rejects.toMatchObject({
      problem: { code: "poll_close_forbidden" },
      status: 403,
    });
  });

  it("lists voters with option filter, cursor and limit and no CSRF", async () => {
    const page: PollVotersPage = {
      items: [
        {
          active_member: true,
          display_name: "Bình",
          option_indexes: [1],
          user_id: "5bd7a4a4-79c3-4bc2-94a5-6f36ad5d0a3a",
          voted_at: "2026-11-29T01:00:00Z",
        },
        {
          active_member: false,
          option_indexes: [1],
          voted_at: "2026-11-29T00:59:00Z",
        },
      ],
      next_cursor: "thpollvv1_next",
      viewer: {
        active_member: true,
        display_name: "An",
        option_indexes: [1],
        user_id: actorID,
        voted_at: "2026-11-29T01:01:00Z",
      },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(page))
      .mockResolvedValueOnce(problem("poll_voters_hidden", 403));

    const result = await listConversationPollVoters(
      tenantID,
      conversationID,
      messageID,
      { cursor: "thpollvv1_prev", limit: 30, option_index: 1 },
      { baseUrl, fetch: fetchMock },
    );

    const request = fetchMock.mock.calls[0]?.[0] as Request;
    const url = new URL(request.url);
    expect(request.method).toBe("GET");
    expect(url.pathname).toBe(`${messagePath}/poll/voters`);
    expect(url.searchParams.get("option_index")).toBe("1");
    expect(url.searchParams.get("cursor")).toBe("thpollvv1_prev");
    expect(url.searchParams.get("limit")).toBe("30");
    expect(request.headers.get("X-CSRF-Token")).toBeNull();
    expect(result.items[1]).not.toHaveProperty("user_id");
    expect(result.viewer?.user_id).toBe(actorID);
    await expect(
      listConversationPollVoters(
        tenantID,
        conversationID,
        messageID,
        {},
        { baseUrl, fetch: fetchMock },
      ),
    ).rejects.toMatchObject({
      problem: { code: "poll_voters_hidden" },
      status: 403,
    });
  });

  it("lists board polls and pins of a conversation", async () => {
    const polls: ConversationPollsPage = {
      items: [
        {
          author: { display_name: "Cô Mai", user_id: actorID },
          created_at: "2026-11-29T01:00:00Z",
          message_id: messageID,
          poll,
          sequence: 4,
        },
      ],
      next_cursor: "thpollsv1_next",
    };
    const pins: ConversationPinsPage = {
      items: [
        {
          attachment_count: 0,
          author: { display_name: "Cô Mai", user_id: actorID },
          created_at: "2026-11-29T01:00:00Z",
          excerpt: "Đi đâu cuối tuần?",
          kind: "poll",
          message_id: messageID,
          pinned_at: "2026-11-29T01:00:00Z",
          sequence: 4,
        },
      ],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(polls))
      .mockResolvedValueOnce(jsonResponse(pins));
    const options = { baseUrl, fetch: fetchMock };

    const board = await listConversationPolls(
      tenantID,
      conversationID,
      { cursor: "thpollsv1_prev", limit: 20 },
      options,
    );
    const pollsRequest = fetchMock.mock.calls[0]?.[0] as Request;
    const pollsURL = new URL(pollsRequest.url);
    expect(pollsURL.pathname).toBe(
      `/api/v1/conversations/${conversationID}/polls`,
    );
    expect(pollsURL.searchParams.get("cursor")).toBe("thpollsv1_prev");
    expect(pollsURL.searchParams.get("limit")).toBe("20");
    expect(board.items[0]?.poll.question).toBe("Đi đâu cuối tuần?");

    const pinned = await listConversationPins(
      tenantID,
      conversationID,
      options,
    );
    const pinsRequest = fetchMock.mock.calls[1]?.[0] as Request;
    expect(pinsRequest.method).toBe("GET");
    expect(new URL(pinsRequest.url).pathname).toBe(
      `/api/v1/conversations/${conversationID}/pins`,
    );
    expect(pinsRequest.headers.get("X-TutorHub-Expected-Tenant-ID")).toBe(
      tenantID,
    );
    expect(pinned.items[0]).not.toHaveProperty("pinned_by");
    expect(pinned.items[0]?.kind).toBe("poll");
  });

  it("pins with PUT and maps the pin limit and permission problems", async () => {
    const result: MessagePinResult = {
      message_id: messageID,
      pinned: { pinned_at: "2026-11-29T01:00:00Z" },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(result))
      .mockResolvedValueOnce(jsonResponse({ message_id: messageID }))
      .mockResolvedValueOnce(problem("conversation_pin_limit_reached", 409))
      .mockResolvedValueOnce(problem("pin_forbidden", 403));
    const options = { baseUrl, fetch: fetchMock };
    const pin = (pinned: boolean) =>
      setConversationMessagePin(
        tenantID,
        conversationID,
        messageID,
        { pinned },
        "pin-csrf",
        options,
      );

    const first = await pin(true);
    const request = fetchMock.mock.calls[0]?.[0] as Request;
    expect(request.method).toBe("PUT");
    expect(new URL(request.url).pathname).toBe(`${messagePath}/pin`);
    expect(request.headers.get("X-CSRF-Token")).toBe("pin-csrf");
    await expect(request.clone().json()).resolves.toEqual({ pinned: true });
    expect(first.pinned?.pinned_at).toBe("2026-11-29T01:00:00Z");
    expect(await pin(false)).not.toHaveProperty("pinned");
    await expect(pin(true)).rejects.toMatchObject({
      problem: { code: "conversation_pin_limit_reached" },
      status: 409,
    });
    await expect(pin(true)).rejects.toMatchObject({
      problem: { code: "pin_forbidden" },
      status: 403,
    });
  });

  it("keeps the new viewer access and content kind fields optional", () => {
    const legacy: ConversationViewerAccess = { can_post_messages: true };
    const current: ConversationViewerAccess = {
      can_create_polls: true,
      can_pin_messages: false,
      can_post_messages: true,
    };
    const preview: ConversationLastMessage = {
      author: { display_name: "Cô Mai", user_id: actorID },
      created_at: "2026-11-29T01:00:00Z",
      excerpt: "Đi đâu cuối tuần?",
      kind: "poll",
      message_id: messageID,
      sequence: 4,
      state: "active",
    };
    expect(legacy).not.toHaveProperty("can_create_polls");
    expect(current.can_create_polls).toBe(true);
    expect(preview.kind).toBe("poll");
  });

  it("rejects calls without a tenant scope before any request", async () => {
    const fetchMock = vi.fn();
    const options = { fetch: fetchMock };
    await expect(
      voteConversationPoll(
        "",
        conversationID,
        messageID,
        { option_indexes: [0] },
        "csrf",
        options,
      ),
    ).rejects.toThrow();
    await expect(
      closeConversationPoll("", conversationID, messageID, "csrf", options),
    ).rejects.toThrow();
    await expect(
      listConversationPins("", conversationID, options),
    ).rejects.toThrow();
    await expect(
      setConversationMessagePin(
        "",
        conversationID,
        messageID,
        { pinned: true },
        "csrf",
        options,
      ),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
