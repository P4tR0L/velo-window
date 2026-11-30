/**
 * Saved-route queries for the signed-in rider.
 *
 * The request's Supabase client carries the session. Row-level security limits
 * every statement to that rider, so these queries do not filter on `user_id`
 * and inserts omit it (the column defaults to `auth.uid()`). Nothing here logs
 * route data or database errors.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SavedRoute, SavedRouteErrorCode } from "../../types.ts";
import type { SavedRouteRequest } from "../schemas/saved-route-request.ts";
import type { SavedRouteInsert, SavedRouteRow } from "../saved-routes/mapping.ts";
import { isAtRouteLimit, rowFromRequest, savedRouteFromRow } from "../saved-routes/mapping.ts";

/** Postgres unique_violation. The per-rider lower(name) index raises this. */
const POSTGRES_UNIQUE_VIOLATION = "23505";

type CreateSavedRouteCode = Extract<SavedRouteErrorCode, "LIMIT_REACHED" | "DUPLICATE_NAME" | "STORAGE_UNAVAILABLE">;

export type CreateSavedRouteResult = { ok: true; route: SavedRoute } | { ok: false; code: CreateSavedRouteCode };

type UpdateSavedRouteCode = Extract<SavedRouteErrorCode, "ROUTE_NOT_FOUND" | "DUPLICATE_NAME" | "STORAGE_UNAVAILABLE">;

export type UpdateSavedRouteResult = { ok: true; route: SavedRoute } | { ok: false; code: UpdateSavedRouteCode };

type DeleteSavedRouteCode = Extract<SavedRouteErrorCode, "ROUTE_NOT_FOUND" | "STORAGE_UNAVAILABLE">;

export type DeleteSavedRouteResult = { ok: true } | { ok: false; code: DeleteSavedRouteCode };

/** Object types, not the interfaces: Supabase's schema check requires `Record<string, unknown>`. */
type TableRow = { [K in keyof SavedRouteRow]: SavedRouteRow[K] };
type TableInsert = { [K in keyof SavedRouteInsert]: SavedRouteInsert[K] };
type TableUpdate = { [K in keyof Partial<SavedRouteInsert>]: Partial<SavedRouteInsert>[K] };

interface SavedRoutesDatabase {
  public: {
    Tables: {
      saved_routes: {
        Row: TableRow;
        Insert: TableInsert;
        Update: TableUpdate;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
  };
}

/** Query failure whose message never includes row data or the driver error. */
class SavedRoutesStorageError extends Error {
  readonly code = "STORAGE_UNAVAILABLE" as const;

  constructor() {
    super("Saved routes are unavailable right now. Try again in a moment.");
    this.name = "SavedRoutesStorageError";
  }
}

function fromSavedRoutes(client: SupabaseClient) {
  return (client as SupabaseClient<SavedRoutesDatabase>).from("saved_routes");
}

/** The rider's saved routes, newest first. */
export async function listSavedRoutes(client: SupabaseClient): Promise<SavedRoute[]> {
  const listed = await fromSavedRoutes(client).select("*").order("created_at", { ascending: false });
  if (listed.error !== null) {
    throw new SavedRoutesStorageError();
  }
  return listed.data.map((row) => savedRouteFromRow(row));
}

/**
 * Insert one route for the signed-in rider.
 * Twenty or more existing routes is `LIMIT_REACHED`. Unique violation `23505` is
 * `DUPLICATE_NAME`. Any other database error is `STORAGE_UNAVAILABLE`.
 */
export async function createSavedRoute(
  client: SupabaseClient,
  request: SavedRouteRequest,
): Promise<CreateSavedRouteResult> {
  const counted = await fromSavedRoutes(client).select("*", { count: "exact", head: true });
  if (counted.error !== null || typeof counted.count !== "number") {
    return { ok: false, code: "STORAGE_UNAVAILABLE" };
  }
  // Separate from the insert: two saves at 19 routes can both pass this check.
  if (isAtRouteLimit(counted.count)) {
    return { ok: false, code: "LIMIT_REACHED" };
  }

  const inserted = await fromSavedRoutes(client).insert(rowFromRequest(request)).select("*").single();
  if (inserted.error !== null) {
    const code: CreateSavedRouteCode =
      inserted.error.code === POSTGRES_UNIQUE_VIOLATION ? "DUPLICATE_NAME" : "STORAGE_UNAVAILABLE";
    return { ok: false, code };
  }
  return { ok: true, route: savedRouteFromRow(inserted.data) };
}

/**
 * Replace one route for the signed-in rider.
 * No row and no error is `ROUTE_NOT_FOUND`. Unique violation `23505` is
 * `DUPLICATE_NAME`. Any other database error is `STORAGE_UNAVAILABLE`.
 */
export async function updateSavedRoute(
  client: SupabaseClient,
  id: string,
  request: SavedRouteRequest,
): Promise<UpdateSavedRouteResult> {
  const updated = await fromSavedRoutes(client).update(rowFromRequest(request)).eq("id", id).select("*");
  const { data, error } = updated;
  if (error !== null) {
    const code: UpdateSavedRouteCode =
      error.code === POSTGRES_UNIQUE_VIOLATION ? "DUPLICATE_NAME" : "STORAGE_UNAVAILABLE";
    return { ok: false, code };
  }
  if (data.length === 0) {
    return { ok: false, code: "ROUTE_NOT_FOUND" };
  }
  return { ok: true, route: savedRouteFromRow(data[0]) };
}

/**
 * Delete one route for the signed-in rider.
 * No deleted id and no error is `ROUTE_NOT_FOUND`. Any database error is
 * `STORAGE_UNAVAILABLE`.
 */
export async function deleteSavedRoute(client: SupabaseClient, id: string): Promise<DeleteSavedRouteResult> {
  const deleted = await fromSavedRoutes(client).delete().eq("id", id).select("id");
  const { data, error } = deleted;
  if (error !== null) {
    return { ok: false, code: "STORAGE_UNAVAILABLE" };
  }
  if (data.length === 0) {
    return { ok: false, code: "ROUTE_NOT_FOUND" };
  }
  return { ok: true };
}
