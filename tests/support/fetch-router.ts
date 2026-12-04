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
  /** The `init.signal` the caller passed, or `null` when it passed none. */
  signal: AbortSignal | null;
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

/**
 * A handler for a provider that never answers: rejects with an `AbortError` when the caller's signal
 * aborts, as a real `fetch` does. A call without a signal rejects at once with a plain error, so a
 * production change that stops passing the signal fails the test instead of hanging the suite.
 */
export function hangUntilAborted(call: RecordedCall): Promise<Response> {
  const { signal } = call;
  if (signal === null) return Promise.reject(new Error("The call carried no abort signal."));
  return new Promise<Response>((_resolve, reject) => {
    const abort = (): void => {
      reject(new DOMException("The operation was aborted.", "AbortError"));
    };
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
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
      signal: init?.signal ?? null,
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
