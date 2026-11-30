# ADR 0048: Server-synced message lifecycle, Zalo reactions, full polls, shared pins, and personal marks (v2)

- Status: Accepted
- Date: 2026-11-29
- Scope:
  - `MSG-SYNC-01` (Slice 1, migration `000061`): `reply_to_message_id` (fixing recalled quote leak), 24h author recall + moderator message removal (`deletion_kind`, `can_moderate_messages`), `activity_seq` / `change_seq` delta sync (`GET .../changes`), deep jump `GET .../context`, and server-projected `Conversation.last_message`
  - `MSG-SYNC-02` (Slice 2, migration `000062`): Zalo tap-accumulating `message_reactions` + idempotent delta ledger `message_reaction_mutations`, `authorizeMessageReact` (allowing reactions while chat posting is paused), and paginated who-reacted sheet
  - `MSG-SYNC-03` (Slice 3, migration `000063`): Atomic shared board — full Zalo-style `message_polls`, `message_poll_options`, `message_poll_votes` + `message_pins` (`pin_on_create`, `voter_visibility`, `hide_results_until_voted`, `closes_at`, manual `close`, `ChatBoardPanel` split into shared vs personal)
  - `MSG-SYNC-04` (Slice 4, migration `000064`): Cross-device personal `message_user_marks` (`starred`, `hidden` "Xóa chỉ ở phía tôi")
  - `MSG-SYNC-05` (Slice 5 — `05A` Backend/Contract + `05B` Web/E2E, migration `000065`): Multi-message forward, poll recreation (`D6`), author unseen-reaction indicator (`D10`), and student-pin class setting (`D5`)
- Extends: ADR-0025 (`P3-07A` / `P4-08`), ADR-0040 (provider data erasure compatibility), ADR-0042, ADR-0046, ADR-0047
- Reference Research: [MSG_SYNC_00_PLATFORM_RESEARCH.md](../MSG_SYNC_00_PLATFORM_RESEARCH.md)

## Context

Initial draft v1 of `ADR-0048` proposed syncing reactions, basic polls, pins, and personal marks over full-replacement `PUT` endpoints and `refetchInterval` page polling. Before implementation, deep platform benchmarking against **Zalo (PC/Mobile)**, **Telegram**, **Messenger**, and **Microsoft Teams / Google Classroom** ([MSG_SYNC_00_PLATFORM_RESEARCH.md](../MSG_SYNC_00_PLATFORM_RESEARCH.md)) identified two live bugs on `main` and eight architectural/UX gaps in v1:

1. **Live privacy bug — Reply quotes leak recalled messages**: `ConversationQuote.ts` copies `> Name: excerpt` directly into the reply's `content`. Unsending the original message clears the original row's `content` but leaves the quoted text exposed forever in replies.
2. **Live moderation bug — Moderator unsend returns `404` and `class` teachers cannot remove abusive messages**: `ConversationMessages.tsx` displays `Thu hồi` when `canModerate`, but `DeleteMessage` rejects non-authors with `ErrNotFound`, and `can_moderate_chat` is only populated on `room` conversations.
3. **Multi-device lost taps under full-replacement `PUT`**: Replacing a viewer's reaction counts via `PUT` overwrites concurrent taps made from a second open device (PC + phone). Zalo's tap-accumulating model requires idempotent **delta** mutations (`add` / `clear`) backed by a `client_mutation_id` ledger.
4. **Insert-only `message_embeds` cannot model poll lifecycle or `SELECT ... FOR UPDATE`**: Real Zalo polls support deadlines (`closes_at`), manual closing (`state = 'closed'`), member-added options (`allow_member_options`), hiding results until voted (`hide_results_until_voted`), and configurable voter visibility (`public | moderators | anonymous`). Furthermore, PostgreSQL requires `UPDATE` privilege on at least one column to acquire `SELECT ... FOR UPDATE` locks, which insert-only `message_embeds` deliberately forbids.
5. **Splitting Polls and Pins across releases creates half-server, half-local state**: Shipping server polls before server pins causes `"Ghim lên đầu trò chuyện"` during poll creation to pin a shared server poll into device-local `localStorage`. Polls and Pins must ship together in one slice (`MSG-SYNC-03`).
6. **Reactions when posting is paused**: On Zalo, members in a post-restricted group can still react with emoji (`authorizeMessageReact` != `authorizeMessageWrite`).
7. **`refetchInterval` on `useInfiniteQuery` refetches all loaded pages**: Blind 4-second refetching scales poorly (`~200 queries/s` for 100 idle students). A two-level watermark (`conversations.activity_seq` + `messages.change_seq`) with `GET .../changes?after_seq=` reduces idle checks to ~3 indexed lookups (`< 100 B` payload).
8. **Missing server `last_message` preview & deep-history jump**: Sidebar previews currently depend on client query cache, and clicking a pinned/quoted message older than loaded pages fails without a `GET .../messages/{id}/context` window endpoint.

