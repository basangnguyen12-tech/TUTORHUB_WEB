import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

// MSG-COMPOSER-TOOLS-01: the real ConversationMessages composer against a
// fixture Core API. Screen capture is a canvas stream standing in for the
// operating-system picker; nothing leaves the page.
const origin = "http://127.0.0.1:5173";
const entry = "/__msg-composer-tools-01";
const tenantID = randomUUID();
const conversationID = randomUUID();
const teacherID = randomUUID();
const studentID = randomUUID();
const spaceID = randomUUID();
const now = new Date().toISOString();

const classConversation = {
  id: conversationID,
  kind: "class",
  class_id: randomUUID(),
  title: "Lớp Toán 9A",
  participants: [],
  viewer_access: {
    can_post_messages: true,
    can_upload_attachments: true,
    can_moderate_chat: false,
    // MSG-SYNC-03 (D3/D5): the teacher viewer creates polls and pins.
    can_create_polls: true,
    can_pin_messages: true,
    can_react_messages: true,
  },
  participant_chat_enabled: true,
  unread_count: 0,
  unread_count_capped: false,
  created_at: now,
  updated_at: now,
};

function message(sequence: number, extra: Record<string, unknown>) {
  return {
    id: randomUUID(),
    conversation_id: conversationID,
    sequence,
    client_message_id: randomUUID(),
    author: { user_id: studentID, display_name: "Trần Minh Anh" },
    content: "",
    attachments: [],
    state: "active",
    version: 1,
    created_at: now,
    updated_at: now,
    ...extra,
  };
}

// MSG-STICKER-03: the fixture serves the real embedded catalog, projected
// like the Core API, so every sticker URL is a real same-origin WebP.
interface ManifestSticker {
  animated: boolean;
  id: string;
  keywords: { en: string[]; vi: string[] };
  labels: { en: string; vi: string };
  status: string;
}
interface ManifestPack {
  attribution: Record<string, string>;
  id: string;
  stickers: ManifestSticker[];
  title: { en: string; vi: string };
  version: string;
}
const manifest = JSON.parse(
  readFileSync(
    path.resolve(
      __dirname,
      "../services/core-api/internal/modules/conversation/stickers/catalog.json",
    ),
    "utf8",
  ),
) as { catalog_version: string; packs: ManifestPack[] };
const stickerCatalog = {
  catalog_version: manifest.catalog_version,
  packs: manifest.packs.map((pack) => ({
    id: pack.id,
    version: pack.version,
    title: pack.title,
    attribution: pack.attribution,
    stickers: pack.stickers
      .filter((sticker) => sticker.status === "active")
      .map((sticker) => {
        const base = `/stickers/${pack.id}/${pack.version}/${sticker.id.split(":")[1]}`;
        return {
          id: sticker.id,
          labels: sticker.labels,
          keywords: sticker.keywords,
          animated: sticker.animated,
          asset: {
            animated_url: `${base}.webp`,
            static_url: `${base}.static.webp`,
            width: 160,
            height: 160,
          },
        };
      }),
  })),
};
function stickerEmbed(stickerID: string) {
  for (const pack of stickerCatalog.packs) {
    const sticker = pack.stickers.find((item) => item.id === stickerID);
    if (sticker) {
      return {
        kind: "sticker",
        available: true,
        sticker_id: sticker.id,
        pack_id: pack.id,
        labels: sticker.labels,
        asset: sticker.asset,
      };
    }
  }
  return { kind: "sticker", available: false };
}

const history = [
  message(1, { content: "Thầy ơi em gửi danh thiếp bạn cùng nhóm ạ." }),
  message(2, {
    embed: {
      kind: "contact_card",
      available: true,
      user_id: randomUUID(),
      display_name: "Lê Thu Hà",
    },
  }),
  message(3, {
    author: { user_id: teacherID, display_name: "Cô Mai" },
    embed: {
      kind: "instant_class",
      media_space_id: spaceID,
      title: "Lớp học tạm thời 15 phút",
      status: "scheduled",
      ends_at: new Date(Date.now() + 592_000).toISOString(),
      remaining_seconds: 592,
      viewer_can_join: true,
    },
  }),
  // MSG-STICKER-03 / MSG-MENTION-BLUE-01.
  message(4, { embed: stickerEmbed("noto_animated:1f602") }),
  message(5, {
    content: "@Cô Mai làm xong đốt hết bao nhiêu bài ạ?",
  }),
];

interface Sent {
  attachments: number;
  directs: unknown[];
  /** MSG-ACTIONS-ZALO-01: when set, sent messages join the history. */
  echo?: Record<string, unknown>[];
  messages: Record<string, unknown>[];
  /** MSG-SYNC-03: pin PUT bodies, in order. */
  pins?: Record<string, unknown>[];
  /** MSG-SYNC-03: poll votes, options and closes, in order. */
  polls?: { action: string; body: Record<string, unknown> }[];
  /** MSG-SYNC-02: reaction deltas the thread posted, in order. */
  reactions?: Record<string, unknown>[];
  /** MSG-SYNC-04: viewer-marks PUT bodies, in order. */
  marks?: Record<string, unknown>[];
  /** MSG-SYNC-05B: POST …/reactions/read calls. */
  reactionReads?: number;
  /** MSG-SYNC-05B: PUT …/class-settings bodies, in order. */
  settings?: Record<string, unknown>[];
  spaces: Record<string, unknown>[];
  starts: Record<string, unknown>[];
}

/** MSG-SYNC-03: the reader projection of a poll embed (one viewer). */
interface FixturePoll {
  allow_member_options: boolean;
  allow_multiple: boolean;
  available: true;
  hide_results_until_voted: boolean;
  kind: "poll";
  options: { added_by_member: boolean; index: number; label: string }[];
  question: string;
  state: "open" | "closed";
  close_reason?: string;
  closes_at?: string;
  remaining_seconds?: number;
  tally: { counts: number[]; mine: number[]; visible: boolean; voters: number };
  viewer: {
    can_add_option: boolean;
    can_close: boolean;
    can_view_voters: boolean;
    can_vote: boolean;
    has_voted: boolean;
  };
  voter_visibility: string;
}

/**
 * MSG-SYNC-05B/05C: the author's unseen reactions — count, newest message,
 * and (05C, Zalo list line) the newest reaction and its reactor.
 */
interface FixtureUnseen {
  actor?: { display_name: string; user_id: string };
  count: number;
  key?: string;
  messageID?: string;
}

/** MSG-SYNC-05B: the class projection and the author's unseen reactions. */
interface Slice5Fixture {
  conversation?: Record<string, unknown>;
  unseen?: FixtureUnseen;
}

