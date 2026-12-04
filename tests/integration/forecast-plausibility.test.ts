/**
 * Forecast plausibility through searchRideWindows. A row with an impossible value (negative wind or
 * gust, gust below the sustained wind, rain outside 0-100 %, direction outside 0-360°, a weather code
 * outside the documented set) is dropped like a missing one: the hour becomes a forecast gap and is
 * never offered, and the other hours of the body stay usable. Values at the documented edges still
 * offer a window. Only global fetch is stubbed and only Date is faked. Expectations are literals from
 * the scenario and the Open-Meteo documentation, never imported production constants. Temperature is
 * probed at fetchHourlySamples only (tests/unit/open-meteo-samples.test.ts): at service level the
 * extreme-heat hazard would hide the result.
 *
 * Matcher rule used for the expectations: a slot starting at hour T needs a sample at T and at T+1,
 * and a window is an unbroken run of passing slots. For the 14-16 request (slots 14 and 15) a dropped
 * 14:00 row leaves window 15-16 (slot 15 needs 15 and 16), a dropped 15:00 row leaves none (both slots
 * touch it). For the 14-18 request (slots 14-17) a dropped 16:00 row leaves windows 14-15 and 17-18.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import type { RideSearchRequest } from "@/lib/schemas/ride-search-request";
import { searchRideWindows } from "@/lib/services/ride-window-search";
import type { RideWindowSearchResponse, WindowSlot } from "@/types";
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
 * Due north from the equator, about 5.6 km. The same route the other integration suites use.
 */
const ROUTE = {
  start: { latitude: 0, longitude: 0 },
  turnaround: { latitude: 0.05, longitude: 0 },
};

const API_KEY = "test-key";

/**
 * WMO weather interpretation codes (WW) as documented by Open-Meteo, "WMO Weather interpretation codes (WW)"
 * on https://open-meteo.com/en/docs. Copied from that documentation, not from the implementation.
 */
const DOCUMENTED_WEATHER_CODES: readonly number[] = [
  0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99,
];

/** Thunderstorm (95, 96, 99) and freezing precipitation (56, 57, 66, 67): the matcher excludes these hours as dangerous. */
const HAZARD_CODES: readonly number[] = [95, 96, 99, 56, 57, 66, 67];

const NON_HAZARD_CODES: readonly number[] = DOCUMENTED_WEATHER_CODES.filter((code) => !HAZARD_CODES.includes(code));

type Range = readonly [number, number];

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

/** Thursday 14:00-18:00, four slots: a bad row in the middle splits the range in two. */
function wideRequest(): RideSearchRequest {
  return baseRequest({ endHour: 18 });
}

function forecastAt(hours: readonly number[], override: ForecastHourOverride): HourlyForecastBody {
  const overrides: Record<string, ForecastHourOverride> = {};
  for (const hour of hours) overrides[forecastHourKey(THURSDAY, hour)] = override;
  return buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY, overrides });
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

/** A schema-valid model answer with one `go` entry per window, so the call succeeds whatever the window count. */
function goBody(windowCount: number): unknown {
  const entries = Array.from({ length: windowCount }, (_unused, index) => recommendationEntry(index));
  return chatCompletionWithContent(recommendationContent(entries));
}

