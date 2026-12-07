# ADR 0053: Messaging Privacy-Safe Presence, Room Session Metadata, Viewer Media Counts, and Thread UX Polish

- **Status**: Accepted (implemented in `MSG-UX-POLISH-01`, refined in `MSG-UX-POLISH-02`; finalized specs in §5–§6)
- Date: 2026-12-07
- Scope: `MSG-UX-POLISH-01` (Full-stack: `openapi/tutorhub.yaml`, `@tutorhub/api-client`, `services/core-api` + migration `000073`, and `apps/web` Messages UI)
- Extends:
  - [ADR-0025](0025-direct-and-class-messaging-mvp.md) (`P3-07A` / `P4-08`)
  - [ADR-0040](0040-provider-data-erasure-and-identity-unlink.md) (active member & user projection boundary)
  - [ADR-0042](0042-classroom-chat-rich-ux-attachments-and-moderation.md) (`ROOM-CHAT-01` & bounded attachments)
  - [ADR-0048](0048-server-synced-message-actions-and-polls.md) (`MSG-SYNC-01..05` zero-`DELETE` runtime ACL & delta sync)
  - [ADR-0052](0052-app-shell-theme-command-search-and-saas-sidebar.md) (`AppShell` dark theme & SaaS sidebar)

## Context

Following the deployment of `MSG-LAVIE-UI-SYNC-01` and `MSG-INFO-PANEL-01`, a product UX audit (`.tmp/msg-ux-review-01/HANDOFF_ANTIGRAVITY.md`) identified three backend/contract gaps alongside seven frontend layout and interaction issues on `/app/messages`:

1. **Hardcoded fake online status (`D1`)**: `ConversationsPage.tsx` unconditionally renders a green presence dot and `"Đang hoạt động"` on every non-read-only `direct` conversation even when the other participant is offline, because `Conversation` has no server-backed presence signal. Conversely, exposing raw second-granularity `last_seen_at` timestamps without opt-out or reciprocity would create an unacceptable surveillance risk for minor students.
2. **Indistinguishable room conversations (`D2`)**: Multiple ended classroom sessions share the exact same class title and cover art as the main class conversation, hiding their `kind` label behind `.visually-hidden` once a message preview exists and mixing ended room transcripts into the active chat list without authoritative session start/end metadata.
3. **Partial `"1+"` attachment counts in `ConversationInfoPanel` (`D5`)**: Shared `Ảnh` and `Tệp` counts are derived only from loaded message pages, displaying `"1+"` whenever `hasNextPage` is true.
4. **Thread & panel ergonomics (`Items 3–7, 9a, 9b`)**: Hover action toolbars float up to `~400px` away from outgoing bubbles; timestamps sit above bubbles between groups; manual `Làm mới`, header `Ghim`, and panel `Tìm` controls duplicate existing actions; `direct` chats render a single-tab `Chat` subbar; `ConversationInfoPanel` places the destructive `Xóa` card above shared media and repeats redundant rows; embed reaction chips float detached below cards; and standalone `1–3` emoji messages render inside text bubbles instead of borderless jumbo emojis like stickers and classroom chat (`data-jumbo`).

## Decision

### 1. Privacy-Safe, Tenant-Scoped Direct Presence (`D1b`, Migration `000073`)

- **Storage & Zero-`DELETE` Runtime ACL**:
  - Add `tutorhub.member_presence` keyed by `PRIMARY KEY (tenant_id, user_id)` with `FOREIGN KEY (tenant_id, user_id) REFERENCES tutorhub.memberships (tenant_id, user_id) ON DELETE CASCADE`:
    - `last_active_at timestamptz NOT NULL`
    - `share_presence boolean NOT NULL DEFAULT true`
    - `updated_at timestamptz NOT NULL DEFAULT now()`
  - Runtime role (`tutorhub_runtime`) receives `SELECT, INSERT, UPDATE (last_active_at, share_presence, updated_at)` and **`0` `DELETE` / `TRUNCATE` / `REFERENCES` / `TRIGGER` / table-level `UPDATE`** privileges (`REVOKE ALL FROM PUBLIC`), updated in lockstep across `000073_*.sql`, `docs/DATABASE.md`, and `postgres_repository_integration_test.go`.
  - Per the `P4-08` messaging side-effect boundary, presence reads and heartbeats **never** write to `audit_events`, `outbox_events`, or application logs (`logsafe`).