async function coreApi(
  page: Page,
  sent: Sent,
  items: readonly Record<string, unknown>[] = history,
  slice5: Slice5Fixture = {},
) {
  // MSG-SYNC-05B (ADR-0048 v2 §6): the class switch "students may pin" and
  // the author's unseen-reaction indicator, cleared by POST …/reactions/read.
  let classState: Record<string, unknown> =
    slice5.conversation ?? classConversation;
  let unseen: FixtureUnseen = slice5.unseen ?? { count: 0 };
  const unseenFields = () =>
    slice5.unseen
      ? {
          unseen_reaction_count: unseen.count,
          ...(unseen.count > 0 && unseen.messageID
            ? { unseen_reaction_message_id: unseen.messageID }
            : {}),
          ...(unseen.count > 0 && unseen.key
            ? { unseen_reaction_key: unseen.key }
            : {}),
          ...(unseen.count > 0 && unseen.actor
            ? { unseen_reaction_actor: unseen.actor }
            : {}),
        }
      : {};
  // MSG-SYNC-01 (ADR-0048 v2 §2): reply-by-ID, recall/moderation tombstones,
  // the /changes delta feed and the /context window, projected at read time
  // like the Core API so a recalled original never leaks through a quote.
  const replyTargets = new Map<string, string>();
  const tombstones = new Map<string, Record<string, unknown>>();
  // MSG-SYNC-02 (ADR-0048 v2 §3): the viewer's tap-accumulating reactions
  // per message (99 cap), projected on reads and delivered through /changes.
  const viewerReactions = new Map<
    string,
    { counts: Record<string, number>; last?: string }
  >();
  const reactionSummary = (id: string) => {
    const mine = viewerReactions.get(id) ?? { counts: {} };
    const total = Object.values(mine.counts).reduce(
      (sum, count) => sum + count,
      0,
    );
    return {
      counts: { ...mine.counts },
      mine: mine.last
        ? { counts: { ...mine.counts }, last: mine.last }
        : { counts: { ...mine.counts } },
      total,
    };
  };
  // MSG-SYNC-03 (ADR-0048 v2 §4): shared pins (10 at most) and server polls,
  // projected on reads and delivered through /changes like the Core API.
  const pins = new Map<
    string,
    { pinned_at: string; pinned_by: { user_id: string; display_name: string } }
  >();
  const polls = new Map<string, FixturePoll>();
  // Like the server: the countdown is measured at read time, and a passed
  // deadline closes the poll without any worker.
  const pollProjection = (id: string): FixturePoll | undefined => {
    const poll = polls.get(id);
    if (!poll?.closes_at || poll.state !== "open") return poll;
    const left = Math.round((Date.parse(poll.closes_at) - Date.now()) / 1000);
    return left > 0
      ? { ...poll, remaining_seconds: left }
      : { ...poll, close_reason: "deadline", state: "closed" };
  };
  let pinClock = 0;
  // MSG-SYNC-04 (ADR-0048 v2 §5): the viewer's own stars and "delete for
  // me" marks. They never move the shared activity watermark; another
  // device of the viewer catches up through marks_cursor / marks_after.
  const viewerMarks = new Map<
    string,
    { at: number; hidden: boolean; starred_at?: string }
  >();
  let marksClock = 0;
  const marksCursor = () => `thmarksv1_${marksClock}`;
  const hiddenForViewer = (id: unknown) =>
    viewerMarks.get(String(id))?.hidden === true;
  const changeLog: { id: string; seq: number }[] = [];
  let activity = 0;
  const thread = () => [...items, ...(sent.echo ?? [])];
  const bump = (id: string) => {
    activity += 1;
    changeLog.push({ id, seq: activity });
    return activity;
  };
  const projectReply = (
    item: Record<string, unknown>,
  ): Record<string, unknown> => {
    const id = String(item.id);
    const tombstone = tombstones.get(id);
    if (tombstone) return tombstone;
    const targetID = replyTargets.get(id);
    if (!targetID) return item;
    // MSG-SYNC-04: an original the viewer deleted for themselves shows
    // zero characters of its author or content.
    if (hiddenForViewer(targetID)) {
      return { ...item, reply_to: { message_id: targetID, state: "hidden" } };
    }
    const removed = tombstones.get(targetID);
    if (removed) {
      return {
        ...item,
        reply_to: { message_id: targetID, state: removed.deletion_kind },
      };
    }
    const target = thread().find((entry) => entry.id === targetID);
    return {
      ...item,
      reply_to: {
        message_id: targetID,
        state: "active",
        author: target?.author,
        excerpt: [...String(target?.content ?? "")].slice(0, 240).join(""),
        kind: "text",
      },
    };
  };
  const project = (item: Record<string, unknown>): Record<string, unknown> => {
    const projected = projectReply(item);
    if (projected.state !== "active") return projected;
    const id = String(item.id);
    const reactions = reactionSummary(id);
    const poll = pollProjection(id);
    const pinned = pins.get(id);
    const starredAt = viewerMarks.get(id)?.starred_at;
    return {
      ...projected,
      ...(reactions.total > 0 ? { reactions } : {}),
      ...(poll ? { poll } : {}),
      ...(pinned ? { pinned } : {}),
      ...(starredAt
        ? { viewer_marks: { starred: true, starred_at: starredAt } }
        : {}),
    };
  };
  const problem = (status: number, code: string) => ({
    code,
    status,
    title: code,
    type: "about:blank",
  });
  const ordered = () =>
    thread()
      .map(project)
      .sort((left, right) => Number(left.sequence) - Number(right.sequence))
      // MSG-SYNC-04: every read leaves out what the viewer hid.
      .filter((entry) => !hiddenForViewer(entry.id));
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    const json = (data: unknown, status = 200) =>
      route.fulfill({
        json: data,
        status,
        headers: { "cache-control": "no-store" },
      });
    if (path === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && request.headers()["x-csrf-token"] !== "fixture") {
      return json({ code: "csrf" }, 403);
    }
    if (path.endsWith("/capabilities")) {
      return json({
        tenant_id: tenantID,
        can_manage_overrides: false,
        features: {
          chat_stickers: { enabled: true },
          classroom_media_rooms: { enabled: true },
          instant_study_rooms: { enabled: true },
        },
        operations: {},
        quotas: {},
      });
    }
    if (path === "conversations/sticker-packs") {
      return json(stickerCatalog);
    }
    if (path === `conversations/${conversationID}` && method === "GET") {
      return json({ ...classState, ...unseenFields() });
    }
    if (
      path === `conversations/${conversationID}/class-settings` &&
      method === "PUT"
    ) {
      const body = request.postDataJSON() as { allow_member_pins: boolean };
      sent.settings?.push(body);
      const access = classState.viewer_access as Record<string, unknown>;
      if (access.can_manage_pin_settings !== true) {
        return json(problem(403, "pin_settings_forbidden"), 403);
      }
      classState = { ...classState, allow_member_pins: body.allow_member_pins };
      return json(classState);
    }
    if (
      path === `conversations/${conversationID}/reactions/read` &&
      method === "POST"
    ) {
      sent.reactionReads = (sent.reactionReads ?? 0) + 1;
      unseen = { count: 0 };
      return json({
        seen_at: new Date().toISOString(),
        unseen_reaction_count: 0,
      });
    }
    if (path === "conversations" && method === "GET") {
      return json({
        items: [
          {
            ...classConversation,
            id: studentID,
            kind: "direct",
            class_id: undefined,
            title: "Trần Minh Anh",
            participants: [
              { user_id: teacherID, display_name: "Cô Mai" },
              { user_id: studentID, display_name: "Trần Minh Anh" },
            ],
          },
        ],
      });
    }
    if (path === "conversations/direct") {
      sent.directs.push(request.postDataJSON());
      return json(
        { ...classConversation, id: randomUUID(), kind: "direct" },
        201,
      );
    }
    if (path === "media/spaces") {
      sent.spaces.push(request.postDataJSON() as Record<string, unknown>);
      return json(
        {
          id: spaceID,
          status: "scheduled",
          version: 1,
          viewer_operations: { can_start: true },
        },
        201,
      );
    }
    if (path === `media/spaces/${spaceID}/start` && method === "POST") {
      sent.starts.push(request.postDataJSON() as Record<string, unknown>);
      return json({ id: spaceID, status: "open", version: 2 });
    }
    if (path.endsWith("/attachments") && method === "POST") {
      sent.attachments += 1;
      return json(
        {
          id: randomUUID(),
          conversation_id: conversationID,
          kind: "image",
          display_name: "screenshot.png",
          media_type: "image/png",
          size_bytes: 1024,
          width_px: 800,
          height_px: 450,
          created_at: now,
        },
        201,
      );
    }
    if (path.endsWith("/messages") && method === "POST") {
      const body = request.postDataJSON() as Record<string, unknown>;
      const replyTo =
        typeof body.reply_to_message_id === "string"
          ? body.reply_to_message_id
          : null;
      if (
        replyTo &&
        (tombstones.has(replyTo) ||
          !thread().some((entry) => entry.id === replyTo))
      ) {
        return json(
          {
            code: "reply_target_unavailable",
            status: 409,
            title: "Reply target unavailable",
            type: "about:blank",
          },
          409,
        );
      }
      sent.messages.push(body);
      const embed = body.embed as
        | {
            kind?: string;
            sticker_id?: string;
            question?: string;
            options?: string[];
            allow_multiple?: boolean;
            voter_visibility?: string;
            hide_results_until_voted?: boolean;
            allow_member_options?: boolean;
            closes_at?: string;
            pin_on_create?: boolean;
          }
        | undefined;
      if (embed?.kind === "poll" && embed.pin_on_create && pins.size >= 10) {
        return json(problem(409, "conversation_pin_limit_reached"), 409);
      }
      const created = message(100 + items.length + sent.messages.length, {
        author: { user_id: teacherID, display_name: "Cô Mai" },
        client_message_id: body.client_message_id,
        content: typeof body.content === "string" ? body.content : "",
        ...(embed?.kind === "sticker"
          ? { embed: stickerEmbed(embed.sticker_id ?? "") }
          : {}),
      });
      // MSG-SYNC-03: a poll embed becomes a server poll, pinned atomically
      // when pin_on_create is set.
      if (embed?.kind === "poll") {
        const options = embed.options ?? [];
        polls.set(created.id, {
          allow_member_options: embed.allow_member_options === true,
          allow_multiple: embed.allow_multiple !== false,
          available: true,
          hide_results_until_voted: embed.hide_results_until_voted === true,
          kind: "poll",
          options: options.map((label, index) => ({
            added_by_member: false,
            index,
            label,
          })),
          question: embed.question ?? "",
          state: "open",
          ...(embed.closes_at ? { closes_at: embed.closes_at } : {}),
          tally: {
            counts: options.map(() => 0),
            mine: [],
            visible: true,
            voters: 0,
          },
          viewer: {
            can_add_option: embed.allow_member_options === true,
            can_close: true,
            can_view_voters: embed.voter_visibility !== "anonymous",
            can_vote: true,
            has_voted: false,
          },
          voter_visibility: embed.voter_visibility ?? "public",
        });
        if (embed.pin_on_create) {
          pinClock += 1;
          pins.set(created.id, {
            pinned_at: new Date(Date.now() + pinClock).toISOString(),
            pinned_by: { user_id: teacherID, display_name: "Cô Mai" },
          });
        }
      }
      const createdRecord: Record<string, unknown> = { ...created };
      if (path === `conversations/${conversationID}/messages`) {
        if (replyTo) replyTargets.set(created.id, replyTo);
        createdRecord.change_seq = bump(created.id);
        sent.echo?.push(createdRecord);
      }
      return json(project(createdRecord), 201);
    }
    const messagePath = `conversations/${conversationID}/messages/`;
    if (path.startsWith(messagePath) && path.endsWith("/reactions")) {
      const id = path.slice(messagePath.length, -"/reactions".length);
      if (tombstones.has(id) || !thread().some((entry) => entry.id === id)) {
        return json(
          { code: method === "GET" ? "message_not_found" : "message_deleted" },
          method === "GET" ? 404 : 409,
        );
      }
      if (method === "GET") {
        // Only the viewer reacted in this fixture: "You" is pinned from the
        // live summary and nobody else is listed.
        return json({ items: [] });
      }
      const body = request.postDataJSON() as {
        operation: string;
        reaction_key?: string;
        taps?: number;
      };
      sent.reactions?.push(body);
      const mine = viewerReactions.get(id) ?? { counts: {} };
      let applied: number | undefined;
      if (body.operation === "add" && body.reaction_key) {
        const used = Object.values(mine.counts).reduce(
          (sum, count) => sum + count,
          0,
        );
        applied = Math.min(body.taps ?? 0, 99 - used);
        if (applied > 0) {
          mine.counts[body.reaction_key] =
            (mine.counts[body.reaction_key] ?? 0) + applied;
          mine.last = body.reaction_key;
        }
      } else {
        mine.counts = {};
        mine.last = undefined;
      }
      viewerReactions.set(id, mine);
      if (body.operation === "clear" || (applied ?? 0) > 0) bump(id);
      const summary = reactionSummary(id);
      return json(
        applied === undefined ? summary : { ...summary, applied_taps: applied },
      );
    }
    // MSG-SYNC-04: the viewer's own marks (batch PUT, starred list GET).
    if (path === `conversations/${conversationID}/viewer-marks`) {
      if (method === "GET") {
        return json({
          items: ordered()
            .filter((entry) => entry.state === "active" && entry.viewer_marks)
            .map((entry) => {
              const poll = polls.get(String(entry.id));
              return {
                attachment_count: 0,
                author: entry.author,
                created_at: entry.created_at,
                excerpt: poll
                  ? poll.question
                  : [...String(entry.content ?? "")].slice(0, 240).join(""),
                kind: poll ? "poll" : entry.embed ? "sticker" : "text",
                message_id: entry.id,
                ...(poll ? { poll: pollProjection(String(entry.id)) } : {}),
                sequence: entry.sequence,
                starred_at: viewerMarks.get(String(entry.id))?.starred_at,
              };
            })
            .sort((left, right) =>
              String(right.starred_at).localeCompare(String(left.starred_at)),
            ),
        });
      }
      const body = request.postDataJSON() as {
        hidden?: boolean;
        message_ids: string[];
        starred?: boolean;
      };
      sent.marks?.push(body);
      if (body.starred && body.hidden) {
        return json(problem(400, "conversation_invalid"), 400);
      }
      const ids = [...new Set(body.message_ids)];
      if (ids.some((id) => !thread().some((entry) => entry.id === id))) {
        return json(problem(404, "message_not_found"), 404);
      }
      if (body.starred && ids.some((id) => tombstones.has(id))) {
        return json(problem(409, "message_deleted"), 409);
      }
      const items = ids.map((id) => {
        const previous = viewerMarks.get(id);
        const hidden = body.hidden ?? previous?.hidden ?? false;
        const starred =
          !hidden && (body.starred ?? Boolean(previous?.starred_at));
        const next = {
          at: previous?.at ?? 0,
          hidden,
          ...(starred
            ? { starred_at: previous?.starred_at ?? new Date().toISOString() }
            : {}),
        };
        if (
          next.hidden !== (previous?.hidden ?? false) ||
          next.starred_at !== previous?.starred_at
        ) {
          marksClock += 1;
          next.at = marksClock;
        }
        viewerMarks.set(id, next);
        return {
          hidden,
          message_id: id,
          starred,
          ...(next.starred_at ? { starred_at: next.starred_at } : {}),
        };
      });
      return json({ items, marks_cursor: marksCursor() });
    }
    // MSG-SYNC-03: the shared pinned strip, newest pin first.
    if (path === `conversations/${conversationID}/pins` && method === "GET") {
      return json({
        items: ordered()
          .filter((entry) => entry.state === "active" && entry.pinned)
          .map((entry) => {
            const pinned = pins.get(String(entry.id));
            const poll = polls.get(String(entry.id));
            return {
              attachment_count: 0,
              author: entry.author,
              created_at: entry.created_at,
              excerpt: poll
                ? poll.question
                : [...String(entry.content ?? "")].slice(0, 240).join(""),
              kind: poll ? "poll" : entry.embed ? "sticker" : "text",
              message_id: entry.id,
              pinned_at: pinned?.pinned_at,
              pinned_by: pinned?.pinned_by,
              sequence: entry.sequence,
            };
          })
          .sort((left, right) =>
            String(right.pinned_at).localeCompare(String(left.pinned_at)),
          ),
      });
    }
    if (path === `conversations/${conversationID}/polls` && method === "GET") {
      return json({
        items: ordered()
          .filter((entry) => entry.state === "active" && entry.poll)
          .reverse()
          .map((entry) => ({
            author: entry.author,
            created_at: entry.created_at,
            message_id: entry.id,
            poll: entry.poll,
            sequence: entry.sequence,
          })),
      });
    }
    if (path.startsWith(messagePath) && path.endsWith("/pin")) {
      const id = path.slice(messagePath.length, -"/pin".length);
      const target = thread().find((entry) => entry.id === id);
      if (!target || tombstones.has(id)) {
        return json(problem(404, "message_not_found"), 404);
      }
      const body = request.postDataJSON() as { pinned: boolean };
      sent.pins?.push(body);
      if (body.pinned && !pins.has(id)) {
        if (pins.size >= 10) {
          return json(problem(409, "conversation_pin_limit_reached"), 409);
        }
        pinClock += 1;
        pins.set(id, {
          pinned_at: new Date(Date.now() + pinClock).toISOString(),
          pinned_by: { user_id: teacherID, display_name: "Cô Mai" },
        });
        bump(id);
      } else if (!body.pinned && pins.delete(id)) {
        bump(id);
      }
      const pinned = pins.get(id);
      return json(pinned ? { message_id: id, pinned } : { message_id: id });
    }
    const pollAction = /^([^/]+)\/poll\/(vote|options|close|voters)$/.exec(
      path.startsWith(messagePath) ? path.slice(messagePath.length) : "",
    );
    if (pollAction) {
      const id = pollAction[1] ?? "";
      const action = pollAction[2] ?? "";
      const poll = polls.get(id);
      if (!poll || tombstones.has(id)) {
        return json(problem(404, "message_not_found"), 404);
      }
      if (action === "voters") {
        // Only the viewer voted in this fixture: "You" comes from `viewer`.
        return json({
          items: [],
          ...(poll.tally.mine.length > 0
            ? {
                viewer: {
                  active_member: true,
                  display_name: "Cô Mai",
                  option_indexes: poll.tally.mine,
                  user_id: teacherID,
                  voted_at: now,
                },
              }
            : {}),
        });
      }
      const body =
        action === "close"
          ? {}
          : (request.postDataJSON() as Record<string, unknown>);
      sent.polls?.push({ action, body });
      if (poll.state === "closed")
        return json(problem(409, "poll_closed"), 409);
      if (action === "close") {
        poll.state = "closed";
        poll.close_reason = "manual";
        poll.viewer = { ...poll.viewer, can_close: false, can_vote: false };
      } else if (action === "options") {
        const label = String(body.label ?? "");
        poll.options = [
          ...poll.options,
          { added_by_member: true, index: poll.options.length, label },
        ];
        poll.tally = { ...poll.tally, counts: [...poll.tally.counts, 0] };
      } else {
        const mine = [...((body.option_indexes as number[]) ?? [])].sort(
          (left, right) => left - right,
        );
        const before = poll.tally.mine;
        poll.tally = {
          counts: poll.tally.counts.map(
            (count, index) =>
              count -
              (before.includes(index) ? 1 : 0) +
              (mine.includes(index) ? 1 : 0),
          ),
          mine,
          visible: true,
          voters:
            poll.tally.voters -
            (before.length > 0 ? 1 : 0) +
            (mine.length > 0 ? 1 : 0),
        };
        poll.viewer = { ...poll.viewer, has_voted: mine.length > 0 };
      }
      bump(id);
      return json(pollProjection(id));
    }
    if (method === "DELETE" && path.startsWith(messagePath)) {
      const id = path.slice(messagePath.length);
      const target = thread().find((entry) => entry.id === id);
      if (!target) return json({ code: "not_found" }, 404);
      const existing = tombstones.get(id);
      if (existing) return json(existing);
      // MSG-SYNC-03: a recalled message leaves the pins and stops voting.
      pins.delete(id);
      polls.delete(id);
      const author = target.author as { user_id: string };
      const tombstone: Record<string, unknown> = {
        id,
        conversation_id: conversationID,
        client_message_id: target.client_message_id,
        sequence: target.sequence,
        author: target.author,
        created_at: target.created_at,
        updated_at: new Date().toISOString(),
        deleted_at: new Date().toISOString(),
        deletion_kind: author.user_id === teacherID ? "recalled" : "moderated",
        state: "deleted",
        version: Number(target.version) + 1,
      };
      tombstone.change_seq = bump(id);
      tombstones.set(id, tombstone);
      return json(tombstone);
    }
    if (path === `conversations/${conversationID}/changes`) {
      const search = new URL(request.url()).searchParams;
      const after = Number(search.get("after_seq"));
      // MSG-SYNC-04: the viewer's own mark changes after marks_after.
      const marksAfter = search.get("marks_after");
      const marksSince =
        marksAfter === null
          ? null
          : Number(marksAfter.replace("thmarksv1_", ""));
      const markChanges =
        marksSince === null
          ? []
          : [...viewerMarks.entries()]
              .filter(([, mark]) => mark.at > marksSince)
              .sort(([, left], [, right]) => left.at - right.at)
              .map(([id, mark]) => ({
                hidden: mark.hidden,
                message_id: id,
                starred: Boolean(mark.starred_at),
                ...(mark.starred_at ? { starred_at: mark.starred_at } : {}),
              }));
      const changedIDs = [
        ...new Set(
          changeLog
            .filter((entry) => entry.seq > after)
            .map((entry) => entry.id),
        ),
      ];
      return json({
        activity_seq: activity,
        has_more: false,
        items: ordered()
          .filter((entry) => changedIDs.includes(String(entry.id)))
          .sort(
            (left, right) => Number(left.change_seq) - Number(right.change_seq),
          ),
        poll_after_ms: 0,
        reset_required: after > activity,
        marks_cursor: marksCursor(),
        // MSG-SYNC-05B: like unread state, only on a page with items.
        ...(changedIDs.length > 0 ? unseenFields() : {}),
        ...(markChanges.length > 0 ? { viewer_marks: markChanges } : {}),
      });
    }
    if (path.startsWith(messagePath) && path.endsWith("/context")) {
      const id = path.slice(messagePath.length, -"/context".length);
      const list = ordered();
      const index = list.findIndex((entry) => entry.id === id);
      if (index < 0) return json({ code: "message_not_found" }, 404);
      const search = new URL(request.url()).searchParams;
      const before = Number(search.get("before") ?? 20);
      const after = Number(search.get("after") ?? 20);
      return json({
        has_newer: index + after + 1 < list.length,
        items: list
          .slice(Math.max(0, index - before), index + after + 1)
          .reverse(),
        target_message_id: id,
      });
    }
    if (path.endsWith("/messages")) {
      return json({
        activity_seq: activity,
        marks_cursor: marksCursor(),
        ...unseenFields(),
        items: ordered().reverse(),
        read_state: null,
        unread_count: 0,
        unread_count_capped: false,
      });
    }
    return json({ code: "not_found" }, 404);
  });
}

interface HarnessOptions {
  /** MSG-SYNC-05B: a class projection other than the default fixture. */
  conversation?: Record<string, unknown>;
  /** MSG-ACTIONS-ZALO-01: a longer thread than the default fixture. */
  history?: readonly Record<string, unknown>[];
  /**
   * MSG-SYNC-05B: feed the thread from the detail query, as the Messages
   * page does, so a settings response reaches it.
   */
  liveConversation?: boolean;
  /** MSG-SYNC-05B: unseen reactions on the viewer's own messages. */
  unseen?: FixtureUnseen;
  /**
   * MSG-SYNC-05C: render this conversation's Messages list row (the real
   * ChatUnseenReactionLine with the page's list styles) above the thread.
   */
  listRow?: boolean;
  /**
   * MSG-SYNC-05C: the tab starts hidden until window.__tutorhubShowTab()
   * makes it visible (and fires visibilitychange).
   */
  startHidden?: boolean;
  language?: "vi" | "en";
  /** MSG-STICKER-03: the classroom room chat panel instead of Messages. */
  surface?: "messages" | "room";
  theme?: "light" | "dark";
}

const roomConversation = {
  ...classConversation,
  id: randomUUID(),
  kind: "room",
  class_id: undefined,
  media_space_id: spaceID,
  media_space_status: "open",
  title: "Phòng học Toán 9A",
  viewer_access: {
    can_post_messages: true,
    can_upload_attachments: false,
    can_moderate_chat: false,
  },
};

