# Saved Routes on the Product Layout — Plan Brief

> Full plan: `context/changes/saved-routes-product-layout/plan.md`

## What & Why

Roadmap item S-04 of the layout milestone: a rider can browse, select, edit and delete saved routes on the one dark Material planner page, including on a phone. The panel already uses the Material colors (S-01) but is still one long column with a heavy per-route button row, the save form at the very bottom and weak feedback. This change fixes the panel's structure only; no saved-route behavior changes (MS-04).

## Starting Point

`SavedRoutesPanel.tsx` lists routes as tap-to-load cards, each followed by a row of two text buttons (Edit, Delete), then shows one shared save/edit form at the bottom. Edit fills that bottom form, "Saved" and "Updated" are muted 12 px lines, delete shows no message, and tapping a route gives no cue on a phone where the map is far above.

## Desired End State

The panel opens with a "Save current route" form, then compact route rows (name, distance and heading, criteria and notes when present) with pencil and trash icon buttons. Edit opens the form inline under that route; delete shows a tonal confirm strip. Saved, Updated, "This route no longer exists." and "Route deleted" appear in a snackbar; errors stay inline. On a phone, tapping a route scrolls the map into view.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Row layout | Compact row, name and one-way summary as the tap target, Edit and Delete as 44 px icon buttons labelled with the route name | Roughly halves the height of the list and keeps Delete visually apart from Edit | Plan |
| Save form position | Above the list, headed "Save current route" | Stays reachable with up to 20 routes and follows the place-then-save flow | Plan |
| Edit form position | Inline under the edited route; the top form is hidden while editing | The form appears where the rider tapped, with no hunting on a phone | Plan |
| Selecting a route | Row tap scrolls the map panel into view below `lg` (Edit does not) | The rider sees the loaded route at once; Edit keeps them at the form | Plan |
| Feedback | Material snackbar (5 s, pauses on hover/focus, Dismiss) | The rider chose the Material pattern over inline tonal messages | Plan |
| Snackbar scope | Saved, Updated, route-gone and a new "Route deleted"; all errors, the sign-in prompt and "Try again" stay inline | Confirmations are transient, but problems need to remain next to what failed | Plan |
| Focus handling | Return focus to Edit when the inline form closes; move it to Cancel when the delete confirm opens | Rows and forms now mount and unmount, which would otherwise drop keyboard focus | Plan |
| Copy | Empty-list text says "above" instead of "below"; one new message "Route deleted" | Required by the form moving, and by the delete confirmation | Plan |

## Scope

**In scope:** panel order, compact rows with icon buttons, inline edit form, tonal delete confirm, focus return, snackbar component, notices, phone-only map scroll on row tap, a shared scroll helper.

**Out of scope:** hook, API, schema and RLS changes; validation and limits; list search, paging or collapse; undo for delete; map, search form and results changes; tokens or theme changes; any test runner.

## Architecture / Approach

One component (`SavedRoutesPanel.tsx`) keeps all its state. The entry form becomes a JSX value rendered either at the top or under the edited row, so no state moves. A new `Snackbar.tsx` plus a single `notice` state replace three inline status states. A new `scrollIntoViewBelowLg` helper is shared with `useScrollToResults`, and `RideSearch` passes a new `onReveal` callback that scrolls its left panel (the map) into view.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Panel structure | Save form first, compact rows with icon buttons, tonal delete confirm, inline edit form, focus handling, copy fix | Edit and delete state or keyboard focus regressing when the form and rows move |
| 2. Snackbar and map reveal | Snackbar for success outcomes plus "Route deleted"; row tap scrolls the map into view on phones | The fixed snackbar can briefly cover the pinned "Find ride windows" bar on a phone |

**Prerequisites:** S-01 (done). No database or environment work.
**Estimated effort:** ~2 sessions across 2 phases.

## Open Risks & Assumptions

- The snackbar can cover the pinned search button for up to five seconds on a phone when both are in view; the button stays reachable after it closes. Revisit if it proves annoying.
- Entering edit mode still replaces any half-typed draft in the save form, as today.
- The row tap scrolls on every tap below `lg`, including the route being edited, which pulls the rider away from its form; accepted as the meaning of "select".
- There is no automated test for the panel's state handling (no runner); the manual two-tab and error-path checks carry that load.

## Success Criteria (Summary)

- A rider can browse a long list, load a route and see it on the map on a phone, edit it inline, and delete it after one confirm.
- Outcomes show in a snackbar while every error stays inline next to what failed.
- Saving, updating, deleting, validation, limits and error handling behave exactly as before.
