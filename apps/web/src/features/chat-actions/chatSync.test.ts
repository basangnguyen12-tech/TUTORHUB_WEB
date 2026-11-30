import type { InfiniteData } from "@tanstack/react-query";
import type {
  ActiveMessage,
  ConversationChangesPage,
  Message,
  MessageContextWindow,
  MessagePage,
} from "@tutorhub/api-client";
import { describe, expect, it } from "vitest";
import {
  CHAT_SYNC_ACTIVE_MS,
  CHAT_SYNC_IDLE_MS,
  CHAT_SYNC_WARM_MS,
  RECALL_WINDOW_MS,
  chatSyncDelay,
  hideMessagesInPages,
  hideMessagesInWindow,
  mergeContextWindowChanges,
  mergeConversationChanges,
  messageRemovalKind,
  projectViewerStar,
  readUnseenReactions,
  replyReferenceFor,
  restoreMessagesInPages,
  restoreMessagesInWindow,
  unseenReactionsSignature,
  upsertContextWindowMessage,
  withUnseenReactions,
} from "./chatSync";

const conversationID = "c82ef7ee-0a1b-4e99-b9d5-3ae20858a82e";
const author = {
  display_name: "TutorHub Student",
  user_id: "53f0dac5-6c10-46ff-bcb8-da03d07bc142",
};

