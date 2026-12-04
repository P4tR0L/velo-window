---
date: 2026-12-02T15:17:01+01:00
researcher: Patryk Kaczmarek
git_commit: 572e9c5abfa5906101c1b9593e375a249584efdd
branch: main
repository: velo-window
topic: "Two-way UI audit of the ride planner view (/) for the design-system contract"
tags: [research, ui, design-system, tokens, shadcn, planner, RideSearch, RoutePicker, SavedRoutesPanel]
status: partial
last_updated: 2026-12-02
last_updated_by: Patryk Kaczmarek
---

# Research: Two-way UI audit of the ride planner view (/)

**Date**: 2026-12-02T15:17:01+01:00
**Researcher**: Patryk Kaczmarek
**Git Commit**: 572e9c5abfa5906101c1b9593e375a249584efdd
**Branch**: main
**Repository**: velo-window

## Research Question

From `context/changes/planner-ui-contract/change.md` and the `/10x-ui` audit brief: audit the planner view (`/`, `src/pages/index.astro` and the components it renders) in both directions (source to views, view to source), write 3-5 charges (file, line, user impact, category), check entry states (logged out, no data, loading, error, from a link), check the agent rules for UI guidance, record the hardcoded-value baseline, cover `focus:` vs `focus-visible:` drift, and settle whether the Leaflet colours should read the tokens.

Method: local reads and greps of the files below at the commit above. No sub-agents (the scope is one view, about 15 files). The page was **not rendered or screenshotted**, so every visual statement is inferred from class strings and code paths. That is why `status` is `partial` (see Open Questions).

## Summary

- The planner is already mostly on tokens. On the inspected view files the hardcoded-value scan finds **8 matches on 7 lines** (baseline): 5 in `RoutePicker.tsx` map colours (lines 54, 55, 58, 65 with two matches on line 65), 1 arbitrary height `lg:h-[28rem]` (`RoutePicker.tsx:361`), 1 `theme-color` (`Layout.astro:19`), 1 stock shadcn `ring-[3px]` (`button.tsx:8`).
- The design system is **extend, not replace**: shadcn "new-york" (`components.json`), values in `:root` / `.dark` in `src/styles/global.css`, published via `@theme inline` (`global.css:91-142`). Prior change `planner-product-layout` deliberately made the app dark-only and remapped the shadcn tokens to Material values, so `.dark`-only Material tokens are a settled decision, not a charge.
- The real drift is in the **component layer**, not the colours: on the planner view there are 11 raw `<button>` elements and 2 uses of the shadcn `Button`; there is no `Input`, `Select`, `Textarea`, `Label`, `Checkbox` or `Card` in `src/components/ui/`; and buttons use `focus:ring-2` (ring after a mouse click) in 5 places while 3 other places use `focus-visible`.
- One state is genuinely missing: while a search is loading the results panel renders an empty card (no `loading` branch).
- `AGENTS.md` has no UI section and no rule that invites one-off values.

## Charges

Order is priority for the plan. Categories follow the `/10x-ui` table.

### C1. Button primitives are class strings, not the shared `Button` (missing shared component)

- **Evidence**: 11 raw `<button>` elements in the planner view: `AppBar.astro:21`, `Snackbar.tsx:177`, `RoutePicker.tsx:369`, `RoutePicker.tsx:379`, `SavedRoutesPanel.tsx:435`, `:467`, `:489`, `:525`, `:539`, `:559`, `:574`. They style themselves from `actionButtonClass` (`field-styles.ts:12-16`), `iconButtonClass` (`field-styles.ts:18-22`), the AppBar-local `actionClass` (`AppBar.astro:6-10`) and inline strings (`SavedRoutesPanel.tsx:494-498`, `:566-571`; `Snackbar.tsx:179-183`). The only `Button` uses on the view are the two submit buttons (`RideSearchForm.tsx:201-205`, `SavedRoutesPanel.tsx:426-430`), and both repeat the same override string `bg-primary text-primary-foreground hover:bg-primary/90 h-11 w-full rounded-full px-4 font-medium`, which duplicates the default variant (`button.tsx:12`).
- **Why it exists** (inference from the archived plan): touch targets must be at least 44 px (`context/archive/2026-12-01-planner-product-layout/plan.md:121`), and the stock `Button` sizes are `h-9` / `size-9` (`button.tsx:22-26`).
- **User impact**: hover, disabled and focus treatments are defined in several places, so a tweak or a fix reaches some controls and misses others; delete, cancel and icon controls can drift from the primary action.
- **Fix direction**: adjust `button.tsx` (44 px sizes, a pill/filled variant, an icon size) and import it. Use `npx shadcn@latest add` only for components that do not exist yet.

### C2. Form fields and panels are copy-pasted markup (missing shared component)

