# Edit and Delete Saved Routes Implementation Plan

## Overview

Let a rider edit a saved route's name, map points, preferred criteria and notes, and delete a saved route. This adds `update` and `delete` RLS policies to `saved_routes`, a `PUT`/`DELETE /api/saved-routes/[id]` endpoint, and Edit and Delete controls in the Saved routes panel. Roadmap item S-05 (US-02, FR-006, FR-007). It builds on S-04 (`context/archive/2026-11-30-saved-routes-save-browse/plan.md`), which created the table, the list/create API and the panel.

## Current State Analysis

- `supabase/migrations/20261130140000_saved_routes.sql` enables RLS with only a `select` and an `insert` policy, both `to authenticated`. Its header says update and delete policies arrive with S-05. Until they exist, a PostgREST update or delete on this table silently affects 0 rows and returns no error.
- `src/pages/api/saved-routes/index.ts` has `GET` and `POST`. Its `json`, `errorResponse` and message constants are private to that file, so a second route file would have to duplicate them.
- `src/lib/services/saved-routes.ts` has `listSavedRoutes` and `createSavedRoute`. Its `SavedRoutesDatabase` type already declares an `Update` shape. `SavedRouteErrorCode` in `src/types.ts` has no "not found" code.
- `savedRouteRequestSchema` and `rowFromRequest` already produce every column the table has (notes and the five criteria columns come out as `null` when absent). Reused for an update, they give full-replace semantics: a changed route can never end up with half-updated coordinates or stale criteria.
- `src/components/hooks/useSavedRoutes.ts` returns `{ listState, routes, save }`. It guards against a late list response dropping a save that finished meanwhile (`pendingSaved`), and treats only statuses 400, 401, 409 and 503 as coded errors.
- `src/components/ride-search/SavedRoutesPanel.tsx` renders one button per saved route (loads it via `onSelect`) and a save form. `RideSearch.handleSelectSaved` (`src/components/ride-search/RideSearch.tsx:18-22`) already sets the route, sets criteria only when the saved route has some, and bumps `fitRequest`. Edit mode can reuse it as is.
- No test runner. S-04 is verified by `check:*` scripts in CI (`.github/workflows/ci.yml:21-24`) plus manual checks. Migrations do not ship with the Worker deploy: they need a manual `npx supabase db push`, and `wrangler rollback` does not undo them.

## Desired End State

In the planner's Saved routes list, every item has an Edit and a Delete button next to the existing "load this route" button. Edit loads the route onto the map (viewport fits it), fills the form below with its name and notes, ticks the criteria checkbox when the route has criteria, and switches the form to "Update route" with a Cancel button. The rider drags points, changes the name or notes, and updates. Unticking the criteria checkbox removes the saved criteria. Delete turns the item's controls into "Delete this route? Delete / Cancel", and confirming removes the route. A route that was already deleted elsewhere gives "This route no longer exists." and disappears from the list. Another rider can never read, change or delete these rows. Verification: the automated checks below pass and the manual two-account walkthrough in Phases 2 and 3 behaves as described.

### Key Discoveries:

- `supabase/migrations/20261130140000_saved_routes.sql:68-79` has the two existing policies (`select`, `insert`) in the `(select auth.uid())` form. The new policies follow that form. A unique index on `(user_id, lower(name))` (`:60-61`) already allows a row to keep its own name when updated.
- `src/lib/saved-routes/mapping.ts:75-90` (`rowFromRequest`) writes all columns and omits `id`, `user_id` and `created_at`, so the same function serves both create and update.
- `src/lib/services/saved-routes.ts:70-93` (`createSavedRoute`) maps Postgres `23505` to `DUPLICATE_NAME`. Rename uses the same index, so the same mapping applies.
- `src/components/hooks/useSavedRoutes.ts:21` lists the statuses treated as coded errors; a 404 must be added or `ROUTE_NOT_FOUND` would become `STORAGE_UNAVAILABLE`.
- `src/components/ride-search/SavedRoutesPanel.tsx:219-263` renders each list item as a single `<button>`. Edit and Delete must be sibling buttons, because a button cannot nest another button.
- `src/middleware.ts:4` protects only `/dashboard`; API routes do their own 401 check on `locals.user`, as `index.ts` does.
- `types.ts` must stay free of runtime code and non-relative imports so the `check:*` scripts run under `node --experimental-strip-types` (`src/types.ts:1-6`). Scripts import with explicit `.ts` relative paths.

## What We're NOT Doing

