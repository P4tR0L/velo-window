/**
 * Forecast freshness and completeness through searchRideWindows. A body that no longer covers now,
 * is empty, or does not start today is rejected with WEATHER_UNAVAILABLE and the model is never
 * asked. A missing required value at a target hour is a forecast gap, never a window. Missing rain
 * probability and wind direction stay null. Only global fetch is stubbed and only Date is faked.
 * Expectations are literals from the scenario and the PRD, never imported production constants.
 *
 * Matcher rule used for the expectations: a slot starting at hour T needs a sample at T and at T+1.
 * A row with a missing temperature, wind, gust or weather code is dropped, so the slots touching it
 * are forecast gaps. Cases that probe one row therefore use a one-slot request (14-15): then a null at
 * 14:00 (slot start) and a null at 15:00 (slot end) both leave no evaluable slot, unambiguously.
 *
 * The age proxy cases (one-day-old, two-day-old body) are written before the proxy exists and are red
 * until it does. The midnight-crossing case guards the proxy against using only the post-fetch date.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import type { RideSearchRequest } from "@/lib/schemas/ride-search-request";
import { searchRideWindows } from "@/lib/services/ride-window-search";
import { WeatherServiceError } from "@/lib/weather/weather-service-error";
import type { RideWindowSearchResponse } from "@/types";
import { installFetchRouter, jsonResponse, type FetchRouter } from "../support/fetch-router";
import {
  buildHourlyForecast,
  forecastHourKey,
  type ForecastHourOverride,
  type HourlyForecastBody,
} from "../support/forecast";
import { chatCompletionWithContent, recommendationContent, recommendationEntry } from "../support/model-stub";

/** Wednesday before the Thursday every request targets (ISO weekday 4). */
const WEDNESDAY = "2026-11-18";
const THURSDAY = "2026-11-19";
const WEDNESDAY_1400_UTC = new Date("2026-11-18T14:00:00.000Z");

/**
 * Due north from the equator, about 5.6 km. The outbound bearing is exactly 0°, so wind from 0°
 * is a headwind whose cosine is 1. The same route the other integration suites use.
 */
const ROUTE = {
  start: { latitude: 0, longitude: 0 },
  turnaround: { latitude: 0.05, longitude: 0 },
};

const API_KEY = "test-key";

interface Case {
  name: string;
  run: () => Promise<void>;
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

/** Thursday 14:00-16:00, two slots, limit 25 km/h. */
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

/** One slot (14:00-15:00): it needs the 14:00 and the 15:00 rows, so a null on either leaves nothing. */
function oneSlotRequest(): RideSearchRequest {
  return baseRequest({ startHour: 14, endHour: 15 });
}

function forecastAt(hours: readonly number[], override: ForecastHourOverride): HourlyForecastBody {
  const overrides: Record<string, ForecastHourOverride> = {};
  for (const hour of hours) overrides[forecastHourKey(THURSDAY, hour)] = override;
  return buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY, overrides });
}

/** A body of the default eight days that starts on `startDate` (UTC midnight, the same as the local date in UTC). */
function forecastStartingOn(startDate: string): HourlyForecastBody {
  return buildHourlyForecast({ timezone: "UTC", startDate });
}

/** The provider answered 200 but every hourly series is empty. */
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

