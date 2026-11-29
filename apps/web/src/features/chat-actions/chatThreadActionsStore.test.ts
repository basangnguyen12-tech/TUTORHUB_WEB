import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  CHAT_THREAD_STATE_STORAGE_PREFIX as SESSION_PREFIX,
  clearPrivateSessionCache,
} from "../../app/session";
import {
  addChatReaction,
  clearChatReaction,
  CHAT_THREAD_LIMITS,
  CHAT_THREAD_STATE_STORAGE_PREFIX,
  chatThreadStateKey,
  emptyChatThreadState,
  forgetChatMessages,
  getChatThreadState,
  hideChatMessages,
  parseChatThreadState,
  readChatThreadState,
  resetChatThreadMemoryForTests,
  setChatPollVote,
  starChatMessages,
  toggleChatPinned,
  toggleChatStarred,
  unhideChatMessages,
  useChatHiddenMessages,
  useChatThreadActions,
  writeChatThreadState,
} from "./chatThreadActionsStore";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const key = chatThreadStateKey(tenantID, userID, conversationID);

afterEach(() => {
  localStorage.clear();
  resetChatThreadMemoryForTests();
});

describe("chat thread state storage (MSG-ACTIONS-ZALO-01)", () => {
  it("scopes keys per tenant, user and conversation under the session-owned prefix", () => {
    expect(CHAT_THREAD_STATE_STORAGE_PREFIX).toBe(SESSION_PREFIX);
    expect(key).toBe(
      `tutorhub:chat-thread-state:v1:${tenantID}:${userID}:${conversationID}`,
    );
  });

  it("parses defensively: malformed JSON, unknown reactions, bad IDs and votes are dropped", () => {
    expect(parseChatThreadState(null)).toBe(emptyChatThreadState);
    expect(parseChatThreadState("{not json")).toBe(emptyChatThreadState);
    expect(parseChatThreadState("[1,2]")).toBe(emptyChatThreadState);
    const parsed = parseChatThreadState(
      JSON.stringify({
        hidden: ["ok-1", "ok-1", 42, "bad id with spaces"],
        pinned: ["pin-1", "x".repeat(65)],
        pollVotes: {
          "poll-1": [2, 0, 0, 11, -1, 1.5, "1"],
          "poll-2": [],
          "bad id": [0],
        },
        reactions: {
          // Before MSG-REACT-ZALO-02 a message kept a single key.
          "m-1": "love",
          "m-2": "kiss",
          "bad id": "like",
          "m-3": { counts: { haha: 2, kiss: 4, wow: 0, sad: 1.5 } },
          "m-4": { counts: { like: 120 }, last: "love" },
          "m-5": { counts: {} },
        },
        starred: "not-a-list",
      }),
    );
    expect(parsed).toEqual({
      hidden: ["ok-1"],
      pinned: ["pin-1"],
      pollVotes: { "poll-1": [0, 2] },
      reactions: {
        "m-1": { counts: { love: 1 }, last: "love" },
        "m-3": { counts: { haha: 2 }, last: "haha" },
        // Taps are capped, and an unknown "last" falls back to a kept one.
        "m-4": { counts: { like: 99 }, last: "like" },
      },
      starred: [],
    });
  });

  it("caps every list so storage cannot grow without bound", () => {
    const many = Array.from({ length: 900 }, (_, index) => `m-${index}`);
    const parsed = parseChatThreadState(
      JSON.stringify({
        hidden: many,
        pinned: many,
        reactions: Object.fromEntries(many.map((id) => [id, "like"])),
        starred: many,
      }),
    );
    expect(parsed.hidden).toHaveLength(CHAT_THREAD_LIMITS.hidden);
    expect(parsed.pinned).toHaveLength(CHAT_THREAD_LIMITS.pinned);
    expect(parsed.starred).toHaveLength(CHAT_THREAD_LIMITS.starred);
    expect(Object.keys(parsed.reactions)).toHaveLength(
      CHAT_THREAD_LIMITS.reactions,
    );
  });

  it("never writes the empty state and removes the key when it becomes empty", () => {
    writeChatThreadState(localStorage, key, emptyChatThreadState);
    expect(localStorage.getItem(key)).toBeNull();
    const pinned = toggleChatPinned(emptyChatThreadState, "m-1");
    writeChatThreadState(localStorage, key, pinned);
    expect(readChatThreadState(localStorage, key).pinned).toEqual(["m-1"]);
    writeChatThreadState(localStorage, key, toggleChatPinned(pinned, "m-1"));
    expect(localStorage.getItem(key)).toBeNull();
    // Blocked storage is ignored rather than thrown.
    const blocked = {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    } as unknown as Storage;
    expect(readChatThreadState(blocked, key)).toBe(emptyChatThreadState);
    expect(() => writeChatThreadState(blocked, key, pinned)).not.toThrow();
  });

  it("counts every reaction tap, clears them, and pins, stars, hides and votes", () => {
    // MSG-REACT-ZALO-02: every tap adds one; the last one sent is remembered.
    let state = addChatReaction(emptyChatThreadState, "m-1", "love");
    state = addChatReaction(state, "m-1", "love");
    state = addChatReaction(state, "m-1", "haha");
    expect(state.reactions).toEqual({
      "m-1": { counts: { haha: 1, love: 2 }, last: "haha" },
    });
    state = clearChatReaction(state, "m-1");
    expect(state.reactions).toEqual({});
    expect(clearChatReaction(state, "m-1")).toBe(state);

    state = toggleChatPinned(toggleChatPinned(state, "m-1"), "m-2");
    expect(state.pinned).toEqual(["m-2", "m-1"]);
    state = toggleChatStarred(state, "m-3");
    state = starChatMessages(state, ["m-1", "m-3", "m-4"]);
    expect(state.starred).toEqual(["m-4", "m-1", "m-3"]);

    state = hideChatMessages(state, ["m-5", "m-6"]);
    expect(state.hidden).toEqual(["m-5", "m-6"]);
    state = unhideChatMessages(state, ["m-5"]);
    expect(state.hidden).toEqual(["m-6"]);

    state = setChatPollVote(state, "poll-1", [3, 1, 1]);
    expect(state.pollVotes).toEqual({ "poll-1": [1, 3] });
    state = setChatPollVote(state, "poll-1", []);
    expect(state.pollVotes).toEqual({});

    state = addChatReaction(state, "m-1", "sad");
    state = setChatPollVote(state, "m-1", [0]);
    state = forgetChatMessages(state, ["m-1"]);
    expect(state.pinned).toEqual(["m-2"]);
    expect(state.starred).toEqual(["m-4", "m-3"]);
    expect(state.reactions).toEqual({});
    expect(state.pollVotes).toEqual({});
  });

  it("ignores reaction taps past the cap", () => {
    let state = emptyChatThreadState;
    for (let tap = 0; tap < 120; tap += 1) {
      state = addChatReaction(state, "m-1", tap % 2 ? "love" : "like");
    }
    const counts = state.reactions["m-1"]?.counts ?? {};
    expect((counts.like ?? 0) + (counts.love ?? 0)).toBe(99);
    expect(addChatReaction(state, "m-1", "wow")).toBe(state);
  });

  it("shares one state per key across hooks and persists only after a change", () => {
    const first = renderHook(() =>
      useChatThreadActions(tenantID, userID, conversationID),
    );
    const second = renderHook(() =>
      useChatThreadActions(tenantID, userID, conversationID),
    );
    const hidden = renderHook(() => useChatHiddenMessages(tenantID, userID));
    expect(localStorage.getItem(key)).toBeNull();

    act(() => {
      first.result.current.react("m-1", "wow");
      first.result.current.hide(["m-2"]);
    });
    expect(second.result.current.state.reactions).toEqual({
      "m-1": { counts: { wow: 1 }, last: "wow" },
    });
    expect([...hidden.result.current(conversationID)]).toEqual(["m-2"]);
    expect(JSON.parse(localStorage.getItem(key) ?? "{}")).toMatchObject({
      hidden: ["m-2"],
      reactions: { "m-1": { counts: { wow: 1 }, last: "wow" } },
    });
  });

  it("follows other tabs through storage events and forgets everything on sign-out", async () => {
    const hook = renderHook(() =>
      useChatThreadActions(tenantID, userID, conversationID),
    );
    const value = JSON.stringify({ starred: ["m-9"] });
    localStorage.setItem(key, value);
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key, newValue: value }),
      );
    });
    expect(hook.result.current.state.starred).toEqual(["m-9"]);

    await act(async () => {
      await clearPrivateSessionCache(new QueryClient());
    });
    expect(localStorage.getItem(key)).toBeNull();
    expect(getChatThreadState(key)).toEqual(emptyChatThreadState);
    expect(hook.result.current.state.starred).toEqual([]);
  });
});
