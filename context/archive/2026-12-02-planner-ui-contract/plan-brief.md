# Planner UI Contract — Plan Brief

> Full plan: `context/changes/planner-ui-contract/plan.md`
> Research: `context/changes/planner-ui-contract/research.md`

## What & Why

Put the ride planner (`/`) on one design-system contract so the next view inherits tokens and components instead of copying literals. The planner already reads tokens almost everywhere; the drift is in the component layer (11 raw buttons, class-string fields and panels, mixed focus rings), a missing loading state, and two token vocabularies side by side. No ride-planning behaviour changes.

## Starting Point

Dark-only app on shadcn "new-york" with a Material palette remapped into `.dark` in `src/styles/global.css`. Hardcoded-value scan baseline: 8 matches on 7 lines. Material class names appear 70 times in 10 planner files and 17 times in 8 auth files. `Button` exists but is 36 px, so views bypass it. `AGENTS.md` has no UI section.

## Desired End State

One vocabulary (shadcn names only), every planner control built from `Button`, `Input`, `Textarea` or `Card`, one `focus-visible` ring, map markers and route line coloured from the tokens, a loading placeholder while a search runs, a dev-only page showing the 7 states, and an `AGENTS.md` block plus ESLint rule that stop literal colours coming back.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Design system | Extend the existing one; no `shadcn init` | A worse existing system beats a better one brought in | Research |
| Theme | Stay dark-only | Settled by `planner-product-layout` | Research |
| New components | shadcn `Input`, `Textarea`, `Card`; native select, checkbox and label stay | No new dependency; phone pickers stay native | Plan |
| Token naming | shadcn names only; Material names deleted | One vocabulary, chosen by the user | Plan |
| Auth pages | Rename their classes in this change, then delete Material tokens | Deleting tokens would break them otherwise | Plan |
| Verdict colours | New `--success`, `--warning`; chips as `/20` tints | shadcn has no success or warning role | Plan |
| Map colours | Read tokens (`var()` for markers, CSS class for the line) | A palette change then reaches the map | Plan |
| Guard and gate | Dev-only kitchen sink, `AGENTS.md` block, scoped ESLint rule | A failing check beats a forgotten rule | Plan |
| Idle panel on phones | Stays hidden below `lg` | Deliberate in the earlier layout change | Research |

## Scope

**In scope:** token values and mapping, `Input`/`Textarea`/`Card`, `Button` sizes and variants, the planner view and app bar, the 8 auth files (class rename), loading state, kitchen sink, `AGENTS.md` UI block, ESLint rule.

**Out of scope:** light theme, new planner behaviour, shadcn `Label`/`Checkbox`/`Select`/`Skeleton`, screenshot-test tooling, unused `--sidebar-*` and `--chart-*` tokens, Banner, auth layout changes.

## Architecture / Approach

Add before remove. Phase 1 adds the shadcn-named palette and components while the Material tokens still exist, so the build stays green. Phase 2 migrates the planner; Phase 3 migrates auth and only then deletes the Material tokens. The raw values and the old-to-new mapping are deposited in `tokens.md` in this folder.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Token layer and shared components | Palette under shadcn names, new tokens, `Input`/`Textarea`/`Card`, 44 px `Button` | Default `Button` size change shifts auth and planner buttons |
| 2. Planner on the contract | No raw buttons, no Material names, one focus ring, map from tokens | Visual drift in chips, map line and saved-route rows |
| 3. Auth pages and delete Material tokens | One vocabulary across `src` | `FormField` swap to `Input` is the one non-mechanical edit |
| 4. States and visual gate | Loading branch, `/dev/planner-states`, `states.md`, screenshots | Saved-routes states cannot be mocked; checked live |
| 5. Guard | `AGENTS.md` UI block, ESLint rule | Rule does not see `class=""` in Astro templates |

**Prerequisites:** a signed-in dev session (local Supabase) for the before and after screenshots; network access for `npx shadcn@latest add`.
**Estimated effort:** about 5 sessions across 5 phases.

## Open Risks & Assumptions

- Nothing has been rendered yet; the click-ring, the blank loading card and `stroke` from a CSS class on the Leaflet line are inferences to confirm in Phases 2 and 4.
- Chip text on `/20` tints needs a contrast check in the dark theme (Phase 2 manual).
- ESLint covers TypeScript and Astro frontmatter strings only; Astro template classes rely on the written scan.

## Success Criteria (Summary)

- No Material class or variable remains in `src`, and the planner scan lists only `Layout.astro:19` and the stock `ring-[3px]` lines.
- Keyboard users see one consistent ring; mouse clicks leave none; a search shows a loading card.
- A probe with a literal colour fails `npm run lint`.
