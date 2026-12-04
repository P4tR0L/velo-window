---
date: 2026-12-04T23:32:09+01:00
researcher: Patryk Kaczmarek
git_commit: 5f03d052bf3fa3fecf23448e46adb7520674c2e5
branch: main
repository: velo-window
topic: "Test-plan Phase 2: forecast freshness and completeness (Risk #2) and weather/AI provider failure (Risk #4)"
tags: [research, testing, forecast-freshness, provider-failure, open-meteo, openrouter, timeout, vitest]
status: complete
last_updated: 2026-12-04
last_updated_by: Patryk Kaczmarek
---

# Research: Phase 2 — forecast freshness (Risk #2) and provider failure (Risk #4)

**Date**: 2026-12-04T23:32:09+01:00
**Researcher**: Patryk Kaczmarek
**Git Commit**: 5f03d052bf3fa3fecf23448e46adb7520674c2e5 (working tree: `context/foundation/test-plan.md` modified, `context/changes/testing-forecast-failure/` untracked; no source changes)
**Branch**: main
**Repository**: velo-window

## Research Question

Ground rollout Phase 2 of `context/foundation/test-plan.md` (change `testing-forecast-failure`). For Risk #2 (a stale or wrong forecast shown as a rideable window) and Risk #4 (a weather or AI provider failure or timeout gives an empty or optimistic result instead of a clear error): ground the real failure path in code, verify or correct the response guidance, locate existing tests, name the cheapest useful layer, and flag speculative risks and misleading evidence.

## Summary

1. **Risk #2: the 3-hour freshness limit is not implemented anywhere, and the forecast age cannot be observed.** The PRD requires data "no older than 3 hours at time of display" (`context/foundation/prd.md:104`). On the inspected path (`searchRideWindows`), the only freshness test is "the forecast has a sample for the current local hour" (`src/lib/services/ride-window-search.ts:125-128`). `fetchedAt` is the server clock when the weather call returned (`:116`, `:145`), not a provider timestamp. A live call to Open-Meteo (2026-12-04) returned the keys `elevation, generationtime_ms, hourly, hourly_units, latitude, longitude, timezone, timezone_abbreviation, utc_offset_seconds` and no `Cache-Control` or `Age` header: there is no model-run or issue time to compare against. **Observed (probe, controlled clock, stubbed `fetch`):** a body whose rows start two days before "now" is accepted and a window with a `go` verdict is offered. The plan's guidance "a forecast older than the freshness limit … is not offered" therefore cannot be proven for age by any test that goes through the real code: it would fail today, and the response body carries no age to assert on. It is provable only for **coverage-based staleness** (rows that no longer cover now or the target day).
2. **Risk #2: "missing" is guarded, "implausible" is not.** Missing required values (temperature, wind, gust, weather code) drop the row (`src/lib/weather/open-meteo.ts:106`), and a slot with a missing start or end sample is excluded, never assumed safe (`src/lib/weather/match-windows.ts:117-121`). There is no range validation. **Observed:** negative sustained wind (-10 km/h), gust below sustained wind (20 vs 5), an unknown weather code (12345), precipitation 500 % and wind direction 999° each still produce an offered window with a `go` verdict and the value passed through to the slot. Extreme temperatures (999, -999) are excluded only because they trip the heat hazard and the minimum-temperature rule, not because they are recognised as implausible.
3. **Risk #4: the weather side already fails closed; nothing tests it.** Every weather failure shape tried became `WeatherServiceError("WEATHER_UNAVAILABLE")` (`open-meteo.ts:55-62`, `:95-96`); the route maps it to HTTP 502 with a fixed body (`src/pages/api/ride-windows/search.ts:44-47`) and the client shows an error state, not a result (`src/components/hooks/useRideWindowSearch.ts:68-71`). No test in `tests/` covers a weather non-2xx, malformed body, rejected fetch or timeout; the header of `tests/unit/open-meteo-samples.test.ts:9` points at a "failure-mapping suite" that does not exist (inspected scope: `rg` over `tests/` and `scripts/`).
4. **Risk #4: the guidance "no partial result" is wrong for the AI provider, by design.** On AI failure the service returns HTTP 200 with the matched windows listed, every `recommendation` null, and a typed `recommendationStatus` (`ride-window-search.ts:72-75`, `:97-99`). **Observed through the real `POST` handler:** model HTTP 500 gives status 200. "A final 200 means it worked" is false in the sense the plan intends only for the weather path (it is a 502 there); for the AI path the 200 is intentional degradation, and the protection to prove is "windows listed, no verdict, no `"verdict":` key". Phase 1's `ai-boundary.test.ts` already covers 12 AI failure cases at service level, so Phase 2 must not repeat them.
5. **Timeouts are the real gap for Risk #4, and the current stub cannot exercise them.** `fetch-router.ts` does not pass the abort signal to handlers (`tests/support/fetch-router.ts:50-72`), so a handler that never resolves hangs the search (observed: still pending after 2 s). `vi.useFakeTimers({ toFake: ["Date", "setTimeout"] })` does not fire `AbortSignal.timeout` (observed: `aborted` stayed false after advancing 9000 ms). With an abort-aware fetch stub and real time, **observed:** a hung weather call rejects `WEATHER_UNAVAILABLE` after 8008 ms; a hung model call resolves with `recommendationStatus: "unavailable"`, one window, `recommendation` null after 9004 ms.
6. **The `POST` handler can be called directly in the Vitest Node runtime.** `import("@/pages/api/ride-windows/search")` resolves `astro:env/server` under the existing `vitest.config.ts`; calling `POST({ request, locals: { user } })` returned the 502 body for a weather 500 and a 200 body for a model 500 (observed). This gives HTTP-status assertions without the experimental Astro Container API (test-plan §4 leaves that to Phase 3).

