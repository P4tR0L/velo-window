# Planner UI Contract Implementation Plan

## Overview

Bring the ride planner (`/`) onto one design-system contract: shadcn token names only (the Material token names are removed), repo components instead of class strings, one `focus-visible` treatment, map colours read from the tokens, and a `loading` state in the results panel. The palette values stay the same, except the verdict chips and the delete-confirm box, which move from solid containers to `/20` tints. No ride-planning behaviour changes. The change ends with a dev-only kitchen sink for the 7-state matrix, an `AGENTS.md` UI block and a scoped ESLint rule.

## Current State Analysis

Source: `context/changes/planner-ui-contract/research.md` (commit `572e9c5`, partial: nothing was rendered).

- Tokens live in `src/styles/global.css`: shadcn defaults in `:root` (`:6-39`), the Material palette plus remapped shadcn names in `.dark` (`:41-89`), published through `@theme inline` (`:91-142`). `Layout.astro:9` forces `class="dark"`. The app is dark-only by an earlier decision.
- The planner reads tokens almost everywhere. The hardcoded-value scan baseline is 8 matches on 7 lines: `RoutePicker.tsx:54,55,58,65` (65 has two) and `:361`, `Layout.astro:19`, `button.tsx:8` (stock `ring-[3px]`).
- Two vocabularies are mixed. Material classes in `src/`: 70 matches in the 10 planner files and 17 in 8 auth files; the distinct classes are `text-on-surface`, `text-on-surface-variant`, `border-outline`, `border-outline-variant`, `bg-surface`, `bg-surface-container`, `bg-surface-container-high`, `bg-primary-container`, `text-on-primary-container` and the success/warning/error container pairs.
- Component layer gaps (C1, C2): 11 raw `<button>` elements on the planner against 2 `Button` uses (`RideSearchForm.tsx:201`, `SavedRoutesPanel.tsx:426`); `actionButtonClass` and `iconButtonClass` (`field-styles.ts:12-22`) and `panelClass` (`RideSearch.tsx:13`) are class strings; `src/components/ui/` holds `button.tsx`, `field-styles.ts`, `Snackbar.tsx`, `LibBadge.astro`. Auth `FormField.tsx:3` also imports `controlClass` and `fieldLabelClass` from `field-styles.ts`.
- Focus drift (C3): `focus:ring-2` on buttons at `field-styles.ts:14,20`, `Snackbar.tsx:182`, `SavedRoutesPanel.tsx:496,568`; `focus-visible` at `AppBar.astro:9`, `RideSearchResults.tsx:168`, `button.tsx:8`; the "Go to sign in" link at `SavedRoutesPanel.tsx:101` has no focus style.
- No `loading` branch (C5): `RideSearchResults.tsx:153-176` renders only idle, success and error, and `RideSearch.tsx:46` hides the card only while idle.
- `AGENTS.md:44-46` has no UI section. ESLint with `lint-staged` exists (`eslint.config.js`); there is no screenshot tool and no Storybook.
- Roadmap: no item with Change ID `planner-ui-contract` (checked `context/foundation/roadmap.md`), so it is left untouched.

## Desired End State

- `global.css` defines the palette under shadcn names only. `--surface*`, `--on-surface*`, `--outline*`, and the `*-container` variables and their `--color-*` entries are gone; `--success`, `--warning` and `--destructive-foreground` exist.
- No `.tsx`, `.astro` or `.ts` file under `src/` references a Material class name.
- Every button on the planner and the app bar goes through `Button` (or its `buttonVariants`); fields use `Input`, `Textarea` and one shared `controlClass` for the native `<select>`; panels use `Card`. `actionButtonClass`, `iconButtonClass` and `panelClass` no longer exist.
- Keyboard focus shows one ring (`--ring`) through `focus-visible`; a mouse click on a button leaves no ring.
- Map markers and the route line take their colours from the tokens. The hardcoded-value scan on the planner files lists only `Layout.astro:19` (documented `theme-color`) and the stock `ring-[3px]` lines in `ui/button.tsx`, `ui/input.tsx` and `ui/textarea.tsx`.
- During a search the results panel shows a loading placeholder.
- `/dev/planner-states` (dev only, 404 elsewhere) shows the 7-state matrix; screenshots at desktop and phone width are saved in this change folder.
- `AGENTS.md` carries a UI block and ESLint fails on literal colours, palette classes or Material class names in the cleaned files.

### Key Discoveries:

