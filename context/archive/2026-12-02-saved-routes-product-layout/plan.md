# Saved Routes on the Product Layout Implementation Plan

## Overview

Restructure the saved-routes panel on the one dark Material planner page so it is easy to browse, select, edit and delete routes, including on a phone. The save form moves above the list, each route becomes a compact row with Edit and Delete icon buttons, the edit form opens inline under the route being edited, outcome messages become a Material snackbar, and tapping a route on a phone scrolls the map into view. No saved-route behavior changes (MS-04): the API, the hook, validation, limits, edit mode, the two-step delete and the stale-list merging stay as they are.

## Current State Analysis

- S-01 already moved the panel onto the Material tokens and the shared field styles, and placed it in the right pane from `lg` up and after the results on a phone (`src/components/ride-search/RideSearch.tsx:43-50`). S-01 left the panel's structure to this slice ("No deep redesign of the saved-routes panel (S-04)").
- The panel is one tall column: heading, the route list, then the save form (`src/components/ride-search/SavedRoutesPanel.tsx:303-532`).
- Each route is a full-width tap-to-load card followed by a row of two 44 px text buttons, Edit and Delete (`SavedRoutesPanel.tsx:325-423`). With the 20-route limit (`MAX_SAVED_ROUTES`) that is roughly 150-200 px per route on a phone, and the save form sits below all of it.
- Edit mode fills the one shared form, which stays at the bottom of the panel (`SavedRoutesPanel.tsx:429-532`). On a phone the rider taps Edit on a row and nothing near the row changes.
- Delete is a two-step inline confirm that replaces the Edit/Delete row with "Delete this route?", Delete and Cancel (`SavedRoutesPanel.tsx:371-420`); its buttons look the same as Edit's.
- `handleLoad` (row tap) and `handleEdit` both call `onSelect`, which sets the route and criteria and bumps `fitRequest` (`SavedRoutesPanel.tsx:178-202`, `RideSearch.tsx:23-28`). The map is the first element of the left planner panel, which on a phone is far above the saved routes. There is no cue that loading worked.
- Outcomes are shown as muted `text-xs` lines in `aria-live` regions: "Saved", "Updated" and the route-gone notice (`SavedRoutesPanel.tsx:309-310,500-510`). Deleting a route shows no message.
- Both the "Save route" `Button` and the "Find ride windows" `Button` repeat the same `bg-primary ... rounded-full` override (`SavedRoutesPanel.tsx:511-520`, `RideSearchForm.tsx:201-205`). Not in scope to dedupe.
- `useScrollToResults` already scrolls a wrapper into view below `lg`, honoring `prefers-reduced-motion` (`src/components/hooks/useScrollToResults.ts:1-24`). Leaflet is isolated in `relative isolate` (`RoutePicker.tsx:361`), so a fixed overlay at `z-50` stays above it.
- `lucide-react` is already a dependency; `tw-animate-css` is already imported (`src/styles/global.css:2`).
- No test runner exists (parked in the roadmap). `scripts/check-saved-routes.ts` covers pure schemas and geometry, which this change does not touch. Verification is `npm run lint`, `npm run build`, greps and manual checks.

## Desired End State

On the planner page the "Saved routes" panel works like this:

- Heading "Saved routes", then a "Save current route" form (name, notes, criteria checkbox, route line, "Save route"), then the list of routes, newest first.
- Each route is one compact row: the route name (with the "Selected" chip when it is the loaded route), the one-way distance and heading, and the criteria and notes lines when present; the whole text area is the tap target that loads the route. Edit (pencil) and Delete (trash) are 44 px icon buttons on the right of the row. Their accessible labels include the route name; Delete uses the error color.
- Tapping Edit opens the same form directly under that route, titled "Editing <name>", with "Update route" and "Cancel"; the top save form is hidden while editing. When the form closes (Update or Cancel), keyboard focus returns to that route's Edit button.
- Tapping Delete shows a tonal error-container strip under the row with "Delete this route?", Delete and Cancel. Focus moves to Cancel when it opens and returns to the row's Delete button when cancelled.
- Outcomes appear in a snackbar at the bottom of the screen: "Saved", "Updated", "This route no longer exists." and a new "Route deleted". It auto-dismisses after about 5 seconds, pauses while hovered or focused, and has a "Dismiss" button. Validation errors, server errors, the sign-in prompt, the delete failure and the list "Try again" stay inline.
- On a phone (below `lg`), tapping a route row (not Edit) scrolls the map panel into view (instant with reduced motion). From `lg` up nothing scrolls.
- Saving, updating, deleting, selecting, edit-mode switching, validation, limits and error handling all behave exactly as before.