- **Evidence**: `src/components/ui/` has 4 files (`button.tsx`, `field-styles.ts`, `LibBadge.astro`, `Snackbar.tsx`). In the planner view, fields are raw elements: `<select>` in the view-local `SelectField` (`RideSearchForm.tsx:52-82`), `<input>` (`SavedRoutesPanel.tsx:350`), `<textarea>` (`:376`), a checkbox (`:401`). The label + control + error paragraph pattern is repeated three times inside `SavedRoutesPanel.tsx:345-394` and once in `SelectField`. Panels are the file-local `panelClass` (`RideSearch.tsx:13`, used at `:34`, `:46`, `:49`); no `Card` component exists.
- **User impact**: error wiring (`aria-invalid`, `aria-describedby`, destructive text) is hand-copied, so a field added later can miss it; the saved-routes and search fields only look alike because they share `controlClass`.
- **Fix direction**: extract field primitives built on the existing `controlClass` values; add a `Card` through shadcn if a card is wanted. Keep scope to what this view uses (2-3 components), per the contract.

### C3. Focus treatment differs by control (missing tokens, states)

- **Evidence**: `focus:ring-2` (not `focus-visible`) on 5 button-like lines: `field-styles.ts:14`, `field-styles.ts:20`, `Snackbar.tsx:182`, `SavedRoutesPanel.tsx:496`, `SavedRoutesPanel.tsx:568`. `focus-visible` is used at `AppBar.astro:9` (2px ring), `RideSearchResults.tsx:168` (2px ring) and `button.tsx:8` (3px ring at 50% opacity). The "Go to sign in" link in the saved-routes panel has no focus style at all (`SavedRoutesPanel.tsx:101-103`). Text fields use `focus:ring-2` (`field-styles.ts:5`, `:9`), which is equivalent to focus-visible for text inputs, so they are not part of this charge.
- **User impact**: for a mouse or touch user, a clicked button keeps a ring (inference from `:focus` semantics, not observed in a browser); for a keyboard user the ring looks different on the app bar, the form, the saved list and the submit buttons; one link shows no focus indication.
- **Fix direction**: one focus treatment on the `--ring` token (`global.css:75`), `focus-visible` everywhere, applied through the shared `Button`/field primitives from C1 and C2 plus a shared utility for the remaining raw elements.

### C4. Literal colours outside the token layer (missing tokens)

- **Evidence**: `RoutePicker.tsx:53-56` `MARKER_FILL` (`#d0bcff`, `#381e72`), `:58` `ROUTE_LINE_COLOR` (`#6750a4`), `:65` marker border `#fff` and shadow `rgb(0 0 0 / 45%)`; `Layout.astro:19` `theme-color` `#141218`. Matching token values: `#d0bcff` equals `--primary` and `--ring` (`global.css:64`, `:75`), `#381e72` equals `--primary-foreground` (`global.css:65`), `#141218` equals `--surface` (`global.css:42`). `#6750a4` matches no token (the nearest is `--primary-container: #4f378b`, `global.css:49`). The comment at `RoutePicker.tsx:48-52` explains the fixed colours as chosen to read on light map tiles. Also `lg:h-[28rem]` at `RoutePicker.tsx:361` (arbitrary value; the sm/lg heights `h-72`, `sm:h-96` are standard).
- **User impact**: a palette change in `global.css` moves the whole page but not the map markers, the route line or the browser chrome colour.
- **Decision for the plan (Open Questions)**: marker fills can use `var(--primary)` directly inside the `divIcon` HTML, because the HTML is inserted into the page DOM (inference, not tested). The polyline is an SVG path styled by Leaflet options; whether `var()` works there was **not verified**, so the plan should either style it through a class in CSS or resolve the token with `getComputedStyle` at draw time. `theme-color` cannot read CSS variables from a meta tag, so it stays a documented constant next to the token.

### C5. No loading state in the results panel (accidental architecture, states)

- **Evidence**: `RideSearchResults.tsx:153-176` renders branches for `idle`, `success` and `error` only; `RideSearchState` also has `loading` (`useRideWindowSearch.ts:10-14`). The wrapper is hidden only while `idle` (`RideSearch.tsx:46`), so during `loading` the panel is a visible card with no content. The only loading cue is the spinner in the submit button (`RideSearchForm.tsx:206-210`). `useScrollToResults` deliberately does nothing while loading (`useScrollToResults.ts:4-7`, `:16`).
- **User impact**: on a phone, tapping "Find ride windows" makes an empty card appear below the form, then the content replaces it and the saved-routes panel below moves; on desktop the idle placeholder disappears and leaves an empty card.
- **Fix direction**: a loading branch (skeleton or status text) in the results panel with a reserved height; part of the states phase.

### Not charges, recorded

