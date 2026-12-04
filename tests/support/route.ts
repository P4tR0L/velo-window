/**
 * Calls the real `POST /api/ride-windows/search` handler in Node with a JSON `Request`, a stub signed-in
 * user and an optional model API key. The key is set with `vi.stubEnv`, which the handler reads through
 * `astro:env/server`; callers restore it with `vi.unstubAllEnvs()` in `afterEach`. A case that expects a
 * model call must assert `router.modelCalls.length`, so a key that never reached the handler fails loudly.
 */
import { vi } from "vitest";

import { POST } from "@/pages/api/ride-windows/search";

/**
 * The request every route-level suite sends: Thursday (ISO weekday 4) 14:00-16:00, limit 25 km/h, minimum 10 °C,
 * on a due-north leg of about 5.6 km from the equator (the same route as the service-level suites).
 */
export const THURSDAY_REQUEST = {
  isoWeekday: 4,
  startHour: 14,
  endHour: 16,
  maxWindKmh: 25,
  minTempC: 10,
  route: {
    start: { latitude: 0, longitude: 0 },
    turnaround: { latitude: 0.05, longitude: 0 },
  },
} as const;

export interface RouteResult {
  response: Response;
  /** The raw response text, for substring checks such as the absence of a `"verdict":` key. */
  text: string;
  /** The text parsed as JSON, or `undefined` when it is not JSON. */
  body: unknown;
}

export interface PostSearchOptions {
  /** `null` or omitted leaves the key empty; a string is set as `OPENROUTER_API_KEY`. */
  apiKey?: string | null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export async function postSearch(requestBody: unknown, options: PostSearchOptions = {}): Promise<RouteResult> {
  vi.stubEnv("OPENROUTER_API_KEY", options.apiKey ?? "");

  const request = new Request("http://localhost/api/ride-windows/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(requestBody),
  });
  const context = { request, locals: { user: { id: "test-user" } } } as unknown as Parameters<typeof POST>[0];

  const response = await POST(context);
  const text = await response.text();
  return { response, text, body: parseJson(text) };
}