- `buttonVariants` is exported (`button.tsx:50`), so Astro templates can use the shared button without a React island.
- Touch targets must be at least 44 px (`context/archive/2026-12-01-planner-product-layout/plan.md:121`); the stock `Button` is 36 px (`button.tsx:22-26`). That is why views bypassed it.
- `.dark` already aliases `--border` to the outline-variant value and `--input` to the outline value (`global.css:73-74`), so `border-outline-variant` becomes `border-border` and `border-outline` becomes `border-input` with no value change.
- Leaflet path options accept `className`, and CSS `stroke` overrides the SVG presentation attribute Leaflet sets from `color`; the polyline can therefore be coloured from a CSS rule without relying on `var()` inside the attribute (inference, confirm in Phase 2).

## What We're NOT Doing

- No light theme or theme switcher (dark-only stays settled).
- No new ride-planning behaviour, API, hook or data change.
- No `shadcn init`, no second palette, no Material component library.
- No shadcn `Label`, `Checkbox`, `Select` or `Skeleton`: the native `<select>`, checkbox and `<label>` stay (token-styled), so no new dependency is added.
- No Playwright or other screenshot-test dependency; no Storybook.
- No cleanup of the unused `--sidebar-*` and `--chart-*` tokens (deferred: stock shadcn output).
- `Banner.astro` and `LibBadge.astro` layout and copy are untouched; `LibBadge.astro` gets only the class rename.
- No restyle of auth page layout; Phase 3 renames classes only.
- No change to `Layout.astro` beyond a comment on `theme-color` (a meta tag cannot read a CSS variable).

## Implementation Approach

Add before remove. Phase 1 adds the new token names and components while the Material tokens still exist, so the build stays green. Phase 2 migrates the planner (the one view). Phase 3 migrates the 8 auth files and only then deletes the Material tokens. Phase 4 adds the missing states and the visual gate. Phase 5 leaves the guard.

Value deposit: the palette values and the Material-to-shadcn mapping are written to `context/changes/planner-ui-contract/tokens.md` in Phase 1, and `global.css` carries a one-line comment naming that file next to the edited block.

Mapping used in Phases 1-3 (values unchanged; `.dark` is the only theme):

| Old class                                        | New class                                                                                       | `.dark` value                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------- |
| `bg-surface`                                     | `bg-background`                                                                                 | `#141218`                           |
| `text-on-surface`                                | `text-foreground`                                                                               | `#e6e0e9`                           |
| `text-on-surface-variant`                        | `text-muted-foreground`                                                                         | `#cac4d0`                           |
| `bg-surface-container`                           | `bg-card`                                                                                       | `#211f26`                           |
| `bg-surface-container-high`                      | `bg-muted` (inset: map frame, window cards); `bg-popover` (Snackbar); `hover:bg-accent` (hover) | `#2b2930`                           |
| `border-outline`                                 | `border-input`                                                                                  | `#948f99`                           |
| `border-outline-variant`                         | `border-border`                                                                                 | `#49454f`                           |
| `bg-primary-container text-on-primary-container` | `bg-secondary text-secondary-foreground`                                                        | `#4f378b` / `#eaddff`               |
| `bg-success-container text-on-success-container` | `bg-success/20 text-success`                                                                    | `--success: #9df7b5`                |
| `bg-warning-container text-on-warning-container` | `bg-warning/20 text-warning`                                                                    | `--warning: #ffdea6`                |
| `bg-error-container text-on-error-container`     | `bg-destructive/20 text-destructive`                                                            | `--destructive: #f2b8b5`            |
| `text-surface` on `bg-destructive`               | `text-destructive-foreground`                                                                   | `--destructive-foreground: #601410` |

Scans referenced in the success criteria (run from the repo root with `rg`):

- **Material-name scan**: `rg -n "\b(bg|text|border|ring|divide|from|via|to|fill|stroke|outline|shadow|decoration|accent|caret|placeholder)-(surface|on-surface|on-surface-variant|surface-container|surface-container-high|outline|outline-variant|primary-container|on-primary-container|success-container|on-success-container|warning-container|on-warning-container|error-container|on-error-container)\b" <paths>`
- **Literal-value scan**: `rg -n "#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\(|-\[[0-9.]+(px|rem)\]|\b(bg|text|border|ring|outline|from|via|to|fill|stroke|shadow|divide)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)\b" <paths>`
- **Planner paths**: `src/pages/index.astro src/components/AppBar.astro src/components/ride-search src/components/ui/Snackbar.tsx src/components/ui/field-styles.ts src/components/ui/button.tsx src/components/ui/input.tsx src/components/ui/textarea.tsx src/components/ui/card.tsx`

After every visual phase, take screenshots at 1280 px and 375 px and re-run the literal-value scan; a count that goes up is a regression.

