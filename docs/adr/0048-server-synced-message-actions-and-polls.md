# ADR 0048: Server-synced message lifecycle, Zalo reactions, full polls, shared pins, and personal marks (v2)

- Status: Proposed (awaiting owner sign-off on product decisions D1–D5 in [MSG_SYNC_00_PLATFORM_RESEARCH.md](../MSG_SYNC_00_PLATFORM_RESEARCH.md) §13)
- Date: 2026-11-29
- Scope:
  - `MSG-SYNC-01` (Slice 1, migration `000061`): `reply_to_message_id` (fixing recalled quote leak), 24h author recall + moderator message removal (`deletion_kind`, `can_moderate_messages`), `activity_seq` / `change_seq` delta sync (`GET .../changes`), deep jump `GET .../context`, and server-projected `Conversation.last_message`
  - `MSG-SYNC-02` (Slice 2, migration `000062`): Zalo tap-accumulating `message_reactions` + idempotent delta ledger `message_reaction_mutations`, `authorizeMessageReact` (allowing reactions while chat posting is paused), and paginated who-reacted sheet
  - `MSG-SYNC-03` (Slice 3, migration `000063`): Atomic shared board — full Zalo-style `message_polls`, `message_poll_options`, `message_poll_votes` + `message_pins` (`pin_on_create`, `voter_visibility`, `hide_results_until_voted`, `closes_at`, manual `close`, `ChatBoardPanel` split into shared vs personal)
  - `MSG-SYNC-04` (Slice 4, migration `000064`): Cross-device personal `message_user_marks` (`starred`, `hidden` "Xóa chỉ ở phía tôi")
  - `MSG-SYNC-05` (Slice 5, optional): Multi-message forward, poll recreation, reaction indicator, student-pin class setting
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
  - **Author recall (`deletion_kind = 'recalled'`)** _(Pending D1 confirmation — recommended: `24 hours` for regular members, unlimited for teachers/moderators on their own messages; `409 message_recall_window_expired` after window)_. Never allowed on another user's message in `direct` chat.
  - **Moderator removal (`deletion_kind = 'moderated'`)**: Allowed in `class` (class owner, teacher, TA, org admin/owner) and `room` (existing room moderators) via `DELETE .../messages/{id}`, exposed as `Conversation.viewer_access.can_moderate_messages`. Clears `content = NULL`, tombstones attachments, unpins (`unpin_reason = 'message_recalled'`), closes any attached poll (`close_reason = 'message_recalled'`), bumps `activity_seq` / `change_seq`, and emits content-free audit event `message.moderated.v1`.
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
- **Authorization (`authorizeMessageReact`)**:
  - Requires active read access + conversation not archived/closed + `conversations` feature enabled (`viewer_access.can_react_messages`). Critically, **students can still react when room chat posting (`participant_chat_enabled`) is paused by the teacher** _(Pending D7 confirmation — recommended: Yes, matching Zalo)_.
- **Endpoints & UX**:
  - `POST .../messages/{id}/reactions` (`add` `{ client_mutation_id, operation: "add", reaction_key, taps }` or `clear` `{ client_mutation_id, operation: "clear" }`), batched `300ms` (max `1s` cap) on client with optimistic `0ms` UI update.
  - `GET .../messages/{id}/reactions` pins the viewer's own entry first, followed by descending total count, `last_tapped_at DESC`, `user_id`. Badge orders up to 3 top emojis by descending count, breaking ties in canonical Zalo order (`like, love, haha, wow, sad, angry`).

### 4. Slice 3 (`MSG-SYNC-03`, migration `000063`): Atomic Shared Board — Polls & Pins

- **Dedicated Poll & Pin Tables**:
  - `tutorhub.message_embeds` adds `'poll'` to `message_embeds_kind_valid` (keeping `message_embeds` insert-only).
  - `tutorhub.message_polls` (`UPDATE (state, closed_at, closed_by_user_id, close_reason, updated_at)`), `tutorhub.message_poll_options` (insert-only, `0..9`, accent/case-folded unique `label_key`), `tutorhub.message_poll_votes` (`UPDATE (option_indexes, updated_at)`), and `tutorhub.message_pins` (`UPDATE (state, pinned_by_user_id, pinned_at, unpinned_by_user_id, unpin_reason, updated_at)`, capped at `10` active pins per conversation).
- **Zalo-Parity Poll Features & Classroom Privacy Defaults** _(Pending D2–D8 confirmation)_:
  - Scope: Enabled in `class` (and `room`) conversations; disabled in `1-1` `direct` conversations where `availability_poll` already covers scheduling _(D4)_.
  - `voter_visibility IN ('public', 'moderators', 'anonymous')` (immutable after creation; recommended default in `class`: `'moderators'` so teachers see student choices while peers see only counts _(D2)_).
  - `hide_results_until_voted boolean`: server omits `tally.counts` (`tally.visible = false`) for non-moderator viewers until they vote or the poll closes.
  - `allow_member_options boolean` (default `false` _(D8)_), `closes_at` (`5 minutes .. 30 days`, evaluated at read/write via `clock_timestamp()` without background workers), manual `POST .../poll/close` (poll creator or conversation moderator), and atomic `pin_on_create` inside `SendMessage` when `viewer_access.can_pin_messages` is true _(D5: moderators in `class`/`room`, both peers in `direct`)_.
  - Forwarding a `poll` embed is blocked (`D6`), matching `instant_class`. Historical `::: poll` text messages remain read-only.
- **Restructured `ChatBoardPanel`**:
  - Clearly separates **`Của lớp · Mọi thành viên đều thấy`** (`Tất cả | Tin ghim | Bình chọn`, server-backed via `GET .../pins` and `GET .../polls`) from **`🔒 Của tôi · Chỉ mình bạn thấy`** (`Đã đánh dấu`). Legacy local pins are not auto-uploaded (`D11`, one-time notice).

### 5. Slice 4 (`MSG-SYNC-04`, migration `000064`): Cross-Device Personal Marks (`starred` & `hidden`)

- `tutorhub.message_user_marks` (`UPDATE (starred, starred_at, hidden, hidden_at, updated_at)`) syncs personal bookmarks and "Xóa chỉ ở phía tôi" across the viewer's devices via batch `PUT /api/v1/conversations/{id}/viewer-marks` and `marks_after` delta cursor, without bumping shared `activity_seq`. Hiding a message automatically clears `starred` and excludes the message from that viewer's `Conversation.last_message` preview and search results. Once Slice 4 lands, `chatThreadActionsStore.ts` in `localStorage` is retired completely.

## Open Product Confirmations (Owner Sign-off before Flipping to `Accepted`)

See [MSG_SYNC_00_PLATFORM_RESEARCH.md](../MSG_SYNC_00_PLATFORM_RESEARCH.md) §13 (`D1–D12`). Upon owner confirmation of `D1–D5`, this ADR transitions to `Accepted` and implementation starts at **Slice 1 (`MSG-SYNC-01`)**.