- **Write-Throttled Heartbeat & Activity Piggybacking**:
  - Expose `POST /api/v1/conversations/presence` (authenticated BFF session + `X-CSRF-Token` + `X-TutorHub-Expected-Tenant-ID`) for foreground heartbeat while `document.visibilityState === "visible"` (cadence `60s`, paused when hidden, immediate check on `hidden -> visible`) and `PUT /api/v1/conversations/presence` (`{ share_presence: boolean }`) for the viewer's own activity-sharing toggle. Both return the viewer's own `ConversationPresenceState` (`share_presence`, `heartbeat_after_ms`); no separate `GET` exists (§5).
  - Database writes on heartbeat and message send/read piggybacking are **write-throttled** (`WHERE member_presence.last_active_at < $now - interval '60 seconds'` on `ON CONFLICT DO UPDATE` when `share_presence` is unchanged) so concurrent requests from the same user cost at most one row update per minute per active tenant.
- **Privacy Coarsening, Reciprocity, and `ADR-0040` Boundary**:
  - Presence is projected **only** on `direct` (`1-1`) conversations within the same `tenant_id` (as optional `peer_presence` on `Conversation`), never across tenants and never as bulk roster surveillance on `class` or `room` conversations.
  - **Reciprocity & Active-Member Gate**: Server omits `peer_presence` (or returns `status: "hidden"`) whenever:
    1. Either the viewer or the peer has `share_presence = false` (Zalo / WhatsApp / Telegram reciprocity rule), OR
    2. Either participant's `memberships.status <> 'active'` or `users.status <> 'active'` (`ADR-0040`).
  - **No Raw Timestamp Exposure**: Server **never** serializes raw `last_active_at` timestamps to clients. Instead, server projects coarsened buckets relative to server `now()`:
    - `status: "online"` when `now - last_active_at <= 180 seconds` (three missed 60 s heartbeats; finalized in §5).
    - `status: "recent"` with coarsened `inactive_minutes` (`5, 10, 15, 30`, then whole hours `60..1380`) when `180 seconds < age <= 24 hours`.
    - `status: "offline"` (no time bucket) when `age > 24 hours` — rendered calmly as `"Trò chuyện riêng"` without exposing multi-day absence of students.

### 2. Authoritative Room Session Metadata & Ended-Room Grouping (`D2a + D2b`)

- **Backend Projection on `Conversation` (`kind = 'room'`)**:
  - Extend `conversationSelect` / `conversationGetSelect` (`LEFT JOIN tutorhub.class_sessions` via `room_space.source_class_session_id`, alongside existing `media_spaces` and `study_meetings` joins — `0` new tables required) to project optional room metadata when `kind == 'room'`:
    - `media_space_source_kind`: `'class_session' | 'study_meeting'`
    - `room_session_at`: `COALESCE(class_session.starts_at, study_meeting.starts_at, room_space.opened_at, room_space.created_at)`
    - `room_ended_at`: `COALESCE(room_space.ended_at, room_space.cancelled_at)` (when `media_space_status IN ('ended', 'cancelled')`)
- **Frontend List & Section UX**:
  - Render visible, screen-reader-accessible type chips (`Lớp` / `Phòng học`) on class and room rows.
  - Format room rows with `"Buổi dd/MM"` from `room_session_at` (falling back to `created_at`) plus live status from `media_space_status` (`open` → `"Đang diễn ra"` with green dot; `ended` / `cancelled` → `"Đã kết thúc"`).
  - Group non-pinned `ended` / `cancelled` room conversations into a collapsible **`"Phòng học đã kết thúc"`** section (`endedRooms` added to `conversationListSections` in `conversationPreferences.ts`, collapsed by default with `aria-expanded`, `aria-controls`, and count badge; search queries and the `"Chưa đọc"` filter still surface matching ended rooms).

### 3. Viewer-Scoped Shared Media Counts (`D5b`)