async function openComposer(
  page: Page,
  sent: Sent,
  options: HarnessOptions = {},
) {
  const language = options.language ?? "vi";
  const surface = options.surface ?? "messages";
  await page.routeWebSocket("ws://127.0.0.1:5173/**", () => {});
  await page.addInitScript(() => {
    // Stand-in for the operating-system picker: a drawn canvas stream.
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getDisplayMedia: async () => {
          const canvas = document.createElement("canvas");
          canvas.width = 1280;
          canvas.height = 720;
          const context = canvas.getContext("2d");
          const draw = () => {
            if (!context) return;
            context.fillStyle = "#e8f1f8";
            context.fillRect(0, 0, 1280, 720);
            context.fillStyle = "#124d80";
            context.font = "bold 48px sans-serif";
            context.fillText("Bài 3: phương trình bậc hai", 80, 160);
          };
          draw();
          const timer = window.setInterval(draw, 100);
          const stream = canvas.captureStream(10);
          for (const track of stream.getTracks()) {
            const stop = track.stop.bind(track);
            track.stop = () => {
              window.clearInterval(timer);
              stop();
              (window as unknown as { stopped: number }).stopped =
                ((window as unknown as { stopped?: number }).stopped ?? 0) + 1;
            };
          }
          return stream;
        },
      },
    });
  });
  if (options.startHidden) {
    await page.addInitScript(() => {
      let hidden = true;
      Object.defineProperty(Document.prototype, "visibilityState", {
        configurable: true,
        get: () => (hidden ? "hidden" : "visible"),
      });
      Object.defineProperty(Document.prototype, "hidden", {
        configurable: true,
        get: () => hidden,
      });
      (
        window as unknown as { __tutorhubShowTab: () => void }
      ).__tutorhubShowTab = () => {
        hidden = false;
        document.dispatchEvent(new Event("visibilitychange"));
      };
    });
  }
  await coreApi(page, sent, options.history, {
    conversation: options.conversation,
    unseen: options.unseen,
  });
  await page.route("**" + entry, async (route) => {
    const sources = await Promise.all(
      [
        "/src/components/ConversationMessages.tsx",
        "/src/app/conversations.ts",
      ].map(async (path) => (await page.request.get(origin + path)).text()),
    );
    function dep(suffix: string) {
      for (const source of sources) {
        for (const match of source.matchAll(/from\s+"([^"]+)"/g)) {
          const url = match[1] ?? "";
          if (url.split("?")[0]?.endsWith("/" + suffix))
            return JSON.stringify(url);
        }
      }
      throw new Error("Vite composer dependency is missing: " + suffix);
    }
    const data = JSON.stringify({
      conversation: options.conversation ?? classConversation,
      language,
      listRow: options.listRow === true,
      live: options.liveConversation === true,
      messages: history,
      room: roomConversation,
      surface,
      teacherID,
      tenantID,
      theme: options.theme ?? "light",
    });
    const bootstrap = [
      'import Refresh from "/@react-refresh"; Refresh.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => t => t; window.__vite_plugin_react_preamble_installed__ = true;',
      "const React=(await import(" + dep("react.js") + ")).default;",
      "const router=await import(" + dep("react-router.js") + ");",
      "const query=await import(" + dep("@tanstack_react-query.js") + ");",
      "const {I18nProvider}=await import(" + dep("i18n.tsx") + ");",
      'const ui=await import("/@id/@tutorhub/ui");',
      'const {ConversationMessages}=await import("/src/components/ConversationMessages.tsx");',
      'const {createRoot}=(await import("/@id/react-dom/client")).default;',
      'await Promise.all([import("/src/styles.css"),import("/src/pages/ConversationsPage.css"),import("/@id/@tutorhub/design-tokens/tokens.css"),import("/@id/@tutorhub/ui/styles.css")]);',
      "const data=" + data + "; const h=React.createElement;",
      'document.documentElement.lang=data.language; if(data.theme==="dark"){document.documentElement.dataset.theme="dark";}',
      'const threadProps={actorID:data.teacherID,canPostMessages:true,conversationID:data.conversation.id,formatter:new Intl.DateTimeFormat(data.language==="vi"?"vi-VN":"en-US",{dateStyle:"medium",timeStyle:"short"}),tenantID:data.tenantID};',
      'const {useConversation}=await import("/src/app/conversations.ts");',
      "function LiveThread(){const detail=useConversation(data.tenantID,data.conversation.id); return h(ConversationMessages,{...threadProps,conversation:detail.data??data.conversation});}",
      "const thread=data.live?h(LiveThread):h(ConversationMessages,{...threadProps,conversation:data.conversation});",
      // MSG-SYNC-05C: the conversation's list row, fed by the same detail
      // cache the thread acknowledges through, drawn with the page's styles.
      'const {ChatUnseenReactionLine}=await import("/src/features/chat-actions/ChatUnseenReactionLine.tsx");',
      'function LiveRow(){const detail=useConversation(data.tenantID,data.conversation.id); const c=detail.data??data.conversation; const count=c.unseen_reaction_count??0; return h("nav",{"aria-label":data.language==="vi"?"Danh sách hội thoại":"Conversations",style:{flex:"0 0 auto",padding:"6px 8px",borderBottom:"1px solid var(--msg-line)"}},h("ul",{className:"conversation-list"},h("li",{className:"conversation-list__item"},h("a",{className:"conversation-list__link conversation-list__link--active",href:"#thread","aria-current":"page"},h("span",{className:"conversation-avatar","aria-hidden":"true",style:{width:42,height:42,borderRadius:"50%",background:"var(--msg-line)"}}),h("span",{className:"conversation-list__text"},h("span",{className:"conversation-list__line"},h("strong",{className:"conversation-list__title"},c.title)),h("span",{className:"conversation-list__line"},h("span",{className:"conversation-list__preview"},data.language==="vi"?"Bạn: Cô gửi đề cương ôn tập chương 2":"You: Cô gửi đề cương ôn tập chương 2")),count>0?h("span",{className:"conversation-list__line conversation-list__line--reaction"},h(ChatUnseenReactionLine,{actor:c.unseen_reaction_actor,count,reactionKey:c.unseen_reaction_key})):null)))));}',
      'let shell=h("div",{className:"conversations-page",style:{display:"flex",flexDirection:"column",height:"100dvh",background:"var(--msg-surface)"}},data.listRow?h(LiveRow):null,thread);',
      'if(data.surface==="room"){await import("/src/pages/ClassroomRoomStage.css"); const {ClassroomChatPanel}=await import("/src/features/media/ClassroomChatPanel.tsx"); const RoomChatForwardDialog=React.lazy(()=>import("/src/components/RoomChatForwardDialog.tsx")); const noop=async()=>{}; function RoomHarness(){const [drawerOpen,setDrawerOpen]=React.useState(true); const [forwarding,setForwarding]=React.useState(null); const returnTarget=React.useRef(null); return h("div",{style:{height:"100dvh",background:"#0f131a"}},h(ui.Drawer,{modal:false,open:drawerOpen,onOpenChange:setDrawerOpen},h(ui.DrawerContent,{className:"media-p408-chat-drawer","data-theme":"dark",style:{width:"min(400px, 100vw)"},onInteractOutside:(e)=>e.preventDefault()},h(ui.DrawerTitle,{className:"visually-hidden"},"Chat"),h(ui.DrawerDescription,{className:"visually-hidden"},"Room chat"),h(ClassroomChatPanel,{actorID:data.teacherID,conversation:data.room,hasOlder:false,loadingOlder:false,messages:data.messages.map((item)=>({...item,conversation_id:data.room.id})),open:drawerOpen,tenantID:data.tenantID,loadAttachment:async()=>new Blob(),onDelete:noop,onForward:(msg,trigger)=>{returnTarget.current=trigger;setForwarding(msg);},onLoadOlder:()=>{},onSend:noop,onToggleParticipantChat:noop,onUpload:async()=>{throw new Error("uploads are off");}}))),forwarding?h(React.Suspense,{fallback:null},h(RoomChatForwardDialog,{actorID:data.teacherID,message:forwarding,onClose:()=>setForwarding(null),returnFocus:()=>{if(returnTarget.current?.isConnected)returnTarget.current.focus();returnTarget.current=null;},tenantID:data.tenantID})):null);} shell=h(RoomHarness);}',
      'createRoot(document.getElementById("root")).render(h(query.QueryClientProvider,{client:new query.QueryClient({defaultOptions:{queries:{retry:false}}})},h(I18nProvider,{initialLanguage:data.language},h(router.MemoryRouter,null,shell))));',
    ].join("\n");
    await route.fulfill({
      contentType: "text/html",
      body:
        `<!doctype html><html lang="${language}"><head><title>${language === "vi" ? "Tin nhắn" : "Messages"}</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div id="root"></div><script type="module">` +
        bootstrap +
        "</script></body></html>",
    });
  });
  await page.goto(origin + entry);
  if (surface === "room") {
    await expect(page.locator(".classroom-chat__input")).toBeVisible();
  } else {
    await expect(
      page.getByRole("textbox", {
        name: language === "vi" ? "Tin nhắn mới" : "New message",
      }),
    ).toBeVisible();
  }
}

/** Evidence screenshots only when MSG_STICKER_EVIDENCE_DIR is set. */
async function evidence(page: Page, name: string, target?: Locator) {
  const directory = process.env.MSG_STICKER_EVIDENCE_DIR?.trim();
  if (!directory) return;
  mkdirSync(directory, { recursive: true });
  const file = path.resolve(directory, `${name}.png`);
  if (target) await target.screenshot({ path: file });
  else await page.screenshot({ path: file });
}

async function expectNoAxeViolations(
  page: Page,
  label: string,
  include?: string,
) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => {
          const timing = animation.effect?.getComputedTiming();
          return (
            timing !== undefined &&
            typeof timing.endTime === "number" &&
            Number.isFinite(timing.endTime)
          );
        })
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
  let builder = new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    // Radix menus and dialogs hide the page behind them with aria-hidden
    // while they own focus; that pattern predates this slice.
    .disableRules(["aria-hidden-focus"]);
  if (include) builder = builder.include(include);
  const report = await builder.analyze();
  expect(
    report.violations.map(
      (violation) =>
        `${violation.id}: ${violation.nodes.length} (${violation.nodes
          .map((node) => node.target.join(" "))
          .join(", ")})`,
    ),
    label,
  ).toEqual([]);
}

test.skip(
  process.env.E2E_MODE?.trim() === "staging",
  "Vite composer fixture harness runs only against the local Vite server.",
);

test("composer tools capture, share cards and stay accessible", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const sent: Sent = {
    attachments: 0,
    directs: [],
    messages: [],
    spaces: [],
    starts: [],
  };
  await openComposer(page, sent);

  // Toolbar in the ClassIn/Zoom order, with the cards rendered from embeds only.
  // MSG-ACTIONS-ZALO-01: "Create poll" is the ninth tool.
  const tools = page.locator(".conversation-composer__tools > *");
  await expect(tools).toHaveCount(9);
  const formatToggle = page.getByRole("button", { name: "Định dạng văn bản" });
  await expect(formatToggle).toHaveAttribute("aria-pressed", "false");
  await formatToggle.click();
  await expect(formatToggle).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("toolbar", { name: "Định dạng văn bản" }),
  ).toBeVisible();
  await expectNoAxeViolations(page, "rich format toolbar");
  await formatToggle.click();
  await expect(formatToggle).toHaveAttribute("aria-pressed", "false");
  await expect(
    page.getByRole("region", { name: "Danh thiếp của Lê Thu Hà" }),
  ).toBeVisible();
  const classCard = page.getByRole("region", {
    name: "Lớp học tạm thời Lớp học tạm thời 15 phút",
  });
  await expect(
    classCard.getByRole("link", { name: "Vào lớp" }),
  ).toHaveAttribute("href", `/app/media/spaces/${spaceID}/prejoin`);
  await expect(classCard).toContainText(/09:5\d/);
  await expectNoAxeViolations(page, "thread and composer");

  // Screenshot: picker, crop, staged upload, send.
  const capture = page.getByRole("button", {
    name: "Chụp màn hình (Ctrl+Alt+X)",
  });
  await expect(capture).toHaveAttribute("aria-keyshortcuts", "Control+Alt+X");
  await capture.click();
  await page.getByRole("menuitem", { name: /^Chụp màn hình/ }).click();
  const editor = page.getByRole("dialog", { name: "Cắt ảnh chụp màn hình" });
  await expect(editor).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { stopped?: number }).stopped ?? 0,
      ),
    )
    .toBe(1);
  await expectNoAxeViolations(page, "crop dialog");
  for (let index = 0; index < 20; index += 1) {
    await page.keyboard.press("Shift+ArrowLeft");
  }
  await page.keyboard.press("Enter");
  await expect(editor).toBeHidden();
  await expect(page.getByText(/^screenshot-\d{8}-\d{6}\.png$/)).toBeVisible();
  await expect.poll(() => sent.attachments).toBe(1);
  await expect(
    page.getByRole("textbox", { name: "Tin nhắn mới" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Gửi tin nhắn" }).click();
  await expect.poll(() => sent.messages.length).toBe(1);
  expect(sent.messages[0]).toMatchObject({
    content: "",
    attachment_ids: [expect.any(String)],
  });

  // Contact card.
  await page.getByRole("button", { name: "Gửi danh thiếp" }).click();
  const contactDialog = page.getByRole("dialog", { name: "Gửi danh thiếp" });
  await expect(contactDialog.getByRole("radio")).toHaveCount(2);
  await expectNoAxeViolations(page, "contact dialog");
  await contactDialog.getByRole("radio", { name: /Trần Minh Anh/ }).check();
  await contactDialog.getByRole("button", { name: "Gửi danh thiếp" }).click();
  await expect(contactDialog).toBeHidden();
  await expect.poll(() => sent.messages.length).toBe(2);
  expect(sent.messages[1]).toMatchObject({
    content: "",
    embed: { kind: "contact_card", user_id: studentID },
  });

  // Instant class: create the space, then share it as a card.
  await page.getByRole("button", { name: "Lớp học tạm thời" }).click();
  // The title follows the chosen duration, so locate the open dialog itself.
  const classDialog = page.getByRole("dialog");
  await expect(classDialog).toHaveAccessibleName("Lớp học tạm thời 15 phút");
  await expectNoAxeViolations(page, "instant class dialog");
  await classDialog.getByRole("radio", { name: "30 phút" }).check();
  await expect(
    classDialog.getByRole("textbox", { name: "Tên lớp" }),
  ).toHaveValue("Lớp học tạm thời 30 phút");
  await classDialog.getByRole("button", { name: "Tạo" }).click();
  await expect(page.getByText("Tạo lớp học thành công.")).toBeVisible();
  expect(sent.spaces[0]).toMatchObject({
    source: {
      kind: "instant",
      duration_minutes: 30,
      title: "Lớp học tạm thời 30 phút",
    },
  });
  expect(sent.starts[0]).toMatchObject({
    expected_version: 1,
    reason_code: "product_launch",
  });
  await expect.poll(() => sent.messages.length).toBe(3);
  expect(sent.messages[2]).toMatchObject({
    embed: { kind: "instant_class", media_space_id: spaceID },
  });

  // "Message" on a contact card opens a direct chat through the card.
  await page
    .getByRole("region", { name: "Danh thiếp của Lê Thu Hà" })
    .getByRole("button", { name: "Nhắn tin" })
    .click();
  await expect.poll(() => sent.directs.length).toBe(1);
  expect(sent.directs[0]).toMatchObject({ source_message_id: history[1]?.id });

  expect(errors).toEqual([]);
  await context.close();
});

test("composer tools fit a 375 px phone without horizontal scroll", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
  });
  const page = await context.newPage();
  await openComposer(page, {
    attachments: 0,
    directs: [],
    messages: [],
    spaces: [],
    starts: [],
  });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  for (const name of [
    "Gửi danh thiếp",
    "Lớp học tạm thời",
    "Gửi tệp",
    "Tạo bình chọn",
  ]) {
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
  await context.close();
});

// ---- MSG-STICKER-03 (ADR-0047) and MSG-MENTION-BLUE-01 -------------------

const copy = {
  vi: {
    composer: "Tin nhắn mới",
    roomComposer: "Nội dung tin nhắn",
    emoji: "Biểu tượng cảm xúc",
    searchStickers: "Tìm sticker",
    query: "cuoi ra nuoc",
    sticker: "Cười ra nước mắt",
    mentionDraft: "@Trần Minh Anh làm xong đốt hết bao nhiêu?",
  },
  en: {
    composer: "New message",
    roomComposer: "Message text",
    emoji: "Emoji",
    searchStickers: "Search stickers",
    query: "tears",
    sticker: "Tears of joy",
    mentionDraft: "@Trần Minh Anh how many did you finish?",
  },
} as const;

const mentionInk = {
  light: "rgb(11, 92, 189)",
  dark: "rgb(121, 184, 232)",
} as const;

function emptySent(): Sent {
  return { attachments: 0, directs: [], messages: [], spaces: [], starts: [] };
}

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

