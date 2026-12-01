# Planner on a Product Layout Implementation Plan

## Overview

Replace the starter-era presentation of the signed-in planner (`/dashboard`) with one dark, Material-style page that works on a phone. The page gets a shared product frame (Material-style tokens, Roboto, an app bar) and a responsive layout: two panes on wide screens, one column in task order on phones with a pinned search button. Each matched window leads with its verdict. No ride-planning behavior changes (MS-04). The frame built here is what S-02, S-03 and S-04 reuse.

## Current State Analysis

- The document shell is still the starter: `Layout.astro` falls back to the title "10x Astro Starter", has no dark class, no font, and a viewport meta without `initial-scale` (`src/layouts/Layout.astro:10,16`).
- `Topbar.astro` is a bare email + "Dashboard" + "Sign out" strip (`src/components/Topbar.astro`). It is also used by `Welcome.astro:28`, which S-02 removes, so it must stay until then.
- `dashboard.astro` wraps everything in one `max-w-2xl` glass card on a purple-blue gradient (`bg-cosmic`, `bg-white/10`, `backdrop-blur-xl`) (`src/pages/dashboard.astro:8-21`).
- `RideSearch.tsx` stacks `SavedRoutesPanel` → `RideSearchForm` → `RideSearchResults` in a single column (`src/components/ride-search/RideSearch.tsx:26-38`). The form puts criteria selects before the map (`RideSearchForm.tsx:143-205`) and the map is a fixed `h-72` (`RoutePicker.tsx:356`).
- Visual styling is hardcoded per file (`bg-white/10`, `text-blue-100/80`, `purple-*`) and duplicated: `controlBase`/`controlClass` in `RideSearchForm.tsx:31-35` and `SavedRoutesPanel.tsx:31-39`; `actionButtonClass` in `RoutePicker.tsx:52-53` and `SavedRoutesPanel.tsx:34-35`.
- Results lead with the hourly 4-column table; the verdict and summary come after it (`RideSearchResults.tsx:70-112`), which is the readability problem on a phone.
- `global.css` carries shadcn tokens only (light `:root`, unused `.dark`). The `dark` class is never applied (`src/styles/global.css:5-73`).
- Auth pages (`signin.astro`, `signup.astro`, `confirm-email.astro`) and `Welcome.astro` use `bg-cosmic` and the same glass look. They belong to S-02 and S-03 and keep working untouched.
- No test runner exists (parked in the roadmap). Verification is `npm run lint`, `npm run build` and manual checks.

## Desired End State

A signed-in rider opens `/dashboard` and sees a dark Material-style page with a "Velo Window" app bar.

- On a wide screen: left pane holds the map, the criteria and the "Find ride windows" button; right pane shows the results, then the saved routes.
- On a phone: one column in this order: map, criteria, results, saved routes. The search button is pinned to the bottom of the screen while the form is in view. When a search finishes, the page scrolls the results into view.
- Each matched window card leads with its time range, a Go/Caution/No-go chip and the summary, then route advice and style tips, with the hourly table last.
- Every search, route, and saved-route interaction behaves exactly as before.

Verify with `npm run lint`, `npm run build`, the palette grep in each phase, and the manual checks at 375, 768 and 1280 px.

### Key Discoveries:

- `RideSearch.tsx` already owns all three regions, so the two-pane grid belongs there; `dashboard.astro` only supplies the page container and heading.
- Putting the submit bar inside the `<form>` as `sticky bottom-0` pins it while the form is on screen and releases it into normal flow after the form, so results follow directly. No `position: fixed` and no keyboard-resize workaround is needed.
- `RoutePicker` already isolates the map in a stacking context (`relative isolate`, `RoutePicker.tsx:356`), so a pinned bar above it will not fight Leaflet's z-indexes.
- shadcn components consume `--primary`, `--background` and the other semantic tokens, so remapping those under `.dark` restyles `Button` without editing it.
- `Topbar.astro` is shared with `Welcome.astro`; deleting it now would break the home page until S-02.

## What We're NOT Doing

- No new ride-planning behavior, API changes, schema changes or data changes (MS-04).
- No home page change (S-02), no sign-in/sign-up/confirm-email restyle (S-03). They keep rendering with their current look on the new dark body.
- No deep redesign of the saved-routes panel (S-04): its structure, state and behavior stay as they are. Only its slot in the layout and its colors/controls are aligned to the new tokens.
- No Material component library (MUI or Material Web) and no light theme or theme switcher; the app is dark only.
- No dark map tiles or tile provider change; Leaflet keeps the OpenStreetMap tiles.
- No test runner, visual regression suite or error tracker (parked in the roadmap).
- No sticky top app bar; it scrolls away so the phone keeps its height for the form.

