/**
 * Provider failures through the real POST /api/ride-windows/search handler. Every weather failure is a
 * 502 with the typed code WEATHER_UNAVAILABLE, no `windows` key, exactly one weather call (no retry) and
 * no model call. Every AI failure is a deliberate 200: the window is listed, `recommendation` is null,
 * the status is typed and no verdict appears anywhere in the response text. The model is called once in
 * each AI case, which proves the API key reached the handler. Only global fetch is stubbed, the key is
 * set with vi.stubEnv and only Date is faked. Expectations are literals from the scenario and the PRD,
 * never imported production constants, and no case asserts a message string.
 *
 * Model statuses: the recommendation client has two typed failures, `unavailable` and `invalid-output`.
 * A non-2xx answer, a body that cannot be read as JSON (truncated) and a rejected fetch all throw
 * `unavailable` (openrouter.ts, the try around fetch and response.json), so those are the literals here.
 * The shapes that yield `invalid-output` (content that is not JSON, wrong count, duplicate index) are
 * pinned at service level in ai-boundary.test.ts and are not repeated.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import { installFetchRouter, jsonResponse, type FetchRouter, type RecordedCall } from "../support/fetch-router";
import { buildHourlyForecast, type HourlyForecastBody } from "../support/forecast";
import { chatCompletionWithContent, recommendationContent, recommendationEntry } from "../support/model-stub";
import { postSearch, THURSDAY_REQUEST, type RouteResult } from "../support/route";

const WEDNESDAY = "2026-11-18";
const WEDNESDAY_1400_UTC = new Date("2026-11-18T14:00:00.000Z");

const API_KEY = "test-key";

interface Case {
  name: string;
  run: () => Promise<void>;
}

type Handler = (call: RecordedCall) => Response | Promise<Response>;

let active: FetchRouter | undefined;

beforeEach(() => {
  // Date only: the forecast must cover now, and AbortSignal.timeout stays on the real clock.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(WEDNESDAY_1400_UTC);
});

afterEach(() => {
  active?.restore();
  active = undefined;
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function validForecast(): HourlyForecastBody {
  return buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY });
}

/** A schema-valid model answer: one `go` entry for window 0. */
function goBody(): unknown {
  return chatCompletionWithContent(recommendationContent([recommendationEntry(0)]));
}

function jsonText(text: string, status = 200): Response {
  return new Response(text, { status, headers: { "content-type": "application/json" } });
}

/** Install the router, call the route with a key and return the result beside the router. */
async function callRoute(handlers: {
  weather: Handler;
  model: Handler;
}): Promise<{ result: RouteResult; router: FetchRouter }> {
  active?.restore();
  const router = installFetchRouter(handlers);
  active = router;
  const result = await postSearch(THURSDAY_REQUEST, { apiKey: API_KEY });
  return { result, router };
}

/** 502, the typed code, no window, one weather call and no model call. The model would answer `go` if asked. */
async function assertWeatherFailure(weather: Handler): Promise<void> {
  const { result, router } = await callRoute({ weather, model: () => jsonResponse(goBody()) });
  assert.equal(result.response.status, 502);
  assert.ok(isRecord(result.body), "the 502 body is a JSON object");
  assert.ok(isRecord(result.body.error), "the 502 body has an error object");
  assert.equal(result.body.error.code, "WEATHER_UNAVAILABLE");
  assert.equal("windows" in result.body, false);
  assert.equal(result.text.includes('"verdict":'), false);
  assert.equal(router.weatherCalls.length, 1);
  assert.equal(router.modelCalls.length, 0);
}

/** 200, the window listed with a null recommendation, a typed status, one model call and no verdict. */
async function assertAiFailure(model: Handler): Promise<void> {
  const { result, router } = await callRoute({ weather: () => jsonResponse(validForecast()), model });
  assert.equal(result.response.status, 200);
  assert.ok(isRecord(result.body), "the 200 body is a JSON object");
  assert.equal(result.body.recommendationStatus, "unavailable");
  assert.ok(Array.isArray(result.body.windows), "the 200 body lists windows");
  assert.equal(result.body.windows.length, 1);
  for (const window of result.body.windows) {
    assert.ok(isRecord(window));
    assert.equal(window.date, "2026-11-19");
    assert.equal(window.startHour, 14);
    assert.equal(window.endHour, 16);
    assert.equal(window.recommendation, null);
  }
  assert.equal(result.text.includes('"verdict":'), false);
  assert.equal(router.weatherCalls.length, 1);
  assert.equal(router.modelCalls.length, 1);
}

/** The provider answers 200 with six empty series. */
function emptyForecast(): HourlyForecastBody {
  return {
    timezone: "UTC",
    hourly: {
      time: [],
      temperature_2m: [],
      wind_speed_10m: [],
      wind_gusts_10m: [],
      weather_code: [],
      precipitation_probability: [],
      wind_direction_10m: [],
    },
  };
}

