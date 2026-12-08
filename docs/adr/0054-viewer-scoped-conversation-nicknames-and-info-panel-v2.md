# ADR-0054: Viewer-Scoped Private Direct-Conversation Nicknames (`000074`), Sectioned Info Panel v2 (`MSG-INFO-SECTIONS-01`), and Contact Card States

- **Status**: Accepted
- **Date**: 2026-12-07
- **Deciders**: Project Owner, Antigravity (Architect / Gatekeeper)
- **Related**: [ADR-0040](0040-direct-conversations-and-composer-cards.md), [ADR-0048](0048-messaging-zalo-actions-and-board.md), [ADR-0051](0051-self-hosted-inter-variable-ui-typography.md), [ADR-0053](0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md), `docs/DATABASE.md`

## Context

Following `MSG-UX-POLISH-01..03` ([ADR-0053](0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md)), three functional and UX improvements were approved for `/app/messages`:

1. **Viewer-private nicknames ("Biệt danh") for direct (`1-1`) conversations**: Teachers and students frequently manage dozens of direct chats where formal account names are harder to scan than a personal label (e.g., `"Minh Anh (Toán 9A)"` or `"Phụ huynh bé Bảo"`). Unlike Messenger group nicknames (which notify both sides and alter shared state), TutorHub requires a **strictly viewer-private** nickname per `(tenant_id, conversation_id, viewer_user_id)` that syncs across the viewer's own devices without ever leaking to the other participant, audit logs, or outbox events.
2. **Zalo-sectioned `ConversationInfoPanel` v2 (`MSG-INFO-SECTIONS-01`) & automatic older-media pagination**: Organizing the info column into distinct surface-colored sections (`#ffffff` light / `#181e26` dark) separated by `8px` grey grooves (`--info-plane`) — circular quick-action buttons, a titled collapsible `"Chi tiết"` block (chevron on the right) placed above underline-style `Ảnh / Tệp / Liên kết` tabs that stretch to fill spare height so `"Xóa cuộc trò chuyện"` sits flush at the bottom, `40px` file tiles with colored format icons (`pdf`, `doc`, `xls`, `png`, `html`), refined `2px` inset photo-selection rings with outside keyboard focus, single-line empty states, and automatic pagination of older message pages when `shared_media_counts` shows unloaded photos or files exist.
3. **Contact Card (`MessageEmbedCard`) clarity**: Replacing ambiguous action states on shared contact cards with a full-width `"Nhắn tin"` footer action, an explicit `"Bạn"` badge on the viewer's own card, `"Thử lại"` on transient network errors vs hiding the action on terminal authorization/feature/member-removed errors, and a `UserX` avatar placeholder for unavailable members.

## Decision

### 1. Viewer-Scoped Direct-Conversation Nicknames (`tutorhub.conversation_nicknames`, Migration `000074`)

- **Schema & Shape Invariants (`000074_conversation_nicknames.{up,down}.sql`)**:
  - Table `tutorhub.conversation_nicknames (tenant_id uuid, conversation_id uuid, user_id uuid, nickname text, updated_at timestamptz NOT NULL DEFAULT now())`.
  - `PRIMARY KEY (tenant_id, conversation_id, user_id)` and `FOREIGN KEY (tenant_id, conversation_id, user_id) REFERENCES tutorhub.conversation_members (tenant_id, conversation_id, user_id) ON DELETE CASCADE`.
  - `CHECK (nickname IS NULL OR (char_length(nickname) BETWEEN 1 AND 40 AND nickname = btrim(nickname) AND nickname !~ '[[:cntrl:]]'))`.
  - Application-layer normalization (`normalizeNickname`) trims surrounding whitespace, maps blank strings or strings identical to the peer's canonical `title` (client-side) / blank strings (server-side) to `NULL` (clear), enforces `1..40` Unicode code points, and rejects all Unicode control characters plus explicit bidirectional overrides/isolates (`U+202A..U+202E`, `U+2066..U+2069`) so a nickname cannot visually spoof surrounding UI text.
