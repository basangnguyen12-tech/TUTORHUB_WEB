# ADR-0055: UI Line-Icon Size Token Scale (`14 / 16 / 18 / 20px`), `IconButton` Token Mapping, and `240px` / Compact-Rail Sidebar Dimensions

- **Status**: Accepted
- **Date**: 2026-12-08
- **Deciders**: Project Owner, Antigravity (Architect / Gatekeeper)
- **Related**: [ADR-0009](0009-design-system-foundation.md), [ADR-0051](0051-self-hosted-inter-variable-ui-typography.md), [ADR-0052](0052-app-shell-theme-command-search-and-saas-sidebar.md), [ADR-0054](0054-viewer-scoped-conversation-nicknames-and-info-panel-v2.md)

## Context

1. **Fragmented line-icon pixel sizes & sub-pixel `IconButton` scaling**: Across `@tutorhub/ui` and `apps/web`, Lucide line icons drifted across ad-hoc values (`12px`, `13px`, `13.2px`, `14px`, `15px`, `15.4px`, `16px`, `17px`, `17.6px`, `18px`, `19px`, `20px`). In particular, `@tutorhub/ui` `IconButton` sized its glyph as `1.1em` of its visually-hidden label font size (`13.2px / 15.4px / 17.6px`), causing toolbar buttons in `/app/messages` (`13.2px`) to look noticeably undersized beside `18px` sidebar icons and `19px` composer tool icons, while loading spinners shrank to `1em`.
2. **Desktop sidebar horizontal footprint & collapsed rail density**: The `272px` (`17rem`) expanded sidebar consumed `32px` more horizontal space than necessary on `1280–1440px` screens (where narrow viewports `<= 900px` already used `240px` / `15rem` without text truncation), and the collapsed `76px` icon rail (`38px` key height, `40px` pitch, `16px` group gap) felt vertically stretched.
3. **Messages composer bottom margin & Info Panel quick-action circles**: Tightening the composer bottom margin (`16px → 8px` desktop, `12px → 6px` mobile) and `ConversationInfoPanel` quick-action circles (`40px → 36px` with `18px` icons, `16px` row glyphs) better balances vertical density across the three-pane Messages workspace.

## Decision

### 1. Four-Step Line-Icon Token Scale (`@tutorhub/design-tokens/tokens.css`)

Define four theme-independent icon size tokens on `:root`:

- `--icon-size-xs: 14px` — meta labels, badges, chips, clear keys, and glyphs paired with `11–12px` text.
- `--icon-size-sm: 16px` — inline row icons, menu items, disclosure carets, and default small (`32px`) `IconButton` controls paired with `13–14px` text.
- `--icon-size-md: 18px` — primary navigation, page/panel header toolbars, composer toolbars, quick-action circles, and medium (`40px`) `IconButton` controls.
- `--icon-size-lg: 20px` — prominent primary actions (such as the composer Send button, fullscreen media viewer/selection bar actions, and large `48px` `IconButton` controls).

**Explicit exclusions**: Micro-glyphs inside tiny avatar/swatch badges (`8–12px`) and illustrative/empty-state/file-format artwork (`>= 22px`) remain outside the four-step UI control scale.

### 2. `IconButton` Token Mapping & Override Escape Hatch (`@tutorhub/ui/styles.css`)

- Map `.th-icon-button` glyph size by button size via `--th-icon-button-glyph`:
  - `sm` (`32px`) → `var(--icon-size-sm)` (`16px`, avoiding unintended enlargement of ~25 compact `28–32px` buttons in Classroom, Document Viewer, and Calendar).
  - `md` (`40px`) → `var(--icon-size-md)` (`18px`).
  - `lg` (`48px`) → `var(--icon-size-lg)` (`20px`).
- `.th-icon-button__icon svg` and `.th-icon-button .th-button__spinner` both consume `var(--th-icon-button-icon-size, var(--th-icon-button-glyph))` while keeping `(0,1,1)` selector specificity so existing feature overrides continue to win.
- Toolbars that use `32px` (`sm`) hit targets alongside `18px` navigation icons (such as `.conversations-page__icon-action` and `.conversation-thread-tools__button`) set `--th-icon-button-icon-size: var(--icon-size-md)` (`18px`).
- Migrate `ConversationsPage.css` (38 rules) and `ConversationInfoPanel.css` (15 rules, with `36px` quick-action circles) to `var(--icon-size-*)` in Slice 1; remaining screens follow incrementally per `.tmp/icon-size-scale/AUDIT.md`.

### 3. `216px` Expanded Sidebar, Compact Collapsed Rail, and Composer Bottom Margin

- Set `.app-sidebar { --app-sidebar-width: 13.5rem; }` (`216px`, refined from `240px` / `15rem` on 2026-12-28 — as compact as navigation labels allow in both `vi` and `en` without truncation, with `title={displayName}` on the account footer name for long user names).
- In `.app-sidebar--collapsed` (`>= 681px`), tighten navigation, search, and utility button height from `38px → 34px` (`44px` width preserved, `36px` vertical pitch), group gap from `16px → 10px`, divider margin to `2px 0 6px`, and unread dot offset to `top: 5px`.
- Reduce `.conversation-composer` and `.conversation-composer-locked` bottom margin from `16px → 8px` on desktop and `12px → 6px` on mobile.

## Consequences

- **Positive**: Eliminates sub-pixel `13.2 / 15.4 / 17.6px` `IconButton` rendering, unifies `/app/messages` and `ConversationInfoPanel` around crisp `14 / 16 / 18 / 20px` tokens, reclaims `32px` of horizontal workspace width on every desktop screen, and makes the collapsed sidebar rail compact and balanced.
- **Follow-ups**:
  1. Refresh the three Calendar Playwright visual baselines (`desktop-week`, `tablet-month`, `mobile-agenda`) to reflect the `240px` sidebar width and `16px` `IconButton sm` toolbar glyphs.
  2. Incremental icon-token migration of remaining feature stylesheets (`chatFormat.css`, `chatActions.css`, `lavie*.css`, `ClassroomRoomStage.css`, etc.) and `.th-button__icon`.
  3. Dedicated follow-up slice to add a read-only `GET /api/v1/conversations/presence` endpoint (without touching activity timestamps), move `"Hiển thị trạng thái hoạt động"` to `ProfileSettingsPage`, and remove the `"..."` options button from the Messages list header.