Verify with `npm run lint`, `npm run build`, the palette greps in each phase and the manual checks at 375, 768 and 1280 px.

### Key Discoveries:

- The Edit and Delete buttons keep their position in the DOM when the inline form opens (the form is a sibling after the row), so keyboard focus stays on a stable element. Only the form closing (it unmounts) and the delete strip opening/closing need explicit focus handling.
- The form's state already lives in `SavedRoutesPanel`, not in the form markup, so the same form JSX can render in two slots (top, or under the edited row) without lifting state. It must be a JSX value, not an inner component, to avoid remounting on every render.
- `handleLoad` and `handleEdit` both call `onSelect`; scrolling to the map has to be a separate callback called only from `handleLoad` so Edit does not pull the rider away from the form.
- The map panel is the first child of the left grid column in `RideSearch.tsx`, so a ref on that wrapper reaches the map without touching `RoutePicker`.
- The empty-list copy says "name the route below" (`SavedRoutesPanel.tsx:322`); with the save form above the list that word must become "above".
- `saved`, `updated` and `removedNotice` are only presentation state; the snackbar replaces them with a single notice.

## What We're NOT Doing

- No change to `useSavedRoutes`, the `/api/saved-routes` endpoints, the schemas, the migrations or the RLS policies (MS-04).
- No change to validation rules, limits, error codes, the two-step delete, "tapping another route or Edit discards the current edit", or the list ordering.
- No change to the copy of existing messages, except "below" becoming "above" in the empty-list text, and the one new message "Route deleted".
- No change to `RoutePicker`, `RideSearchForm`, `RideSearchResults` or their order on the page (map, criteria, results, saved routes, as decided in S-01).
- No search, filter, paging, collapse or "show more" for the list, and no inner scroll area; the list is the full page flow.
- No undo on delete, and no draft preservation when switching into edit mode (as today, entering edit replaces the form fields).
- No Material component library, no theme or token changes, no light theme.
- No new tokens: the snackbar uses the existing surface and on-surface tokens.
- No dedupe of the repeated `Button` override classes.

## Implementation Approach

Phase 1 restructures the panel without changing what it says: layout order, compact rows, icon buttons, the tonal delete confirm, the inline edit form and the focus handling. Outcome messages stay as inline muted lines in this phase, so the structure is verifiable and the state handling can be regression-checked before touching feedback. Phase 2 then replaces the inline success lines with a snackbar and adds the phone map reveal on row tap, the two pieces that cross file boundaries.

`SavedRoutesPanel.tsx` stays one component; the entry form is a JSX value rendered in either the top slot or the edited row's slot. Classes are composed with `cn()`.

## Critical Implementation Details

- **User experience spec (focus)**: the inline form unmounts on Update, Cancel and on switching to another route's edit, and the delete strip appears and disappears. Use a single `pendingFocus` ref (`{ id, target }` with `target` one of `edit`, `delete`, `confirm-cancel`) set by the handlers and consumed in an effect after render, then cleared. After a successful delete, no focus target exists for the removed row; leave focus where the browser puts it. Only move focus for keyboard-initiated or in-panel actions, never on mount or when the list reloads.
- **State sequencing**: in edit mode the top save form is not rendered, so the field `id`s (`saved-route-name`, `saved-route-notes`, `save-criteria`) exist only once at a time. Keep that invariant; do not render both.

## Phase 1: Panel structure

### Overview

Reorder the panel (save form first), make the route rows compact with icon actions, restyle the delete confirm, and render the edit form inline under its row with focus handling. Outcome messages stay as they are for now.

### Changes Required:

#### 1. Icon button style