async function searchWith(options: {
  forecast: HourlyForecastBody;
  request?: RideSearchRequest;
  /** `null` omits the recommendation option (the model cannot be called). */
  apiKey?: string | null;
  /** How many windows the model answer must cover. Defaults to 1. */
  windowCount?: number;
}): Promise<{ response: RideWindowSearchResponse; router: FetchRouter }> {
  active?.restore();
  const router = installFetchRouter({
    weather: () => jsonResponse(options.forecast),
    model: () => jsonResponse(goBody(options.windowCount ?? 1)),
  });
  active = router;

  const request = options.request ?? baseRequest();
  const response =
    options.apiKey === null
      ? await searchRideWindows(request)
      : await searchRideWindows(request, { recommendation: { apiKey: options.apiKey ?? API_KEY } });
  return { response, router };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

/** The last user message of the recorded model request. */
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

function hoursOf(ranges: readonly Range[]): number[] {
  return ranges.flatMap(([startHour, endHour]) =>
    Array.from({ length: endHour - startHour }, (_unused, offset) => startHour + offset),
  );
}

/** The model prompt lists exactly the expected windows and hourly slots, so it never sees a dropped hour. */
function assertPromptCovers(router: FetchRouter, ranges: readonly Range[]): void {
  const call = router.modelCalls[0];
  assert.ok(call);
  assert.equal(typeof call.body, "string");
  if (typeof call.body !== "string") return;
  const user = userContent(call.body);
  const windows = [...user.matchAll(/Window \d+: (\d{2}):00-(\d{2}):00/g)].map((match): number[] => [
    Number(match[1]),
    Number(match[2]),
  ]);
  assert.deepEqual(windows, ranges);
  const slotHours = [...user.matchAll(/^ {2}- (\d{2}):00-\d{2}:00:/gm)].map((match) => Number(match[1]));
  assert.deepEqual(slotHours, hoursOf(ranges));
}

function assertWindowRanges(response: RideWindowSearchResponse, ranges: readonly Range[]): void {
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

/** Exactly these windows are offered, the model is asked once and its prompt covers only these hours. */
async function assertOffered(
  forecast: HourlyForecastBody,
  ranges: readonly Range[],
  request: RideSearchRequest = baseRequest(),
): Promise<{ response: RideWindowSearchResponse; router: FetchRouter }> {
  const { response, router } = await searchWith({ forecast, request, windowCount: ranges.length });
  assertWindowRanges(response, ranges);
  assert.equal(response.recommendationStatus, "ok");
  assert.equal(response.noMatchMessage, null);
  assert.equal(router.weatherCalls.length, 1);
  assert.equal(router.modelCalls.length, 1);
  assertPromptCovers(router, ranges);
  return { response, router };
}

/**
 * The no-match message for a body in which the provider omitted the 15:00 row altogether, which is a
 * forecast gap by construction. An implausible value must read exactly like an absent row.
 */
async function forecastGapMessage(): Promise<string> {
  const absentRow = withoutRow(buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY }), THURSDAY, 15);
  const { response } = await searchWith({ forecast: absentRow, apiKey: null });
  assert.deepEqual(response.windows, []);
  assert.equal(typeof response.noMatchMessage, "string");
  assert.ok(response.noMatchMessage);
  return response.noMatchMessage;
}

/** No window, no model call, no verdict, and the same forecast-gap message as an absent row. */
async function assertGapNoWindow(forecast: HourlyForecastBody): Promise<void> {
  const expectedMessage = await forecastGapMessage();
  const { response, router } = await searchWith({ forecast });
  assert.equal(response.targetDate, THURSDAY);
  assert.deepEqual(response.windows, []);
  assert.equal(response.recommendationStatus, null);
  assert.equal(response.noMatchMessage, expectedMessage);
  assert.equal(JSON.stringify(response).includes('"verdict":'), false);
  assert.equal(router.weatherCalls.length, 1);
  assert.equal(router.modelCalls.length, 0);
}

interface BadValue {
  name: string;
  override: ForecastHourOverride;
}

// Each override is impossible or outside the documented range. The service-level cases below place it on
// the 14:00, 15:00 and 16:00 rows. Temperature is not here (see the header).
const badValues: BadValue[] = [
  { name: "wind -0.1 km/h", override: { windKmh: -0.1 } },
  { name: "wind -10 km/h", override: { windKmh: -10 } },
  { name: "gust -5 km/h with wind 0", override: { windKmh: 0, gustKmh: -5 } },
  { name: "gust 9.9 below wind 10", override: { windKmh: 10, gustKmh: 9.9 } },
  { name: "gust 5 below wind 20", override: { windKmh: 20, gustKmh: 5 } },
  { name: "rain probability 101 %", override: { precipProbability: 101 } },
  { name: "rain probability 500 %", override: { precipProbability: 500 } },
  { name: "rain probability -1 %", override: { precipProbability: -1 } },
  { name: "wind direction -1°", override: { windDirectionDeg: -1 } },
  { name: "wind direction 361°", override: { windDirectionDeg: 361 } },
  { name: "wind direction 999°", override: { windDirectionDeg: 999 } },
  { name: "weather code 12345", override: { weatherCode: 12345 } },
  { name: "weather code 4 (undocumented)", override: { weatherCode: 4 } },
];

const rejectedCases: Case[] = badValues.flatMap(({ name, override }): Case[] => [
  {
    // The provider sends one impossible value at the start of the first slot: that hour is a gap, slot 15 stands.
    name: `${name} at 14:00 leaves only window 15-16 and the model never sees 14:00`,
    run: async () => {
      await assertOffered(forecastAt([14], override), [[15, 16]]);
    },
  },
  {
    // The impossible value sits on the sample shared by both slots: nothing is evaluable, so no window.
    name: `${name} at 15:00 leaves no window, no model call and a forecast gap`,
    run: () => assertGapNoWindow(forecastAt([15], override)),
  },
  {
    // One bad hour in the middle of 14-18 costs only the two slots that touch it, not the whole body.
    name: `${name} at 16:00 in a 14-18 request leaves windows 14-15 and 17-18`,
    run: async () => {
      await assertOffered(
        forecastAt([16], override),
        [
          [14, 15],
          [17, 18],
        ],
        wideRequest(),
      );
    },
  },
]);

