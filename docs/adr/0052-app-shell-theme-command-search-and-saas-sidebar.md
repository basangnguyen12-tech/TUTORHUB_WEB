# ADR 0052: App-shell dark theme toggle, workspace command search, and full SaaS sidebar IA

- Status: Accepted
- Date: 2026-12-06
- Scope: `NAV-SIDEBAR-SAAS-04` — `AppShell`, `AppSidebar`, `ThemeProvider`, `WorkspaceCommandDialog`, `SidebarHelpDialog`, `ClassroomListPage` URL filter sync, and account footer menu
- Updates: [ADR-0009](0009-design-system-foundation.md), [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md)

## 1. Context

`NAV-SIDEBAR-SAAS-03` implemented the structural frame of the redesigned `272px / 76px` SaaS sidebar (top workspace switcher card beside the collapse button, logo-to-expand rail toggle, `HomeSmile` / `Classroom` / `Messages` icons, white active card, and online/offline avatar dot), while deferring the interactive SaaS controls present in the full reference specification (`TutorHub – Sidebar SaaS mới.html`):

1. **App-wide Light / Dark theme toggle (`Chế độ tối`)**: `@tutorhub/design-tokens/tokens.css`, `@tutorhub/ui/styles.css`, and feature stylesheets already define `[data-theme="dark"]` semantic tokens, while `DESIGN_SYSTEM.md` previously deferred an application-wide theme switch until product scope required it.
2. **Quick Search / Command bar (`Tìm kiếm… · Ctrl K`)**: Users need keyboard-first navigation across routes, class filters, shell commands, and tenant-authorized resources (`searchAuthorizedResources` via `useHomeSearch`) from any `/app/*` screen without leaving their current workflow.
3. **Rich navigation metadata & sub-navigation**:
   - Collapsible `Lớp học` sub-items (`Tất cả lớp học`, `Đang học`, `Đã lưu trữ`) synchronized with `ClassroomListPage` URL query parameters (`?filter=active` / `?filter=archived`).
   - Live tenant-scoped counts and badges (`Lớp học` total count pill, `Tin nhắn` unread red badge / collapsed rail red dot, `Lịch` upcoming sessions count pill) and `"Mới"` (`New`) feature badge on `Lavie AI`.
4. **Help & Shortcuts (`Trợ giúp`) and Account Footer Popover (`ChevronsUpDown`)**: Dedicated in-app keyboard shortcut & feature quick-start dialog, plus a portalled account popover menu at the sidebar footer (Account Settings, Language `vi`/`en`, Notifications when enabled, Help, and Sign Out) alongside `SystemSettingsCard`.

## 2. Decision

### D1. Scoped App-Shell Theme Switching (`tutorhub.theme`)

1. Introduce a lightweight `ThemeProvider` / `useTheme` module (`apps/web/src/app/theme.tsx`) storing only the UI theme preference (`"light"` | `"dark"`, default `"light"`) in `localStorage` under `THEME_STORAGE_KEY = "tutorhub.theme"` (removing the key when reset to default `"light"`). Zero user or tenant PII is stored.
2. Apply `data-theme="dark"` onto `document.documentElement` (`<html>`) **only while `AppShell` is mounted** (cleaning up on `AppShell` unmount):
   - Mounting on `document.documentElement` ensures portalled Radix primitives (`Dialog`, `Menu`, `Select`, `Tooltip`, `Toast`) and native scrollbars (`color-scheme: dark`) match the active theme.
   - Cleaning up on `AppShell` unmount preserves the intentional light-canvas design of public authentication routes (`/sign-in`, `/account-link`, `/complete-registration`) and avoids interfering with standalone dark media studio routes (`/app/classrooms/:classId/room`, `/app/media/spaces/...`) that manage their own `data-theme="dark"` surface scope.
3. Expose the theme toggle both as the sidebar `role="switch"` row (`Chế độ tối`) and in `SystemSettingsCard` (`Thiết lập > Hệ thống`) so both controls stay synchronized.

