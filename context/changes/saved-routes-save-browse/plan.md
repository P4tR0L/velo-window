# Save and Browse Routes Implementation Plan

## Overview

Add a per-rider `saved_routes` table protected by RLS, a list/create API, and a "Saved routes" panel in the ride planner. A rider can save the route currently on the map (name, start, turnaround, optional notes, optionally the current ride criteria), see their saved routes, and load one back into the map and form without re-picking points. Roadmap item S-04 (US-02, FR-004, FR-005, NFR: location privacy). Edit and delete are S-05.

## Current State Analysis

- Nothing in the app touches the database yet. `supabase/` holds only `config.toml`; there are no migrations, tables, RLS policies or generated types.
- Planner state lives inside `RideSearchForm`: `criteria` (`RideCriteria`) and `route` (`RoutePickerValue`) are local `useState`. A sibling panel cannot read them to save, or write them to load, until the state is lifted into `RideSearch`.
- `RoutePicker` renders whatever `value` it is given but never moves the viewport, except for "Use my location". A route loaded from outside would be drawn off-screen.
- Route and criteria validation already exists in `src/lib/schemas/ride-search-request.ts` (point ranges, 1–100 km one-way, wind and temperature presets). The save schema must apply the same rules.
- `src/lib/supabase.ts` builds a cookie-based server client (or returns `null` when env vars are missing). `src/middleware.ts` sets `locals.user` but does not expose the client, so each API route builds its own from the request cookies and RLS runs as the rider.
- No test runner. S-01 to S-03 are verified by `check:*` scripts run in CI (`.github/workflows/ci.yml`) plus manual checks.

## Desired End State

On the dashboard planner, a signed-in rider places two points, types a name (optionally notes and "Also save my current ride criteria"), and saves. The route appears at the top of a "Saved routes" list that survives reload and sign-out/sign-in. Selecting a saved route puts its points on the map (viewport fits them), shows the saved criteria in the form if the route has any, and leaves the rider to press "Find ride windows". Another rider never sees or touches these rows. Verification: the automated checks below pass, and the manual two-account walkthrough in Phase 3 behaves as described.

### Key Discoveries:

- `src/components/ride-search/RideSearchForm.tsx:83-98` owns `criteria`/`route` state; `handleSubmit` (`:100-119`) holds the route checks (both points present, `distanceKm` within `MIN_LEG_KM`..`MAX_LEG_KM`) that save must repeat.
- `src/components/ride-search/RoutePicker.tsx:160-236` keeps the Leaflet map in refs and already defers work until the map is ready via `pendingCenterRef` — the same pattern fits a deferred "fit to points".
- `src/lib/schemas/ride-search-request.ts:9-34` defines `pointSchema`, the criteria field rules and the distance refinement; these are what the save schema must share, not copy.
- `src/pages/api/ride-windows/search.ts:19-50` is the API pattern: `prerender = false`, `locals.user` 401, `safeParse`, typed `ApiErrorBody`.
- `types.ts` must stay free of runtime code and non-relative imports so the `check:*` scripts can run under `node --experimental-strip-types` (`src/types.ts:1-6`). Scripts import with explicit `.ts` relative paths.
- `main` auto-deploys the Worker (`context/deployment/deploy-plan.md`), but migrations do not ship with it: they need a manual `npx supabase db push`, and schema changes are not undone by `wrangler rollback`.

## What We're NOT Doing

- Editing or deleting saved routes, renaming, changing a route's points (S-05). Consequently the table gets only `select` and `insert` policies now; S-05 adds `update`/`delete` in its own migration.
- Searching, paging, sorting or grouping the saved list. Newest first, at most 20 routes.
- Auto-running a search when a route is selected.
- Saving weather results, assessments or search history.
- Sharing routes between riders, GPX import, road routing, sport integrations (PRD Non-Goals).
- A test runner, local Supabase via Docker, or an RLS test in CI.
- Persisting the loaded route or form state in `localStorage`, the URL or cookies. Route points are retained only in `saved_routes` (privacy NFR).
- Third-party sign-in (S-06) or any change to the search API or its AI contract.

## Implementation Approach