## Detailed Findings

### A. Risk #2 — what "fresh" and "complete" mean in code

- **Request**: 8 days of hourly data in local time, `timezone=auto`, `timeformat=unixtime`, six hourly variables (`open-meteo.ts:7-8`, `:88-93`). No `current`, no model-run field is requested.
- **Response schema** accepts any finite numbers or nulls per series and only checks that the six series have the same length as `time` (`open-meteo.ts:22-48`). No range, monotonic-time or minimum-row checks (inspected: the whole file).
- **Row drop**: a row with null temperature, wind, gust or weather code is skipped; null precipitation probability and wind direction are kept as null (`open-meteo.ts:100-119`). The UI prints "n/a" for null rain (`RideSearchResults.tsx:69`); a null wind direction makes the verdict cap treat the wind as a full headwind (`src/lib/route/verdict-guard.ts:25-28`).
- **Freshness gate**: after the fetch, `now` is the local time of `fetchedAt`; if no sample matches the current local date and hour, the search throws `WEATHER_UNAVAILABLE` ("The weather forecast is out of date.") (`ride-window-search.ts:115-128`). Observed outcomes with `now` = Wed 2026-11-18 14:00 UTC:

| Stubbed body | Outcome (observed) |
| --- | --- |
| rows start 2026-11-18 (baseline) | 1 window, `go` |
| rows start 2026-11-16 (two days old, still covers now and Thursday) | 1 window, `go` — **accepted** |
| rows start 2026-11-10 (end before the target day and before now) | throws `WEATHER_UNAVAILABLE` |
| rows start 2026-11-19 (no sample for the current hour) | throws `WEATHER_UNAVAILABLE` |
| `hourly` arrays empty | throws `WEATHER_UNAVAILABLE` (out of date) |
| weather code null on the 14:00 target hours only | 0 windows, `noMatchMessage` "Forecast data is missing …" |