**File**: `src/components/ui/field-styles.ts`

**Intent**: One shared style for the round icon buttons so the row's Edit and Delete do not reintroduce per-file class strings.

**Contract**: Export `iconButtonClass`: a 44 px square, `rounded-full`, transparent, `text-on-surface-variant`, `hover:bg-surface-container-high`, visible `focus:ring-2 focus:ring-ring` focus state and the same disabled treatment as `actionButtonClass`. Built with `cn()`. The Delete button adds `text-destructive` at the call site.

#### 2. Panel order and the entry form

**File**: `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: Put "save the route on the map" first and make the one form usable in two places.

**Contract**: Render order is `h2` "Saved routes", then (only when `editingId === null`) a section with an `h3` "Save current route" holding the entry form, then the list region. The entry form (the existing name, notes, criteria checkbox, route line, status area, submit and Cancel controls) becomes a JSX value (not a component) that is rendered either in the top slot, or inside the edited route's `<li>` after its row. When editing, the form shows the existing "Editing <name>" line. All handlers, state, ids, validation, labels, button copy and `aria-live` areas are unchanged. The empty-list copy changes "below" to "above": "No saved routes yet. Place a start and a turnaround on the map, name the route above, and save it."

#### 3. Compact route rows

**File**: `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: Halve the height of each route and separate Edit from Delete.

**Contract**: Each `<li>` is a flex row: the tap-to-load `button` (`aria-pressed`, `min-h-11`, `flex-1 min-w-0`) holding name, the "Selected" chip, the route line, the criteria line when present and the notes snippet when present, exactly as the card shows today but with no outer box in the unselected state beyond a subtle bottom divider (`border-outline-variant`); selected uses the `primary-container` background as today. Next to it are two `iconButtonClass` buttons: Edit (`Pencil` from `lucide-react`, `aria-label` "Edit <name>", `title` "Edit", `aria-expanded` true while that route is being edited) and Delete (`Trash2`, `aria-label` "Delete <name>", `title` "Delete", `text-destructive`). Icons are `aria-hidden`. Both icon buttons keep their current disabled conditions (`updateBusy`), and are not rendered while that route's delete confirm is showing, as today.

#### 4. Tonal delete confirm and focus handling

**File**: `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: Make the confirm unmistakably about deletion, and keep keyboard focus in sensible places now that rows and forms mount and unmount.

**Contract**: The confirm strip under the row is an `error-container` / `on-error-container` panel with "Delete this route?", and "Delete" (filled, `bg-destructive`-style via tokens, text on it readable) and "Cancel" (outlined) buttons; copy, `aria-busy`, disabled states and the `deleteCode` error message are unchanged. Implement the `pendingFocus` mechanism from Critical Implementation Details: opening the confirm focuses its Cancel; cancelling returns focus to that row's Delete icon; closing the inline edit form (Update success, Cancel, or discarding it by loading another route) returns focus to that route's Edit icon when the route and the button still exist. Focus targets are looked up with refs held in the panel (a `Map` keyed by route id and target).

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- Saved-route contract checks still pass: `npm run check:saved-routes`
- No starter-palette utilities in the panel or the shared styles: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|emerald-[0-9]|amber-[0-9]|bg-slate-900" src/components/ride-search src/components/ui` returns no matches
- The shared icon style exists and is used: `rg "iconButtonClass" src/components` shows the definition and the panel

#### Manual Verification:

- At 1280 px and 375 px the panel shows, in order: heading, "Save current route" form, then the compact rows; nothing scrolls horizontally and long names truncate or wrap without pushing the icon buttons off the row
- A route with criteria and notes is still readable in its row (route line, criteria line, notes snippet); a route is roughly half as tall as before
- Edit (pencil) opens the form directly under that route titled "Editing <name>" with "Update route" and "Cancel", the top form is hidden, and the route is loaded on the map; updating, cancelling, editing another route and deleting the edited route all behave as before
- Closing the inline form (Update, Cancel) puts keyboard focus on that route's Edit button; Tab order inside the panel is heading, save form, then each route's row, Edit, Delete (and the inline form after its row)
- Delete (trash) opens the tonal confirm with focus on Cancel; Cancel returns focus to the Delete button; confirming deletes the route and it stays gone after a reload; a failed delete still shows its error inline
- With zero routes the empty-list text reads "...name the route above, and save it."; with a list load error, "Try again" still works
- Saving a new route and a duplicate-name, 21st-route and sign-out error all behave as before, with their messages inline
- Icon buttons' names are announced with the route name (screen reader or accessibility tree), focus rings are visible, and body text meets WCAG AA contrast

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Snackbar feedback and phone map reveal

