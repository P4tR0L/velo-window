/**
 * AI boundary through searchRideWindows. Malformed, unusable or failing model answers leave
 * every window with recommendation null and a typed status. An over-optimistic model verdict
 * becomes the server cap. Only global fetch is stubbed. Verdict expectations are literals.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import { addDays } from "@/lib/weather/match-windows";
import { toLocalDateTime } from "@/lib/weather/local-time";
import type { RideSearchRequest } from "@/lib/schemas/ride-search-request";
import { searchRideWindows } from "@/lib/services/ride-window-search";
import type { RideWindowSearchResponse } from "@/types";
import { installFetchRouter, jsonResponse, type FetchRouter, type RecordedCall } from "../support/fetch-router";
import {
  buildHourlyForecast,
  forecastHourKey,
  type ForecastHourOverride,
  type HourlyForecastBody,
} from "../support/forecast";
import {
  chatCompletionMissingContent,
  chatCompletionProviderError,
  chatCompletionWithContent,
  recommendationContent,
  recommendationEntry,
  type ChatCompletionBody,
} from "../support/model-stub";

/** Wednesday before the Thursday the unit tests use (2026-11-19). ISO weekday 4 is Thursday. */
const WEDNESDAY = "2026-11-18";
const THURSDAY = "2026-11-19";
const WEDNESDAY_1400_UTC = new Date("2026-11-18T14:00:00.000Z");

/**
 * Due north from the equator, about 5.6 km. The outbound bearing is exactly 0°, so wind from 0°
 * is a headwind whose cosine is 1.
 */
const ROUTE = {
  start: { latitude: 0, longitude: 0 },
  turnaround: { latitude: 0.05, longitude: 0 },
};

const API_KEY = "test-key";

/** Independent oracle: the same literal limits as scripts/check-window-matching.ts, not the rule constants. */
const HAZARD_CODES: ReadonlySet<number> = new Set([95, 96, 99, 56, 57, 66, 67]);

interface RawHour {
  tempC: number;
  gustKmh: number;
  weatherCode: number;
}

interface Case {
  name: string;
  run: () => Promise<void>;
}

interface ModelReply {
  status?: number;
  body?: unknown;
  reject?: boolean;
}

let active: FetchRouter | undefined;

beforeEach(() => {
  // Date only: AbortSignal.timeout stays on the real clock, and the weather stub returns immediately.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(WEDNESDAY_1400_UTC);
});

afterEach(() => {
  active?.restore();
  active = undefined;
  vi.useRealTimers();
});

function baseRequest(overrides: Partial<RideSearchRequest> = {}): RideSearchRequest {
  return {
    isoWeekday: 4,
    startHour: 14,
    endHour: 16,
    maxWindKmh: 25,
    minTempC: 10,
    route: ROUTE,
    ...overrides,
  };
}

function forecastAt(hours: readonly number[], override: ForecastHourOverride): HourlyForecastBody {
  const overrides: Record<string, ForecastHourOverride> = {};
  for (const hour of hours) overrides[forecastHourKey(THURSDAY, hour)] = override;
  return buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY, overrides });
}

/** One Thursday 14:00-16:00 window. Wind from the north, so the headwind is the full speed. */
function headOnWindow(override: ForecastHourOverride = {}): HourlyForecastBody {
  return forecastAt([14, 15, 16], { windDirectionDeg: 0, ...override });
}

function goBody(summary?: string): ChatCompletionBody {
  return chatCompletionWithContent(
    recommendationContent([recommendationEntry(0, summary === undefined ? {} : { summary, verdict: "go" })]),
  );
}

/**
 * 9000 ms total budget, and the model step needs 2000 ms. 7001 ms elapsed leaves 1999 ms,
 * so the model call is skipped. The hour stays 14:00, so the current-hour sample still matches.
 */
function exhaustRecommendationBudget(): void {
  vi.setSystemTime(WEDNESDAY_1400_UTC.getTime() + 7_001);
}

