# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-12-05

## 1. Strategy

Tests follow three non-negotiable principles for this project:

1. **Cost × signal.** The cheapest test that gives a real signal for the
   risk wins. Do not promote to e2e because e2e "feels safer." Do not put a
   vision model on top of a deterministic check that already catches the
   regression.
2. **User concerns are first-class evidence.** Risks anchored in "the
   team is worried about X, and the failure would surface somewhere in
   <area>" carry the same weight as PRD lines or hot-spot data.
3. **Risks are scenarios, not code locations.** This plan documents _what
   could fail_ and _why we believe it's likely_ — drawn from documents,
   interview, and codebase _signal_ (churn, structure, test base). It does
   NOT claim to know which line owns the failure. That knowledge is
   produced by `/10x-research` during each rollout phase. If the plan and
   research disagree about where the failure lives, research is the
   ground truth.

Hot-spot scope used for likelihood weighting: `src`, `supabase` (last 30
days, 61 commits in the repo; scope confirmed 2026-12-04).

Test-base profile: **growing, server-side only**. A Vitest runner is
configured (`npm test`). As of 2026-12-05 it runs 15 test files (8 unit, 7
integration) with 321 tests (counted with a read-only `vitest run`), plus 4
support helper files. They cover the AI boundary, forecast freshness and
plausibility, provider failure and timeouts, and the route seam, with only
the network edge stubbed. The four script-based checks (pure logic) still
run in CI next to the runner until §3 Phase 3 replaces them. There are no
browser, component, or authorization tests yet.

## 2. Risk Map

