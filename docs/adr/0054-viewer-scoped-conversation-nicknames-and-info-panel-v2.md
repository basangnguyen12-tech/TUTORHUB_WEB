# ADR-0054: Viewer-Scoped Private Direct-Conversation Nicknames (`000074`), Flat Info Panel v2, and Contact Card States

- **Status**: Accepted
- **Date**: 2026-12-07
- **Deciders**: Project Owner, Antigravity (Architect / Gatekeeper)
- **Related**: [ADR-0040](0040-direct-conversations-and-composer-cards.md), [ADR-0048](0048-messaging-zalo-actions-and-board.md), [ADR-0051](0051-self-hosted-inter-variable-ui-typography.md), [ADR-0053](0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md), `docs/DATABASE.md`

## Context

Following `MSG-UX-POLISH-01..03` ([ADR-0053](0053-messaging-presence-room-metadata-media-counts-and-ux-polish.md)), three functional and UX improvements were approved for `/app/messages`:

1. **Viewer-private nicknames ("Biệt danh") for direct (`1-1`) conversations**: Teachers and students frequently manage dozens of direct chats where formal account names are harder to scan than a personal label (e.g., `"Minh Anh (Toán 9A)"` or `"Phụ huynh bé Bảo"`). Unlike Messenger group nicknames (which notify both sides and alter shared state), TutorHub requires a **strictly viewer-private** nickname per `(tenant_id, conversation_id, viewer_user_id)` that syncs across the viewer's own devices without ever leaking to the other participant, audit logs, or outbox events.
2. **Flat-plane `ConversationInfoPanel` v2 & automatic older-media pagination**: Aligning the info column with the approved flat grey design canvas — circular quick-action buttons, a collapsible `"Chi tiết"` block placed above underline-style `Ảnh / Tệp / Liên kết` tabs, white file tiles with colored format icons (`pdf`, `doc`, `xls`, `png`, `html`), single-line empty states, and automatic pagination of older message pages when `shared_media_counts` shows unloaded photos or files exist.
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

### 2. Flat-Plane `ConversationInfoPanel` v2 & Auto-Loading Shared Media

- **Layout & Visual Hierarchy**:
  - Unified flat grey plane (`--info-plane`) divided by hairlines instead of nested card boxes.
  - Circular quick-action buttons: `BellRing` / `BellOff` (`Tắt tiếng` / `Bật tiếng`), `Pin` / `PinOff`, `Biệt danh` (`TextInitial`, direct chats only, opening `ConversationNicknameDialog`), and `ClassroomIcon` / `Video` for class/room navigation.
  - Collapsible `"Chi tiết"` section positioned above shared content; shared content uses underline tabs (`Ảnh`, `Tệp`, `Liên kết`), white file tiles with colored format badges (`/images/file-types/{pdf,doc,xls,png,html}.svg` + Lucide fallback), single-line empty copy, and a quiet red `"Xóa cuộc trò chuyện"` row at the bottom.
- **Bounded Auto-Pagination**:
  - When viewing `Ảnh` or `Tệp` and `conversation.shared_media_counts` reports a non-zero server total while currently loaded message pages yield fewer items and `hasNextPage` is true, the panel automatically triggers `fetchNextPage` sequentially until matching items appear or history ends. `Liên kết` (which has no server pre-count) retains the explicit `"Tải thêm"` button.

### 3. Contact Card (`MessageEmbedCard`) States

- Full-width footer button `"Nhắn tin"` (`MessageCircle`) on actionable peer cards; cards referencing `actorID` display a `"Bạn"` chip and omit the footer action.
- Transient errors keep the footer action as `"Thử lại"`, whereas terminal errors (`403`, `404`, `503` / `feature_disabled`) surface an alert message and hide the action button. Unavailable member cards render a muted circular `UserX` placeholder.

## Consequences

- **Positive**: Gives users fast, private personal labeling across devices with zero cross-user leakage or audit/PII exposure; eliminates false-empty `Ảnh / Tệp` tabs when attachments sit in older history pages; and streamlines `ConversationInfoPanel` and Contact Cards to match the approved design system in both light and dark modes.
- **Rollout**: Requires forward migration `000074_conversation_nicknames.up.sql` and exact column-level runtime ACL grant (`SELECT, INSERT, UPDATE (nickname, updated_at)` on `tutorhub.conversation_nicknames` to `tutorhub_runtime`) on PostgreSQL before or alongside deploying the updated `core-api` container and Cloudflare Pages web bundle.