- **Dark-only, Material tokens defined only under `.dark`**: settled by `context/archive/2026-12-01-planner-product-layout/change.md` and its plan ("no light theme or theme switcher"); `Layout.astro:9` sets `class="dark"` and `global.css:149` sets `color-scheme: dark`. In a light context the Material utilities would resolve to unset variables, but no path on this view renders light (inspected: `Layout.astro`, `global.css`).
- **Idle panel hidden on phones**: deliberate (`planner-product-layout/plan.md:210`, test line `:321`). Not a charge.
- **Entry states**: logged out is handled by the middleware redirect to `/auth/signin` (`middleware.ts:5`, `:19-25`); the signed-in page takes no query parameters (`index.astro:1-19`), so "straight from a link" has one entry. No data is handled: no saved routes (`SavedRoutesPanel.tsx:472-476`), no matching windows (`RideSearchResults.tsx:139-141`). Errors show text plus `destructive`, not colour alone (`RideSearchResults.tsx:157-161`, `RideSearchForm.tsx:75-79`).

## Deferred (not in the charge list)

- **Unused token groups**: `--sidebar-*` (8 variables) and `--chart-*` (5 variables) are declared and published (`global.css:26-38`, `:76-88`, `:91-142`), and no `.tsx`, `.astro` or `.ts` file under `src/` references `sidebar` or `chart-` (grep, 0 matches). They are stock shadcn output; leave them so a later `shadcn add sidebar` still works. Revisit only if they confuse.
- **Grey `.dark` values not on the Material palette**: `--secondary`, `--muted`, `--accent`, `--popover`, `--card-foreground` are neutral oklch greys (`global.css:61-63`, `:66-68`, `:70-71`). They are read only by the `outline`, `secondary` and `ghost` variants in `button.tsx:15-18`, and no planner file passes those variants (the only `Button` uses are the 2 default-variant submits). Becomes relevant if C1 starts using those variants; the plan should map them then.
- **`Banner.astro` (9 scan hits), auth pages, `LibBadge.astro`**: outside the one-view scope in `change.md`.

## Detailed Findings

### Source to views: tokens

- Value source: `:root` (`global.css:6-39`) holds shadcn defaults; `.dark` (`global.css:41-89`) holds the Material tokens and remaps shadcn names (`--card` to `--surface-container` at `:60`, `--muted-foreground` to `--on-surface-variant` at `:69`, `--border` to `--outline-variant` at `:73`, `--input` to `--outline` at `:74`); `@theme inline` publishes them (`:91-142`).
- Usage (matches of two regexes over `bg|text|border|ring|divide|accent` prefixes; Material set = surface, on-surface(-variant), surface-container(-high), outline(-variant), the primary/success/warning/error container pairs; shadcn set = primary(-foreground), muted(-foreground), destructive, background, foreground, card, input, ring, accent, secondary):

| File | Material | shadcn |
| --- | ---: | ---: |
| `index.astro` | 2 | 1 |
| `AppBar.astro` | 6 | 2 |
| `RideSearch.tsx` | 1 | 0 |
| `RideSearchForm.tsx` | 5 | 5 |
| `RideSearchResults.tsx` | 23 | 3 |
| `RoutePicker.tsx` | 3 | 3 |
| `SavedRoutesPanel.tsx` | 18 | 14 |
| `field-styles.ts` | 8 | 5 |
| `Snackbar.tsx` | 3 | 2 |
| `button.tsx` (includes 5 variants the planner does not pass) | 1 | 26 |

- Reading: every planner file reads tokens; both vocabularies are in use and several files mix them (for example `bg-primary` beside `bg-surface-container`). Per the archived plan this is intentional (shadcn names remapped, Material roles added), so the plan should keep one rule: shadcn names for roles shadcn defines, Material names for surfaces and tonal containers.
- No token the planner depends on is missing from `@theme inline`.

### View to source: literals

See C4 and the baseline scan under Code References. The 8 matches map to C4 (7 matches: 4 literal colours in `RoutePicker.tsx`, the `rgb()` shadow, `theme-color`, plus `lg:h-[28rem]`) and one stock shadcn arbitrary value in `button.tsx:8` that shadcn regenerates and the plan should leave alone.

### Shared components

See C1 and C2. `Button` imports on the planner view: `RideSearchForm.tsx:3`, `SavedRoutesPanel.tsx:6` (plus `auth/SubmitButton.tsx:3`, outside scope).

### Agent rules

- `AGENTS.md:44-46` says to use `cn()`, that shadcn components live in `src/components/ui/` ("new-york") and to install with `npx shadcn@latest add [name]`. It contains no UI section: no token source, no "no literal colours" rule, no kitchen-sink pointer.
- A grep for `arbitrary`, `one-off` and `w-[` in `AGENTS.md`, `CLAUDE.md` and `.cursor/rules` returns 0 matches, so no rule invites one-off values.
- `.cursor/rules/10x-course.mdc` is the CLI-managed block; the UI rule belongs in `AGENTS.md` outside any `@przeprogramowani/10x-cli` block.
- Linter: ESLint with `eslint-plugin-jsx-a11y` is installed (`package.json`), and `lint-staged` runs `eslint --fix` on `*.{ts,tsx,astro}`; there is no screenshot-test tool (no Playwright config found at the repo root) and no Storybook.

