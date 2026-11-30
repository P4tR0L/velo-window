import React, { useRef, useState } from "react";
import { useSavedRoutes } from "@/components/hooks/useSavedRoutes";
import { formatHour } from "@/components/ride-search/format";
import type { RoutePickerValue } from "@/components/ride-search/RoutePicker";
import { Button } from "@/components/ui/button";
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

const controlBase =
  "h-11 w-full min-w-0 rounded-lg border bg-white/10 px-3 text-base text-white transition-colors focus:ring-2 focus:outline-none";

const actionButtonClass =
  "h-11 rounded-lg border border-white/20 bg-white/10 px-3 text-sm text-white transition-colors hover:bg-white/15 focus:ring-2 focus:ring-purple-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

function controlClass(hasError?: boolean) {
  return cn(controlBase, hasError ? "border-red-400/60 focus:ring-red-400" : "border-white/20 focus:ring-purple-400");
}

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
    <p role="alert" className="text-xs break-words text-red-300">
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
    <p role="alert" className="text-xs break-words text-red-300">
      {text}
    </p>
  );
}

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

  function handleLoad(savedRoute: SavedRoute) {
    setChosenId(savedRoute.id);
    onSelect(savedRoute);
    setRemovedNotice(false);
    if (editingId !== null && editingId !== savedRoute.id) leaveEdit();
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
    setConfirmingId(id);
    setDeleteCode(null);
  }

  function handleCancelDelete() {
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

  return (
    <section className="min-w-0 space-y-4" aria-labelledby="saved-routes-heading">
      <h2 id="saved-routes-heading" className="text-base font-semibold text-white">
        Saved routes
      </h2>

      <div className="min-w-0 space-y-2">
        <div aria-live="polite" className="space-y-2">
          {removedNotice && <p className="text-xs break-words text-red-300">{ROUTE_GONE_TEXT}</p>}
          {listState.status === "loading" && <p className="text-sm text-blue-100/80">Loading saved routes…</p>}
          {listState.status === "error" && (
            <div className="space-y-2">
              <SavedRouteErrorMessage code={listState.code} />
              <button type="button" onClick={listState.retry} className={cn(actionButtonClass, "w-full")}>
                Try again
              </button>
            </div>
          )}
          {listState.status === "ready" && orderedRoutes.length === 0 && (
            <p className="text-sm break-words text-blue-100/80">
              No saved routes yet. Place a start and a turnaround on the map, name the route below, and save it.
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
                  <button
                    type="button"
                    onClick={() => {
                      handleLoad(savedRoute);
                    }}
                    aria-pressed={selected}
                    className={cn(
                      "min-h-11 w-full min-w-0 rounded-lg border px-3 py-2 text-left transition-colors focus:ring-2 focus:ring-purple-400 focus:outline-none",
                      selected
                        ? "border-purple-400/80 bg-purple-500/15"
                        : "border-white/20 bg-white/10 hover:bg-white/15",
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 font-medium break-words text-white">{savedRoute.name}</span>
                      {selected && <span className="shrink-0 text-xs font-medium text-purple-200">Selected</span>}
                    </span>
                    <span className="mt-0.5 block text-xs break-words text-blue-100/80">
                      {routeLine(savedRoute.route.start, savedRoute.route.turnaround)}
                    </span>
                    {savedRoute.criteria !== null && (
                      <span className="mt-0.5 block text-xs break-words text-blue-100/70">
                        {criteriaSummary(savedRoute.criteria)}
                      </span>
                    )}
                    {snippet.length > 0 && (
                      <span
                        className="mt-0.5 block truncate text-xs text-blue-100/60"
                        title={savedRoute.notes ?? undefined}
                      >
                        {snippet}
                      </span>
                    )}
                  </button>
                  {confirming ? (
                    <div className="space-y-2">
                      <p className="text-sm break-words text-blue-100/80">Delete this route?</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            handleConfirmDelete(savedRoute.id);
                          }}
                          disabled={deleteBusy || updateBusy}
                          aria-busy={deleteBusy || undefined}
                          className={cn(actionButtonClass, "w-full")}
                        >
                          {deleteBusy ? "Deleting…" : "Delete"}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelDelete}
                          disabled={deleteBusy}
                          className={cn(actionButtonClass, "w-full")}
                        >
                          Cancel
                        </button>
                      </div>
                      {deleteCode?.id === savedRoute.id && <SavedRouteErrorMessage code={deleteCode.code} />}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          handleEdit(savedRoute);
                        }}
                        disabled={updateBusy}
                        className={cn(actionButtonClass, "w-full")}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleStartDelete(savedRoute.id);
                        }}
                        disabled={updateBusy}
                        className={cn(actionButtonClass, "w-full")}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {editingRoute && <p className="text-sm break-words text-blue-100/80">Editing {editingRoute.name}</p>}
        <div className="min-w-0">
          <label htmlFor="saved-route-name" className="mb-1 block text-sm text-blue-100/80">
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
            <p id="saved-route-name-error" className="mt-1 text-xs break-words text-red-300">
              {shownNameError}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label htmlFor="saved-route-notes" className="mb-1 block text-sm text-blue-100/80">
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
            <p id="saved-route-notes-error" className="mt-1 text-xs break-words text-red-300">
              {shownNotesError}
            </p>
          )}
        </div>

        <label
          htmlFor="save-criteria"
          className="flex min-h-11 min-w-0 cursor-pointer items-center gap-3 text-sm text-blue-100/80"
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
            className="size-4 shrink-0 accent-purple-500"
          />
          <span className="min-w-0 break-words">{editingId === null ? CRITERIA_LABEL : CRITERIA_LABEL_EDIT}</span>
        </label>

        <div aria-live="polite" className="space-y-1">
          <p className="text-xs break-words text-blue-100/80">{currentRouteLine(route)}</p>
          {saved && <p className="text-xs text-blue-100/80">Saved</p>}
          {updated && <p className="text-xs text-blue-100/80">Updated</p>}
          {shownRouteError && (
            <p role="alert" className="text-xs break-words text-red-300">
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
            className="h-11 w-full rounded-lg bg-purple-600 px-4 font-medium text-white transition-colors hover:bg-purple-500"
          >
            {submitLabel}
          </Button>
          {editingId !== null && (
            <button
              type="button"
              onClick={leaveEdit}
              disabled={saving || formLocked}
              className={cn(actionButtonClass, "w-full")}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