## Decision

### 1. Zero-`DELETE` runtime ACL, `FOR UPDATE` locking, and `ADR-0040` compliance

- Every new/altered table preserves TutorHub's conversation runtime boundary: `REVOKE ALL FROM PUBLIC`, `GRANT SELECT, INSERT`, explicit **column-level `GRANT UPDATE`**, and **`0` `DELETE` / `TRUNCATE` / `REFERENCES` / `TRIGGER`** privileges for `tutorhub_runtime`. Every schema change updates the SQL migration (without hardcoded role names), `docs/DATABASE.md`, and `postgres_repository_integration_test.go` in lockstep.
- Because PostgreSQL requires `UPDATE` privilege on at least one column to run `SELECT ... FOR UPDATE`, row serialization locks are acquired only on parent tables with updatable columns (`conversations`, `messages`, `message_polls`, `message_reactions`), never on insert-only tables (`message_embeds`, `message_reaction_mutations`, `message_poll_options`).
- **`ADR-0040` compatibility**: Foreign keys to `(tenant_id, user_id)` reference TutorHub's internal `memberships`/`users` identifiers, which `ADR-0040` §7 explicitly retains during external provider identity erasure (`identities.subject`). Read projections expose `user_id` and `display_name` **only** while both `memberships.status = 'active'` and `users.status = 'active'` (`active_member: false` otherwise).
- **`logsafe`**: Never log `reaction_key`, `taps`, `option_indexes`, `question`, `label`, or hidden/starred message IDs.

### 2. Slice 1 (`MSG-SYNC-01`, migration `000061`): Reply-by-ID, Recall vs. Moderation, Delta Sync, Context Jump, and `last_message`

- **Reply-by-ID (`messages.reply_to_message_id`)**:
  - Immutable after `INSERT` (not included in `GRANT UPDATE` on `messages`), referencing `tutorhub.messages (tenant_id, conversation_id, id)` (`reply_to_message_id <> id`). Domain-separated in `sendRequestFingerprint` (`\x00reply\x00` + 16-byte UUID) when non-null.
  - Projected dynamically at read time as `ActiveMessage.reply_to: MessageReplyReference`:
    - When target is `active` (and not hidden by viewer): `{ message_id, state: "active", author, kind, excerpt (<= 240 runes), attachment_count }`.
    - When target is `deleted`: `{ message_id, state: "recalled" | "moderated" }` with **zero** content/author characters exposed.
  - Historical `> Name: ...` plain-text replies remain read-only compatible in the web parser; new replies stop prepending `> ` text.
