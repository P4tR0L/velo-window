import type { APIRoute } from "astro";
import { savedRouteRequestSchema } from "@/lib/schemas/saved-route-request";
import {
  DUPLICATE_NAME_MESSAGE,
  errorResponse,
  INVALID_REQUEST_MESSAGE,
  json,
  LIMIT_REACHED_MESSAGE,
  STORAGE_UNAVAILABLE_MESSAGE,
  UNAUTHENTICATED_MESSAGE,
} from "@/lib/services/saved-routes-http";
import { createSavedRoute, listSavedRoutes } from "@/lib/services/saved-routes";
import { createClient } from "@/lib/supabase";
import type { SavedRouteResponse, SavedRoutesResponse } from "@/types";

export const prerender = false;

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
