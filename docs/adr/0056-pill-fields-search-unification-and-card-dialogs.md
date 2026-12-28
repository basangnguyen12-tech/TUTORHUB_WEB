# ADR-0056: Pill Form Fields, Shared `SearchField` / Search-Mode Hooks, and Unified Card Dialogs & Drawers

- **Status**: Accepted
- **Date**: 2026-12-28
- **Deciders**: Project Owner, Antigravity (Architect / Gatekeeper)
- **Related**: [ADR-0009](0009-design-system-foundation.md), [ADR-0051](0051-self-hosted-inter-variable-ui-typography.md), [ADR-0052](0052-app-shell-theme-command-search-and-saas-sidebar.md), [ADR-0055](0055-ui-icon-size-token-scale-and-compact-sidebar-dimensions.md), [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) §3.3

## Context

1. **Fragmented input shapes and search bars across tabs**: While `/sign-in` and the `/app/messages` search bar & `"Bắt đầu trò chuyện trực tiếp"` dialog adopted clean pill inputs (`999px`) with ink focus borders, form fields and search inputs across Overview, Classrooms, Calendar, Lavie AI, Workspace, and Settings remained `4–8px` rectangular boxes with inconsistent border, background, clear-button (`✕`), and Escape-key behavior.
2. **61 divergent dialogs and Calendar drawers**: Confirmation modals, creation forms, and Calendar drawers across features duplicated custom header layouts, mixed blue/grey rectangular footer buttons, and occasionally suffered mobile (`375px`) horizontal overflow (Join Class, Quick Invite) or low button-text contrast (`"Thu hồi"` danger action in Workspace Members).

## Decision

### 1. Neutral Field & Dialog Tokens (`@tutorhub/design-tokens/src/tokens.css`)

- Add `--radius-xl: 20px` (matching the end-cap curve of a `40px` pill) for dialogs, floating card drawers, and multi-line `<textarea>` controls.
- Define light and `[data-theme="dark"]` neutral ink/field/dialog tokens (`--neutral-ink`, `--neutral-muted`, `--neutral-line`, `--neutral-line-strong`, `--neutral-hover`, `--neutral-selected`, `--neutral-primary`, `--neutral-primary-hover`, `--neutral-primary-ink`, `--field-fill`, `--field-line`, `--field-line-strong`, `--dialog-line`, `--shadow-dialog`), verified by `scripts/check-design-token-contrast.mjs` (`26/26` light/dark pairs meeting WCAG AA `>= 4.5:1`).

### 2. Centralized Pill Controls & Card Dialogs (`@tutorhub/ui`)

- **Form fields (`.th-field__control`, `.th-select`)**:
  - Single-line inputs, selects, date/time fields, and file inputs render as `40px`-high pills (`44px` inside dialogs) with `--field-fill` background and `1px solid var(--field-line)` border; `<textarea>` uses `--radius-xl` (`20px`).
  - Focus shifts the border directly to `--neutral-ink` (`--color-danger` when invalid) without an outer ring; `@media (forced-colors: active)` restores an explicit `2px solid Highlight` outline and native `<select>` appearance.
  - Composite inputs (with leading icons, prefixes, or inline trailing buttons) place the pill surface on the wrapper and track `:focus-within`.
- **Card Dialogs & Floating Drawers (`DialogContent`, `DrawerContent`)**:
  - `DialogContent` accepts `icon?: ReactNode` and `size?: "md" | "lg"` (`440px` default, `600px` for side-by-side form rows). When `icon` is provided, it renders in a `40px` decorative circular badge (`aria-hidden="true"`) above the title and marks `.th-dialog-content--card`.
  - Using `:where(.th-dialog-content:not(.th-drawer-content), .th-dialog-content--card)` (zero extra specificity so feature classes still override cleanly), dialog buttons render as pills (`--radius-full`) with one ink primary CTA (`--neutral-primary`), hairline secondary actions, and high-contrast `danger` actions.
  - `DrawerContent` with `icon` slides in as the same `--radius-xl` floating card inset `12px` (`--space-3`) from viewport edges; page-embedded drawers without `icon` (`ChatBoardPanel`, live classroom tools) retain their panel geometry.
- **Explicit visual exceptions**: **Create Class** and **Join/Start Room** primary CTAs across Classrooms, Class Detail, Overview, and the Create Class dialog use solid emerald `#15803d` (hover `#166534`) with white text in both themes; `/sign-in` retains its brand emerald CTA accent; and live classroom / prejoin studio surfaces retain their dark studio palette and focus ring on top of pill field geometry.

### 3. Shared `SearchField` & Search-Mode State (`apps/web/src`)

- Introduce `SearchField` (`apps/web/src/components/SearchField.tsx`) and `useSearchMode` / `useAppliedSearch` (`apps/web/src/app/searchMode.ts`) so search inputs across Messages, Overview, Classrooms, Calendar, and panels share one pill structure, active ink border, `✕` clear button, `Escape` handling, and `300ms` debounced URL/server synchronization without racing in-flight keystrokes.

## Consequences

- **Positive**: Every single-line input, select, search bar, and 61 confirmation/form dialogs + Calendar drawers across TutorHub V2 share one cohesive visual language controlled from `@tutorhub/design-tokens` and `@tutorhub/ui`, fixing mobile dialog overflow and danger-button contrast while keeping the initial bundle within budget.
- **Follow-ups**:
  1. Optional separate pass if the Project Owner chooses to convert standalone page buttons (outside dialogs/toolbars, e.g. `"Áp dụng"`, `"Lưu thay đổi"`) from `6–8px` rounded rectangles to pills.
  2. Standalone test-only cleanup in `e2e/` for 7 older mock-fixture specs whose route stubs predate recent shell/API updates.