- **What a "stale" body means to this code**: only a body that no longer covers now. A cached or replayed body that still covers now and the target hour is indistinguishable from a fresh one. Whether Cloudflare or an intermediary can serve such a body is **unresolved**: the code sets no `cf` cache options (`rg "cf:|cache" src` found only `Cache-Control: no-store` on saved-route responses, `src/pages/api/saved-routes/[id].ts:93`, `src/lib/services/saved-routes-http.ts:21`), and the live response carried no cache headers.
- **Slot-level completeness** (matcher): a slot needs a sample at T and at T+1 (`match-windows.ts:113-121`); missing ones count as `forecast-gap` and the no-match message says so (`src/lib/weather/describe-no-match.ts:33-34`). With no evaluable slot, "forecast-gap" is reported, never a match (`match-windows.ts:168-171`). The DST duplicate-hour case belongs to Phase 1 (already fixed and tested in `tests/integration/dst-day.test.ts`).
- **Display**: the card prints "Forecast fetched at <time>" from `fetchedAt` (`RideSearchResults.tsx:122`) and, when the AI is down, the note "The weather above is still current." (`RideSearchResults.tsx:11-12`). Both are statements about fetch time, not forecast age. The results panel keeps showing a successful result with no refresh or expiry, so the NFR "no older than 3 h at time of display" is not enforced on the client either (inspected: `useRideWindowSearch.ts` and `RideSearchResults.tsx`; no timer or age logic found).
- **Guidance check**:
  - "A 200 from the weather API means the data is fresh and complete" — **confirmed false**: a 200 with a two-day-old window, or with implausible numbers, is accepted (observed, table above and Summary 2).
  - "Avoid a fixed 'now' that hides the age check" — **partly moot**: the fake `Date` is what makes `now` deterministic; the age check this guards against does not exist. A fixed `now` is still required so a body offset relative to `now` is repeatable.
  - "Forecast older than the freshness limit is not offered" — **cannot be proven today** (Summary 1). It needs either a product decision plus a production check, or a reduced oracle (coverage only).

### B. Risk #4 — provider failure and timeout

- **Weather path**: `getJson` turns a rejected `fetch`, a non-2xx status, a body read or JSON parse failure, and an abort into `WEATHER_UNAVAILABLE` (`open-meteo.ts:54-62`); a schema mismatch does the same (`:95-96`); an unknown time zone does too (`:120-122`). **Observed** (stubbed `fetch`, each throws `WeatherServiceError` with code `WEATHER_UNAVAILABLE` from `searchRideWindows`): status 500; status 429; status 200 with a non-JSON body; status 200 with `{ error: true, reason }`; status 200 with series of different lengths; rejected `fetch`. A live request with latitude 999 returns HTTP 400 with `{ "reason": …, "error": true }`, which the non-2xx rule covers.
- **Route mapping**: `searchRideWindows` throws; the handler returns 502 `{ error: { code: "WEATHER_UNAVAILABLE", message } }` for a `WeatherServiceError` and for **any other thrown error** (`search.ts:44-47`). A programming error in the service is therefore reported to the client as a weather outage (inference from the code; not exercised).
- **Client**: `response.ok && isSearchResponse(data)` is required for success; any other outcome, including a network error or a 200 without `windows`, becomes the `WEATHER_UNAVAILABLE` error state (`useRideWindowSearch.ts:40-44`, `:68-75`), rendered as `role="alert"` without any window (`RideSearchResults.tsx:163-168`). This hook has no test and no component renderer exists in the stack; a Node integration test cannot cover it, and §4 plans no e2e.
- **AI path**: `recommendForWindows` never throws; any failure returns each window with `recommendation: null` and a typed status (`ride-window-search.ts:56-100`). Skip conditions: no or blank key, or less than 2000 ms of the 9000 ms budget left (`:77-79`). The request uses `AbortSignal.timeout(remainingMs)` (`:87`); the weather call uses `AbortSignal.timeout(8000)` (`:108`, `:115`).
- **Existing coverage of the AI path** (`tests/integration/ai-boundary.test.ts`): not JSON, wrong count, duplicate and out-of-range index, blank and missing content, provider `error` body, HTTP 500, rejected `fetch`, no key, blank key, exhausted budget — all assert a typed status, listed windows, null recommendation, no `"verdict":` key and the model call count. **Not covered**: a model answer that is HTTP 429 or a truncated JSON body (observed: both give `unavailable`, same code path as the covered 500 and blank cases), a real abort by timeout, and the HTTP status of the route.
- **Timeout mechanics** (observed): a weather stub that never resolves hangs the search because the router discards the abort signal; fake `setTimeout` does not trigger `AbortSignal.timeout`; real-time runs with an abort-aware stub take about 8.0 s (weather) and about 9.0 s (model, since the faked `Date` keeps `remainingMs` at 9000). Vitest's default per-test timeout is 5 s, so such tests need an explicit longer timeout.
- **Guidance check**:
  - "The final status is 200, so the request worked" — **confirmed false**, with the nuance in Summary 4: the weather failure is a 502, the AI failure is a deliberate 200 with null recommendations. The test must assert the response body and the call counts, not just the status.
  - "No partial result" — **needs rewording** for the AI side: a listed window without a verdict is the designed degraded result and is already pinned in Phase 1. The invariant to keep is "no verdict, no `go`".
  - "Avoid asserting an error message string" — **fits**: the typed `code` and `recommendationStatus` carry the behavior; the messages are fixed constants.