## Phase 1: Token layer and shared components

### Overview

Add the shadcn-named palette and the three new tokens, add `Input`, `Textarea` and `Card`, and make `Button` meet the 44 px target with one focus treatment. Nothing is removed, so both the planner and the auth pages keep rendering unchanged.

### Changes Required:

#### 1. Palette under shadcn names

**File**: `src/styles/global.css`

**Intent**: Give every role the app uses a shadcn-named variable carrying the existing Material value, so Phase 2 can switch class names without a visual change.

**Contract**: In `.dark`, set `--card-foreground`, `--popover`, `--popover-foreground`, `--secondary`, `--secondary-foreground`, `--muted`, `--muted-foreground`, `--accent`, `--accent-foreground` to the values in the mapping table (replacing the neutral greys at `:61-71`), and add `--success`, `--warning`, `--destructive-foreground`. Publish the three new ones in `@theme inline` as `--color-success`, `--color-warning`, `--color-destructive-foreground`. Keep every Material variable until Phase 3. Add a one-line comment next to the block naming `context/changes/planner-ui-contract/tokens.md` as the source of the values. `--sidebar-*` and `--chart-*` are untouched.

#### 2. Value deposit

**File**: `context/changes/planner-ui-contract/tokens.md` (new)

**Intent**: Keep the raw values and the old-to-new mapping in the repo so a later session does not re-invent them.

**Contract**: The mapping table from this plan, the full `.dark` value list after Phase 1, and the note that `theme-color` in `Layout.astro` is a constant equal to `--background`.

#### 3. Shared components

**Files**: `src/components/ui/input.tsx`, `src/components/ui/textarea.tsx`, `src/components/ui/card.tsx` (new, through `npx shadcn@latest add input textarea card`); `src/components/ui/field-styles.ts`

**Intent**: Add the components the planner needs through the stack's own path and make them match the planner's 44 px, token-only look.

**Contract**: `Input` and `Textarea` use one exported `controlClass` constant (no error argument; error styling comes from `aria-invalid:`), also used by the native `<select>` in Phase 2. `controlClass` is height 44 px, `border-input`, `text-base`, `focus-visible` ring on `--ring`. `field-styles.ts` keeps `fieldLabelClass` and `controlClass`; `actionButtonClass`, `iconButtonClass` and the error-argument form of `controlClass` stay until Phase 2 removes their last users. `Card` keeps its stock structure; the planner overrides padding and radius per use.

#### 4. Button

**File**: `src/components/ui/button.tsx`

**Intent**: Remove the reason views bypass `Button`: stock sizes are below the 44 px target, and several controls need variants it lacks.

**Contract**: Default size becomes 44 px (`h-11`), `icon` becomes `size-11` and round, and a new `lg` size is the pill used by the two submit buttons. Variants `default`, `outline`, `ghost`, `destructive` use only shadcn token names (`destructive` uses `text-destructive-foreground`, not `text-surface`; `ghost` hovers with `hover:bg-accent`, without the `dark:` alpha variants). One focus treatment: `focus-visible` ring on `--ring` (the stock `focus-visible:ring-[3px] ring-ring/50`), shared with `Input` and `Textarea`. `buttonVariants` stays exported.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Build passes: `npm run build`
- The three new tokens are declared and published: `rg -n -e "--(success|warning|destructive-foreground):" -e "--color-(success|warning|destructive-foreground):" src/styles/global.css` prints 6 lines (3 in `.dark`, 3 in `@theme inline`)
- The new components exist: `Test-Path src/components/ui/input.tsx, src/components/ui/textarea.tsx, src/components/ui/card.tsx` prints `True` three times
- The value deposit exists: `Test-Path context/changes/planner-ui-contract/tokens.md` prints `True`

#### Manual Verification:

- Baseline screenshots of the signed-in planner at 1280 px and 375 px, taken before any view edit, are saved as `context/changes/planner-ui-contract/screenshots/before-desktop.png` and `before-phone.png`
- Planner and `/auth/signin` look the same as the baseline at both widths (Material tokens still present; only the submit buttons may differ if they now measure 44 px)
- The default `Button` is 44 px tall and no label is clipped on the planner or the sign-in form

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Planner on the contract

### Overview

Migrate the one view. Covers C1 (buttons), C2 (fields and panels), C3 (focus) and C4 (map colours). After this phase no planner file uses a Material class name or a raw `<button>`.

### Changes Required:

#### 1. Buttons (C1)

