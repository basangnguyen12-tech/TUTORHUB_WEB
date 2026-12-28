# ADR 0051: Self-hosted Inter Variable as unified UI typography

- Status: Accepted
- Date: 2026-12-06
- Scope: `UI-FONT-INTER-01` — `@tutorhub/design-tokens` (`tokens.css`, `fonts.css`), `apps/web`, `.storybook`, `ClassroomRoomStage.css` typography unification, and `SIL OFL 1.1` attribution
- Updates: [ADR-0009](0009-design-system-foundation.md), [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md), [CALENDAR_PRODUCT_TECHNICAL_DESIGN.md](../CALENDAR_PRODUCT_TECHNICAL_DESIGN.md)

## 1. Context

TutorHub V2 originally configured `--font-family-sans` in `packages/design-tokens/src/tokens.css` as a system-only font stack led by `Aptos, "Segoe UI Variable Text", "Segoe UI", ...` without bundling a webfont, while `apps/web/src/pages/ClassroomRoomStage.css` later overrode `--font-family-sans` inside the live classroom room and its dark portals with an Apple-first stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Inter", ...`).

Empirical testing in Chromium (`Playwright 1.61.1`) on Windows 11 exposed four concrete defects:

1. **`Aptos` is unreachable in web browsers on Windows 11**: `Aptos` resides only inside Microsoft Office's private CloudFonts cache (`%LOCALAPPDATA%\Microsoft\FontCache\4\CloudFonts`) and is not registered as a system font visible to Chromium/Edge/Firefox. Consequently, Windows renders `Segoe UI Variable`, macOS/iOS renders `SF Pro`, and Android/Linux renders `Roboto`/`Noto Sans`, making line wrapping, pill widths, and visual density inconsistent across operating systems.
2. **Intermediate weights (`550 / 650 / 750`) collapsed on Windows while ~490 hardcoded `font-weight` rules drifted across 14 numeric values**: Measuring a 24px test string on Windows showed `500`, `550`, and `600` rendering at the exact same width (`417.75px`), and `650`, `700`, `750`, and `800` collapsing to the exact same width (`432.00px`). Meanwhile, only 22 CSS rules referenced `var(--font-weight-*)` whereas ~490 CSS declarations across `apps/web/src` and `packages/ui/src` hardcoded 14 distinct numeric weights (`400`, `500`, `550`, `600`, `620`, `650`, `680`, `700`, `720`, `750`, `760`, `800`×23, `850`×1, plus two `@font-face` `100 900` descriptors in `notoEmojiFont.css`). Switching to a true `wght 100–900` variable font without normalizing those hardcoded values would suddenly render `750–850` at heavy display thickness and visibly bloat the interface.
3. **Split typography inside one product**: Moving between Dashboard/Calendar/Messages/Lavie (`Segoe UI Variable` on Windows, `SF Pro` on macOS) and the Classroom Room (`-apple-system` / `SF Pro` override) changed typographic voice mid-session, while `SF Pro` is neither available on Windows nor licensed for web embedding.
4. **Minor monospace token drift**: Several rules in `apps/web/src/styles.css` and `apps/web/src/pages/ClassroomPages.css` hardcoded `ui-monospace, "Cascadia Code", Consolas, monospace` instead of `var(--font-family-mono)`, and `apps/web/src/components/TenantSchoolSSOPanel.css` referenced a non-existent `var(--font-mono, ...)` token.

## 2. Decision

### D1. Unified Self-Hosted UI Sans-Serif (`Inter Variable`) & System Monospace

1. Standardize `--font-family-sans` in `packages/design-tokens/src/tokens.css` around self-hosted **`Inter Variable`** with a metric-adjusted local fallback and OS system fallbacks:
   ```css
   --font-family-sans:
     "Inter Variable", "Inter Variable Fallback", "Segoe UI Variable Text",
     "Segoe UI", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
     sans-serif;
   ```
   Remove `Aptos` from the token stack.
2. Keep `--font-family-mono` as an unbundled system monospace stack (`"Cascadia Code", "SFMono-Regular", Consolas, "Liberation Mono", monospace`), and clean up hardcoded monospace stacks in `apps/web/src/styles.css`, `apps/web/src/pages/ClassroomPages.css`, and the `var(--font-mono)` typo in `apps/web/src/components/TenantSchoolSSOPanel.css` to reference `var(--font-family-mono)`.

### D2. Unify Classroom Room Typography onto `--font-family-sans`

