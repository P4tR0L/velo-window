/**
 * A real weather timeout through POST /api/ride-windows/search. The weather host never answers and rejects
 * only when the caller's abort signal fires, so the wait is real, about 8 s. The route must then answer
 * 502 WEATHER_UNAVAILABLE with no `windows` key and never ask the model, well inside the PRD's 10 s
 * response requirement. Only Date is faked (same clock as the other suites); performance.now() is not faked
 * and measures the elapsed time. The lower bound stops an instant stub rejection from passing as a
 * timeout. Kept in its own file so Vitest runs it in parallel with timeout-model.test.ts.
 */
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, vi } from "vitest";

import { hangUntilAborted, installFetchRouter, jsonResponse, type FetchRouter } from "../support/fetch-router";
import { chatCompletionWithContent, recommendationContent, recommendationEntry } from "../support/model-stub";
import { postSearch, THURSDAY_REQUEST } from "../support/route";

const WEDNESDAY_1400_UTC = new Date("2026-11-18T14:00:00.000Z");

const API_KEY = "test-key";

/** The PRD's response requirement, and the lower bound that proves the wait was a real timeout. */
const UPPER_BOUND_MS = 10_000;
const LOWER_BOUND_MS = 7_000;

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

describe("weather timeout through POST /api/ride-windows/search", () => {
  it("a weather host that never answers gives a 502 WEATHER_UNAVAILABLE with no windows in 7-10 s", async () => {
    // The model would answer `go` if it were asked: it must not be.
    active = installFetchRouter({
      weather: hangUntilAborted,
      model: () => jsonResponse(chatCompletionWithContent(recommendationContent([recommendationEntry(0)]))),
    });
    const router = active;

    const startedAt = performance.now();
    const result = await postSearch(THURSDAY_REQUEST, { apiKey: API_KEY });
    const elapsedMs = performance.now() - startedAt;

    assert.equal(result.response.status, 502);
    assert.ok(isRecord(result.body), "the 502 body is a JSON object");
    assert.ok(isRecord(result.body.error), "the 502 body has an error object");
    assert.equal(result.body.error.code, "WEATHER_UNAVAILABLE");
    assert.equal("windows" in result.body, false);
    assert.equal(result.text.includes('"verdict":'), false);
    assert.equal(router.weatherCalls.length, 1);
    assert.equal(router.modelCalls.length, 0);

    const weatherCall = router.weatherCalls[0];
    assert.ok(weatherCall);
    assert.ok(weatherCall.signal);
    assert.equal(weatherCall.signal.aborted, true);

    assert.ok(elapsedMs >= LOWER_BOUND_MS, `answered after ${elapsedMs} ms, which is not a real timeout`);
    assert.ok(elapsedMs < UPPER_BOUND_MS, `answered after ${elapsedMs} ms, over the 10 s requirement`);
  }, 15_000);
});
