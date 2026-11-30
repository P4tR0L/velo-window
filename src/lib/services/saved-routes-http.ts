/**
 * HTTP responses for the saved-route API.
 *
 * Shared by the collection route and the route-by-id route. Messages stay
 * generic and never echo the request.
 */
import type { SavedRouteErrorBody, SavedRouteErrorCode } from "../../types.ts";

export const UNAUTHENTICATED_MESSAGE = "Sign in to save routes.";
export const STORAGE_UNAVAILABLE_MESSAGE = "Saved routes are unavailable right now. Try again in a moment.";
export const INVALID_REQUEST_MESSAGE = "The name and the route need checking.";
export const DUPLICATE_NAME_MESSAGE = "You already have a route with this name.";
export const LIMIT_REACHED_MESSAGE = "You've reached the limit of 20 saved routes.";
export const ROUTE_NOT_FOUND_MESSAGE = "This route no longer exists.";

export function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export function errorResponse(status: number, code: SavedRouteErrorCode, message: string): Response {
  const body: SavedRouteErrorBody = { error: { code, message } };
  return json(body, status);
}