/** The same body with one UTC row removed from every series, as if the provider had omitted the hour. */
function withoutRow(forecast: HourlyForecastBody, date: string, hour: number): HourlyForecastBody {
  const seconds = Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00Z`) / 1000;
  const keep = forecast.hourly.time.map((time) => time !== seconds);
  const pick = <T>(series: readonly T[]): T[] => series.filter((_value, index) => keep[index]);
  const { hourly } = forecast;
  return {
    timezone: forecast.timezone,
    hourly: {
      time: pick(hourly.time),
      temperature_2m: pick(hourly.temperature_2m),
      wind_speed_10m: pick(hourly.wind_speed_10m),
      wind_gusts_10m: pick(hourly.wind_gusts_10m),
      weather_code: pick(hourly.weather_code),
      precipitation_probability: pick(hourly.precipitation_probability),
      wind_direction_10m: pick(hourly.wind_direction_10m),
    },
  };
}

/** A schema-valid model answer: one `go` entry for window 0. */
function goBody(): unknown {
  return chatCompletionWithContent(recommendationContent([recommendationEntry(0)]));
}

async function searchWith(options: {
  forecast: HourlyForecastBody;
  request?: RideSearchRequest;
  /** `null` omits the recommendation option (the model cannot be called). */
  apiKey?: string | null;
  onWeather?: () => void;
}): Promise<{ response: RideWindowSearchResponse; router: FetchRouter }> {
  // A case that searches twice must not leave the first stub installed under the second.
  active?.restore();
  const router = installFetchRouter({
    weather: () => {
      options.onWeather?.();
      return jsonResponse(options.forecast);
    },
    model: () => jsonResponse(goBody()),
  });
  active = router;

  const request = options.request ?? baseRequest();
  const response =
    options.apiKey === null
      ? await searchRideWindows(request)
      : await searchRideWindows(request, { recommendation: { apiKey: options.apiKey ?? API_KEY } });
  return { response, router };
}

/** The search is rejected with the typed weather error and the model is never asked. */
async function assertRejected(forecast: HourlyForecastBody, onBeforeSearch?: () => void): Promise<void> {
  active?.restore();
  const router = installFetchRouter({
    weather: () => jsonResponse(forecast),
    model: () => jsonResponse(goBody()),
  });
  active = router;
  onBeforeSearch?.();

  await assert.rejects(searchRideWindows(baseRequest()), (error: unknown) => {
    assert.ok(error instanceof WeatherServiceError);
    assert.equal(error.code, "WEATHER_UNAVAILABLE");
    return true;
  });
  assert.equal(router.weatherCalls.length, 1);
  assert.equal(router.modelCalls.length, 0);
}

function assertWindowRanges(response: RideWindowSearchResponse, ranges: readonly (readonly [number, number])[]): void {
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

/**
 * Kind check without a message literal: the reference is the message for a body in which the provider
 * omitted the 14:00 row altogether, which is a forecast gap by construction. A null value must read
 * exactly like an absent row.
 */
async function forecastGapMessage(): Promise<string> {
  const absentRow = withoutRow(forecastStartingOn(WEDNESDAY), THURSDAY, 14);
  const { response } = await searchWith({ forecast: absentRow, request: oneSlotRequest(), apiKey: null });
  assert.deepEqual(response.windows, []);
  assert.equal(typeof response.noMatchMessage, "string");
  assert.ok(response.noMatchMessage);
  return response.noMatchMessage;
}

/** No window, no model call, no verdict, and the no-match message is the forecast-gap one. */
async function assertGapNoWindow(forecast: HourlyForecastBody): Promise<void> {
  const expectedMessage = await forecastGapMessage();
  const { response, router } = await searchWith({ forecast, request: oneSlotRequest() });
  assert.equal(response.targetDate, THURSDAY);
  assert.deepEqual(response.windows, []);
  assert.equal(response.recommendationStatus, null);
  assert.equal(response.noMatchMessage, expectedMessage);
  assert.equal(JSON.stringify(response).includes('"verdict":'), false);
  assert.equal(router.weatherCalls.length, 1);
  assert.equal(router.modelCalls.length, 0);
}

type RequiredField = "tempC" | "windKmh" | "gustKmh" | "weatherCode";

const REQUIRED_FIELDS: readonly { field: RequiredField; label: string }[] = [
  { field: "weatherCode", label: "weather code" },
  { field: "tempC", label: "temperature" },
  { field: "windKmh", label: "sustained wind" },
  { field: "gustKmh", label: "wind gust" },
];

/** Each required value missing, in turn, on the slot's start row (14:00) and on its end row (15:00). */
const missingValueCases: Case[] = REQUIRED_FIELDS.flatMap(({ field, label }) =>
  [14, 15].map(
    (hour): Case => ({
      // The provider returns null for one required value at a target hour: the slot is a forecast gap.
      name: `null ${label} at ${hour}:00 yields no window and a forecast gap`,
      run: () => assertGapNoWindow(forecastAt([hour], { [field]: null })),
    }),
  ),
);

const cases: Case[] = [
  {
    // Control: a fully valid body offers exactly one window, so the rejections below cannot pass vacuously.
    name: "control: a fully valid body offers one window 14-16 and calls the model once",
    run: async () => {
      const { response, router } = await searchWith({ forecast: forecastStartingOn(WEDNESDAY) });
      assertWindowRanges(response, [[14, 16]]);
      assert.equal(response.recommendationStatus, "ok");
      assert.equal(response.noMatchMessage, null);
      assert.equal(router.weatherCalls.length, 1);
      assert.equal(router.modelCalls.length, 1);
    },
  },
  {
    // A cached body from over a week ago: every row ends before now.
    name: "a body starting 2026-11-10, ending before now, is WEATHER_UNAVAILABLE with no model call",
    run: () => assertRejected(forecastStartingOn("2026-11-10")),
  },
  {
    // A body that starts after now: it has no sample for the current hour.
    name: "a body starting 2026-11-19, with no current-hour sample, is WEATHER_UNAVAILABLE with no model call",
    run: () => assertRejected(forecastStartingOn(THURSDAY)),
  },
  {
    // The provider answers 200 with six empty series.
    name: "empty hourly arrays are WEATHER_UNAVAILABLE with no model call",
    run: () => assertRejected(emptyForecast()),
  },
  {
    // The same valid body as the control, a week later: its last row is 2026-11-25 23:00, so it no longer covers now.
    name: "the valid body with the clock moved to 2026-11-26 14:00 UTC is WEATHER_UNAVAILABLE with no model call",
    run: () =>
      assertRejected(forecastStartingOn(WEDNESDAY), () => vi.setSystemTime(new Date("2026-11-26T14:00:00.000Z"))),
  },
  ...missingValueCases,
  {
    // Only the end sample of the second slot (16:00) is missing: slot 15 is a gap, slot 14 still stands alone.
    name: "a null weather code only at the 16:00 end sample leaves window 14-15 and excludes slot 15",
    run: async () => {
      const forecast = forecastAt([16], { weatherCode: null });
      const { response, router } = await searchWith({ forecast });
      assertWindowRanges(response, [[14, 15]]);
      assert.equal(response.recommendationStatus, "ok");
      assert.equal(response.noMatchMessage, null);
      assert.equal(router.weatherCalls.length, 1);
      assert.equal(router.modelCalls.length, 1);
    },
  },
  {
    // Rain probability is not a required value: the row is kept and the slot says "unknown", not 0 %.
    name: "a null rain probability stays null in every slot and is not coerced to 0",
    run: async () => {
      const forecast = forecastAt([14, 15, 16], { precipProbability: null });
      const { response, router } = await searchWith({ forecast });
      assertWindowRanges(response, [[14, 16]]);
      const window = response.windows[0];
      assert.ok(window);
      for (const slot of window.slots) assert.equal(slot.precipProbability, null);
      assert.equal(router.weatherCalls.length, 1);
      assert.equal(router.modelCalls.length, 1);
    },
  },
  {
    // Direction missing, wind 20 km/h and gust 24 under the 25 limit: an unknown direction counts as a full headwind.
    name: "a null wind direction is a full headwind: model go with sustained 20 and gust 24 is capped to caution",
    run: async () => {
      const forecast = forecastAt([14, 15, 16], { windKmh: 20, gustKmh: 24, windDirectionDeg: null });
      const { response, router } = await searchWith({ forecast });
      assert.equal(response.recommendationStatus, "ok");
      assertWindowRanges(response, [[14, 16]]);
      const window = response.windows[0];
      assert.ok(window);
      for (const slot of window.slots) {
        assert.equal(slot.windKmh, 20);
        assert.equal(slot.gustKmh, 24);
        assert.equal(slot.windDirectionDeg, null);
      }
      const recommendation = window.recommendation;
      assert.ok(recommendation);
      assert.equal(recommendation.verdict, "caution");
      assert.equal(recommendation.verdictAdjusted, true);
      assert.equal(router.weatherCalls.length, 1);
      assert.equal(router.modelCalls.length, 1);
    },
  },
  {
    // A replayed body from yesterday still covers now and Thursday: only its first sample shows it is not today's.
    name: "a one-day-old body starting 2026-11-17 that still covers now is WEATHER_UNAVAILABLE with no model call",
    run: () => assertRejected(forecastStartingOn("2026-11-17")),
  },
  {
    // A replayed body from two days ago: red until the age proxy exists, because it covers now and is offered as go.
    name: "a two-day-old body starting 2026-11-16 that still covers now is WEATHER_UNAVAILABLE with no model call",
    run: () => assertRejected(forecastStartingOn("2026-11-16")),
  },
  {
    // The request starts 0.5 s before local midnight and the fetch ends 0.5 s after it, with a body that starts
    // Wednesday: not stale. A check that used only the post-fetch date would reject this body.
    name: "a request crossing local midnight with a body starting Wednesday is accepted and offers 14-16 on Thursday",
    run: async () => {
      vi.setSystemTime(new Date("2026-11-18T23:59:59.500Z"));
      const { response, router } = await searchWith({
        forecast: forecastStartingOn(WEDNESDAY),
        onWeather: () => vi.setSystemTime(new Date("2026-11-19T00:00:00.500Z")),
      });
      assert.equal(response.fetchedAt, "2026-11-19T00:00:00.500Z");
      assertWindowRanges(response, [[14, 16]]);
      assert.equal(response.recommendationStatus, "ok");
      assert.equal(router.weatherCalls.length, 1);
      assert.equal(router.modelCalls.length, 1);
    },
  },
];

describe("forecast freshness and completeness through searchRideWindows", () => {
  for (const { name, run } of cases) {
    it(name, run);
  }
});