## Implementation Approach

Build the frame first so every later edit consumes tokens instead of hardcoded colors. Phase 1 adds the Material token layer, Roboto, the `dark` class, the viewport fix, the "Velo Window" title fallback, the new `AppBar.astro` and a shared field-styles module. It also swaps `Topbar` for `AppBar` on the dashboard so the frame is verifiable straight away. Phase 2 restructures the planner page: the responsive grid, the map-first form with the pinned search bar, the map restyle, and the saved-routes panel's slot and color alignment. Phase 3 rebuilds the result cards verdict-first, adds the idle and error treatment, and adds the phone scroll-into-view, then does the final width pass.

The app bar is a component (`AppBar.astro`) that pages opt into, not something `Layout.astro` renders. Welcome and the auth pages have their own full-screen compositions and would otherwise get a double header; S-02 and S-03 add the app bar to their pages when they restyle them.

## Phase 1: Material foundation and app bar

### Overview

Establish the dark Material-style token layer, font, document-level settings, the app bar and the shared field/button styles. The dashboard gets the app bar so the frame can be checked before the layout work starts.

### Changes Required:

#### 1. Material tokens and dark base

**File**: `src/styles/global.css`

**Intent**: Make the app dark-only with a Material 3 style dark palette (violet primary, so the existing purple identity carries over) and tonal surface elevation. Existing shadcn semantic tokens are remapped to the Material values so `Button` and other shadcn parts restyle with no edits, and the missing Material roles are added as new Tailwind colors.

**Contract**: Remap `--background`, `--foreground`, `--card`, `--primary`, `--primary-foreground`, `--border`, `--input`, `--ring`, `--destructive` and `--muted-foreground` under `.dark` to the Material palette. Add new tokens exposed through `@theme inline` as Tailwind colors: `surface`, `surface-container`, `surface-container-high`, `on-surface`, `on-surface-variant`, `outline`, `outline-variant`, `primary-container`, `on-primary-container`, and tonal `success-container` / `on-success-container`, `warning-container` / `on-warning-container`, `error-container` / `on-error-container` (used for the verdict chips and error states). Set `color-scheme: dark` and a Roboto font family on the base layer. Keep the `bg-cosmic` utility (auth pages and Welcome still use it).

#### 2. Document shell

**File**: `src/layouts/Layout.astro`

**Intent**: Turn the starter shell into the Velo Window document: dark mode on, Roboto loaded, correct mobile viewport, correct title fallback.

**Contract**: `<html class="dark">`; `import "@fontsource-variable/roboto"`; viewport meta `width=device-width, initial-scale=1, viewport-fit=cover`; `<meta name="theme-color">` set to the dark surface; the title default changes from "10x Astro Starter" to "Velo Window". The `missingConfigs` banners stay as they are.

#### 3. Font dependency

**File**: `package.json` (and the lockfile)

**Intent**: Self-host Roboto so there is no third-party font request at runtime.

**Contract**: Add `@fontsource-variable/roboto` to `dependencies`.

#### 4. App bar

**File**: `src/components/AppBar.astro` (new)

**Intent**: One shared top app bar for every slice. Signed in: the "Velo Window" wordmark on the left, account email (hidden on phones) and "Sign out" on the right. Signed out: the wordmark and "Sign in" / "Sign up" links. S-02 and S-03 reuse it unchanged.

**Contract**: Reads `Astro.locals.user` like `Topbar.astro`. Sign out is a `POST` form to `/api/auth/signout` (existing endpoint). The wordmark links to `/dashboard` when signed in and to `/` when signed out. Touch targets are at least 44 px. Styled with the new tokens through `cn()` where classes are conditional. Not sticky.

#### 5. Shared field styles

**File**: `src/components/ui/field-styles.ts` (new)

**Intent**: Replace the duplicated `controlClass` and `actionButtonClass` strings with one tokenized source that the form, the map controls and the saved-routes panel import.

**Contract**: Exports `controlClass(hasError?: boolean)` (outlined text-field style, 44 px tall, visible focus ring, error state), `actionButtonClass` (outlined secondary button style), and a label class for field labels. Built with `cn()`. No component imports it yet in this phase beyond what Phase 2 wires up.