Remove the local `--font-family-sans` override in `apps/web/src/pages/ClassroomRoomStage.css` (`lines 38–41`) while preserving all room motion and Liquid Glass material tokens (`--room-ease-spring`, `--room-press-scale`, `--room-glass-*`). The live classroom room, drawers, and menus inherit the unified `"Inter Variable"` token stack.

### D3. Packaging, Delivery, Metric Fallback, and Licensing

1. Add `@fontsource-variable/inter` pinned to an **exact version** (no `^` or `~`, locked in `pnpm-lock.yaml`) as a dependency of `@tutorhub/design-tokens` (`packages/design-tokens/package.json`).
2. Expose a dedicated stylesheet `@tutorhub/design-tokens/fonts.css` (`packages/design-tokens/src/fonts.css`) separate from `tokens.css`:
   - Keeping `@font-face` rules out of `tokens.css` preserves fast CSS-variable-only parsing in `scripts/check-design-token-contrast.mjs` and Vitest/JSDOM suites.
   - Import `@tutorhub/design-tokens/fonts.css` immediately before `@tutorhub/design-tokens/tokens.css` in real visual entrypoints (`apps/web/src/main.tsx`, `apps/web/src/p4-11-physical.tsx`, `apps/web/src/p5-15-physical.tsx`, `.storybook/preview.ts`, and standalone Playwright visual harnesses that assert rendered typography).
   - Import the variable weight axis (`wght.css` / `index.css`, and `wght-italic.css` if provided with `unicode-range` subsets in the pinned package so italic rich-text/Markdown renders true italics on demand without faux-oblique distortion).
   - Vite bundles the `.woff2` files as hashed same-origin static assets (`/assets/*.woff2`), satisfying `font-src 'self'` in `apps/web/public/_headers` with **zero requests to `fonts.googleapis.com` or `fonts.gstatic.com`**. Browser `unicode-range` subsetting downloads only the subsets actually used on page (`latin`, `vietnamese`, `latin-ext` on demand).
3. Declare `@font-face { font-family: "Inter Variable Fallback"; ... }` in `packages/design-tokens/src/fonts.css` across three weight bands (`100 549`, `550 649`, `650 900` — required because `apps/web/src/styles.css` sets `font-synthesis: none`) backed by `local("Segoe UI")` / `Semibold` / `Bold` and `local("Arial")` with calibrated `size-adjust`, `ascent-override`, `descent-override`, and `line-gap-override` so `font-display: swap` introduces near-zero Cumulative Layout Shift (CLS).
4. Record attribution for **Inter** (`Copyright 2016 The Inter Project Authors`, **SIL Open Font License 1.1**, pinned at `@fontsource-variable/inter@5.3.0`) in both `THIRD_PARTY_NOTICES.md` and `apps/web/public/THIRD_PARTY_NOTICES.txt` following the [ADR-0047](0047-sticker-packs-and-message-embeds.md) self-hosted font precedent.

### D4. Standardized Weight Scale (`400 / 500 / 600 / 700`) & Codebase-Wide CSS Normalization

1. Standardize semantic weight tokens in `packages/design-tokens/src/tokens.css` to four clean steps matching Linear's Inter Variable hierarchy (`400 / 510 / 590 / 680`), merging `--font-weight-dialog-action` into `--font-weight-medium` and banning weights `>= 800`:
   ```css
   --font-weight-regular: 400;
   --font-weight-medium: 500;
   --font-weight-semibold: 600;
   --font-weight-bold: 700;
   ```
   - **Updated (`TYPE-CALM-01`, 2026-12-28)**: Headings follow an inverse size-to-weight calm hierarchy via `--heading-*` tokens in `packages/design-tokens/src/tokens.css` and `:where(h1)` / `:where(h2, h3, h4, h5, h6)` defaults in `apps/web/src/styles.css` (preventing unstyled headings from falling back to browser `700` bold):
     - Page titles & hero greetings (`h1`): `--heading-page-size` (`1.625rem` / `26px`, stepping down to `--heading-page-size-sm: 1.375rem` / `22px` at `<= 680px`), `--heading-page-weight: var(--font-weight-regular)` (`400`), `--heading-page-tracking: -0.01em` (Overview next-session title `20px` at `400`).
     - Section headings (`h2`–`h6`, `--heading-section-size: 1rem` / `16px`) and class/card titles: `--heading-section-weight: var(--font-weight-medium)` (`500`).
     - `600` (`--font-weight-semibold`) is reserved for dialog titles, buttons, pills, table headers, and compact labels; `700` (`--font-weight-bold`) is reserved strictly for large numerals/KPIs, inline semantic emphasis (`<strong>`/`<b>`), `<= 10px` micro-labels (such as `9px` file-extension badges), and `/sign-in`'s brand marketing headline (Lavie Markdown responses also retain their prose heading hierarchy).
   - Remove `--font-weight-dialog-action` and point dialog button rules (`packages/ui/src/styles.css`, `ClassroomFilesTool.css`) to `var(--font-weight-medium)`.
