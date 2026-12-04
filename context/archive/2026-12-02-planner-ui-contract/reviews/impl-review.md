<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Planner UI Contract Implementation Plan

- **Plan**: context/changes/planner-ui-contract/plan.md
- **Scope**: Full plan (Phases 1-5 of 5)
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-04
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 7 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Automated verification (re-run during review)

- `npm run lint` — pass (exit 0)
- `npm run build` — pass (exit 0)
- Material-name scan over `src` — prints nothing
- Literal-value scan over planner paths + `Layout.astro` — only `Layout.astro:19`, `button.tsx:8` and `input.tsx:8` (accepted)
- ESLint probe (`bg-blue-500 text-on-surface #fff` in `ride-search/_probe.tsx`) — `no-restricted-syntax` fires; probe deleted, tree clean
- Manual items: all ticked with commit evidence. `states.md` marks hover and focus-visible as "shown" by live check only (no file evidence) — acceptable per the plan, noted.

## Findings

### F1 — Ghost hover overrides semantic text colours

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/ui/button.tsx:16 (affects SavedRoutesPanel Delete icon, AppBar sign-out, Snackbar Dismiss)
- **Detail**: `ghost` has `hover:text-accent-foreground`. The `text-destructive` / `text-primary` overrides the plan asks for apply only at rest; on hover the colour switches to `--accent-foreground`, so the Delete icon stops looking destructive exactly when the user is about to click it.
- **Fix**: Add `hover:text-destructive` / `hover:text-primary` next to the three overrides (or a `hover:text-current`-style rule on those call sites).
- **Decision**: FIXED

### F2 — Focus treatment is not one ring, and `outline-none` hides focus in forced-colors mode

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/components/ui/button.tsx:8, src/components/ui/input.tsx:6, src/components/ui/field-styles.ts:4, src/components/AppBar.astro:10, src/components/auth/PasswordToggle.tsx:17, src/pages/auth/{signin,signup,confirm-email}.astro
- **Detail**: Plan Desired End State: "one ring (`--ring`) through `focus-visible`". `Button`, `Input`, `Textarea` use `ring-[3px] ring-ring/50` + `border-ring`; links, brand link and password toggle use `ring-2 ring-ring`. Two widths and opacities. Separately, `outline-none` (Tailwind 4: `outline-style: none`) drops the box-shadow ring in forced-colors / high-contrast mode, leaving no focus indicator.
- **Fix A ⭐ Recommended**: Put one shared `focusRingClass` constant in `field-styles.ts` (the stock 3px `ring-ring/50` + `border-ring` treatment, with `outline-hidden`), use it in `buttonVariants`, `controlClass`, `signInLinkClass`, `AppBar`, `PasswordToggle` and the three auth `linkClass` strings.
  - Strength: Makes the plan's "one ring" literally true; the three duplicated auth `linkClass` strings collapse into one.
  - Tradeoff: Touches about 8 files; the link ring gets slightly thicker.
  - Confidence: HIGH — all call sites are known from the scan.
  - Blind spot: Not re-checked visually; needs a keyboard pass after the edit.
- **Fix B**: Only replace `outline-none` with `outline-hidden` and record in the plan that links use a 2px ring by design.
  - Strength: Minimal edit; fixes the accessibility gap.
  - Tradeoff: Leaves two ring styles, so the contract says "one" but the app has two.
  - Confidence: HIGH — mechanical change.
  - Blind spot: None significant.
- **Decision**: FIXED via Fix A

### F3 — Lint guard is narrower than AGENTS.md claims

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: eslint.config.js:71-100, AGENTS.md:53-60
- **Detail**: `files` covers `ride-search/**`, `ui/Snackbar.tsx` and `auth/**` only, so no `.astro` file is linted (`AppBar.astro`, auth pages and layouts), although AGENTS.md says the rule covers Astro frontmatter strings. The colour-function pattern is `(rgb|hsl|oklch)\(`, so `rgba(` and `hsla(` slip through; `ring-offset-white` and named colours in style strings also slip through. Verified with `eslint --stdin`: `hover:bg-blue-500`, template literals, `bg-[#fff]` and Material names are caught.
- **Fix**: Change the pattern to `(?:rgba?|hsla?|oklch)\(`, widen `files` to include `src/pages/**/*.astro`, `src/components/*.astro` and `src/layouts/**/*.astro` (confirm the Astro parser reaches frontmatter strings with a probe), and correct the AGENTS.md sentence if Astro still cannot be covered.
  - Strength: Guard matches what the rule file promises, including the app bar and auth pages this change cleaned.
  - Tradeoff: May surface existing hits (for example `Banner.astro` hex, see F8) that need an exclusion or a cleanup.
  - Confidence: MED — Astro frontmatter coverage by `no-restricted-syntax` is untested.
  - Blind spot: How many new violations appear after widening.
- **Decision**: FIXED

### F4 — Dev kitchen-sink client bundle is emitted in the production build

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/dev/planner-states.astro:4-10, src/components/dev/PlannerStatesSheet.tsx
- **Detail**: The route itself is inert in production (`import.meta.env.DEV` becomes `false`, 404 with empty body; manual check 4.8 passed). But `client:load` still makes Astro emit `dist/client/_astro/PlannerStatesSheet.*.js`, served as a static asset, containing the mock forecast strings. The plan says the dev page and sheet "are not built into production responses" (Performance Considerations). Harmless data, but it contradicts "dev only".
- **Fix**: Register the route only in dev (small Astro integration with `injectRoute` when `command === "dev"`), or accept and document it.
  - Strength: Keeps the production bundle free of dev-only code.
  - Tradeoff: A new small integration in `astro.config.mjs` for a dev page.
  - Confidence: MED — `injectRoute` behaviour with the Cloudflare adapter is not verified.
  - Blind spot: Whether the `.mjs` chunk dead code is also dropped.