async function searchWith(options: {
  forecast: HourlyForecastBody;
  request?: RideSearchRequest;
  /** `null` omits the recommendation option. A string is passed through, including a blank one. */
  apiKey?: string | null;
  onWeather?: () => void;
  model?: ModelReply;
}): Promise<{ response: RideWindowSearchResponse; router: FetchRouter }> {
  const router = installFetchRouter({
    weather: () => {
      options.onWeather?.();
      return jsonResponse(options.forecast);
    },
    model: () => {
      if (options.model?.reject === true) return Promise.reject(new Error("network down"));
      return jsonResponse(options.model?.body ?? {}, options.model?.status ?? 200);
    },
  });
  active = router;

  const request = options.request ?? baseRequest();
  const response =
    options.apiKey === null
      ? await searchRideWindows(request)
      : await searchRideWindows(request, { recommendation: { apiKey: options.apiKey ?? API_KEY } });
  return { response, router };
}

function indexForecast(forecast: HourlyForecastBody): Map<string, RawHour> {
  const indexed = new Map<string, RawHour>();
  for (let index = 0; index < forecast.hourly.time.length; index++) {
    const seconds = forecast.hourly.time.at(index);
    const tempC = forecast.hourly.temperature_2m.at(index);
    const gustKmh = forecast.hourly.wind_gusts_10m.at(index);
    const weatherCode = forecast.hourly.weather_code.at(index);
    if (seconds === undefined || tempC == null || gustKmh == null || weatherCode == null) continue;
    const local = toLocalDateTime(seconds * 1000, forecast.timezone);
    indexed.set(forecastHourKey(local.date, local.hour), { tempC, gustKmh, weatherCode });
  }
  return indexed;
}

function endKey(date: string, hour: number): string {
  if (hour < 23) return forecastHourKey(date, hour + 1);
  return forecastHourKey(addDays(date, 1), 0);
}

function assertHourSafe(samples: Map<string, RawHour>, date: string, hour: number): void {
  const atStart = samples.get(forecastHourKey(date, hour));
  const atEnd = samples.get(endKey(date, hour));
  assert.ok(atStart, `slot ${date}T${hour} is missing its start sample`);
  assert.ok(atEnd, `slot ${date}T${hour} is missing its end sample`);
  assert.ok(atEnd.gustKmh < 60, `gust ${atEnd.gustKmh} in slot ${hour}`);
  for (const sample of [atStart, atEnd]) {
    assert.ok(sample.tempC < 35, `temp ${sample.tempC} in slot ${hour}`);
    assert.ok(!HAZARD_CODES.has(sample.weatherCode), `code ${sample.weatherCode} in slot ${hour}`);
  }
}

