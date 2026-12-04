# Forecast Freshness and Provider Failure Tests — Plan Brief

> Full plan: `context/changes/testing-forecast-failure/plan.md`
> Research: `context/changes/testing-forecast-failure/research.md`

## What & Why

Rollout Phase 2 of the test plan proves two risks. Risk #2: a stale, partial or implausible forecast is never offered as a rideable window. Risk #4: a weather failure gives a clear 502 with no window, an AI failure gives listed windows with no verdict, and real timeouts end the request inside the PRD's 10 s. Two small production fixes come with it, each red then green.

## Starting Point

The freshness check is only "the body has a sample for the current hour". A two-day-old body that still covers now is accepted with `go`, and negative wind, 500 % rain or an unknown weather code also produce a `go` window. The weather side already fails closed (502) but nothing tests it, and there is no way to test a real timeout because the fetch stub drops the abort signal.

## Desired End State

`npm test` rejects bodies that do not cover now or do not start today, never builds a window from a missing or implausible value, and proves every weather and AI failure shape through the real `POST` route plus two real timeouts (about 8 s and 9 s). The test plan's §6.3 and §6.6 describe how to write the next such test and what stays unprotected.

## Key Decisions Made

| Decision            | Choice                                                                                                                    | Why (1 sentence)                                                                                           | Source   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | -------- |
| 3 h age limit       | Add an age proxy first: reject a body whose earliest sample is not today's local date; the 3 h limit stays a recorded gap | Open-Meteo gives no issue time, but the first row is always today's local midnight (live check 2026-12-04) | Plan     |
| Implausible values  | Production change first: drop the row like a missing value                                                                | Same fail-closed path as nulls; one bad hour does not blank the week                                       | Plan     |
| Timeouts            | Real waits with a signal-aware stub, two files in parallel (about 9 s wall)                                               | Proves an actual abort without spying on platform APIs                                                     | Plan     |
| Route catch-all 502 | Record in §6.6, no test, no change                                                                                        | Unreachable with only `fetch` stubbed; the cookbook forbids internal mocks                                 | Plan     |
| AI-failure guidance | "No partial result" becomes "windows listed, no verdict, no `go`" (HTTP 200 by design)                                    | The 200 with null recommendations is the designed degradation                                              | Research |
| Seam                | Service seam for freshness, `POST` route for status and body                                                              | The handler is callable in Node and `vi.stubEnv` reaches it                                                | Research |
| Phase order         | Risk #2 first (coverage, then age, then plausibility), then Risk #4                                                       | Test-plan §3: a wrong "go" is the worst outcome                                                            | Plan     |

## Scope

**In scope:** freshness and plausibility tests and fixes, route-level failure suite, real timeout tests, test-plan §6.3 and §6.6.

**Out of scope:** true 3 h enforcement, client expiry or hook tests, the catch-all 502, repeating Phase 1's AI shapes, auth and input tests (test-plan Phase 3), workerd.

## Architecture / Approach

Only global `fetch` is stubbed, never an internal module. Bodies are built relative to a controlled "now" and the same body is run at two clocks, so "now" cannot hide the coverage check. Expected values are literals (PRD, Open-Meteo and WMO docs, the scenario), never production constants. Assertions use typed codes, status, body shape and call counts, not message strings.

## Phases at a Glance

| Phase                            | What it delivers                                                   | Key risk                                                  |
| -------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------- |
| 1. Risk #2 staleness             | Coverage and missing-value suite, then the age proxy (red → green) | A request crossing local midnight wrongly rejected        |
| 2. Risk #2 plausibility          | Row-drop rule for implausible values (red → green)                 | A range table that drops valid rows (weather codes, 360°) |
| 3. Risk #4 failures and timeouts | `POST` route failure suite, signal-aware router, two real timeouts | About 9 s added to `npm test`; flaky bounds               |
| 4. Cookbook                      | §6.3 patterns and §6.6 known gaps                                  | Overstating the age proxy as the 3 h limit                |

**Prerequisites:** Phase 1 of the test plan (runner, support helpers) is complete; Node 22.
**Estimated effort:** about 4 sessions, one per phase.

## Open Risks & Assumptions

- The age proxy cannot see a body replayed within the same day; whether a CDN can replay one is unverified.
- The Open-Meteo facts (first row is local midnight, gust ≥ wind, direction up to 360) come from one location on 2026-12-04.
- `gust ≥ wind` compares a previous-hour maximum with an instantaneous value and may rarely drop a valid hour (it becomes a gap, never an unsafe window).
- Tests run in Node, not workerd, so the worker's `AbortSignal.timeout` is unverified.

## Success Criteria (Summary)

- A body that is old, empty, or has a missing or implausible required value never produces a window, and a rejected body never reaches the model.
- Every weather failure and real hang gives a 502 with no window; every AI failure and hang gives a 200 with windows, no verdict and no `"verdict":` anywhere.
- A rider never sees a `go` that comes from stale or impossible data.
