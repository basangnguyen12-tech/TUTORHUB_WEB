import { act, renderHook } from "@testing-library/react";
import type { Conversation } from "@tutorhub/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONVERSATION_PREFERENCES_PREFIX,
  compactConversationTime,
  conversationMuteUntil,
  conversationPreferencesKey,
  deleteConversationHistory,
  emptyConversationPreferences,
  filterConversations,
  foldSearchText,
  groupEndedRoomsByClass,
  isConversationDeletedFromList,
  isConversationMuted,
  isConversationSectionCollapsed,
  isEndedRoomConversation,
  maxConversationPreferenceEntries,
  nextConversationMuteExpiry,
  openConversationPreferences,
  parseConversationPreferences,
  partitionEndedRoomConversations,
  partitionPinnedConversations,
  readConversationPreferences,
  roomSessionDate,
  setConversationMarkedUnread,
  setConversationMute,
  toggleCollapsedSection,
  togglePinnedConversation,
  useConversationPreferences,
  writeConversationPreferences,
} from "./conversationPreferences";
import { CONVERSATION_PREFERENCES_STORAGE_PREFIX } from "./session";

const tenantID = "4b18543a-74de-419f-9fe8-d0c3dfc991eb";
const userID = "be85eb92-0f18-4163-85ba-50e4d343d632";
const firstID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const secondID = "4cbcb21e-008f-4693-ab95-a5bc952802df";

function conversation(
  id: string,
  kind: Conversation["kind"],
  title: string,
  options: { participants?: string[]; unread?: number } = {},
): Conversation {
  return {
    id,
    kind,
    title,
    participants: (options.participants ?? []).map((name, index) => ({
      user_id: `00000000-0000-4000-8000-00000000000${index}`,
      display_name: name,
    })),
    viewer_access: { can_post_messages: true },
    unread_count: options.unread ?? 0,
    unread_count_capped: false,
    created_at: "2026-08-03T09:00:00Z",
    updated_at: "2026-08-03T09:00:00Z",
  };
}

