/**
 * Provider mapping of `fetchHourlySamples`: unix-hour rows become samples keyed by the local date
 * and hour of the time zone named in the response body. Only global fetch is stubbed; the model
 * handler answers 500 and must never be called. Expected local keys are literals derived from the
 * Warsaw and Kolkata offsets (see tests/unit/local-time.test.ts for the source of each literal),
 * not computed with `Intl` here.
 *
 * The stub bodies keep every hourly series the same length as `time`, which the response schema
 * requires; a status other than 200 or a malformed body is covered by the failure-mapping suite.
 */
import assert from "node:assert/strict";
import { afterEach, describe, it } from "vitest";

import { fetchHourlySamples } from "@/lib/weather/open-meteo";
import { WeatherServiceError } from "@/lib/weather/weather-service-error";
import { installFetchRouter, jsonResponse, type FetchRouter } from "../support/fetch-router";
import { buildHourlyForecast } from "../support/forecast";

type NullableNumber = number | null;

interface StubRow {
  instantUtc: string;
  tempC?: NullableNumber;
  windKmh?: NullableNumber;
  gustKmh?: NullableNumber;
  weatherCode?: NullableNumber;
  precipProbability?: NullableNumber;
  windDirectionDeg?: NullableNumber;
}

/** Open-Meteo-shaped body with `timeformat=unixtime` rows; a field left out of a row gets a benign default. */
function bodyFor(timezone: string, stubRows: readonly StubRow[]): unknown {
  const pick = (value: NullableNumber | undefined, fallback: number): NullableNumber =>
    value === undefined ? fallback : value;
  return {
    timezone,
    hourly: {
      time: stubRows.map((row) => Date.parse(row.instantUtc) / 1000),
      temperature_2m: stubRows.map((row) => pick(row.tempC, 15)),
      wind_speed_10m: stubRows.map((row) => pick(row.windKmh, 10)),
      wind_gusts_10m: stubRows.map((row) => pick(row.gustKmh, 20)),
      weather_code: stubRows.map((row) => pick(row.weatherCode, 1)),
      precipitation_probability: stubRows.map((row) => pick(row.precipProbability, 0)),
      wind_direction_10m: stubRows.map((row) => pick(row.windDirectionDeg, 270)),
    },
  };
}

function hourlyRows(...instants: string[]): StubRow[] {
  return instants.map((instantUtc) => ({ instantUtc }));
}

const LATITUDE = 52.2297;
const LONGITUDE = 21.0122;

let router: FetchRouter | undefined;

afterEach(() => {
  router?.restore();
  router = undefined;
});

function stubWeather(body: unknown): FetchRouter {
  const installed = installFetchRouter({
    weather: () => jsonResponse(body),
    model: () => jsonResponse({ error: "the model must not be called" }, 500),
  });
  router = installed;
  return installed;
}

async function fetchSamples(body: unknown) {
  const installed = stubWeather(body);
  const forecast = await fetchHourlySamples(LATITUDE, LONGITUDE, new AbortController().signal);
  assert.equal(installed.modelCalls.length, 0);
  return forecast;
}

function localKeys(samples: readonly { date: string; hour: number }[]): { date: string; hour: number }[] {
  return samples.map((sample) => ({ date: sample.date, hour: sample.hour }));
}

describe("fetchHourlySamples local keys", () => {
  // Warsaw falls back at 01:00Z: 22:00Z → 00:00, 23:00Z → 01:00, 00:00Z and 01:00Z → 02:00 twice, 02:00Z → 03:00
  it("maps the Warsaw fall-back rows to 0, 1, 2, 2, 3 on 2026-10-25", async () => {
    const forecast = await fetchSamples(
      bodyFor(
        "Europe/Warsaw",
        hourlyRows(
          "2026-10-24T22:00:00Z",
          "2026-10-24T23:00:00Z",
          "2026-10-25T00:00:00Z",
          "2026-10-25T01:00:00Z",
          "2026-10-25T02:00:00Z",
        ),
      ),
    );

    assert.equal(forecast.timezone, "Europe/Warsaw");
    assert.deepEqual(localKeys(forecast.samples), [
      { date: "2026-10-25", hour: 0 },
      { date: "2026-10-25", hour: 1 },
      { date: "2026-10-25", hour: 2 },
      { date: "2026-10-25", hour: 2 },
      { date: "2026-10-25", hour: 3 },
    ]);
  });

  // Warsaw springs forward at 01:00Z: 23:00Z on the 28th → 00:00, 00:00Z → 01:00, 01:00Z → 03:00, 02:00Z → 04:00
  it("maps the Warsaw spring-forward rows to 0, 1, 3, 4 on 2026-03-29", async () => {
    const forecast = await fetchSamples(
      bodyFor(
        "Europe/Warsaw",
        hourlyRows("2026-03-28T23:00:00Z", "2026-03-29T00:00:00Z", "2026-03-29T01:00:00Z", "2026-03-29T02:00:00Z"),
      ),
    );

    assert.deepEqual(localKeys(forecast.samples), [
      { date: "2026-03-29", hour: 0 },
      { date: "2026-03-29", hour: 1 },
      { date: "2026-03-29", hour: 3 },
      { date: "2026-03-29", hour: 4 },
    ]);
  });

  // The zone name comes from the response body: Asia/Kolkata is UTC+05:30, so 10:00Z → 15:30 (hour 15) and 19:00Z → 00:30 on the 16th (hour 0)
  it("reads the time zone from the response body, keeping date and hour of a half-hour offset", async () => {
    const forecast = await fetchSamples(
      bodyFor("Asia/Kolkata", hourlyRows("2026-06-15T10:00:00Z", "2026-06-15T19:00:00Z")),
    );

    assert.equal(forecast.timezone, "Asia/Kolkata");
    assert.deepEqual(localKeys(forecast.samples), [
      { date: "2026-06-15", hour: 15 },
      { date: "2026-06-16", hour: 0 },
    ]);
  });

  // The same instant under two body time zones: Warsaw CEST (UTC+2) → 12, Lagos (UTC+1) → 11
  it.each([
    { timezone: "Europe/Warsaw", expectedHour: 12 },
    { timezone: "Africa/Lagos", expectedHour: 11 },
  ])("places 2026-07-01T10:00Z at hour $expectedHour for $timezone", async ({ timezone, expectedHour }) => {
    const forecast = await fetchSamples(bodyFor(timezone, hourlyRows("2026-07-01T10:00:00Z")));

    assert.deepEqual(localKeys(forecast.samples), [{ date: "2026-07-01", hour: expectedHour }]);
  });

  it("carries the series values of a sample through unchanged", async () => {
    const forecast = await fetchSamples(
      bodyFor("UTC", [
        {
          instantUtc: "2026-11-18T09:00:00Z",
          tempC: 12.5,
          windKmh: 18,
          gustKmh: 31,
          weatherCode: 61,
          precipProbability: 40,
          windDirectionDeg: 225,
        },
      ]),
    );

    assert.deepEqual(forecast.samples, [
      {
        date: "2026-11-18",
        hour: 9,
        tempC: 12.5,
        windKmh: 18,
        gustKmh: 31,
        weatherCode: 61,
        precipProbability: 40,
        windDirectionDeg: 225,
      },
    ]);
  });

  it("maps the hand-built eight-day body to 192 samples starting at local midnight", async () => {
    const forecast = await fetchSamples(buildHourlyForecast({ timezone: "UTC", startDate: "2026-11-18" }));

    assert.equal(forecast.samples.length, 192);
    assert.deepEqual(localKeys(forecast.samples.slice(0, 2)), [
      { date: "2026-11-18", hour: 0 },
      { date: "2026-11-18", hour: 1 },
    ]);
    assert.deepEqual(localKeys(forecast.samples.slice(-1)), [{ date: "2026-11-25", hour: 23 }]);
  });
});