### C. Existing tests and support

- `tests/unit/open-meteo-samples.test.ts` covers the row mapping, dropped rows and the unknown time zone through `fetchHourlySamples`; no non-2xx, malformed-body or reject case.
- `tests/integration/ai-boundary.test.ts` and `dst-day.test.ts` use the service seam, `Date`-only fake timers and the host router (see test-plan §6.2).
- `tests/support/forecast.ts` has no option to produce a body with a different start relative to "now" other than `startDate`, which is enough (used in the probe); `overrides` can express nulls but not a whole-body malformed shape, so those bodies are built by hand (as in `open-meteo-samples.test.ts`).
- `tests/support/fetch-router.ts` does not forward `init.signal`; handler signature is `(call: RecordedCall)` (`fetch-router.ts:46-50`).

### D. Layer recommendation

- **Cheapest useful layer**: integration through `searchRideWindows` with the existing `fetch` router and fake `Date`, as the plan states. Add the route handler (`POST`) as a second seam for the HTTP status and body cases, since the handler is callable in Node (observed). Unit tests on `fetchHourlySamples` are an acceptable cheaper layer for pure shape failures, but they do not prove "no window offered".
- **Timeouts**: one cheap option, not verified, is to spy on `AbortSignal.timeout` to capture the requested durations (8000 and the remaining budget) and return an already-aborted signal; this keeps the test fast without mocking an internal module. The alternative is real-time tests (about 17 s in total) with a signal-aware router extension. Both are choices for `/10x-plan`.

## Code References

- `src/lib/services/ride-window-search.ts:29-35` - timeout, total budget and minimum model budget constants
- `src/lib/services/ride-window-search.ts:56-100` - `recommendForWindows`, null recommendation and typed status on any AI failure
- `src/lib/services/ride-window-search.ts:108-128` - weather call with 8 s signal, `fetchedAt`, current-hour freshness gate
- `src/lib/services/ride-window-search.ts:140-151` - response shape (`fetchedAt`, `recommendationStatus`, `noMatchMessage`)
- `src/lib/weather/open-meteo.ts:22-48` - response schema (no range checks)
- `src/lib/weather/open-meteo.ts:54-62` - `getJson` maps network, status, parse and abort failures
- `src/lib/weather/open-meteo.ts:100-119` - row drop on missing required values
- `src/lib/weather/match-windows.ts:113-135` - missing sample is a gap, hazards and limits close the run
- `src/lib/weather/describe-no-match.ts:33-34` - forecast-gap message
- `src/lib/recommendation/openrouter.ts:70-115` - model call, abort signal, status and content checks
- `src/pages/api/ride-windows/search.ts:20-47` - route: 401, 400, 200, 502 catch-all
- `src/components/hooks/useRideWindowSearch.ts:49-75` - client success and error states
- `src/components/ride-search/RideSearchResults.tsx:10-12`, `:122`, `:163-168` - "still current" note, fetched-at line, error alert
- `tests/support/fetch-router.ts:46-72` - router (no signal forwarded)
- `context/foundation/prd.md:43`, `:104` - freshness requirement

