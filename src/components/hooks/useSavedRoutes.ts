import { useCallback, useEffect, useRef, useState } from "react";
import type { RoutePoint } from "@/lib/route/geometry";
import type { RideCriteria, SavedRoute, SavedRouteErrorCode, SavedRouteResponse, SavedRoutesResponse } from "@/types";

export interface SaveRouteInput {
  name: string;
  /** Omitted when the rider left notes blank. */
  notes?: string;
  route: { start: RoutePoint; turnaround: RoutePoint };
  /** Omitted unless the rider opted in. */
  criteria?: RideCriteria;
}

export type SaveOutcome = { ok: true } | { ok: false; code: SavedRouteErrorCode };

export type SavedRoutesListState =
  | { status: "loading" }
  | { status: "ready" }
  | { status: "error"; code: SavedRouteErrorCode; retry: () => void };

const CODED_ERROR_STATUSES = new Set([400, 401, 409, 503]);

const SAVED_ROUTE_ERROR_CODES: readonly string[] = [
  "UNAUTHENTICATED",
  "INVALID_REQUEST",
  "DUPLICATE_NAME",
  "LIMIT_REACHED",
  "STORAGE_UNAVAILABLE",
];

function readSavedRouteErrorCode(data: unknown): SavedRouteErrorCode | null {
  if (typeof data !== "object" || data === null || !("error" in data)) return null;
  const error = data.error;
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  const code = error.code;
  return typeof code === "string" && SAVED_ROUTE_ERROR_CODES.includes(code) ? (code as SavedRouteErrorCode) : null;
}

/** Statuses 400, 401, 409 and 503 carry `error.code`. Anything else, including a non-JSON body, is storage. */
function codeFromErrorResponse(status: number, data: unknown): SavedRouteErrorCode {
  if (!CODED_ERROR_STATUSES.has(status)) return "STORAGE_UNAVAILABLE";
  return readSavedRouteErrorCode(data) ?? "STORAGE_UNAVAILABLE";
}

function isSavedRoutesResponse(data: unknown): data is SavedRoutesResponse {
  return typeof data === "object" && data !== null && "routes" in data && Array.isArray(data.routes);
}

function isRoutePoint(value: unknown): value is RoutePoint {
  if (typeof value !== "object" || value === null) return false;
  if (!("latitude" in value) || !("longitude" in value)) return false;
  return typeof value.latitude === "number" && typeof value.longitude === "number";
}

function isSavedRoute(value: unknown): value is SavedRoute {
  if (typeof value !== "object" || value === null) return false;
  if (!("id" in value) || typeof value.id !== "string") return false;
  if (!("name" in value) || typeof value.name !== "string") return false;
  if (!("notes" in value) || (value.notes !== null && typeof value.notes !== "string")) return false;
  if (!("createdAt" in value) || typeof value.createdAt !== "string") return false;
  if (!("criteria" in value)) return false;
  if (!("route" in value) || typeof value.route !== "object" || value.route === null) return false;
  if (!("start" in value.route) || !("turnaround" in value.route)) return false;
  return isRoutePoint(value.route.start) && isRoutePoint(value.route.turnaround);
}

function isSavedRouteResponse(data: unknown): data is SavedRouteResponse {
  return typeof data === "object" && data !== null && "route" in data && isSavedRoute(data.route);
}

function saveRequestBody(input: SaveRouteInput): SaveRouteInput {
  return {
    name: input.name,
    route: input.route,
    ...(input.notes ? { notes: input.notes } : {}),
    ...(input.criteria ? { criteria: input.criteria } : {}),
  };
}

/**
 * Owns the saved-route list and save requests.
 * Route data stays in React state only: no localStorage, no URL, no console output.
 */
export function useSavedRoutes() {
  const [listState, setListState] = useState<SavedRoutesListState>({ status: "loading" });
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const latestList = useRef(0);
  /** Saves that completed while a list request was in flight, so a late list cannot drop them. */
  const pendingSaved = useRef<SavedRoute[]>([]);
  const loadedOnce = useRef(false);
  const loadRef = useRef<(() => void) | null>(null);

  const load = useCallback(() => {
    latestList.current += 1;
    const listId = latestList.current;
    const isCurrent = () => latestList.current === listId;

    async function run() {
      try {
        const response = await fetch("/api/saved-routes");
        const data: unknown = await response.json().catch(() => null);
        if (!isCurrent()) return;

        if (response.ok && isSavedRoutesResponse(data)) {
          const listedIds = new Set(data.routes.map((route) => route.id));
          const extras = pendingSaved.current.filter((saved) => !listedIds.has(saved.id));
          pendingSaved.current = [];
          loadedOnce.current = true;
          setRoutes([...extras, ...data.routes]);
          setListState({ status: "ready" });
          return;
        }

        setListState({
          status: "error",
          code: codeFromErrorResponse(response.status, data),
          retry: () => {
            setListState({ status: "loading" });
            loadRef.current?.();
          },
        });
      } catch {
        if (!isCurrent()) return;
        setListState({
          status: "error",
          code: "STORAGE_UNAVAILABLE",
          retry: () => {
            setListState({ status: "loading" });
            loadRef.current?.();
          },
        });
      }
    }

    void run();
  }, []);

  useEffect(() => {
    loadRef.current = load;
    load();
  }, [load]);

  const save = useCallback(async (input: SaveRouteInput): Promise<SaveOutcome> => {
    try {
      const response = await fetch("/api/saved-routes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saveRequestBody(input)),
      });
      const data: unknown = await response.json().catch(() => null);

      if (response.status === 201 && isSavedRouteResponse(data)) {
        const saved = data.route;
        pendingSaved.current = [saved, ...pendingSaved.current.filter((route) => route.id !== saved.id)];
        setRoutes((current) => [saved, ...current.filter((route) => route.id !== saved.id)]);
        setListState({ status: "ready" });
        // The first list never arrived, so a local prepend would hide every older route.
        if (!loadedOnce.current) loadRef.current?.();
        return { ok: true };
      }

      return { ok: false, code: codeFromErrorResponse(response.status, data) };
    } catch {
      return { ok: false, code: "STORAGE_UNAVAILABLE" };
    }
  }, []);

  return { listState, routes, save };
}
