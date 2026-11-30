import type { APIRoute } from "astro";
import { savedRouteRequestSchema } from "@/lib/schemas/saved-route-request";
import { createSavedRoute, listSavedRoutes } from "@/lib/services/saved-routes";
import { createClient } from "@/lib/supabase";
import type { SavedRouteErrorBody, SavedRouteErrorCode, SavedRouteResponse, SavedRoutesResponse } from "@/types";

export const prerender = false;

const UNAUTHENTICATED_MESSAGE = "Sign in to save routes.";
const STORAGE_UNAVAILABLE_MESSAGE = "Saved routes are unavailable right now. Try again in a moment.";
const INVALID_REQUEST_MESSAGE = "The name and the route need checking.";
const DUPLICATE_NAME_MESSAGE = "You already have a route with this name.";
const LIMIT_REACHED_MESSAGE = "You've reached the limit of 20 saved routes.";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function errorResponse(status: number, code: SavedRouteErrorCode, message: string): Response {
  const body: SavedRouteErrorBody = { error: { code, message } };
  return json(body, status);
}

export const GET: APIRoute = async ({ request, locals, cookies }) => {
  if (!locals.user) {
    return errorResponse(401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE);
  }

  const supabase = createClient(request.headers, cookies);
  if (!supabase) {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }

  try {
    const routes = await listSavedRoutes(supabase);
    const body: SavedRoutesResponse = { routes };
    return json(body, 200);
  } catch {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }
};

export const POST: APIRoute = async ({ request, locals, cookies }) => {
  if (!locals.user) {
    return errorResponse(401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE);
  }

  const supabase = createClient(request.headers, cookies);
  if (!supabase) {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", INVALID_REQUEST_MESSAGE);
  }

  const parsed = savedRouteRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return errorResponse(400, "INVALID_REQUEST", INVALID_REQUEST_MESSAGE);
  }

  try {
    const result = await createSavedRoute(supabase, parsed.data);
    if (!result.ok) {
      switch (result.code) {
        case "LIMIT_REACHED":
          return errorResponse(409, "LIMIT_REACHED", LIMIT_REACHED_MESSAGE);
        case "DUPLICATE_NAME":
          return errorResponse(409, "DUPLICATE_NAME", DUPLICATE_NAME_MESSAGE);
        case "STORAGE_UNAVAILABLE":
          return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
      }
    }
    const body: SavedRouteResponse = { route: result.route };
    return json(body, 201);
  } catch {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }
};
