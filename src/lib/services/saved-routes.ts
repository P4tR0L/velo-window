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