The top failure scenarios this project must protect against, ordered by
risk = impact × likelihood. Risks are failure scenarios in user / business
terms, not test names. The Source column cites the _evidence that surfaced
this risk_ — never a specific file as "where the failure lives" (that is
research's job, see §1 principle #3).

| #   | Risk (failure scenario)                                                                                                                                                                            | Impact | Likelihood | Source (evidence — not anchor)                                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | The AI assessment says "go" or "caution" in conditions beyond the rider's limits or in dangerous weather, or malformed model output reaches the user as a normal result                            | High   | High       | interview Q3, Q4; PRD Guardrails and FR-003; roadmap M-03 changes the assessment inputs                                                                                        |
| 2   | A stale or wrong forecast is shown as a rideable window                                                                                                                                            | High   | Medium     | interview Q1; PRD Guardrails and NFR (forecast no older than 3h); hot-spot dir `src/lib/weather` (4 commits/30d)                                                               |
| 3   | A signed-in user can read, edit, or delete another user's saved routes                                                                                                                             | High   | Medium     | PRD US-02 and Access Control; two saved-route migrations under `supabase/migrations`; roadmap M-03 adds new stored data                                                        |
| 4   | When the weather or AI provider is down or slow, the user gets an empty or optimistic result instead of a clear error                                                                              | Medium | Medium     | PRD FR-002 Socrates note; PRD NFR (10 s response); interview Q1                                                                                                                |
| 5   | Unauthenticated or malformed requests reach the paid weather and AI calls (resource abuse, server-side validation parity)                                                                          | Medium | Medium     | PRD Access Control and NFR; tech-stack `has_ai: true`; hot-spot dir `src/pages` (7 commits/30d)                                                                                |
| 6   | Window matching drifts at criterion boundaries or in local time, so a shown slot violates the rider's criteria                                                                                     | High   | Low        | PRD US-01 acceptance criteria; existing script checks already defend the pure logic; hot-spot dir `src/lib/weather`                                                            |
| 7   | A planner change breaks the core flow in the browser (sign in, place start and turnaround, search, see windows and assessment or a clear error, save a route), or makes key map elements invisible | High   | High       | user directive 2026-12-05; hot-spot dir `src/components/ride-search` (33 commits/30d); the §6.6 Phase 2 note that the client hook and results panel are untested; interview Q2 |

Scoring follows the rubric: High = user loses access or data, or a
safety-relevant failure is publicly visible, and the area changes weekly
or has burned us; Medium = feature degrades with a workaround; Low =
cosmetic. Outage of an upstream provider itself belongs to observability,
not a test; risk #4 covers only how this app behaves when that happens.
Row numbers are stable ids, not a sort order; #7 was reframed on 2026-12-05
and keeps its id.

### Risk Response Guidance

| Risk | What would prove protection                                                                                                                               | Must challenge                                                                           | Context `/10x-research` must ground                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Likely cheapest layer                                                                                                           | Anti-pattern to avoid                                                                                                                                                               |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #1   | Any model output that is malformed, over-optimistic, or contradicts the weather or hazard data never reaches the user as "go"                             | "A successful schema parse means the verdict is safe." "Prompt wording is the guard."    | Where model output is validated and overridden; what the user sees on rejection; the external boundary to the model provider                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | integration with the model stubbed at the network edge, plus unit tests on the guard rules                                      | Expected values copied from the guard code; asserting only the happy path                                                                                                           |
| #2   | A forecast older than the freshness limit, or with missing or implausible values, is not offered as a window                                              | "A 200 from the weather API means the data is fresh and complete."                       | Where forecast age and sample completeness are determined; what is displayed; time source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | integration with the weather provider stubbed at the network edge and a controlled clock                                        | Mocking internal modules; a fixed "now" that hides the age check                                                                                                                    |
| #3   | User B gets no data and no mutation on user A's route through every verb (read, list, update, delete)                                                     | "Being logged in equals owning the resource." "App-layer filtering makes RLS optional."  | Auth and session shape; where ownership is enforced at app layer and in database policies, per operation and role                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | integration against the endpoints, plus a policy check against a local database if feasible                                     | Testing only as the owner; mocking the database client                                                                                                                              |
| #4   | A provider failure or timeout produces a clear error state, with no partial result and no fabricated "go"                                                 | "The final status is 200, so the request worked."                                        | Error translation per provider; the client-visible error surface; timeout behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | integration with the network stub in failure and slow modes                                                                     | Happy-path-only; asserting an error message string instead of the behavior                                                                                                          |
| #5   | Signed-out and out-of-range requests are rejected before any external call is made                                                                        | "The UI form validates, so the server doesn't need to."                                  | How API routes are protected (middleware and per-route); server-side request validation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | integration asserting the external stub was never called                                                                        | Asserting on the schema definition itself; over-mocking the middleware                                                                                                              |
| #6   | Each criterion's boundary value, and a local-time or DST-edge slot, gives the correct match result                                                        | "The existing script checks cover everything."                                           | The time-zone source; inclusive versus exclusive bounds; how the existing checks derive expected values                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | unit, ported from the existing script checks                                                                                    | Oracles lifted from the implementation                                                                                                                                              |
| #7   | A signed-in user completes the flow and sees the right windows or a visible error state; expected values are literals from the forecast the test supplies | "Integration tests on the service mean the UI works." "Page loads means the flow works." | How an E2E controls the server-side weather and AI calls (browser interception cannot stub them; intended direction is an env-overridable base URL per provider plus time-relative stub servers, each production change approved in `/10x-e2e`); how the sign-in test user is created (local Supabase through Docker, never the hosted `velo-window-test` project); whether map tiles are stubbed; what the DOM exposes (one fixed sentence per error code, so the E2E proves "an alert shows" and the typed code stays with the integration tests); where map element colors originate and the tile color a contrast check would assume | a few E2E specs, one per risk-bearing flow, not per page; a token or contrast check for marker visibility if that is sufficient | E2E where an integration test would catch it; live-provider flakiness; asserting message text; screenshot snapshots; expected values taken from the response the test just received |

## 3. Phased Rollout

Each row is a discrete rollout phase that will open its own change folder
via `/10x-new`. Status moves left-to-right through the values below; the
orchestrator updates Status as artifacts appear on disk.

| #   | Phase name                                  | Goal (one line)                                                                                                                          | Risks covered     | Test types                               | Status      | Change folder                                 |
| --- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ---------------------------------------- | ----------- | --------------------------------------------- |
| 1   | Runner bootstrap and AI-boundary protection | Add the runner, port the existing script checks into it, and prove no malformed or over-optimistic model output reaches the user as "go" | #1, #6            | unit + integration                       | complete    | `context/changes/testing-runner-ai-boundary/` |
| 2   | Forecast freshness and provider failure     | Prove stale, partial, or failed forecast and AI calls never look like a rideable window                                                  | #2, #4            | integration                              | complete    | `context/changes/testing-forecast-failure/`   |
| 3   | Planner E2E in the browser                  | Finish the planner E2E (setup, signed-out gate and signed-in search-and-save already exist): cover the provider-outage alert and the assessment facet, decide marker visibility, and make `npm test` the CI gate in place of the `check:*` steps | #7, cross-cutting | e2e + gates                              | change opened | `context/changes/testing-planner-e2e/`        |
| 4   | Authorization and input boundary            | Prove ownership isolation on saved routes and rejection of unauthenticated or invalid requests before any external call                  | #3, #5            | integration (plus database policy check) | not started | —                                             |

Status vocabulary (fixed — parser literals): `not started`, `change opened`,
`researched`, `planned`, `implementing`, `complete`.

Order rationale: the order was set by the user on 2026-12-05; it is not
ranked by risk score. Safety risks (#1, #2) came first because the product
deadline is close and a wrong "go" is the worst outcome, and Phase 1 also
bootstrapped the runner. The browser E2E for the core planner flow (Phase 3)
then runs before authorization. As a result, authorization (#3, High ×
Medium) and unauthenticated-request protection (#5) stay unprotected longer.
This is a trade the user accepted.

Phase 3 scope note (2026-12-06): Playwright setup (`4fa2b0d`), the
signed-out gate and the signed-in search-and-save spec (`dbf4446`) landed
outside the change chain, before this phase's change folder existed. The
user chose to keep Phase 3 open with the goal narrowed to the remaining
items; research starts from the existing specs and does not redo them.

## 4. Stack

The classic test base for this project. AI-native tools (if any) carry a
`checked:` date so future readers can see which lines need re-verification.

| Layer                      | Tool                                                                                                                            | Version         | Notes                                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| unit + integration         | Vitest                                                                                                                          | ^5.1.2          | Runs in Node through `getViteConfig()` with `configFile: false` (config in `vitest.config.ts`); tests live in `tests/unit`, `tests/integration`, `tests/support`; the four `check:*` script checks stay until §3 Phase 3 |
| endpoint testing           | none yet — see Phase 4                                                                                                          | n/a             | Astro Container API (experimental) renders endpoints with a custom `Request`; research decides whether it fits the Cloudflare adapter setup                                                                              |
| API mocking (network edge) | global `fetch` stub, no library                                                                                                 | n/a             | Stubbed per URL host through `tests/support/fetch-router.ts` for the weather and model providers; no MSW; never mock internal modules                                                                                    |
| e2e                        | Playwright, set up and authored through `/10x-e2e-setup` and `/10x-e2e`; `playwright-cli` generates specs — checked: 2026-12-05 | n/a until setup | Not installed as of 2026-12-05; verify first. The runner (`@playwright/test`) is not a dependency yet; its version is filled only after setup. Covers risk #7 in §3 Phase 3                                              |
| accessibility              | none                                                                                                                            | n/a             | Not covered by a risk in this rollout                                                                                                                                                                                    |

**Stack grounding tools (current session):**

- Docs: Context7 — resolved Vitest and Astro; confirmed `getViteConfig()` for Vitest and the Container API for endpoint testing; checked: 2026-12-04
- Search: not available in current session (no Exa.ai or search MCP exposed); checked: 2026-12-04
- Runtime/browser: Context7 (`/microsoft/playwright-cli`) — `playwright-cli` is an authoring tool that emits Playwright TypeScript (plan, generate, heal); tests run with `npx playwright test`, not through `npm test`. No Playwright dependency exists in the repo and CI has no browser step; checked: 2026-12-05
- Provider/platform: not available in current session for Supabase or Cloudflare; only a git-host MCP is exposed and it does not apply; checked: 2026-12-04

Use docs MCPs for current framework and library APIs and setup details.
Do not use them to infer code failure anchors; those belong in per-phase
`/10x-research`.

## 5. Quality Gates

The full set of gates that must pass before a change reaches production.
"Required after §3 Phase <N>" means the gate is enforced once that rollout
phase lands; before that, the gate is `planned`.

| Gate                                         | Where      | Required?                                                                | Catches                                                                |
| -------------------------------------------- | ---------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| lint                                         | local + CI | required (wired)                                                         | syntactic, type-aware, and UI-contract drift                           |
| build                                        | CI         | required (wired)                                                         | SSR build and config breakage                                          |
| script checks (pure logic)                   | CI         | required (wired); replaced by the runner in §3 Phase 3                   | logic regressions in matching, hazards, geometry, schemas, prompt      |
| unit + integration                           | local + CI | required after §3 Phase 1                                                | AI-guard and matching regressions                                      |
| provider-failure and freshness integration   | CI         | required after §3 Phase 2                                                | stale or failed forecast shown as a window                             |
| authorization and input-boundary integration | CI         | required after §3 Phase 4                                                | cross-user access, unauthenticated or invalid calls reaching providers |
| planner core-flow E2E                        | local      | planned (local-only; CI promotion decided after the first spec is green) | a planner change breaking sign-in-to-save in the browser               |
| planner marker-visibility check              | CI on PR   | optional after §3 Phase 3                                                | invisible map elements                                                 |

CI has no browser, Docker or Supabase step today, which is why the E2E gate
starts local-only.

## 6. Cookbook Patterns

How to add new tests in this project. Each sub-section is filled in once
the relevant rollout phase ships; before that, the sub-section reads
"TBD — see §3 Phase <N>."

### 6.1 Adding a unit test

- **Run**: `npm test` (`vitest run`, Node runtime). One file:
  `npx vitest run tests/unit/<name>.test.ts`. No secrets or env needed.
- **Where and naming**: `tests/unit/<subject>.test.ts`, one file per
  behaviour area (for example `verdict-guard`, `local-time`). Only files
  matching `tests/**/*.test.ts` run. Tests live outside `src/`, so the
  UI-contract colour-literal lint does not apply to them.
- **Imports**: import `describe`, `it` (and `vi`, `afterEach` when needed)
  explicitly from `vitest`; there are no globals. Import code under test
  with the `@/` alias (`@/lib/route/verdict-guard`), never relative paths
  into `src/`. Assertions use `assert` from `node:assert/strict`.
- **Table-driven cases**: define a typed `rows` array with a `name` field,
  then `it.each(rows)("$name", (row) => { … })`. Give each row a one-line
  comment that states the real-world scenario and why the expected value
  follows (for example "gust 25.5 head-on, limit 25 → strictly over → no-go").
  To add a case, append a row. The table in `verdict-guard.test.ts` is the
  model.
- **Literal oracles**: expected values are literals derived from the PRD,
  the rider's limits, physical geometry or an outside source (a time-zone
  database, not `Intl` inside the test). Never import a rule constant, or
  call the function under test, to build an expectation. The one allowed
  exception is a single test that pins a constant to its literal value
  (`CAUTION_HEADWIND_SHARE` equals `0.75`, in `route.test.ts`); keep it to
  that one place.
- **Exact boundaries only where the cosine is exact**: wind speed × |cos|
  carries float error at non-axis angles (60° gives
  `50.000000000000014`). Assert an exact threshold only for wind 0° or
  180° from the route axis. Off-axis rows stay at least 1 km/h away from
  any threshold.
- **Boundary and failure coverage**: each rule gets both sides of its
  limit, and each verdict gets a row where the result must come out worse
  than the input. No happy-path-only tables.
- **Ported script checks**: the four `scripts/check-*.ts` files are ported
  as `cases: Case[]` arrays of `{ name, run }` driven by one
  `it(name, run)` loop (`route`, `recommendations`, `window-matching`,
  `saved-routes`). Keep that shape when extending a ported file; new cases
  go in a separate `describe` block so the diff against the script stays
  mechanical.

### 6.2 Adding an integration test

- **Seam**: call the exported service from
  `@/lib/services/ride-window-search`, as
  `searchRideWindows(request, { recommendation: { apiKey } })`, and stub
  only global `fetch`. Never
  `vi.mock` an internal module (`rg "vi\.mock" tests` stays empty). Files
  go in `tests/integration/<subject>.test.ts`; the model of the pattern is
  `ai-boundary.test.ts`.
- **Support helpers** (`tests/support`, import with relative paths such as
  `../support/fetch-router`):
  - `fetch-router.ts` — `installFetchRouter({ weather, model })` replaces
    `fetch` and dispatches by host. Each handler gets the recorded call and
    returns a `Response` (use `jsonResponse(body, status)`); return a
    rejected promise to simulate a network failure. It returns
    `{ weatherCalls, modelCalls, restore }`. Unknown hosts reject.
  - `forecast.ts` — `buildHourlyForecast` takes the options
    `timezone`, `startDate`, `days` and `overrides` and builds an
    Open-Meteo-shaped body (8 days of hourly unix rows, defaults 15 °C, 10 km/h, gust 20, code 1, 0 % rain, wind from
    270°). `overrides` are keyed by `forecastHourKey(date, hour)` in the
    forecast's own time zone and replace any of `tempC`, `windKmh`,
    `gustKmh`, `weatherCode`, `precipProbability`, `windDirectionDeg`
    (`null` models a missing value). Two rows share a key on a DST
    fall-back day; edit the row in `hourly` directly there.
  - `model-stub.ts` — `recommendationEntry(windowIndex, overrides)` and
    `recommendationContent(entries)` build a schema-valid answer;
    `chatCompletionWithContent(content)`, `chatCompletionMissingContent()`
    and `chatCompletionProviderError(content)` wrap it or produce the
    malformed shapes.
- **Fake clock**: in `beforeEach`, `vi.useFakeTimers({ toFake: ["Date"] })`
  then `vi.setSystemTime(<instant>)`; in `afterEach`, `vi.useRealTimers()`.
  Fake only `Date`: `AbortSignal.timeout` stays on the real clock and the
  weather stub answers immediately. Pick a "now" whose current local hour
  has a sample in the forecast and whose target day is in range (the
  suite uses Wednesday 14:00 UTC for a Thursday window). To exhaust the
  time budget, call `vi.setSystemTime` from inside the weather handler.
- **Cleanup**: keep the router in a module variable and call
  `active?.restore()` from `afterEach`, so a failing test cannot leak the
  stub into the next one.
- **Table of scenarios**: a `cases: Case[]` array of `{ name, run }`, one
  async `run` per scenario, driven by `it(name, run)`. Add a scenario by
  appending a case. Build the forecast from helpers, call `searchWith`
  (the suite's local wrapper that installs the router and runs the
  search), assert, then check call counts.
- **Assert behaviour and call counts, not message strings**: check the
  typed `recommendationStatus`, that each window is still listed with its
  forecast, that `recommendation` is `null` (or the literal expected
  `{ verdict, verdictAdjusted }`), that no `"verdict":` key appears on a
  failed answer, and `router.weatherCalls.length` /
  `router.modelCalls.length`. Never assert error text. "Skipped" means a
  model call count of 0.
- **Invariant helper**: every case also runs one check (`assertCalls` in
  `ai-boundary.test.ts`, local to that file) against the raw forecast with
  its own literal hazard limits (gust 60, heat 35, codes
  95/96/99/56/57/66/67), over both the returned windows and the windows in
  the recorded model prompt. Copy or extend it instead of re-deriving
  limits from the rule constants.
- **Cover failure shapes, not just the happy path**: for any new provider
  edge, one case per shape (not JSON, wrong count, duplicate or
  out-of-range index, blank or missing content, provider `error` body,
  non-2xx, rejected `fetch`, missing key, exhausted budget), and one case
  that must come out worse than the stubbed input.

### 6.3 Adding a test for a provider failure or stale-data case

- **Start from §6.2**: same service seam, host router, `Date`-only fake
  clock and per-test cleanup. This section adds the freshness and
  plausibility tables, the route seam and real timeouts. Models of the
  pattern: `forecast-freshness.test.ts`, `forecast-plausibility.test.ts`,
  `provider-failure.test.ts`, `timeout-weather.test.ts`,
  `timeout-model.test.ts` in `tests/integration`.
- **Build bodies relative to the controlled now**: `buildHourlyForecast`
  with `startDate` set from the fake "now" (a Wednesday 14:00 UTC clock, a
  Thursday request). Run the same body at two clocks (the valid body again
  with the clock moved past its last row), so a fixed "now" cannot hide the
  coverage check. Keep time zones to UTC or Europe/Warsaw: the builder
  starts rows at UTC midnight, which is the previous local day west of UTC.
  To cross local midnight, call `vi.setSystemTime` from inside the weather
  handler.
- **One table per missing or implausible value**: a `cases: Case[]` array
  with one `startDate` or `overrides` row per value (`null` for missing),
  each placed on a slot's start row and end row, and on a middle hour of a
  wider request to show one bad hour splits the range, not the body. Each
  table starts with a control case that must succeed (a valid body offers
  the expected window and calls the model once), so a rejection cannot pass
  vacuously. Literal expectations only; documented ranges and the WMO code
  list are copied into the test with their source named, never imported.
  For hazard codes, also assert the "danger" reason differs from the
  forecast-gap one, which proves the row was kept.
- **Route seam**: `postSearch` from `tests/support/route.ts` calls the real
  `POST` handler with a JSON `Request`, a stub `locals.user` and the key set
  through `vi.stubEnv("OPENROUTER_API_KEY", …)`. Call `vi.unstubAllEnvs()`
  in `afterEach` next to `restore()`. A case that expects a model call
  asserts `router.modelCalls.length === 1`; that proves the key reached the
  handler instead of passing as a silent skip.
- **Assert behaviour, never message text**: the typed `error.code`, the
  HTTP status, the body shape and the call counts. Weather failure: 502, the
  code `WEATHER_UNAVAILABLE`, no `windows` key, one weather call (no retry),
  zero model calls. AI failure: a deliberate 200 with the windows listed,
  every `recommendation` null, the typed `recommendationStatus`, one model
  call and no `"verdict":` in the raw response text. An error-status case
  carries a valid body, so only the status can fail it.
- **Real timeouts**: `hangUntilAborted` (in `fetch-router.ts`) rejects with
  an `AbortError` when the call's `signal` aborts, and rejects at once if
  the call has none. Fake only `Date` (the forecast must cover now, and
  the model budget stays at its full length); never fake `setTimeout`, it
  does not fire `AbortSignal.timeout`. Measure with `performance.now()` and
  assert a lower bound (so an instant rejection cannot pass as a timeout)
  and the PRD's 10 s upper bound, and assert the recorded signal is
  aborted. Give the test an explicit timeout (Vitest's default is 5 s) and
  keep each timeout in its own file so the files run in parallel.
- **Red → green for a production fix**: write the cases first, run them
  against the current code and capture the failures, then fix. Never invert
  a case to match today's behaviour. A mutation spot check (break the rule,
  see a named test fail, revert) closes the phase.

### 6.4 Adding a test for a new API endpoint

- TBD — see §3 Phase 4 (ownership isolation across all verbs; signed-out
  and invalid-input rejection before external calls).

### 6.5 Adding a planner E2E test

- TBD — see §3 Phase 3.

### 6.6 Per-rollout-phase notes

(Optional. After each phase lands, `/10x-implement` appends 2–3 lines here
capturing anything surprising the phase taught.)

**Phase 1 — runner bootstrap and AI-boundary protection**

- `vitest.config.ts` uses `getViteConfig` with `configFile: false` because
  the Cloudflare Vite plugin loaded by `astro.config.mjs` crashes Vitest.
  That skips the project config, so the inline `env.schema` (the four
  server secrets) must be kept in sync with `astro.config.mjs`.
- The `check:*` scripts and their CI steps stay until §3 Phase 3 replaces
  them; both run side by side.
- Known gaps, prompt-only by decision and not pinned by tests: rain
  probability and heavy-rain codes, crosswind gusts, and text-versus-verdict
  consistency are not guarded server-side. The cap is headwind-only. With
  the model unavailable or its output invalid, no verdict is shown at all.
- The hot-spot count for `src/lib/weather` in §2 was wrong (10 commits);
  corrected to 4 commits in 30 days by a `/10x-test-plan` backport on
  2026-12-04.
- Worker `Intl` behaviour is untested: tests run in Node, not workerd, so
  time-zone conversion in the deployed runtime is unverified.

**Phase 2 — forecast freshness and provider failure**

- The PRD's 3 h age limit is **not enforced**: Open-Meteo returns no issue
  or model-run time, so the forecast's age cannot be observed. The only
  protection is a proxy: a body whose earliest sample is not today's local
  date (at request start or at fetch completion) is rejected, as is a body
  that does not cover the current hour. A same-day replay and a CDN or
  intermediary replaying an old body are unprotected and unverified; no
  cache control is set in code and none was seen on one live response.
- Plausibility rule (a bad row is dropped like a missing one, so the hour
  is a forecast gap): temperature −90..60 °C, wind and gust 0..500 km/h,
  gust ≥ wind, rain probability 0–100, direction 0–360 inclusive, weather
  code in the documented WMO set. Bounds were checked against one live
  Open-Meteo sample (Warsaw, 2026-12-04: no gust below wind, directions up
  to 360, codes 0, 1, 2, 3, 45, 51, 71, 73); one location and one moment
  prove little. The gust ≥ wind rule is exact and may misfire on a real
  rounded value, which would only turn that hour into a gap.
- Test fixtures must keep gust ≥ wind: the ai-boundary "duplicate
  windowIndex" fixture had to move to a plausible gust (40), because a
  gust below the wind is now dropped and the hour vanished.
- Break-check lesson: an error-status case must carry a valid body so only
  the status can fail it. A body the schema rejects hides a dropped status
  check.
- The route's catch-all 502 reports any non-weather error as a weather
  outage, masking internal errors. It is unreachable with only `fetch`
  stubbed and the cookbook forbids mocking internal modules, so it has no
  test.
- The client hook and the results panel are untested (no component
  renderer, no e2e). The panel never expires a displayed result, so
  display age is unenforced too; "Forecast fetched at" states fetch time,
  not forecast age.
- workerd `AbortSignal.timeout` behaviour is untested: tests run in Node.
  The real-wait timeout tests (about 8 s and 9 s, in parallel) add about 9 s
  of wall clock to `npm test`.

## 7. What We Deliberately Don't Test

- **Pixel-perfect UI snapshots** — the layout was just redone and will keep
  changing; snapshots would break constantly and catch little. Re-evaluate
  if the layout stabilizes. (Source: Phase 2 interview Q5.)
- **Screenshot comparison in E2E** — E2E specs assert by role and
  behaviour and do not compare screenshots. (Source: the 2026-12-05
  refresh.)

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-12-05
- Stack versions last verified: 2026-12-05
- AI-native tool references last verified: 2026-12-05

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive (M-03 GPX import
  changes the assessment inputs and stored data),
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