- **Decision**: FIXED

### F5 — `--success`, `--warning`, `--destructive-foreground` exist only under `.dark`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/styles/global.css:6-38 (`:root`), :58-60 (`.dark`)
- **Detail**: `@theme inline` publishes the three tokens, but `:root` does not define them. Works only because `Layout.astro` hardcodes `class="dark"`; anyone who drops the class gets transparent chips. The plan accepts dark-only, but the stock light `:root` block now describes a theme the app cannot render correctly.
- **Fix**: Add light-theme values for the three tokens in `:root`, or add a one-line comment in `global.css` stating `:root` is unused stock shadcn output and the app is dark-only.
- **Decision**: FIXED (comment)

### F6 — Unlisted visual deltas from stock shadcn components

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Scope Discipline
- **Location**: src/components/ui/card.tsx:8, src/components/ui/input.tsx:6, src/components/ui/button.tsx:14, src/components/ui/textarea.tsx:11, src/components/ride-search/RideSearch.tsx:33,45,51, src/components/ui/field-styles.ts
- **Detail**: The plan's intended visual deltas are chips, delete-confirm tints, route line colour and 44 px buttons. Actual extras: `Card` keeps stock `flex flex-col gap-6 border py-6 shadow-sm` (the old `panelClass` had no shadow, border or gap; `RideSearch.tsx` overrides only radius and padding); `controlClass` uses `rounded-md` (was `rounded-lg`), adds `shadow-xs` and `bg-transparent`; `outline` Button lost its `dark:bg-input/30` fill; the notes `Textarea` gets `field-sizing-content min-h-16` (was `min-h-24`, now auto-grows); `controlClass` lives in `input.tsx`, not `field-styles.ts` as planned. The 2.7 screenshot comparison was ticked, so the look was likely accepted, but the plan does not record these.
- **Fix A ⭐ Recommended**: Add a short "Deviations" addendum to `plan.md` and `tokens.md` listing the accepted deltas, and move `controlClass` back to `field-styles.ts` (so `textarea.tsx` stops importing from `input.tsx`).
  - Strength: Keeps the plan the source of truth for future reviews; the deltas were visually checked at 2.7.
  - Tradeoff: Plan becomes a slightly moving target.
  - Confidence: HIGH — the deltas are small and already screenshot-reviewed.
  - Blind spot: Whether the shadow/border on cards was intended by the human reviewer.
- **Fix B**: Override `Card`/`Input`/`Textarea` per use to restore the old look (`shadow-none border-0 gap-0 py-0`, `rounded-lg`, `min-h-24`).
  - Strength: Zero visual change from before.
  - Tradeoff: Fights the shadcn components and repeats overrides on every use.
  - Confidence: MED — may undo deltas the reviewer liked.
  - Blind spot: Compare against `after-desktop.png`.
- **Decision**: FIXED via Fix A

### F7 — Form error text not tied to its input

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/auth/FormField.tsx:44-57
- **Detail**: Plan says the auth form's "error markup" is unchanged, but the file now sets `aria-invalid` without `aria-describedby`/error `id`. Screen readers announce "invalid" with no reason. The gap predates this change; the refactor introduced `aria-invalid` here, which makes the missing link more visible. The planner fields (`SavedRoutesPanel`) already do this correctly.
- **Fix**: Give the error `<p>` an `id` and set `aria-describedby` on the `Input` when an error exists, as `SavedRoutesPanel` does.
- **Decision**: FIXED

### F8 — Palette/hex literals remain outside the cleaned scope

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/ui/LibBadge.astro:10, src/components/Banner.astro:28-40
- **Detail**: `LibBadge.astro` still has `bg-blue-900/50 text-blue-200` and nothing imports it (dead code); the plan only required the class rename. `Banner.astro` uses hex in `<style>` and renders on every page for missing-config errors; it is explicitly out of scope in the plan. Both violate the "no hex, no palette classes" AGENTS.md rule.
- **Fix**: Delete `LibBadge.astro` if confirmed unused; leave `Banner.astro` as a recorded deferred charge (or a follow-up change).
- **Decision**: FIXED (LibBadge.astro deleted; Banner.astro stays deferred)

### F9 — Redundant and stale details

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/AppBar.astro:11,23; src/components/ui/button.tsx:21; context/changes/planner-ui-contract/tokens.md:3,7; states.md:3
- **Detail**: `signOutClass` includes `buttonVariants({variant:"ghost"})` and `Button variant="ghost"` applies it again (use `className="text-primary"`). `Button size="sm"` is `h-8`, below the 44 px target, and only the sheet uses it. `tokens.md` header still says "Phase 1" and "values unchanged" without noting the route-line `#6750a4` to `#4f378b` and tint changes. `states.md:3` still says "The parent saves these screenshots after this phase". The marker ring uses `var(--foreground)` (not white), which the plan did not list.
- **Fix**: Tidy the four spots in one pass.
- **Decision**: FIXED

### F10 — `no-console` is `warn`, AGENTS.md reads as an error

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: eslint.config.js:22
- **Detail**: Pre-existing and untouched by this change. AGENTS.md hard rules say the rule must never be disabled or suppressed; `warn` does not fail CI.
- **Fix**: Out of scope for this change; record as a follow-up if you want it as an error.
- **Decision**: SKIPPED (out of scope)
