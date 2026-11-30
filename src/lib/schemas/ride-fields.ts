/**
 * Shared route and criteria fields for search and save.
 *
 * Relative `.ts` imports only, so check scripts can load this file under
 * `node --experimental-strip-types`.
 */
import { z } from "zod";
import { MIN_TEMP_OPTIONS_C, WIND_LIMIT_OPTIONS_KMH } from "../ride-criteria.ts";
import { distanceKm, isLegLengthAllowed, MAX_LEG_KM, MIN_LEG_KM } from "../route/geometry.ts";

function isOneOf(options: readonly number[]) {
  return (value: number) => options.includes(value);
}

/** A geographic point. Latitude ±90, longitude ±180. */
export const pointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

/** Start and turnaround before the one-way distance check. */
export const routeValueSchema = z.object({
  start: pointSchema,
  turnaround: pointSchema,
});

export function routeDistanceAllowed(route: z.infer<typeof routeValueSchema>): boolean {
  return isLegLengthAllowed(distanceKm(route.start, route.turnaround));
}

/** Same sentence the search request has always returned for an out-of-range leg. */
export const ROUTE_DISTANCE_MESSAGE = `The one-way distance must be between ${MIN_LEG_KM} and ${MAX_LEG_KM} km.`;

/**
 * Start and turnaround, bounded to the allowed one-way distance.
 * The issue is attached to this value, so a parent key `route` is the error path.
 */
export const routeSchema = routeValueSchema.refine((route) => routeDistanceAllowed(route), {
  message: ROUTE_DISTANCE_MESSAGE,
});

export const isoWeekdaySchema = z.number().int().min(1).max(7);
export const startHourSchema = z.number().int().min(0).max(23);
export const endHourSchema = z.number().int().min(1).max(24);
export const maxWindKmhSchema = z.number().refine(isOneOf(WIND_LIMIT_OPTIONS_KMH), {
  message: "Unsupported wind limit.",
});
export const minTempCSchema = z.number().refine(isOneOf(MIN_TEMP_OPTIONS_C), {
  message: "Unsupported minimum temperature.",
});

export const END_HOUR_MESSAGE = "endHour must be greater than startHour.";

export function endHourFollowsStart(value: { startHour: number; endHour: number }): boolean {
  return value.endHour > value.startHour;
}

/** Complete ride criteria. A partial object fails, and `endHour` must follow `startHour`. */
export const criteriaSchema = z
  .object({
    isoWeekday: isoWeekdaySchema,
    startHour: startHourSchema,
    endHour: endHourSchema,
    maxWindKmh: maxWindKmhSchema,
    minTempC: minTempCSchema,
  })
  .refine((criteria) => endHourFollowsStart(criteria), {
    message: END_HOUR_MESSAGE,
    path: ["endHour"],
  });
