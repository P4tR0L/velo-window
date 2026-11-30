import { z } from "zod";
import { MIN_TEMP_OPTIONS_C, WIND_LIMIT_OPTIONS_KMH } from "../ride-criteria.ts";
import { distanceKm, isLegLengthAllowed } from "../route/geometry.ts";

function isOneOf(options: readonly number[]) {
  return (value: number) => options.includes(value);
}

const pointSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

/** Body of the ride window search request. */
export const rideSearchRequestSchema = z
  .object({
    isoWeekday: z.number().int().min(1).max(7),
    startHour: z.number().int().min(0).max(23),
    endHour: z.number().int().min(1).max(24),
    maxWindKmh: z.number().refine(isOneOf(WIND_LIMIT_OPTIONS_KMH), { message: "Unsupported wind limit." }),
    minTempC: z.number().refine(isOneOf(MIN_TEMP_OPTIONS_C), { message: "Unsupported minimum temperature." }),
    route: z.object({
      start: pointSchema,
      turnaround: pointSchema,
    }),
  })
  .refine((request) => request.endHour > request.startHour, {
    message: "endHour must be greater than startHour.",
    path: ["endHour"],
  })
  .refine((request) => isLegLengthAllowed(distanceKm(request.route.start, request.route.turnaround)), {
    message: "The one-way distance must be between 1 and 100 km.",
    path: ["route"],
  });

export type RideSearchRequest = z.infer<typeof rideSearchRequestSchema>;
