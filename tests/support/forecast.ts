/**
 * Open-Meteo hourly forecast body for tests.
 * Defaults match the research appendix: 15 °C, 10 km/h, gust 20, code 1, 0 % rain, wind from 270°.
 * Rows are unix hours. Overrides are keyed by local date and hour in `timezone`.
 */
import { toLocalDateTime } from "@/lib/weather/local-time";

export const FORECAST_DEFAULTS = {
  tempC: 15,
  windKmh: 10,
  gustKmh: 20,
  weatherCode: 1,
  precipProbability: 0,
  windDirectionDeg: 270,
} as const;

const HOURS_PER_DAY = 24;
const DEFAULT_DAYS = 8;

export interface ForecastHourOverride {
  tempC?: number | null;
  windKmh?: number | null;
  gustKmh?: number | null;
  weatherCode?: number | null;
  precipProbability?: number | null;
  windDirectionDeg?: number | null;
}

export interface HourlyForecastBody {
  timezone: string;
  hourly: {
    time: number[];
    temperature_2m: (number | null)[];
    wind_speed_10m: (number | null)[];
    wind_gusts_10m: (number | null)[];
    weather_code: (number | null)[];
    precipitation_probability: (number | null)[];
    wind_direction_10m: (number | null)[];
  };
}

/** Local key `YYYY-MM-DDTHH` (hour unpadded), the same shape the matcher uses. */
export function forecastHourKey(date: string, hour: number): string {
  return `${date}T${hour}`;
}

export interface BuildForecastOptions {
  /** IANA name written on the body and used to place overrides. Defaults to UTC. */
  timezone?: string;
  /** UTC midnight of the first row, `YYYY-MM-DD`. Defaults to the Wednesday before 2026-11-19. */
  startDate?: string;
  /** Whole days of hourly rows. Defaults to 8, matching `forecast_days`. */
  days?: number;
  /** Per-hour replacements keyed by `forecastHourKey` in `timezone`. */
  overrides?: Readonly<Record<string, ForecastHourOverride>>;
}

function utcMidnightSeconds(startDate: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  const yearText = match?.[1];
  const monthText = match?.[2];
  const dayText = match?.[3];
  if (yearText === undefined || monthText === undefined || dayText === undefined) {
    throw new Error(`Invalid forecast start date: ${startDate}`);
  }
  return Math.floor(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)) / 1000);
}

function seriesValue(override: number | null | undefined, fallback: number): number | null {
  return override === undefined ? fallback : override;
}

/** Eight days of hourly unix rows, unless `days` says otherwise, with optional local-hour overrides. */
export function buildHourlyForecast(options: BuildForecastOptions = {}): HourlyForecastBody {
  const timezone = options.timezone ?? "UTC";
  const startDate = options.startDate ?? "2026-11-18";
  const days = options.days ?? DEFAULT_DAYS;
  const overrides = options.overrides ?? {};
  const startSeconds = utcMidnightSeconds(startDate);
  const count = days * HOURS_PER_DAY;

  const time: number[] = [];
  const temperature_2m: (number | null)[] = [];
  const wind_speed_10m: (number | null)[] = [];
  const wind_gusts_10m: (number | null)[] = [];
  const weather_code: (number | null)[] = [];
  const precipitation_probability: (number | null)[] = [];
  const wind_direction_10m: (number | null)[] = [];

  for (let index = 0; index < count; index++) {
    const seconds = startSeconds + index * 3600;
    const local = toLocalDateTime(seconds * 1000, timezone);
    const key = forecastHourKey(local.date, local.hour);
    const override = Object.hasOwn(overrides, key) ? overrides[key] : undefined;
    time.push(seconds);
    temperature_2m.push(seriesValue(override === undefined ? undefined : override.tempC, FORECAST_DEFAULTS.tempC));
    wind_speed_10m.push(seriesValue(override === undefined ? undefined : override.windKmh, FORECAST_DEFAULTS.windKmh));
    wind_gusts_10m.push(seriesValue(override === undefined ? undefined : override.gustKmh, FORECAST_DEFAULTS.gustKmh));
    weather_code.push(
      seriesValue(override === undefined ? undefined : override.weatherCode, FORECAST_DEFAULTS.weatherCode),
    );
    precipitation_probability.push(
      seriesValue(override === undefined ? undefined : override.precipProbability, FORECAST_DEFAULTS.precipProbability),
    );
    wind_direction_10m.push(
      seriesValue(override === undefined ? undefined : override.windDirectionDeg, FORECAST_DEFAULTS.windDirectionDeg),
    );
  }

  return {
    timezone,
    hourly: {
      time,
      temperature_2m,
      wind_speed_10m,
      wind_gusts_10m,
      weather_code,
      precipitation_probability,
      wind_direction_10m,
    },
  };
}