- **Author Recall vs. Moderator Removal (`deletion_kind`, `deleted_by_user_id`, `can_moderate_messages`)**:
  - `messages` adds `deletion_kind IN ('recalled', 'moderated')` and `deleted_by_user_id`.
  - **Author recall (`deletion_kind = 'recalled'`, `D1`)**: Regular members may recall their own message within **`24 hours`** of `created_at` (matching Zalo; `409 message_recall_window_expired` after `24h`). Teachers/moderators (`can_moderate_messages == true`) may recall their **own** messages without a time limit. Never allowed on another user's message in `direct` chat.
  - **Moderator removal (`deletion_kind = 'moderated'`, `D5`, `D12`)**: Allowed in `class` (class owner, teacher, TA, org admin/owner) and `room` (existing room moderators) via `DELETE .../messages/{id}`, exposed as `Conversation.viewer_access.can_moderate_messages`. Clears `content = NULL`, tombstones attachments, unpins (`unpin_reason = 'message_recalled'` once Slice 3 lands), closes any attached poll (`close_reason = 'message_recalled'` once Slice 3 lands), and bumps `activity_seq` / `change_seq`. Consistent with the `P4-08` message side-effect boundary (`p408_repository_security_test.go`), message operations never write to `audit_events` or `outbox_events`; durable content-free accountability is recorded directly on the immutable tombstone columns (`deletion_kind`, `deleted_by_user_id`, `deleted_at`) of `tutorhub.messages` (`0` `DELETE` privilege).
- **Two-level watermark delta sync (`conversations.activity_seq`, `messages.change_seq`, `GET .../changes`)**:
  - `conversations.activity_seq` increments by `1` on every shared state change (send, recall/moderate, reaction, poll vote/option/close, pin/unpin) **without** modifying `conversations.updated_at` or `unread_count` for non-message actions.
  - `messages.change_seq` records the `activity_seq` of the message's latest shared change without bumping `messages.version` on reactions/votes/pins (preserving optimistic concurrency for unsend).
  - `GET /api/v1/conversations/{conversation_id}/changes?after_seq=&marks_after=&limit=100` returns changed `Message` items in `(after_seq, activity_seq]`, viewer mark deltas (from Slice 4), `reset_required` (when `after_seq > activity_seq` or `> 500` changes behind), and server-tunable `poll_after_ms`. Adaptive foreground cadence on `/app/messages`: `4s` when active -> `8s` -> `15s` when idle; paused while `document.visibilityState !== "visible"`, immediate single check on `hidden -> visible`.
- **Deep-history context window & `Conversation.last_message`**:
  - `GET /api/v1/conversations/{conversation_id}/messages/{message_id}/context?before=20&after=20` loads a bounded window around a target message so clicking pinned items, reply quotes, or search hits works even across unloaded history, paired with `ChatScrollLatestButton` (`↓`) to return to live tail.
  - `Conversation` projects `last_message` (`{ message_id, sequence, author, state, deletion_kind?, kind, excerpt?, created_at }`) from the server so the conversation sidebar always shows accurate previews even before opening a thread.

### 3. Slice 2 (`MSG-SYNC-02`, migration `000062`): Zalo Tap-Accumulating Reactions & Idempotent Delta Ledger

- **Schema & Runtime ACL**:
  - `tutorhub.message_reactions`: PK `(tenant_id, message_id, user_id, reaction_key)`, `tap_count smallint` (`0..99`), `first_reacted_at`, `last_tapped_at`, `updated_at`. Runtime `UPDATE (tap_count, first_reacted_at, last_tapped_at, updated_at)`. Viewer's `last` reaction is derived deterministically from `max(last_tapped_at)` among rows with `tap_count > 0`. Total taps across all 6 keys per `(user, message)` capped at `99` (clamped, returning `applied_taps`).
  - `tutorhub.message_reaction_mutations`: insert-only idempotency ledger (`0` `UPDATE` columns) keyed by `(tenant_id, actor_user_id, client_mutation_id)` with `operation IN ('add', 'clear')` and 32-byte `request_fingerprint` (pruned >= 7 days by maintenance `SECURITY DEFINER` function `tutorhub.prune_message_reaction_mutations`). Rate limit: `<= 120` mutations/minute/actor (`429` + `Retry-After`).
- **Authorization (`authorizeMessageReact`, `D7`)**:
  - Requires active read access + conversation not archived/closed + `conversations` feature enabled (`viewer_access.can_react_messages`). Critically, **students can still react when room chat posting (`participant_chat_enabled`) is paused by the teacher** (matching Zalo).