### Overview

Move the success outcomes into a Material snackbar, add the "Route deleted" confirmation, and scroll the map into view on phones when a route row is tapped.

### Changes Required:

#### 1. Snackbar component

**File**: `src/components/ui/Snackbar.tsx` (new)

**Intent**: One small, reusable, accessible snackbar for this panel's outcomes.

**Contract**: Props `notice: { key: number; text: string } | null` and `onDismiss: () => void`. It always renders a fixed live region (`role="status"`, `aria-live="polite"`, `aria-atomic`) so a message inserted later is announced, positioned at the bottom of the viewport with `z-50`, side margins and `pb-[env(safe-area-inset-bottom)]`, `max-w-md` and centered from `sm` up. When `notice` is set it shows the text and a "Dismiss" text button (44 px tall, primary color, focus ring) on a `surface-container-high` background with `on-surface` text and an `outline-variant` border. It dismisses itself after 5000 ms, restarts the timer when `notice.key` changes, and pauses the timer while the pointer is over it or focus is inside it. Entry animation uses `tw-animate-css` classes behind `motion-safe:`. Classes composed with `cn()`.

#### 2. Panel notices

**File**: `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: Replace the inline "Saved", "Updated" and route-gone lines with one notice state, and add "Route deleted".

**Contract**: Remove the `saved`, `updated` and `removedNotice` states and their `aria-live` lines. Add `notice` state `{ key, text } | null` with a counter for `key` and render `<Snackbar>` from the panel. Notices: "Saved" (after a successful create), "Updated" (after a successful update), "This route no longer exists." (a delete or an update that returns `ROUTE_NOT_FOUND`; the update case no longer also sets `serverCode`) and "Route deleted" (after a successful delete). A newer notice replaces the previous one. Typing in the form no longer dismisses a notice. All errors stay inline exactly as in Phase 1: validation messages, `serverCode` messages (including the sign-in prompt), `deleteCode` and the list "Try again". `clearStatus` and `resetEntry` stop touching the removed states.

#### 3. Phone-only scroll helper

**File**: `src/components/hooks/scrollIntoViewBelowLg.ts` (new), `src/components/hooks/useScrollToResults.ts`

**Intent**: Share the "phone only, respect reduced motion" scroll logic instead of duplicating it.

**Contract**: Export `scrollIntoViewBelowLg(element: HTMLElement | null)`: does nothing when `element` is null or the viewport is `lg` or wider (`(max-width: 1023px)` does not match); otherwise `element.scrollIntoView({ block: "start", behavior })` with `behavior: "auto"` when `prefers-reduced-motion: reduce` matches and `"smooth"` otherwise. `useScrollToResults` calls it with the same triggers as today (status changes to `success` or `error`); its behavior does not change.

#### 4. Reveal the map on route tap

**File**: `src/components/ride-search/RideSearch.tsx`, `src/components/ride-search/SavedRoutesPanel.tsx`

**Intent**: After tapping a saved route on a phone, show the map the route was loaded onto.

**Contract**: `SavedRoutesPanel` gets a new required prop `onReveal: () => void`, called from `handleLoad` right after `onSelect` (a row tap) and never from `handleEdit`. `RideSearch` puts a ref and a `scroll-mt-6` class on the left (form and map) panel wrapper and passes `onReveal={() => { scrollIntoViewBelowLg(formPanelRef.current); }}`. No change to `handleSelectSaved`, `fitRequest` or any other state.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- Saved-route contract checks still pass: `npm run check:saved-routes`
- The removed inline success states are gone: `rg "setSaved|setUpdated|setRemovedNotice|removedNotice" src/components/ride-search` returns no matches
- No starter-palette utilities remain: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|emerald-[0-9]|amber-[0-9]|bg-slate-900" src/components` returns no matches
- `useScrollToResults` and the panel both use the shared helper: `rg "scrollIntoViewBelowLg" src/components` shows the definition, `useScrollToResults.ts` and `RideSearch.tsx`