2. **Mandatory codebase-wide migration in the same task**: Convert all ~490 hardcoded numeric `font-weight` declarations across UI stylesheets in `apps/web/src/**/*.css` (excluding `@font-face { font-weight: 100 900; }` range descriptors in `apps/web/src/features/media/notoEmojiFont.css`) and `packages/ui/src/**/*.css` to `var(--font-weight-*)`:
   - `400` → `var(--font-weight-regular)`
   - `500`, `550` → `var(--font-weight-medium)`
   - `600`, `620`, `650` → `var(--font-weight-semibold)`
   - `680`–`850` (`680`, `700`, `720`, `750`, `760`, `800`, `850`) → `var(--font-weight-bold)` (`700`) as ceiling, with manual contextual review of every `>= 800` and dense `700+` UI rule so ordinary controls/subheadings step down to `var(--font-weight-semibold)` (`600`) rather than appearing overly heavy in Inter Variable.
   - Verify via before/after visual comparison across Dashboard, Calendar, Messages, Classroom Room, and Lavie (`vi`/`en`, light/dark).

### D5 & D6. Explicit Boundaries (Unchanged Surfaces)

- **Emoji & composer caret mirror ([ADR-0047](0047-sticker-packs-and-message-embeds.md))**: `"TutorHub Noto Emoji", var(--font-family-sans)` remains unchanged so emoji codepoints use COLRv1 Noto Emoji while letters/digits use `Inter Variable`, keeping `.conversation-composer textarea` and `.conversation-composer__mirror` 1:1 aligned.
- **Sandboxed / exported documents & canvas**: Lavie's isolated iframe sandbox (`lavieSandboxDocument.ts`), print frame (`LaviePrintFrame.tsx`), DOCX/PDF/HTML artifact exports (`lavieArtifactExport.ts`), code sandbox runner documents, and Excalidraw whiteboard canvas fonts remain untouched.
- **Editorial serif headings**: Deferred out of scope; Calendar and Lavie headings continue using `--font-family-sans` unless a future ADR approves a self-hosted Vietnamese-capable serif.

## 3. Alternatives Considered

- **Be Vietnam Pro**: Clean Vietnamese diacritics and `SIL OFL 1.1` license, but lacks both a variable weight axis (requiring multiple static `.woff2` files and losing `550/650/750` fidelity) and equal-width `tabular-nums` digits (`"1111"` measures `24.64px` vs `"0000"` at `43.27px`), which breaks alignment in Calendar time grids, classroom timers, grade tables, and chat timestamps.
- **System-only font stack (`Segoe UI Variable` / `SF Pro` / `Roboto`) with static weights `400/600/700`**: Zero font bytes, but perpetuates cross-OS layout drift, still collapses weights on browsers/OSes where variable optical sizing differs, and leaves Windows vs macOS UI looking noticeably different.
- **Manual `.woff2` check-in under `apps/web/public/fonts/` with custom Python/fontTools build script**: Necessary for `TutorHub Noto Emoji` ([ADR-0047](0047-sticker-packs-and-message-embeds.md)) because custom COLRv1 codepoint exclusion was required, whereas `@fontsource-variable/inter` already ships standard WOFF2 `unicode-range` subsets cleanly managed and integrity-hashed in `pnpm-lock.yaml`.

## 4. Consequences

- Every TutorHub V2 web surface shares one predictable, crisp Vietnamese-ready typeface with a disciplined `400 / 500 / 600 / 700` token-driven weight hierarchy (no `>= 800` weight bloat) and `tabular-nums` alignment across all operating systems.
- Initial cold load fetches ~2–3 small WOFF2 subsets (`latin` + `vietnamese`, plus `latin-ext` when needed) from same-origin `/assets/*.woff2` with immutable caching and zero third-party network leakage.
- Playwright visual regression baselines in `apps/web/e2e/calendar-route.spec.ts-snapshots/` and the classroom font assertion in `e2e/p4-05-classroom-shell.spec.ts` must be updated in lockstep with the token switch.