#### 6. Dashboard frame swap

**File**: `src/pages/dashboard.astro`

**Intent**: Use the app bar and the dark body now so the frame is visible before the layout phase.

**Contract**: Replace `<Topbar />` with `<AppBar />`; remove the `bg-cosmic` wrapper in favor of the token background. The inner card and `RideSearch` stay as they are until Phase 2. `Topbar.astro` is not deleted (still used by `Welcome.astro`; S-02 removes both).

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- The font dependency is declared in the manifest and the lockfile: `rg "fontsource-variable/roboto" package.json package-lock.json`

#### Manual Verification:

- Signed in at `/dashboard`: dark background, "Velo Window" app bar with email and "Sign out", Roboto text; the browser tab title still reads "Ride planner"
- At 375 px the app bar fits on one line, the email is hidden, "Sign out" is reachable and its tap target is at least 44 px
- Signed out: `/auth/signin` and `/auth/signup` still render and submit with no layout break on the new dark body, and the home page still renders

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Planner page layout

### Overview

Restructure the page: a two-pane grid on wide screens and a single column in task order on phones, with the map first, the criteria second and a pinned search button. Restyle the form, the map and the saved-routes panel's colors with the tokens.

### Changes Required:

#### 1. Page container and heading

**File**: `src/pages/dashboard.astro`

**Intent**: Give the page a wide responsive container and a compact Material headline instead of the single narrow glass card.

**Contract**: Container roughly `max-w-6xl` with responsive padding. Keep the `h1` "Ride planner" and its description; drop the gradient-text and glass styling. `<RideSearch client:load />` stays the single island.

#### 2. Two-pane grid

**File**: `src/components/ride-search/RideSearch.tsx`

**Intent**: Lay out the three regions the component already owns as the agreed arrangement, without changing any state or handler.

**Contract**: DOM order is the form, then the results, then the saved-routes panel. From `lg` up: a two-column grid with the form in the left column and the results then the saved-routes panel stacked in the right column (visual order equals DOM order, so tab order is the visual order). Below `lg`: one column in that same order. Panels are `surface-container` cards. No change to `useRideWindowSearch`, `handleSelectSaved`, props or state.

#### 3. Map-first form with pinned search bar

**File**: `src/components/ride-search/RideSearchForm.tsx`

**Intent**: Put the route first (it is the main input), then the criteria, with the search button pinned on phones.

**Contract**: Render order becomes `RoutePicker`, then day/time selects, then wind/temperature selects, then the submit bar. The submit bar is a `sticky bottom-0` container inside the `<form>` below `lg`, with a surface background, a top outline and `pb-[env(safe-area-inset-bottom)]`; at `lg` and up it is static. `SelectField` and the submit `Button` use tokens and the shared `controlClass`; the button is a filled, pill-shaped primary. Validation, `FitTaggedError` handling and `onSearch` are unchanged. Remove `scheme-dark` and the `bg-slate-900` option classes in favor of tokens.

#### 4. Map sizing and restyle

**File**: `src/components/ride-search/RoutePicker.tsx`

**Intent**: Make the map a proper first-class region and bring its chrome onto the tokens.

**Contract**: Replace the fixed `h-72` with a responsive height that grows with the viewport (for example `h-72 sm:h-96 lg:h-[28rem]`). Use the shared `actionButtonClass` and label class; status and error text use `on-surface-variant` / `error` tokens. Marker fills and the route line color are updated to the Material palette (Start and Turnaround stay distinguishable from each other and from the line); marker and line behavior, the `relative isolate` wrapper, the className-free Leaflet container node and all effects stay as they are.

#### 5. Saved-routes panel: slot and color alignment only