describe("conversation preferences (MSG-CLASSIN-TEAMS-01)", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("scopes the key per tenant and user with the prefix cleared on sign-out", () => {
    expect(CONVERSATION_PREFERENCES_PREFIX).toBe(
      CONVERSATION_PREFERENCES_STORAGE_PREFIX,
    );
    expect(conversationPreferencesKey(tenantID, userID)).toBe(
      `tutorhub.conversation-prefs:${tenantID}:${userID}`,
    );
  });

  it("parses stored state defensively", () => {
    expect(parseConversationPreferences(null)).toBe(
      emptyConversationPreferences,
    );
    expect(parseConversationPreferences("{not json")).toBe(
      emptyConversationPreferences,
    );
    expect(parseConversationPreferences("[1,2]")).toBe(
      emptyConversationPreferences,
    );
    expect(
      parseConversationPreferences(
        JSON.stringify({
          pinned: [firstID, firstID, "<script>", 42, secondID],
          collapsed: ["favorites", "bogus", "favorites", "chats"],
        }),
      ),
    ).toEqual({
      pinned: [firstID, secondID],
      collapsed: ["favorites", "chats"],
      // MSG-UX-POLISH-01: older JSON has no expanded sections.
      expanded: [],
      // MSG-TEAMS-CODE-ZALO-MENU-01: older JSON reads back with empty maps.
      muted: {},
      markedUnread: [],
      deleted: {},
    });
  });

  it("writes only non-default state and removes the key when back to default", () => {
    const key = conversationPreferencesKey(tenantID, userID);
    const pinned = togglePinnedConversation(
      emptyConversationPreferences,
      firstID,
    );
    writeConversationPreferences(localStorage, key, pinned);
    expect(JSON.parse(localStorage.getItem(key) ?? "{}")).toEqual({
      pinned: [firstID],
      collapsed: [],
    });
    expect(readConversationPreferences(localStorage, key)).toEqual(pinned);

    writeConversationPreferences(
      localStorage,
      key,
      togglePinnedConversation(pinned, firstID),
    );
    expect(localStorage.getItem(key)).toBeNull();
    expect(() => writeConversationPreferences(null, key, pinned)).not.toThrow();
  });

  it("pins most recent first, ignores malformed IDs and folds sections", () => {
    let preferences = togglePinnedConversation(
      emptyConversationPreferences,
      firstID,
    );
    preferences = togglePinnedConversation(preferences, secondID);
    expect(preferences.pinned).toEqual([secondID, firstID]);
    expect(togglePinnedConversation(preferences, "../evil")).toBe(preferences);
    preferences = toggleCollapsedSection(preferences, "favorites");
    expect(preferences.collapsed).toEqual(["favorites"]);
    preferences = toggleCollapsedSection(preferences, "favorites");
    expect(preferences.collapsed).toEqual([]);
  });

  it("only touches storage after an explicit user action", () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const { result } = renderHook(() =>
      useConversationPreferences(tenantID, userID),
    );
    expect(result.current.isPinned(firstID)).toBe(false);
    expect(setItem).not.toHaveBeenCalled();

    act(() => result.current.togglePin(firstID));
    expect(result.current.isPinned(firstID)).toBe(true);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(
      localStorage.getItem(conversationPreferencesKey(tenantID, userID)),
    ).toContain(firstID);

    act(() => result.current.togglePin(firstID));
    expect(
      localStorage.getItem(conversationPreferencesKey(tenantID, userID)),
    ).toBeNull();

    act(() => result.current.toggleCollapsed("chats"));
    expect(result.current.isCollapsed("chats")).toBe(true);
  });

  it("folds Vietnamese diacritics, Đ/đ and case for search", () => {
    expect(foldSearchText("  Đại Số   TUYẾN tính ")).toBe("dai so tuyen tinh");
    expect(foldSearchText("Phòng ôn tập Toán")).toBe("phong on tap toan");
  });

  it("filters by chip and diacritic-insensitive query, including member names", () => {
    const items = [
      conversation(firstID, "class", "Đại số tuyến tính"),
      conversation(secondID, "direct", "Lê Văn Đức", {
        participants: ["Nguyễn Thị Hoa", "Lê Văn Đức"],
        unread: 2,
      }),
      conversation(
        "6a8b229d-b4ee-4464-bb94-b0c0af8828a6",
        "room",
        "Phòng ôn tập",
      ),
    ];
    expect(
      filterConversations(items, "all", "dai so").map((i) => i.id),
    ).toEqual([firstID]);
    expect(filterConversations(items, "all", "HOA").map((i) => i.id)).toEqual([
      secondID,
    ]);
    expect(filterConversations(items, "unread", "").map((i) => i.id)).toEqual([
      secondID,
    ]);
    expect(filterConversations(items, "class", "").map((i) => i.kind)).toEqual([
      "class",
    ]);
    expect(filterConversations(items, "direct", "").map((i) => i.kind)).toEqual(
      ["direct"],
    );
    expect(filterConversations(items, "room", "").map((i) => i.kind)).toEqual([
      "room",
    ]);
    expect(filterConversations(items, "class", "duc")).toEqual([]);
  });

  it("splits pinned conversations in pin order", () => {
    const items = [
      conversation(firstID, "class", "A"),
      conversation(secondID, "direct", "B"),
      conversation("6a8b229d-b4ee-4464-bb94-b0c0af8828a6", "room", "C"),
    ];
    const { pinned, others } = partitionPinnedConversations(items, [
      "6a8b229d-b4ee-4464-bb94-b0c0af8828a6",
      firstID,
    ]);
    expect(pinned.map((item) => item.title)).toEqual(["C", "A"]);
    expect(others.map((item) => item.title)).toEqual(["B"]);
  });

  it("formats Teams-style compact list times", () => {
    const now = new Date(2026, 10, 27, 15, 30);
    expect(
      compactConversationTime(new Date(2026, 10, 27, 9, 5), now, "vi"),
    ).toBe("09:05");
    expect(
      compactConversationTime(new Date(2026, 10, 24, 9, 5), now, "vi"),
    ).toMatch(/^Thứ/);
    expect(
      compactConversationTime(new Date(2026, 10, 24, 9, 5), now, "en"),
    ).toMatch(/^[A-Z][a-z]{2}$/);
    expect(
      compactConversationTime(new Date(2026, 2, 31, 9, 5), now, "en"),
    ).toBe("3/31");
    expect(
      compactConversationTime(new Date(2026, 2, 31, 9, 5), now, "vi"),
    ).toBe("31/03");
    expect(
      compactConversationTime(new Date(2024, 11, 10, 9, 5), now, "vi"),
    ).toBe("10/12/24");
    expect(compactConversationTime("not a date", now, "vi")).toBe("");
  });
});

