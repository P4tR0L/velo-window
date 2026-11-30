/**
 * Shared "both points placed, one-way distance within bounds" check.
 *
 * Relative `.ts` imports only, so a check script can load this file under
 * `node --experimental-strip-types`. Find and Save both call `routeProblem`
 * so the two messages cannot diverge.
 */
import { distanceKm, isLegLengthAllowed, MAX_LEG_KM, MIN_LEG_KM, type RoutePoint } from "./geometry.ts";

const MISSING_POINTS_MESSAGE = "Place a start and a turnaround point on the map.";

export function routeProblem(route: { start: RoutePoint | null; turnaround: RoutePoint | null }): string | null {
  if (!route.start || !route.turnaround) return MISSING_POINTS_MESSAGE;
  if (!isLegLengthAllowed(distanceKm(route.start, route.turnaround))) {
    return `The one-way distance must be between ${MIN_LEG_KM} and ${MAX_LEG_KM} km.`;
  }
  return null;
}