async function expectInsideViewport(page: Page, target: Locator) {
  const box = await target.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  if (!box || !viewport) return;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);
}

const variants = [
  {
    name: "1440-light-vi",
    width: 1440,
    height: 900,
    theme: "light",
    language: "vi",
    reducedMotion: "no-preference",
  },
  {
    name: "375-light-en",
    width: 375,
    height: 812,
    theme: "light",
    language: "en",
    reducedMotion: "no-preference",
  },
  {
    name: "320-dark-vi",
    width: 320,
    height: 720,
    theme: "dark",
    language: "vi",
    reducedMotion: "no-preference",
  },
  {
    name: "1440-dark-en-reduced-motion",
    width: 1440,
    height: 900,
    theme: "dark",
    language: "en",
    reducedMotion: "reduce",
  },
] as const;

for (const variant of variants) {
  test(`stickers and blue mentions in Messages (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
      reducedMotion: variant.reducedMotion,
      colorScheme: variant.theme,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent = emptySent();
    const text = copy[variant.language];
    await openComposer(page, sent, {
      language: variant.language,
      theme: variant.theme,
    });

    // A sticker message: borderless, explicit size, real same-origin WebP.
    const sticker = page.getByRole("img", { name: text.sticker }).first();
    await sticker.scrollIntoViewIfNeeded();
    await expect(sticker).toBeVisible();
    await expect(sticker).toHaveAttribute("width", "140");
    await expect
      .poll(() =>
        sticker.evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    const currentSource = () =>
      sticker.evaluate((image) => (image as HTMLImageElement).currentSrc);
    if (variant.reducedMotion === "reduce") {
      await expect.poll(currentSource).toMatch(/1f602\.static\.webp$/);
    } else {
      await expect.poll(currentSource).toMatch(/1f602\.webp$/);
    }
    const stickerRow = page.locator(".conversation-message", {
      has: sticker,
    });
    await expect(
      stickerRow.locator(".conversation-message__bubble--sticker"),
    ).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await evidence(page, `messages-thread-sticker-${variant.name}`, stickerRow);

    // Zalo-style blue @mention in a sent bubble; the rest keeps normal ink.
    const mention = page
      .locator(".conversation-message .conversation-mention", {
        hasText: "@Cô Mai",
      })
      .first();
    await mention.scrollIntoViewIfNeeded();
    await expect(mention).toHaveCSS("color", mentionInk[variant.theme]);
    await evidence(
      page,
      `mention-bubble-${variant.name}`,
      page.locator("li.conversation-message", {
        has: page.locator(".conversation-mention", { hasText: "@Cô Mai" }),
      }),
    );

    // Blue @mention inside the composer (mirror under the textarea).
    const composer = page.getByRole("textbox", { name: text.composer });
    await composer.fill(text.mentionDraft);
    const mirror = page.locator(".conversation-composer__mirror");
    await expect(mirror).toHaveAttribute("aria-hidden", "true");
    await expect(
      mirror.locator(".conversation-mention", { hasText: "@Trần Minh Anh" }),
    ).toHaveCSS("color", mentionInk[variant.theme]);
    await expect(composer).toHaveAttribute("spellcheck", "false");
    await expect(composer).toHaveCSS("color", "rgba(0, 0, 0, 0)");
    // The mirror text sits exactly over the textarea text box.
    const [field, mirrorBox] = await Promise.all([
      composer.boundingBox(),
      mirror.boundingBox(),
    ]);
    expect(mirrorBox).toEqual(field);
    await evidence(
      page,
      `mention-composer-${variant.name}`,
      page.locator(".conversation-composer"),
    );
    await expectNoAxeViolations(page, `thread with mentions ${variant.name}`);

    // Sticker | Emoji picker.
    await page.getByRole("button", { name: text.emoji }).click();
    const stickerTab = page.getByRole("tab", { name: "Sticker" });
    await stickerTab.click();
    await expect(stickerTab).toHaveAttribute("aria-selected", "true");
    const popover = page.locator(".chat-expression__popover");
    const panel = page.getByRole("tabpanel", { name: "Sticker" });
    const firstTile = panel.locator(".chat-sticker__cell img").first();
    await expect
      .poll(() =>
        firstTile.evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(firstTile).toHaveAttribute("src", /\.static\.webp$/);
    await expect(
      panel.getByRole("link", { name: /CC BY 4\.0/ }),
    ).toHaveAttribute("href", "/THIRD_PARTY_NOTICES.txt");
    await expectInsideViewport(page, popover);
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `sticker tab ${variant.name}`);
    await evidence(page, `picker-sticker-tab-${variant.name}`, popover);
    await evidence(page, `page-sticker-tab-${variant.name}`);

    // Accent-free search, then send immediately without losing the draft.
    await panel
      .getByRole("searchbox", { name: text.searchStickers })
      .fill(text.query);
    const result = panel.getByRole("button", { name: text.sticker });
    await expect(result).toBeVisible();
    await result.hover();
    if (variant.reducedMotion === "reduce") {
      await expect(result.locator("img")).toHaveAttribute(
        "src",
        /\.static\.webp$/,
      );
    } else {
      await expect(result.locator("img")).toHaveAttribute(
        "src",
        /1f602\.webp$/,
      );
    }
    await result.click();
    await expect(popover).toBeHidden();
    await expect.poll(() => sent.messages.length).toBe(1);
    expect(sent.messages[0]).toEqual({
      client_message_id: expect.any(String),
      content: "",
      embed: { kind: "sticker", sticker_id: "noto_animated:1f602" },
    });
    await expect(composer).toHaveValue(text.mentionDraft);
    await expect(composer).toBeFocused();

    // Emoji tab is the existing ROOM-CHAT-EMOJI-02 picker.
    await page.getByRole("button", { name: text.emoji }).click();
    await expect(stickerTab).toHaveAttribute("aria-selected", "true");
    await stickerTab.press("ArrowRight");
    const emojiTab = page.getByRole("tab", { name: "Emoji" });
    await expect(emojiTab).toBeFocused();
    const emojiPanel = page.getByRole("tabpanel", { name: "Emoji" });
    await expect(emojiPanel).toBeVisible();
    // MSG-EMOJI-NOTO-01: emoji draw with the self-hosted Noto Color Emoji
    // font (not the OS font), including country flags on Windows.
    const notoLoaded = (sample: string) =>
      page.evaluate(
        (text) => document.fonts.check('25px "TutorHub Noto Emoji"', text),
        sample,
      );
    await expect.poll(() => notoLoaded("😀")).toBe(true);
    await expect(
      emojiPanel.locator(".classroom-chat-emoji__cell").first(),
    ).toHaveCSS("font-family", /^"TutorHub Noto Emoji"/);
    await expectNoAxeViolations(page, `emoji tab ${variant.name}`);
    await evidence(page, `picker-emoji-tab-${variant.name}`, popover);
    await emojiPanel
      .getByRole("tab", {
        name: variant.language === "vi" ? "Cờ" : "Flags",
      })
      .click();
    const vietnam = emojiPanel.getByRole("button", {
      name: variant.language === "vi" ? "cờ: Việt Nam" : "flag: Vietnam",
    });
    await expect(vietnam).toBeVisible();
    await expect.poll(() => notoLoaded("🇻🇳")).toBe(true);
    await evidence(page, `picker-emoji-flags-${variant.name}`, popover);
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(page.getByRole("button", { name: text.emoji })).toBeFocused();

    expect(errors).toEqual([]);
    await context.close();
  });
}

for (const variant of [
  { name: "room-1440-vi", width: 1440, height: 900, language: "vi" },
  { name: "room-375-en", width: 375, height: 812, language: "en" },
] as const) {
  test(`room chat offers the same Sticker | Emoji picker (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent = emptySent();
    const text = copy[variant.language];
    await openComposer(page, sent, {
      language: variant.language,
      surface: "room",
      theme: "dark",
    });

    const sticker = page.getByRole("img", { name: text.sticker }).first();
    await sticker.scrollIntoViewIfNeeded();
    await expect(sticker).toHaveAttribute("width", "128");
    await expect(
      page.locator(".classroom-chat__mention", { hasText: "@Cô Mai" }),
    ).toHaveCSS("color", "rgb(147, 197, 253)");
    await evidence(page, `room-thread-${variant.name}`);

    const composer = page.getByRole("textbox", { name: text.roomComposer });
    await composer.fill("Em chưa hiểu câu 2");
    await page.getByRole("button", { name: text.emoji }).click();
    await page.getByRole("tab", { name: "Sticker" }).click();
    const panel = page.getByRole("tabpanel", { name: "Sticker" });
    await panel
      .getByRole("searchbox", { name: text.searchStickers })
      .fill(text.query);
    await expect(
      panel.getByRole("button", { name: text.sticker }),
    ).toBeVisible();
    await expectNoAxeViolations(
      page,
      `room sticker tab ${variant.name}`,
      ".classroom-chat",
    );
    await expectInsideViewport(page, page.locator(".chat-expression__popover"));
    await evidence(page, `room-picker-sticker-tab-${variant.name}`);
    await panel.getByRole("button", { name: text.sticker }).click();
    await expect.poll(() => sent.messages.length).toBe(1);
    expect(sent.messages[0]).toMatchObject({
      content: "",
      embed: { kind: "sticker", sticker_id: "noto_animated:1f602" },
    });
    await expect(composer).toHaveValue("Em chưa hiểu câu 2");
    await expect(composer).toBeFocused();

    // MSG-FORWARD-01: stacked dark Forward dialog over the room chat Drawer;
    // Escape dismisses only the top Forward dialog and keeps the Drawer open.
    const forwardLabel = variant.language === "vi" ? "Chuyển tiếp" : "Forward";
    const roomMessage = page
      .locator("li.classroom-chat__message")
      .filter({ hasText: "@Cô Mai" });
    await roomMessage.scrollIntoViewIfNeeded();
    await roomMessage.hover();
    const forwardTrigger = roomMessage.getByRole("button", {
      name: forwardLabel,
      exact: true,
    });
    await forwardTrigger.click();
    const forwardDialog = page.getByRole("dialog", { name: forwardLabel });
    await expect(forwardDialog).toBeVisible();
    await expect(forwardDialog).toHaveAttribute("data-theme", "dark");
    await expectInsideViewport(page, forwardDialog);
    await expectNoAxeViolations(
      page,
      `room forward dialog ${variant.name}`,
      ".chat-forward-dialog",
    );
    await page.keyboard.press("Escape");
    await expect(forwardDialog).toBeHidden();
    await expect(page.locator(".media-p408-chat-drawer")).toBeVisible();
    await expect(forwardTrigger).toBeFocused();

    expect(errors).toEqual([]);
    await context.close();
  });
}

// ---- MSG-ACTIONS-ZALO-01: Zalo × Telegram message actions -----------------

const zaloHistory = [
  ...Array.from({ length: 18 }, (_, index) =>
    message(index + 1, {
      author:
        index % 3 === 0
          ? { user_id: teacherID, display_name: "Cô Mai" }
          : { user_id: studentID, display_name: "Trần Minh Anh" },
      content: `Tin nhắn ôn tập số ${index + 1}`,
    }),
  ),
  message(19, { content: "Pro giá sao Shop" }),
  message(20, {
    author: { user_id: teacherID, display_name: "Cô Mai" },
    content: "@All Mọi người cần tài khoản gì nhắn mình nhé ❤️",
  }),
  message(21, { content: "Em nộp bài 3 rồi ạ" }),
];

const zaloCopy = {
  vi: {
    reactInitial: "Thả Thích",
    reactLove: "Thả Yêu thích",
    picker: "Chọn cảm xúc",
    love: "Yêu thích",
    reactionDetails: "Biểu cảm",
    more: "Thêm",
    pin: "Ghim tin nhắn",
    selectMany: "Chọn nhiều tin nhắn",
    pinned: "Tin đã ghim",
    morePinned: "+1 ghim",
    board: "Bảng tin",
    sharedBoard: "Bảng tin chung",
    myStars: "Đánh dấu của tôi",
    boardTabs: ["Tất cả", "Tin ghim 2", "Bình chọn"],
    pollsTab: "Bình chọn 1",
    selectionBar: "Thao tác với tin nhắn đã chọn",
    cancel: "Hủy",
    latest: "Về tin nhắn mới nhất",
    createPoll: "Tạo bình chọn",
    question: "Chủ đề bình chọn",
    option: (index: number) => `Lựa chọn ${index}`,
    settings: "Thiết lập",
    hideVoters: "Ẩn người bình chọn",
    deadline: "Đặt thời hạn",
    oneHour: "1 giờ",
    pinToTop: "Ghim lên đầu trò chuyện",
    pollQuestion: "Đi tham quan ở đâu?",
    vote: "Bình chọn",
    confirm: "Xác nhận",
    changeVote: "Đổi lựa chọn",
    voted: (count: number) => `${count} người bình chọn`,
    voters: "Người bình chọn",
    you: "Bạn",
    endsIn: /Kết thúc sau (59:\d\d|1 giờ 0 phút)/,
    pollCard: (question: string) => `Bình chọn: ${question}`,
  },
  en: {
    reactInitial: "React with Like",
    reactLove: "React with Love",
    picker: "Choose a reaction",
    love: "Love",
    reactionDetails: "Reactions",
    more: "More",
    pin: "Pin message",
    selectMany: "Select messages",
    pinned: "Pinned messages",
    morePinned: "+1 pinned",
    board: "Board",
    sharedBoard: "Shared board",
    myStars: "My stars",
    boardTabs: ["All", "Pinned 2", "Polls"],
    pollsTab: "Polls 1",
    selectionBar: "Selected message actions",
    cancel: "Cancel",
    latest: "Jump to the latest message",
    createPoll: "Create poll",
    question: "Poll question",
    option: (index: number) => `Option ${index}`,
    settings: "Settings",
    hideVoters: "Hide voters",
    deadline: "Set a deadline",
    oneHour: "1 hour",
    pinToTop: "Pin to the top of the chat",
    pollQuestion: "Where should we go?",
    vote: "Vote",
    confirm: "Submit vote",
    changeVote: "Change vote",
    voted: (count: number) => `${count} voted`,
    voters: "Voters",
    you: "You",
    endsIn: /Ends in (59:\d\d|1h 0m)/,
    pollCard: (question: string) => `Poll: ${question}`,
  },
} as const;

/**
 * Evidence screenshots only when MSG_ACTIONS_EVIDENCE_DIR is set. A target
 * is shot with some room around it, so floating pickers and badges that
 * overflow the row stay in frame.
 */
async function actionsEvidence(page: Page, name: string, target?: Locator) {
  const directory = process.env.MSG_ACTIONS_EVIDENCE_DIR?.trim();
  if (!directory) return;
  mkdirSync(directory, { recursive: true });
  const file = path.resolve(directory, `${name}.png`);
  const box = target ? await target.boundingBox() : null;
  const viewport = page.viewportSize();
  if (!box || !viewport) {
    await page.screenshot({ animations: "disabled", path: file });
    return;
  }
  const x = Math.max(0, box.x - 24);
  const y = Math.max(0, box.y - 72);
  await page.screenshot({
    animations: "disabled",
    clip: {
      x,
      y,
      width: Math.min(viewport.width - x, box.width + 48),
      height: Math.min(viewport.height - y, box.height + 104),
    },
    path: file,
  });
}

const zaloVariants = [
  {
    name: "1440-light-vi",
    width: 1440,
    height: 900,
    theme: "light",
    language: "vi",
  },
  {
    name: "1440-dark-vi",
    width: 1440,
    height: 900,
    theme: "dark",
    language: "vi",
  },
  {
    name: "375-light-vi",
    width: 375,
    height: 812,
    theme: "light",
    language: "vi",
  },
  {
    name: "375-dark-en",
    width: 375,
    height: 812,
    theme: "dark",
    language: "en",
  },
  {
    name: "320-light-vi",
    width: 320,
    height: 720,
    theme: "light",
    language: "vi",
  },
] as const;