Bottom-up, each phase safe to ship alone. Phase 1 lays the table and the pure, dependency-free contract (schemas, types, row mapping, constants) with a check script, so the rules are tested before anything calls them. Phase 2 adds the API on top of an RLS-protected table using the rider's own session. Phase 3 lifts planner state and builds the UI. The migration must be applied to the hosted project before Phase 3 reaches `main`, because the UI is the first caller.

Decisions settled during planning: criteria are saved only when an opt-in checkbox (off by default) is ticked, and selecting a route with criteria overwrites the form's criteria while one without leaves them alone; names are trimmed and unique per rider case-insensitively, a duplicate is rejected; at most 20 routes per rider, refused server-side; the UI lives inside the planner; selecting only loads (no auto search); verification is a `check:saved-routes` script in CI plus a two-account manual RLS check.

Derived defaults (not asked): name 1–60 characters after trim; notes optional, at most 500 characters; criteria are all-or-nothing; the list is ordered newest first; saving always creates a new route; the API sends `Cache-Control: no-store` and never logs route data; `user_id` comes from the database default `auth.uid()`, not from the request body.

## Phase 1: Storage and contract

### Overview

Create the `saved_routes` table with RLS, the shared validation, DTO types and pure row mapping, and a check script wired into CI. No runtime caller yet.

### Changes Required:

#### 1. Migration: table, constraints, RLS

**File**: `supabase/migrations/20261130140000_saved_routes.sql`

**Intent**: Create the first user-data table, owned by one rider, with the database enforcing the same shape the API validates, and RLS so a rider can only read and insert their own rows.

**Contract**: Table `public.saved_routes` — `id uuid` pk (default `gen_random_uuid()`); `user_id uuid not null` references `auth.users` on delete cascade, default `auth.uid()`; `name text not null` (trimmed length 1–60); `start_latitude`, `start_longitude`, `turnaround_latitude`, `turnaround_longitude` as `double precision not null` with range checks (±90 / ±180); `notes text null` (≤500); nullable criteria columns `iso_weekday`, `start_hour`, `end_hour`, `max_wind_kmh`, `min_temp_c` that are either all null or all set (check constraint, with the same ranges as `RideCriteria`); `created_at timestamptz not null default now()`. Unique index on `(user_id, lower(name))`; index on `(user_id, created_at desc)`. `alter table ... enable row level security`. Two policies only, both `to authenticated`: select `using (user_id = (select auth.uid()))`, insert `with check (user_id = (select auth.uid()))`. No policies for `anon`. A comment in the file notes that update/delete policies arrive with S-05.

#### 2. Shared field schemas

**File**: `src/lib/schemas/ride-fields.ts` (new); `src/lib/schemas/ride-search-request.ts` (modified)

**Intent**: Move the route point, route (with the 1–100 km refinement) and criteria field rules out of the search schema so the search and save schemas cannot drift apart. The search schema's behaviour and error messages must not change.

**Contract**: Exports a point schema, a route schema (start + turnaround, distance-bounded, error path `route`), and the criteria field shapes (weekday, hours, wind and temperature presets). Relative imports with `.ts` extensions only, so scripts can load it under node strip-types.

#### 3. Save request schema

**File**: `src/lib/schemas/saved-route-request.ts` (new)

**Intent**: Validate the body of "save a route": trimmed name, optional notes, route, and optional criteria that are complete or absent.

**Contract**: `savedRouteRequestSchema` → `{ name: string (trimmed, 1–60), notes?: string (trimmed, ≤500; blank becomes absent), route: {start, turnaround}, criteria?: RideCriteria-shaped }`. Criteria reuse the same wind/temperature presets and `endHour > startHour` rule as search. Exports the inferred `SavedRouteRequest` type.

#### 4. Types, constants and pure mapping

**File**: `src/types.ts`; `src/lib/saved-routes/mapping.ts` (new)

**Intent**: Define what the API returns and keep the row↔DTO conversion and the limit/name rules in one pure module that the service, the UI and the check script all import.