**Files**: `src/components/AppBar.astro`, `src/components/ride-search/RideSearchForm.tsx`, `src/components/ride-search/RoutePicker.tsx`, `src/components/ride-search/SavedRoutesPanel.tsx`, `src/components/ui/Snackbar.tsx`, `src/components/ui/field-styles.ts`

**Intent**: Replace the 11 raw `<button>` elements and the duplicated submit-button override with the shared `Button`, then delete the class-string primitives.

**Contract**: App bar sign-out is `Button` (`ghost`, text in `text-primary`) rendered in the Astro template without hydration. The two submit buttons are `size="lg"` with `className="w-full"` only (no repeated colour override). "Use my location", "Clear route", "Cancel", "Try again" and the delete-confirm "Cancel" are `outline`. Edit and Delete icon controls are `ghost` + `icon` (Delete adds `text-destructive`). The delete-confirm action is `variant="destructive"`. The saved-route row is `ghost` with `h-auto`, left-aligned, selected state `bg-secondary text-secondary-foreground`. Snackbar "Dismiss" is `ghost` with `text-primary`. Behaviour props (`aria-pressed`, `aria-expanded`, `aria-busy`, `ref`, `disabled`, labels) are unchanged. `actionButtonClass`, `iconButtonClass` are deleted from `field-styles.ts`.

#### 2. Fields and panels (C2)

**Files**: `src/components/ride-search/RideSearch.tsx`, `src/components/ride-search/RideSearchForm.tsx`, `src/components/ride-search/SavedRoutesPanel.tsx`, `src/components/ride-search/RoutePicker.tsx`, `src/components/ui/field-styles.ts`

**Intent**: Use `Card`, `Input` and `Textarea` and one shared control class instead of per-file markup.

**Contract**: The three planner panels (`RideSearch.tsx:34,46,49`) render through `Card` with the existing `p-4 sm:p-6 rounded-2xl` overrides; `panelClass` is deleted. The saved-route name field is `Input`, the notes field is `Textarea`; both keep their ids, `aria-invalid`, `aria-describedby` and error paragraphs. `SelectField` keeps the native `<select>` and applies `controlClass`; the criteria checkbox stays native with `accent-primary`. `fieldLabelClass` stays for labels. The map frame uses `bg-muted` and `lg:h-112` (replacing the arbitrary `lg:h-[28rem]`).

#### 3. Names and focus (C1, C3)

**Files**: every planner path in the scan list, plus `src/pages/index.astro`

**Intent**: Move every remaining Material class to the shadcn name from the mapping table and give the one link without a focus style the shared treatment.

**Contract**: Apply the mapping table across `index.astro`, `AppBar.astro`, `RideSearch.tsx`, `RideSearchForm.tsx`, `RideSearchResults.tsx` (verdict chips become `bg-success/20 text-success`, `bg-warning/20 text-warning`, `bg-destructive/20 text-destructive`; window cards `bg-muted border-border`), `RoutePicker.tsx`, `SavedRoutesPanel.tsx` (delete-confirm box `bg-destructive/20 text-destructive`), `Snackbar.tsx` (`bg-popover`). The "Go to sign in" links (`SavedRoutesPanel.tsx:101`, `RideSearchResults.tsx:168`) share one `focus-visible` ring classes string. No `focus:ring-*` remains on a button-like element.

#### 4. Map colours (C4)

**File**: `src/components/ride-search/RoutePicker.tsx`, `src/styles/global.css`

**Intent**: Make the markers and the route line follow the tokens instead of hex constants.

**Contract**: Marker fills use `var(--primary)` (Start) and `var(--primary-foreground)` (Turnaround) in the `divIcon` HTML; the white ring and shadow come from `var()` expressions on tokens rather than `#fff` and `rgb()`. The polyline gets a `className` option and a CSS rule in `global.css` sets its `stroke` from `var(--secondary)` (`#4f378b`, a small visible change from `#6750a4`); the `color` option stays only as a fallback value. `MARKER_FILL`, `ROUTE_LINE_COLOR` and `markerHtml` hex literals are removed. Marker and line behaviour, the className-free Leaflet container node and all effects are unchanged. `Layout.astro` keeps `#141218` with a comment that it equals `--background`.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Build passes: `npm run build`
- No Material class name remains on the planner paths: the Material-name scan over the planner paths prints nothing
- No raw `<button` remains on the planner: `rg -n "<button" src/pages/index.astro src/components/AppBar.astro src/components/ride-search src/components/ui/Snackbar.tsx` prints nothing
- The class-string primitives are gone: `rg -n "actionButtonClass|iconButtonClass|panelClass" src` prints nothing
- The literal-value scan over the planner paths lists only `ring-[3px]` lines in `src/components/ui/button.tsx`, `input.tsx` and `textarea.tsx` (and `Layout.astro:19` when `src/layouts/Layout.astro` is included)