for (const variant of zaloVariants) {
  test(`Zalo message actions stay usable and accessible (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
      colorScheme: variant.theme,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent: Sent = {
      ...emptySent(),
      echo: [],
      pins: [],
      polls: [],
      reactions: [],
    };
    const text = zaloCopy[variant.language];
    await openComposer(page, sent, {
      history: zaloHistory,
      language: variant.language,
      theme: variant.theme,
    });
    const row = (content: string) =>
      page.locator("li.conversation-message", {
        has: page.getByText(content, { exact: true }),
      });

    // 3.1 MSG-TEXT-SIZE-01 + MSG-REACT-ZALO-02: 15px message text (16px
    // mobile composer), Zalo tap-counted reactions, picker via ArrowUp, and
    // the "Biểu cảm" / "Reactions" who-reacted dialog.
    const target = row("Pro giá sao Shop");
    await target.scrollIntoViewIfNeeded();
    await expect(target.locator(".conversation-message__content")).toHaveCSS(
      "font-size",
      "15px",
    );
    await expect(page.locator(".conversation-composer textarea")).toHaveCSS(
      "font-size",
      variant.width <= 680 ? "16px" : "15px",
    );
    await target.hover();
    const quickTrigger = target.getByRole("button", {
      name: text.reactInitial,
      exact: true,
    });
    await quickTrigger.focus();
    await quickTrigger.press("ArrowUp");
    const picker = target.getByRole("group", { name: text.picker });
    await expect(picker.getByRole("button")).toHaveCount(6);
    await expect(picker.getByRole("button").first()).toHaveCSS(
      "font-family",
      /^"TutorHub Noto Emoji"/,
    );
    await actionsEvidence(page, `reaction-picker-${variant.name}`, target);
    await expectNoAxeViolations(page, `reaction picker ${variant.name}`);
    await picker.getByRole("button", { name: text.love, exact: true }).click();
    // Zalo tap accumulation: tapping the corner trigger again sends +1 ❤️.
    const loveTrigger = target.getByRole("button", {
      name: text.reactLove,
      exact: true,
    });
    await expect(loveTrigger).toHaveAttribute("data-reacted", "true");
    await loveTrigger.click();
    const badge = target.locator(".conversation-reaction-summary");
    await expect(badge).toContainText("2");
    // MSG-SYNC-02: both taps leave as one idempotent server delta (300 ms
    // batch), and the badge keeps the server's answer.
    await expect.poll(() => sent.reactions?.length ?? 0).toBe(1);
    expect(sent.reactions?.[0]).toMatchObject({
      operation: "add",
      reaction_key: "love",
      taps: 2,
    });
    expect(String(sent.reactions?.[0]?.client_mutation_id)).toMatch(
      /^[0-9a-f-]{36}$/,
    );
    await expect(badge).toContainText("2");
    await badge.click();
    const reactionSheet = page.getByRole("dialog", {
      name: text.reactionDetails,
    });
    await expect(reactionSheet).toBeVisible();
    await expect(
      reactionSheet.getByText(variant.language === "vi" ? "Bạn" : "You", {
        exact: true,
      }),
    ).toBeVisible();
    await expectInsideViewport(page, reactionSheet);
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `reaction details ${variant.name}`);
    await page.keyboard.press("Escape");
    await expect(reactionSheet).toBeHidden();
    await expect(badge).toBeFocused();
    await page.mouse.move(1, 1);
    await actionsEvidence(page, `reaction-badge-${variant.name}`, target);

    // 3.2 Zalo "…" menu + MSG-FORWARD-01 Forward dialog.
    const forwardName = variant.language === "vi" ? "Chuyển tiếp" : "Forward";
    const sendToName =
      variant.language === "vi"
        ? "Gửi tới Trần Minh Anh"
        : "Send to Trần Minh Anh";
    const sentToName =
      variant.language === "vi"
        ? "Đã gửi tới Trần Minh Anh"
        : "Sent to Trần Minh Anh";
    await target.hover();
    const forwardButton = target.getByRole("button", {
      name: forwardName,
      exact: true,
    });
    await forwardButton.click();
    const forwardModal = page.getByRole("dialog", { name: forwardName });
    await expect(forwardModal).toBeVisible();
    await expectInsideViewport(page, forwardModal);
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `forward dialog ${variant.name}`);
    await forwardModal.getByRole("button", { name: sendToName }).click();
    await expect(
      forwardModal.getByRole("button", { name: sentToName }),
    ).toBeVisible();
    expect(sent.messages.at(-1)).toMatchObject({ content: "Pro giá sao Shop" });
    await page.keyboard.press("Escape");
    await expect(forwardModal).toBeHidden();
    await expect(forwardButton).toBeFocused();

    await target.hover();
    await target.getByRole("button", { name: text.more, exact: true }).click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveCount(6);
    await actionsEvidence(page, `more-menu-${variant.name}`);
    await expectNoAxeViolations(page, `more menu ${variant.name}`);
    await menu.getByRole("menuitem", { name: text.pin }).click();
    await expect(menu).toBeHidden();

    // 3.3 Pinned strip, then a second pin for "+1 pinned ▾".
    const second = row("@All Mọi người cần tài khoản gì nhắn mình nhé ❤️");
    await second.hover();
    await second.getByRole("button", { name: text.more, exact: true }).click();
    await page.getByRole("menuitem", { name: text.pin }).click();
    const banner = page.getByRole("region", { name: text.pinned });
    await expect(banner).toBeVisible();
    await expect(
      banner.getByRole("button", { name: text.morePinned }),
    ).toBeVisible();
    await banner.getByRole("button", { name: text.morePinned }).click();
    await actionsEvidence(page, `pinned-banner-${variant.name}`, banner);
    await banner.getByRole("button", { name: text.morePinned }).click();
    // MSG-SYNC-03 (D5): pins are shared server state, never device storage.
    await expect
      .poll(() => sent.pins)
      .toEqual([{ pinned: true }, { pinned: true }]);

    // MSG-SYNC-03: the Board splits the shared pins and polls (server) from
    // the viewer's own stars, each a labelled region.
    await page.getByRole("button", { name: text.board, exact: true }).click();
    const board = page.getByRole("dialog", { name: text.board });
    await expect(board).toBeVisible();
    const shared = board.getByRole("region", { name: text.sharedBoard });
    await expect(shared.getByRole("tab")).toHaveText([...text.boardTabs]);
    await expect(
      board.getByRole("region", { name: text.myStars }),
    ).toBeVisible();
    // Measure once the drawer has finished sliding in.
    await board.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      ),
    );
    await expectInsideViewport(page, board);
    await actionsEvidence(page, `board-${variant.name}`);
    await expectNoAxeViolations(page, `board ${variant.name}`);
    await page.keyboard.press("Escape");
    await expect(board).toBeHidden();
    await expect(
      page.getByRole("button", { name: text.board, exact: true }),
    ).toBeFocused();

    // 3.6 Multi-select bar above the composer.
    await target.hover();
    await target.getByRole("button", { name: text.more, exact: true }).click();
    await page.getByRole("menuitem", { name: text.selectMany }).click();
    const bar = page.getByRole("group", { name: text.selectionBar });
    await expect(bar).toBeVisible();
    await row("Em nộp bài 3 rồi ạ").click();
    await expect(bar.locator(".conversation-select-bar__badge")).toHaveText(
      "2",
    );
    await noHorizontalScroll(page);
    await actionsEvidence(page, `select-bar-${variant.name}`);
    await expectNoAxeViolations(page, `select bar ${variant.name}`);
    await bar.getByRole("button", { name: text.cancel, exact: true }).click();
    await expect(bar).toBeHidden();

    // 3.7 Telegram ↓ once scrolled up.
    const scroller = page.locator(".conversation-messages__scroller");
    await scroller.evaluate((element) => {
      element.scrollTop = 0;
      element.dispatchEvent(new Event("scroll"));
    });
    const latest = page.getByRole("button", { name: text.latest });
    await expect(latest).toBeVisible();
    await actionsEvidence(page, `scroll-latest-${variant.name}`);
    await expectNoAxeViolations(page, `scroll latest ${variant.name}`);
    await latest.click();
    await expect(latest).toBeHidden();

    // 3.8 MSG-SYNC-03: Create poll with Zalo's ⚙️ settings (voters public by
    // default, a 1-hour deadline, pinned on create), then vote on its card.
    await page
      .locator(".conversation-composer__tools")
      .getByRole("button", { name: text.createPoll })
      .click();
    const dialog = page.getByRole("dialog", { name: text.createPoll });
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole("textbox", { name: text.question })
      .fill(text.pollQuestion);
    await dialog.getByRole("textbox", { name: text.option(1) }).fill("Đà Lạt");
    await dialog
      .getByRole("textbox", { name: text.option(2) })
      .fill("Vũng Tàu");
    const settings = dialog.getByRole("group", { name: text.settings });
    await expect(
      settings.getByRole("switch", { name: text.hideVoters }),
    ).not.toBeChecked();
    await settings.getByRole("switch", { name: text.deadline }).check();
    await settings.getByRole("radio", { name: text.oneHour }).check();
    await settings.getByRole("switch", { name: text.pinToTop }).check();
    await expectInsideViewport(page, dialog);
    await noHorizontalScroll(page);
    await actionsEvidence(page, `poll-dialog-${variant.name}`, dialog);
    await expectNoAxeViolations(page, `poll dialog ${variant.name}`);
    await dialog.getByRole("button", { name: text.createPoll }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => sent.messages.length).toBe(2);
    expect(sent.messages[1]).toMatchObject({
      content: "",
      embed: {
        kind: "poll",
        question: text.pollQuestion,
        options: ["Đà Lạt", "Vũng Tàu"],
        allow_multiple: true,
        voter_visibility: "public",
        hide_results_until_voted: false,
        allow_member_options: false,
        closes_at: expect.any(String),
        pin_on_create: true,
      },
    });
    const card = page.getByRole("group", {
      name: text.pollCard(text.pollQuestion),
    });
    await card.scrollIntoViewIfNeeded();
    await expect(card).toContainText(text.endsIn);
    // Pinned on create: the strip leads with the poll.
    await expect(banner).toContainText(text.pollQuestion);
    await card.getByRole("button", { name: text.vote, exact: true }).click();
    await card.getByRole("checkbox", { name: "Đà Lạt" }).check();
    await card.getByRole("button", { name: text.confirm }).click();
    await expect(
      card.getByRole("button", { name: text.changeVote }),
    ).toBeVisible();
    await expect(card.locator(".chat-poll-option__count").first()).toHaveText(
      "1",
    );
    expect(sent.polls).toEqual([
      { action: "vote", body: { option_indexes: [0] } },
    ]);
    await noHorizontalScroll(page);
    await actionsEvidence(page, `poll-card-${variant.name}`, card);
    await expectNoAxeViolations(page, `poll card ${variant.name}`);
    await actionsEvidence(page, `thread-${variant.name}`);

    // "1 voted ▸": the public voters sheet with You first.
    const votedButton = card.getByRole("button", { name: text.voted(1) });
    await votedButton.click();
    const votersSheet = page.getByRole("dialog", { name: text.voters });
    await expect(votersSheet).toBeVisible();
    await expect(
      votersSheet.getByText(text.you, { exact: true }),
    ).toBeVisible();
    await expectInsideViewport(page, votersSheet);
    await noHorizontalScroll(page);
    await actionsEvidence(page, `poll-voters-${variant.name}`, votersSheet);
    await expectNoAxeViolations(page, `poll voters ${variant.name}`);
    await page.keyboard.press("Escape");
    await expect(votersSheet).toBeHidden();
    await expect(votedButton).toBeFocused();

    // The shared Board lists the poll under its Polls tab.
    await page.getByRole("button", { name: text.board, exact: true }).click();
    await expect(board).toBeVisible();
    const pollsTab = shared.getByRole("tab", { name: text.pollsTab });
    await expect(pollsTab).toBeVisible();
    await pollsTab.click();
    await expect(
      shared
        .getByRole("tabpanel")
        .getByRole("group", { name: text.pollCard(text.pollQuestion) }),
    ).toBeVisible();
    await board.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      ),
    );
    await expectInsideViewport(page, board);
    await actionsEvidence(page, `board-polls-${variant.name}`);
    await expectNoAxeViolations(page, `board polls ${variant.name}`);
    await page.keyboard.press("Escape");
    await expect(board).toBeHidden();

    expect(errors).toEqual([]);
    await context.close();
  });
}

// ---- MSG-SYNC-01 (ADR-0048 v2 §2): reply-by-ID and recall ------------------

const syncHistory = [
  message(1, { content: "Thầy ơi bài 3 phần b làm thế nào ạ?" }),
  message(2, {
    author: { user_id: teacherID, display_name: "Cô Mai" },
    content: "Cô gửi gợi ý bài 3 ở đây",
  }),
];

const syncCopy = {
  vi: {
    reply: "Trả lời",
    send: "Gửi tin nhắn",
    composer: "Tin nhắn mới",
    more: "Thêm",
    recall: "Thu hồi",
    recallConfirm: "Thu hồi tin nhắn này với mọi người?",
    quoteOpen: "Xem tin gốc của Cô Mai: Cô gửi gợi ý bài 3 ở đây",
    recalled: "Tin nhắn đã được thu hồi",
  },
  en: {
    reply: "Reply",
    send: "Send message",
    composer: "New message",
    more: "More",
    recall: "Unsend",
    recallConfirm: "Unsend this message for everyone?",
    quoteOpen: "View original from Cô Mai: Cô gửi gợi ý bài 3 ở đây",
    recalled: "This message was unsent.",
  },
} as const;

const syncVariants = [
  {
    name: "1440-light-vi",
    width: 1440,
    height: 900,
    theme: "light",
    language: "vi",
  },
  {
    name: "1440-dark-en",
    width: 1440,
    height: 900,
    theme: "dark",
    language: "en",
  },
  {
    name: "375-light-en",
    width: 375,
    height: 812,
    theme: "light",
    language: "en",
  },
  {
    name: "375-dark-vi",
    width: 375,
    height: 812,
    theme: "dark",
    language: "vi",
  },
] as const;

for (const variant of syncVariants) {
  test(`reply quotes follow a recall of the original (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
      colorScheme: variant.theme,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent: Sent = { ...emptySent(), echo: [] };
    const text = syncCopy[variant.language];
    await openComposer(page, sent, {
      history: syncHistory,
      language: variant.language,
      theme: variant.theme,
    });
    const row = (content: string) =>
      page.locator("li.conversation-message", {
        has: page.getByText(content, { exact: true }),
      });

    // Reply to the teacher's own hint: the content is the body only. The
    // reply's quote repeats the hint's text, so the original goes by id.
    const original = page.locator(
      `li.conversation-message[data-message-id="${String(syncHistory[1]?.id)}"]`,
    );
    await original.hover();
    await original
      .getByRole("button", { name: text.reply, exact: true })
      .click();
    const composer = page.getByRole("textbox", { name: text.composer });
    await expect(composer).toBeFocused();
    await composer.fill("Mọi người xem kỹ phần b nhé");
    await page.getByRole("button", { name: text.send }).click();
    await expect.poll(() => sent.messages.length).toBe(1);
    expect(sent.messages[0]).toMatchObject({
      content: "Mọi người xem kỹ phần b nhé",
      reply_to_message_id: syncHistory[1]?.id,
    });
    expect(String(sent.messages[0]?.content)).not.toMatch(/^>/);

    const reply = row("Mọi người xem kỹ phần b nhé");
    const quote = reply.getByRole("button", { name: text.quoteOpen });
    await expect(quote).toBeVisible();
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `active reply quote ${variant.name}`);
    await quote.click();
    await expect(original).toHaveAttribute("data-highlighted", "true");

    // Recall the original: the quote turns into its state, with no text.
    await original.hover();
    await original
      .getByRole("button", { name: text.more, exact: true })
      .click();
    await page
      .getByRole("menuitem", { name: text.recall, exact: true })
      .click();
    const confirm = page.getByRole("group", { name: text.recallConfirm });
    await confirm
      .getByRole("button", { name: text.recall, exact: true })
      .click();
    const recalledQuote = reply.locator(".conversation-message__quote");
    await expect(recalledQuote).toHaveText(new RegExp(`${text.recalled}$`));
    await expect(
      reply.getByRole("button", { name: text.quoteOpen }),
    ).toHaveCount(0);
    await expect(reply).not.toContainText("Cô gửi gợi ý bài 3");
    await expect(page.getByText("Cô gửi gợi ý bài 3 ở đây")).toHaveCount(0);
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `recalled reply quote ${variant.name}`);

    expect(errors).toEqual([]);
    await context.close();
  });
}