describe("fetchHourlySamples dropped rows", () => {
  // Required fields are temperature, wind speed, gust and weather code; Warsaw CEST (UTC+2) puts 08:00Z-11:00Z at hours 10-13
  const requiredFields: { field: "tempC" | "windKmh" | "gustKmh" | "weatherCode" }[] = [
    { field: "tempC" },
    { field: "windKmh" },
    { field: "gustKmh" },
    { field: "weatherCode" },
  ];

  it.each(requiredFields)("drops a row whose $field is null and keeps the others in order", async ({ field }) => {
    const forecast = await fetchSamples(
      bodyFor("Europe/Warsaw", [
        { instantUtc: "2026-06-15T08:00:00Z" },
        { instantUtc: "2026-06-15T09:00:00Z", [field]: null },
        { instantUtc: "2026-06-15T10:00:00Z" },
        { instantUtc: "2026-06-15T11:00:00Z" },
      ]),
    );

    assert.deepEqual(localKeys(forecast.samples), [
      { date: "2026-06-15", hour: 10 },
      { date: "2026-06-15", hour: 12 },
      { date: "2026-06-15", hour: 13 },
    ]);
  });

  // Precipitation probability and wind direction are optional in the sample type, so null keeps the row
  it("keeps a row whose precipitation probability and wind direction are null", async () => {
    const forecast = await fetchSamples(
      bodyFor("Europe/Warsaw", [
        { instantUtc: "2026-06-15T08:00:00Z", precipProbability: null, windDirectionDeg: null },
      ]),
    );

    assert.equal(forecast.samples.length, 1);
    assert.equal(forecast.samples[0]?.precipProbability, null);
    assert.equal(forecast.samples[0]?.windDirectionDeg, null);
  });
});

describe("fetchHourlySamples request and unknown zone", () => {
  it("asks for timezone=auto and timeformat=unixtime with the rounded coordinates", async () => {
    const installed = stubWeather(bodyFor("Europe/Warsaw", hourlyRows("2026-06-15T08:00:00Z")));

    await fetchHourlySamples(LATITUDE, LONGITUDE, new AbortController().signal);

    assert.equal(installed.weatherCalls.length, 1);
    const call = installed.weatherCalls[0];
    assert.ok(call);
    const url = new URL(call.url);
    assert.equal(url.pathname, "/v1/forecast");
    assert.equal(url.searchParams.get("timezone"), "auto");
    assert.equal(url.searchParams.get("timeformat"), "unixtime");
    // 52.2297 and 21.0122 are rounded to two decimals before they are sent
    assert.equal(url.searchParams.get("latitude"), "52.23");
    assert.equal(url.searchParams.get("longitude"), "21.01");
    assert.equal(installed.modelCalls.length, 0);
  });

  it("rejects an unknown time zone in the body as WEATHER_UNAVAILABLE", async () => {
    stubWeather(bodyFor("Not/AZone", hourlyRows("2026-06-15T08:00:00Z")));

    await assert.rejects(
      () => fetchHourlySamples(LATITUDE, LONGITUDE, new AbortController().signal),
      (error: unknown) => {
        assert.ok(error instanceof WeatherServiceError);
        assert.equal(error.code, "WEATHER_UNAVAILABLE");
        return true;
      },
    );
    assert.equal(router?.modelCalls.length, 0);
  });
});