### 3b. Locked Product Decisions (`D1–D12` Owner Sign-off — 2026-11-29)

- **`D1` Self-recall window**: `24 hours` for regular members/students (`409 message_recall_window_expired`); unlimited for teachers/moderators recalling their own messages.
- **`D2` Default poll voter visibility**: **`public` by default** (everyone in the conversation can tap `"N người bình chọn ▸"` to see voter names, matching Zalo 100%), with an opt-in `"Ẩn người bình chọn"` (`voter_visibility = 'anonymous'`, immutable after creation) toggle in `⚙️`. (`'moderators'` remains allowed in the DB check constraint for future flexibility, while the UI exposes the clean Zalo toggle).
- **`D3` Who can create polls**: **All active members** who can post in `class` and `room` conversations (`viewer_access.can_create_polls`); teachers/moderators can close any poll in the class/room.
- **`D4` Polls in `1-1` direct chat**: **Disabled** (`can_create_polls = false` in `direct` conversations, matching Zalo; composer hides the Poll button in `direct` threads).
- **`D5` Who can pin messages**: Both participants in `direct`; **only teachers / class owners / TAs / org admins / room moderators** in `class` and `room` (`viewer_access.can_pin_messages`).
- **`D6` Forwarding polls**: **Blocked** (`ChatForwardDialog` rejects `poll` embeds just like `instant_class`).
- **`D7` Paused room chat**: Students **may still react and vote on open polls** while `participant_chat_enabled == false`; archived classes and closed rooms remain strictly read-only.
- **`D8–D12`**: `allow_member_options` defaults to `false`; reaction tap cap stays `99` per `(user, message)`; reactions/votes do not bump `unread_count` or send notifications; legacy `localStorage` pins are not auto-uploaded (one-time notice); moderator removal sets `content = NULL` with `deletion_kind = 'moderated'` + `deleted_by_user_id`.
- **Endpoints & UX**:
  - `POST .../messages/{id}/reactions` (`add` `{ client_mutation_id, operation: "add", reaction_key, taps }` or `clear` `{ client_mutation_id, operation: "clear" }`), batched `300ms` (max `1s` cap) on client with optimistic `0ms` UI update.
  - `GET .../messages/{id}/reactions` pins the viewer's own entry first, followed by descending total count, `last_tapped_at DESC`, `user_id`. Badge orders up to 3 top emojis by descending count, breaking ties in canonical Zalo order (`like, love, haha, wow, sad, angry`).

### 4. Slice 3 (`MSG-SYNC-03`, migration `000063`): Atomic Shared Board — Polls & Pins

- **Dedicated Poll & Pin Tables & Projection**:
  - `tutorhub.message_embeds` adds `'poll'` to `message_embeds_kind_valid` (keeping `message_embeds` insert-only as the immutable card marker). On read, polls project onto `ActiveMessage.poll?: PollEmbed` (separate from the static `MessageEmbed` union) and pins project onto `ActiveMessage.pinned?: MessagePinInfo`.
  - `tutorhub.message_polls` (`UPDATE (state, closed_at, closed_by_user_id, close_reason, updated_at)`), `tutorhub.message_poll_options` (insert-only, `0..9`, accent/case-folded unique `label_key`), `tutorhub.message_poll_votes` (`UPDATE (option_indexes, updated_at)`), and `tutorhub.message_pins` (`UPDATE (state, pinned_by_user_id, pinned_at, unpinned_by_user_id, unpin_reason, updated_at)`, capped at `10` active pins per conversation).