// ---- MSG-SYNC-05C (ADR-0048 v2 §6): Zalo reply jump ------------------------

// The original sits mid-history (messages above and below it), so the
// thread can bring it to the middle like Zalo.
const jumpFiller = (sequence: number) =>
  message(sequence, {
    content: `Tin nhắn ôn tập số ${sequence} của cả lớp`,
  });
const jumpOriginal = message(12, {
  author: { user_id: teacherID, display_name: "Cô Mai" },
  content: "Cô gửi gợi ý bài 3 ở đây",
});
const jumpHistory = [
  ...Array.from({ length: 11 }, (_, index) => jumpFiller(index + 1)),
  jumpOriginal,
  ...Array.from({ length: 18 }, (_, index) => jumpFiller(index + 13)),
  // Sent before MSG-SYNC-01: the quote is plain text, no reply_to.
  message(31, {
    content: "> Cô Mai: Cô gửi gợi ý bài 3 ở đây\n\nDạ em xem lại rồi ạ",
  }),
  message(32, {
    content: "Em cảm ơn cô",
    reply_to: {
      author: { user_id: teacherID, display_name: "Cô Mai" },
      excerpt: "Cô gửi gợi ý bài 3 ở đây",
      kind: "text",
      message_id: jumpOriginal.id,
      state: "active",
    },
  }),
];

const jumpVariants = [
  {
    name: "1440-light-vi",
    width: 1440,
    height: 900,
    theme: "light",
    language: "vi",
  },
  {
    name: "375-dark-en",
    width: 375,
    height: 812,
    theme: "dark",
    language: "en",
  },
] as const;

for (const variant of jumpVariants) {
  test(`reply quotes jump smoothly to the original like Zalo (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
      colorScheme: variant.theme,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent: Sent = { ...emptySent(), echo: [] };
    const text = syncCopy[variant.language];
    await openComposer(page, sent, {
      history: jumpHistory,
      language: variant.language,
      theme: variant.theme,
    });
    const row = (content: string) =>
      page.locator("li.conversation-message", {
        has: page.getByText(content, { exact: true }),
      });
    const original = page.locator(
      `li.conversation-message[data-message-id="${String(jumpOriginal.id)}"]`,
    );
    const scroller = page.locator(".conversation-messages__scroller");
    // The thread opens at the latest message: the original is far above.
    await expect(row("Em cảm ơn cô")).toBeInViewport();
    await expect(original).not.toBeInViewport();
    const centred = async () => {
      const [box, frame] = await Promise.all([
        original.boundingBox(),
        scroller.boundingBox(),
      ]);
      if (!box || !frame) return Number.POSITIVE_INFINITY;
      return Math.abs(box.y + box.height / 2 - (frame.y + frame.height / 2));
    };

    // Reply-by-ID: the quote scrolls only the thread and flashes the row.
    const quote = row("Em cảm ơn cô").getByRole("button", {
      name: text.quoteOpen,
    });
    const flashName = () =>
      original
        .locator(".conversation-message__row")
        .evaluate((element) => getComputedStyle(element).animationName);
    await quote.click();
    await expect(original).toHaveAttribute("data-highlighted", "true");
    await expect(original).toBeFocused();
    const firstFlash = await flashName();
    expect(firstFlash).toMatch(/^chat-row-flash/);
    const cycle = await original.getAttribute("data-highlight-cycle");

    // A second click while it still flashes restarts the flash at once
    // (the cycle flips, so the keyframes change).
    await quote.click();
    await expect(original).not.toHaveAttribute(
      "data-highlight-cycle",
      String(cycle),
    );
    await expect(original).toHaveAttribute("data-highlighted", "true");
    const secondFlash = await flashName();
    expect(secondFlash).toMatch(/^chat-row-flash/);
    expect(secondFlash).not.toBe(firstFlash);
    await expect.poll(centred).toBeLessThan(80);
    expect(
      await page.evaluate(() => ({
        page: document.scrollingElement?.scrollTop ?? 0,
        x: window.scrollX,
        y: window.scrollY,
      })),
    ).toEqual({ page: 0, x: 0, y: 0 });
    await evidence(page, `msg-sync-05c-reply-jump-${variant.name}`);

    // A historical `> Cô Mai: …` reply jumps to its loaded original too.
    const legacy = row("Dạ em xem lại rồi ạ");
    await legacy.scrollIntoViewIfNeeded();
    const legacyQuote = legacy.getByRole("button", { name: text.quoteOpen });
    await expect(legacyQuote).toHaveAttribute("data-reply-source", "legacy");
    const before = await original.getAttribute("data-highlight-cycle");
    await legacyQuote.click();
    await expect(original).toHaveAttribute("data-highlighted", "true");
    await expect(original).not.toHaveAttribute(
      "data-highlight-cycle",
      String(before),
    );
    await expect.poll(centred).toBeLessThan(80);

    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `reply jump ${variant.name}`);
    expect(sent.messages).toEqual([]);
    expect(errors).toEqual([]);
    await context.close();
  });
}

// ---- MSG-SYNC-04 (ADR-0048 v2 §5): server-synced personal marks ----------

const marksCopy = {
  vi: {
    reply: "Trả lời",
    send: "Gửi tin nhắn",
    composer: "Tin nhắn mới",
    more: "Thêm",
    star: "Đánh dấu tin nhắn",
    starred: "Đã đánh dấu",
    board: "Bảng tin",
    myStars: "Đánh dấu của tôi",
    unstar: "Bỏ đánh dấu",
    noStars: "Chưa có tin nhắn nào được đánh dấu.",
    deleteForMe: "Xóa chỉ ở phía tôi",
    undo: "Hoàn tác",
    hiddenQuote: "Bạn đã xóa tin này ở phía bạn",
    quoteOpen: "Xem tin gốc của Cô Mai: Cô gửi gợi ý bài 3 ở đây",
  },
  en: {
    reply: "Reply",
    send: "Send message",
    composer: "New message",
    more: "More",
    star: "Star message",
    starred: "Starred",
    board: "Board",
    myStars: "My stars",
    unstar: "Unstar",
    noStars: "No starred messages yet.",
    deleteForMe: "Delete for me",
    undo: "Undo",
    hiddenQuote: "You deleted this message for yourself",
    quoteOpen: "View original from Cô Mai: Cô gửi gợi ý bài 3 ở đây",
  },
} as const;

const marksVariants = [
  {
    name: "1440-light-vi",
    width: 1440,
    height: 900,
    theme: "light",
    language: "vi",
  },
  {
    name: "375-dark-en",
    width: 375,
    height: 812,
    theme: "dark",
    language: "en",
  },
] as const;

for (const variant of marksVariants) {
  test(`stars and delete-for-me sync through the server (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
      colorScheme: variant.theme,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent: Sent = { ...emptySent(), echo: [], marks: [] };
    const text = marksCopy[variant.language];
    await openComposer(page, sent, {
      history: syncHistory,
      language: variant.language,
      theme: variant.theme,
    });
    const byID = (id: unknown) =>
      page.locator(`li.conversation-message[data-message-id="${String(id)}"]`);
    const question = byID(syncHistory[0]?.id);
    const original = byID(syncHistory[1]?.id);
    const openMenu = async (row: Locator) => {
      await row.scrollIntoViewIfNeeded();
      await row.hover();
      await row.getByRole("button", { name: text.more, exact: true }).click();
      return page.getByRole("menu");
    };

    // A reply to the teacher's hint, so the quote can follow its original.
    await original.hover();
    await original
      .getByRole("button", { name: text.reply, exact: true })
      .click();
    await page
      .getByRole("textbox", { name: text.composer })
      .fill("Mọi người xem kỹ phần b nhé");
    await page.getByRole("button", { name: text.send }).click();
    await expect.poll(() => sent.messages.length).toBe(1);
    const reply = page.locator("li.conversation-message", {
      has: page.getByText("Mọi người xem kỹ phần b nhé", { exact: true }),
    });
    await expect(
      reply.getByRole("button", { name: text.quoteOpen }),
    ).toBeVisible();

    // Star: shown at once, saved on the server, listed in "My stars".
    const menu = await openMenu(question);
    await menu.getByRole("menuitem", { name: text.star }).click();
    await expect(question.locator(".conversation-message__star")).toContainText(
      text.starred,
    );
    await expect
      .poll(() => sent.marks)
      .toEqual([{ message_ids: [syncHistory[0]?.id], starred: true }]);
    await page.getByRole("button", { name: text.board, exact: true }).click();
    const board = page.getByRole("dialog", { name: text.board });
    const mine = board.getByRole("region", { name: text.myStars });
    await expect(mine.getByRole("article")).toContainText(
      "Thầy ơi bài 3 phần b làm thế nào ạ?",
    );
    await expect(mine).not.toContainText("Chỉ lưu trên thiết bị này");
    await expect(mine).not.toContainText(/this device/i);
    await board.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      ),
    );
    await expectInsideViewport(page, board);
    await expectNoAxeViolations(page, `my stars ${variant.name}`);
    await mine.getByRole("button", { name: text.unstar, exact: true }).click();
    await expect(mine).toContainText(text.noStars);
    await expect
      .poll(() => sent.marks?.at(-1))
      .toEqual({ message_ids: [syncHistory[0]?.id], starred: false });
    await page.keyboard.press("Escape");
    await expect(board).toBeHidden();
    await expect(question.locator(".conversation-message__star")).toHaveCount(
      0,
    );

    // Delete for me, then Undo: the original comes back in place.
    const hideOriginal = async () => {
      const actions = await openMenu(original);
      await actions.getByRole("menuitem", { name: text.deleteForMe }).click();
      await expect(original).toHaveCount(0);
    };
    await hideOriginal();
    const undo = page.getByRole("button", { name: text.undo, exact: true });
    await expect(undo).toBeFocused();
    await expect
      .poll(() => sent.marks?.at(-1))
      .toEqual({ hidden: true, message_ids: [syncHistory[1]?.id] });
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `undo bar ${variant.name}`);
    await undo.click();
    await expect(original).toBeVisible();
    await expect(
      reply.getByRole("button", { name: text.quoteOpen }),
    ).toBeVisible();
    await expect
      .poll(() => sent.marks?.at(-1))
      .toEqual({ hidden: false, message_ids: [syncHistory[1]?.id] });

    // Delete it again: the reply's quote shows only that it was deleted for
    // this viewer, now and after a reload (server projection).
    await hideOriginal();
    const quote = reply.locator(".conversation-message__quote");
    await expect(quote).toContainText(text.hiddenQuote);
    await expect(
      reply.getByRole("button", { name: text.quoteOpen }),
    ).toHaveCount(0);
    await expect(page.getByText("Cô gửi gợi ý bài 3 ở đây")).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("textbox", { name: text.composer }),
    ).toBeVisible();
    await expect(reply.locator(".conversation-message__quote")).toContainText(
      text.hiddenQuote,
    );
    await expect(original).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        Object.keys(localStorage).filter((key) =>
          key.startsWith("tutorhub:chat-thread-state:"),
        ),
      ),
    ).toEqual([]);
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `hidden reply quote ${variant.name}`);

    expect(errors).toEqual([]);
    await context.close();
  });
}

// ---- MSG-SYNC-05B (ADR-0048 v2 §6): Slice 5 — forward, recreate, ❤️, pins ---

const slice5History = [
  message(1, {
    author: { user_id: teacherID, display_name: "Cô Mai" },
    content: "Cô gửi đề cương ôn tập chương 2",
  }),
  message(2, { content: "Em cảm ơn cô ạ" }),
  message(3, { content: "Bài 3 em chưa hiểu phần b" }),
  message(4, {
    content: "::: poll single\nHọc bù thứ mấy?\n- Thứ Bảy\n- Chủ Nhật\n:::",
  }),
];

const slice5Class = {
  ...classConversation,
  allow_member_pins: false,
  viewer_access: {
    ...classConversation.viewer_access,
    can_manage_pin_settings: true,
    can_moderate_messages: true,
  },
};

const slice5Copy = {
  vi: {
    heart: "Xem cảm xúc mới trên 1 tin nhắn của bạn",
    reactionLine: "Trần Minh Anh đã thả cảm xúc Haha vào tin nhắn của bạn",
    board: "Bảng tin",
    memberPins: "Cho phép học sinh ghim tin nhắn",
    more: "Thêm",
    recreate: "Tạo lại bình chọn",
    question: "Chủ đề bình chọn",
    create: "Tạo bình chọn",
    selectMany: "Chọn nhiều tin nhắn",
    bar: "Thao tác với tin nhắn đã chọn",
    forward: "Chuyển tiếp",
    batch: "Chuyển tiếp 2 tin nhắn",
    skipped: "Đã bỏ qua 1 tin không chuyển tiếp được",
    note: "Lời nhắn kèm theo",
    noteText: "Cả lớp xem lại giúp bạn nhé",
    sendTo: "Gửi tới Trần Minh Anh",
    sentTo: "Đã gửi tới Trần Minh Anh",
    done: "Xong",
  },
  en: {
    heart: "See new reactions on 1 of your messages",
    reactionLine: "Trần Minh Anh reacted Haha to your message",
    board: "Board",
    memberPins: "Allow students to pin messages",
    more: "More",
    recreate: "Recreate poll",
    question: "Poll question",
    create: "Create poll",
    selectMany: "Select messages",
    bar: "Selected message actions",
    forward: "Forward",
    batch: "Forward 2 messages",
    skipped: "Skipped 1 messages that can't be forwarded",
    note: "Accompanying note",
    noteText: "Please help them with part b",
    sendTo: "Send to Trần Minh Anh",
    sentTo: "Sent to Trần Minh Anh",
    done: "Done",
  },
} as const;

const slice5Variants = [
  {
    name: "1440-light-vi",
    width: 1440,
    height: 900,
    theme: "light",
    language: "vi",
  },
  {
    name: "375-dark-en",
    width: 375,
    height: 812,
    theme: "dark",
    language: "en",
  },
] as const;