#### Manual Verification:

- Signed in at 1280 px and 375 px the planner matches `before-desktop.png` and `before-phone.png`, apart from the intended deltas (verdict chips and delete-confirm as tints, route line `#4f378b`); `after-desktop.png` and `after-phone.png` are saved in the screenshots folder
- Keyboard: tabbing through the app bar, form, results link and saved routes shows the same ring on every control, and clicking a button with the mouse leaves no ring
- The map shows Start and Turnaround markers and the dashed route line in token colours; dragging a marker keeps the line attached; the line is readable on the light map tiles
- A search shows readable Go, Caution and No-go chips (text contrast on the tint is acceptable in the dark theme) and the delete-confirm box is readable
- Save, edit, load, delete (with confirm) and search behave as before

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 3: Auth pages and delete the Material tokens

### Overview

Rename the Material classes in the 8 auth files (17 matches), then remove the Material variables from `global.css`. Classes only; no layout edits.

### Changes Required:

#### 1. Auth class rename

**Files**: `src/layouts/AuthLayout.astro`, `src/pages/auth/signin.astro`, `src/pages/auth/signup.astro`, `src/pages/auth/confirm-email.astro`, `src/components/auth/PasswordToggle.tsx`, `src/components/auth/ServerError.tsx`, `src/components/auth/SignUpForm.tsx`, `src/components/ui/LibBadge.astro`

**Intent**: Move the remaining Material class names to the shadcn names from the mapping table so deleting the tokens breaks nothing.