**File**: `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: Make the panel look coherent in the new layout without taking S-04's work: swap its duplicated local style constants for the shared ones and its inline starter-palette classes for tokens.

**Contract**: Delete the local `controlBase`, `controlClass` and `actionButtonClass` and import them from `@/components/ui/field-styles`. Replace `text-blue-100/*`, `bg-white/*`, `border-white/*`, `purple-*` and red/emerald text classes with token classes. Selected-route highlight uses `primary-container`. No change to JSX structure, state, handlers, copy or the hooks it uses.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- No starter-palette utilities remain in the planner form, map, saved panel or page: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|bg-slate-900" src/components/ride-search src/pages/dashboard.astro` returns no matches (the results component is covered in Phase 3)

#### Manual Verification:

- At 1280 px the map, criteria and "Find ride windows" are in the left pane; the results area and then saved routes are in the right pane
- At 375 px the page is one column in this order: map, criteria, search button, results, saved routes; the button stays pinned to the bottom of the screen while the form is on screen, then settles into normal flow after the form
- With a field focused on a phone-sized viewport (and on a real phone if available), the pinned button does not hide the focused field or the on-screen keyboard's target field
- No regression: place a start and a turnaround, drag a marker, "Use my location", "Clear route", run a search, load a saved route, and save, edit and delete a saved route all behave as before
- Selects, inputs and buttons are readable on the dark surface, focus rings are visible, and Tab order follows the visual order

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Verdict-first results and phone reveal

### Overview

Rebuild the result cards so the assessment is read first, add the idle and error treatment, and bring the finished results into view on phones. Finish with the full-width check.

### Changes Required:

#### 1. Verdict-first window cards

**File**: `src/components/ride-search/RideSearchResults.tsx`

**Intent**: Lead each window with the answer the rider wants, then the detail. Content and copy stay identical; only order and presentation change.

**Contract**: Card order: time range, Go/Caution/No-go tonal chip (`success-` / `warning-` / `error-container` tokens) and the summary; then the "Verdict lowered because of headwind on one leg." note when `verdictAdjusted`; then route advice and style tips; then the hourly forecast table last, compact and still visible. The "recommendation unavailable" and "invalid output" notes, the no-match message, the location/fetched-at header and the error block (with its "Go to sign in" link) keep their copy, restyled with tokens. Add an idle state: a short placeholder that is only visible from `lg` up (hidden on phones) so the empty right pane is not blank. The `aria-live="polite"` wrapper stays.

#### 2. Scroll results into view on phones

**File**: `src/components/hooks/useScrollToResults.ts` (new) and `src/components/ride-search/RideSearch.tsx`

**Intent**: On a phone the pinned button sits above the results, so scroll them into view when a search finishes. Presentation only; search logic is untouched.

**Contract**: A hook taking the `RideSearchState` and a ref to the results wrapper. When the status changes to `success` or `error` (not on mount, not on `loading`), and the viewport is below `lg` (`matchMedia("(max-width: 1023px)")`), call `scrollIntoView({ block: "start" })` with `behavior: "smooth"` unless `prefers-reduced-motion: reduce` is set, in which case use `"auto"`. The results wrapper gets a `scroll-mt-*` offset. No effect from `lg` up.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- No starter-palette or hardcoded verdict colors remain anywhere in the planner components: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|bg-slate-900|emerald-400|amber-400|red-400" src/components/ride-search src/pages/dashboard.astro` returns no matches

#### Manual Verification:

- A matched window shows: time range, verdict chip and summary first; then route advice and tips; then the hourly table last; copy is identical to before
- Go, Caution, No-go, "verdict lowered", "recommendation unavailable", no-match, weather-unavailable and signed-out-session states are each legible on the dark surface (body text meets WCAG AA contrast, checked in browser devtools)
- At 375 px, tapping "Find ride windows" shows the results after the search finishes by scrolling them into view, for both a success and an error; nothing scrolls on first load or while loading; with reduced motion enabled the scroll jumps without animation
- At 1280 px nothing scrolls on search, and the right pane shows the idle placeholder before the first search; at 375 px no placeholder is shown
- Final pass at 375, 768 and 1280 px: no horizontal scroll, the whole flow works by keyboard alone, and nothing overlaps the map

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- None added. The repository has no test runner (parked in the roadmap) and this change has no logic to unit test. The existing `check:*` scripts cover libraries this change does not touch.

### Integration Tests:

- None added. `npm run lint` and `npm run build` are the automated gates, plus the palette greps in each phase.

### Manual Testing Steps:

1. Sign in, open `/dashboard` at 1280 px; place a start and a turnaround, set criteria, run a search, read the window cards.
2. Repeat at 375 px (browser device emulation, and a real phone if available); confirm the order, the pinned button, and the scroll to results.
3. Save a route, load it, edit it, delete it, at both widths.
4. Check the sign-in, sign-up and home pages still work on the dark body.
5. Tab through the whole page; toggle reduced motion and re-run a search on the phone width.

## Performance Considerations

Roboto Variable adds one self-hosted font file; the app bar and tokens add no runtime JavaScript. The scroll hook runs only when the search status changes. Leaflet remains lazy-loaded after mount.

## Migration Notes

None. No data, API or schema change. `Topbar.astro` stays until S-02 removes `Welcome.astro`; S-03 and S-02 adopt `AppBar.astro` on their pages.

## References

- Roadmap item S-01: `context/foundation/roadmap.md`
- PRD (mobile requirement and flow): `context/foundation/prd.md`
- Current planner shell: `src/pages/dashboard.astro:8-21`
- Region stacking: `src/components/ride-search/RideSearch.tsx:26-38`
- Duplicated styles: `RideSearchForm.tsx:31-35`, `SavedRoutesPanel.tsx:31-39`, `RoutePicker.tsx:52-53`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Material foundation and app bar

#### Automated

- [x] 1.1 Linting passes: `npm run lint` — 99fedb2
- [x] 1.2 Production build passes: `npm run build` — 99fedb2
- [x] 1.3 The font dependency is declared in the manifest and the lockfile: `rg "fontsource-variable/roboto" package.json package-lock.json` — 99fedb2

#### Manual

- [x] 1.4 Signed in at `/dashboard`: dark background, "Velo Window" app bar with email and "Sign out", Roboto text; the browser tab title still reads "Ride planner" — 99fedb2
- [x] 1.5 At 375 px the app bar fits on one line, the email is hidden, "Sign out" is reachable and its tap target is at least 44 px — 99fedb2
- [x] 1.6 Signed out: `/auth/signin` and `/auth/signup` still render and submit with no layout break on the new dark body, and the home page still renders — 99fedb2

### Phase 2: Planner page layout

#### Automated

- [x] 2.1 Linting passes: `npm run lint` — 3b76407
- [x] 2.2 Production build passes: `npm run build` — 3b76407
- [x] 2.3 No starter-palette utilities remain in the planner form, map, saved panel or page: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|bg-slate-900" src/components/ride-search src/pages/dashboard.astro` returns no matches (the results component is covered in Phase 3) — 3b76407

#### Manual

- [x] 2.4 At 1280 px the map, criteria and "Find ride windows" are in the left pane; the results area and then saved routes are in the right pane — 3b76407
- [x] 2.5 At 375 px the page is one column in this order: map, criteria, search button, results, saved routes; the button stays pinned to the bottom of the screen while the form is on screen, then settles into normal flow after the form — 3b76407
- [x] 2.6 With a field focused on a phone-sized viewport (and on a real phone if available), the pinned button does not hide the focused field or the on-screen keyboard's target field — 3b76407
- [x] 2.7 No regression: place a start and a turnaround, drag a marker, "Use my location", "Clear route", run a search, load a saved route, and save, edit and delete a saved route all behave as before — 3b76407
- [x] 2.8 Selects, inputs and buttons are readable on the dark surface, focus rings are visible, and Tab order follows the visual order — 3b76407

### Phase 3: Verdict-first results and phone reveal

#### Automated

- [x] 3.1 Linting passes: `npm run lint` — 7747639
- [x] 3.2 Production build passes: `npm run build` — 7747639
- [x] 3.3 No starter-palette or hardcoded verdict colors remain anywhere in the planner components: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|bg-slate-900|emerald-400|amber-400|red-400" src/components/ride-search src/pages/dashboard.astro` returns no matches — 7747639

#### Manual

- [x] 3.4 A matched window shows: time range, verdict chip and summary first; then route advice and tips; then the hourly table last; copy is identical to before — 7747639
- [x] 3.5 Go, Caution, No-go, "verdict lowered", "recommendation unavailable", no-match, weather-unavailable and signed-out-session states are each legible on the dark surface (body text meets WCAG AA contrast, checked in browser devtools) — 7747639
- [x] 3.6 At 375 px, tapping "Find ride windows" shows the results after the search finishes by scrolling them into view, for both a success and an error; nothing scrolls on first load or while loading; with reduced motion enabled the scroll jumps without animation — 7747639
- [x] 3.7 At 1280 px nothing scrolls on search, and the right pane shows the idle placeholder before the first search; at 375 px no placeholder is shown — 7747639
- [x] 3.8 Final pass at 375, 768 and 1280 px: no horizontal scroll, the whole flow works by keyboard alone, and nothing overlaps the map — 7747639