for (const variant of slice5Variants) {
  test(`Slice 5: Zalo reaction line, student-pin switch, recreate poll and multi-forward (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: variant.width, height: variant.height },
      colorScheme: variant.theme,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent: Sent = { ...emptySent(), echo: [], settings: [] };
    const text = slice5Copy[variant.language];
    const ownID = String(slice5History[0]?.id);
    await openComposer(page, sent, {
      conversation: slice5Class,
      history: slice5History,
      language: variant.language,
      listRow: true,
      liveConversation: true,
      startHidden: true,
      theme: variant.theme,
      // MSG-SYNC-05C: a reaction other than love, with its reactor.
      unseen: {
        actor: { display_name: "Trần Minh Anh", user_id: studentID },
        count: 1,
        key: "haha",
        messageID: ownID,
      },
    });
    const byID = (id: unknown) =>
      page.locator(`li.conversation-message[data-message-id="${String(id)}"]`);
    const openMenu = async (row: Locator) => {
      await row.scrollIntoViewIfNeeded();
      await row.hover();
      await row.getByRole("button", { name: text.more, exact: true }).click();
      return page.getByRole("menu");
    };

    // MSG-SYNC-05C (Zalo): while the tab is in the background the list row
    // carries a third line "<emoji> <name>" — here 🤣 Trần Minh Anh.
    const row = page.getByRole("link", { name: new RegExp(text.reactionLine) });
    const line = row.locator(".conversation-list__reaction-line");
    await expect(line).toBeVisible();
    await expect(line).toHaveAttribute("data-reaction", "haha");
    // What is drawn: the emoji and the name (the full sentence is for
    // screen readers only).
    await expect(line.locator(".conversation-reaction-emoji")).toHaveText("🤣");
    await expect(line.locator(".conversation-list__reaction-name")).toHaveText(
      "Trần Minh Anh",
    );
    await expect(line.locator("svg")).toHaveCount(0);
    await expect(line.locator(".conversation-reaction-emoji")).toHaveCSS(
      "font-family",
      /TutorHub Noto Emoji/,
    );
    // One line, cut with "…", never wider than the row.
    expect(
      await line
        .locator(".conversation-list__reaction-name")
        .evaluate(
          (element) =>
            element.scrollWidth <= element.clientWidth + 1 ||
            getComputedStyle(element).textOverflow === "ellipsis",
        ),
    ).toBe(true);
    await expectInsideViewport(page, line);
    await noHorizontalScroll(page);
    expect(sent.reactionReads ?? 0).toBe(0);
    await expectNoAxeViolations(page, `unseen reaction line ${variant.name}`);
    await evidence(page, `msg-sync-05c-reaction-line-${variant.name}`);

    // Opening the conversation on a visible tab reads it: acknowledged once
    // on every device, the line disappears, and no pill is left behind.
    await page.evaluate(() =>
      (
        window as unknown as { __tutorhubShowTab: () => void }
      ).__tutorhubShowTab(),
    );
    await expect.poll(() => sent.reactionReads ?? 0).toBe(1);
    await expect(line).toHaveCount(0);
    await expect(page.getByRole("button", { name: text.heart })).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(sent.reactionReads).toBe(1);
    await expectNoAxeViolations(page, `reactions read ${variant.name}`);

    // Board: the class moderator lets students pin; the PUT result flows
    // back through the detail cache.
    await page.getByRole("button", { name: text.board, exact: true }).click();
    const board = page.getByRole("dialog", { name: text.board });
    await board.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      ),
    );
    const memberPins = board.getByRole("switch", { name: text.memberPins });
    await expect(memberPins).not.toBeChecked();
    await expectInsideViewport(page, board);
    await expectNoAxeViolations(page, `board pin switch ${variant.name}`);
    await memberPins.click();
    await expect
      .poll(() => sent.settings)
      .toEqual([{ allow_member_pins: true }]);
    await expect(memberPins).toBeChecked();
    await expect(memberPins).not.toHaveAttribute("aria-disabled", "true");
    await evidence(page, `msg-sync-05b-board-${variant.name}`, board);
    await page.keyboard.press("Escape");
    await expect(board).toBeHidden();

    // Recreate poll: the historical poll fills a fresh Create poll form.
    const pollRow = byID(slice5History[3]?.id);
    const pollMenu = await openMenu(pollRow);
    await pollMenu.getByRole("menuitem", { name: text.recreate }).click();
    const recreate = page.getByRole("dialog", { name: text.recreate });
    await expect(recreate).toBeVisible();
    await expect(
      recreate.getByRole("textbox", { name: text.question }),
    ).toHaveValue("Học bù thứ mấy?");
    await expectInsideViewport(page, recreate);
    await expectNoAxeViolations(page, `recreate poll ${variant.name}`);
    await recreate.getByRole("button", { name: text.create }).click();
    await expect(recreate).toBeHidden();
    await expect.poll(() => sent.messages.length).toBe(1);
    expect(sent.messages[0]?.embed).toEqual({
      allow_member_options: false,
      allow_multiple: false,
      hide_results_until_voted: false,
      kind: "poll",
      options: ["Thứ Bảy", "Chủ Nhật"],
      pin_on_create: false,
      question: "Học bù thứ mấy?",
      voter_visibility: "public",
    });

    // Multi-forward: two messages oldest first plus a note; the poll is
    // skipped with a notice; Done leaves selection mode.
    const third = byID(slice5History[2]?.id);
    const thirdMenu = await openMenu(third);
    await thirdMenu.getByRole("menuitem", { name: text.selectMany }).click();
    const bar = page.getByRole("group", { name: text.bar });
    await expect(bar).toBeVisible();
    await byID(slice5History[1]?.id).getByRole("checkbox").check();
    await pollRow.getByRole("checkbox").check();
    await expect(bar).toContainText("3");
    await noHorizontalScroll(page);
    await expectNoAxeViolations(page, `selection bar ${variant.name}`);
    await bar.getByRole("button", { name: text.forward, exact: true }).click();
    const forward = page.getByRole("dialog", { name: text.forward });
    await expect(forward).toBeVisible();
    await expect(forward).toContainText(text.batch);
    await expect(forward).toContainText(text.skipped);
    await forward.getByRole("textbox", { name: text.note }).fill(text.noteText);
    await expect(
      forward.getByRole("button", { name: text.sendTo }),
    ).toBeVisible();
    await forward.evaluate((element) =>
      Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      ),
    );
    await expectInsideViewport(page, forward);
    await expectNoAxeViolations(page, `multi forward ${variant.name}`);
    await evidence(page, `msg-sync-05b-forward-${variant.name}`, forward);
    await forward.getByRole("button", { name: text.sendTo }).click();
    await expect(
      forward.getByRole("button", { name: text.sentTo }),
    ).toBeVisible();
    expect(sent.messages.slice(1).map((body) => body.content)).toEqual([
      "Em cảm ơn cô ạ",
      "Bài 3 em chưa hiểu phần b",
      text.noteText,
    ]);
    await forward.getByRole("button", { name: text.done, exact: true }).click();
    await expect(forward).toBeHidden();
    await expect(bar).toBeHidden();
    await noHorizontalScroll(page);

    expect(errors).toEqual([]);
    await context.close();
  });
}

/* ---------- MSG-TEAMS-CODE-ZALO-MENU-01 ---------- */

const teamsCodeVariants = [
  { name: "1280-light-vi", theme: "light" },
  { name: "1280-dark-vi", theme: "dark" },
] as const;

const teamsCode = [
  "def chao(ten):",
  '    return f"Xin chào {ten}"',
  "\t# tab giữ nguyên",
].join("\n");

/* MSG-LAVIE-UI-SYNC-01: Lavie's white code card (LAVIE-CODE-WHITE-01) is the
   one chat-format card everywhere, with its #1e232d dark twin. */
const codeCardSurface = {
  dark: "rgb(30, 35, 45)",
  light: "rgb(255, 255, 255)",
} as const;

async function expectWhiteCodeCard(card: Locator, theme: "light" | "dark") {
  const surface = await card.evaluate((figure) => {
    const style = (selector: string) => {
      const element = figure.querySelector(selector);
      return element ? getComputedStyle(element) : null;
    };
    return {
      card: getComputedStyle(figure).backgroundColor,
      header: style(".chat-code__header")?.backgroundColor,
      headerDivider: style(".chat-code__header")?.borderBottomWidth,
      gutter: style(".chat-code__gutter")?.backgroundColor,
    };
  });
  expect(surface).toEqual({
    card: codeCardSurface[theme],
    header: codeCardSurface[theme],
    headerDivider: "0px",
    gutter: codeCardSurface[theme],
  });
}

/** The message bubble around a code card, and the card's own margin. */
function codeBubble(card: Locator) {
  return card.evaluate((figure) => {
    const bubble = figure.closest(".conversation-message__bubble");
    const style = bubble ? getComputedStyle(bubble) : null;
    return {
      background: style?.backgroundColor,
      cardMargin: getComputedStyle(figure).margin,
      padding: style?.padding,
    };
  });
}

const transparentCodeBubble = {
  background: "rgba(0, 0, 0, 0)",
  cardMargin: "0px",
  padding: "0px",
};

for (const variant of teamsCodeVariants) {
  test(`Teams code block: compose, pick a language and read it in the thread (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      colorScheme: variant.theme,
      viewport: { width: 1280, height: 860 },
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin,
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const sent: Sent = { ...emptySent(), echo: [] };
    await openComposer(page, sent, { theme: variant.theme });

    await page.getByRole("button", { name: "Định dạng văn bản" }).click();
    const codeButton = page.getByRole("button", {
      name: "Khối mã",
      exact: true,
    });
    await expect(codeButton).toHaveAttribute(
      "aria-keyshortcuts",
      "Control+Shift+B",
    );
    await codeButton.click();
    const plain = page.getByRole("textbox", { name: "Mã Plain Text" });
    await expect(plain).toBeFocused();
    await expect(codeButton).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "In đậm", exact: true }),
    ).toBeDisabled();

    // Teams' language picker: Plain Text + 25 languages.
    await page.getByRole("button", { name: "Ngôn ngữ mã: Plain Text" }).click();
    const languages = page.getByRole("menuitemradio");
    await expect(languages).toHaveCount(26);
    await expect(languages.first()).toHaveText("Plain Text");
    await page.getByRole("menuitemradio", { name: "Python" }).click();
    const python = page.getByRole("textbox", { name: "Mã Python" });
    await expect(python).toBeFocused();

    // Enter is a new code line (never a send); indentation is kept.
    const lines = teamsCode.split("\n");
    for (const [index, line] of lines.entries()) {
      if (index > 0) await page.keyboard.press("Enter");
      await page.keyboard.insertText(line);
    }
    expect(sent.messages).toEqual([]);
    await expect
      .poll(() =>
        page
          .locator(".chat-rich-code__gutter")
          .evaluate((gutter) => gutter.textContent),
      )
      .toBe("1\n2\n3");
    // MSG-LAVIE-UI-SYNC-01: the composer card is the same white card too.
    expect(
      await page.locator(".chat-rich-code").evaluate((card) => {
        const header = card.querySelector(".chat-rich-code__header");
        return {
          card: getComputedStyle(card).backgroundColor,
          header: header ? getComputedStyle(header).backgroundColor : null,
          headerDivider: header
            ? getComputedStyle(header).borderBottomWidth
            : null,
        };
      }),
    ).toEqual({
      card: codeCardSurface[variant.theme],
      header: codeCardSurface[variant.theme],
      headerDivider: "0px",
    });
    await expectNoAxeViolations(page, `code block composer ${variant.name}`);
    await evidence(
      page,
      `teams-code-composer-${variant.name}`,
      page.locator(".chat-rich"),
    );

    await page.keyboard.press("Control+Enter");
    await expect.poll(() => sent.messages.length).toBe(1);
    expect(sent.messages[0]?.content).toBe("```python\n" + teamsCode + "\n```");

    const card = page.getByRole("figure", { name: "Khối mã Python, 3 dòng" });
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    await expect(
      card.locator(".chat-code__language > span[aria-hidden]"),
    ).toHaveText("Python");
    expect(
      await card
        .locator(".chat-code__gutter")
        .evaluate((gutter) => gutter.textContent),
    ).toBe("1\n2\n3");
    expect(
      await card.locator("pre code").evaluate((code) => code.textContent),
    ).toBe(teamsCode);
    // Colours arrive from the lazy tokenizer chunk as React spans.
    await expect(
      card.locator('.chat-code__token[data-token="keyword"]').first(),
    ).toBeVisible();
    // MSG-LAVIE-UI-SYNC-01: white card, no header divider, and a message that
    // is only code drops its bubble (even the viewer's own blue one).
    await expectWhiteCodeCard(card, variant.theme);
    expect(await codeBubble(card)).toEqual(transparentCodeBubble);
    await card.getByRole("button", { name: "Sao chép" }).click();
    await expect(
      card.getByRole("button", { name: "Đã sao chép" }),
    ).toBeVisible();
    // Windows clipboards hand text back with CRLF line breaks.
    expect(
      (await page.evaluate(() => navigator.clipboard.readText())).replace(
        /\r\n/g,
        "\n",
      ),
    ).toBe(teamsCode);
    await expectNoAxeViolations(page, `code card ${variant.name}`);
    await evidence(page, `teams-code-card-${variant.name}`, card);

    // Narrow phones: the card scrolls sideways inside the bubble.
    await page.setViewportSize({ width: 375, height: 812 });
    await card.scrollIntoViewIfNeeded();
    await noHorizontalScroll(page);
    await expectInsideViewport(page, card);
    await expectNoAxeViolations(page, `code card 375 ${variant.name}`);
    expect(errors).toEqual([]);
    await context.close();
  });
}

interface ZaloListFixture {
  items: Record<string, unknown>[];
  reads: { path: string; body: unknown }[];
}

const zaloClassID = randomUUID();
const zaloDirectID = randomUUID();
const zaloGroupID = randomUUID();

function zaloListItems(): Record<string, unknown>[] {
  const lastMessage = (sequence: number, excerpt: string) => ({
    author: { user_id: studentID, display_name: "Trần Minh Anh" },
    created_at: now,
    excerpt,
    kind: "text",
    message_id: randomUUID(),
    sequence,
    state: "active",
  });
  return [
    {
      ...classConversation,
      id: zaloClassID,
      last_message: lastMessage(12, "Cô ơi bài 3 làm sao ạ?"),
      unread_count: 2,
      unread_count_capped: false,
    },
    {
      ...classConversation,
      id: zaloDirectID,
      kind: "direct",
      class_id: undefined,
      title: "Trần Minh Anh",
      participants: [
        { user_id: teacherID, display_name: "Cô Mai" },
        { user_id: studentID, display_name: "Trần Minh Anh" },
      ],
      last_message: lastMessage(4, "Em cảm ơn cô"),
    },
    {
      ...classConversation,
      id: zaloGroupID,
      class_id: randomUUID(),
      title: "Nhóm ôn thi Hóa",
      last_message: lastMessage(30, "Mai kiểm tra 15 phút"),
    },
  ];
}

/** The real ConversationsPage against a fixture Core API (static session). */
async function openConversationList(
  page: Page,
  fixture: ZaloListFixture,
  theme: "light" | "dark",
) {
  await page.routeWebSocket("ws://127.0.0.1:5173/**", () => {});
  await page.route("**/api/v1/**", async (route: Route) => {
    const request = route.request();
    const apiPath =
      new URL(request.url()).pathname.split("/api/v1/").pop() ?? "";
    const method = request.method();
    const json = (data: unknown, status = 200) =>
      route.fulfill({
        json: data,
        status,
        headers: { "cache-control": "no-store" },
      });
    if (apiPath === "auth/csrf") return json({ csrf_token: "fixture" });
    if (method !== "GET" && request.headers()["x-csrf-token"] !== "fixture") {
      return json({ code: "csrf" }, 403);
    }
    if (apiPath.endsWith("/capabilities")) {
      const available = { available: true, reason: "available" };
      return json({
        tenant_id: tenantID,
        version: 0,
        can_manage_overrides: false,
        features: {
          conversations: { configured_enabled: true, enabled: true },
        },
        operations: { create_conversation: available },
        quotas: {},
      });
    }
    if (apiPath === "conversations" && method === "GET") {
      return json({ items: fixture.items });
    }
    const read = /^conversations\/([^/]+)\/(read|reactions\/read)$/.exec(
      apiPath,
    );
    if (read && method === "POST") {
      fixture.reads.push({ body: request.postDataJSON(), path: apiPath });
      fixture.items = fixture.items.map((item) =>
        item.id === read[1] && read[2] === "read"
          ? { ...item, unread_count: 0, unread_count_capped: false }
          : item,
      );
      return read[2] === "read"
        ? json({
            last_read_message_id: randomUUID(),
            last_read_sequence: 12,
            updated_at: new Date().toISOString(),
          })
        : json({ seen_at: new Date().toISOString(), unseen_reaction_count: 0 });
    }
    const detail = fixture.items.find(
      (item) => apiPath === `conversations/${String(item.id)}`,
    );
    if (detail) return json(detail);
    if (/^conversations\/[^/]+\/messages$/.test(apiPath)) {
      return json({
        items: [],
        read_state: null,
        unread_count: 0,
        unread_count_capped: false,
      });
    }
    if (method === "GET") return json({ items: [] });
    return json({ code: "not_found" }, 404);
  });
  const listEntry = "/__msg-teams-code-zalo-menu-01";
  await page.route("**" + listEntry, async (route) => {
    const source = await (
      await page.request.get(origin + "/src/pages/ConversationsPage.tsx")
    ).text();
    const dep = (suffix: string) => {
      for (const match of source.matchAll(/from\s+"([^"]+)"/g)) {
        const url = match[1] ?? "";
        if (url.split("?")[0]?.endsWith("/" + suffix)) {
          return JSON.stringify(url);
        }
      }
      throw new Error("Vite list dependency is missing: " + suffix);
    };
    const data = JSON.stringify({
      session: {
        user: {
          id: teacherID,
          email: "co.mai@example.test",
          display_name: "Cô Mai",
          locale: "vi",
          timezone: "Asia/Ho_Chi_Minh",
        },
        active_tenant: {
          id: tenantID,
          slug: "tutorhub-e2e",
          name: "TutorHub E2E",
          role: "teacher",
          is_active: true,
          status: "active",
          version: 1,
        },
        memberships: [],
        permissions: ["tenant.view"],
      },
      theme,
    });
    const bootstrap = [
      'import Refresh from "/@react-refresh"; Refresh.injectIntoGlobalHook(window); window.$RefreshReg$ = () => {}; window.$RefreshSig$ = () => t => t; window.__vite_plugin_react_preamble_installed__ = true;',
      "const React=(await import(" + dep("react.js") + ")).default;",
      "const router=await import(" + dep("react-router.js") + ");",
      "const query=await import(" + dep("@tanstack_react-query.js") + ");",
      "const {I18nProvider}=await import(" + dep("i18n.tsx") + ");",
      "const {SessionProvider}=await import(" + dep("session.tsx") + ");",
      'const {ConversationsPage}=await import("/src/pages/ConversationsPage.tsx");',
      'const {createRoot}=(await import("/@id/react-dom/client")).default;',
      'await Promise.all([import("/src/styles.css"),import("/@id/@tutorhub/design-tokens/tokens.css"),import("/@id/@tutorhub/ui/styles.css")]);',
      "const data=" + data + "; const h=React.createElement;",
      'document.documentElement.lang="vi"; if(data.theme==="dark"){document.documentElement.dataset.theme="dark";}',
      'const routes=h(router.Routes,null,h(router.Route,{path:"/app/messages",element:h(ConversationsPage)}),h(router.Route,{path:"/app/messages/:conversationId",element:h(ConversationsPage)}));',
      'createRoot(document.getElementById("root")).render(h(query.QueryClientProvider,{client:new query.QueryClient({defaultOptions:{queries:{retry:false}}})},h(I18nProvider,{initialLanguage:"vi"},h(SessionProvider,{mode:{kind:"static",currentUser:data.session}},h(router.MemoryRouter,{initialEntries:["/app/messages"]},h("main",{style:{display:"flex",height:"100dvh"}},routes))))));',
    ].join("\n");
    await route.fulfill({
      contentType: "text/html",
      body:
        '<!doctype html><html lang="vi"><head><title>Tin nhắn</title><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div id="root"></div><script type="module">' +
        bootstrap +
        "</script></body></html>",
    });
  });
  await page.goto(origin + listEntry);
  await expect(page.getByRole("link", { name: /^Lớp Toán 9A/ })).toBeVisible();
}