**Contract**: In `types.ts`: `SavedRoute` (`id`, `name`, `notes: string | null`, `route: {start, turnaround}`, `criteria: RideCriteria | null`, `createdAt: string`), `SavedRoutesResponse` (`{ routes: SavedRoute[] }`), `SavedRouteResponse` (`{ route: SavedRoute }`), and `SavedRouteErrorCode = "UNAUTHENTICATED" | "INVALID_REQUEST" | "DUPLICATE_NAME" | "LIMIT_REACHED" | "STORAGE_UNAVAILABLE"` with an error body shaped like `ApiErrorBody`. In `mapping.ts`: `MAX_SAVED_ROUTES = 20`, `MAX_NAME_LENGTH = 60`, `MAX_NOTES_LENGTH = 500`, a `SavedRouteRow` type matching the table, `savedRouteFromRow(row)`, `rowFromRequest(request)` (omits `user_id`; criteria columns null when absent), `isAtRouteLimit(count)`, and `nameKey(name)` (trimmed, lower-cased) matching the unique index.

#### 5. Check script and CI

**File**: `scripts/check-saved-routes.ts` (new); `package.json`; `.github/workflows/ci.yml`

**Intent**: Named-case checks for the rules above, run in CI like the other `check:*` scripts. No network, no database.

**Contract**: Script `check:saved-routes` (`node --experimental-strip-types scripts/check-saved-routes.ts`), exits non-zero on first failure. Cases include: valid request with and without criteria; name trimmed; whitespace-only and 61-character names rejected; 60-character name accepted; notes 500 accepted, 501 rejected; blank notes dropped; criteria with an unsupported wind preset rejected; `endHour <= startHour` rejected; route legs just under 1 km and just over 100 km rejected, boundary accepted; row mapping round-trip with and without criteria (null criteria columns → `criteria: null`); `rowFromRequest` never contains `user_id`; `nameKey("Saturday loop")` equals `nameKey("  saturday LOOP ")`; `isAtRouteLimit(19)` false, `isAtRouteLimit(20)` true. New CI step `npm run check:saved-routes` after `check:route`.

### Success Criteria:

#### Automated Verification:

- Saved-route checks pass: `npm run check:saved-routes`
- Existing route checks still pass after the schema extraction: `npm run check:route`
- Existing window and recommendation checks pass: `npm run check:windows; npm run check:recommendations`
- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- CI runs the new check: `rg "check:saved-routes" .github/workflows/ci.yml package.json`

#### Manual Verification:

- Migration applies to the hosted project (human step: `npx supabase link --project-ref <ref>`, then `npx supabase db push`) and `saved_routes` appears in the dashboard Table Editor.
- In the dashboard, `saved_routes` shows RLS enabled with exactly two policies: select and insert, both for `authenticated`.
- A direct REST read with only the anon key and no user session (`GET <SUPABASE_URL>/rest/v1/saved_routes`) returns no rows or is refused.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Saved-routes API

### Overview

Add list and create endpoints that talk to the table as the signed-in rider, enforce the duplicate-name and 20-route rules, and return typed errors. Nothing in the UI calls them yet.

### Changes Required:

#### 1. Service

**File**: `src/lib/services/saved-routes.ts` (new)

**Intent**: Keep the Supabase calls and the business rules out of the route handler.

**Contract**: `listSavedRoutes(client)` → routes newest first, mapped through `savedRouteFromRow`. `createSavedRoute(client, request)` → `{ ok: true, route } | { ok: false, code }`: first counts the rider's routes and returns `LIMIT_REACHED` when `isAtRouteLimit(count)`; then inserts `rowFromRequest(request)` and maps Postgres unique violation (`23505`) to `DUPLICATE_NAME`; any other database error to `STORAGE_UNAVAILABLE`. The count check is not atomic with the insert, so two simultaneous saves at 19 routes could reach 21; that is accepted at this scale. Takes a `SupabaseClient`; never logs route data or database errors.

#### 2. API route

**File**: `src/pages/api/saved-routes/index.ts` (new)

**Intent**: `GET` returns the rider's saved routes; `POST` creates one. Same shape and conventions as the search endpoint.

**Contract**: `export const prerender = false`. Both handlers: 401 `UNAUTHENTICATED` when `locals.user` is missing; 503 `STORAGE_UNAVAILABLE` when `createClient(request.headers, cookies)` returns `null`. `POST`: non-JSON or schema failure → 400 `INVALID_REQUEST`; `LIMIT_REACHED` and `DUPLICATE_NAME` → 409; success → 201 with `SavedRouteResponse`. `GET` success → 200 with `SavedRoutesResponse`. All responses carry `Content-Type: application/json` and `Cache-Control: no-store`. Error bodies use generic messages that do not echo the request.

