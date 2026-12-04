# Planner states

Phase 4 matrix for `/dev/planner-states`. The parent saves these screenshots after this phase, and the shown rows below use those filenames as their evidence:

- `context/changes/planner-ui-contract/screenshots/kitchen-sink-desktop.png` (1280 px)
- `context/changes/planner-ui-contract/screenshots/kitchen-sink-phone.png` (375 px)

Hover and keyboard focus use the real controls on the sheet (point and tab). A static screenshot stays on the resting style.

The Snackbar on the sheet is the real component, given a notice prop. The notice stays mounted after dismiss so these screenshots can include it.

| State         | Mark  | Where                                                                                                                                                                                                             |
| ------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| default       | shown | `kitchen-sink-desktop.png`, `kitchen-sink-phone.png` — resting buttons, fields, results, and the Snackbar notice                                                                                                  |
| hover         | shown | Live check on the sheet: point at a `Button`, `Input`, `Textarea`, or select                                                                                                                                      |
| focus-visible | shown | Live check on the sheet: tab to a control; the ring is `focus-visible` only                                                                                                                                       |
| disabled      | shown | `kitchen-sink-desktop.png`, `kitchen-sink-phone.png` — disabled `Button`, `Input`, `Textarea`, and select                                                                                                         |
| error         | shown | `kitchen-sink-desktop.png`, `kitchen-sink-phone.png` — `aria-invalid` fields with error text, and the results error including the unauthenticated sign-in link                                                    |
| empty         | shown | `kitchen-sink-desktop.png`, `kitchen-sink-phone.png` — no-match results. Idle copy is in the desktop screenshot; below `lg`, `RideSearchResults` hides that sentence (`hidden lg:block`), the same as the planner |
| loading       | shown | `kitchen-sink-desktop.png`, `kitchen-sink-phone.png` — results loading branch, copy `Finding windows and recommendations…`                                                                                        |

## Saved routes panel

`SavedRoutesPanel` list loading, empty, error, and delete-confirm need its fetch. They are not mocked on the sheet. Check them on the live planner.

| State          | Mark | Reason                                             |
| -------------- | ---- | -------------------------------------------------- |
| list loading   | N/A  | Needs the hook's fetch. Check on the live planner. |
| empty          | N/A  | Needs the hook's fetch. Check on the live planner. |
| error          | N/A  | Needs the hook's fetch. Check on the live planner. |
| delete-confirm | N/A  | Needs the hook's fetch. Check on the live planner. |
