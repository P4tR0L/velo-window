# Forecast Freshness and Provider Failure Tests Implementation Plan

## Overview

Rollout Phase 2 of `context/foundation/test-plan.md`: prove two risks with integration tests whose expected values do not come from the code under test.

- **Risk #2** — a stale, partial or implausible forecast is never offered as a rideable window.
- **Risk #4** — a weather failure gives `WEATHER_UNAVAILABLE` and a 502 with no window; an AI failure gives listed windows with a null recommendation and no verdict (HTTP 200 by design). Timeouts are real, not simulated.

Two small production changes are in scope (decided): an age proxy (reject a body whose earliest sample is not today's local date) and a plausibility rule (drop a row with an implausible value as if it were missing). Each goes red → green. The PRD's 3 h age limit itself stays a recorded gap, because Open-Meteo returns no issue time.

Order: risk priority first (test-plan §3 rationale: a wrong "go" is the worst outcome), so Risk #2 before Risk #4. Inside each risk, cost × signal: zero-production-change suites before the ones that need a fix or about 9 s of real waiting.

## Current State Analysis

- `searchRideWindows` accepts any body that has a sample for the current local date and hour (`ride-window-search.ts:125-128`). A two-day-old body that still covers now is accepted and a `go` window is offered (observed, research §A).
- `fetchHourlySamples` drops a row with a null temperature, wind, gust or weather code (`open-meteo.ts:106`); it has no range checks (`:22-48`). Negative wind, gust below wind, an unknown weather code, 500 % rain and direction 999° all become a `go` window (observed).
- The weather path already fails closed: every failure shape throws `WEATHER_UNAVAILABLE` (`open-meteo.ts:54-62`, `:95-96`), the route returns 502 (`search.ts:44-47`). No test covers it; the header of `open-meteo-samples.test.ts:9` points at a failure suite that does not exist.
- The AI path never throws (`ride-window-search.ts:56-100`). Phase 1's `ai-boundary.test.ts` covers 12 AI shapes at service level; the HTTP status of the route is untested.
- `fetch-router.ts` does not forward `init.signal`, so a hung handler hangs the search; fake `setTimeout` does not fire `AbortSignal.timeout` (observed). Real timeouts take about 8 s (weather) and 9 s (model).
- The `POST` handler is callable in Vitest Node. `vi.stubEnv("OPENROUTER_API_KEY", …)` reaches it: a spike on 2026-12-04 got HTTP 200, status `unavailable` and one model call for a model 500 (spike file deleted).
- Live Open-Meteo, Warsaw, 2026-12-04: with `forecast_days=8` and `timezone=auto` the first row is today's local midnight (192 rows); 0 of 192 rows had gust below wind; wind directions ran 6..360 (360 occurs); weather codes seen: 0, 1, 2, 3, 45, 51, 71, 73. One location, one moment; not a guarantee.
- The test builder `buildHourlyForecast` starts rows at UTC midnight. In UTC and in Europe/Warsaw that is the same local date as production's local midnight; in a zone west of UTC it would be the previous local day, so the suite stays on UTC and Warsaw.
- No `context/foundation/lessons.md` exists.

## Desired End State

`npm test` includes freshness and provider-failure suites that:

- reject (typed `WEATHER_UNAVAILABLE`, no model call) a body that does not cover now, or whose earliest sample is not today's local date;
- never offer a window built from a missing or implausible required value;
- show a 502, no windows and no AI call for every weather failure shape through the `POST` route, and a 200 with listed windows and no verdict for AI failures;
- prove real weather and model timeouts end the request within the PRD's 10 s response requirement.

`test-plan.md` §6.3 describes how to add the next provider-failure or stale-data test, and §6.6 records what Phase 2 left open.

Verified by: `npm test`, `npm run lint`, `npm run build`, the four `check:*` scripts, the red run for each production fix, and the mutation spot checks per phase.

### Key Discoveries:

- Staleness is "coverage of now" plus, after this plan, "starts today". A replayed body from earlier the same day cannot be detected: no issue time exists (research §A, live probe).
- A matcher slot needs samples at T and T+1; a dropped row makes the slots touching it forecast gaps, never matches (`match-windows.ts:113-121`, `:168-171`).
- `getJson` maps non-2xx, parse failure, rejected fetch and abort to `WEATHER_UNAVAILABLE`; the route's catch-all reports every other error as a weather outage too (`search.ts:44-47`).
- The weather budget is `AbortSignal.timeout(8000)`, the model budget `9000 − elapsed` with `Date` faked so it stays 9000 (`ride-window-search.ts:29-35`, `:87`, `:108`).
- Vitest's default test timeout is 5 s; real-wait tests need an explicit longer one (research §B).
- At service level a temperature of 999 is excluded by the heat hazard anyway, so it cannot prove plausibility there; temperature is asserted at the `fetchHourlySamples` level only.

## What We're NOT Doing

- No true 3 h age enforcement and no new age source (decided). The gap is recorded in test-plan §6.6; a same-day replay and a CDN replaying an old body are not covered or investigated.
- No client-side expiry, refresh or "still current" note change; no tests for `useRideWindowSearch` or `RideSearchResults` (no component renderer in the stack; test-plan §4 plans no e2e).
- No test and no change for the route's catch-all 502 on non-weather errors (decided): it is unreachable with only `fetch` stubbed, and the cookbook forbids mocking internal modules. Recorded in §6.6.
- No spy on `AbortSignal.timeout`; timeouts are real waits (decided).
- No repetition of Phase 1's 12 AI failure shapes; only the route-level status and the two shapes research marked uncovered (HTTP 429, truncated body).
- No auth or input-validation tests (test-plan Phase 3), no Astro Container API, no workerd runtime (`AbortSignal.timeout` and `Intl` in workerd stay unverified).
- No rejection of the whole body for one bad row (decided: drop the row).
- No pinning of today's permissive behaviour: the age and plausibility tests are written red first and are never inverted to match the current code.

## Implementation Approach

- **Seams**: service seam (`searchRideWindows` plus the `fetch` router) for freshness and plausibility; route seam (`POST` called directly with a `Request` and `locals.user`) for HTTP status and body. Only global `fetch` is stubbed; `rg "vi\.mock" tests` stays empty.
- **Controlled clock**: `vi.useFakeTimers({ toFake: ["Date"] })`, now = Wednesday 2026-11-18 14:00 UTC (as in Phase 1). Bodies are built relative to now through `startDate`, and the same body is also tested with the clock moved, so "now" cannot hide the coverage check.
- **Oracles**: expected outcomes are literals from the PRD, the Open-Meteo and WMO documentation (weather code list, percent and degree ranges) and the scenario. Never import a production range constant or call the function under test to build an expectation. A case never asserts a message string; it asserts the typed `code`, status, listed windows and call counts.
- **Red → green** for the two production changes (`/10x-tdd` fits phases 1 part B and 2). The red run is captured before the fix.
- **Cost × signal / AI-native**: no AI-native tool is on the critical path. The live Open-Meteo observations above are one-off manual checks dated 2026-12-04; re-check them if the request parameters change.

## Phase 1: Risk #2 staleness — coverage, missing values, age proxy

### Overview

Part A needs no production change; part B adds the age proxy. File: `tests/integration/forecast-freshness.test.ts`, service seam, `apiKey: null` for body-rejection cases and a model stub that answers `go` where a window must reach the model. Test contract:

- **Behavior asserted**: (A) a body that no longer covers now, or is empty, throws `WEATHER_UNAVAILABLE` with zero model calls; a missing required value at a target hour yields no window and a forecast-gap `noMatchMessage`, never a `go`; a missing rain probability stays `null` in the slot (not 0 %); a missing wind direction cannot raise the verdict above the full-headwind cap. (B) a body whose earliest sample is not today's local date is rejected, including a one-day-old body that covers now and the two-day-old body that is accepted with `go` today.
- **Regression caught**: dropping or loosening the current-hour check; coverage tied to the body instead of to now; a null coerced to a safe value; a required-field filter that stops dropping rows; the age proxy removed, or computed only from the post-fetch clock so a request crossing local midnight is wrongly rejected.
- **Research source**: research §A (code-path table, Summary 1–2, guidance check), `ride-window-search.ts:115-128`, `open-meteo.ts:100-119`, `match-windows.ts:113-135`, live probe 2026-12-04.
- **Edge/error/boundary**: body starting 2026-11-10 (ends before now); starting 2026-11-19 (no current-hour sample); empty `hourly` arrays; the valid body with the clock moved to 2026-11-26 14:00 UTC (past its last row); a valid-control body that must still offer one window; null weather code, temperature, wind and gust each on the 14:00 and 15:00 Thursday rows; a null only at the end sample (16:00) that excludes the slot; null precipitation probability and null direction kept; (B) bodies starting 2026-11-17 and 2026-11-16 (rejected); the request starting 23:59:59.500 UTC on Wednesday with the weather stub moving the clock to 00:00:00.500 Thursday and a body starting Wednesday (accepted, not stale); the existing Warsaw fall-back case in `dst-day.test.ts` must still pass unchanged.
- **Anti-pattern avoided**: no fixed "now" with a fixed body; the same body is run at two clocks. No case pins today's acceptance of an old body: those cases are red before part B. No `vi.mock`. No message-string assertions.

### Changes Required:

#### 1. Coverage and missing-value suite (part A)

**File**: `tests/integration/forecast-freshness.test.ts`

**Intent**: A `cases: Case[]` table (`{ name, run }`, as in `ai-boundary.test.ts`) through `searchRideWindows`, each case checking the typed outcome and the weather and model call counts. A control case with a fully valid body must offer exactly one window, so the rejection cases cannot pass vacuously.

**Contract**: Reuse `buildHourlyForecast` (`startDate`, `overrides` with `null`) and the router. Hand-build the empty-array body. Each case has a one-line comment stating the real-world scenario. Missing-direction case: wind 20 km/h, gust 24, limit 25, model says `go` → literal `caution` with `verdictAdjusted` true (null direction counts as a full headwind).

#### 2. Age proxy tests (part B, written red first)

**File**: `tests/integration/forecast-freshness.test.ts`

**Intent**: Add the one-day-old, two-day-old and midnight-crossing cases to the same table; run them before the fix and capture the failures.

**Contract**: The midnight case moves the clock from inside the weather handler (`vi.setSystemTime`), the same technique Phase 1 uses to exhaust the budget.

#### 3. The age proxy

**File**: `src/lib/services/ride-window-search.ts`

**Intent**: After computing the local `now`, reject a body whose earliest sample's local date is neither the local date of the request start nor of the fetch completion. This is a coverage-based stand-in for the 3 h limit, which Open-Meteo gives no data to enforce.

**Contract**: Throws `WeatherServiceError("WEATHER_UNAVAILABLE", …)` like the existing "out of date" branch; no new error code, no change to the response type or the route. A comment names what the proxy cannot detect (a same-day replay). `check:*` scripts, `dst-day.test.ts` and `ai-boundary.test.ts` must keep passing unchanged.

### Success Criteria:

#### Automated Verification:

- The two-day-old and one-day-old body cases fail before the age proxy and pass after it (red run observed and noted in the commit message)
- `npm test` exits 0 with the new freshness suite
- `npm run lint` exits 0
- `npm run check:windows` and `npm run build` exit 0
- `rg "vi\.mock" tests` returns nothing

#### Manual Verification:

- Mutation spot check, reverted afterwards: remove the current-hour check; make the age proxy use only the fetch-completion date; stop dropping rows with a null weather code. Each makes at least one named test fail

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Risk #2 plausibility — drop implausible rows (red → green)

### Overview

A row with an implausible value is dropped exactly like a missing one, so the hour becomes a forecast gap and never an offered window. Written red first at two layers: `fetchHourlySamples` (cheap, exact) and the service (proves no window). Test contract:

- **Behavior asserted**: no window is built from, or spans, a row with a negative wind or gust, a gust below the sustained wind, a rain probability outside 0–100, a direction outside 0–360, a weather code outside the documented set, or a temperature outside a physical range; documented values at the edges are still accepted, so valid forecasts are not shrunk; one bad hour leaves the other slots intact.
- **Regression caught**: plausibility removed or loosened; a too-narrow weather code set silently dropping valid (including hazard) rows; an off-by-one at 100 % or 360°; a bad row blanking the whole body instead of one hour.
- **Research source**: research §A (Summary 2, observed pass-through list), `open-meteo.ts:22-48`, `:100-119`; WMO weather interpretation codes as listed in the Open-Meteo documentation (the code list literal is copied from that documentation into the test with a source comment, not from the implementation); plan decision of 2026-12-04; live Warsaw sample for the 360° and gust ≥ wind facts.
- **Edge/error/boundary**: wind −0.1 (dropped) vs 0 (kept); gust 9.9 with wind 10 (dropped) vs gust 10 (kept); rain 100 (kept) vs 101 (dropped) and 0 (kept); direction 0 and 360 (kept) vs −1 and 361 (dropped) and 999; weather code 12345 and 4 (dropped) vs every documented code, including 95/96/99/56/57/66/67 (kept); temperature 999 and −999 at the sample level; bad row at 14:00 with the 14–16 request leaves window 15–16, bad row at 15:00 leaves none (verify against the matcher's slot rule while writing); null precipitation and null direction still kept (missing is not implausible).
- **Anti-pattern avoided**: the literals are not read from the new range constants; no test asserts that 500 % rain "passes through"; no whole-body rejection; temperature is not tested at service level where the heat rule would hide the result.

### Changes Required:

#### 1. Red tests first

**Files**: `tests/unit/open-meteo-samples.test.ts` (extend with a `describe` block), `tests/integration/forecast-plausibility.test.ts`

**Intent**: The unit block asserts which rows `fetchHourlySamples` returns for each value above; the integration file runs the same bad values on the target hours through `searchRideWindows` and asserts no window includes them and the model never sees them. Written and run first; every rejected-value case must fail against the current code.

**Contract**: Table-driven `it.each` with a `name`, the offending field and value and a literal expectation, as in §6.1. The documented weather code list is one literal array with its source named in a comment.

#### 2. The plausibility rule

**File**: `src/lib/weather/open-meteo.ts`

**Intent**: In the row loop, skip a row when any of the six values is present but implausible, in the same place and with the same effect as the existing null skip.

**Contract**: No change to the exported types or error codes. Ranges: wind and gust ≥ 0; gust ≥ wind; precipitation probability 0–100; direction 0–360 inclusive; weather code in the documented WMO set; temperature in a physical range and wind or gust below a generous physical ceiling (the implementer cites the source for these two bounds in a comment; tests probe them only with values far outside, such as ±999 °C and 1000 km/h). The gust ≥ wind rule is exact; the live sample showed no violation, and any real-world misfire only makes an hour a gap.

### Success Criteria:

#### Automated Verification:

- The rejected-value cases fail before the plausibility rule and pass after it (red run observed and noted in the commit message)
- `npm test` exits 0, including the freshness, plausibility and existing suites
- `npm run lint` exits 0
- `npm run check:windows`, `check:recommendations`, `check:route`, `check:saved-routes` and `npm run build` exit 0

#### Manual Verification:

- Mutation spot check, reverted afterwards: change the rain bound to `<= 101`; remove 99 from the accepted code set; drop the gust ≥ wind rule. Each makes at least one named test fail

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Risk #4 — provider failures through the route, and real timeouts

### Overview

Test the weather and AI failure paths at the HTTP seam, then prove real timeouts. Files: `tests/integration/provider-failure.test.ts` (fast), `tests/integration/timeout-weather.test.ts` and `tests/integration/timeout-model.test.ts` (about 8–9 s each, separate files so Vitest runs them in parallel). Test contract:

- **Behavior asserted**: for every weather failure the route returns 502 with `error.code` `WEATHER_UNAVAILABLE`, no `windows` key, exactly one weather call (no retry) and zero model calls. For every AI failure the route returns 200 with the windows listed, `recommendationStatus` typed, every `recommendation` null, the model called once (proving the key reached the route) and no `"verdict":` in the raw response text. A real weather hang gives the 502 body in about 8 s; a real model hang gives a 200 with the window, null recommendation and status `unavailable` in about 9 s; both well inside 10 s.
- **Regression caught**: a weather error returned as 200 or as an empty window list; a failure shape no longer mapped (non-2xx accepted, `{error:true}` accepted, mismatched series accepted); a retry or an AI call after a weather failure; the abort signal no longer passed to a call, or a budget raised past 10 s; an AI failure shown as a verdict or as a route error.
- **Research source**: research §B (weather and AI path, timeout mechanics, existing coverage), Summary 3–6, `open-meteo.ts:54-62`, `search.ts:20-47`, `ride-window-search.ts:56-100`, `:108`, `:115`; probe observations 2026-12-04 (8008 ms, 9004 ms).
- **Edge/error/boundary**: weather: HTTP 500; 429; 200 non-JSON; 200 `{ error: true, reason }`; 200 with series of different lengths; 200 without `hourly`; 200 with an unknown time-zone name; 200 with empty arrays (out of date); rejected `fetch`; real hang. AI: HTTP 500; 429; truncated body; rejected `fetch`; real hang. Controls: a valid forecast with a valid `go` answer returns 200 and one `go` window (proves the harness can succeed). Elapsed real time has a lower bound (so an instant stub rejection cannot pass as a timeout) and the PRD's 10 s upper bound.
- **Anti-pattern avoided**: no assertion of status 200 alone and no assertion of an error message; the weather cases assert body shape and call counts. Phase 1's AI shapes (not JSON, wrong count, duplicate index, blank content, budget exhaustion, no key) are not repeated; only the route status and the two uncovered shapes are added. No spy on platform timers.

### Changes Required:

#### 1. Route test helper

**File**: `tests/support/route.ts`

**Intent**: One helper that calls the real `POST` handler with a JSON `Request`, a stub `locals.user`, and an optional model API key set through `vi.stubEnv`.

**Contract**: Returns the `Response`, its parsed body and its raw text. Tests call `vi.unstubAllEnvs()` in `afterEach` next to the router `restore()`. A case that expects a model call asserts `router.modelCalls.length === 1`, so a key that never reached the handler fails the test instead of passing silently.

#### 2. Signal-aware router

**File**: `tests/support/fetch-router.ts`

**Intent**: Forward `init.signal` into the recorded call and export a `hangUntilAborted(call)` handler that rejects with an `AbortError` when the signal aborts. Existing handlers and tests are unaffected.

**Contract**: `RecordedCall` gains `signal: AbortSignal | null`. `hangUntilAborted` rejects immediately with a plain error if the call has no signal, so a missing signal fails fast instead of hanging the suite.

#### 3. Failure suite

**File**: `tests/integration/provider-failure.test.ts`

**Intent**: A `cases: Case[]` table for the weather and AI failures above, plus the success control, through the route seam.

**Contract**: Each weather case asserts status 502, `error.code`, absence of `windows`, `weatherCalls.length === 1`, `modelCalls.length === 0`. Each AI case asserts status 200, the typed status literal (HTTP failures and unparsable bodies are `unavailable`, observed 2026-12-04), one window with `recommendation: null`, `modelCalls.length === 1` and no `"verdict":` in the raw text.

#### 4. Timeout suites

**Files**: `tests/integration/timeout-weather.test.ts`, `tests/integration/timeout-model.test.ts`

**Intent**: One test each: the weather handler (or the model handler) is `hangUntilAborted`; the route is called; the timeout is real. `Date` is faked (the forecast must cover now, and it keeps the model budget at 9000 ms); `performance.now()` is not faked and measures the elapsed time.

**Contract**: Explicit per-test timeout of 15 000 ms. Weather: 502 body as above, elapsed between 7 000 ms and 10 000 ms. Model: 200 with one window, `recommendation: null`, status `unavailable`, no `"verdict":`, elapsed between 8 000 ms and 10 000 ms, and the recorded model signal is aborted.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0 with the three new files; the two timeout files run in parallel and add about 9 s of wall clock
- `npm run lint` exits 0
- Every weather case asserts a 502 body without `windows` and zero model calls, and every AI case asserts a null `recommendation`; `rg "vi\.mock" tests` returns nothing
- `npm run build` exits 0

#### Manual Verification:

- Mutation spot check, reverted afterwards: accept a non-2xx weather answer in `getJson`; return 200 with an empty window list when the weather fails; stop passing `signal` to the weather `fetch`; raise `SEARCH_TIMEOUT_MS` to 12000. Each makes at least one named test fail

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 4: Cookbook and known-gap notes

### Overview

Capture what shipped so the next phase and the next agent reuse the pattern. Test contract: no new tests; this phase documents phases 1–3.

- **Behavior asserted**: n/a (documentation).
- **Regression caught**: a future provider-failure or freshness test written from scratch with a mocked internal module, a fixed "now" or an asserted error string; a reader mistaking the age proxy for the PRD's 3 h limit.
- **Research source**: this plan's decisions and research §A, §B, §D.
- **Edge/error/boundary**: n/a.
- **Anti-pattern avoided**: no file:line anchors copied into `test-plan.md`; no edit to §2 or §1 (backports belong to `/10x-test-plan`); no claim that the 3 h limit is enforced.

### Changes Required:

#### 1. Cookbook §6.3

**File**: `context/foundation/test-plan.md`

**Intent**: Replace the "TBD" bullet in §6.3 with the patterns that shipped.

**Contract**: §6.3 states: build bodies relative to the controlled now and run the same body at two clocks; one `startDate`/`overrides` table per missing or implausible value, with the control case that must succeed; the route seam (`POST` with a stub `locals.user`, `vi.stubEnv` for the key, `vi.unstubAllEnvs()` in cleanup, assert the model call count so the key is proven); assert the typed `code`, status, body shape and call counts, never message text; the signal-aware `hangUntilAborted` handler, `Date`-only fake clock and `performance.now()` bounds for real timeouts with an explicit test timeout, separate files per timeout; red → green for a production fix.

#### 2. Known gaps §6.6

**File**: `context/foundation/test-plan.md`

**Intent**: Append a "Phase 2 — forecast freshness and provider failure" block to §6.6.

**Contract**: Records: the 3 h age limit is not enforced (no issue time from the provider); only the "starts today" proxy exists, so a same-day replay and a CDN replaying an old body are unprotected and unverified; plausibility ranges, the one-location live check of 2026-12-04 and the gust ≥ wind rule that may misfire; the route's catch-all 502 masks internal errors as weather outages and is unreachable with only `fetch` stubbed; the client hook and results panel are untested and the panel never expires its result (display age is unenforced); workerd `AbortSignal.timeout` behaviour is untested (tests run in Node); the real-wait tests add about 9 s of wall clock.

### Success Criteria:

#### Automated Verification:

- `rg "TBD — see §3 Phase 2" context/foundation/test-plan.md` returns nothing
- `npx prettier --check context/foundation/test-plan.md` exits 0
- `npm test` and `npm run lint` exit 0

#### Manual Verification:

- A reader unfamiliar with the phase can add a new stale-data case and a new provider-failure case by following §6.2 and §6.3 alone

---

## Testing Strategy

### Unit Tests:

- Row-level plausibility at `fetchHourlySamples`: every field, both sides of each documented bound, the documented weather code list.

### Integration Tests:

- Service seam: coverage and missing-value staleness, the age proxy including the midnight crossing, plausibility on target hours.
- Route seam: every weather failure shape, AI failure status and body, a success control.
- Real timeouts: weather about 8 s, model about 9 s.

### Manual Testing Steps:

1. Run each phase's mutation spot check, then revert it; the named test must fail while the mutation is in place.
2. Capture the red run before each production fix.
3. Run `npm test` under Node 22.14.0.

## Performance Considerations

Everything except the two timeout files runs in milliseconds. The timeout files take about 8 s and 9 s of real time and run in parallel, so `npm test` grows by about 9 s locally and in CI.

## Migration Notes

None. The age proxy and the plausibility rule only turn previously accepted bodies and rows into `WEATHER_UNAVAILABLE` or a forecast gap; the API response type, error codes and client are unchanged. For real Open-Meteo bodies (first row today's local midnight, plausible values) behaviour is unchanged.

## References

- Related research: `context/changes/testing-forecast-failure/research.md`
- Test plan: `context/foundation/test-plan.md` (§2 risks #2, #4; §3 Phase 2; §6 cookbook)
- Freshness gate: `src/lib/services/ride-window-search.ts:115-128`
- Weather adapter: `src/lib/weather/open-meteo.ts:22-62`, `:95-119`
- Route mapping: `src/pages/api/ride-windows/search.ts:20-47`
- Router and builder: `tests/support/fetch-router.ts`, `tests/support/forecast.ts`
- Phase 1 patterns: `tests/integration/ai-boundary.test.ts`, `tests/integration/dst-day.test.ts`
- PRD: `context/foundation/prd.md:43`, `:104`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Risk #2 staleness — coverage, missing values, age proxy

#### Automated

- [x] 1.1 The two-day-old and one-day-old body cases fail before the age proxy and pass after it (red run observed and noted in the commit message) — 634d5ae
- [x] 1.2 `npm test` exits 0 with the new freshness suite — 634d5ae
- [x] 1.3 `npm run lint` exits 0 — 634d5ae
- [x] 1.4 `npm run check:windows` and `npm run build` exit 0 — 634d5ae
- [x] 1.5 `rg "vi\.mock" tests` returns nothing — 634d5ae

#### Manual

- [x] 1.6 Mutation spot check, reverted afterwards: remove the current-hour check; make the age proxy use only the fetch-completion date; stop dropping rows with a null weather code. Each makes at least one named test fail — 634d5ae

### Phase 2: Risk #2 plausibility — drop implausible rows (red → green)

#### Automated

- [x] 2.1 The rejected-value cases fail before the plausibility rule and pass after it (red run observed and noted in the commit message) — a92247d
- [x] 2.2 `npm test` exits 0, including the freshness, plausibility and existing suites — a92247d
- [x] 2.3 `npm run lint` exits 0 — a92247d
- [x] 2.4 `npm run check:windows`, `check:recommendations`, `check:route`, `check:saved-routes` and `npm run build` exit 0 — a92247d

#### Manual

- [x] 2.5 Mutation spot check, reverted afterwards: change the rain bound to `<= 101`; remove 99 from the accepted code set; drop the gust ≥ wind rule. Each makes at least one named test fail — a92247d

### Phase 3: Risk #4 — provider failures through the route, and real timeouts

#### Automated

- [x] 3.1 `npm test` exits 0 with the three new files; the two timeout files run in parallel and add about 9 s of wall clock — 84297fe
- [x] 3.2 `npm run lint` exits 0 — 84297fe
- [x] 3.3 Every weather case asserts a 502 body without `windows` and zero model calls, and every AI case asserts a null `recommendation`; `rg "vi\.mock" tests` returns nothing — 84297fe
- [x] 3.4 `npm run build` exits 0 — 84297fe

#### Manual

- [x] 3.5 Mutation spot check, reverted afterwards: accept a non-2xx weather answer in `getJson`; return 200 with an empty window list when the weather fails; stop passing `signal` to the weather `fetch`; raise `SEARCH_TIMEOUT_MS` to 12000. Each makes at least one named test fail — 84297fe

### Phase 4: Cookbook and known-gap notes

#### Automated

- [x] 4.1 `rg "TBD — see §3 Phase 2" context/foundation/test-plan.md` returns nothing — ba42364
- [x] 4.2 `npx prettier --check context/foundation/test-plan.md` exits 0 — ba42364
- [x] 4.3 `npm test` and `npm run lint` exit 0 — ba42364

#### Manual

- [x] 4.4 A reader unfamiliar with the phase can add a new stale-data case and a new provider-failure case by following §6.2 and §6.3 alone — ba42364