#### Manual Verification:

- Saving a route shows the snackbar "Saved"; updating shows "Updated"; deleting shows "Route deleted"; each disappears after about 5 seconds, stays while hovered or focused, and "Dismiss" closes it; a second action replaces the first message
- Deleting or updating a route that was already deleted in another tab shows "This route no longer exists." in the snackbar and removes the item as before
- Validation errors, the duplicate-name and limit errors, the delete failure, the sign-in prompt and the list "Try again" still appear inline and do not use the snackbar
- A screen reader announces the snackbar text once when it appears (or the accessibility tree shows the live region updating)
- At 375 px, tapping a route row scrolls the map panel to the top of the screen (instantly with reduced motion on), the route is loaded on the map and the row shows "Selected"; tapping Edit does not scroll; at 1280 px nothing scrolls on tap
- At 375 px the snackbar sits above the bottom edge (and above the safe area), does not overflow horizontally and does not hide the form field being edited; when the "Find ride windows" button is pinned in view the snackbar may cover it briefly and the button stays reachable after it dismisses
- No regression: place points, drag a marker, run a search, and save, load, edit and delete routes at 375 and 1280 px
- Final pass at 375, 768 and 1280 px: no horizontal scroll, the whole panel works by keyboard alone, text contrast meets WCAG AA

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful.

---

## Testing Strategy

### Unit Tests:

- None added. The repository has no test runner (parked in the roadmap) and this change has no domain logic. `npm run check:saved-routes` covers the pure schemas this change does not touch.

### Integration Tests:

- None added. `npm run lint`, `npm run build` and the greps are the automated gates.

### Manual Testing Steps:

1. Sign in at 1280 px. Save a route, load it, edit it, delete it; watch the inline form, the confirm strip and the snackbar.
2. Repeat at 375 px (browser device emulation, and a real phone if available). Check the row tap scroll, the snackbar position and the on-screen keyboard with the inline edit form.
3. Create enough routes to see a long list (up to the 20-route limit, or temporarily seed with the existing API) and check the list length at 375 px.
4. Exercise the error paths: duplicate name, empty name, no route placed, delete a route already deleted in a second tab, sign out in a second tab and save.
5. Tab through the panel; toggle reduced motion; check focus return after Update, Cancel and the delete Cancel.

## Performance Considerations

None. The snackbar adds one timer while a notice is visible; the scroll helper runs only on a row tap below `lg`. No new network requests or dependencies.

## Migration Notes

None. No data, API or schema change.

## References

- Roadmap item S-04: `context/foundation/roadmap.md`
- Product frame, tokens and the "panel structure deferred to S-04" decision: `context/archive/2026-12-01-planner-product-layout/plan.md`
- Panel behavior being preserved: `context/archive/2026-11-30-saved-routes-save-browse/plan-brief.md`, `context/archive/2026-11-30-saved-routes-edit-delete/plan-brief.md`
- Panel structure today: `src/components/ride-search/SavedRoutesPanel.tsx:303-532`
- Region layout and `onSelect`: `src/components/ride-search/RideSearch.tsx:23-50`
- Scroll pattern to share: `src/components/hooks/useScrollToResults.ts:1-24`
- Shared field styles: `src/components/ui/field-styles.ts`
- Map stacking context: `src/components/ride-search/RoutePicker.tsx:361`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Panel structure

#### Automated

- [x] 1.1 Linting passes: `npm run lint` — 2961bed
- [x] 1.2 Production build passes: `npm run build` — 2961bed
- [x] 1.3 Saved-route contract checks still pass: `npm run check:saved-routes` — 2961bed
- [x] 1.4 No starter-palette utilities in the panel or the shared styles: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|emerald-[0-9]|amber-[0-9]|bg-slate-900" src/components/ride-search src/components/ui` returns no matches — 2961bed
- [x] 1.5 The shared icon style exists and is used: `rg "iconButtonClass" src/components` shows the definition and the panel — 2961bed