## Architecture Insights

- Failures are translated at the edges into two typed vocabularies: `WeatherServiceError("WEATHER_UNAVAILABLE")` for the weather path (fatal to the request, 502) and `RecommendationStatus` for the AI path (non-fatal, 200).
- Freshness is treated as "coverage of now", a cheap proxy that works for an empty or lapsed body and cannot see replayed data. The matcher is strict about missing samples (never assume safe) but permissive about values.
- The one 8 s plus 9 s budget design keeps a worst-case search near 9 s of waiting (observed: 9004 ms for a hung model call after an instant weather response), within the 10 s NFR on the inspected path.

## Historical Context (from prior changes)

- `context/archive/2026-11-17-ride-window-search/plan.md:182`, `:190` - the weather adapter contract: any non-2xx, timeout, network or schema failure is `WEATHER_UNAVAILABLE`; a missing current-hour sample raises `WEATHER_UNAVAILABLE` (supported by the code and the probe).
- `context/changes/testing-runner-ai-boundary/research.md:140` - states the budget branch could only be reached by advancing the faked clock inside the weather stub (done in Phase 1, `exhaustRecommendationBudget`).
- `context/changes/testing-runner-ai-boundary/change.md` and test-plan §6.6 - Phase 1 pinned AI failure shapes and the DST gap; known gaps there (rain, crosswind gusts) are not freshness-related.
- Hot-spot evidence: test-plan §2 cites `src/lib/weather` (4 commits in 30 days). `git log --since=2026-11-04 -- src/lib/weather` limited to five entries returned five, including Phase 1's DST fix `87cb6f0`, so the count is now at least 5. Churn is a weak likelihood signal; the risk comes from the PRD, not from the churn. The failure surface for Risk #4 also includes `src/lib/recommendation`, `src/pages/api/ride-windows` and `src/components/hooks`, which the cited hot-spot directory does not name.

## Related Research

- `context/changes/testing-runner-ai-boundary/research.md` - Phase 1 research (runner, AI boundary, window matching)

## Open Questions

1. **Is the 3 h freshness limit to be enforced?** It is a stated NFR and Guardrail, and no code or response field implements it. `/10x-plan` needs a decision: (a) add a production check first (what is the age source, given Open-Meteo returns no issue time: server fetch time cannot show it, so a check would need an upstream timestamp such as `current.time`, or a sanity rule on row coverage), then test it; or (b) limit Phase 2 to coverage-based staleness and record the age gap in test-plan §6.6 as a known, unprotected gap, as Phase 1 did for prompt-only rules.
2. **Should implausible values be rejected or just characterised?** Today they flow through to windows and verdicts. A test that pins "rejected" fails until a validation rule exists; a test that pins the current behavior would document a defect as correct (the oracle problem). A decision and a literal plausible range (from the PRD or an outside source) are needed.
3. **Timeout strategy** (spy on `AbortSignal.timeout` versus a signal-aware router with real waits, about 17 s).
4. **Does the route's catch-all 502 for non-`WeatherServiceError` errors need a test or a change?** It masks internal errors as weather outages.
5. **Whether a CDN or intermediary can replay an old Open-Meteo body** in production is unverified (no cache control set in code; none seen on one live response).
6. Worker `Intl` and workerd `AbortSignal.timeout` behavior are untested here (tests run in Node), the same limit noted for Phase 1.