- Partial updates (`PATCH`). `PUT` replaces the whole route with the same body as save.
- "Save as new copy", undo or soft delete, a recycle bin, bulk delete.
- An `updated_at` column or reordering the list on edit. The list stays newest-created first.
- A warning before discarding unsaved edit typing when the rider switches routes (edit is simply discarded).
- A change to the 20-route limit, the name and notes rules, or the criteria rules. Update does not count against the limit.
- A change to the search API, the AI contract, the map component, or `RideSearch.tsx`.
- A test runner, local Supabase via Docker, or an automated RLS test in CI. RLS for update and delete is verified by hand.
- Sharing routes, GPX import, road routing, third-party sign-in (PRD Non-Goals, S-06).

## Implementation Approach

Bottom-up, in the same shape as S-04: Phase 1 lays the database policies and the pure contract with checks, Phase 2 adds the API on top of them, Phase 3 builds the UI. Each phase is safe to ship alone. The migration must be applied to the hosted project before Phase 2 is verified and before Phase 3 reaches `main`, because without the policies an update or delete returns 0 rows and would look like "route not found".

Decisions settled during planning:

- **Edit flow:** an Edit button per list item. Tapping an item still only loads it. Edit loads the route and switches the existing form to edit mode ("Update route" and "Cancel").
- **Criteria on edit:** edit mode loads the saved criteria into the form and pre-ticks "Also save my current ride criteria" when the route has criteria. Ticked saves what the form shows now; unticked removes the saved criteria. The label says so in edit mode.
- **Delete safety:** an inline two-step confirm on the item. No modal, no undo.
- **Route gone:** a `PUT` or `DELETE` for a route that no longer exists (or is not the rider's) returns 404 `ROUTE_NOT_FOUND`. The UI says "This route no longer exists.", leaves edit mode if it was editing that route, and removes the item from the list. A deleted route is never re-created.
- **Mid-edit switching:** tapping another list item, or Edit on another route, ends the current edit and discards the typed name, notes and checkbox. "Find ride windows" does not end edit mode.

Derived defaults (not asked): `PUT` is a full replace validated by the existing `savedRouteRequestSchema`; renaming a route to its own name in a different case is allowed (the index excludes the row itself), renaming to another route's name is `DUPLICATE_NAME`; a malformed id is 400 `INVALID_REQUEST`; deleting the route that is currently on the map leaves the map points as they are (they are session state); `DELETE` returns 204 with no body; `user_id` is never sent and the update policy's `with check` stops a row being reassigned; responses keep `Cache-Control: no-store` and nothing logs route data.

## Critical Implementation Details

- **Late list response vs. update/delete.** `useSavedRoutes` already keeps saves that finish while the first list request is in flight (`pendingSaved`). An update or delete completed during that window must not be undone when the older list response arrives: apply the same protection to both.
- **Missing policies look like "not found".** Because RLS hides rows silently, PostgREST returns zero rows for an update or delete when the policies are missing, and the service will map that to `ROUTE_NOT_FOUND`. Apply the migration before verifying anything else.

## Phase 1: Storage and contract

### Overview

Add `update` and `delete` policies, the new error code, an id schema, and checks for the pure rules. No runtime caller yet.

### Changes Required:

#### 1. Migration: update and delete policies

**File**: `supabase/migrations/20261130210000_saved_routes_update_delete.sql` (new)

**Intent**: Let a rider change and remove only their own saved routes, with the database enforcing ownership, and keep `anon` locked out.

**Contract**: Two policies on `public.saved_routes`, both `to authenticated`. `saved_routes_update_own`: `for update`, `using (user_id = (select auth.uid()))`, `with check (user_id = (select auth.uid()))`, so a row cannot be reassigned to another user. `saved_routes_delete_own`: `for delete`, `using (user_id = (select auth.uid()))`. No policies for `anon`. No table or column changes; the existing check constraints and unique index keep guarding updated rows. A header comment states that the first migration's "update/delete arrive with S-05" note is now fulfilled.

#### 2. Error code and id schema

**File**: `src/types.ts`; `src/lib/schemas/saved-route-id.ts` (new)

**Intent**: Give the API and UI a distinct "route no longer exists" outcome, and validate the id in the path before it reaches Postgres (a malformed uuid would otherwise surface as a database error).

**Contract**: `SavedRouteErrorCode` gains `"ROUTE_NOT_FOUND"`; `SavedRouteResponse` is reused for a successful update. `saved-route-id.ts` exports `savedRouteIdSchema` (a uuid string) with relative `.ts` imports only, so the check script can load it.

#### 3. Check script cases

**File**: `scripts/check-saved-routes.ts`

**Intent**: Pin the two pure rules this slice relies on, in the existing named-case style: ids are validated, and an update replaces every column.

**Contract**: New cases appended to the `cases` array. (a) `savedRouteIdSchema` accepts a v4 uuid and rejects an empty string, `"abc"`, a path-like value such as `"../x"`, and a uuid with trailing characters. (b) "update replaces every column": the row from a request with notes and criteria and the row from a request without them have the same set of keys, and the second has `notes` and all five criteria columns `null`, so a `PUT` clears what the rider removed. Existing cases stay unchanged. No CI change is needed (`check:saved-routes` already runs).

### Success Criteria:

#### Automated Verification:

- Saved-route checks pass, including the new id and full-replace cases: `npm run check:saved-routes`
- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- The migration defines both policies: `rg "create policy saved_routes_(update|delete)_own" supabase/migrations`

#### Manual Verification:

- Migration applies to the hosted project (human step: `npx supabase db push`).
- In the dashboard, `saved_routes` shows RLS enabled with exactly four policies (select, insert, update, delete), all for `authenticated`, and the update policy has both a `using` and a `with check` expression.
- A direct REST `PATCH` and `DELETE` on `<SUPABASE_URL>/rest/v1/saved_routes` with only the anon key and no user session change nothing or are refused.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Update and delete API

### Overview

Add the service functions and the `PUT`/`DELETE` endpoint on the rider's own session. Nothing in the UI calls them yet.

### Changes Required:

#### 1. Shared response helpers

**File**: `src/lib/services/saved-routes-http.ts` (new); `src/pages/api/saved-routes/index.ts` (modified)

**Intent**: Move the JSON/error response helpers and message constants out of `index.ts` so the new `[id]` route and `index.ts` share one copy. Behaviour and wording of the existing `GET` and `POST` must not change.

**Contract**: Exports `json(body, status)`, `errorResponse(status, code, message)` (both set `Content-Type: application/json` and `Cache-Control: no-store`) and the message constants, plus the new `ROUTE_NOT_FOUND` message "This route no longer exists." Relative imports where possible; only used by API routes, so the `@/` alias is acceptable.

#### 2. Service functions

**File**: `src/lib/services/saved-routes.ts`

**Intent**: Keep the Supabase calls and business rules out of the handler, in the same style as `createSavedRoute`.

**Contract**: `updateSavedRoute(client, id, request)` returns `{ ok: true; route } | { ok: false; code }` with code `ROUTE_NOT_FOUND | DUPLICATE_NAME | STORAGE_UNAVAILABLE`. It runs a single update of `rowFromRequest(request)` filtered by `id`, selects the row back, and treats "no row returned and no error" as `ROUTE_NOT_FOUND`; Postgres `23505` is `DUPLICATE_NAME`; any other error is `STORAGE_UNAVAILABLE`. `deleteSavedRoute(client, id)` returns `{ ok: true } | { ok: false; code: "ROUTE_NOT_FOUND" | "STORAGE_UNAVAILABLE" }`, deleting by `id` and selecting the deleted ids, where an empty result is `ROUTE_NOT_FOUND`. Neither filters on `user_id` (RLS does), neither logs route data or driver errors, and `CreateSavedRouteCode`-style code unions are typed per function.

#### 3. API route

**File**: `src/pages/api/saved-routes/[id].ts` (new)

**Intent**: `PUT` replaces a saved route; `DELETE` removes one. Same conventions as `index.ts`.

**Contract**: `export const prerender = false`. Both handlers: 401 `UNAUTHENTICATED` when `locals.user` is missing; 503 `STORAGE_UNAVAILABLE` when `createClient(request.headers, cookies)` returns `null`; 400 `INVALID_REQUEST` when `params.id` fails `savedRouteIdSchema`. `PUT`: non-JSON or schema failure (`savedRouteRequestSchema`) → 400; `ROUTE_NOT_FOUND` → 404; `DUPLICATE_NAME` → 409; success → 200 with `SavedRouteResponse` (same `id` and `createdAt` as before). `DELETE`: `ROUTE_NOT_FOUND` → 404; success → 204 with no body and `Cache-Control: no-store`. Error bodies use generic messages that do not echo the request.

### Success Criteria:

#### Automated Verification:

- Saved-route checks still pass: `npm run check:saved-routes`
- Linting passes: `npm run lint`
- Production build passes: `npm run build`

#### Manual Verification:

- Signed out, `PUT` and `DELETE /api/saved-routes/<id>` both return 401 `UNAUTHENTICATED`.
- Signed in (via `fetch` in the dashboard browser console), `PUT` with a new name, new points, no criteria and no notes returns 200 with the same `id` and `createdAt`; `GET` shows the replaced values with `criteria: null` and `notes: null`.
- Renaming a route to another of your routes' names (different case, extra spaces) returns 409 `DUPLICATE_NAME`; changing only the case of its own name returns 200.
- `PUT` with a 120 km route, a blank name or a malformed id returns 400 `INVALID_REQUEST`; a well-formed but unknown id returns 404 `ROUTE_NOT_FOUND` for both `PUT` and `DELETE`.
- `DELETE` returns 204 and the route is gone from `GET`; a second `DELETE` of the same id returns 404.
- With a second account, `PUT` and `DELETE` on the first account's route id return 404, and the first account's route is unchanged.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Planner UI

### Overview

Teach `useSavedRoutes` to update and remove, then add Edit and Delete controls and the edit mode to the Saved routes panel. Finish with the manual end-to-end and two-account walkthrough.

### Changes Required:

#### 1. Hook: update and remove

**File**: `src/components/hooks/useSavedRoutes.ts`

**Intent**: Own the update and delete requests and keep the list in sync, in the style of `save`.

**Contract**: Returns `{ listState, routes, save, update(id, input), remove(id) }`, where `update` and `remove` resolve to the same `SaveOutcome` shape as `save`. `update` sends `PUT` with the save body and, on 200, replaces the route in place in `routes`; `remove` sends `DELETE` and, on 204, removes it. On `ROUTE_NOT_FOUND` from either, the route is also removed from `routes` and the failure outcome is returned so the UI can say why. 404 is added to the coded error statuses and `ROUTE_NOT_FOUND` to the known codes. An update or delete that completes while a list request is in flight must survive that late response (see Critical Implementation Details). Route data stays in React state only: no `localStorage`, no URL, no console output.

#### 2. Panel: Edit and Delete controls

**File**: `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: Add per-item Edit and Delete buttons and an inline delete confirm, without nesting buttons and without changing what tapping an item does.

**Contract**: Each list item keeps its existing load button and gains a second row with sibling "Edit" and "Delete" buttons (at least 44 px touch targets, same control classes). Delete switches that row, for that item only, to "Delete this route?" with "Delete" and "Cancel"; only one item is confirming at a time. Confirming calls `remove`. A failed delete shows the coded error text next to the item (`STORAGE_UNAVAILABLE`, `UNAUTHENTICATED` with the existing "Go to sign in" link); `ROUTE_NOT_FOUND` shows "This route no longer exists." in the list's `aria-live` area while the item disappears. Deleting the route being edited ends edit mode. Deleting does not touch the map's points.

#### 3. Panel: edit mode in the save form

**File**: `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: Reuse the save form for editing, so name, notes, criteria and point validation stay in one place.

**Contract**: New state `editingId`. Tapping Edit calls `onSelect(savedRoute)` (loads points, criteria when present, fits the map), pre-fills name and notes, sets the criteria checkbox to "route has criteria", and shows a line naming the route being edited. In edit mode the submit button reads "Update route", a "Cancel" button ends edit mode and clears the fields, and the checkbox label explains that unticking removes the saved criteria. Submit runs the same client checks as save (`nameProblem`, `notesProblem`, `routeProblem`) and calls `update(editingId, body)` with the points currently on the map and the criteria only when ticked. On success: leave edit mode, clear the fields, show a polite "Updated" status; the route stays selected because its points still match. Errors by code reuse the save messages (`DUPLICATE_NAME`, `STORAGE_UNAVAILABLE`, `INVALID_REQUEST`, sign-in link); `ROUTE_NOT_FOUND` shows "This route no longer exists." and leaves edit mode. Tapping another item's load button or Edit button while editing ends the current edit and discards typed name, notes and checkbox (Edit on the other item then starts its own edit). `LIMIT_REACHED` does not apply to update. The existing line showing what will be saved ("12.3 km one way, heading NE") stays visible so the rider sees which points an update will store. Styling follows the existing panel (`cn()` for conditional classes, labels tied to inputs, `aria-live="polite"` for status).

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- Route checks still pass: `npm run check:route`
- Saved-route checks still pass: `npm run check:saved-routes`

#### Manual Verification:

- Signed in with a saved route, tapping Edit moves the map to its points, fills the name and notes, and shows "Update route" and "Cancel". Changing the name and updating shows the new name in the list and after a page reload.
- After editing, dragging a point and updating changes the stored points: reloading and tapping the route shows the new points and distance.
- A route saved with criteria opens in edit mode with the checkbox ticked and the saved criteria in the form; updating with it ticked after changing the form's criteria stores the new ones; updating with it unticked removes the criteria (the list item no longer shows a criteria line). A route without criteria opens with the checkbox unticked.
- Clearing the notes and updating removes the notes snippet from the list item.
- Renaming to another route's name shows the duplicate message; an empty name, or points that are missing or outside 1–100 km, are refused with the usual messages; Cancel leaves the stored route unchanged.
- While editing route A, tapping route B (or Edit on B) discards A's typed changes and loads B; "Find ride windows" does not leave edit mode.
- Delete shows "Delete this route?" with Delete and Cancel for that item only; Cancel keeps the route; Delete removes it from the list and after a reload; the map points stay where they were. Deleting the route being edited ends edit mode.
- With the planner open in two tabs, delete route A in one tab, then Update or Delete A in the other: "This route no longer exists." appears and A leaves that list.
- With two accounts, account B never sees or can change account A's routes through the UI.
- At phone width (about 375 px) the Edit, Delete and confirm controls are usable without horizontal scroll, and the status text is readable.
- No route coordinates appear in the page URL, in `localStorage`, or in the browser console output.

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Testing Strategy

### Unit Tests:

- No runner exists. `scripts/check-saved-routes.ts` gains cases for id validation and for "update replaces every column". The existing cases already cover name and notes bounds, criteria all-or-nothing, route distance bounds, and the name key that the rename rule depends on.
- `check:route`, `check:windows` and `check:recommendations` keep guarding the shared schemas and the search behaviour; Phase 3 re-runs `check:route` and `check:saved-routes`.

### Integration Tests:

- Manual only: API behaviour (Phase 2) and the full planner walkthrough with two accounts (Phase 3). RLS for update and delete is verified by hand (dashboard policy list, anon REST, cross-account `PUT`/`DELETE` returning 404), so any later policy change must repeat it.

### Manual Testing Steps:

1. Apply the migration, then check the four policies in the Supabase dashboard.
2. Run `npm run dev`, sign in as account A, save two routes (one with criteria, one without), then edit each: rename, move a point, tick and untick criteria, clear notes.
3. Try rename-to-duplicate, invalid points, Cancel, and switching routes mid-edit.
4. Delete one route with Cancel first, then Confirm; reload to confirm.
5. Repeat update and delete in a second tab after deleting in the first.
6. Sign in as account B and confirm A's routes are invisible and untouchable, then repeat the main flow at phone width.

## Performance Considerations

- Update and delete are single-row statements on the rider's own row (primary key lookup). No extra count query. All well inside the 10-second budget, which applies to search and assessment anyway.
- The list is updated locally after each action; there is no polling and no refetch after a successful update or delete.

## Migration Notes

- Second migration in the repo; the file name follows `YYYYMMDDHHmmss_short_description.sql` and sorts after `20261130140000_saved_routes.sql`.
- Apply it with `npx supabase db push` (already linked in S-04) before verifying Phase 2 and before the Phase 3 UI reaches `main`. Phase 1 code is inert without callers. Without the migration the API would answer 404 for every valid update or delete.
- Schema changes do not roll back with `wrangler rollback`. To undo, a new migration must drop `saved_routes_update_own` and `saved_routes_delete_own`; no data changes.

## References

- PRD: `context/foundation/prd.md` (US-02, FR-006, FR-007, NFR location privacy)
- Roadmap: `context/foundation/roadmap.md` (S-05)
- Previous slice: `context/archive/2026-11-30-saved-routes-save-browse/plan.md`
- Existing policies and constraints: `supabase/migrations/20261130140000_saved_routes.sql:60-79`
- API pattern: `src/pages/api/saved-routes/index.ts:30-89`
- Service pattern: `src/lib/services/saved-routes.ts:70-93`
- Row mapping reused for update: `src/lib/saved-routes/mapping.ts:75-90`
- Hook to extend: `src/components/hooks/useSavedRoutes.ts:21-170`
- Panel to extend: `src/components/ride-search/SavedRoutesPanel.tsx:125-359`
- Select handler reused for Edit: `src/components/ride-search/RideSearch.tsx:18-22`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Storage and contract

#### Automated

- [x] 1.1 Saved-route checks pass, including the new id and full-replace cases: `npm run check:saved-routes` — 581877a
- [x] 1.2 Linting passes: `npm run lint` — 581877a
- [x] 1.3 Production build passes: `npm run build` — 581877a
- [x] 1.4 The migration defines both policies: `rg "create policy saved_routes_(update|delete)_own" supabase/migrations` — 581877a

#### Manual

- [x] 1.5 Migration applies to the hosted project (human step: `npx supabase db push`) — 581877a
- [x] 1.6 In the dashboard, `saved_routes` shows RLS enabled with exactly four policies (select, insert, update, delete), all for `authenticated`, and the update policy has both a `using` and a `with check` expression — 581877a
- [x] 1.7 A direct REST `PATCH` and `DELETE` on `<SUPABASE_URL>/rest/v1/saved_routes` with only the anon key and no user session change nothing or are refused — 581877a

### Phase 2: Update and delete API

#### Automated

- [x] 2.1 Saved-route checks still pass: `npm run check:saved-routes` — 03e2f67
- [x] 2.2 Linting passes: `npm run lint` — 03e2f67
- [x] 2.3 Production build passes: `npm run build` — 03e2f67

#### Manual

- [x] 2.4 Signed out, `PUT` and `DELETE /api/saved-routes/<id>` both return 401 `UNAUTHENTICATED` — 03e2f67
- [x] 2.5 Signed in (via `fetch` in the dashboard browser console), `PUT` with a new name, new points, no criteria and no notes returns 200 with the same `id` and `createdAt`; `GET` shows the replaced values with `criteria: null` and `notes: null` — 03e2f67
- [x] 2.6 Renaming to another of your routes' names (different case, extra spaces) returns 409 `DUPLICATE_NAME`; changing only the case of its own name returns 200 — 03e2f67
- [x] 2.7 `PUT` with a 120 km route, a blank name or a malformed id returns 400 `INVALID_REQUEST`; a well-formed but unknown id returns 404 `ROUTE_NOT_FOUND` for both `PUT` and `DELETE` — 03e2f67
- [x] 2.8 `DELETE` returns 204 and the route is gone from `GET`; a second `DELETE` of the same id returns 404 — 03e2f67
- [x] 2.9 With a second account, `PUT` and `DELETE` on the first account's route id return 404, and the first account's route is unchanged — 03e2f67

### Phase 3: Planner UI

#### Automated

- [x] 3.1 Linting passes: `npm run lint` — 1363ace
- [x] 3.2 Production build passes: `npm run build` — 1363ace
- [x] 3.3 Route checks still pass: `npm run check:route` — 1363ace
- [x] 3.4 Saved-route checks still pass: `npm run check:saved-routes` — 1363ace

#### Manual

- [x] 3.5 Tapping Edit moves the map to the route's points, fills the name and notes, and shows "Update route" and "Cancel"; changing the name and updating shows the new name in the list and after a page reload — 1363ace
- [x] 3.6 After editing, dragging a point and updating changes the stored points: reloading and tapping the route shows the new points and distance — 1363ace
- [x] 3.7 A route saved with criteria opens in edit mode with the checkbox ticked; updating ticked stores the form's new criteria, updating unticked removes them (no criteria line in the list); a route without criteria opens with the checkbox unticked — 1363ace
- [x] 3.8 Clearing the notes and updating removes the notes snippet from the list item — 1363ace
- [x] 3.9 Renaming to another route's name shows the duplicate message; an empty name, or points that are missing or outside 1–100 km, are refused with the usual messages; Cancel leaves the stored route unchanged — 1363ace
- [x] 3.10 While editing route A, tapping route B (or Edit on B) discards A's typed changes and loads B; "Find ride windows" does not leave edit mode — 1363ace
- [x] 3.11 Delete shows "Delete this route?" with Delete and Cancel for that item only; Cancel keeps the route; Delete removes it from the list and after a reload; the map points stay where they were; deleting the route being edited ends edit mode — 1363ace
- [x] 3.12 With the planner open in two tabs, delete route A in one tab, then Update or Delete A in the other: "This route no longer exists." appears and A leaves that list — 1363ace
- [x] 3.13 With two accounts, account B never sees or can change account A's routes through the UI — 1363ace
- [x] 3.14 At phone width (about 375 px) the Edit, Delete and confirm controls are usable without horizontal scroll, and the status text is readable — 1363ace
- [x] 3.15 No route coordinates appear in the page URL, in `localStorage`, or in the browser console output — 1363ace
