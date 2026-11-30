import type { APIRoute } from "astro";
import { savedRouteIdSchema } from "@/lib/schemas/saved-route-id";
import { savedRouteRequestSchema } from "@/lib/schemas/saved-route-request";
import {
  DUPLICATE_NAME_MESSAGE,
  errorResponse,
  INVALID_REQUEST_MESSAGE,
  json,
  ROUTE_NOT_FOUND_MESSAGE,
  STORAGE_UNAVAILABLE_MESSAGE,
  UNAUTHENTICATED_MESSAGE,
} from "@/lib/services/saved-routes-http";
import { deleteSavedRoute, updateSavedRoute } from "@/lib/services/saved-routes";
import { createClient } from "@/lib/supabase";
import type { SavedRouteResponse } from "@/types";

export const prerender = false;

export const PUT: APIRoute = async ({ request, locals, cookies, params }) => {
  if (!locals.user) {
    return errorResponse(401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE);
  }

  const supabase = createClient(request.headers, cookies);
  if (!supabase) {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }

  const parsedId = savedRouteIdSchema.safeParse(params.id);
  if (!parsedId.success) {
    return errorResponse(400, "INVALID_REQUEST", INVALID_REQUEST_MESSAGE);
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
    const result = await updateSavedRoute(supabase, parsedId.data, parsed.data);
    if (!result.ok) {
      switch (result.code) {
        case "ROUTE_NOT_FOUND":
          return errorResponse(404, "ROUTE_NOT_FOUND", ROUTE_NOT_FOUND_MESSAGE);
        case "DUPLICATE_NAME":
          return errorResponse(409, "DUPLICATE_NAME", DUPLICATE_NAME_MESSAGE);
        case "STORAGE_UNAVAILABLE":
          return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
      }
    }
    const body: SavedRouteResponse = { route: result.route };
    return json(body, 200);
  } catch {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }
};

export const DELETE: APIRoute = async ({ request, locals, cookies, params }) => {
  if (!locals.user) {
    return errorResponse(401, "UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE);
  }

  const supabase = createClient(request.headers, cookies);
  if (!supabase) {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }

  const parsedId = savedRouteIdSchema.safeParse(params.id);
  if (!parsedId.success) {
    return errorResponse(400, "INVALID_REQUEST", INVALID_REQUEST_MESSAGE);
  }

  try {
    const result = await deleteSavedRoute(supabase, parsedId.data);
    if (!result.ok) {
      switch (result.code) {
        case "ROUTE_NOT_FOUND":
          return errorResponse(404, "ROUTE_NOT_FOUND", ROUTE_NOT_FOUND_MESSAGE);
        case "STORAGE_UNAVAILABLE":
          return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
      }
    }
    return new Response(null, {
      status: 204,
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return errorResponse(503, "STORAGE_UNAVAILABLE", STORAGE_UNAVAILABLE_MESSAGE);
  }
};
