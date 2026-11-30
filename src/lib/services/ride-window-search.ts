import type {
  LocalNow,
  RecommendationStatus,
  RecommendedWindow,
  RideCriteria,
  RideWindow,
  RideWindowSearchResponse,
} from "../../types.ts";
import { compassPoint } from "../recommendation/compass.ts";
import {
  DEFAULT_RECOMMENDATION_MODEL,
  RecommendationError,
  requestRecommendations,
} from "../recommendation/openrouter.ts";
import { buildRecommendationPrompt } from "../recommendation/prompt.ts";
import { distanceKm, initialBearingDeg } from "../route/geometry.ts";
import { applyServerVerdict } from "../route/verdict-guard.ts";
import type { RideSearchRequest } from "../schemas/ride-search-request.ts";
import { describeNoMatch } from "../weather/describe-no-match.ts";
import { toLocalDateTime } from "../weather/local-time.ts";
import { findRideWindows } from "../weather/match-windows.ts";
import { fetchHourlySamples } from "../weather/open-meteo.ts";
import { WeatherServiceError } from "../weather/weather-service-error.ts";

export { WeatherServiceError } from "../weather/weather-service-error.ts";
export type { WeatherServiceErrorCode } from "../weather/weather-service-error.ts";

/** Deadline for the forecast call, to stay within the 10 s requirement. */
const SEARCH_TIMEOUT_MS = 8000;

/** Total budget, from the start of the search, within which the recommendation step must finish. */
const TOTAL_BUDGET_MS = 9000;

/** The recommendation step is skipped when less than this is left of the total budget. */
const MIN_RECOMMENDATION_MS = 2000;

export interface SearchOptions {
  recommendation?: { apiKey?: string; model?: string };
}

interface RouteSummary {
  distanceKm: number;
  outboundBearingDeg: number;
}

interface RecommendationOutcome {
  windows: RecommendedWindow[];
  status: RecommendationStatus | null;
}

/** Trimmed value, or `undefined` when it is missing or blank. */
function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

/**
 * Add an AI recommendation to each matched window. Never throws: any failure leaves every
 * `recommendation` null and reports a typed status. After a successful parse, each verdict is
 * the worse of the model's verdict and the server cap. The prompt gets the windows, the criteria
 * and the route summary, never coordinates.
 */
async function recommendForWindows(
  windows: RideWindow[],
  criteria: RideCriteria,
  route: RouteSummary,
  startedAt: number,
  options: SearchOptions["recommendation"],
): Promise<RecommendationOutcome> {
  if (windows.length === 0) return { windows: [], status: null };

  const withoutRecommendation = (status: RecommendationStatus): RecommendationOutcome => ({
    windows: windows.map((window) => ({ ...window, recommendation: null })),
    status,
  });

  const apiKey = nonEmpty(options?.apiKey);
  const remainingMs = TOTAL_BUDGET_MS - (Date.now() - startedAt);
  if (!apiKey || remainingMs < MIN_RECOMMENDATION_MS) return withoutRecommendation("unavailable");

  try {
    const recommendations = await requestRecommendations({
      apiKey,
      model: nonEmpty(options?.model) ?? DEFAULT_RECOMMENDATION_MODEL,
      prompt: buildRecommendationPrompt({ windows, criteria, route }),
      windowCount: windows.length,
      signal: AbortSignal.timeout(remainingMs),
    });
    return {
      windows: windows.map((window, index) => {
        const ai = recommendations[index];
        const capped = applyServerVerdict(ai.verdict, window.slots, route.outboundBearingDeg, criteria.maxWindKmh);
        return { ...window, recommendation: { ...ai, ...capped } };
      }),
      status: "ok",
    };
  } catch (error) {
    return withoutRecommendation(error instanceof RecommendationError ? error.code : "unavailable");
  }
}

/** Fetch the forecast at the route start and find ride windows for one search. */
export async function searchRideWindows(
  request: RideSearchRequest,
  options?: SearchOptions,
): Promise<RideWindowSearchResponse> {
  const startedAt = Date.now();
  const signal = AbortSignal.timeout(SEARCH_TIMEOUT_MS);

  const { start, turnaround } = request.route;
  const legKm = distanceKm(start, turnaround);
  const outboundBearingDeg = initialBearingDeg(start, turnaround);
  const route: RouteSummary = { distanceKm: legKm, outboundBearingDeg };

  const forecast = await fetchHourlySamples(start.latitude, start.longitude, signal);
  const fetchedAt = new Date();

  let now: LocalNow;
  try {
    now = toLocalDateTime(fetchedAt.getTime(), forecast.timezone);
  } catch {
    throw new WeatherServiceError("WEATHER_UNAVAILABLE", "Weather data is currently unavailable.");
  }

  const hasCurrentHour = forecast.samples.some((sample) => sample.date === now.date && sample.hour === now.hour);
  if (!hasCurrentHour) {
    throw new WeatherServiceError("WEATHER_UNAVAILABLE", "The weather forecast is out of date.");
  }

  const criteria: RideCriteria = {
    isoWeekday: request.isoWeekday,
    startHour: request.startHour,
    endHour: request.endHour,
    maxWindKmh: request.maxWindKmh,
    minTempC: request.minTempC,
  };
  const result = findRideWindows({ samples: forecast.samples, criteria, now });
  const recommended = await recommendForWindows(result.windows, criteria, route, startedAt, options?.recommendation);

  return {
    location: {
      label: `Out-and-back, ${legKm.toFixed(1)} km each way, heading ${compassPoint(outboundBearingDeg)}`,
      timezone: forecast.timezone,
    },
    fetchedAt: fetchedAt.toISOString(),
    targetDate: result.targetDate,
    windows: recommended.windows,
    recommendationStatus: recommended.status,
    noMatchMessage:
      result.windows.length === 0 ? describeNoMatch(result.noMatchReasons, criteria, result.targetDate) : null,
  };
}
