/**
 * Great-circle distance and initial bearing between two points.
 *
 * No runtime imports, so the request schema and the check scripts can load this file
 * under `node --experimental-strip-types`.
 */

/** A geographic point. Latitude and longitude are decimal degrees. */
export interface RoutePoint {
  latitude: number;
  longitude: number;
}

/** Minimum one-way leg, kilometres, inclusive. */
export const MIN_LEG_KM = 1;

/** Maximum one-way leg, kilometres, inclusive. */
export const MAX_LEG_KM = 100;

/** Mean Earth radius, kilometres. */
const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Wrap any angle in degrees into [0, 360). */
function wrapDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/**
 * Great-circle distance in kilometres. Not rounded; callers round for display.
 */
export function distanceKm(a: RoutePoint, b: RoutePoint): number {
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const dLat = lat2 - lat1;
  const dLon = toRadians(b.longitude - a.longitude);
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);
  const h = sinHalfLat * sinHalfLat + Math.cos(lat1) * Math.cos(lat2) * sinHalfLon * sinHalfLon;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Initial great-circle bearing from `a` to `b`, degrees clockwise from north in [0, 360).
 * Due north is 0, east 90, south 180, west 270.
 */
export function initialBearingDeg(a: RoutePoint, b: RoutePoint): number {
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return wrapDegrees((Math.atan2(y, x) * 180) / Math.PI);
}

/** True when a one-way leg is inside [MIN_LEG_KM, MAX_LEG_KM], inclusive. */
export function isLegLengthAllowed(km: number): boolean {
  return km >= MIN_LEG_KM && km <= MAX_LEG_KM;
}
