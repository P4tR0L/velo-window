/**
 * A real model timeout through POST /api/ride-windows/search. The weather answers at once with a valid
 * forecast; the model host never answers and rejects only when the caller's abort signal fires, so the
 * wait is real, about 9 s. The route must still answer 200 with the window listed, a null recommendation,
 * status `unavailable` and no verdict, well inside the PRD's 10 s response requirement. Only Date is
 * faked (the forecast must cover now, and it keeps the model budget at its full length); performance.now()
 * is not faked and measures the elapsed time. The lower bound stops an instant stub rejection from passing
 * as a timeout. Kept in its own file so Vitest runs it in parallel with timeout-weather.test.ts.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import { hangUntilAborted, installFetchRouter, jsonResponse, type FetchRouter } from "../support/fetch-router";
import { buildHourlyForecast } from "../support/forecast";
import { postSearch, THURSDAY_REQUEST } from "../support/route";

const WEDNESDAY = "2026-11-18";
const WEDNESDAY_1400_UTC = new Date("2026-11-18T14:00:00.000Z");

const API_KEY = "test-key";

/** The PRD's response requirement, and the lower bound that proves the wait was a real timeout. */
const UPPER_BOUND_MS = 10_000;
const LOWER_BOUND_MS = 8_000;

let active: FetchRouter | undefined;

beforeEach(() => {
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

describe("model timeout through POST /api/ride-windows/search", () => {
  it("a model host that never answers gives a 200 with the window, a null recommendation and status unavailable in 8-10 s", async () => {
    const forecast = buildHourlyForecast({ timezone: "UTC", startDate: WEDNESDAY });
    active = installFetchRouter({
      weather: () => jsonResponse(forecast),
      model: hangUntilAborted,
    });
    const router = active;

    const startedAt = performance.now();
    const result = await postSearch(THURSDAY_REQUEST, { apiKey: API_KEY });
    const elapsedMs = performance.now() - startedAt;

    assert.equal(result.response.status, 200);
    assert.ok(isRecord(result.body), "the 200 body is a JSON object");
    assert.equal(result.body.recommendationStatus, "unavailable");
    assert.ok(Array.isArray(result.body.windows), "the 200 body lists windows");
    assert.equal(result.body.windows.length, 1);
    const window: unknown = result.body.windows[0];
    assert.ok(isRecord(window));
    assert.equal(window.date, "2026-11-19");
    assert.equal(window.startHour, 14);
    assert.equal(window.endHour, 16);
    assert.equal(window.recommendation, null);
    assert.equal(result.text.includes('"verdict":'), false);
    assert.equal(router.weatherCalls.length, 1);
    assert.equal(router.modelCalls.length, 1);

    const modelCall = router.modelCalls[0];
    assert.ok(modelCall);
    assert.ok(modelCall.signal);
    assert.equal(modelCall.signal.aborted, true);

    assert.ok(elapsedMs >= LOWER_BOUND_MS, `answered after ${elapsedMs} ms, which is not a real timeout`);
    assert.ok(elapsedMs < UPPER_BOUND_MS, `answered after ${elapsedMs} ms, over the 10 s requirement`);
  }, 15_000);
});
