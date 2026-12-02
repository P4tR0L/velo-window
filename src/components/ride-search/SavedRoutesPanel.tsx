import React, { useEffect, useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useSavedRoutes } from "@/components/hooks/useSavedRoutes";
import { formatHour } from "@/components/ride-search/format";
import type { RoutePickerValue } from "@/components/ride-search/RoutePicker";
import { Button } from "@/components/ui/button";
import { actionButtonClass, controlClass, fieldLabelClass, iconButtonClass } from "@/components/ui/field-styles";
import { compassPoint } from "@/lib/recommendation/compass";
import { distanceKm, initialBearingDeg, type RoutePoint } from "@/lib/route/geometry";
import { routeProblem } from "@/lib/route/validate-route";
import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH, MAX_SAVED_ROUTES } from "@/lib/saved-routes/mapping";
import { cn } from "@/lib/utils";
import type { RideCriteria, SavedRoute, SavedRouteErrorCode } from "@/types";

/** About 0.1 m. Close enough that a loaded route matches, and a real drag does not. */
const POINT_EPSILON = 1e-6;
const NOTES_SNIPPET_LENGTH = 80;
const PLACE_POINTS_LINE = "Place a start and a turnaround on the map first";
const SIGN_IN_LEAD = "Sign in to save routes.";
const ROUTE_GONE_TEXT = "This route no longer exists.";
const CRITERIA_LABEL = "Also save my current ride criteria";
const CRITERIA_LABEL_EDIT = "Also save my current ride criteria. Untick to remove the saved criteria.";

const WEEKDAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

const SAVE_ERROR_TEXT: Record<Exclude<SavedRouteErrorCode, "UNAUTHENTICATED" | "ROUTE_NOT_FOUND">, string> = {
  DUPLICATE_NAME: "You already have a route with this name.",
  LIMIT_REACHED: `You've reached the limit of ${MAX_SAVED_ROUTES} saved routes.`,
  STORAGE_UNAVAILABLE: "Saved routes are unavailable right now. Try again in a moment.",
  INVALID_REQUEST: "Check the name and the route, then try again.",
};

function nearlyEqual(a: RoutePoint, b: RoutePoint): boolean {
  return Math.abs(a.latitude - b.latitude) <= POINT_EPSILON && Math.abs(a.longitude - b.longitude) <= POINT_EPSILON;
}

function pointsMatch(current: RoutePickerValue, saved: SavedRoute["route"]): boolean {
  if (current.start === null || current.turnaround === null) return false;
  return nearlyEqual(current.start, saved.start) && nearlyEqual(current.turnaround, saved.turnaround);
}

/** The clicked route when several share the same points; otherwise the single point match. */
function selectedRouteId(
  routes: readonly SavedRoute[],
  current: RoutePickerValue,
  chosenId: string | null,
): string | null {
  const matching = routes.filter((saved) => pointsMatch(current, saved.route));
  if (chosenId !== null && matching.some((saved) => saved.id === chosenId)) return chosenId;
  if (matching.length === 1) return matching[0].id;
  return null;
}

function routeLine(start: RoutePoint, turnaround: RoutePoint): string {
  const heading = compassPoint(initialBearingDeg(start, turnaround));
  return `${distanceKm(start, turnaround).toFixed(1)} km one way, heading ${heading}`;
}

function currentRouteLine(route: RoutePickerValue): string {
  if (route.start === null || route.turnaround === null) return PLACE_POINTS_LINE;
  return routeLine(route.start, route.turnaround);
}

function criteriaSummary(criteria: RideCriteria): string {
  const weekday = WEEKDAY_LABELS.at(criteria.isoWeekday - 1) ?? "Day";
  const from = formatHour(criteria.startHour);
  const until = formatHour(criteria.endHour);
  return `${weekday} ${from}–${until}, wind ≤ ${criteria.maxWindKmh} km/h, ≥ ${criteria.minTempC} °C`;
}

function notesSnippet(notes: string): string {
  const singleLine = notes.trim().replace(/\s+/g, " ");
  if (singleLine.length <= NOTES_SNIPPET_LENGTH) return singleLine;
  return `${singleLine.slice(0, NOTES_SNIPPET_LENGTH - 1)}…`;
}

function nameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 1) return "Enter a name.";
  if (trimmed.length > MAX_NAME_LENGTH) return `Use at most ${MAX_NAME_LENGTH} characters.`;
  return null;
}

function notesProblem(notes: string): string | null {
  if (notes.trim().length > MAX_NOTES_LENGTH) return `Use at most ${MAX_NOTES_LENGTH} characters.`;
  return null;
}

function newestFirst(routes: readonly SavedRoute[]): SavedRoute[] {
  return [...routes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function SignInError() {
  return (
    <p role="alert" className="text-destructive text-xs break-words">
      {SIGN_IN_LEAD}{" "}
      <a href="/auth/signin" className="underline">
        Go to sign in
      </a>
      .
    </p>
  );
}

function SavedRouteErrorMessage({ code }: { code: SavedRouteErrorCode }) {
  if (code === "UNAUTHENTICATED") return <SignInError />;
  const text = code === "ROUTE_NOT_FOUND" ? ROUTE_GONE_TEXT : SAVE_ERROR_TEXT[code];
  return (
    <p role="alert" className="text-destructive text-xs break-words">
      {text}
    </p>
  );
}

type PanelFocusTarget = "edit" | "delete" | "confirm-cancel";

interface Props {
  route: RoutePickerValue;
  criteria: RideCriteria;
  onSelect: (route: SavedRoute) => void;
}

export function SavedRoutesPanel({ route, criteria, onSelect }: Props) {
  const { listState, routes, save, update, remove } = useSavedRoutes();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [includeCriteria, setIncludeCriteria] = useState(false);
  const [nameChecked, setNameChecked] = useState(false);
  const [notesChecked, setNotesChecked] = useState(false);
  const [routeChecked, setRouteChecked] = useState(false);
  const [serverCode, setServerCode] = useState<SavedRouteErrorCode | null>(null);
  const [saved, setSaved] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deleteCode, setDeleteCode] = useState<{ id: string; code: SavedRouteErrorCode } | null>(null);
  const [removedNotice, setRemovedNotice] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const savingRef = useRef(false);
  const removingRef = useRef(false);
  const editingIdRef = useRef<string | null>(null);
  const pendingFocus = useRef<{ id: string; target: PanelFocusTarget } | null>(null);
  const focusTargets = useRef(new Map<string, Map<PanelFocusTarget, HTMLButtonElement>>());

  useEffect(() => {
    const pending = pendingFocus.current;
    if (pending === null) return;
    pendingFocus.current = null;
    const node = focusTargets.current.get(pending.id)?.get(pending.target);
    if (node === undefined) return;
    node.focus();
  });

  const shownNameError = nameChecked ? nameProblem(name) : null;
  const shownNotesError = notesChecked ? notesProblem(notes) : null;
  const shownRouteError = routeChecked ? routeProblem(route) : null;
  const orderedRoutes = newestFirst(routes);
  const selectedId = selectedRouteId(orderedRoutes, route, chosenId);
  const editingRoute = editingId === null ? undefined : orderedRoutes.find((savedRoute) => savedRoute.id === editingId);
  const formLocked = editingId !== null && (confirmingId === editingId || removingId === editingId);
  let submitLabel = "Save route";
  if (editingId !== null) submitLabel = "Update route";
  if (saving) submitLabel = editingId !== null ? "Updating…" : "Saving…";

  function clearStatus() {
    setServerCode(null);
    setSaved(false);
    setUpdated(false);
    setRemovedNotice(false);
  }

  function resetEntry() {
    setName("");
    setNotes("");
    setIncludeCriteria(false);
    setNameChecked(false);
    setNotesChecked(false);
    setRouteChecked(false);
    setSaved(false);
    setUpdated(false);
    setServerCode(null);
  }

  function leaveEdit() {
    editingIdRef.current = null;
    setEditingId(null);
    resetEntry();
    setRemovedNotice(false);
  }

  function handleCancelEdit() {
    if (editingId !== null) pendingFocus.current = { id: editingId, target: "edit" };
    leaveEdit();
  }

  function focusTargetRef(id: string, target: PanelFocusTarget) {
    return (node: HTMLButtonElement | null) => {
      const byRoute = focusTargets.current;
      const byTarget = byRoute.get(id);
      if (node === null) {
        if (byTarget === undefined) return;
        byTarget.delete(target);
        if (byTarget.size === 0) byRoute.delete(id);
        return;
      }
      if (byTarget === undefined) {
        const created = new Map<PanelFocusTarget, HTMLButtonElement>();
        created.set(target, node);
        byRoute.set(id, created);
        return;
      }
      byTarget.set(target, node);
    };
  }

  function handleLoad(savedRoute: SavedRoute) {
    setChosenId(savedRoute.id);
    onSelect(savedRoute);
    setRemovedNotice(false);
    if (editingId !== null && editingId !== savedRoute.id) {
      pendingFocus.current = { id: editingId, target: "edit" };
      leaveEdit();
    }
  }

  function handleEdit(savedRoute: SavedRoute) {
    editingIdRef.current = savedRoute.id;
    setEditingId(savedRoute.id);
    setConfirmingId(null);
    setDeleteCode(null);
    setRemovedNotice(false);
    setName(savedRoute.name);
    setNotes(savedRoute.notes ?? "");
    setIncludeCriteria(savedRoute.criteria !== null);
    setNameChecked(false);
    setNotesChecked(false);
    setRouteChecked(false);
    setServerCode(null);
    setSaved(false);
    setUpdated(false);
    setChosenId(savedRoute.id);
    onSelect(savedRoute);
  }

  function handleStartDelete(id: string) {
    if (saving && editingId === id) return;
    pendingFocus.current = { id, target: "confirm-cancel" };
    setConfirmingId(id);
    setDeleteCode(null);
  }

  function handleCancelDelete() {
    if (confirmingId !== null) pendingFocus.current = { id: confirmingId, target: "delete" };
    setConfirmingId(null);
    setDeleteCode(null);
  }

  function handleConfirmDelete(id: string) {
    if (removingRef.current) return;
    if (savingRef.current && editingIdRef.current === id) return;
    removingRef.current = true;
    setRemovingId(id);
    setDeleteCode(null);
    void (async () => {
      try {
        const outcome = await remove(id);
        if (outcome.ok) {
          if (editingIdRef.current === id) leaveEdit();
          setConfirmingId(null);
          setDeleteCode(null);
          setRemovedNotice(false);
          return;
        }
        if (outcome.code === "ROUTE_NOT_FOUND") {
          if (editingIdRef.current === id) leaveEdit();
          setConfirmingId(null);
          setDeleteCode(null);
          setRemovedNotice(true);
          return;
        }
        setDeleteCode({ id, code: outcome.code });
      } finally {
        removingRef.current = false;
        setRemovingId(null);
      }
    })();
  }

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    if (editingId !== null && (confirmingId === editingId || removingId === editingId)) return;

    const submittedEditId = editingId;
    setServerCode(null);
    setSaved(false);
    setUpdated(false);
    setNameChecked(true);
    setNotesChecked(true);
    setRouteChecked(true);

    const trimmedName = name.trim();
    const trimmedNotes = notes.trim();
    const start = route.start;
    const turnaround = route.turnaround;
    if (nameProblem(name) !== null || notesProblem(notes) !== null || routeProblem(route) !== null) return;
    if (start === null || turnaround === null) return;

    savingRef.current = true;
    setSaving(true);
    void (async () => {
      try {
        const body = {
          name: trimmedName,
          route: { start, turnaround },
          ...(trimmedNotes.length > 0 ? { notes: trimmedNotes } : {}),
          ...(includeCriteria ? { criteria } : {}),
        };
        const outcome = submittedEditId === null ? await save(body) : await update(submittedEditId, body);
        if (editingIdRef.current !== submittedEditId) return;
        if (outcome.ok) {
          if (submittedEditId === null) {
            resetEntry();
            setSaved(true);
          } else {
            pendingFocus.current = { id: submittedEditId, target: "edit" };
            leaveEdit();
            setUpdated(true);
          }
          return;
        }
        if (submittedEditId !== null && outcome.code === "ROUTE_NOT_FOUND") {
          leaveEdit();
          setServerCode(outcome.code);
          return;
        }
        setServerCode(outcome.code);
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
    })();
  }

  const entryForm = (
    <form onSubmit={handleSubmit} noValidate className="min-w-0 space-y-4">
      {editingRoute && <p className="text-on-surface-variant text-sm break-words">Editing {editingRoute.name}</p>}
      <div className="min-w-0">
        <label htmlFor="saved-route-name" className={fieldLabelClass}>
          Name
        </label>
        <input
          id="saved-route-name"
          name="saved-route-name"
          type="text"
          required
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            clearStatus();
          }}
          aria-invalid={shownNameError ? true : undefined}
          aria-describedby={shownNameError ? "saved-route-name-error" : undefined}
          className={controlClass(Boolean(shownNameError))}
        />
        {shownNameError && (
          <p id="saved-route-name-error" className="text-destructive mt-1 text-xs break-words">
            {shownNameError}
          </p>
        )}
      </div>

      <div className="min-w-0">
        <label htmlFor="saved-route-notes" className={fieldLabelClass}>
          Notes (optional)
        </label>
        <textarea
          id="saved-route-notes"
          name="saved-route-notes"
          rows={3}
          maxLength={MAX_NOTES_LENGTH}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
            clearStatus();
          }}
          aria-invalid={shownNotesError ? true : undefined}
          aria-describedby={shownNotesError ? "saved-route-notes-error" : undefined}
          className={cn(controlClass(Boolean(shownNotesError)), "h-auto min-h-24 py-2")}
        />
        {shownNotesError && (
          <p id="saved-route-notes-error" className="text-destructive mt-1 text-xs break-words">
            {shownNotesError}
          </p>
        )}
      </div>

      <label
        htmlFor="save-criteria"
        className="text-on-surface-variant flex min-h-11 min-w-0 cursor-pointer items-center gap-3 text-sm"
      >
        <input
          id="save-criteria"
          name="save-criteria"
          type="checkbox"
          checked={includeCriteria}
          onChange={(event) => {
            setIncludeCriteria(event.target.checked);
            clearStatus();
          }}
          className="accent-primary size-4 shrink-0"
        />
        <span className="min-w-0 break-words">{editingId === null ? CRITERIA_LABEL : CRITERIA_LABEL_EDIT}</span>
      </label>

      <div aria-live="polite" className="space-y-1">
        <p className="text-on-surface-variant text-xs break-words">{currentRouteLine(route)}</p>
        {saved && <p className="text-on-surface-variant text-xs">Saved</p>}
        {updated && <p className="text-on-surface-variant text-xs">Updated</p>}
        {shownRouteError && (
          <p role="alert" className="text-destructive text-xs break-words">
            {shownRouteError}
          </p>
        )}
        {serverCode !== null && <SavedRouteErrorMessage code={serverCode} />}
      </div>

      <div className="space-y-2">
        <Button
          type="submit"
          disabled={saving || formLocked}
          aria-busy={saving || undefined}
          className="bg-primary text-primary-foreground hover:bg-primary/90 h-11 w-full rounded-full px-4 font-medium"
        >
          {submitLabel}
        </Button>
        {editingId !== null && (
          <button
            type="button"
            onClick={handleCancelEdit}
            disabled={saving || formLocked}
            className={cn(actionButtonClass, "w-full")}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );

  return (
    <section className="min-w-0 space-y-4" aria-labelledby="saved-routes-heading">
      <h2 id="saved-routes-heading" className="text-on-surface text-base font-semibold">
        Saved routes
      </h2>

      {editingId === null && (
        <section className="min-w-0 space-y-2">
          <h3 className="text-on-surface text-sm font-semibold">Save current route</h3>
          {entryForm}
        </section>
      )}

      <div className="min-w-0 space-y-2">
        <div aria-live="polite" className="space-y-2">
          {removedNotice && <p className="text-destructive text-xs break-words">{ROUTE_GONE_TEXT}</p>}
          {listState.status === "loading" && <p className="text-on-surface-variant text-sm">Loading saved routes…</p>}
          {listState.status === "error" && (
            <div className="space-y-2">
              <SavedRouteErrorMessage code={listState.code} />
              <button type="button" onClick={listState.retry} className={cn(actionButtonClass, "w-full")}>
                Try again
              </button>
            </div>
          )}
          {listState.status === "ready" && orderedRoutes.length === 0 && (
            <p className="text-on-surface-variant text-sm break-words">
              No saved routes yet. Place a start and a turnaround on the map, name the route above, and save it.
            </p>
          )}
        </div>
        {orderedRoutes.length > 0 && (
          <ul className="space-y-2">
            {orderedRoutes.map((savedRoute) => {
              const selected = savedRoute.id === selectedId;
              const snippet = savedRoute.notes ? notesSnippet(savedRoute.notes) : "";
              const confirming = confirmingId === savedRoute.id;
              const updateBusy = saving && editingId === savedRoute.id;
              const deleteBusy = removingId === savedRoute.id;
              return (
                <li key={savedRoute.id} className="min-w-0 space-y-2">
                  <div className="border-outline-variant flex min-w-0 flex-row items-center border-b">
                    <button
                      type="button"
                      onClick={() => {
                        handleLoad(savedRoute);
                      }}
                      aria-pressed={selected}
                      className={cn(
                        "focus:ring-ring min-h-11 min-w-0 flex-1 bg-transparent px-3 py-2 text-left transition-colors focus:ring-2 focus:outline-none",
                        selected ? "bg-primary-container" : "hover:bg-surface-container-high",
                      )}
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-on-surface min-w-0 font-medium break-words">{savedRoute.name}</span>
                        {selected && (
                          <span className="text-on-primary-container shrink-0 text-xs font-medium">Selected</span>
                        )}
                      </span>
                      <span className="text-on-surface-variant mt-0.5 block text-xs break-words">
                        {routeLine(savedRoute.route.start, savedRoute.route.turnaround)}
                      </span>
                      {savedRoute.criteria !== null && (
                        <span className="text-on-surface-variant mt-0.5 block text-xs break-words">
                          {criteriaSummary(savedRoute.criteria)}
                        </span>
                      )}
                      {snippet.length > 0 && (
                        <span
                          className="text-on-surface-variant mt-0.5 block truncate text-xs"
                          title={savedRoute.notes ?? undefined}
                        >
                          {snippet}
                        </span>
                      )}
                    </button>
                    {!confirming && (
                      <>
                        <button
                          type="button"
                          ref={focusTargetRef(savedRoute.id, "edit")}
                          onClick={() => {
                            handleEdit(savedRoute);
                          }}
                          disabled={updateBusy}
                          aria-label={`Edit ${savedRoute.name}`}
                          title="Edit"
                          aria-expanded={editingId === savedRoute.id}
                          className={iconButtonClass}
                        >
                          <Pencil aria-hidden className="size-4" />
                        </button>
                        <button
                          type="button"
                          ref={focusTargetRef(savedRoute.id, "delete")}
                          onClick={() => {
                            handleStartDelete(savedRoute.id);
                          }}
                          disabled={updateBusy}
                          aria-label={`Delete ${savedRoute.name}`}
                          title="Delete"
                          className={cn(iconButtonClass, "text-destructive")}
                        >
                          <Trash2 aria-hidden className="size-4" />
                        </button>
                      </>
                    )}
                  </div>
                  {confirming && (
                    <div className="bg-error-container text-on-error-container min-w-0 space-y-2 rounded-lg px-3 py-2">
                      <p className="text-sm break-words">Delete this route?</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            handleConfirmDelete(savedRoute.id);
                          }}
                          disabled={deleteBusy || updateBusy}
                          aria-busy={deleteBusy || undefined}
                          className={cn(
                            "bg-destructive text-surface inline-flex h-11 w-full items-center justify-center rounded-lg px-3 text-sm whitespace-nowrap",
                            "hover:bg-destructive/90 focus:ring-ring transition-colors focus:ring-2 focus:outline-none",
                            "disabled:cursor-not-allowed disabled:opacity-50",
                          )}
                        >
                          {deleteBusy ? "Deleting…" : "Delete"}
                        </button>
                        <button
                          type="button"
                          ref={focusTargetRef(savedRoute.id, "confirm-cancel")}
                          onClick={handleCancelDelete}
                          disabled={deleteBusy}
                          className={cn(actionButtonClass, "w-full")}
                        >
                          Cancel
                        </button>
                      </div>
                      {deleteCode?.id === savedRoute.id && <SavedRouteErrorMessage code={deleteCode.code} />}
                    </div>
                  )}
                  {editingId === savedRoute.id && entryForm}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