interface KeptValue {
  name: string;
  override: ForecastHourOverride;
  /** Slot fields that must carry the value through. */
  expectedSlot: Partial<Pick<WindowSlot, "windKmh" | "gustKmh" | "precipProbability" | "windDirectionDeg">>;
}

// Each override is at a documented edge: the rows stay and the full 14-16 window is offered with the value intact.
const keptValues: KeptValue[] = [
  { name: "wind 0 km/h", override: { windKmh: 0 }, expectedSlot: { windKmh: 0 } },
  { name: "gust equal to wind (10 and 10)", override: { windKmh: 10, gustKmh: 10 }, expectedSlot: { gustKmh: 10 } },
  { name: "wind 0 and gust 0", override: { windKmh: 0, gustKmh: 0 }, expectedSlot: { windKmh: 0, gustKmh: 0 } },
  { name: "rain probability 0 %", override: { precipProbability: 0 }, expectedSlot: { precipProbability: 0 } },
  { name: "rain probability 100 %", override: { precipProbability: 100 }, expectedSlot: { precipProbability: 100 } },
  { name: "wind direction 0°", override: { windDirectionDeg: 0 }, expectedSlot: { windDirectionDeg: 0 } },
  { name: "wind direction 360°", override: { windDirectionDeg: 360 }, expectedSlot: { windDirectionDeg: 360 } },
];

const keptCases: Case[] = [
  ...keptValues.map(
    ({ name, override, expectedSlot }): Case => ({
      name: `${name} on every row is kept and offers window 14-16`,
      run: async () => {
        const { response } = await assertOffered(forecastAt([14, 15, 16], override), [[14, 16]]);
        const window = response.windows[0];
        assert.ok(window);
        for (const slot of window.slots) {
          for (const [field, value] of Object.entries(expectedSlot)) {
            assert.equal(slot[field as keyof WindowSlot], value, `${field} at ${slot.hour}:00`);
          }
        }
      },
    }),
  ),
  ...NON_HAZARD_CODES.map(
    (weatherCode): Case => ({
      // Every documented non-hazard code is a valid row; dropping it would shrink a valid forecast.
      name: `documented weather code ${weatherCode} on every row is kept and offers window 14-16`,
      run: async () => {
        await assertOffered(forecastAt([14, 15, 16], { weatherCode }), [[14, 16]]);
      },
    }),
  ),
  ...HAZARD_CODES.map(
    (weatherCode): Case => ({
      // A hazard code is a valid row, so the hour reads as danger, not as a forecast gap: no window either way,
      // but the reason differs from an absent row, which proves the row was kept and then excluded as a hazard.
      name: `hazard weather code ${weatherCode} at 15:00 is kept, so it is danger and not a forecast gap`,
      run: async () => {
        const gapMessage = await forecastGapMessage();
        const { response, router } = await searchWith({ forecast: forecastAt([15], { weatherCode }) });
        assert.equal(response.targetDate, THURSDAY);
        assert.deepEqual(response.windows, []);
        assert.equal(response.recommendationStatus, null);
        assert.equal(typeof response.noMatchMessage, "string");
        assert.notEqual(response.noMatchMessage, gapMessage);
        assert.equal(router.weatherCalls.length, 1);
        assert.equal(router.modelCalls.length, 0);
      },
    }),
  ),
];

const cases: Case[] = [
  {
    // Control: a fully valid body offers exactly one window, so the rejections below cannot pass vacuously.
    name: "control: a fully valid body offers one window 14-16 and calls the model once",
    run: async () => {
      await assertOffered(buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY }), [[14, 16]]);
    },
  },
  {
    // Control for the wide request: all four slots pass, so a split in the cases below comes from the bad hour only.
    name: "control: a fully valid body offers one window 14-18 for the wide request",
    run: async () => {
      await assertOffered(buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY }), [[14, 18]], wideRequest());
    },
  },
  ...rejectedCases,
  ...keptCases,
];

describe("forecast plausibility through searchRideWindows", () => {
  for (const { name, run } of cases) {
    it(name, run);
  }
});