## Code References

- `src/styles/global.css:6-39` - `:root` shadcn values; `:41-89` `.dark` Material + remapped values; `:91-142` `@theme inline`; `:149` `color-scheme: dark`
- `src/layouts/Layout.astro:9` - `class="dark"`; `:19` `theme-color` literal
- `src/pages/index.astro:6-19` - page shell: AppBar, heading, `RideSearch client:load`
- `src/components/AppBar.astro:6-10` - local `actionClass`; `:21` raw `<button>`
- `src/components/ui/field-styles.ts:3-24` - `controlBase`, `controlClass`, `actionButtonClass`, `iconButtonClass`, `fieldLabelClass`
- `src/components/ui/button.tsx:8-35` - cva base, variants, sizes
- `src/components/ride-search/RideSearch.tsx:13` - `panelClass`; `:46` idle hidden below `lg`
- `src/components/ride-search/RideSearchForm.tsx:52-82` - `SelectField`; `:200-215` sticky submit bar and `Button` override
- `src/components/ride-search/RideSearchResults.tsx:153-176` - results branches, no `loading`
- `src/components/ride-search/RoutePicker.tsx:48-65` - map colour constants and marker HTML; `:361` map frame classes
- `src/components/ride-search/SavedRoutesPanel.tsx:343-444` - entry form; `:489-580` list row and delete confirm
- `src/components/ui/Snackbar.tsx:177-185` - dismiss button
- `src/middleware.ts:5`, `:19-25` - protected `/`, redirect to sign in
- `context/archive/2026-12-01-planner-product-layout/plan.md:121`, `:210`, `:321` - 44 px targets, idle placeholder decisions

Baseline scan (the `/10x-ui` regex over `index.astro`, `AppBar.astro`, `Layout.astro`, `ui/button.tsx`, `ui/field-styles.ts`, `ui/Snackbar.tsx` and every file in `ride-search/`): **8 matches on 7 lines**: `Layout.astro:19`, `button.tsx:8`, `RoutePicker.tsx:54`, `:55`, `:58`, `:65` (2 matches), `:361`.

## Architecture Insights

- The previous change (`planner-product-layout`) built the token layer and shared field styles first, then restyled screens. Its output is the reason colours are clean and the component layer is the gap: shared styles are exported as class strings (`field-styles.ts`), not as components.
- shadcn `Button` is installed but sized below the 44 px target the planner needs, so views bypass it. Fixing the primitive removes the reason to bypass.

## Historical Context (from prior changes)

- `context/archive/2026-12-01-planner-product-layout/plan.md:66-68` - dark-only palette, shadcn tokens remapped, Material roles added (supported: the current `global.css` matches).
- `context/archive/2026-12-01-planner-product-layout/plan.md:98-108` - replace duplicated `controlClass` / `actionButtonClass` strings with a shared module (supported: `field-styles.ts` exists and is imported by 3 planner files; contradicted as a complete fix: they remain class strings, see C1).
- `context/archive/2026-12-01-planner-product-layout/plan.md:210` - idle placeholder only from `lg` (supported: `RideSearch.tsx:46`, `RideSearchResults.tsx:155`).
- `context/archive/2026-12-02-saved-routes-product-layout/` - saved-routes panel structure and Snackbar; not re-read for this audit (partial).

## Related Research

Not applicable. No prior `research.md` exists under `context/changes/` or `context/archive/`.

## Open Questions

1. **Not rendered**: no screenshot or browser pass was done, so C3's click-ring behaviour, C5's blank card and the Leaflet `var()` behaviour are code-based inferences. The plan's first phase or the implementation should confirm them in the running app (desktop plus one phone width).
2. **Leaflet colours** (C4): confirm in a browser whether `var(--primary)` works for the polyline (SVG) or needs a CSS class / computed value. Marker fill via the `divIcon` HTML is expected to work.
3. **Mixed vocabularies**: confirm the plan's rule "shadcn names for shadcn roles, Material names for surfaces and tonal containers", or choose to alias them.
4. **How far C2 goes**: only extract the primitives this view uses (`Input`/`Textarea`/`Select`/`Label`/`Checkbox`/`Card` is the upper bound); the plan should pick the 2-3 that remove the most duplication.
5. **Guard**: add a UI block to `AGENTS.md` and decide whether to add a lint check for literal colours (a new lint dependency is the learner's decision per the `/10x-ui` skill; the repo has ESLint and `lint-staged` but no existing colour rule).
