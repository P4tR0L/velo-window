/**
 * Row mapping and limits for saved routes.
 *
 * Pure module: relative `.ts` imports only, so the check script can load it
 * under `node --experimental-strip-types`.
 */
import type { RideCriteria, SavedRoute } from "../../types.ts";
import type { SavedRouteRequest } from "../schemas/saved-route-request.ts";

/** Maximum saved routes per rider. */
export const MAX_SAVED_ROUTES = 20;

/** Trimmed name length, matching the save schema and the table check. */
export const MAX_NAME_LENGTH = 60;

/** Notes length, matching the save schema and the table check. */
export const MAX_NOTES_LENGTH = 500;

/** Columns written by `rowFromRequest`. `id`, `user_id` and `created_at` are database defaults. */
export interface SavedRouteInsert {
  name: string;
  notes: string | null;
  start_latitude: number;
  start_longitude: number;
  turnaround_latitude: number;
  turnaround_longitude: number;
  iso_weekday: number | null;
  start_hour: number | null;
  end_hour: number | null;
  max_wind_kmh: number | null;
  min_temp_c: number | null;
}

/** One `public.saved_routes` row. `created_at` may arrive as an ISO string or a Date. */
export interface SavedRouteRow extends SavedRouteInsert {
  id: string;
  user_id: string;
  created_at: string | Date;
}

function criteriaFromRow(row: SavedRouteRow): RideCriteria | null {
  const {
    iso_weekday: isoWeekday,
    start_hour: startHour,
    end_hour: endHour,
    max_wind_kmh: maxWindKmh,
    min_temp_c: minTempC,
  } = row;
  if (isoWeekday === null || startHour === null || endHour === null || maxWindKmh === null || minTempC === null) {
    return null;
  }
  return { isoWeekday, startHour, endHour, maxWindKmh, minTempC };
}

function createdAtFromRow(createdAt: SavedRouteRow["created_at"]): string {
  return createdAt instanceof Date ? createdAt.toISOString() : createdAt;
}

/** Map a `saved_routes` row to the API DTO. Criteria are null when those columns are null. */
export function savedRouteFromRow(row: SavedRouteRow): SavedRoute {
  return {
    id: row.id,
    name: row.name,
    notes: row.notes,
    route: {
      start: { latitude: row.start_latitude, longitude: row.start_longitude },
      turnaround: { latitude: row.turnaround_latitude, longitude: row.turnaround_longitude },
    },
    criteria: criteriaFromRow(row),
    createdAt: createdAtFromRow(row.created_at),
  };
}

/** Insert columns for a parsed save request. Omits `id`, `user_id` and `created_at`. */
export function rowFromRequest(request: SavedRouteRequest): SavedRouteInsert {
  const criteria = request.criteria;
  return {
    name: request.name,
    notes: request.notes ?? null,
    start_latitude: request.route.start.latitude,
    start_longitude: request.route.start.longitude,
    turnaround_latitude: request.route.turnaround.latitude,
    turnaround_longitude: request.route.turnaround.longitude,
    iso_weekday: criteria?.isoWeekday ?? null,
    start_hour: criteria?.startHour ?? null,
    end_hour: criteria?.endHour ?? null,
    max_wind_kmh: criteria?.maxWindKmh ?? null,
    min_temp_c: criteria?.minTempC ?? null,
  };
}

/** True when the rider already has the maximum number of saved routes. */
export function isAtRouteLimit(count: number): boolean {
  return count >= MAX_SAVED_ROUTES;
}

/** Trimmed, lower-cased name. Matches the unique index on `lower(name)`. */
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}