**Contract**: Apply the mapping table only. `ServerError` becomes `bg-destructive/20 text-destructive`; `confirm-email` icon circles use `bg-success/20 text-success` and `bg-secondary text-secondary-foreground`; `LibBadge` uses `bg-secondary text-secondary-foreground`. `FormField.tsx` switches from `controlClass(hasError)` to `Input` with `aria-invalid` (the one non-mechanical edit; the auth form's ids, names, props and error markup are unchanged), and `SubmitButton` stays as is.

#### 2. Delete the Material tokens

**File**: `src/styles/global.css`, `context/changes/planner-ui-contract/tokens.md`

**Intent**: One vocabulary: remove what nothing reads.

**Contract**: Remove `--surface`, `--surface-container`, `--surface-container-high`, `--on-surface`, `--on-surface-variant`, `--outline`, `--outline-variant`, `--primary-container`, `--on-primary-container`, the six success/warning/error container variables, and their `--color-*` entries from `@theme inline`. Reference them in `.dark` nowhere; `--background`, `--card`, `--border`, `--input`, `--muted-foreground` carry literal values. Update `tokens.md` to say the Material names are removed. Delete the now-unused error-argument form of `controlClass` if still present.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Build passes: `npm run build`
- No Material class name remains anywhere in `src`: the Material-name scan over `src` prints nothing
- No Material variable remains: `rg -n -e "--(surface|on-surface|outline|primary-container|on-primary-container|success-container|on-success-container|warning-container|on-warning-container|error-container|on-error-container)" src` prints nothing

#### Manual Verification:

- `/auth/signin`, `/auth/signup` and `/auth/confirm-email` look the same as before at 1280 px and 375 px (card surface, text colours, links, password toggle)
- A wrong-password sign-in shows the error block readable; the password toggle still works and shows its focus ring on keyboard focus
- The planner still looks the same as after Phase 2

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 4: States and visual gate

### Overview

Close C5 and prove the 7-state matrix. Adds the `loading` branch and a dev-only kitchen-sink page that renders the states side by side.

### Changes Required:

#### 1. Loading state (C5)

**Files**: `src/components/ride-search/RideSearchResults.tsx`, `src/components/ride-search/RideSearch.tsx`

**Intent**: A search in progress shows a loading placeholder instead of an empty card.

**Contract**: `RideSearchResults` renders a `loading` branch: a spinner (`lucide-react` `Loader2` with `animate-spin`, not a hand-written span) and the text `Finding windows and recommendations…`, with a reserved minimum height of about one window card, inside the existing `aria-live="polite"` wrapper. The wrapper stays hidden only while `idle`; `useScrollToResults` is unchanged (it scrolls on success or error). The submit-button spinner in `RideSearchForm.tsx` uses the same `Loader2`.

#### 2. Kitchen sink

**Files**: `src/pages/dev/planner-states.astro` (new), `src/components/dev/PlannerStatesSheet.tsx` (new)

**Intent**: Show every renderable state on one page, without signing in or hitting the API.

**Contract**: The Astro page exports `const prerender = false`, returns a 404 response unless `import.meta.env.DEV` is true, and renders `PlannerStatesSheet` inside `Layout`. The sheet shows: `Button` variants and sizes (default, hover via interaction, focus via keyboard, disabled); `Input`, `Textarea` and native select in default, disabled and `aria-invalid` with error text; the results panel in idle, loading, success (one Go, one Caution, one No-go window plus the recommendation-unavailable note), no-match and error (including the unauthenticated link); the Snackbar notice. Data is typed mock data from `@/types`. `SavedRoutesPanel` states that need its fetch (list loading, empty, error, delete-confirm) are not mockable without changing the hook, so they are recorded as N/A in the matrix and checked in the live planner.

#### 3. Matrix record and gate

**File**: `context/changes/planner-ui-contract/states.md` (new), `context/changes/planner-ui-contract/screenshots/`

**Intent**: Leave evidence that each cell is shown or has a reason.

**Contract**: `states.md` has one row per state (default, hover, focus-visible, disabled, error, empty, loading), each marked shown (with the screenshot or the live check) or N/A with a reason. Screenshots: `kitchen-sink-desktop.png` (1280 px) and `kitchen-sink-phone.png` (375 px).

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Build passes: `npm run build`
- The results panel has a loading branch: `rg -n "status === \"loading\"" src/components/ride-search/RideSearchResults.tsx` prints at least one line
- The kitchen sink is dev-only: `rg -n "import.meta.env.DEV" src/pages/dev/planner-states.astro` prints at least one line
- The gate evidence exists: `Test-Path context/changes/planner-ui-contract/states.md, context/changes/planner-ui-contract/screenshots/kitchen-sink-desktop.png, context/changes/planner-ui-contract/screenshots/kitchen-sink-phone.png` prints `True` three times

#### Manual Verification:

- `/dev/planner-states` in `npm run dev` shows all listed states at 1280 px and 375 px with no layout overflow
- Hover and keyboard focus are checked on the sheet's controls; the ring appears only on keyboard focus
- `npm run build` then `npm run preview` returns 404 for `/dev/planner-states`
- On a phone width, tapping "Find ride windows" shows the loading placeholder in the results card, then the results scroll into view and replace it with no blank card
- `states.md` marks every one of the 7 states as shown or N/A with a reason

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 5: Guard

### Overview

Make the next agent stay on the contract with a rule and a failing check.

### Changes Required:

#### 1. UI rule

**File**: `AGENTS.md`

**Intent**: Say where the tokens and components live and what is forbidden, outside any CLI-managed block.

**Contract**: A short "UI contract" block under Key conventions: tokens live in `src/styles/global.css` (`:root` / `.dark` published through `@theme inline`), use shadcn names only (the Material names are removed); components live in `src/components/ui/`, check there before creating one (`Button`, `Input`, `Textarea`, `Card`) and add missing ones with `npx shadcn@latest add`; no hex, rgb, palette classes (`bg-blue-500`) or arbitrary colour values in views; focus uses `focus-visible` through the shared components; the kitchen sink is `/dev/planner-states` (dev only). It also notes that the lint rule covers TypeScript and Astro frontmatter strings but not `class=""` attributes in Astro templates, so the literal-value scan is the check for those.

#### 2. Lint check

**File**: `eslint.config.js`

**Intent**: Fail on literal colours in the cleaned files without adding a dependency.

**Contract**: One config block using the core `no-restricted-syntax` rule over `Literal` and `TemplateElement` nodes, scoped to `src/components/ride-search/**`, `src/components/ui/Snackbar.tsx` and `src/components/auth/**`. It rejects hex colours, `rgb(`/`hsl(`/`oklch(` colour functions, Tailwind palette classes (the scan's palette list) and the removed Material class names, with a message pointing at the `AGENTS.md` block. `no-console` and the other rules are untouched.

### Success Criteria:

#### Automated Verification:

- Linting passes on the repo: `npm run lint`
- Build passes: `npm run build`
- The rule fires on a probe: create `src/components/ride-search/_probe.tsx` containing `export const probe = "bg-blue-500 text-on-surface #fff";`, run `npx eslint src/components/ride-search/_probe.tsx` and see a `no-restricted-syntax` error, then delete the probe file
- The rule block is documented: `rg -n "UI contract" AGENTS.md` prints one line
- Final Material-name scan over `src` prints nothing, and the literal-value scan over the planner paths lists only the accepted lines from Phase 2

#### Manual Verification:

- The `AGENTS.md` UI block reads correctly and sits outside any `@przeprogramowani/10x-cli` block
- `npm run lint` shows no new warnings on files this change did not touch

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Testing Strategy

### Unit Tests:

- None added: the repo has no unit-test runner for UI, and the change is class and component swaps. The existing `check:*` scripts cover server logic this change does not touch.

### Integration Tests:

- `npm run lint` and `npm run build` after every phase; the Material-name and literal-value scans after Phases 2, 3 and 5.

### Manual Testing Steps:

1. Phase 1: take the baseline screenshots (signed in, 1280 px and 375 px).
2. Phases 2 and 3: compare screenshots, tab through every control, run a search, save, edit, load and delete a route, sign in with a wrong password.
3. Phase 4: open `/dev/planner-states`, check each state, then confirm the production build returns 404 for it.
4. Run `/10x-impl-review planner-ui-contract` after Phase 5; triage UI findings by user impact.

## Performance Considerations

None expected. `Input`, `Textarea` and `Card` are small client-side components with no new dependency; the dev page and sheet are not built into production responses.

## Migration Notes

No data or API migration. The one visible delta list for review: verdict chips and delete-confirm box become `/20` tints, the route line becomes `#4f378b`, default `Button` becomes 44 px. Roll back by reverting the phase commits; Phase 3 is the only one that deletes tokens, so Phases 1 and 2 are safe to ship alone.

## Review addendum (2026-12-04)

`/10x-impl-review` accepted the implementation deviations listed under "Accepted deviations" in `tokens.md`, and fixed these after review: one shared `focusRingClass` (with `outline-hidden`, `ring-3`, replacing the `ring-[3px]` literals), `controlClass` back in `field-styles.ts`, ghost-button hover colours, the lint rule widened to `src/**/*.{ts,tsx,astro}` with `rgba(`/`hsla(`, the kitchen sink registered only in dev (`dev-routes` integration, page in `src/dev/`), `aria-describedby` on auth fields, unused `LibBadge.astro` deleted. `Banner.astro` hex stays deferred.

## References

- Related research: `context/changes/planner-ui-contract/research.md`
- Prior layout work: `context/archive/2026-12-01-planner-product-layout/plan.md`
- Token source: `src/styles/global.css:6-142`
- Existing button primitive: `src/components/ui/button.tsx:50`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Token layer and shared components

#### Automated

- [x] 1.1 Linting passes: `npm run lint` — 5dcd74a
- [x] 1.2 Build passes: `npm run build` — 5dcd74a
- [x] 1.3 The three new tokens are declared and published: `rg -n -e "--(success|warning|destructive-foreground):" -e "--color-(success|warning|destructive-foreground):" src/styles/global.css` prints 6 lines (3 in `.dark`, 3 in `@theme inline`) — 5dcd74a
- [x] 1.4 The new components exist: `Test-Path src/components/ui/input.tsx, src/components/ui/textarea.tsx, src/components/ui/card.tsx` prints `True` three times — 5dcd74a
- [x] 1.5 The value deposit exists: `Test-Path context/changes/planner-ui-contract/tokens.md` prints `True` — 5dcd74a

#### Manual

- [x] 1.6 Baseline screenshots of the signed-in planner at 1280 px and 375 px, taken before any view edit, are saved as `context/changes/planner-ui-contract/screenshots/before-desktop.png` and `before-phone.png` — 5dcd74a
- [x] 1.7 Planner and `/auth/signin` look the same as the baseline at both widths (Material tokens still present; only the submit buttons may differ if they now measure 44 px) — 5dcd74a
- [x] 1.8 The default `Button` is 44 px tall and no label is clipped on the planner or the sign-in form — 5dcd74a

### Phase 2: Planner on the contract

#### Automated

- [x] 2.1 Linting passes: `npm run lint` — 63a21c0
- [x] 2.2 Build passes: `npm run build` — 63a21c0
- [x] 2.3 No Material class name remains on the planner paths: the Material-name scan over the planner paths prints nothing — 63a21c0
- [x] 2.4 No raw `<button` remains on the planner: `rg -n "<button" src/pages/index.astro src/components/AppBar.astro src/components/ride-search src/components/ui/Snackbar.tsx` prints nothing — 63a21c0
- [x] 2.5 The class-string primitives are gone: `rg -n "actionButtonClass|iconButtonClass|panelClass" src` prints nothing — 63a21c0
- [x] 2.6 The literal-value scan over the planner paths lists only `ring-[3px]` lines in `src/components/ui/button.tsx`, `input.tsx` and `textarea.tsx` (and `Layout.astro:19` when `src/layouts/Layout.astro` is included) — 63a21c0

#### Manual

- [x] 2.7 Signed in at 1280 px and 375 px the planner matches `before-desktop.png` and `before-phone.png`, apart from the intended deltas (verdict chips and delete-confirm as tints, route line `#4f378b`); `after-desktop.png` and `after-phone.png` are saved in the screenshots folder — 63a21c0
- [x] 2.8 Keyboard: tabbing through the app bar, form, results link and saved routes shows the same ring on every control, and clicking a button with the mouse leaves no ring — 63a21c0
- [x] 2.9 The map shows Start and Turnaround markers and the dashed route line in token colours; dragging a marker keeps the line attached; the line is readable on the light map tiles — 63a21c0
- [x] 2.10 A search shows readable Go, Caution and No-go chips (text contrast on the tint is acceptable in the dark theme) and the delete-confirm box is readable — 63a21c0
- [x] 2.11 Save, edit, load, delete (with confirm) and search behave as before — 63a21c0

### Phase 3: Auth pages and delete the Material tokens

#### Automated

- [x] 3.1 Linting passes: `npm run lint` — 7042edd
- [x] 3.2 Build passes: `npm run build` — 7042edd
- [x] 3.3 No Material class name remains anywhere in `src`: the Material-name scan over `src` prints nothing — 7042edd
- [x] 3.4 No Material variable remains: `rg -n -e "--(surface|on-surface|outline|primary-container|on-primary-container|success-container|on-success-container|warning-container|on-warning-container|error-container|on-error-container)" src` prints nothing — 7042edd

#### Manual

- [x] 3.5 `/auth/signin`, `/auth/signup` and `/auth/confirm-email` look the same as before at 1280 px and 375 px (card surface, text colours, links, password toggle) — 7042edd
- [x] 3.6 A wrong-password sign-in shows the error block readable; the password toggle still works and shows its focus ring on keyboard focus — 7042edd
- [x] 3.7 The planner still looks the same as after Phase 2 — 7042edd

### Phase 4: States and visual gate

#### Automated

- [x] 4.1 Linting passes: `npm run lint` — 6997cf7
- [x] 4.2 Build passes: `npm run build` — 6997cf7
- [x] 4.3 The results panel has a loading branch: `rg -n "status === \"loading\"" src/components/ride-search/RideSearchResults.tsx` prints at least one line — 6997cf7
- [x] 4.4 The kitchen sink is dev-only: `rg -n "import.meta.env.DEV" src/pages/dev/planner-states.astro` prints at least one line — 6997cf7
- [x] 4.5 The gate evidence exists: `Test-Path context/changes/planner-ui-contract/states.md, context/changes/planner-ui-contract/screenshots/kitchen-sink-desktop.png, context/changes/planner-ui-contract/screenshots/kitchen-sink-phone.png` prints `True` three times — 6997cf7

#### Manual

- [x] 4.6 `/dev/planner-states` in `npm run dev` shows all listed states at 1280 px and 375 px with no layout overflow — 6997cf7
- [x] 4.7 Hover and keyboard focus are checked on the sheet's controls; the ring appears only on keyboard focus — 6997cf7
- [x] 4.8 `npm run build` then `npm run preview` returns 404 for `/dev/planner-states` — 6997cf7
- [x] 4.9 On a phone width, tapping "Find ride windows" shows the loading placeholder in the results card, then the results scroll into view and replace it with no blank card — 6997cf7
- [x] 4.10 `states.md` marks every one of the 7 states as shown or N/A with a reason — 6997cf7

### Phase 5: Guard

#### Automated

- [x] 5.1 Linting passes on the repo: `npm run lint` — 066f571
- [x] 5.2 Build passes: `npm run build` — 066f571
- [x] 5.3 The rule fires on a probe: create `src/components/ride-search/_probe.tsx` containing `export const probe = "bg-blue-500 text-on-surface #fff";`, run `npx eslint src/components/ride-search/_probe.tsx` and see a `no-restricted-syntax` error, then delete the probe file — 066f571
- [x] 5.4 The rule block is documented: `rg -n "UI contract" AGENTS.md` prints one line — 066f571
- [x] 5.5 Final Material-name scan over `src` prints nothing, and the literal-value scan over the planner paths lists only the accepted lines from Phase 2 — 066f571

#### Manual

- [x] 5.6 The `AGENTS.md` UI block reads correctly and sits outside any `@przeprogramowani/10x-cli` block — 066f571
- [x] 5.7 `npm run lint` shows no new warnings on files this change did not touch — 066f571
