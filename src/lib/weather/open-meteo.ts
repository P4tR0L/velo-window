import { z } from "zod";
import type { HourlySample } from "../../types.ts";
import { toLocalDateTime } from "./local-time.ts";
import { WeatherServiceError } from "./weather-service-error.ts";

export const FORECAST_BASE_URL = "https://api.open-meteo.com";

const HOURLY_VARIABLES =
  "temperature_2m,wind_speed_10m,wind_gusts_10m,weather_code,precipitation_probability,wind_direction_10m";

export interface AdapterOptions {
  /** Overrides the provider base URL; production call sites never set it. */
  baseUrl?: string;
}

export interface HourlyForecast {
  /** IANA timezone of the forecast location, as returned by the provider. */
  timezone: string;
  samples: HourlySample[];
}

const nullableNumbers = z.array(z.number().nullable());

const forecastResponseSchema = z.object({
  timezone: z.string(),
  hourly: z
    .object({
      time: z.array(z.number()),
      temperature_2m: nullableNumbers,
      wind_speed_10m: nullableNumbers,
      wind_gusts_10m: nullableNumbers,
      weather_code: nullableNumbers,
      precipitation_probability: nullableNumbers,
      wind_direction_10m: nullableNumbers,
    })
    .refine(
      (hourly) =>
        [
          hourly.temperature_2m,
          hourly.wind_speed_10m,
          hourly.wind_gusts_10m,
          hourly.weather_code,
          hourly.precipitation_probability,
          hourly.wind_direction_10m,
        ].every((series) => series.length === hourly.time.length),
      { message: "Hourly series have different lengths." },
    ),
});

function unavailable(message = "Weather data is currently unavailable."): WeatherServiceError {
  return new WeatherServiceError("WEATHER_UNAVAILABLE", message);
}

/** GET a JSON document; any network, timeout, status or parse failure becomes WEATHER_UNAVAILABLE. */
async function getJson(url: URL, signal: AbortSignal): Promise<unknown> {
  try {
    const response = await fetch(url, { signal, headers: { accept: "application/json" } });
    if (!response.ok) throw unavailable();
    return (await response.json()) as unknown;
  } catch (error) {
    throw error instanceof WeatherServiceError ? error : unavailable();
  }
}

/**
 * WMO weather interpretation codes (WW) the provider documents for `weather_code`
 * (https://open-meteo.com/en/docs, "WMO Weather interpretation codes").
 */
const WMO_WEATHER_CODES: ReadonlySet<number> = new Set([
  0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99,
]);

/** Generous physical bounds: Earth's recorded air temperature extremes are about -89 and 57 °C. */
const MIN_PLAUSIBLE_TEMP_C = -90;
const MAX_PLAUSIBLE_TEMP_C = 60;

/** Generous physical ceiling for 10 m wind and gusts; the strongest recorded surface gust is about 408 km/h. */
const MAX_PLAUSIBLE_WIND_KMH = 500;

interface RowValues {
  tempC: number;
  windKmh: number;
  gustKmh: number;
  weatherCode: number;
  precipProbability: number | null;
  windDirectionDeg: number | null;
}

/**
 * A value that is present but impossible (negative wind, gust below the sustained wind, a percentage
 * or bearing out of range, an undocumented weather code, a non-physical temperature) means the row is
 * untrustworthy. The caller drops it like a missing value, so the hour becomes a forecast gap.
 */
function isPlausibleRow(row: RowValues): boolean {
  const { tempC, windKmh, gustKmh, weatherCode, precipProbability, windDirectionDeg } = row;
  if (!(tempC >= MIN_PLAUSIBLE_TEMP_C && tempC <= MAX_PLAUSIBLE_TEMP_C)) return false;
  if (!(windKmh >= 0 && windKmh <= MAX_PLAUSIBLE_WIND_KMH)) return false;
  if (!(gustKmh >= windKmh && gustKmh <= MAX_PLAUSIBLE_WIND_KMH)) return false;
  if (!WMO_WEATHER_CODES.has(weatherCode)) return false;
  if (precipProbability !== null && !(precipProbability >= 0 && precipProbability <= 100)) return false;
  if (windDirectionDeg !== null && !(windDirectionDeg >= 0 && windDirectionDeg <= 360)) return false;
  return true;
}

function roundCoordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Hourly forecast for today and the next seven days, as samples in the location's local time.
 *
 * Samples missing temperature, wind, gust or weather code are dropped; precipitation
 * probability and wind direction may stay null. A sample with an implausible value is dropped
 * the same way.
 */
export async function fetchHourlySamples(
  latitude: number,
  longitude: number,
  signal: AbortSignal,
  options?: AdapterOptions,
): Promise<HourlyForecast> {
  let url: URL;
  try {
    url = new URL("/v1/forecast", options?.baseUrl ?? FORECAST_BASE_URL);
  } catch {
    throw unavailable();
  }
  url.searchParams.set("latitude", String(roundCoordinate(latitude)));
  url.searchParams.set("longitude", String(roundCoordinate(longitude)));
  url.searchParams.set("hourly", HOURLY_VARIABLES);
  url.searchParams.set("wind_speed_unit", "kmh");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("timeformat", "unixtime");
  url.searchParams.set("forecast_days", "8");

  const parsed = forecastResponseSchema.safeParse(await getJson(url, signal));
  if (!parsed.success) throw unavailable();

  const { timezone, hourly } = parsed.data;
  const samples: HourlySample[] = [];
  try {
    hourly.time.forEach((seconds, index) => {
      const tempC = hourly.temperature_2m[index];
      const windKmh = hourly.wind_speed_10m[index];
      const gustKmh = hourly.wind_gusts_10m[index];
      const weatherCode = hourly.weather_code[index];
      if (tempC == null || windKmh == null || gustKmh == null || weatherCode == null) return;

      const precipProbability = hourly.precipitation_probability[index] ?? null;
      const windDirectionDeg = hourly.wind_direction_10m[index] ?? null;
      if (!isPlausibleRow({ tempC, windKmh, gustKmh, weatherCode, precipProbability, windDirectionDeg })) return;

      const local = toLocalDateTime(seconds * 1000, timezone);
      samples.push({
        date: local.date,
        hour: local.hour,
        tempC,
        windKmh,
        gustKmh,
        weatherCode,
        precipProbability,
        windDirectionDeg,
      });
    });
  } catch {
    // An unknown timezone name from the provider makes the timestamps unusable.
    throw unavailable();
  }

  return { timezone, samples };
}