- **Zalo-Parity Poll Features (`D2–D8`)**:
  - Scope: Enabled in `class` and `room` conversations for all members (`D3`); disabled in `1-1` `direct` conversations (`D4`).
  - `voter_visibility IN ('public', 'moderators', 'anonymous')` (immutable after creation; **defaults to `'public'`** matching Zalo, switched to `'anonymous'` when `"Ẩn người bình chọn"` is toggled on in `⚙️`, `D2`).
  - `hide_results_until_voted boolean`: server omits `tally.counts` (`tally.visible = false`) for non-moderator viewers until they vote or the poll closes.
  - `allow_member_options boolean` (default `false`, `D8`), `closes_at` (`5 minutes .. 30 days`, evaluated at read/write via `clock_timestamp()` without background workers), manual `POST .../poll/close` (poll creator or conversation moderator), and atomic `pin_on_create` inside `SendMessage` when `viewer_access.can_pin_messages` is true (`D5`: moderators in `class`/`room`, both peers in `direct`).
  - Forwarding a `poll` embed is blocked (`D6`), matching `instant_class`. Historical `::: poll` text messages remain read-only.
- **Restructured `ChatBoardPanel`**:
  - Clearly separates **`Của lớp · Mọi thành viên đều thấy`** (`Tất cả | Tin ghim | Bình chọn`, server-backed via `GET .../pins` and `GET .../polls`) from **`🔒 Của tôi · Chỉ mình bạn thấy`** (`Đã đánh dấu`). Legacy local pins are not auto-uploaded (`D11`, one-time notice).

### 5. Slice 4 (`MSG-SYNC-04`, migration `000064`): Cross-Device Personal Marks (`starred` & `hidden`)

- `tutorhub.message_user_marks` (`UPDATE (starred, starred_at, hidden, hidden_at, updated_at)`) syncs personal bookmarks and "Xóa chỉ ở phía tôi" across the viewer's devices via batch `PUT /api/v1/conversations/{id}/viewer-marks` and `marks_after` delta cursor, without bumping shared `activity_seq`. Hiding a message automatically clears `starred` and excludes the message from that viewer's `Conversation.last_message` preview and search results. Once Slice 4 lands, `chatThreadActionsStore.ts` in `localStorage` is retired completely.

### 6. Slice 5 (`MSG-SYNC-05A` + `MSG-SYNC-05B`, migration `000065`): Multi-Message Forward, Poll Recreation, Author Unseen-Reaction Indicator, and Student-Pin Class Setting

- **Schema & Zero-`DELETE` Runtime ACL (`000065_class_pins_and_reaction_seen.{up,down}.sql`, `MSG-SYNC-05A`)**:
  - `tutorhub.class_conversation_settings`: PK `(tenant_id, conversation_id)`, `allow_member_pins boolean NOT NULL DEFAULT false`, `updated_by_user_id uuid NOT NULL`, `updated_at timestamptz NOT NULL DEFAULT now()` (mirroring `room_conversation_settings` so `tutorhub.conversations` column-level `UPDATE` stays exact). Runtime ACL: `SELECT, INSERT` + `GRANT UPDATE (allow_member_pins, updated_by_user_id, updated_at)`.
  - `tutorhub.conversation_reaction_reads`: PK `(tenant_id, conversation_id, user_id)`, `seen_at timestamptz NOT NULL`, `updated_at timestamptz NOT NULL` (`seen_at <= updated_at`), keeping `tutorhub.message_receipts` untouched. Runtime ACL: `SELECT, INSERT` + `GRANT UPDATE (seen_at, updated_at)`.
  - Partial indexes `messages_author_active_idx` (`(tenant_id, conversation_id, author_user_id, sequence DESC) WHERE state = 'active'`) and `message_reactions_tapped_idx` (`(tenant_id, conversation_id, message_id, last_tapped_at DESC) WHERE tap_count > 0`) keep per-conversation unseen-reaction probes indexed.
- **Student-Pin Class Setting (`PUT /api/v1/conversations/{conversation_id}/class-settings`, extending `D5`)**:
  - Class moderators (`can_moderate_messages == true` on non-archived `class` conversations, exposed as `viewer_access.can_manage_pin_settings`) may toggle `allow_member_pins`. When `allow_member_pins == true`, all active class posters (`can_post_messages == true`) receive `can_pin_messages = true` for both `PUT .../pin` and `SendMessage` `pin_on_create`, enforced inside `requirePinAuthority`. Surfaced in `ChatBoardPanel`'s shared header (`MSG-SYNC-05B`).