### Success Criteria:

#### Automated Verification:

- Saved-route checks still pass: `npm run check:saved-routes`
- Linting passes: `npm run lint`
- Production build passes: `npm run build`

#### Manual Verification:

- Signed out, `GET` and `POST /api/saved-routes` both return 401 with code `UNAUTHENTICATED`.
- Signed in (call `fetch` from the dashboard's browser console), `POST` with a valid body returns 201 and the new route; `GET` lists it first.
- Posting the same name again, in a different case or with extra spaces, returns 409 `DUPLICATE_NAME`; a 21st distinct name returns 409 `LIMIT_REACHED`; a body with a 120 km route or a blank name returns 400 `INVALID_REQUEST`.
- A second account's `GET` does not include the first account's routes.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Planner UI

### Overview

Lift the planner's `criteria` and `route` state into `RideSearch`, let `RoutePicker` fit the viewport on request, and add the saved-routes list and save form. Finish with the manual end-to-end and two-account RLS walkthrough.

### Changes Required:

#### 1. Shared route check

**File**: `src/lib/route/validate-route.ts` (new); `src/components/ride-search/RideSearchForm.tsx`

**Intent**: The "both points placed, one-way distance within bounds" check is needed by both Find and Save. Extract it once so the messages cannot diverge.

**Contract**: `routeProblem(route: { start: RoutePoint | null; turnaround: RoutePoint | null }): string | null`, returning the same two messages the form shows today ("Place a start and a turnaround point on the map." and the one-way distance range message) or `null`. Relative `.ts` imports only.

#### 2. Lift planner state

**File**: `src/components/ride-search/RideSearch.tsx`; `src/components/ride-search/RideSearchForm.tsx`

**Intent**: `RideSearch` owns `criteria`, `route` and a `fitRequest` counter; `RideSearchForm` becomes controlled by them. Search behaviour, validation messages and the 24-hour range check stay as they are.

**Contract**: `RideSearchForm` props gain `criteria`, `onCriteriaChange`, `route`, `onRouteChange`, `fitRequest`. Loading a saved route clears any stale range error. The form still owns its error state (`rangeError`, `routeError`) and still passes only `{ criteria, route }` to `onSearch`.

#### 3. Map fit trigger

**File**: `src/components/ride-search/RoutePicker.tsx`

**Intent**: When a saved route is loaded the map must show it, whatever the previous zoom and position.

**Contract**: New optional prop `fitRequest?: number`. When it changes to a new value, fit the map to the current start and turnaround (padding, with a maximum zoom so a 1 km route is not shown at street-corner scale). If the map has not finished loading, defer the fit the way `pendingCenterRef` defers a centre. A change to `value` alone (placing or dragging points) must not move the viewport. Overlays are still drawn through the existing `drawRoute` path.

#### 4. Saved-routes hook

**File**: `src/components/hooks/useSavedRoutes.ts` (new)

**Intent**: Own list loading and saving, with the same style as `useRideWindowSearch` (states, typed error codes, stale-response guard).

**Contract**: Returns `{ listState, routes, save(input): Promise<SaveOutcome> }`. `listState` covers loading, ready, and error (with retry). `save` posts the request body, prepends the returned route to `routes` on 201, and returns the typed error code otherwise. Unknown or network failures map to `STORAGE_UNAVAILABLE`. Route data stays in React state only: no `localStorage`, no URL, no console output.

#### 5. Saved routes panel

**File**: `src/components/ride-search/SavedRoutesPanel.tsx` (new); `src/components/ride-search/RideSearch.tsx`

**Intent**: One section above the search form with two parts: a list to pick from, and a save form for what is currently on the map.

**Contract**: Props: current `route`, current `criteria`, `onSelect(route: SavedRoute)`. Rendered by `RideSearch` above `RideSearchForm`; it is a sibling of the search form (its own `<form>` for saving), never nested inside it.
- List: newest first; each item shows name, one-way distance and compass heading (reuse `distanceKm`, `initialBearingDeg`, `compassPoint`), a short criteria summary when the route has criteria, and a notes snippet; touch targets at least 44 px; the item whose points equal the current route is marked selected. Empty state explains how to save a first route. Selecting calls `onSelect`; `RideSearch` then sets `route`, sets `criteria` only when the saved route has criteria, and increments `fitRequest`. It does not start a search.
- Save form: name (required, max 60), notes (optional, max 500), checkbox "Also save my current ride criteria" (unchecked by default). A line shows what will be saved ("12.3 km one way, heading NE" or "Place a start and a turnaround on the map first"). Client checks use `routeProblem` and the name length; the server rules still apply. On success: show a polite "Saved" message, clear name, notes and checkbox. Errors by code: `DUPLICATE_NAME` "You already have a route with this name.", `LIMIT_REACHED` "You've reached the limit of 20 saved routes.", `UNAUTHENTICATED` with the same "Go to sign in" link used by the search results, `STORAGE_UNAVAILABLE` "Saved routes are unavailable right now. Try again in a moment.", `INVALID_REQUEST` a generic "check the name and route" message.
- Styling follows `RideSearchForm` (`cn()` for conditional classes, same control classes, `aria-live="polite"` for status, labels tied to inputs).

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- Route checks still pass: `npm run check:route`
- Saved-route checks still pass: `npm run check:saved-routes`

#### Manual Verification:

- Signed in, place a start and turnaround, enter a name, save. The route appears at the top of the list, and still appears after a page reload.
- Saving with the checkbox ticked, then selecting that route after changing the form's criteria, restores the saved day, hours, wind and temperature. Selecting a route saved without criteria leaves the form's criteria unchanged.
- Selecting a route moves the map to show both points, draws the line, and shows the name as selected; it does not start a search. Pressing "Find ride windows" then searches with those points.
- Saving the same name again (different case, extra spaces) shows the duplicate message; saving without placing both points, or with a 0.5 km or 120 km route, is refused with a clear message; after 20 saved routes the 21st shows the limit message.
- With two accounts, routes saved by account A never appear for account B, and B's list is empty at first.
- At phone width (about 375 px) the list, save form and map are usable without horizontal scroll, and the status text is readable.
- No route coordinates appear in the page URL, in `localStorage`, or in the browser console output.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Testing Strategy

### Unit Tests:

- No runner exists. `scripts/check-saved-routes.ts` covers the pure rules: name trimming and bounds, notes bounds, criteria all-or-nothing, route distance bounds, row mapping both ways, name key, limit boundary.
- `check:route`, `check:windows` and `check:recommendations` keep guarding the shared schema extraction and the existing search behaviour.

### Integration Tests:

- Manual only: API behaviour (Phase 2) and the full planner walkthrough with two accounts (Phase 3). RLS is verified by hand; there is no CI test for it, so a later policy change must repeat the two-account check.

### Manual Testing Steps:

1. Apply the migration, then check the table and its two policies in the Supabase dashboard.
2. Run `npm run dev`, sign in as account A, save two routes (one with criteria, one without), reload, and select each.
3. Try the duplicate, bounds and limit cases.
4. Sign in as account B and confirm an empty list and that A's data is not visible.
5. Repeat the main flow at phone width.

## Performance Considerations

- One indexed list query (`user_id`, `created_at desc`) on at most 20 rows, and one count query per save; both are well inside the 10-second budget, which applies to search and assessment, not to this slice.
- The list loads once when the planner mounts and is updated locally after a save; there is no polling.

## Migration Notes

- First migration in the repo. The file name follows `YYYYMMDDHHmmss_short_description.sql`.
- Apply it with `npx supabase link --project-ref <ref>` then `npx supabase db push` before the Phase 3 UI reaches `main`. Phase 1 and Phase 2 code is inert without callers, but the Phase 3 UI would show "unavailable" if the table is missing.
- Schema changes do not roll back with `wrangler rollback`. To undo, a new migration must drop the policies and the table; there is no data to preserve before the feature is used.
- S-05 adds `update` and `delete` policies in a separate migration.

## References

- PRD: `context/foundation/prd.md` (US-02, FR-004, FR-005, NFR location privacy)
- Roadmap: `context/foundation/roadmap.md` (S-04)
- Previous slice: `context/archive/2026-11-30-map-route-start-turnaround/plan.md`
- API pattern: `src/pages/api/ride-windows/search.ts:19-50`
- Validation to share: `src/lib/schemas/ride-search-request.ts:9-34`
- Planner state to lift: `src/components/ride-search/RideSearchForm.tsx:83-119`
- Map deferral pattern: `src/components/ride-search/RoutePicker.tsx:160-236`
- Deploy and migration notes: `context/deployment/deploy-plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Storage and contract

#### Automated

- [x] 1.1 Saved-route checks pass: `npm run check:saved-routes` — de68b0a
- [x] 1.2 Existing route checks still pass after the schema extraction: `npm run check:route` — de68b0a
- [x] 1.3 Existing window and recommendation checks pass: `npm run check:windows; npm run check:recommendations` — de68b0a
- [x] 1.4 Linting passes: `npm run lint` — de68b0a
- [x] 1.5 Production build passes: `npm run build` — de68b0a
- [x] 1.6 CI runs the new check: `rg "check:saved-routes" .github/workflows/ci.yml package.json` — de68b0a

#### Manual

- [x] 1.7 Migration applies to the hosted project (human step: `npx supabase link --project-ref <ref>`, then `npx supabase db push`) and `saved_routes` appears in the dashboard Table Editor — de68b0a
- [x] 1.8 In the dashboard, `saved_routes` shows RLS enabled with exactly two policies: select and insert, both for `authenticated` — de68b0a
- [x] 1.9 A direct REST read with only the anon key and no user session (`GET <SUPABASE_URL>/rest/v1/saved_routes`) returns no rows or is refused — de68b0a

### Phase 2: Saved-routes API

#### Automated

- [x] 2.1 Saved-route checks still pass: `npm run check:saved-routes` — a912fc5
- [x] 2.2 Linting passes: `npm run lint` — a912fc5
- [x] 2.3 Production build passes: `npm run build` — a912fc5

#### Manual

- [x] 2.4 Signed out, `GET` and `POST /api/saved-routes` both return 401 with code `UNAUTHENTICATED` — a912fc5
- [x] 2.5 Signed in (call `fetch` from the dashboard's browser console), `POST` with a valid body returns 201 and the new route; `GET` lists it first — a912fc5
- [x] 2.6 Posting the same name again (different case or extra spaces) returns 409 `DUPLICATE_NAME`; a 21st distinct name returns 409 `LIMIT_REACHED`; a body with a 120 km route or a blank name returns 400 `INVALID_REQUEST` — a912fc5
- [x] 2.7 A second account's `GET` does not include the first account's routes — a912fc5

### Phase 3: Planner UI

#### Automated

- [x] 3.1 Linting passes: `npm run lint` — b11de8c
- [x] 3.2 Production build passes: `npm run build` — b11de8c
- [x] 3.3 Route checks still pass: `npm run check:route` — b11de8c
- [x] 3.4 Saved-route checks still pass: `npm run check:saved-routes` — b11de8c

#### Manual

- [x] 3.5 Signed in, place a start and turnaround, enter a name, save: the route appears at the top of the list and still appears after a page reload — b11de8c
- [x] 3.6 A route saved with the criteria checkbox restores the saved day, hours, wind and temperature when selected after the form's criteria were changed; a route saved without criteria leaves the form's criteria unchanged — b11de8c
- [x] 3.7 Selecting a route moves the map to show both points, draws the line, marks the name as selected and does not start a search; pressing "Find ride windows" then searches with those points — b11de8c
- [x] 3.8 Saving a duplicate name (different case, extra spaces) shows the duplicate message; saving without both points, or with a 0.5 km or 120 km route, is refused with a clear message; after 20 saved routes the 21st shows the limit message — b11de8c
- [x] 3.9 With two accounts, routes saved by account A never appear for account B, and B's list is empty at first — b11de8c
- [x] 3.10 At phone width (about 375 px) the list, save form and map are usable without horizontal scroll, and the status text is readable — b11de8c
- [x] 3.11 No route coordinates appear in the page URL, in `localStorage`, or in the browser console output — b11de8c
