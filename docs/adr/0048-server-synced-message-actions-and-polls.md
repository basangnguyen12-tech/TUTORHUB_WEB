# ADR 0048: Server-synced message reactions, structured polls, shared pins, and per-viewer message marks

- Status: Accepted
- Date: 2026-11-29
- Scope: `MSG-SYNC-01A` (Zalo tap-accumulating reactions, structured `poll` embeds & votes, visibility-aware live refresh on `/app/messages`, migration `000061`), `MSG-SYNC-01B` (shared conversation pins & `can_pin_messages`, migration `000062`), and `MSG-SYNC-01C` (per-viewer cross-device `starred` & `hidden` marks, migration `000063`)
- Extends: ADR-0025 (`P3-07A` / `P4-08` persistent messages & zero-`DELETE` runtime ACL), ADR-0042 (`MSG-ACTIONS-ZALO-01`, `MSG-FORWARD-01`, `MSG-REACT-ZALO-02`), ADR-0046 (`tutorhub.message_embeds`), ADR-0047 (`000060_message_embed_stickers`)

## Context

`MSG-ACTIONS-ZALO-01` and `MSG-REACT-ZALO-02` delivered the Zalo × Telegram thread action UX on `/app/messages` (`6` tap-accumulating reactions + `"Biểu cảm"` who-reacted sheet, pins + 4-tab `ChatBoardPanel`, starred notes, hide-for-me, multi-select, and `::: poll` cards) backed initially by device-local `localStorage` (`tutorhub:chat-thread-state:v1:<tenant>:<user>:<conversation>`).

Testing across two devices/accounts confirmed three architectural gaps that require server persistence and live synchronization:

1. **Shared actions are invisible across members and devices**: Another participant (or the same user on a second device) cannot see message reactions, shared pins, or multi-user poll votes. Polls in particular require server-tallied multi-user votes to be useful in `direct` and `class` conversations.
2. **Plain-text `::: poll` fences cannot safely enforce server vote validation**: Keeping polls in `ActiveMessage.content` forces the server to parse user-authored Markdown fences and conflicts with `ADR-0046`'s rule that actionable cards must be server-authored structured embeds (`tutorhub.message_embeds`).
3. **`/app/messages` lacks foreground live refresh**: Unlike classroom room chat (`ADR-0042`: `2.5s` open / `5s` closed), `useConversationMessages` on `/app/messages` runs without a `refetchInterval` and with `refetchOnWindowFocus: false`, so neither new messages nor synced reactions/votes appear automatically on the counterparty's open tab.

At the same time, TutorHub's `conversation` database boundary (`ADR-0025`, `postgres_repository_integration_test.go`) enforces a strict **zero-`DELETE`, column-level `UPDATE` only** privilege contract for `tutorhub_runtime`, and TutorHub serves minor students requiring strict PII minimization and zero content/choice logging.

## Decision

### 1. State classification and zero-`DELETE` runtime ACL invariant

Message actions are split by visibility boundary across three incremental slices, while preserving `SELECT, INSERT` + explicit column-level `UPDATE` (**`0` `DELETE`, `0` table-level `UPDATE`, `0` `PUBLIC` grants**) on every table:

1. **Shared across all authorized conversation readers**:
   - **Reactions (`MSG-SYNC-01A` — `tutorhub.message_reactions`)**: Zalo-style tap-accumulating counts (`tap_count` in `0..99`, `reaction_key` in `like | love | haha | wow | sad | angry`, `is_last boolean`). Clearing a reaction sets `tap_count = 0, is_last = false` via column-level `UPDATE (tap_count, is_last, updated_at)`.
   - **Polls & Poll Votes (`MSG-SYNC-01A` — `tutorhub.message_embeds` `kind = 'poll'` + `tutorhub.message_poll_votes`)**: `tutorhub.message_embeds` remains strictly `SELECT, INSERT`. `tutorhub.message_poll_votes` stores `option_indexes smallint[]` (`'{}'` when a voter withdraws their vote) via column-level `UPDATE (option_indexes, updated_at)`.
   - **Shared Pins (`MSG-SYNC-01B` — `tutorhub.message_pins`)**: keyed by `(tenant_id, conversation_id, message_id)` with `state IN ('pinned', 'unpinned')`, updated via column-level `UPDATE (state, pinned_by_user_id, pinned_at, updated_at)`.
