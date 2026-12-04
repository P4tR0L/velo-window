/**
 * Replaces global `fetch` and dispatches by the weather and model hosts.
 * Call `restore` after each test (the integration suite does this from `afterEach`).
 */
import { OPENROUTER_CHAT_COMPLETIONS_URL } from "@/lib/recommendation/openrouter";
import { FORECAST_BASE_URL } from "@/lib/weather/open-meteo";

export interface RecordedCall {
  method: string;
  url: string;
  body: string | null;
}

export interface FetchRouter {
  weatherCalls: RecordedCall[];
  modelCalls: RecordedCall[];
  restore: () => void;
}

const WEATHER_HOST = new URL(FORECAST_BASE_URL).host;
const MODEL_HOST = new URL(OPENROUTER_CHAT_COMPLETIONS_URL).host;

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function requestUrl(input: RequestInfo | URL): URL {
  if (typeof input === "string") return new URL(input);
  if (input instanceof URL) return input;
  return new URL(input.url);
}

function requestMethod(input: RequestInfo | URL, init: RequestInit | undefined): string {
  if (init?.method !== undefined && init.method !== "") return init.method;
  if (typeof input !== "string" && !(input instanceof URL)) return input.method;
  return "GET";
}

function requestBody(init: RequestInit | undefined): string | null {
  return typeof init?.body === "string" ? init.body : null;
}

export function installFetchRouter(handlers: {
  weather: (call: RecordedCall) => Response | Promise<Response>;
  model: (call: RecordedCall) => Response | Promise<Response>;
}): FetchRouter {
  const weatherCalls: RecordedCall[] = [];
  const modelCalls: RecordedCall[] = [];
  const original = globalThis.fetch;
  let restored = false;

  const stub: typeof fetch = (input, init) => {
    const url = requestUrl(input);
    const call: RecordedCall = {
      method: requestMethod(input, init),
      url: url.toString(),
      body: requestBody(init),
    };
    if (url.host === WEATHER_HOST) {
      weatherCalls.push(call);
      return Promise.resolve(handlers.weather(call));
    }
    if (url.host === MODEL_HOST) {
      modelCalls.push(call);
      return Promise.resolve(handlers.model(call));
    }
    return Promise.reject(new Error(`Unexpected fetch host ${url.host}`));
  };

  globalThis.fetch = stub;

  return {
    weatherCalls,
    modelCalls,
    restore() {
      if (restored) return;
      restored = true;
      globalThis.fetch = original;
    },
  };
}