async function openRowMenu(page: Page, title: string) {
  // CSS, not roles: an open modal menu aria-hides the rest of the page.
  const row = page.locator(".conversation-list__item", {
    has: page.locator(`button[aria-label="Tùy chọn cho ${title}"]`),
  });
  await row.hover();
  const trigger = page.getByRole("button", { name: `Tùy chọn cho ${title}` });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const menu = page.locator('[role="menu"].conversation-row-menu').first();
  await expect(menu).toBeVisible();
  return { menu, row, trigger };
}

for (const variant of teamsCodeVariants) {
  test(`Zalo conversation '…' menu: pin, read/unread, mute flyout and delete (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      colorScheme: variant.theme,
      viewport: { width: 1280, height: 860 },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const fixture: ZaloListFixture = { items: zaloListItems(), reads: [] };
    await openConversationList(page, fixture, variant.theme);

    // The "…" square takes the time's place; the row link never opens.
    const first = await openRowMenu(page, "Trần Minh Anh");
    await expect(first.menu.getByRole("menuitem")).toHaveText([
      "Ghim hội thoại",
      "Đánh dấu chưa đọc",
      "Tắt thông báo",
      "Xóa cuộc trò chuyện",
    ]);
    expect(page.url()).toContain("/__msg-teams-code-zalo-menu-01");
    await expectNoAxeViolations(page, `row menu ${variant.name}`);
    await evidence(page, `zalo-row-menu-${variant.name}`);
    await first.menu.getByRole("menuitem", { name: "Ghim hội thoại" }).click();
    await expect(page.getByRole("button", { name: /^Đã ghim/ })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Tùy chọn cho Trần Minh Anh" }),
    ).toBeFocused();

    // Mark read without opening (server read marker, badge clears at once).
    const unreadRow = await openRowMenu(page, "Lớp Toán 9A");
    await expect(
      unreadRow.row.locator(".conversation-list__unread"),
    ).toHaveText(/2/);
    await unreadRow.menu
      .getByRole("menuitem", { name: "Đánh dấu đã đọc" })
      .click();
    await expect(
      unreadRow.row.locator(".conversation-list__unread"),
    ).toHaveCount(0);
    await expect.poll(() => fixture.reads.length).toBe(1);
    expect(fixture.reads[0]?.path).toBe(`conversations/${zaloClassID}/read`);

    // Mark unread (viewer-local dot, counted by the Unread tab).
    const readRow = await openRowMenu(page, "Lớp Toán 9A");
    await readRow.menu
      .getByRole("menuitem", { name: "Đánh dấu chưa đọc" })
      .click();
    await expect(
      readRow.row.locator(".conversation-list__unread--dot"),
    ).toHaveCount(1);
    await expect(
      page
        .getByRole("group", { name: "Lọc cuộc trò chuyện" })
        .getByRole("button", { name: /Chưa đọc/ }),
    ).toContainText("1");

    // Mute flyout floats to the right, outside the list column (portal).
    const mute = await openRowMenu(page, "Nhóm ôn thi Hóa");
    await mute.menu.getByRole("menuitem", { name: "Tắt thông báo" }).hover();
    const flyout = page.locator('[role="menu"].conversation-row-menu--sub');
    await expect(flyout.getByRole("menuitem")).toHaveText([
      "Trong 1 giờ",
      "Trong 4 giờ",
      "Cho đến 8:00 AM",
      "Cho đến khi được mở lại",
    ]);
    const parentBox = await mute.menu.boundingBox();
    const flyoutBox = await flyout.boundingBox();
    const columnBox = await page
      .locator(".conversation-list-panel")
      .boundingBox();
    expect(parentBox && flyoutBox && columnBox).toBeTruthy();
    if (parentBox && flyoutBox && columnBox) {
      expect(flyoutBox.x).toBeGreaterThanOrEqual(
        parentBox.x + parentBox.width - 2,
      );
      expect(flyoutBox.x + flyoutBox.width).toBeGreaterThan(
        columnBox.x + columnBox.width,
      );
    }
    await expectNoAxeViolations(page, `mute flyout ${variant.name}`);
    await evidence(page, `zalo-mute-flyout-${variant.name}`);
    await flyout.getByRole("menuitem", { name: "Trong 1 giờ" }).click();
    await expect(mute.row).toHaveAttribute("data-muted", "true");
    // The bell shows once the row is no longer hovered or focused (the "…"
    // square takes that corner while it is).
    await page.mouse.move(1100, 700);
    await page.getByRole("link", { name: /^Trần Minh Anh/ }).focus();
    await expect(
      mute.row.locator(".conversation-list__status svg"),
    ).toBeVisible();
    const unmute = await openRowMenu(page, "Nhóm ôn thi Hóa");
    await expect(
      unmute.menu.getByRole("menuitem", { name: "Mở lại thông báo" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");

    // Delete for me: a clear confirmation, then the row leaves the list.
    const remove = await openRowMenu(page, "Nhóm ôn thi Hóa");
    await remove.menu
      .getByRole("menuitem", { name: "Xóa cuộc trò chuyện" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Xóa cuộc trò chuyện?" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("ở phía bạn");
    await expectNoAxeViolations(page, `delete dialog ${variant.name}`);
    await evidence(page, `zalo-delete-dialog-${variant.name}`);
    await dialog.getByRole("button", { name: "Xóa", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("link", { name: /^Nhóm ôn thi Hóa/ }),
    ).toHaveCount(0);
    const stored = await page.evaluate(
      (key) => localStorage.getItem(key),
      `tutorhub.conversation-prefs:${tenantID}:${teacherID}`,
    );
    const parsed = JSON.parse(stored ?? "{}") as {
      deleted?: Record<string, { lastSequence: number }>;
    };
    expect(parsed.deleted?.[zaloGroupID]?.lastSequence).toBe(30);
    // Only IDs, numbers and timestamps: no message text is ever stored.
    expect(stored).not.toContain("kiểm tra");
    await expectNoAxeViolations(page, `list after delete ${variant.name}`);
    expect(errors).toEqual([]);
    await context.close();
  });
}

/* ---------- MSG-LAVIE-UI-SYNC-01 ---------- */

const lavieSyncCode = ["def chao(ten):", '    return f"Xin chào {ten}"'].join(
  "\n",
);

const lavieSyncHistory = [
  message(1, { content: "Cô ơi em gửi đoạn mã bài 3 ạ" }),
  message(2, {
    content: "```python\n" + lavieSyncCode + "\n```",
    reactions: { counts: { love: 2 }, mine: { counts: {} }, total: 2 },
  }),
  message(3, {
    author: { user_id: teacherID, display_name: "Cô Mai" },
    content:
      "Em sửa dòng 2 như sau nhé:\n```python\n" + lavieSyncCode + "\n```",
  }),
  message(4, {
    author: { user_id: teacherID, display_name: "Cô Mai" },
    content: '```python\nprint(chao("Minh Anh"))\n```',
  }),
];

for (const variant of teamsCodeVariants) {
  test(`MSG-LAVIE-UI-SYNC-01: code cards use Lavie's white card, bubble only around text (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      colorScheme: variant.theme,
      // 2x pixels for legible evidence crops; layout is unchanged.
      deviceScaleFactor: 2,
      viewport: { width: 1280, height: 860 },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await openComposer(page, emptySent(), {
      history: lavieSyncHistory,
      theme: variant.theme,
    });

    const cards = page.locator("figure.chat-code");
    await expect(cards).toHaveCount(3);
    const studentCode = cards.nth(0);
    const mixedCode = cards.nth(1);
    const ownCode = cards.nth(2);
    for (const card of [studentCode, mixedCode, ownCode]) {
      await expectWhiteCodeCard(card, variant.theme);
    }
    // Only code (either side): the card sits on the thread, no bubble.
    expect(await codeBubble(studentCode)).toEqual(transparentCodeBubble);
    expect(await codeBubble(ownCode)).toEqual(transparentCodeBubble);
    // Text with the code keeps the bubble around both.
    const mixed = await codeBubble(mixedCode);
    expect(mixed.padding).toBe("8px 12px");
    expect(mixed.background).not.toBe(transparentCodeBubble.background);
    await expect(
      mixedCode.locator("xpath=ancestor::*[contains(@class, 'chat-fmt')][1]"),
    ).toContainText("Em sửa dòng 2 như sau nhé:");

    // The reactions badge still hangs on the card's bottom-right corner and
    // the hover actions stay beside it, never over it.
    await studentCode.hover();
    // `has` re-runs its locator inside each row, so pick the first code row.
    const studentRow = page
      .locator(".conversation-message", { has: page.locator(".chat-code") })
      .first();
    await expect(
      studentRow.locator(".conversation-message__actions"),
    ).toHaveCSS("opacity", "1");
    const layout = await studentCode.evaluate((figure) => {
      const box = (element: Element | null | undefined) => {
        const rect = element?.getBoundingClientRect();
        return rect
          ? {
              bottom: rect.bottom,
              left: rect.left,
              right: rect.right,
              top: rect.top,
            }
          : null;
      };
      const row = figure.closest(".conversation-message");
      return {
        actions: box(row?.querySelector(".conversation-message__actions")),
        badge: box(row?.querySelector(".conversation-reaction-summary")),
        card: box(figure),
      };
    });
    expect(layout.card && layout.badge && layout.actions).toBeTruthy();
    if (layout.card && layout.badge && layout.actions) {
      expect(layout.badge.top).toBeLessThan(layout.card.bottom);
      expect(layout.badge.bottom).toBeGreaterThan(layout.card.bottom);
      expect(layout.badge.right).toBeLessThanOrEqual(layout.card.right);
      expect(layout.badge.left).toBeGreaterThan(layout.card.left);
      expect(
        layout.actions.left >= layout.card.right - 1 ||
          layout.actions.right <= layout.card.left + 1,
      ).toBe(true);
    }
    await page.mouse.move(1270, 20);

    await expectNoAxeViolations(page, `white code cards ${variant.name}`);
    await evidence(
      page,
      `msg-lavie-ui-sync-01-messages-code-${variant.name}`,
      page.locator(".conversation-messages__viewport"),
    );
    await evidence(
      page,
      `msg-lavie-ui-sync-01-code-only-${variant.name}`,
      studentCode.locator(
        "xpath=ancestor::*[contains(@class, 'conversation-message__bubble-wrap')][1]",
      ),
    );
    await evidence(
      page,
      `msg-lavie-ui-sync-01-code-with-text-${variant.name}`,
      mixedCode.locator(
        "xpath=ancestor::*[contains(@class, 'conversation-message__bubble')][1]",
      ),
    );
    expect(errors).toEqual([]);
    await context.close();
  });
}

const lavieSyncPreview = "😘 🥰 ❤️ Hẹn gặp ở lớp ạ";

for (const variant of teamsCodeVariants) {
  test(`MSG-LAVIE-UI-SYNC-01: list previews keep emoji and dot-below bottoms (${variant.name})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      colorScheme: variant.theme,
      // 3x pixels: the evidence row is a close-up of the glyph bottoms.
      deviceScaleFactor: 3,
      viewport: { width: 1280, height: 860 },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const items = zaloListItems().map((item) =>
      item.id === zaloDirectID
        ? {
            ...item,
            last_message: {
              ...(item.last_message as Record<string, unknown>),
              author: { user_id: teacherID, display_name: "Cô Mai" },
              excerpt: lavieSyncPreview,
            },
          }
        : item,
    );
    await openConversationList(page, { items, reads: [] }, variant.theme);

    const link = page.getByRole("link", { name: /^Trần Minh Anh/ });
    const preview = link.locator(".conversation-list__preview");
    await expect(preview).toContainText(`Bạn: ${lavieSyncPreview}`);
    await expect(preview).toHaveCSS("font-family", /^"TutorHub Noto Emoji"/);
    await expect(link.locator(".conversation-list__title")).toHaveCSS(
      "font-family",
      /^"TutorHub Noto Emoji"/,
    );
    const fit = await preview.evaluate(async (element) => {
      const style = getComputedStyle(element);
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      await document.fonts.load(font, "😘🥰❤️ạậệộự");
      await document.fonts.ready;
      // A zero-size inline-block sits exactly on the line's baseline.
      const marker = document.createElement("span");
      marker.style.cssText =
        "display:inline-block;width:0;height:0;vertical-align:baseline";
      element.append(marker);
      const baseline =
        marker.getBoundingClientRect().top -
        element.getBoundingClientRect().top;
      marker.remove();
      const canvas = document.createElement("canvas").getContext("2d");
      if (!canvas) throw new Error("2D canvas is unavailable");
      canvas.font = font;
      const descent = Math.max(
        ...["😘", "🥰", "❤️", "ạ", "ậ", "ệ", "ộ", "ự"].map(
          (text) => canvas.measureText(text).actualBoundingBoxDescent,
        ),
      );
      return {
        clientHeight: element.clientHeight,
        emojiFont: document.fonts.check('13px "TutorHub Noto Emoji"', "😘"),
        inkBottom: baseline + descent,
      };
    });
    expect(fit.emojiFont).toBe(true);
    expect(fit.clientHeight).toBeGreaterThanOrEqual(20);
    // The lowest emoji / dot-below ink stays inside the one-line clip.
    expect(fit.inkBottom).toBeLessThanOrEqual(fit.clientHeight);
    // Zalo's row height is unchanged.
    const row = await link.boundingBox();
    expect(row?.height).toBeGreaterThanOrEqual(61.5);
    expect(row?.height).toBeLessThanOrEqual(62.5);

    await expectNoAxeViolations(page, `emoji preview ${variant.name}`);
    await evidence(
      page,
      `msg-lavie-ui-sync-01-list-emoji-${variant.name}`,
      link,
    );
    expect(errors).toEqual([]);
    await context.close();
  });
}