2. **Per-viewer private cross-device state (`MSG-SYNC-01C` — `tutorhub.message_user_marks`)**:
   - Keyed by `(tenant_id, user_id, message_id)` with `starred boolean` and `hidden boolean` ("Xóa chỉ ở phía tôi"), updated via column-level `UPDATE (starred, hidden, updated_at)`.
3. **Tombstone lifecycle without child-row `DELETE`s**:
   - Unsending a message (`DELETE .../messages/{message_id}`) transitions `tutorhub.messages.state` to `'deleted'` as usual. Read projections (`ListMessages`, who-reacted pagination, poll tallies, pinned lists) filter `messages.state = 'active'`, so tombstones never expose reactions, embeds, tallies, or pins. Action mutations against a tombstoned message return `409 message_deleted` (and `404 message_not_found` for unknown message IDs in the conversation).

### 2. Structured `poll` message embed (`000061_message_reactions_and_polls`)

- Forward migration `000061_message_reactions_and_polls` extends `tutorhub.message_embeds` with:
  - `poll_question text`
  - `poll_options text[]`
  - `poll_multiple boolean`
- `message_embeds_poll_valid` and `message_embeds_kind_valid` enforce the 4-way discriminated union (`contact_card | instant_class | sticker | poll`):
  - When `kind = 'poll'`: `target_user_id IS NULL AND media_space_id IS NULL AND sticker_id IS NULL`, `poll_question` is single-line (`1..200` characters, no `\r` or `\n`), `poll_options` is a 1D array of `2..10` non-null, non-empty strings, and `poll_multiple IS NOT NULL`.
  - Send-time Go validation normalizes whitespace (`normalizeChatPollText` rules), enforces `1..200` Unicode runes for `question`, `2..10` options of `1..120` Unicode runes each, and rejects accent-/case-insensitively duplicate options with `400 invalid_input`.
- Inherits all `ADR-0046` invariants: `content` must be `""`, `attachment_ids` must be empty, `PATCH` editing returns `409 message_not_editable`, and `sendRequestFingerprint` domain-separates `poll` cards via `\x00embed:poll\x00` + `multiple` byte (`0` or `1`) + big-endian `uint16` byte length & UTF-8 bytes of `question` + `uint16` option count + `uint16` byte length & UTF-8 bytes of each option.
- Down migration `000061.down` drops `tutorhub.message_poll_votes` and `tutorhub.message_reactions`, then locks `tutorhub.message_embeds` and refuses rollback (`ERRCODE = 'restrict_violation'`) if any `kind = 'poll'` row exists before restoring the 3-way `message_embeds_kind_valid` constraint.
- **Forwarding & legacy `::: poll` handling**:
  - Forwarding an active `poll` embed via `ChatForwardDialog` (`MSG-FORWARD-01`) sends a fresh `PollEmbedInput { kind: "poll", question, options, multiple }` so the target conversation receives an independent new poll with `0` votes.
  - Historical plain-text `::: poll` messages sent before `MSG-SYNC-01A` are rendered by the web client as **read-only legacy poll cards** (options disabled, localized read-only hint, zero server parsing of `content`).

### 3. Privacy, minor-student protection, and zero-PII logging

- **Inline reaction summary (`ActiveMessage.reactions`)**:
  - Projected on `ActiveMessage` when `total > 0` (optional field omitted when `total == 0` so existing message fixtures remain backward-compatible):
    - `counts`: map of `ReactionKey -> integer` (`>= 1`, sum across all reactors on this active message).
    - `total`: total tap count across all reactors (`>= 1`).
    - `mine`: `{ counts: Partial<Record<ReactionKey, 1..99>>, last?: ReactionKey }` for the authenticated viewer.