#### Manual

- [x] 1.6 At 1280 px and 375 px the panel shows, in order: heading, "Save current route" form, then the compact rows; nothing scrolls horizontally and long names truncate or wrap without pushing the icon buttons off the row — 2961bed
- [x] 1.7 A route with criteria and notes is still readable in its row (route line, criteria line, notes snippet); a route is roughly half as tall as before — 2961bed
- [x] 1.8 Edit (pencil) opens the form directly under that route titled "Editing <name>" with "Update route" and "Cancel", the top form is hidden, and the route is loaded on the map; updating, cancelling, editing another route and deleting the edited route all behave as before — 2961bed
- [x] 1.9 Closing the inline form (Update, Cancel) puts keyboard focus on that route's Edit button; Tab order inside the panel is heading, save form, then each route's row, Edit, Delete (and the inline form after its row) — 2961bed
- [x] 1.10 Delete (trash) opens the tonal confirm with focus on Cancel; Cancel returns focus to the Delete button; confirming deletes the route and it stays gone after a reload; a failed delete still shows its error inline — 2961bed
- [x] 1.11 With zero routes the empty-list text reads "...name the route above, and save it."; with a list load error, "Try again" still works — 2961bed
- [x] 1.12 Saving a new route and a duplicate-name, 21st-route and sign-out error all behave as before, with their messages inline — 2961bed
- [x] 1.13 Icon buttons' names are announced with the route name (screen reader or accessibility tree), focus rings are visible, and body text meets WCAG AA contrast — 2961bed

### Phase 2: Snackbar feedback and phone map reveal

#### Automated

- [x] 2.1 Linting passes: `npm run lint` — a9546cb
- [x] 2.2 Production build passes: `npm run build` — a9546cb
- [x] 2.3 Saved-route contract checks still pass: `npm run check:saved-routes` — a9546cb
- [x] 2.4 The removed inline success states are gone: `rg "setSaved|setUpdated|setRemovedNotice|removedNotice" src/components/ride-search` returns no matches — a9546cb
- [x] 2.5 No starter-palette utilities remain: `rg "bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|emerald-[0-9]|amber-[0-9]|bg-slate-900" src/components` returns no matches — a9546cb
- [x] 2.6 `useScrollToResults` and the panel both use the shared helper: `rg "scrollIntoViewBelowLg" src/components` shows the definition, `useScrollToResults.ts` and `RideSearch.tsx` — a9546cb

#### Manual

- [x] 2.7 Saving a route shows the snackbar "Saved"; updating shows "Updated"; deleting shows "Route deleted"; each disappears after about 5 seconds, stays while hovered or focused, and "Dismiss" closes it; a second action replaces the first message — a9546cb
- [x] 2.8 Deleting or updating a route that was already deleted in another tab shows "This route no longer exists." in the snackbar and removes the item as before — a9546cb
- [x] 2.9 Validation errors, the duplicate-name and limit errors, the delete failure, the sign-in prompt and the list "Try again" still appear inline and do not use the snackbar — a9546cb
- [x] 2.10 A screen reader announces the snackbar text once when it appears (or the accessibility tree shows the live region updating) — a9546cb
- [x] 2.11 At 375 px, tapping a route row scrolls the map panel to the top of the screen (instantly with reduced motion on), the route is loaded on the map and the row shows "Selected"; tapping Edit does not scroll; at 1280 px nothing scrolls on tap — a9546cb
- [x] 2.12 At 375 px the snackbar sits above the bottom edge (and above the safe area), does not overflow horizontally and does not hide the form field being edited; when the "Find ride windows" button is pinned in view the snackbar may cover it briefly and the button stays reachable after it dismisses — a9546cb
- [x] 2.13 No regression: place points, drag a marker, run a search, and save, load, edit and delete routes at 375 and 1280 px — a9546cb
- [x] 2.14 Final pass at 375, 768 and 1280 px: no horizontal scroll, the whole panel works by keyboard alone, text contrast meets WCAG AA — a9546cb