function active(sequence: number, content: string, version = 1): ActiveMessage {
  const id = `10000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
  return {
    author,
    change_seq: sequence,
    client_message_id: id.replace(/^1/, "2"),
    content,
    conversation_id: conversationID,
    created_at: "2026-08-03T09:00:00Z",
    id,
    sequence,
    state: "active",
    updated_at: "2026-08-03T09:00:00Z",
    version,
  };
}

function recalled(message: Message, changeSeq: number): Message {
  return {
    author: message.author,
    change_seq: changeSeq,
    client_message_id: message.client_message_id,
    conversation_id: message.conversation_id,
    created_at: message.created_at,
    deleted_at: "2026-08-03T10:00:00Z",
    deletion_kind: "recalled",
    id: message.id,
    sequence: message.sequence,
    state: "deleted",
    updated_at: "2026-08-03T10:00:00Z",
    version: message.version + 1,
  };
}

function pages(
  ...groups: Message[][]
): InfiniteData<MessagePage, string | undefined> {
  return {
    pageParams: groups.map((_, index) =>
      index === 0 ? undefined : `cursor-${index}`,
    ),
    pages: groups.map((items, index) => ({
      ...(index === 0 ? { activity_seq: 10 } : {}),
      items,
      ...(index < groups.length - 1
        ? { next_cursor: `cursor-${index + 1}` }
        : {}),
      read_state: null,
      unread_count: 3,
      unread_count_capped: false,
    })),
  };
}

function changes(
  items: Message[],
  overrides: Partial<ConversationChangesPage> = {},
): ConversationChangesPage {
  return {
    activity_seq: 12,
    has_more: false,
    items,
    poll_after_ms: 0,
    reset_required: false,
    ...overrides,
  };
}

const ids = (page: MessagePage | undefined) =>
  page?.items.map((item) => item.sequence);

describe("chatSyncDelay (MSG-SYNC-01)", () => {
  const now = 1_000_000_000;

  it("polls every 4 s within 2 minutes of activity", () => {
    expect(chatSyncDelay(now, now)).toBe(CHAT_SYNC_ACTIVE_MS);
    expect(chatSyncDelay(now - 119_999, now)).toBe(CHAT_SYNC_ACTIVE_MS);
  });

  it("slows to 8 s, then 15 s once the thread is quiet", () => {
    expect(chatSyncDelay(now - 2 * 60_000, now)).toBe(CHAT_SYNC_WARM_MS);
    expect(chatSyncDelay(now - 5 * 60_000 + 1, now)).toBe(CHAT_SYNC_WARM_MS);
    expect(chatSyncDelay(now - 5 * 60_000, now)).toBe(CHAT_SYNC_IDLE_MS);
    expect(chatSyncDelay(now - 60 * 60_000, now)).toBe(CHAT_SYNC_IDLE_MS);
  });

  it("never polls faster than the server's poll_after_ms", () => {
    expect(chatSyncDelay(now, now, 10_000)).toBe(10_000);
    expect(chatSyncDelay(now - 60 * 60_000, now, 10_000)).toBe(
      CHAT_SYNC_IDLE_MS,
    );
  });

  it("treats activity stamped in the future as just now", () => {
    expect(chatSyncDelay(now + 5_000, now)).toBe(CHAT_SYNC_ACTIVE_MS);
  });
});

describe("messageRemovalKind (MSG-SYNC-01 D1/D5)", () => {
  const createdAt = "2026-08-03T09:00:00Z";
  const created = Date.parse(createdAt);

  it("lets a member recall their own message within 24 hours", () => {
    expect(
      messageRemovalKind({
        canModerate: false,
        canPost: true,
        createdAt,
        now: created + 60_000,
        own: true,
      }),
    ).toBe("recall");
    expect(
      messageRemovalKind({
        canModerate: false,
        canPost: true,
        createdAt,
        now: created + RECALL_WINDOW_MS,
        own: true,
      }),
    ).toBe("recall");
  });

  it("closes the recall window after 24 hours for regular members", () => {
    expect(
      messageRemovalKind({
        canModerate: false,
        canPost: true,
        createdAt,
        now: created + RECALL_WINDOW_MS + 1,
        own: true,
      }),
    ).toBeNull();
  });

  it("needs posting rights to recall and refuses unparseable timestamps", () => {
    expect(
      messageRemovalKind({
        canModerate: false,
        canPost: false,
        createdAt,
        now: created,
        own: true,
      }),
    ).toBeNull();
    expect(
      messageRemovalKind({
        canModerate: false,
        canPost: true,
        createdAt: "not a date",
        now: created,
        own: true,
      }),
    ).toBeNull();
  });

  it("lets a moderator recall their own message at any age", () => {
    expect(
      messageRemovalKind({
        canModerate: true,
        canPost: true,
        createdAt,
        now: created + 30 * RECALL_WINDOW_MS,
        own: true,
      }),
    ).toBe("recall");
  });

  it("lets only a moderator remove a student's message, at any age", () => {
    expect(
      messageRemovalKind({
        canModerate: true,
        canPost: true,
        createdAt,
        now: created + 30 * RECALL_WINDOW_MS,
        own: false,
      }),
    ).toBe("remove");
    expect(
      messageRemovalKind({
        canModerate: false,
        canPost: true,
        createdAt,
        now: created,
        own: false,
      }),
    ).toBeNull();
  });
});

describe("mergeConversationChanges (MSG-SYNC-01)", () => {
  it("replaces changed messages in place on any loaded page", () => {
    const data = pages(
      [active(9, "nine"), active(8, "eight")],
      [active(7, "seven"), active(6, "six")],
    );
    const merged = mergeConversationChanges(
      data,
      changes([active(8, "eight, edited", 2), recalled(active(6, "six"), 12)]),
    );
    expect(ids(merged.pages[0])).toEqual([9, 8]);
    expect(ids(merged.pages[1])).toEqual([7, 6]);
    expect(merged.pages[0]?.items[1]).toMatchObject({
      content: "eight, edited",
      version: 2,
    });
    expect(merged.pages[1]?.items[1]).toMatchObject({
      deletion_kind: "recalled",
      state: "deleted",
    });
    expect(merged.pageParams).toEqual(data.pageParams);
  });

  it("prepends new messages newest-first and keeps the order", () => {
    const data = pages([active(9, "nine"), active(8, "eight")]);
    const merged = mergeConversationChanges(
      data,
      changes([active(10, "ten"), active(12, "twelve"), active(11, "eleven")]),
    );
    expect(ids(merged.pages[0])).toEqual([12, 11, 10, 9, 8]);
  });

  it("leaves unloaded older messages to the next page load", () => {
    const data = pages([active(9, "nine"), active(8, "eight")]);
    const merged = mergeConversationChanges(
      data,
      changes([recalled(active(3, "three"), 12)]),
    );
    expect(ids(merged.pages[0])).toEqual([9, 8]);
  });

  it("moves the watermark and the delta's unread state to the pages", () => {
    const data = pages([active(9, "nine")], [active(8, "eight")]);
    const merged = mergeConversationChanges(
      data,
      changes([active(10, "ten")], {
        activity_seq: 14,
        read_state: {
          last_read_message_id: active(9, "nine").id,
          last_read_sequence: 9,
          updated_at: "2026-08-03T10:00:00Z",
        },
        unread_count: 1,
        unread_count_capped: false,
      }),
    );
    expect(merged.pages[0]?.activity_seq).toBe(14);
    expect(merged.pages[0]?.unread_count).toBe(1);
    expect(merged.pages[0]?.read_state?.last_read_sequence).toBe(9);
    expect(merged.pages[1]?.unread_count).toBe(1);
  });

  it("copies the author's unseen-reaction indicator to the newest page (MSG-SYNC-05B)", () => {
    const data = pages([active(9, "nine")], [active(8, "eight")]);
    const reacted = mergeConversationChanges(
      data,
      changes([active(9, "nine")], {
        unread_count: 0,
        unread_count_capped: false,
        unseen_reaction_count: 2,
        unseen_reaction_message_id: active(9, "nine").id,
      }),
    );
    expect(reacted.pages[0]?.unseen_reaction_count).toBe(2);
    expect(reacted.pages[0]?.unseen_reaction_message_id).toBe(
      active(9, "nine").id,
    );
    expect(reacted.pages[1]?.unseen_reaction_count).toBeUndefined();

    // Acknowledged on another device: the count drops and the ID goes.
    const seen = mergeConversationChanges(
      reacted,
      changes([active(9, "nine")], {
        unread_count: 0,
        unread_count_capped: false,
        unseen_reaction_count: 0,
        unseen_reaction_message_id: active(9, "nine").id,
      }),
    );
    expect(seen.pages[0]?.unseen_reaction_count).toBe(0);
    expect(seen.pages[0]?.unseen_reaction_message_id).toBeUndefined();

    // An idle page (or an older server) leaves the indicator alone.
    const idle = mergeConversationChanges(
      reacted,
      changes([], { activity_seq: 12 }),
    );
    expect(idle.pages[0]?.unseen_reaction_count).toBe(2);
  });

  it("sets the indicator without changing what already matches (MSG-SYNC-05B)", () => {
    const conversation = {
      unseen_reaction_count: 1,
      unseen_reaction_message_id: "m-1",
    };
    expect(
      withUnseenReactions(conversation, { count: 1, messageID: "m-1" }),
    ).toBe(conversation);
    expect(
      withUnseenReactions(conversation, { count: 3, messageID: "m-4" }),
    ).toEqual({
      unseen_reaction_count: 3,
      unseen_reaction_message_id: "m-4",
    });
    expect(
      withUnseenReactions(conversation, { count: 0, messageID: "m-4" }),
    ).toEqual({
      unseen_reaction_count: 0,
    });
  });

  it("carries the newest reaction and its reactor, and drops both once seen (MSG-SYNC-05C)", () => {
    const actor = { display_name: "Nguyễn Minh Anh", user_id: "u-7" };
    const data = pages([active(9, "nine")], [active(8, "eight")]);
    const reacted = mergeConversationChanges(
      data,
      changes([active(9, "nine")], {
        unread_count: 0,
        unread_count_capped: false,
        unseen_reaction_actor: actor,
        unseen_reaction_count: 1,
        unseen_reaction_key: "haha",
        unseen_reaction_message_id: active(9, "nine").id,
      }),
    );
    expect(reacted.pages[0]?.unseen_reaction_key).toBe("haha");
    expect(reacted.pages[0]?.unseen_reaction_actor).toEqual(actor);
    expect(reacted.pages[1]?.unseen_reaction_key).toBeUndefined();

    // A newer reaction by someone else replaces the line.
    const angry = mergeConversationChanges(
      reacted,
      changes([active(9, "nine")], {
        unread_count: 0,
        unread_count_capped: false,
        unseen_reaction_count: 2,
        unseen_reaction_key: "angry",
        unseen_reaction_message_id: active(9, "nine").id,
      }),
    );
    expect(angry.pages[0]?.unseen_reaction_key).toBe("angry");
    // The reactor left the class: no name travels any more.
    expect(angry.pages[0]?.unseen_reaction_actor).toBeUndefined();

    const seen = mergeConversationChanges(
      angry,
      changes([active(9, "nine")], {
        unread_count: 0,
        unread_count_capped: false,
        unseen_reaction_actor: actor,
        unseen_reaction_count: 0,
        unseen_reaction_key: "like",
      }),
    );
    expect(seen.pages[0]).not.toHaveProperty("unseen_reaction_key");
    expect(seen.pages[0]).not.toHaveProperty("unseen_reaction_actor");
    expect(seen.pages[0]).not.toHaveProperty("unseen_reaction_message_id");
  });

  it("reads every projection the same way and signs each wave (MSG-SYNC-05C)", () => {
    const actor = { display_name: "Lê Thu Hà", user_id: "u-2" };
    expect(readUnseenReactions(undefined)).toBeNull();
    expect(readUnseenReactions({})).toBeNull();
    expect(
      readUnseenReactions({
        unseen_reaction_actor: actor,
        unseen_reaction_count: 0,
        unseen_reaction_key: "wow",
        unseen_reaction_message_id: "m-1",
      }),
    ).toEqual({ count: 0 });
    const wave = readUnseenReactions({
      unseen_reaction_actor: actor,
      unseen_reaction_count: 2,
      unseen_reaction_key: "sad",
      unseen_reaction_message_id: "m-3",
    });
    expect(wave).toEqual({ actor, count: 2, key: "sad", messageID: "m-3" });
    expect(unseenReactionsSignature(wave)).toBe("2|m-3|sad|u-2");
    expect(unseenReactionsSignature({ count: 0 })).toBeNull();
    expect(unseenReactionsSignature(null)).toBeNull();
    // A different reaction on the same message is a new wave.
    expect(unseenReactionsSignature({ ...wave!, key: "like" })).not.toBe(
      unseenReactionsSignature(wave),
    );
    // Same values, same object: caches keep their identity.
    const row = {
      unseen_reaction_actor: actor,
      unseen_reaction_count: 2,
      unseen_reaction_key: "sad" as const,
      unseen_reaction_message_id: "m-3",
    };
    expect(withUnseenReactions(row, { ...wave!, actor: { ...actor } })).toBe(
      row,
    );
  });

  it("keeps unread state and never lowers the watermark on an idle delta", () => {
    const data = pages([active(9, "nine")]);
    const merged = mergeConversationChanges(
      data,
      changes([], { activity_seq: 4 }),
    );
    expect(merged.pages[0]?.activity_seq).toBe(10);
    expect(merged.pages[0]?.unread_count).toBe(3);
    expect(ids(merged.pages[0])).toEqual([9]);
  });

  it("re-projects loaded replies whose original the delta recalled or edited", () => {
    const original = active(5, "Đáp án là 42");
    const removed = active(6, "Link ngoài lề");
    const quoting = (sequence: number, target: Message): Message => ({
      ...active(sequence, `reply ${sequence}`),
      reply_to: {
        author,
        excerpt: target.state === "active" ? target.content : "",
        kind: "text",
        message_id: target.id,
        state: "active",
      },
    });
    const data = pages([
      quoting(9, original),
      quoting(8, removed),
      original,
      removed,
    ]);
    const moderated = { ...recalled(removed, 12), deletion_kind: "moderated" };
    const merged = mergeConversationChanges(
      data,
      changes([recalled(original, 11), moderated as Message]),
    );
    const [first, second] = merged.pages[0]?.items ?? [];
    expect(first?.state === "active" && first.reply_to).toEqual({
      message_id: original.id,
      state: "recalled",
    });
    expect(second?.state === "active" && second.reply_to).toEqual({
      message_id: removed.id,
      state: "moderated",
    });
    // Zero characters of the former content survive in the cache.
    expect(JSON.stringify(merged)).not.toContain("Đáp án là 42");
    expect(JSON.stringify(merged)).not.toContain("Link ngoài lề");

    const edited = mergeConversationChanges(
      data,
      changes([active(5, "Đáp án là 43", 2)]),
    );
    const reply = edited.pages[0]?.items[0];
    expect(reply?.state === "active" && reply.reply_to?.excerpt).toBe(
      "Đáp án là 43",
    );
  });

  it("returns empty data unchanged", () => {
    const empty: InfiniteData<MessagePage> = { pageParams: [], pages: [] };
    expect(mergeConversationChanges(empty, changes([active(1, "one")]))).toBe(
      empty,
    );
  });
});

describe("mergeContextWindowChanges (MSG-SYNC-01)", () => {
  const window: MessageContextWindow = {
    has_newer: true,
    items: [active(5, "five"), active(4, "four"), active(3, "three")],
    target_message_id: active(4, "four").id,
  };

  it("replaces only the messages the window holds", () => {
    const merged = mergeContextWindowChanges(window, [
      recalled(active(4, "four"), 12),
      active(20, "outside the window"),
    ]);
    expect(merged.items.map((item) => item.sequence)).toEqual([5, 4, 3]);
    expect(merged.items[1]).toMatchObject({ state: "deleted" });
    expect(merged.target_message_id).toBe(window.target_message_id);
    expect(merged.has_newer).toBe(true);
  });

  it("returns the same window when nothing it holds changed", () => {
    expect(mergeContextWindowChanges(window, [active(20, "elsewhere")])).toBe(
      window,
    );
  });

  it("re-projects a reply in the window once its original is recalled", () => {
    const reply: Message = {
      ...active(6, "reply"),
      reply_to: {
        author,
        excerpt: "four",
        kind: "text",
        message_id: active(4, "four").id,
        state: "active",
      },
    };
    const merged = upsertContextWindowMessage(
      { ...window, items: [reply, ...window.items] },
      recalled(active(4, "four"), 12),
    );
    expect(
      merged.items[0]?.state === "active" && merged.items[0].reply_to,
    ).toEqual({ message_id: active(4, "four").id, state: "recalled" });
  });

  it("upserts a single tombstone the same way", () => {
    const merged = upsertContextWindowMessage(
      window,
      recalled(active(3, "three"), 13),
    );
    expect(merged.items[2]).toMatchObject({
      deletion_kind: "recalled",
      state: "deleted",
    });
  });
});

describe("viewer marks in the cache (MSG-SYNC-04)", () => {
  const replyTo = (sequence: number, target: ActiveMessage): ActiveMessage => ({
    ...active(sequence, `reply ${sequence}`),
    reply_to: {
      author: target.author,
      excerpt: target.content,
      kind: "text",
      message_id: target.id,
      state: "active",
    },
  });

  it("hides messages from every page and re-projects replies as hidden", () => {
    const original = active(2, "câu hỏi gốc");
    const reply = replyTo(5, original);
    const data = pages([reply, active(4, "d")], [active(3, "c"), original]);
    const result = hideMessagesInPages(data, new Set([original.id]));
    expect(result.removed.map((item) => item.id)).toEqual([original.id]);
    expect(ids(result.data.pages[1])).toEqual([3]);
    const projected = result.data.pages[0]?.items[0];
    expect(projected?.state === "active" && projected.reply_to).toEqual({
      message_id: original.id,
      state: "hidden",
    });
    // Zero characters of the hidden original remain in the cache.
    expect(JSON.stringify(result.data)).not.toContain("câu hỏi gốc");
  });

  it("restores hidden messages at their sequence and their replies (Undo)", () => {
    const original = active(2, "câu hỏi gốc");
    const reply = replyTo(5, original);
    const data = pages([reply, active(4, "d")], [active(3, "c"), original]);
    const hidden = hideMessagesInPages(data, new Set([original.id]));
    const restored = restoreMessagesInPages(hidden.data, hidden.removed);
    expect(ids(restored.pages[0])).toEqual([5, 4]);
    expect(ids(restored.pages[1])).toEqual([3, 2]);
    const projected = restored.pages[0]?.items[0];
    expect(projected?.state === "active" && projected.reply_to).toMatchObject({
      excerpt: "câu hỏi gốc",
      message_id: original.id,
      state: "active",
    });
    // Restoring twice changes nothing.
    expect(
      ids(restoreMessagesInPages(restored, hidden.removed).pages[1]),
    ).toEqual([3, 2]);
  });

  it("puts the newest message back on the first page and leaves unloaded history alone", () => {
    const newest = active(6, "f");
    const data = pages([active(5, "e")], [active(4, "d")]);
    expect(ids(restoreMessagesInPages(data, [newest]).pages[0])).toEqual([
      6, 5,
    ]);
    // Older than the oldest loaded page while more history exists.
    const older = pages([active(5, "e")], [active(4, "d")]);
    older.pages[1] = { ...older.pages[1]!, next_cursor: "cursor-2" };
    const kept = restoreMessagesInPages(older, [active(1, "a")]);
    expect(
      kept.pages.flatMap((page) => page.items.map((item) => item.sequence)),
    ).toEqual([5, 4]);
    // Without more history the last page takes it.
    expect(
      ids(restoreMessagesInPages(data, [active(1, "a")]).pages[1]),
    ).toEqual([4, 1]);
  });

  it("hides and restores inside a context window within its range only", () => {
    const window: MessageContextWindow = {
      has_newer: true,
      items: [active(9, "i"), active(8, "h"), active(7, "g")],
      target_message_id: active(8, "h").id,
    };
    const hidden = hideMessagesInWindow(window, new Set([active(8, "h").id]));
    expect(hidden.items.map((item) => item.sequence)).toEqual([9, 7]);
    const restored = restoreMessagesInWindow(hidden, [
      active(8, "h"),
      active(2, "b"),
    ]);
    expect(restored.items.map((item) => item.sequence)).toEqual([9, 8, 7]);
  });

  it("projects and clears the viewer's own star on active messages only", () => {
    const starred = projectViewerStar(active(1, "a"), "2026-11-29T08:00:00Z");
    expect(starred.state === "active" && starred.viewer_marks).toEqual({
      starred: true,
      starred_at: "2026-11-29T08:00:00Z",
    });
    expect(projectViewerStar(starred, "2026-11-29T08:00:00Z")).toBe(starred);
    expect(projectViewerStar(starred, null)).not.toHaveProperty("viewer_marks");
    const tombstone = recalled(active(1, "a"), 2);
    expect(projectViewerStar(tombstone, "2026-11-29T08:00:00Z")).toBe(
      tombstone,
    );
  });

  it("builds the reply projection the server would send", () => {
    const original = active(1, "x".repeat(300));
    const reference = replyReferenceFor(original);
    expect(reference).toMatchObject({ kind: "text", state: "active" });
    expect([...(reference.excerpt ?? "")]).toHaveLength(240);
    expect(replyReferenceFor(recalled(original, 3))).toEqual({
      message_id: original.id,
      state: "recalled",
    });
  });

  it("never re-inserts a message hidden here and carries the marks cursor", () => {
    const hiddenHere = active(11, "đã xóa ở phía tôi");
    const merged = mergeConversationChanges(
      pages([active(10, "j")]),
      changes([hiddenHere, active(12, "l")], {
        marks_cursor: "thmarksv1_next",
      }),
      new Set([hiddenHere.id]),
    );
    expect(ids(merged.pages[0])).toEqual([12, 10]);
    expect(merged.pages[0]?.marks_cursor).toBe("thmarksv1_next");
  });

  it("keeps a hidden reply hidden when its original changes elsewhere", () => {
    const original = active(1, "gốc");
    const reply: ActiveMessage = {
      ...active(2, "trả lời"),
      reply_to: { message_id: original.id, state: "hidden" },
    };
    const merged = mergeConversationChanges(
      pages([reply]),
      changes([recalled(original, 12)]),
    );
    const projected = merged.pages[0]?.items[0];
    expect(projected?.state === "active" && projected.reply_to?.state).toBe(
      "hidden",
    );
  });
});
