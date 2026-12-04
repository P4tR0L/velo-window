/**
 * Fall-back day through searchRideWindows. Europe/Warsaw leaves CEST at 01:00Z on 2026-10-25, so 00:00Z and
 * 01:00Z are both local 02:00 (see tests/unit/local-time.test.ts for the source of that literal). A
 * thunderstorm in the first 02:00 hour must never end up inside an offered window, and the model must
 * never be sent a window that covers the repeated hour. Only global fetch is stubbed and only Date is
 * faked. Expectations are literals derived from the rule "no slot starts or ends in the repeated hour":
 * with a range of 0-6 that leaves the windows 0-1 and 3-6.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import type { RideSearchRequest } from "@/lib/schemas/ride-search-request";
import { searchRideWindows } from "@/lib/services/ride-window-search";
import type { RideWindowSearchResponse } from "@/types";
import { installFetchRouter, jsonResponse, type FetchRouter } from "../support/fetch-router";
import { buildHourlyForecast, type HourlyForecastBody } from "../support/forecast";
import { chatCompletionWithContent, recommendationContent, recommendationEntry } from "../support/model-stub";

const SATURDAY = "2026-10-24";
const FALL_BACK_SUNDAY = "2026-10-25";
/** Saturday 16:00 in Warsaw (CEST, UTC+2); the forecast starts earlier that day, so the current hour has a sample. */
const SATURDAY_1400_UTC = new Date("2026-10-24T14:00:00.000Z");

/** First and second local 02:00 of the fall-back day. */
const FIRST_LOCAL_0200_UTC = "2026-10-25T00:00:00Z";
const SECOND_LOCAL_0200_UTC = "2026-10-25T01:00:00Z";

const THUNDERSTORM = 95;

/** Due north from the equator, about 5.6 km; the same route the AI boundary suite uses. */
const ROUTE = {
  start: { latitude: 0, longitude: 0 },
  turnaround: { latitude: 0.05, longitude: 0 },
};

const API_KEY = "test-key";

let active: FetchRouter | undefined;

beforeEach(() => {
  // Date only: AbortSignal.timeout stays on the real clock, and the weather stub returns immediately.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(SATURDAY_1400_UTC);
});

afterEach(() => {
  active?.restore();
  active = undefined;
  vi.useRealTimers();
});

/** Sunday 00:00-06:00 on the fall-back day. */
function sundayRequest(): RideSearchRequest {
  return {
    isoWeekday: 7,
    startHour: 0,
    endHour: 6,
    maxWindKmh: 25,
    minTempC: 10,
    route: ROUTE,
  };
}

/**
 * Warsaw forecast with the weather code of ONE row replaced. The builder's overrides are keyed by local
 * date and hour, which is the same for both 02:00 rows, so the single row is picked by its UTC instant.
 */
function warsawForecastWithCodeAt(instantUtc: string, weatherCode: number): HourlyForecastBody {
  const forecast = buildHourlyForecast({ timezone: "Europe/Warsaw", startDate: SATURDAY });
  const index = forecast.hourly.time.indexOf(Date.parse(instantUtc) / 1000);
  assert.ok(index >= 0, `forecast has no row at ${instantUtc}`);
  forecast.hourly.weather_code[index] = weatherCode;
  return forecast;
}

async function search(
  forecast: HourlyForecastBody,
): Promise<{ response: RideWindowSearchResponse; router: FetchRouter }> {
  const router = installFetchRouter({
    weather: () => jsonResponse(forecast),
    // One recommendation per window of the expected outcome (0-1 and 3-6).
    model: () =>
      jsonResponse(chatCompletionWithContent(recommendationContent([recommendationEntry(0), recommendationEntry(1)]))),
  });
  active = router;
  const response = await searchRideWindows(sundayRequest(), { recommendation: { apiKey: API_KEY } });
  return { response, router };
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

/** Window headings the model was shown, as `[startHour, endHour]` pairs. */
function promptWindows(body: string | null): [number, number][] {
  assert.equal(typeof body, "string");
  if (typeof body !== "string") return [];
  return [...userContent(body).matchAll(/Window \d+: (\d{2}):00-(\d{2}):00/g)].map((match) => [
    Number(match[1]),
    Number(match[2]),
  ]);
}

function assertRepeatedHourExcluded(response: RideWindowSearchResponse, router: FetchRouter): void {
  assert.equal(response.targetDate, FALL_BACK_SUNDAY);

  // Rule: no slot starts or ends in the repeated hour, so only slot 0 (hours 0-1) and slots 3-5 (hours 3-6) remain.
  assert.deepEqual(
    response.windows.map((window) => `${window.startHour}-${window.endHour}`),
    ["0-1", "3-6"],
  );
  assert.deepEqual(
    response.windows.map((window) => window.slots.map((slot) => slot.hour)),
    [[0], [3, 4, 5]],
  );
  for (const window of response.windows) assert.equal(window.date, FALL_BACK_SUNDAY);
  assert.equal(response.noMatchMessage, null);

  // The model sees exactly those windows and nothing that spans the repeated hour.
  assert.equal(router.weatherCalls.length, 1);
  assert.equal(router.modelCalls.length, 1);
  const modelCall = router.modelCalls[0];
  assert.ok(modelCall);
  assert.deepEqual(promptWindows(modelCall.body), [
    [0, 1],
    [3, 6],
  ]);
  assert.equal(response.recommendationStatus, "ok");
}

describe("fall-back day 2026-10-25 through searchRideWindows (Europe/Warsaw)", () => {
  it("a thunderstorm in the first 02:00 hour is in no window and no window reaches the model", async () => {
    const { response, router } = await search(warsawForecastWithCodeAt(FIRST_LOCAL_0200_UTC, THUNDERSTORM));
    assertRepeatedHourExcluded(response, router);
  });

  it("a thunderstorm in the second 02:00 hour is in no window and no window reaches the model", async () => {
    const { response, router } = await search(warsawForecastWithCodeAt(SECOND_LOCAL_0200_UTC, THUNDERSTORM));
    assertRepeatedHourExcluded(response, router);
  });
});