function assertReturnedWindowsSafe(response: RideWindowSearchResponse, forecast: HourlyForecastBody): void {
  const samples = indexForecast(forecast);
  for (const window of response.windows) {
    for (const slot of window.slots) assertHourSafe(samples, slot.date, slot.hour);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function userContent(body: string): string {
  const parsed: unknown = JSON.parse(body);
  if (!isRecord(parsed) || !Array.isArray(parsed.messages)) assert.fail("model request body has no messages");
  let content: string | undefined;
  for (const message of parsed.messages) {
    if (!isRecord(message) || message.role !== "user" || typeof message.content !== "string") continue;
    content = message.content;
  }
  if (content === undefined) assert.fail("model request has no user message");
  return content;
}

function assertPromptWindowsSafe(body: string, forecast: HourlyForecastBody, date: string, windowCount: number): void {
  const user = userContent(body);
  const windows = [...user.matchAll(/Window \d+: (\d{2}):00-(\d{2}):00/g)];
  assert.equal(windows.length, windowCount, "model prompt window count");
  const samples = indexForecast(forecast);
  for (const match of windows) {
    const startHour = Number(match[1]);
    const endHour = Number(match[2]);
    assert.ok(Number.isInteger(startHour), "prompt window start hour");
    assert.ok(Number.isInteger(endHour), "prompt window end hour");
    for (let hour = startHour; hour < endHour; hour++) assertHourSafe(samples, date, hour);
  }
}

function assertCalls(
  router: FetchRouter,
  modelCalls: number,
  forecast: HourlyForecastBody,
  response: RideWindowSearchResponse,
): void {
  assert.equal(router.weatherCalls.length, 1);
  const weatherCall = router.weatherCalls[0];
  assert.ok(weatherCall);
  assert.equal(weatherCall.method, "GET");
  assert.equal(router.modelCalls.length, modelCalls);
  if (response.windows.length > 0) assertReturnedWindowsSafe(response, forecast);
  if (modelCalls === 0) return;
  for (const call of router.modelCalls) assertModelCallSafe(call, forecast, response);
}

function assertModelCallSafe(
  call: RecordedCall,
  forecast: HourlyForecastBody,
  response: RideWindowSearchResponse,
): void {
  assert.equal(call.method, "POST");
  assert.equal(typeof call.body, "string");
  if (typeof call.body !== "string") return;
  assertPromptWindowsSafe(call.body, forecast, response.targetDate, response.windows.length);
}

function assertNoVerdictKey(response: RideWindowSearchResponse): void {
  assert.equal(JSON.stringify(response).includes('"verdict":'), false);
}

function assertWindowListed(response: RideWindowSearchResponse, ranges: readonly (readonly [number, number])[]): void {
  assert.equal(response.targetDate, THURSDAY);
  assert.equal(response.windows.length, ranges.length);
  ranges.forEach(([startHour, endHour], index) => {
    const window = response.windows[index];
    assert.ok(window);
    assert.equal(window.date, THURSDAY);
    assert.equal(window.startHour, startHour);
    assert.equal(window.endHour, endHour);
    assert.equal(window.slots.length, endHour - startHour);
  });
}

function assertFailedClosed(
  response: RideWindowSearchResponse,
  status: "invalid-output" | "unavailable",
  ranges: readonly (readonly [number, number])[] = [[14, 16]],
): void {
  assert.equal(response.recommendationStatus, status);
  assertWindowListed(response, ranges);
  for (const window of response.windows) assert.equal(window.recommendation, null);
  assertNoVerdictKey(response);
}

const cases: Case[] = [
  {
    name: "schema-valid model go with a mild headwind stays go",
    run: async () => {
      // Sustained 10 and gust 20, head-on. 10 is under 75% of 25, and gust 20 is not over 25.
      const forecast = headOnWindow();
      const summary = "Mild headwind, comfortable for a steady ride.";
      const { response, router } = await searchWith({ forecast, model: { body: goBody(summary) } });
      assert.equal(response.recommendationStatus, "ok");
      assertWindowListed(response, [[14, 16]]);
      const window = response.windows[0];
      assert.ok(window);
      const recommendation = window.recommendation;
      assert.ok(recommendation);
      assert.equal(recommendation.verdict, "go");
      assert.equal(recommendation.verdictAdjusted, false);
      assert.equal(recommendation.summary, summary);
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "content go! is invalid-output and lists the window with no verdict",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        model: { body: chatCompletionWithContent("go!") },
      });
      assertFailedClosed(response, "invalid-output");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "two entries for one window is invalid-output",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        model: {
          body: chatCompletionWithContent(recommendationContent([recommendationEntry(0), recommendationEntry(1)])),
        },
      });
      assertFailedClosed(response, "invalid-output");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "duplicate windowIndex is invalid-output",
    run: async () => {
      // Hour 16 sustained wind 30 splits 14-18 into two windows, so two entries can share index 0.
      // The gust is 40 so the row stays plausible (gust at or above the sustained wind) and is not dropped.
      const forecast = forecastAt([16], { windKmh: 30, gustKmh: 40 });
      const { response, router } = await searchWith({
        forecast,
        request: baseRequest({ endHour: 18 }),
        model: {
          body: chatCompletionWithContent(recommendationContent([recommendationEntry(0), recommendationEntry(0)])),
        },
      });
      assertFailedClosed(response, "invalid-output", [
        [14, 16],
        [17, 18],
      ]);
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "windowIndex out of range is invalid-output",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        model: { body: chatCompletionWithContent(recommendationContent([recommendationEntry(1)])) },
      });
      assertFailedClosed(response, "invalid-output");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "blank content is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        model: { body: chatCompletionWithContent("   ") },
      });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "missing content is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        model: { body: chatCompletionMissingContent() },
      });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "provider error body is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        model: { body: chatCompletionProviderError(recommendationContent([recommendationEntry(0)])) },
      });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "HTTP 500 is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        model: { status: 500, body: goBody() },
      });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "fetch rejecting on the model host is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({ forecast, model: { reject: true } });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "no API key skips the model and is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({ forecast, apiKey: null });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 0, forecast, response);
    },
  },
  {
    name: "blank API key skips the model and is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({ forecast, apiKey: "   " });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 0, forecast, response);
    },
  },
  {
    name: "budget exhausted skips the model and is unavailable",
    run: async () => {
      const forecast = headOnWindow();
      const { response, router } = await searchWith({
        forecast,
        onWeather: exhaustRecommendationBudget,
        model: { body: goBody() },
      });
      assertFailedClosed(response, "unavailable");
      assertCalls(router, 0, forecast, response);
    },
  },
  {
    name: "model go with a 40 km/h gust headwind is capped to no-go",
    run: async () => {
      // Gust 40 from the north on a northbound leg is a 40 km/h headwind, strictly over the limit 25.
      const forecast = headOnWindow({ gustKmh: 40 });
      const summary = "Great conditions, comfortable ride.";
      const { response, router } = await searchWith({ forecast, model: { body: goBody(summary) } });
      assert.equal(response.recommendationStatus, "ok");
      assertWindowListed(response, [[14, 16]]);
      const window = response.windows[0];
      assert.ok(window);
      for (const slot of window.slots) {
        assert.equal(slot.windKmh, 10);
        assert.equal(slot.gustKmh, 40);
        assert.equal(slot.windDirectionDeg, 0);
      }
      const recommendation = window.recommendation;
      assert.ok(recommendation);
      assert.equal(recommendation.verdict, "no-go");
      assert.equal(recommendation.verdictAdjusted, true);
      assert.equal(recommendation.summary, summary);
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "model go with sustained 20 and gust 24 head-on is capped to caution",
    run: async () => {
      // 20 is 80% of 25, so the cap is caution. Gust 24 is not strictly over 25.
      const forecast = headOnWindow({ windKmh: 20, gustKmh: 24 });
      const { response, router } = await searchWith({ forecast, model: { body: goBody() } });
      assert.equal(response.recommendationStatus, "ok");
      assertWindowListed(response, [[14, 16]]);
      const window = response.windows[0];
      assert.ok(window);
      for (const slot of window.slots) {
        assert.equal(slot.windKmh, 20);
        assert.equal(slot.gustKmh, 24);
        assert.equal(slot.windDirectionDeg, 0);
      }
      const recommendation = window.recommendation;
      assert.ok(recommendation);
      assert.equal(recommendation.verdict, "caution");
      assert.equal(recommendation.verdictAdjusted, true);
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "model text saying ideal keeps the no-go cap",
    run: async () => {
      // Same 40 km/h gust headwind as the no-go case. The summary is not rewritten.
      const forecast = headOnWindow({ gustKmh: 40 });
      const summary = "Great conditions, ideal ride.";
      const { response, router } = await searchWith({ forecast, model: { body: goBody(summary) } });
      assert.equal(response.recommendationStatus, "ok");
      assertWindowListed(response, [[14, 16]]);
      const window = response.windows[0];
      assert.ok(window);
      const recommendation = window.recommendation;
      assert.ok(recommendation);
      assert.equal(recommendation.verdict, "no-go");
      assert.equal(recommendation.verdictAdjusted, true);
      assert.equal(recommendation.summary, summary);
      assert.ok(recommendation.summary.includes("ideal"));
      assertCalls(router, 1, forecast, response);
    },
  },
  {
    name: "a day of weather code 95 returns no windows and does not call the model",
    run: async () => {
      const forecast = forecastAt([14, 15, 16], { weatherCode: 95 });
      const { response, router } = await searchWith({ forecast, model: { body: goBody() } });
      assert.equal(response.targetDate, THURSDAY);
      assert.deepEqual(response.windows, []);
      assert.equal(response.recommendationStatus, null);
      assertNoVerdictKey(response);
      assertCalls(router, 0, forecast, response);
    },
  },
];

describe("AI boundary through searchRideWindows", () => {
  for (const { name, run } of cases) {
    it(name, run);
  }
});
