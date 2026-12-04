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

/**
 * WMO weather interpretation codes (WW) as documented by Open-Meteo, "WMO Weather interpretation codes (WW)"
 * on https://open-meteo.com/en/docs. Copied from that documentation, not from the implementation.
 */
const DOCUMENTED_WEATHER_CODES: readonly number[] = [
  0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99,
];

/** One probe row in the middle of two valid rows; `row` overrides the benign defaults (15 °C, 10 km/h, gust 20, code 1, 0 %, 270°). */
interface PlausibilityCase {
  name: string;
  row: Omit<StubRow, "instantUtc">;
}

/** UTC rows 08:00, 09:00, 10:00 give local hours 8, 9, 10; the probe row is the 09:00 one. */
async function fetchWithProbeRow(row: Omit<StubRow, "instantUtc">) {
  return fetchSamples(
    bodyFor("UTC", [
      { instantUtc: "2026-11-18T08:00:00Z" },
      { instantUtc: "2026-11-18T09:00:00Z", ...row },
      { instantUtc: "2026-11-18T10:00:00Z" },
    ]),
  );
}

// Each value below is impossible or outside the documented range: the row is dropped like a missing one,
// and only that hour is lost (the neighbours stay, in order).
const droppedCases: PlausibilityCase[] = [
  { name: "wind -0.1 km/h", row: { windKmh: -0.1 } },
  { name: "wind -10 km/h", row: { windKmh: -10 } },
  { name: "gust -0.1 km/h with wind 0", row: { windKmh: 0, gustKmh: -0.1 } },
  { name: "gust -5 km/h with wind 0", row: { windKmh: 0, gustKmh: -5 } },
  { name: "gust 9.9 below wind 10", row: { windKmh: 10, gustKmh: 9.9 } },
  { name: "gust 5 below wind 20", row: { windKmh: 20, gustKmh: 5 } },
  { name: "wind 1000 km/h", row: { windKmh: 1000, gustKmh: 1000 } },
  { name: "gust 1000 km/h", row: { gustKmh: 1000 } },
  { name: "rain probability 101 %", row: { precipProbability: 101 } },
  { name: "rain probability 500 %", row: { precipProbability: 500 } },
  { name: "rain probability -1 %", row: { precipProbability: -1 } },
  { name: "wind direction -1°", row: { windDirectionDeg: -1 } },
  { name: "wind direction 361°", row: { windDirectionDeg: 361 } },
  { name: "wind direction 999°", row: { windDirectionDeg: 999 } },
  { name: "weather code 12345", row: { weatherCode: 12345 } },
  { name: "weather code 4 (undocumented)", row: { weatherCode: 4 } },
  { name: "temperature 999 °C", row: { tempC: 999 } },
  { name: "temperature -999 °C", row: { tempC: -999 } },
];

// Each value below is at the documented edge or plausible: the row stays, so valid forecasts are not shrunk.
const keptCases: (PlausibilityCase & { expected: Omit<StubRow, "instantUtc"> })[] = [
  { name: "wind 0 km/h", row: { windKmh: 0 }, expected: { windKmh: 0, gustKmh: 20 } },
  { name: "gust equal to wind (10 and 10)", row: { windKmh: 10, gustKmh: 10 }, expected: { windKmh: 10, gustKmh: 10 } },
  { name: "wind 0 and gust 0", row: { windKmh: 0, gustKmh: 0 }, expected: { windKmh: 0, gustKmh: 0 } },
  {
    name: "storm wind 120 with gust 180",
    row: { windKmh: 120, gustKmh: 180 },
    expected: { windKmh: 120, gustKmh: 180 },
  },
  { name: "rain probability 0 %", row: { precipProbability: 0 }, expected: { precipProbability: 0 } },
  { name: "rain probability 100 %", row: { precipProbability: 100 }, expected: { precipProbability: 100 } },
  { name: "null rain probability", row: { precipProbability: null }, expected: { precipProbability: null } },
  { name: "wind direction 0°", row: { windDirectionDeg: 0 }, expected: { windDirectionDeg: 0 } },
  { name: "wind direction 360°", row: { windDirectionDeg: 360 }, expected: { windDirectionDeg: 360 } },
  { name: "null wind direction", row: { windDirectionDeg: null }, expected: { windDirectionDeg: null } },
  { name: "temperature -30 °C", row: { tempC: -30 }, expected: { tempC: -30 } },
  { name: "temperature 45 °C", row: { tempC: 45 }, expected: { tempC: 45 } },
];

describe("fetchHourlySamples implausible values", () => {
  it.each(droppedCases)("drops a row with $name and keeps its neighbours in order", async ({ row }) => {
    const forecast = await fetchWithProbeRow(row);

    assert.deepEqual(localKeys(forecast.samples), [
      { date: "2026-11-18", hour: 8 },
      { date: "2026-11-18", hour: 10 },
    ]);
  });

  it.each(keptCases)("keeps a row with $name", async ({ row, expected }) => {
    const forecast = await fetchWithProbeRow(row);

    assert.deepEqual(localKeys(forecast.samples), [
      { date: "2026-11-18", hour: 8 },
      { date: "2026-11-18", hour: 9 },
      { date: "2026-11-18", hour: 10 },
    ]);
    const kept = forecast.samples[1];
    assert.ok(kept);
    for (const [field, value] of Object.entries(expected)) {
      assert.equal(kept[field as keyof typeof kept], value, field);
    }
  });

  // Every code in the documented list, hazard codes (95, 96, 99, 56, 57, 66, 67) included, is a valid row.
  it("keeps one row for every documented weather code, in order", async () => {
    const rows = DOCUMENTED_WEATHER_CODES.map(
      (weatherCode, index): StubRow => ({
        instantUtc: new Date(Date.UTC(2026, 10, 18, index)).toISOString(),
        weatherCode,
      }),
    );

    const forecast = await fetchSamples(bodyFor("UTC", rows));

    assert.deepEqual(
      forecast.samples.map((sample) => sample.weatherCode),
      DOCUMENTED_WEATHER_CODES,
    );
  });
});