describe("Zalo row options (MSG-TEAMS-CODE-ZALO-MENU-01)", () => {
  const key = conversationPreferencesKey(tenantID, userID);
  const hour = 3_600_000;

  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reads old JSON unchanged and writes the new maps only when set", () => {
    localStorage.setItem(
      key,
      JSON.stringify({ pinned: [firstID], collapsed: [] }),
    );
    const old = readConversationPreferences(localStorage, key);
    expect(old.pinned).toEqual([firstID]);
    expect(old.muted).toEqual({});

    const now = Date.UTC(2026, 10, 30, 3, 0);
    const marked = setConversationMarkedUnread(old, secondID, true);
    writeConversationPreferences(localStorage, key, marked, now);
    expect(JSON.parse(localStorage.getItem(key) ?? "{}")).toEqual({
      pinned: [firstID],
      collapsed: [],
      markedUnread: [secondID],
    });

    const muted = setConversationMute(marked, firstID, now + hour, now);
    writeConversationPreferences(localStorage, key, muted, now);
    expect(JSON.parse(localStorage.getItem(key) ?? "{}").muted).toEqual({
      [firstID]: now + hour,
    });
    // Back to the default state removes the key again.
    writeConversationPreferences(
      localStorage,
      key,
      setConversationMarkedUnread(
        setConversationMute(
          togglePinnedConversation(muted, firstID),
          firstID,
          null,
          now,
        ),
        secondID,
        false,
      ),
      now,
    );
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("stores only IDs, numbers and booleans and drops malformed entries", () => {
    const now = Date.UTC(2026, 10, 30, 3, 0);
    const parsed = parseConversationPreferences(
      JSON.stringify({
        pinned: [],
        collapsed: [],
        muted: {
          [firstID]: "forever",
          [secondID]: now - 1,
          "../evil": "forever",
          "6a8b229d-b4ee-4464-bb94-b0c0af8828a6": now + 400 * 24 * hour,
        },
        markedUnread: [firstID, firstID, "<b>", 7],
        deleted: {
          [firstID]: { deletedAt: now, lastSequence: 12, reopened: true },
          [secondID]: { deletedAt: now, lastSequence: -1 },
          "6a8b229d-b4ee-4464-bb94-b0c0af8828a6": {
            deletedAt: now,
            lastSequence: 3,
            content: "never stored",
          },
        },
      }),
      now,
    );
    expect(parsed.muted).toEqual({ [firstID]: "forever" });
    expect(parsed.markedUnread).toEqual([firstID]);
    expect(parsed.deleted).toEqual({
      [firstID]: { deletedAt: now, lastSequence: 12, reopened: true },
      "6a8b229d-b4ee-4464-bb94-b0c0af8828a6": {
        deletedAt: now,
        lastSequence: 3,
      },
    });
  });

  it("computes Zalo's mute choices, including the next 8:00 AM", () => {
    const beforeEight = new Date(2026, 10, 30, 6, 15).getTime();
    const afterEight = new Date(2026, 10, 30, 8, 0).getTime();
    expect(conversationMuteUntil("1h", beforeEight)).toBe(beforeEight + hour);
    expect(conversationMuteUntil("4h", beforeEight)).toBe(
      beforeEight + 4 * hour,
    );
    expect(conversationMuteUntil("8am", beforeEight)).toBe(
      new Date(2026, 10, 30, 8, 0).getTime(),
    );
    expect(conversationMuteUntil("8am", afterEight)).toBe(
      new Date(2026, 11, 1, 8, 0).getTime(),
    );
    expect(
      conversationMuteUntil("8am", new Date(2026, 11, 31, 23, 59).getTime()),
    ).toBe(new Date(2027, 0, 1, 8, 0).getTime());
    expect(conversationMuteUntil("forever", beforeEight)).toBe("forever");
  });

  it("ends timed mutes exactly when now reaches the time", () => {
    const now = Date.UTC(2026, 10, 30, 3, 0);
    const muted = setConversationMute(
      emptyConversationPreferences,
      firstID,
      now + hour,
      now,
    );
    expect(isConversationMuted(muted, firstID, now)).toBe(true);
    expect(isConversationMuted(muted, firstID, now + hour - 1)).toBe(true);
    expect(isConversationMuted(muted, firstID, now + hour)).toBe(false);
    expect(nextConversationMuteExpiry(muted, now)).toBe(now + hour);
    const forever = setConversationMute(muted, secondID, "forever", now);
    expect(isConversationMuted(forever, secondID, now + 10_000 * hour)).toBe(
      true,
    );
    expect(setConversationMute(forever, secondID, null, now).muted).toEqual({
      [firstID]: now + hour,
    });
  });

  it("caps every map at 200 entries", () => {
    let preferences = emptyConversationPreferences;
    const now = Date.UTC(2026, 10, 30, 3, 0);
    for (let index = 0; index < 230; index += 1) {
      const id = `id-${index}`;
      preferences = setConversationMute(preferences, id, "forever", now);
      preferences = deleteConversationHistory(
        preferences,
        id,
        index,
        now + index,
      );
      // Marked after the deletion (deleting clears the flag).
      preferences = setConversationMarkedUnread(preferences, id, true);
    }
    expect(preferences.markedUnread).toHaveLength(
      maxConversationPreferenceEntries,
    );
    expect(Object.keys(preferences.muted)).toHaveLength(
      maxConversationPreferenceEntries,
    );
    expect(Object.keys(preferences.deleted)).toHaveLength(
      maxConversationPreferenceEntries,
    );
    // The oldest deletion is the one dropped.
    expect(preferences.deleted["id-0"]).toBeUndefined();
    expect(preferences.deleted["id-229"]?.lastSequence).toBe(229);
  });

  it("deletes for the viewer: unpins, unmarks, hides until newer messages", () => {
    const now = Date.UTC(2026, 10, 30, 3, 0);
    let preferences = togglePinnedConversation(
      setConversationMarkedUnread(emptyConversationPreferences, firstID, true),
      firstID,
    );
    preferences = deleteConversationHistory(preferences, firstID, 8, now);
    expect(preferences.pinned).toEqual([]);
    expect(preferences.markedUnread).toEqual([]);
    const deletion = preferences.deleted[firstID];
    expect(deletion).toEqual({ deletedAt: now, lastSequence: 8 });

    const row = (
      sequence: number | null,
      updated = "2026-11-30T02:00:00Z",
    ) => ({
      last_message:
        sequence === null
          ? undefined
          : {
              author: { display_name: "A", user_id: secondID },
              created_at: updated,
              message_id: secondID,
              sequence,
              state: "active" as const,
            },
      updated_at: updated,
    });
    expect(isConversationDeletedFromList(row(8), deletion)).toBe(true);
    expect(isConversationDeletedFromList(row(9), deletion)).toBe(false);
    expect(isConversationDeletedFromList(row(null), deletion)).toBe(true);
    expect(
      isConversationDeletedFromList(
        row(null, "2026-11-30T04:00:00Z"),
        deletion,
      ),
    ).toBe(false);

    // Opening it again (Search, New message, class link) shows the row and
    // keeps the watermark.
    const reopened = openConversationPreferences(preferences, firstID);
    expect(reopened.deleted[firstID]).toEqual({
      deletedAt: now,
      lastSequence: 8,
      reopened: true,
    });
    expect(
      isConversationDeletedFromList(row(8), reopened.deleted[firstID]),
    ).toBe(false);
    // Opening an untouched conversation changes nothing.
    expect(openConversationPreferences(reopened, secondID)).toBe(reopened);
  });

  it("counts viewer-marked rows in the Unread filter", () => {
    const items = [
      conversation(firstID, "class", "Đại số"),
      conversation(secondID, "direct", "Hoa", { unread: 1 }),
    ];
    expect(
      filterConversations(items, "unread", "", {
        markedUnread: new Set([firstID]),
      }).map((item) => item.id),
    ).toEqual([firstID, secondID]);
  });

  it("expires a timed mute on time through the hook", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 30, 9, 0));
    const { result } = renderHook(() =>
      useConversationPreferences(tenantID, userID),
    );
    act(() => result.current.mute(firstID, "1h"));
    expect(result.current.isMuted(firstID)).toBe(true);
    // The light clock checks at least once a minute until the expiry.
    const minutes = (count: number) => {
      for (let minute = 0; minute < count; minute += 1) {
        act(() => {
          vi.advanceTimersByTime(60_000);
        });
      }
    };
    minutes(59);
    expect(result.current.isMuted(firstID)).toBe(true);
    minutes(1);
    expect(result.current.isMuted(firstID)).toBe(false);

    act(() => result.current.markUnread(secondID));
    expect(result.current.isMarkedUnread(secondID)).toBe(true);
    act(() => result.current.opened(secondID));
    expect(result.current.isMarkedUnread(secondID)).toBe(false);
  });
});

