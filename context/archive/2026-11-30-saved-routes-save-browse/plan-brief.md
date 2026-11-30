# Save and Browse Routes — Plan Brief

> Full plan: `context/changes/saved-routes-save-browse/plan.md`

## What & Why

A rider can save the route on the map under a name (with optional notes and, if they choose, their ride criteria) and pick it again later, instead of re-placing the start and turnaround every time. This is roadmap item S-04 (US-02, FR-004, FR-005) and the first slice that stores user data. The saved route, not a weather snapshot, is the thing the rider keeps.

## Starting Point

The planner already has the map picker, ride criteria and search (S-01 to S-03), but nothing reads or writes the database: `supabase/` has no migrations, tables or RLS. The planner's `criteria` and `route` state sits inside `RideSearchForm`, and the map never moves its viewport on its own.

## Desired End State

On the dashboard, a "Saved routes" panel above the search form lists the rider's routes (newest first) and has a small save form. Selecting a route puts its points on the map (view fits them) and fills the saved criteria if it has any; the rider then presses "Find ride windows". Other riders can never see or change these rows.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Saving criteria | Opt-in checkbox, off by default; selecting a route with criteria overwrites the form's, one without leaves them | Keeps "optional" literal and never surprises a rider who only wants the geometry | Plan |
| Duplicate names | Rejected; trimmed, case-insensitive, unique per rider | Keeps the list unambiguous and gives S-05's rename the same rule | Plan |
| Route limit | 20 per rider, refused server-side | Bounds storage and keeps the phone list short | Plan |
| Where it lives | Panel inside the planner, above the search form | One flow (pick, tweak, search) with no extra page or hand-off of coordinates | Plan |
| Selecting a route | Loads only; no automatic search | Avoids weather and AI calls on mis-taps and lets the rider adjust the day first | Plan |
| Access path | API routes using the rider's own session client, RLS on, select and insert policies only | The database, not just the API, enforces ownership; update/delete policies wait for S-05 | Plan |
| Verification | `check:saved-routes` script in CI plus a manual two-account RLS check | No test runner or Docker; matches the S-01 to S-03 pattern | Plan |

## Scope

**In scope:** `saved_routes` table with RLS, shared validation, list and create API, saved-routes panel with save form and list, map fit-to-route, state lifted into `RideSearch`, check script and CI step.

**Out of scope:** edit, delete and rename (S-05); search, paging or sorting of the list; auto-search on select; storing weather or assessments; sharing, GPX, road routing; test runner, Docker or an RLS test in CI.

## Architecture / Approach

Bottom-up. First the table and a pure contract (schemas, types, row mapping, limits) with a check script. Then `GET`/`POST /api/saved-routes`, which build a cookie-based Supabase client so RLS runs as the rider, return typed errors (`DUPLICATE_NAME`, `LIMIT_REACHED`, `STORAGE_UNAVAILABLE`) and send `no-store`. Last the UI: planner state moves up into `RideSearch`, `RoutePicker` gains a fit-to-points trigger, and the new panel reads and writes through a `useSavedRoutes` hook. Route points live only in the table and in React state.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Storage and contract | Migration (table, unique name index, RLS select/insert), shared schemas, types and mapping, `check:saved-routes` in CI | A wrong constraint or policy that is hard to undo once applied to the hosted database |
| 2. Saved-routes API | List and create endpoints with duplicate, limit and storage errors | The limit count is not atomic with the insert, so two simultaneous saves can pass 20 |
| 3. Planner UI | Lifted state, map fit trigger, list and save form, manual end-to-end and two-account check | The state-lifting refactor can regress the existing search form |

**Prerequisites:** Supabase project with the existing `SUPABASE_URL` and `SUPABASE_KEY`; a human step to run `npx supabase link` and `npx supabase db push` before Phase 3 reaches `main` (the Worker auto-deploys from `main`, migrations do not). Two test accounts for the RLS check.
**Estimated effort:** ~3 sessions across 3 phases.

## Open Risks & Assumptions

- The 20-route limit, 60-character name and 500-character notes limits are starting values chosen without asking; adjust after real use.
- Until S-05 ships there is no delete, so a rider who reaches 20 routes is stuck at the limit.
- RLS is checked by hand, not in CI, so any later policy edit needs the two-account check repeated.
- Schema changes are not undone by `wrangler rollback`; reverting needs a new migration.
- A saved route's coordinates are returned to its owner only, are never logged, and never go to the AI (the search API keeps sending only bearing and distance).

## Success Criteria (Summary)

- A rider can save the route on the map, reload the page, and select it again with points and (if saved) criteria restored, without placing the points again.
- Duplicate names and the 21st route are refused with clear messages; invalid or out-of-range routes never reach the database.
- One rider can never read or write another's routes, and no coordinates leak into the URL, local storage or console.
