# Edit and Delete Saved Routes — Plan Brief

> Full plan: `context/changes/saved-routes-edit-delete/plan.md`

## What & Why

Riders can save and browse routes (S-04) but cannot fix or remove them. This change lets a rider edit a saved route's name, map points, preferred criteria and notes, and delete a route, so usual out-and-back rides can be tweaked without deleting and re-creating them (PRD US-02, FR-006, FR-007).

## Starting Point

The `saved_routes` table has RLS with only `select` and `insert` policies, the API has `GET`/`POST /api/saved-routes`, and the Saved routes panel in the planner can list, load and save routes. `rowFromRequest` and `savedRouteRequestSchema` already cover every column, and `RideSearch.handleSelectSaved` already loads a route's points, criteria and map fit.

## Desired End State

Each saved route in the list has Edit and Delete buttons. Edit loads the route onto the map and turns the save form into "Update route" with Cancel. Delete asks "Delete this route?" inline before removing it. A route that was deleted elsewhere gives a clear "no longer exists" message instead of a silent failure or a re-created route.

## Key Decisions Made

| Decision          | Choice                                                                                                  | Why (1 sentence)                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Edit flow         | Edit button per list item; reuses the save form in edit mode ("Update route" + "Cancel")                | Tapping an item still only loads it, so nothing is overwritten by accident.       |
| Criteria on edit  | Checkbox pre-ticked if the route has criteria; ticked saves the form's criteria, unticked removes them  | Criteria can be changed or cleared, as FR-006 requires, with the control riders know. |
| Delete safety     | Inline two-step confirm, no modal, no undo                                                              | Prevents mis-taps on a phone without extra components or delayed deletes.         |
| Route already gone | `PUT`/`DELETE` return 404 `ROUTE_NOT_FOUND`; UI says so and drops the item                             | A deleted route is never silently re-created and the list resyncs.               |
| Mid-edit switching | Tapping another route or Edit on another discards the current edit                                     | One active route at a time, simple state, nothing saved by accident.              |
| Update semantics  | `PUT /api/saved-routes/[id]` full replace with the save schema                                          | Coordinates and criteria can never be half-updated; blank notes clear them.       |
| Database          | New migration adds `update` (using + with check) and `delete` policies, `to authenticated`              | Ownership is enforced by RLS and a row cannot be reassigned to another user.      |
| Verification      | Extend `check:saved-routes`; manual two-account RLS and UI walkthrough                                  | No test runner; matches how S-04 was verified.                                    |

## Scope

**In scope:** update and delete policies; `PUT`/`DELETE` endpoint with `ROUTE_NOT_FOUND`; hook methods; Edit/Delete controls, edit mode and inline delete confirm; check-script cases.

**Out of scope:** `PATCH`, undo or soft delete, `updated_at` or list reordering, "save as copy", unsaved-edit warnings, an automated RLS test, search or AI changes, sharing, GPX, third-party sign-in.

## Architecture / Approach

Bottom-up like S-04. The migration and pure contract come first (policies, error code, id schema, checks). The service then gets `updateSavedRoute` and `deleteSavedRoute`, exposed by a new `src/pages/api/saved-routes/[id].ts` that shares response helpers with `index.ts`. The hook gains `update` and `remove`, and the existing panel gets Edit/Delete buttons plus an `editingId` mode that reuses the save form, client checks and `onSelect`.

## Phases at a Glance

| Phase                      | What it delivers                                                          | Key risk                                                                 |
| -------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1. Storage and contract    | Update/delete RLS migration, `ROUTE_NOT_FOUND`, id schema, check cases    | Migration is manual (`db push`) and not undone by `wrangler rollback`.   |
| 2. Update and delete API   | Service functions and `PUT`/`DELETE /api/saved-routes/[id]`               | Missing policies make every valid request look like 404.                 |
| 3. Planner UI              | Hook methods, Edit/Delete controls, edit mode, inline confirm             | Edit-mode state and a late list response overwriting an update or delete. |

**Prerequisites:** S-04 shipped (it is); Supabase project already linked for `npx supabase db push`.
**Estimated effort:** ~2–3 sessions across 3 phases.

## Open Risks & Assumptions

- Edit mode stores whatever points are on the map at update time; the "km one way, heading" line shows what will be stored.
- Unticking the criteria checkbox is destructive; the label says so in edit mode.
- Update and delete are single-row statements; no race handling is needed beyond 404 for a vanished route.

## Success Criteria (Summary)

- A rider can rename a route, move its points, change or remove its criteria and notes, and see the result after a reload.
- A rider can delete a route after one confirm and it stays gone after a reload.
- Another account can never read, change or delete these routes, and stale tabs get a clear message.