describe("ended room section (MSG-UX-POLISH-01)", () => {
  const key = conversationPreferencesKey(tenantID, userID);

  afterEach(() => {
    localStorage.clear();
  });

  it("starts collapsed, stores only the opened state and drops bad values", () => {
    expect(
      isConversationSectionCollapsed(
        emptyConversationPreferences,
        "endedRooms",
      ),
    ).toBe(true);
    expect(
      isConversationSectionCollapsed(emptyConversationPreferences, "chats"),
    ).toBe(false);

    const opened = toggleCollapsedSection(
      emptyConversationPreferences,
      "endedRooms",
    );
    expect(opened.expanded).toEqual(["endedRooms"]);
    expect(opened.collapsed).toEqual([]);
    expect(isConversationSectionCollapsed(opened, "endedRooms")).toBe(false);
    writeConversationPreferences(localStorage, key, opened);
    expect(JSON.parse(localStorage.getItem(key) ?? "{}")).toEqual({
      pinned: [],
      collapsed: [],
      expanded: ["endedRooms"],
    });
    expect(readConversationPreferences(localStorage, key)).toEqual(opened);

    // Folding it again is the default state: the key goes away.
    writeConversationPreferences(
      localStorage,
      key,
      toggleCollapsedSection(opened, "endedRooms"),
    );
    expect(localStorage.getItem(key)).toBeNull();

    expect(
      parseConversationPreferences(
        JSON.stringify({
          pinned: [],
          collapsed: ["endedRooms", "chats"],
          expanded: ["favorites", "endedRooms", "endedRooms", "bogus"],
        }),
      ),
    ).toMatchObject({ collapsed: ["chats"], expanded: ["endedRooms"] });
  });

  it("splits ended and cancelled rooms off in list order", () => {
    const room = (
      id: string,
      status: Conversation["media_space_status"],
    ): Conversation => ({
      ...conversation(id, "room", `Phòng ${id}`),
      media_space_status: status,
    });
    const items = [
      room("a", "open"),
      room("b", "ended"),
      conversation("c", "class", "Lớp"),
      room("d", "cancelled"),
      room("e", "scheduled"),
      conversation("f", "direct", "Lan"),
    ];
    const { active, ended } = partitionEndedRoomConversations(items);
    expect(active.map((item) => item.id)).toEqual(["a", "c", "e", "f"]);
    expect(ended.map((item) => item.id)).toEqual(["b", "d"]);
    expect(
      isEndedRoomConversation({ kind: "class", media_space_status: "ended" }),
    ).toBe(false);
  });

  it("nests ended rooms under a listed class, newest session first (MSG-UX-SESSIONS-NEST-01)", () => {
    const ended = (
      id: string,
      classID: string | undefined,
      sessionAt: string | undefined,
    ) => ({
      class_id: classID,
      created_at: "2026-11-01T00:00:00Z",
      id,
      room_session_at: sessionAt,
    });
    const items = [
      ended("old", "class-a", "2026-12-01T12:00:00Z"),
      ended("instant", undefined, undefined),
      ended("new", "class-a", "2026-12-06T12:00:00Z"),
      ended("unlisted", "class-b", "2026-12-05T12:00:00Z"),
      ended("fallback", "class-a", undefined),
    ];
    const { byClass, rest } = groupEndedRoomsByClass(
      items,
      new Set(["class-a"]),
    );
    expect(byClass.get("class-a")?.map((item) => item.id)).toEqual([
      "new",
      "old",
      "fallback",
    ]);
    expect(byClass.has("class-b")).toBe(false);
    expect(rest.map((item) => item.id)).toEqual(["instant", "unlisted"]);
    // Nothing listed: every room stays in the ended section.
    expect(groupEndedRoomsByClass(items, new Set()).rest).toHaveLength(5);
  });

  it("labels a room with its session start, else its creation time", () => {
    expect(
      roomSessionDate({
        created_at: "2026-12-01T01:00:00Z",
        room_session_at: "2026-12-05T12:30:00Z",
      })?.toISOString(),
    ).toBe("2026-12-05T12:30:00.000Z");
    expect(
      roomSessionDate({ created_at: "2026-12-01T01:00:00Z" })?.toISOString(),
    ).toBe("2026-12-01T01:00:00.000Z");
    expect(roomSessionDate({ created_at: "not a date" })).toBeNull();
  });
});
