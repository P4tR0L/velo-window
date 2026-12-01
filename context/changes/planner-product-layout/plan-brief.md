# Planner on a Product Layout — Plan Brief

> Full plan: `context/changes/planner-product-layout/plan.md`

## What & Why

Restyle the signed-in ride planner into one dark, Material-style page that is easy to use on a phone, replacing the default Astro starter look. It is roadmap slice S-01 of milestone M-02 and builds the shared frame (tokens, app bar, field styles) that the home, account and saved-routes slices reuse. It changes layout only; no ride-planning behavior changes.

## Starting Point

The planner works but sits in a narrow purple glass card with starter chrome (title "10x Astro Starter", a bare top strip). Criteria come before the map, the map is a fixed 288 px, and each result leads with an hourly table, so the verdict is buried. Colors are hardcoded and duplicated across four components.

## Desired End State

A rider opens `/dashboard` and sees a "Velo Window" app bar and a dark page. On a wide screen the map, criteria and search are on the left, and results then saved routes are on the right. On a phone it is one column (map, criteria, results, saved routes) with the search button pinned to the bottom, and the page scrolls to the results when a search finishes. Each window leads with its verdict chip and summary.

## Key Decisions Made

| Decision            | Choice                                                                          | Why                                                                    |
| ------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Wide layout         | Two panes: inputs left, results then saved routes right                         | Inputs and the answer are visible together; map gets real size         |
| Phone layout        | One column in task order, search button pinned in the form                      | Main action always reachable; no hidden step state                     |
| Pinned button       | `sticky bottom-0` inside the form, not `position: fixed`                        | Releases into flow after the form so results follow; avoids keyboard issues |
| Saved-routes panel  | Slot + color alignment only; logic and structure untouched                      | Looks coherent after S-01 without absorbing S-04                       |
| Material approach   | Hand-built tokens in `global.css`, `dark` class, Roboto via `@fontsource`       | No heavy runtime on Workers SSR; reused by S-02..S-04                  |
| Assessment layout   | Verdict chip and summary first, advice and tips next, hourly table last         | The rider's answer comes first, with no extra clicks                   |
| App bar             | New `AppBar.astro` (wordmark, email + Sign out, or Sign in / Sign up), not sticky | One frame for all slices; keeps phone height                           |
| App bar placement   | Pages opt in; `Layout.astro` does not render it                                 | Welcome and auth pages would get a double header otherwise             |
| Results on phone    | Scroll results into view when a search finishes (below `lg`, reduced-motion aware) | The pinned button sits above the results; presentation only            |
| Saved panel on phone | After the results                                                              | Map and criteria come first; S-04 can improve the panel's reach         |

## Scope

**In scope:** tokens, font, dark class, viewport and title fix, `AppBar.astro`, shared field styles, two-pane/one-column layout, map-first form with pinned button, map restyle, saved-panel slot and colors, verdict-first result cards, idle and error states, scroll-to-results on phones.

**Out of scope:** new ride-planning behavior, home page (S-02), account screens (S-03), saved-routes UX redesign (S-04), Material component library, light theme, dark map tiles, test runner.

## Architecture / Approach

Frame first, so later edits use tokens instead of hardcoded colors. `global.css` remaps the shadcn semantic tokens to a Material dark palette (so `Button` restyles for free) and adds the missing Material roles (surface containers, outline, tonal verdict colors). `RideSearch.tsx` owns the grid because it already owns the three regions. `Topbar.astro` stays until S-02 deletes `Welcome.astro`.

## Phases at a Glance

| Phase                                   | What it delivers                                                          | Key risk                                                       |
| --------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1. Material foundation and app bar      | Tokens, Roboto, dark class, viewport, `AppBar.astro`, shared field styles | Remapped tokens shift auth and home pages (checked manually)   |
| 2. Planner page layout                  | Two-pane/one-column grid, map-first form, pinned button, map and saved-panel restyle | Pinned bar vs. on-screen keyboard and Leaflet touch      |
| 3. Verdict-first results and phone reveal | Verdict-first cards, idle/error states, scroll to results, final width pass | Contrast of tonal chips on the dark surface                   |

**Prerequisites:** none; S-01 has no blockers (M-01 is closed).
**Estimated effort:** about 3 sessions, one per phase, each ending at a manual check.

## Open Risks & Assumptions

- Saved routes sit at the end of the page on a phone, so picking one means scrolling down and back up; S-04 may revisit this.
- The pinned button's behavior with a real on-screen keyboard can only be fully confirmed on a real phone.
- Remapping shadcn tokens also darkens the body behind auth pages and Welcome; they keep their own `bg-cosmic` look and are checked manually.
- No automated UI tests exist; correctness rests on lint, build, palette greps and the manual width checks.

## Success Criteria (Summary)

- The planner is one dark Material-style page; no starter title, chrome or palette remains on it.
- On a phone the rider can place a route, set criteria, search and read the verdict without hunting.
- Every search and saved-route interaction behaves exactly as before.