/** A valid chat completion cut in the middle of the content string, as a dropped connection would leave it. */
function truncatedCompletion(): string {
  const full = JSON.stringify(goBody());
  return full.slice(0, Math.floor(full.length / 2));
}

const weatherCases: Case[] = [
  {
    // The provider is down: HTTP 500. The body is a complete, valid forecast (a stale cache behind a gateway),
    // so only the status can make this a failure; a body the schema rejects would hide a dropped status check.
    name: "weather HTTP 500 is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => assertWeatherFailure(() => jsonResponse(validForecast(), 500)),
  },
  {
    // The provider rate-limits the app: HTTP 429, again with a valid forecast body so only the status matters.
    name: "weather HTTP 429 is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => assertWeatherFailure(() => jsonResponse(validForecast(), 429)),
  },
  {
    // A proxy answers 200 with an HTML error page.
    name: "weather 200 with a non-JSON body is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () =>
      assertWeatherFailure(
        () => new Response("<html>Bad gateway</html>", { status: 200, headers: { "content-type": "text/html" } }),
      ),
  },
  {
    // Open-Meteo's own error shape, delivered with a 200 status.
    name: "weather 200 with { error: true, reason } is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => assertWeatherFailure(() => jsonResponse({ error: true, reason: "Cannot initialize WeatherVariable" })),
  },
  {
    // The hourly series do not line up: one temperature is missing.
    name: "weather 200 with series of different lengths is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => {
      const forecast = validForecast();
      const mismatched: HourlyForecastBody = {
        timezone: forecast.timezone,
        hourly: { ...forecast.hourly, temperature_2m: forecast.hourly.temperature_2m.slice(0, -1) },
      };
      return assertWeatherFailure(() => jsonResponse(mismatched));
    },
  },
  {
    // The provider omits the whole hourly block.
    name: "weather 200 without hourly is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => assertWeatherFailure(() => jsonResponse({ timezone: "UTC" })),
  },
  {
    // The provider names a time zone the runtime cannot resolve.
    name: "weather 200 with an unknown time zone is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => assertWeatherFailure(() => jsonResponse({ ...validForecast(), timezone: "Not/AZone" })),
  },
  {
    // Six empty series: nothing covers now, so the forecast is out of date.
    name: "weather 200 with empty hourly arrays is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => assertWeatherFailure(() => jsonResponse(emptyForecast())),
  },
  {
    // The network fails before any answer.
    name: "weather fetch rejecting is a 502 WEATHER_UNAVAILABLE with no windows and no model call",
    run: () => assertWeatherFailure(() => Promise.reject(new TypeError("fetch failed"))),
  },
];

const aiCases: Case[] = [
  {
    // The model host is down: HTTP 500.
    name: "model HTTP 500 is a 200 with the window listed, a null recommendation and status unavailable",
    run: () => assertAiFailure(() => jsonResponse(goBody(), 500)),
  },
  {
    // The model host rate-limits the key: HTTP 429 with a JSON body.
    name: "model HTTP 429 is a 200 with the window listed, a null recommendation and status unavailable",
    run: () => assertAiFailure(() => jsonResponse({ error: { message: "rate limited" } }, 429)),
  },
  {
    // The connection drops mid-body: status 200 with half of a chat completion.
    name: "model truncated body is a 200 with the window listed, a null recommendation and status unavailable",
    run: () => assertAiFailure(() => jsonText(truncatedCompletion())),
  },
  {
    // The network fails before any answer.
    name: "model fetch rejecting is a 200 with the window listed, a null recommendation and status unavailable",
    run: () => assertAiFailure(() => Promise.reject(new TypeError("fetch failed"))),
  },
];

const cases: Case[] = [
  {
    // Control: a valid forecast and a valid `go` answer give a 200 with one `go` window, so the failures cannot pass vacuously.
    name: "control: a valid forecast and a valid go answer give a 200 with one go window",
    run: async () => {
      const { result, router } = await callRoute({
        weather: () => jsonResponse(validForecast()),
        model: () => jsonResponse(goBody()),
      });
      assert.equal(result.response.status, 200);
      assert.ok(isRecord(result.body));
      assert.equal(result.body.recommendationStatus, "ok");
      assert.ok(Array.isArray(result.body.windows));
      assert.equal(result.body.windows.length, 1);
      const window: unknown = result.body.windows[0];
      assert.ok(isRecord(window));
      assert.equal(window.startHour, 14);
      assert.equal(window.endHour, 16);
      assert.ok(isRecord(window.recommendation));
      assert.equal(window.recommendation.verdict, "go");
      assert.equal(router.weatherCalls.length, 1);
      assert.equal(router.modelCalls.length, 1);
    },
  },
  ...weatherCases,
  ...aiCases,
];

describe("provider failures through POST /api/ride-windows/search", () => {
  for (const { name, run } of cases) {
    it(name, run);
  }
});