- **Least-Privilege Runtime ACL & Rollback Safety**:
  - `REVOKE ALL ON TABLE tutorhub.conversation_nicknames FROM PUBLIC`.
  - `tutorhub_runtime` receives only `SELECT, INSERT, UPDATE (nickname, updated_at)` — **no** `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, or table-wide `UPDATE`. Clearing a nickname sets `nickname = NULL` without creating phantom rows when none existed.
  - Down-migration `000074.down.sql` acquires `SHARE ROW EXCLUSIVE` lock and raises `ERRCODE = 'restrict_violation'` (`SQLSTATE 23001`) if any row has `nickname IS NOT NULL`, preventing silent loss of user-curated labels.
- **API Contract, Authorization & Privacy Boundary (`PUT /api/v1/conversations/{conversation_id}/nickname`)**:
  - Requires authenticated session, valid CSRF token, and tenant-scoped conversation read membership (`authorizeMessageRead` → `404`/`403`); read-only direct chats (e.g., when a peer later left the workspace) remain renamable by the staying viewer.
  - Rejects `class` and `room` conversations with `409 Conflict` (`code: "conversation_nickname_direct_only"`), checks `FeatureConversations`, and enforces an actor rate limit of **`30` requests / minute** (`actor_conversation_nicknames_per_minute`, `429` + `Retry-After`).
  - Projected onto `Conversation` responses as optional `viewer_nickname` **only** for `direct` conversations and **only** where `conversation_nicknames.user_id = access.ActorID` and `tenant_id = access.TenantID`. Never written to `audit_events`, `outbox_events`, or application logs, and never advances `conversations.activity_seq` (`P4-08` personal-data boundary).
- **Web Propagation Scope**:
  - `viewer_nickname` replaces the conversation title in the conversation list, thread header, `ConversationInfoPanel` hero (which additionally displays `"Tên gốc: <canonical name>"` beneath), `ChatForwardDialog`, and `LavieShareDialog`.
  - Client-side search (`conversationSearchText`) matches both `viewer_nickname` and canonical `title` (diacritic-insensitive).
  - Author names rendered above individual message bubbles inside a thread remain the sender's canonical display name.

### 2. Zalo-Sectioned `ConversationInfoPanel` v2 (`MSG-INFO-SECTIONS-01`) & Auto-Loading Shared Media

- **Layout & Visual Hierarchy** (supersedes the single-grey-plane hairline layout of `MSG-UX-POLISH-01` / [ADR-0053](0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md) §3):
  - White/surface section blocks (`--info-section`: header, hero + quick actions, `"Chi tiết"`, `"Ảnh / Tệp / Liên kết"`, `"Xóa cuộc trò chuyện"`) separated by `8px` `--info-plane` horizontal grooves (`border-top: 8px solid var(--info-plane)` over a `--info-section` scroller background so vertical scrollbar tracks never leave a grey strip along the right edge, degrading to `1px solid CanvasText` in `forced-colors`).
  - The shared-content section (`flex-grow: 1`) expands to absorb spare vertical space on short conversations so the `"Xóa cuộc trò chuyện"` section docks flush at the bottom without trailing dead grey space.
  - Circular `40px` quick-action buttons on `--info-tile` circles: `BellRing` / `BellOff` (`Tắt tiếng` / `Bật tiếng`), `Pin` / `PinOff`, `Biệt danh` (`TextInitial`, direct chats only, opening `ConversationNicknameDialog`), and `ClassroomIcon` / `Video` for class/room navigation.
  - Titled collapsible `"Chi tiết"` section (right-aligned caret) positioned above shared content; shared content uses underline tabs (`Ảnh`, `Tệp`, `Liên kết`), `40px` `--info-tile` file tiles with colored format badges (`/images/file-types/{pdf,doc,xls,png,html}.svg` + Lucide fallback), `2px` inset photo-selection ring with `scale(0.9)` inner rounded image and outside `:focus-visible` ring, single-line empty copy, and a quiet red `"Xóa cuộc trò chuyện"` row in the final section.
- **Bounded Auto-Pagination**:
  - When viewing `Ảnh` or `Tệp` and `conversation.shared_media_counts` reports a non-zero server total while currently loaded message pages yield fewer items and `hasNextPage` is true, the panel automatically triggers `fetchNextPage` sequentially until matching items appear or history ends. `Liên kết` (which has no server pre-count) retains the explicit `"Tải thêm"` button.

### 3. Contact Card (`ContactCardFace` & `MessageEmbedCard`) States

- **10:7 ID-Card Artwork (`MSG-CONTACT-CARD-ID-01`)**: Contact cards render via the shared `ContactCardFace` component (`248×174px`, `aspect-ratio: 10 / 7`, `border-radius: 24px`, `1.5px solid var(--contact-card-outline)`, `background: var(--msg-bubble)`), modeled directly after `IdCardIcon`:
  - A `20px` (`--icon-size-lg`) `IdCardIcon` corner mark sits at the top-left corner above the bust.
  - Left `90px` column draws a cut-out white/surface bust (`68px` circular head + `90×45px` rounded shoulders standing flush on the bottom card edge). If a real profile photo (`user-avatar[data-avatar="photo"]`) is supplied in a future API extension, CSS `:has()` automatically centers an `88px` circular photo and hides the drawn shoulders without changing OpenAPI/Core API in this slice.
  - Right column stacks the `"Danh thiếp"` eyebrow, display name, and a compact white pill action `"Nhắn tin"` (`MessageCircleTextIcon`, `height: 32px`) on peer cards, or a `"Bạn"` chip on cards referencing `actorID` (with no action button).
  - `"Gửi danh thiếp"` (`ContactCardDialog`) renders the exact same `ContactCardFace` inside `"Xem trước"` (without the outer secondary preview box or recipient action button) so senders preview the true thread card.
- **Error & Unavailable Handling**:
  - Transient errors keep the pill button as `"Thử lại"`, whereas terminal errors (`403`, `404`, `503` / `feature_disabled`) surface an inline alert message and hide the action button.
  - Unavailable member cards (`avatar === null`) apply `.conversation-card--muted`, rendering the frame, empty head, and shoulders with a muted dashed border (`border-style: dashed`).

## Consequences

- **Positive**: Gives users fast, private personal labeling across devices with zero cross-user leakage or audit/PII exposure; eliminates false-empty `Ảnh / Tệp` tabs when attachments sit in older history pages; and streamlines `ConversationInfoPanel` and Contact Cards to match the approved design system in both light and dark modes.
- **Rollout**: Requires forward migration `000074_conversation_nicknames.up.sql` and exact column-level runtime ACL grant (`SELECT, INSERT, UPDATE (nickname, updated_at)` on `tutorhub.conversation_nicknames` to `tutorhub_runtime`) on PostgreSQL before or alongside deploying the updated `core-api` container and Cloudflare Pages web bundle.