- **Author Unseen-Reaction Indicator (`POST /api/v1/conversations/{conversation_id}/reactions/read`, extending `D10` & `MSG-SYNC-05C` Zalo Polish)**:
  - Counts active, non-hidden messages authored by `viewer_id` that have at least one reaction from `user_id <> viewer_id` with `tap_count > 0` and `last_tapped_at > COALESCE(seen_at, '-infinity')` (capped at `99`), projecting `unseen_reaction_count`, newest `unseen_reaction_message_id`, and (in `MSG-SYNC-05C`, without any new SQL migration) the latest unseen reaction's `unseen_reaction_key` (`like | love | haha | wow | sad | angry`) and reactor `unseen_reaction_actor` (`user_id`, `display_name`) on `Conversation`, `MessagePage`, and non-idle `ConversationChangesPage` without touching `unread_count`, `conversations.updated_at`, or notifications.
  - `POST .../reactions/read` advances `seen_at` monotonically and clears the indicator across the viewer's devices. Per `MSG-SYNC-05C` (owner visual review against Zalo):
    - `ConversationsPage` replaces the hardcoded `Heart` badge with Zalo's exact 3rd-line reaction sub-row beneath the last-message preview (`<Noto Color Emoji of unseen_reaction_key — all 6 reactions> <Reactor Display Name>`, e.g. `🤣 Nguyen Minh Anh`).
    - Opening and reading the conversation while visible (`document.visibilityState === "visible"` and `messages.isSuccess`, mirroring `markNewestRead`) automatically acknowledges unseen reactions so the indicator disappears immediately once the conversation is read (never leaving a stuck heart/reaction icon on screen after clicking in to read; any in-thread jump affordance for off-screen reactions must render the actual Noto Color Emoji of the reaction and clear once read).
- **Zalo Reply-Jump Polish (`MSG-SYNC-05C`)**:
  - Clicking a reply message's quoted block (or non-interactive reply surface per Zalo UX) smoothly scrolls `.conversation-messages__scroller` to the original message and restarts a clear Zalo highlight animation on every click (working on short threads, repeated clicks, text/sticker/poll/embed/attachment originals, deep-history `GET .../context` windows, and best-effort loaded-page matching for pre-`MSG-SYNC-01` `> Author: excerpt` replies, while keeping recalled/moderated/hidden originals strictly non-clickable with zero leaked characters).
- **Multi-Message Forward & Recreate Poll (`MSG-SYNC-05B`, pure Web)**:
  - `ChatMultiSelectBar` and `ChatForwardDialog` support forwarding `1..20` forwardable messages in chronological (`sequence ASC`) order with an optional accompanying note (`<= 500` chars) and per-`(targetConversationID, index)` idempotent `clientMessageID` + staged attachment reuse so retries never duplicate already-sent items; non-forwardable cards (`poll`, `instant_class`) are skipped with an explicit notice.
  - Any poll (`active.poll` or historical `::: poll`) offers `"Tạo lại bình chọn"` when `viewer_access.can_create_polls == true` (`D6` follow-up), opening `ChatPollDialog` pre-filled with the poll's question, options, and settings for a fresh 0-vote poll.

## Consequences

- Slice 1 (`MSG-SYNC-01`) closes both existing privacy/moderation bugs on `main` (recalled quote leak and moderator `404`) while introducing `O(1)` idle delta sync (`GET .../changes`), deep-history jumping (`GET .../context`), and server-projected `last_message` previews.
- Slices 2–5 (`MSG-SYNC-02..05`) deliver full Zalo/Telegram-parity reactions, polls, shared pins, personal marks, multi-message forwarding, poll recreation, unseen-reaction indicators, and configurable class pinning with zero "half-server half-local" transitional state, zero `DELETE` runtime database privileges, and full `ADR-0040` & `P4-08` compliance.