- **Paginated who-reacted sheet (`GET /api/v1/conversations/{conversation_id}/messages/{message_id}/reactions`)**:
  - Enforces `authorizeMessageRead` (concealing foreign/non-member conversations as `404 conversation_not_found`, and missing/tombstoned messages as `404 message_not_found`).
  - Supports optional `?reaction_key=<key>`, `limit` (`1..100`, default `30`), and opaque tenant/message-bound `cursor`.
  - Joins `tutorhub.memberships` and `tutorhub.users`:
    - While both `memberships.status = 'active'` and `users.status = 'active'`, projects `{ active_member: true, user_id, display_name, reactions: [{ key, count }], total_count, updated_at }` — **never** email, phone, or avatar external URLs.
    - When a reactor has left the workspace or been deactivated, projects `{ active_member: false, reactions: [{ key, count }], total_count, updated_at }` and omits `user_id` and `display_name` (matching `ADR-0046` §3).
- **Poll voter privacy (`PollEmbed.tally`)**:
  - In `MSG-SYNC-01A`, `PollEmbed` projects aggregate `tally: { counts: integer[], voters: integer, mine: integer[] }` only. No individual voter-choice breakdown endpoint is exposed in Phase 1, protecting minor students' individual poll choices in class conversations by default.
- **Logging (`logsafe`)**:
  - Server logs must never record `reaction_key`, `tap_count`, `option_indexes`, `poll_question`, or `poll_options`.

### 4. Idempotent `PUT` action endpoints, authorization, and rate limiting (`MSG-SYNC-01A`)

To eliminate double-counting under network retries and collapse multi-tap bursts + reaction removal into a single endpoint, viewer-owned state uses full-replacement `PUT` semantics:

1. **`PUT /api/v1/conversations/{conversation_id}/messages/{message_id}/reactions/mine`**:
   - Requires session authentication, `X-CSRF-Token`, `X-TutorHub-Expected-Tenant-ID` guard, `conversations` feature enabled, and `authorizeMessageWrite` (`404 conversation_not_found` for non-members; `409 conversation_read_only` for archived classes, inactive direct peers, or closed/paused room chat).
   - Verifies the target message belongs to `(tenant_id, conversation_id)` (`404 message_not_found` if absent) and has `state = 'active'` (`409 message_deleted` if tombstoned).
   - Request body: `{ counts: { [key in ReactionKey]?: 1..99 }, last?: ReactionKey }`:
     - `counts: {}` (with `last` omitted) clears all of the viewer's reactions on the message (`tap_count = 0, is_last = false`).
     - Non-empty `counts` requires `1..6` valid keys with integer values `1..99`; `last` must be one of the keys present in `counts` (or may be omitted when `counts` has exactly `1` key, defaulting to that key).
   - Per-actor rate limit: at most **`60` distinct messages** updated in `tutorhub.message_reactions` per actor within a sliding `1 minute` window (`429` with `Retry-After`), so rapid taps coalesced onto the same message never trip rate limits while automated spam across threads is blocked.
   - Returns `200 OK` with `MessageReactionsSummary` (`{ counts, total, mine }`; `total` may be `0` right after clearing).
2. **`PUT /api/v1/conversations/{conversation_id}/messages/{message_id}/poll-vote`**:
   - Same CSRF, tenant, `authorizeMessageWrite`, and active-message checks; additionally verifies the message carries a `kind = 'poll'` embed (`409 message_not_a_poll` otherwise).
   - Request body: `{ option_indexes: integer[] }`:
     - `[]` withdraws the viewer's vote (`option_indexes = '{}'`).
     - Non-empty `option_indexes` must contain sorted/distinct integers in `0 .. len(poll_options)-1`, with `len <= 1` when `poll_multiple == false`.
   - Per-actor rate limit: at most **`60` distinct poll messages** voted/updated per actor per sliding `1 minute` window (`429` with `Retry-After`).
   - Returns `200 OK` with `MessagePollTally` (`{ counts, voters, mine }`).