- On single-conversation detail reads (`GET /api/v1/conversations/{conversation_id}`, accepting optional query parameter `after_sequence` `>= 0` for the viewer's local delete-history watermark `deleted[id]?.lastSequence`), compute `shared_media_counts: { images: integer, files: integer }` from `tutorhub.message_attachments` (`state = 'attached'`) joined to `tutorhub.messages` where:
  - `messages.tenant_id = $tenant_id AND messages.conversation_id = $conversation_id`
  - `messages.state = 'active'`
  - `messages.sequence > $after_sequence`
  - `NOT EXISTS` viewer-hidden mark in `tutorhub.message_user_marks` (`user_id = $actor_id AND hidden = true`).
- `List` (`GET /api/v1/conversations`) omits `shared_media_counts` so sidebar pagination pays zero attachment-counting overhead.
- In `ConversationInfoPanel`:
  - `Ảnh` and `Tệp` tabs display exact server counts (`shared_media_counts.images`, `shared_media_counts.files`), omitting `"+"` and hiding `0` badges when appropriate per tab design.
  - `Liên kết` tab displays the exact count once `!shared.hasMore` and omits `"N+"` while older message pages remain unloaded.

### 4. Locked Frontend UX Decisions (`Items 3–7, 9a, 9b`; `D3, D4, D6, D7`)

- **Hover action bar (`Item 3`)**: Anchor `.conversation-message__actions` immediately adjacent to the message bubble / card edge (left of own bubbles, right of incoming bubbles), keyboard-accessible via `:focus-within` and open-menu state without overlapping narrow `375px` viewports.
- **Message timestamps (`Item 4`)**: Render `<time dateTime title>` below the **last message of each consecutive author group** (and below standalone messages); keep incoming author display names above the first message of the group.
- **Header & panel action deduplication (`Item 5`, `D3`)**: Remove manual `Làm mới` buttons from both the list header and thread toolbar (retaining all `MSG-SYNC-01` delta polling and error `Thử lại` buttons); remove `Ghim` from the thread header (retained in `ConversationInfoPanel` and row `…` menu); remove `Tìm` from `ConversationInfoPanel` (retained in thread header); add `data-tooltip` to the `Bảng tin` button.
- **Conditional subbar (`Item 6`)**: Render `.conversation-subbar` only when `Boolean(classPath || roomPath)` (hidden on `direct` chats).
- **`ConversationInfoPanel` hierarchy (`Item 7`, `D4`)**: Order sections as **Profile → Quick Actions → Shared Media (`Ảnh / Tệp / Liên kết`) → Details (`Ngày tạo`, class/room links, read-only notice only when `readOnly`) → Destructive `Xóa` card at bottom**; omit redundant `Thành viên` row on `direct` chats; unify detail-row icons to neutral monochrome styling.
- **Embed reaction badge (`Item 9a`)**: Dock reaction chips (`⭐ 1`, `👍 1`, etc.) cleanly onto the bottom border of embed cards (class/session cards, contact cards, Lavie share cards, polls) instead of floating detached underneath.
- **Borderless Jumbo Emoji (`Item 9b`, `D7`, without `D6`)**: Render active plain-text messages consisting solely of `1–3` emoji grapheme clusters (no text, reply quote, attachment, or embed) without bubble background/border (`data-jumbo`, using `"TutorHub Noto Emoji"`), matching stickers and classroom chat; **keep the existing composer toolbar buttons intact (`D6` rejected — do not collapse composer tools into a `+` overflow menu)**.

## 5. Finalized Implementation Specs (`MSG-UX-POLISH-01`)

These values are what shipped; where they differ from the proposal above, this section wins.

### Presence

- **Thresholds**: `online` ≤ 180 s since `last_active_at`; `recent` ≤ 24 h with `inactive_minutes` rounded down to `5` (< 10 min), `10` (< 15), `15` (< 30), `30` (< 60), then `60 × hours` capped at `23` h; older → `offline`. A peer with no `member_presence` row reads `offline`. Hidden by reciprocity → `hidden` (no minutes). Inactive peer membership/user → no `peer_presence` at all.
- **Endpoint contract**: `POST /api/v1/conversations/presence` (empty body) and `PUT` (`{ "share_presence": boolean }`, required) share one per-actor limiter of **30 requests / 60 s** → `429` problem `quota_exceeded` with `Retry-After`. Other methods → `405` with `Allow: POST, PUT`. Both reauthorize the active member and the `conversations` feature switch.
- **Write throttle**: SQL upsert updates only when the stored value is > 60 s old and sharing is on. Send/read piggyback is additionally gated in-process (1 attempt / actor / minute), runs in its own short transaction after the message commit, and ignores errors.
- **Turning sharing on** records activity immediately; **turning it off** keeps the last `last_active_at` but never updates it again, and the viewer also stops seeing others (reciprocity applied at projection time).
- **Web heartbeat placement (deviation)**: the heartbeat lives in `ConversationsPage`, not `AppShell`. Presence is a Messages feature; keeping it there keeps the shell entry chunk unchanged and lets the heartbeat share the Messages CSRF mutation scope (`conversationCSRFMutationScope`), so a CSRF rotation never races a send, read marker or reaction. Consequence: a member reads as active only while Messages is open (or while sending/reading).
- **Heartbeat client rules**: cadence = server `heartbeat_after_ms` clamped to 15 s..5 min (fallback 60 s); paused while `document.visibilityState !== "visible"`; one beat on return when ≥ 10 s since the last; stops for good on `401`, `404` or `403` with `feature_disabled` / `conversation_forbidden` / `feature_control_forbidden`; `429` waits `max(cadence, Retry-After)` capped at 5 min; other failures retry on cadence. No heartbeat while the viewer does not share.
- **Toggle placement (deviation)**: "Hiển thị trạng thái hoạt động" sits in the list header `⋯` "Tùy chọn Tin nhắn" menu and in the info panel `⋮` menu (direct chats only). It is a Radix `menuitemcheckbox`, not `role="switch"`, because ARIA menus only allow `menuitem*` children. It is optimistic and rolls back on error with an inline alert.

### Room metadata and list

- `media_space_source_kind`: `class_session` and `class_session_occurrence` sources → `"class_session"`; `study_meeting` → `"study_meeting"`.
- `room_session_at = COALESCE(class_sessions.starts_at, study_meetings.starts_at, media_spaces.opened_at, media_spaces.created_at)`; `room_ended_at` = `ended_at` when `ended`, `cancelled_at` when `cancelled`, else omitted.
- Row title: Vietnamese `"Buổi dd/MM · <title>"` (always `dd/MM`, built from date parts); English `"Session Dec 5 · <title>"` (month spelled out to avoid day/month ambiguity).
- The `endedRooms` section is stored inverted (`expanded`), so the default collapsed state writes nothing; it applies only for the `all` and `room` filters without a search query.

### Shared media counts

- `after_sequence` must be an integer ≥ 0 (`400` otherwise); the web passes the device's delete-history watermark and applies a new watermark by invalidating the shared detail query rather than changing its key.
- The panel refreshes the detail when it opens and when the loaded photo/file set changes (debounced 400 ms). Tab badges show exact server counts for photos and files and the links count only once every page is loaded; never `"N+"`. The empty state follows loaded items; the "load older messages" hint shows only when older pages could still add items.

### Thread and panel UX

- **Hover bar**: absolutely positioned against the bubble's inner edge (`left: calc(100% + 6px)` incoming, `right: calc(100% + 6px)` own, vertically centred), with the bubble stack's max width reserving room for it. At ≤ 680 px the bar floats over the bubble's top edge instead, so nothing overflows at 375 px.
- **Time**: every message keeps a `<time dateTime title>`; it is visible only under the last message of an author group (visually hidden on earlier ones so assistive technology still hears it).
- **Search**: the thread toolbar Search stays; the panel's Search tile became the `⋮` menu item "Tìm trong hội thoại".
- **Jumbo emoji**: `data-jumbo="1"` (44 px) for a single emoji, `"2-3"` (34 px) for two or three; jumbo, sticker, poll, embed and Lavie-share bubbles set `data-docked` and dock the star/edited/reaction chips on their bottom edge.

## 6. Follow-up UX Refinements (`MSG-UX-POLISH-02` & `MSG-UX-POLISH-03`)

Supersedes the matching `MSG-UX-POLISH-01` UI choices where noted below (no backend, SQL, or OpenAPI contract changes):

- **Ended class sessions nested under their class row (`Option A`)**: Under the `Tất cả` (`all`) filter without a search query, ended and cancelled `room` conversations whose parent `class` conversation is present in the loaded list fold directly beneath that class row (`N buổi đã kết thúc`, collapsed by default with unread badge, auto-expanded when the open conversation belongs to that group, showing a `dd/MM` date tile + `"Buổi dd/MM · HH:mm"` for the 5 newest sessions plus `"Xem thêm N buổi"`). Standalone ended rooms without a listed class (e.g. instant study meetings) continue to use the `"Phòng học đã kết thúc"` section.
- **`ConversationInfoPanel` header & inline photo selection**:
  - Removed the `⋮` overflow menu: `"Hiển thị trạng thái hoạt động"` lives in the conversation list header's `"Tùy chọn Tin nhắn"` (`⋯`) menu; `"Tìm trong hội thoại"` stays on the thread toolbar; class/room links and `"Xóa cuộc trò chuyện"` remain in the panel body; and `"Chọn ảnh"` moves to an inline quiet button inside the `Ảnh` tab when photos are present.
  - Hid the `✕` close button **only when docked** (`>= 1280px`, `closable={!infoPanel.docked}`), where the adjacent thread header `PanelRight` toggle remains visible; kept `✕` on `< 1280px` slide-over and mobile overlay modes where the panel covers that toggle.
- **Non-modal `ChatBoardPanel`**: Switched `Drawer` to `modal={false}` (no dimming backdrop scrim, keeping the conversation thread beside it visible and usable). Clicking the thread toolbar `Bảng tin` button toggles the panel closed; `Escape`, `‹`, and outside pointer clicks dismiss it while child dialogs opened from the Board (new poll, voter sheet) keep it open (`onFocusOutside` prevented).
- **Composer/card iconography & search copy**: Adopted `IdCardIcon` (Lucide `id-card`, ISC) for Contact Card and reused `ClassroomIcon` for Instant Study Class across composer tools and `MessageEmbedCard`; shortened the list search placeholder to `"Tìm kiếm"`.
- **Messenger-style header hairline & recent-activity avatar pill (`MSG-UX-POLISH-03`)**:
  - Added a full-width `1px solid var(--neutral-line)` bottom divider on `.conversation-detail-panel__header` (with docked `.conversation-info__header:not([data-closable])` aligned at `64px`). When `.conversation-subbar` follows on class/room threads, `:has(+ .conversation-subbar)` suppresses the header border and shifts the full-width `--neutral-line` divider under `.conversation-subbar` so the top block keeps a single hairline.
  - Added `peerPresenceBadge()` for `direct` chats with `peer_presence.status === "recent"`, rendering a compact green duration pill (`"{count} phút"` / `"{count} giờ"` in `vi`; `"{count}m"` / `"{count}h"` in `en`, reusing `peerPresenceLine`'s coarsened buckets) on the avatar corner across list rows, thread header, and `ConversationInfoPanel` (`aria-hidden="true"` on the visual pill, visually-hidden status line appended to list row accessible names; online peers keep the green dot only).

## Consequences

- **Positive**: Eliminates misleading fake online indicators while protecting student privacy via coarsened buckets, reciprocity, and opt-out; cleanly separates ended session rooms from active class chats; provides exact viewer-consistent `Ảnh / Tệp` counts with zero list-query overhead; and brings `/app/messages` visual polish in line with Zalo, Telegram, and Microsoft Teams across light and dark modes.
- **Trade-offs & Rollout**: Requires forward PostgreSQL migration `000073` and runtime ACL grant (`SELECT, INSERT, UPDATE (last_active_at, share_presence, updated_at)` on `tutorhub.member_presence`) on the VPS (`20.205.110.97`) before or alongside rolling out the updated `core-api` container and Cloudflare Pages web bundle; frontend treats all new `Conversation` fields (`peer_presence`, `room_session_at`, `shared_media_counts`) as optional for graceful backward compatibility during zero-downtime deployment.
