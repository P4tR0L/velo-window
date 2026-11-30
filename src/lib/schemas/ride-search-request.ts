import { z } from "zod";
import {
  END_HOUR_MESSAGE,
  endHourFollowsStart,
  endHourSchema,
  isoWeekdaySchema,
  maxWindKmhSchema,
  minTempCSchema,
  ROUTE_DISTANCE_MESSAGE,
  routeDistanceAllowed,
  routeValueSchema,
  startHourSchema,
} from "./ride-fields.ts";

/**
 * Body of the ride window search request.
 *
 * The distance refine stays on the request, after the hour check, so failures
 * still report the same paths in the same order as before the fields were extracted.
 */
export const rideSearchRequestSchema = z
  .object({
    isoWeekday: isoWeekdaySchema,
    startHour: startHourSchema,
    endHour: endHourSchema,
    maxWindKmh: maxWindKmhSchema,
    minTempC: minTempCSchema,
    route: routeValueSchema,
  })
  .refine((request) => endHourFollowsStart(request), {
    message: END_HOUR_MESSAGE,
    path: ["endHour"],
  })
  .refine((request) => routeDistanceAllowed(request.route), {
    message: ROUTE_DISTANCE_MESSAGE,
    path: ["route"],
  });

export type RideSearchRequest = z.infer<typeof rideSearchRequestSchema>;