### D2. Global Search & Command Dialog (`Ctrl/⌘ + K`) and Sidebar Toggle Shortcut (`Ctrl/⌘ + B`)

1. Clicking the sidebar search bar/icon or pressing `Ctrl/⌘ + K` inside `AppShell` opens a lazy-loaded `WorkspaceCommandDialog` built on `@tutorhub/ui` `Dialog` primitives (zero new third-party runtime dependencies):
   - Instant client-side Vietnamese diacritic-insensitive filtering across permitted routes, `Lớp học` filter views, and shell actions (toggle dark mode, collapse/expand sidebar, open Help).
   - Server-authorized workspace search (`useHomeSearch` -> `searchAuthorizedResources`, strictly bounded by `active_tenant.id` and `>= 2` characters) when an active workspace exists; concealed automatically on tenantless sessions (`AUTH-09B`) or when `shouldConcealTenantScopedData` applies.
   - **Lavie Studio coexistence**: When `isLaviePath(location.pathname)` and `lavieEnabled` are true, the global `Ctrl/⌘ + K` listener yields to `LavieWorkspace`'s thread/artifact search shortcut, while clicking the sidebar's Search control still opens `WorkspaceCommandDialog`.
2. Pressing `Ctrl/⌘ + B` on desktop (`!isCompact`) toggles `AppSidebar` collapsed state **only when** no modal dialog (`.th-dialog-content`) is open and focus is NOT inside an editable target (`input`, `textarea`, `select`, `[contenteditable="true"]`, or code editor `.cm-editor`), preserving `Ctrl/⌘ + B` Bold formatting in rich chat composers.

### D3. Cache-First Tenant-Scoped Sidebar Counts, Sub-Navigation, Help, and Account Menu

1. **Zero unsolicited fetch regressions**: Sidebar counts (`Lớp học` count, `Tin nhắn` unread count + collapsed dot, `Lịch` upcoming count) read passively from `QueryClient`'s cache (`useSidebarCounts`, staying in instant sync with `DashboardPage`, `ClassroomListPage`, and `ConversationsPage` without firing background requests from `AppShell` on unrelated routes), preserving fail-closed route-guard invariants (`expect(fetchMock).not.toHaveBeenCalled()` on forbidden/disabled routes), deterministic E2E route network budgets, and tenant isolation (`advancePrincipalGeneration` / `activeTenant.id` query keys).
2. **Accessible badge & link semantics**: Badges, count pills, and the `"Mới"` tag attach via visually-hidden `aria-describedby` (never mutating the link's accessible name), and the `Lớp học` row pairs a primary `<Link to="/app/classrooms">` with a dedicated disclosure `<button>` for its sub-links (`all`, `active`, `archived`) synced to `ClassroomListPage` via `?filter=`.
3. **Help Dialog & Account Popover**: `Trợ giúp` opens a lazy-loaded `SidebarHelpDialog` (keyboard shortcuts + feature quick-starts + connection status), and `.app-sidebar__footer` opens a portalled Radix `Menu` (Account Settings, quick `vi`/`en` switch, Notifications when enabled, Help, and `session.signOut()`).

## 3. Consequences

- Users gain 100% visual and functional parity with the SaaS sidebar specification (`TutorHub – Sidebar SaaS mới.html`) across expanded, collapsed icon-rail, mobile drawer, light, dark, `forced-colors`, and `prefers-reduced-motion` modes.
- Bundle budgets (`entryRawBytes <= 786,432 B`, `workspaceIncrementalGzipBytes <= 92,160 B`) remain protected by lazy-loading `WorkspaceCommandDialog` and `SidebarHelpDialog` on demand.
- **Follow-up dimension refinement ([ADR-0055](0055-ui-icon-size-token-scale-and-compact-sidebar-dimensions.md))**: Expanded desktop sidebar width is standardized at `240px` (`15rem`, previously `272px` / `17rem`) across all desktop viewports, and collapsed rail keys (`>= 681px`) use a tighter `34px` height on a `36px` pitch (`10px` group gap) for denser vertical rhythm.