3. **Client optimistic updates & `300ms` reaction batching**:
   - Tapping a reaction updates the cached `Message` in `conversationQueryKeys.messages(tenantID, conversationID)` synchronously (`0ms` UI feedback) and schedules a `300ms` debounced flush per `(conversationID, messageID)` that sends the viewer's latest `{ counts, last }` via `PUT .../reactions/mine` (flushing immediately on conversation switch or unmount, and rolling back on mutation failure with a localized retry/error notice).

### 5. Pin authority (`MSG-SYNC-01B`) and per-viewer marks (`MSG-SYNC-01C`)

- **`MSG-SYNC-01B` (Phase 2 — Shared Pins)**:
  - In `direct` conversations, both active participants with `can_post_messages` may pin/unpin.
  - In `class` and `room` conversations, only moderators (`class` owner/teacher/TA, org admin/owner, or `can_moderate_chat`) may pin/unpin; `Conversation.viewer_access` exposes `can_pin_messages: boolean`.
  - Capped at `10` active pinned messages per conversation (`409 conversation_pin_limit_reached`).
- **`MSG-SYNC-01C` (Phase 3 — Per-Viewer Marks)**:
  - Syncs `starred` and `hidden` ("Xóa chỉ ở phía tôi") per `(tenant_id, user_id, message_id)` via `PUT .../messages/{message_id}/viewer-marks` and inline `ActiveMessage.viewer_marks` (`{ starred, hidden }`, omitted when both `false`).

### 6. Visibility-aware live refresh, unread rules, and legacy `localStorage` transition

- **Foreground polling on `/app/messages` (`MSG-SYNC-01A`)**:
  - Reuses `ConversationLiveOptions` (`refetchIntervalInBackground: false`) coupled with a `document.visibilityState === "visible"` listener:
    - Open conversation thread (`useConversationMessages` & `useConversation` in `/app/messages`): polls every **`4_000 ms` (`4s`)** while visible and `loadedPages <= 2` (**`15_000 ms`** when `loadedPages > 2` to bound historical scrollback cost), and invalidates immediately once when returning from `hidden -> visible` if stale.
    - Conversation sidebar (`useConversations` in `ConversationsPage`): polls every **`12_000 ms` (`12s`)** while visible.
- **No unread or notification noise**:
  - Reaction updates, poll votes, pins, stars, and hides **never** increment `unread_count`, **never** bump `conversations.updated_at`, and **never** emit in-app/email notifications. (Creating a new `poll` message via `SendMessage` increments `unread_count` and `conversations.updated_at` like any message.)
- **Legacy `localStorage` (`tutorhub:chat-thread-state:v1:...`)**:
  - Device-local `reactions` and `pollVotes` are **never** auto-uploaded to the server so single-device historical clicks cannot falsify shared thread state. Starting in `MSG-SYNC-01A`, the web client reads/writes reactions and structured poll votes exclusively via the server and ignores legacy `reactions`/`pollVotes` entries in `chatThreadActionsStore.ts` (keeping `pinned`, `starred`, and `hidden` in `chatThreadActionsStore.ts` until `MSG-SYNC-01B` and `MSG-SYNC-01C`, with `boardDeviceNote` updated accordingly).

## Consequences

- Reactions and polls on `/app/messages` synchronize across accounts and devices within `<= 4s` while the tab is visible, with `0ms` optimistic tap feedback, zero double-count risk on network retries, and bounded DB load via `300ms` client coalescing.
- Polls gain authoritative server validation and anti-spoofing guarantees via `tutorhub.message_embeds` (`kind = 'poll'`), while minor students' individual poll choices remain private by default.
- All new conversation tables preserve TutorHub's zero-`DELETE`, column-level `UPDATE` runtime database security boundary.
