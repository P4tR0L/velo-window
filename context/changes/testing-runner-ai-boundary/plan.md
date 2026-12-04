# Test Runner Bootstrap and AI-Boundary Protection Implementation Plan

## Overview

Rollout Phase 1 of `context/foundation/test-plan.md`: add Vitest (no runner exists today), port the four script checks into it, and prove two risks with tests whose expected values do not come from the code under test.

- **Risk #1** — no malformed, over-optimistic or hazard-contradicting model output reaches the user as "go" or "caution".
- **Risk #6** — each criterion boundary and each local-time / DST-edge slot matches correctly.

One small production fix is in scope: the DST fall-back duplicate-hour defect in `findRideWindows` (decided: fix now, exclude the ambiguous hour). Everything else is tests, config and docs. The four `check:*` scripts keep running in CI next to the runner until test-plan Phase 4 replaces them (§5 of the test plan).

Sub-phases are ordered by risk priority (#1 first), then cost × signal: cheap bootstrap and ports first, then the pure-logic oracles, then the integration seam, then the one change that needs a red → green cycle.

## Current State Analysis

- No Vitest, Jest or MSW is installed. No `*.test.*` / `*.spec.*` files exist. CI (`.github/workflows/ci.yml:19-28`) runs `astro sync`, `lint`, four `check:*` scripts, `build` on Node 22 (`.nvmrc` pins 22.14.0).
- The four scripts (95 cases: window-matching 37, recommendations 33, route 13, saved-routes 12) are `cases: Case[]` arrays of `{ name, run }` driven by a fail-fast `runAll()`, so a port is one `it(name, run)` per entry. They import with relative `.ts` paths because they run through Node type-stripping.
- The AI boundary is: validate shape (`parseRecommendations`), then clamp the verdict by headwind (`verdictCap`); hazards are excluded earlier by matching. The model sees only matched windows (`ride-window-search.ts:137-139`).
- `verdictCap` covers headwind only. Rain, crosswind gusts and text/verdict consistency are prompt-only. This is a decided, accepted boundary for this phase (see "What We're NOT Doing").
- The weather code and the model call are the only network edges, both through global `fetch` (`open-meteo.ts:57`, `openrouter.ts:75`). No internal module needs mocking.
- `findRideWindows` keys samples by local `date+hour`, last write wins (`match-windows.ts:70-71`). On a DST fall-back day two samples share a key and the earlier one is dropped, so a hazard in that hour is lost.
- No script touches `toLocalDateTime`, `Intl` or `fetchHourlySamples`.

## Desired End State

`npm test` runs a Vitest suite in Node, locally and in CI, covering: the ported 95 script cases; guard scenarios derived from physical wind geometry; a `searchRideWindows` integration suite with `fetch` stubbed per URL; time-zone conversion literals including both Warsaw DST edges; and a fixed fall-back day. `npm run lint` is clean on the new files. The scripts still pass. `test-plan.md` §6.1 / §6.2 describe how to add the next unit and integration test, so Phase 2 starts from a working pattern.

Verified by: `npm test`, `npm run lint`, the four `npm run check:*` scripts, `npm run build`, and the mutation spot checks listed per phase.

### Key Discoveries:

- `getViteConfig()` over the project's `astro.config.mjs` crashes because `@cloudflare/vite-plugin` rejects the `ssr` environment options (`@astrojs/cloudflare/dist/index.js` ~134-141). `getViteConfig(…, { configFile: false, output: "server", env: { schema } })` ran alias import, fake clock, stubbed `fetch` and `astro:env/server` (research §C).
- `verdictCap`: gust headwind `>` limit → no-go; sustained headwind `>= 0.75 × limit` → caution (`verdict-guard.ts:53-62`). `applyServerVerdict` never improves the model verdict (`:78-87`).
- Rejection path: any invalid or unavailable output gives `recommendation: null` plus a typed status, the window stays listed, HTTP 200 (`ride-window-search.ts:72-75,98`, `search.ts:41-42`).
- Weak oracles to replace while porting `check-route.ts`: expectations built from `CAUTION_HEADWIND_SHARE * LIMIT_KMH` (lines ~195, 212, 225, 299) and cases that use only bearing 0 / limit 100 / directions 0 or null. At a non-axis angle `speed × |cos|` carries float error (`50.000000000000014` at 60°), so exact-boundary expectations are only valid where the cosine is exact (wind along the route axis, 0° or 180° apart).
- Matching already uses literal oracles (`check-window-matching.ts:112-125,166-172,254-295`); it lacks only a case with `now` exactly on an hour boundary.
- Node `Intl` facts: 2026-10-25T00:00Z and 01:00Z both format as local `02:00` in Europe/Warsaw; 2026-03-29T00:00Z → `01:00`, 01:00Z → `03:00` (no local 02:00).
- Spring-forward is already conservative: the missing 02:00 gap-excludes slots 01 and 02 (`[[0,1],[3,6]]` for range 0–6).

## What We're NOT Doing

- No change to `verdictCap` scope. Rain probability, heavy-rain codes and crosswind gusts stay prompt-only; the gaps are recorded in test-plan §6.6, not pinned by tests that would entrench them. (Decision: pin headwind-only.)
- No server cap shown when the model is unavailable or invalid: no verdict at all, and tests prove no "go" appears. (Decision.) Provider failure behaviour in depth belongs to test-plan Phase 2 (risks #2, #4).
- No replacement or validation of model text when the verdict is lowered; the test asserts `verdictAdjusted` is set, which drives the existing UI note. (Decision.)
- No API route, middleware or `astro:env/server` tests (Phase 3, risks #3, #5). The runner config still ships the inline env schema so Phase 3 does not have to revisit it.
- No workerd-faithful runtime (`@cloudflare/vitest-pool-workers`); tests run in Node. Worker `Intl` behaviour stays unverified.
- No MSW, no pixel or browser tests, no removal of the `check:*` scripts or CI steps (test-plan Phase 4).
- No fix that keeps both samples of a repeated hour; the ambiguous hour is excluded, not recovered.
- No edit to test-plan §2 here. The hot-spot correction (4 commits, not 10, in `src/lib/weather`) and the "cap is headwind-only" wording are backport items for `/10x-test-plan`.

## Implementation Approach

- **Layout**: tests live in a top-level `tests/` directory (`tests/unit`, `tests/integration`, `tests/support`), outside `src/`, so the UI-contract colour-literal lint does not apply. Test files import explicitly from `vitest` (no globals) and use `@/` imports.
- **Config**: `vitest.config.ts` uses `getViteConfig` from `astro/config` with `configFile: false`, `output: "server"` and an inline `env.schema` mirroring the four server secrets in `astro.config.mjs`. Environment `node`; include `tests/**/*.test.ts`.
- **Ports**: copy each script's cases into a Vitest file as `it(name, run)`, adjusting only the import paths and the assertion runner. Scripts stay untouched. Port first, strengthen second, so a port diff stays mechanical.
- **Network edge**: stub global `fetch` per URL host (Open-Meteo vs OpenRouter) through one shared helper in `tests/support`, with a forecast builder and a model-answer builder. Fake clock via `vi.useFakeTimers` + `vi.setSystemTime`. No internal module mocks.
- **Oracles**: expected values are literals derived from the PRD, the rider's limits and physical geometry, or from an external source (epoch → local conversions), never from the exports under test.
- **DST fix** follows red → green (`/10x-tdd` fits that sub-phase).
- **Cost × signal / AI-native**: nothing AI-native is used in this phase; no model or browser tool is on the critical path, so there is nothing to date-check.

## Phase 1: Runner bootstrap, CI wiring and first port

### Overview

Make `npm test` work and prove the whole toolchain on the smallest risk-relevant suite (`check-route.ts`, 13 cases). Test contract:

- **Behavior asserted**: existing geometry, headwind and cap behaviour, unchanged (as ported).
- **Regression caught**: any toolchain breakage (alias, Astro/Cloudflare plugin, lint, CI) before real tests depend on it.
- **Research source**: research §C (spike table, ESLint and CI notes).
- **Edge/error/boundary**: ported cases keep their boundaries (74.9 % vs 75 %, gust equal to limit vs +0.01, unknown direction).
- **Anti-pattern avoided**: no plain `defineConfig` (would lack `astro:env/server` for Phase 3); no implementation-derived expectations are *added* here (strengthening is Phase 2).

### Changes Required:

#### 1. Dependency and scripts

**File**: `package.json`, `package-lock.json`

**Intent**: Add Vitest as a dev dependency and a `test` script. Keep every `check:*` script.

**Contract**: `npm test` runs `vitest run`. Vitest version must support Node `^22.12` and the pinned `vite` override (`^7.3.2`); the spike used `vitest@5.1.2`.

#### 2. Runner config

**File**: `vitest.config.ts`

**Intent**: Bootstrap Vitest through Astro's Vite config without reading `astro.config.mjs`, which crashes under the Cloudflare plugin.

**Contract**: `getViteConfig({ test: { environment: "node", include: ["tests/**/*.test.ts"] } }, { configFile: false, output: "server", env: { schema: { SUPABASE_URL, SUPABASE_KEY, OPENROUTER_API_KEY, OPENROUTER_MODEL } } })` where each field is `envField.string({ context: "server", access: "secret", optional: true })`. A one-line comment states why `configFile: false` is required. Must resolve the `@/` alias and `astro:env/server`.

#### 3. First ported suite

**File**: `tests/unit/route.test.ts`

**Intent**: Port `scripts/check-route.ts` case-for-case as `it(name, run)`, using `@/` imports. Same assertions, same literals.

**Contract**: 13 tests; uses `node:assert/strict` or `expect`, whichever Vitest runs cleanly; the choice is recorded for the cookbook.

#### 4. CI step

**File**: `.github/workflows/ci.yml`

**Intent**: Run the runner in CI beside the scripts. Needs no secrets.

**Contract**: `- run: npm test` after `npm run lint` and before the script steps; the `build` step and its env stay as they are.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0 and reports the 13 ported route tests
- `npm run lint` exits 0 with `vitest.config.ts` and `tests/` included
- `npm run check:windows`, `check:recommendations`, `check:route` and `check:saved-routes` still exit 0
- `npm run build` exits 0

#### Manual Verification:

- `npm test` also passes under Node 22.14.0 (the `.nvmrc` version; development shell is Node 24)
- The CI run for the change shows the new test step green

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Risk #1 unit — guard oracles and recommendation contract

### Overview

Port `check-recommendations.ts` (33 cases) and add independent guard scenarios so the cap is proven by physical wind, not by its own constants. Test contract:

- **Behavior asserted**: for a schema-valid model verdict, the final verdict is never better than the headwind cap for the rider's limit; the model's "go" becomes "caution" or "no-go" exactly when the physical headwind says so; `verdictAdjusted` is true only when the cap lowered it; output-contract rejections still return nothing.
- **Regression caught**: a changed threshold, an inverted comparison (`>` ↔ `>=`), a dropped absolute value (return-leg headwind), a bearing/direction mix-up.
- **Research source**: research §A (cap semantics, existing-test oracle quality), `verdict-guard.ts:25-30,53-62`.
- **Edge/error/boundary**: gust exactly at / just above the limit and sustained exactly at 75 % (only where the cosine is exact: wind 0° or 180° from the route axis); off-axis bearings (e.g. outbound 90°, wind from 60° and from 270°) with a margin of at least 1 km/h from any threshold; crosswind contributes ~0; unknown direction counts as full speed; a tailwind outbound is a headwind on the return leg.
- **Anti-pattern avoided**: no `CAUTION_HEADWIND_SHARE * LIMIT` in expectations (replace the four existing occurrences with literal km/h values, keeping the one test that pins the constant to `0.75`); no exact-boundary expectation at a non-axis angle; no happy-path-only cases (each verdict has a case that must come out worse than the model said).

### Changes Required:

#### 1. Recommendation port

**File**: `tests/unit/recommendations.test.ts`

**Intent**: Port `scripts/check-recommendations.ts` case-for-case (33 tests): compass, output schema, prompt, schema/limits agreement.

**Contract**: Same literals; relative `.ts` imports become `@/`.

#### 2. Guard oracle suite

**File**: `tests/unit/verdict-guard.test.ts`

**Intent**: Independent scenarios for `verdictCap` and `applyServerVerdict` using the rider's limit and physical wind as literals, covering every row of the contract above. Also remove the implementation-derived expectations from the ported route suite.

**Contract**: A small table-driven structure (`it.each`) of `{ bearing, windFrom, sustained, gust, limit, aiVerdict, expected, adjusted }`; each row carries a one-line physical comment (for example "20 km/h from the east on an eastbound leg, limit 25 → 80 % of limit → caution"). Edit `tests/unit/route.test.ts` for the literal replacements only.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0, including the 33 ported recommendation tests and the new guard table
- `npm run lint` exits 0
- No test file under `tests/` references `CAUTION_HEADWIND_SHARE` except the single case that pins it to `0.75`: `rg CAUTION_HEADWIND_SHARE tests` shows one use

#### Manual Verification:

- Mutation spot check, reverted afterwards: in `verdict-guard.ts` flip the gust comparison `>` to `>=`, then change the share from `0.75` to `0.8`, then drop `Math.abs` from `headwindKmh`. Each change makes at least one named guard test fail

---

## Phase 3: Risk #1 integration — the AI boundary through `searchRideWindows`

### Overview

Call the exported `searchRideWindows(request, { recommendation: { apiKey } })` with global `fetch` stubbed per URL. This is the seam no script covers (`requestRecommendations`, the per-window cap, `recommendation: null` on failure). Test contract:

- **Behavior asserted**: for every malformed, unusable or failing model answer, each window has `recommendation: null`, a typed `recommendationStatus` (`invalid-output` or `unavailable`) and no verdict anywhere in the response; the window is still listed with its forecast. For a schema-valid but over-optimistic answer, the response verdict is the server cap and `verdictAdjusted` is true. No window containing a hazard from the raw forecast is ever sent to the model or returned.
- **Regression caught**: someone returning the model answer unclamped; making parsing lenient (accepting duplicate or out-of-range `windowIndex`, partial arrays); treating a non-2xx or provider `error` body as success; the cap being applied against model data instead of server slots; a hazard window reaching the prompt.
- **Research source**: research §A (flow, spike table, rejection path), `ride-window-search.ts:66-100`, `openrouter.ts:70-118`, appendix fixture shape.
- **Edge/error/boundary**: content `"go!"` (not JSON); 2 entries for 1 window; duplicate `windowIndex`; `windowIndex` out of range; blank or missing `content`; response with provider `error`; HTTP 500; `fetch` rejecting; no API key; blank API key; total budget exhausted (the weather stub advances the faked clock past the 9 s budget minus 2 s, so the model call is skipped); model says "go" with a 40 km/h gust headwind against a 25 km/h limit (no-go); model says "go" with 20 sustained / 24 gust head-on against 25 (caution); model text says "ideal" and the verdict is still the cap; a day where every slot has a hazard (no windows, model never called).
- **Anti-pattern avoided**: no happy-path-only suite (the happy path is one case among the failure shapes); no expected verdict read from `verdictCap` (verdict expectations are literals from the scenario); no mocking of internal modules (only `fetch`); no assertion on error message strings, only on behaviour (status, null recommendation, window listed, call counts).

### Changes Required:

#### 1. Shared test support

**File**: `tests/support/forecast.ts`, `tests/support/model-stub.ts`, `tests/support/fetch-router.ts`

**Intent**: One place for the Open-Meteo-shaped forecast builder (defaults 15 °C, 10 km/h, gust 20, code 1, 0 % rain, wind from 270°; unixtime rows for 8 days; arbitrary per-hour overrides and timezone), the OpenRouter answer builder (valid and malformed variants), and a router that installs a `fetch` stub dispatching by host and recording calls.

**Contract**: The router exposes the recorded calls per provider so tests can assert "the model stub was called N times" and inspect the model request body. It restores `fetch` after each test. Fixtures follow the appendix shape in `research.md`.

#### 2. AI-boundary integration suite

**File**: `tests/integration/ai-boundary.test.ts`

**Intent**: The scenario list above, run through `searchRideWindows` with a fake system time (a Wednesday, so a Thursday window is the target) and `maxWindKmh` 25.

**Contract**: Each case asserts: the response `recommendationStatus`, each window's `recommendation` (null or `{ verdict, verdictAdjusted }`), the window still present, and recorded call counts. One invariant helper checks every returned window against the raw forecast with independent literal hazard limits (gust 60, heat 35, codes 95/96/99/56/57/66/67), as in `check-window-matching.ts:254-295`.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0 with the integration suite included
- `npm run lint` exits 0
- Every failure-shape case asserts a null `recommendation` and a typed status, and no case in the file calls `vi.mock`: `rg "vi\.mock" tests` returns nothing

#### Manual Verification:

- Mutation spot check, reverted afterwards: (a) make `recommendForWindows` return the model verdict without `applyServerVerdict`; (b) let `parseRecommendations` accept a duplicate `windowIndex`; (c) treat a non-2xx OpenRouter answer as success. Each mutation makes at least one named integration test fail

---

## Phase 4: Risk #6 unit — local-time conversion

### Overview

First tests for the conversion layer (`local-time.ts`, `open-meteo.ts:100-120`) that decides every local `date+hour` the matcher sees. Test contract:

- **Behavior asserted**: an instant in the forecast's time zone maps to the correct local date, hour and minute; provider epoch rows become samples with the right local keys, with null-field rows dropped and an unknown zone rejected as weather-unavailable.
- **Regression caught**: a change of formatter options (`hourCycle`, locale), an off-by-one-hour around DST, a midnight `24` hour, wrong handling of half-hour offsets, a time zone read from somewhere other than the provider response.
- **Research source**: research §B (time-zone source, `Intl` DST facts), `local-time.ts:21-34`, `open-meteo.ts:91-92,100-120`.
- **Edge/error/boundary**: Europe/Warsaw 2026-10-25T00:00Z and 01:00Z (both local 02:00) and 02:00Z (local 03:00); 2026-03-29T00:00Z (01:00) and 01:00Z (03:00); local midnight rollover (23:00Z previous day in a UTC+1 zone → hour 0 of the next local date); a half-hour-offset zone (`Asia/Kolkata`) so minutes are not lost; a zone without DST; an unknown zone name (RangeError for `toLocalDateTime`, `WEATHER_UNAVAILABLE` for `fetchHourlySamples`); request URL carries `timezone=auto` and `timeformat=unixtime`.
- **Anti-pattern avoided**: expected local values are literals taken from an external source, not computed with `Intl` inside the test; no mocked `Intl`.

### Changes Required:

#### 1. Conversion suite

**File**: `tests/unit/local-time.test.ts`

**Intent**: Literal epoch → local expectations for the cases above, each with a one-line comment naming its source of truth.

**Contract**: Epoch values written as ISO instants (for example `Date.UTC(...)`) next to the literal local result; no shared helper between input and expectation.

#### 2. Provider mapping suite

**File**: `tests/unit/open-meteo-samples.test.ts`

**Intent**: `fetchHourlySamples` with stubbed `fetch` (using `tests/support/fetch-router.ts`): epoch rows to local keys across a DST edge, null-field row dropped, unknown zone, requested query parameters.

**Contract**: Asserts the mapped samples' `date`/`hour` and the outgoing URL parameters; failure mapping beyond the unknown zone is Phase 2 of the test plan.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0 with both new suites
- `npm run lint` exits 0

#### Manual Verification:

- At least three of the literal epoch → local expectations (both Warsaw DST edges and the half-hour zone) were checked against an independent source (for example `TZ=Europe/Warsaw date -d`, or a time-zone website) and the source is noted in a test comment

---

## Phase 5: Risk #6 unit — criterion boundaries

### Overview

Port `check-window-matching.ts` (37 cases, already literal-oracle based) and close its one gap. Test contract:

- **Behavior asserted**: each criterion's boundary value gives the right pass/fail result; a window is exactly the unbroken run of passing slots; hazards exclude slots and never get assumed safe.
- **Regression caught**: an operator flip at any bound, an hour-range off-by-one, the today/next-week switch, an unevaluable slot treated as safe.
- **Research source**: research §B (bounds table, existing coverage), `match-windows.ts:38,97-127`, `danger-rules.ts:4,7,39`.
- **Edge/error/boundary**: ported: wind 25 vs 25.1, temperature 10 vs 9.9, gust 60 vs 59.9, heat 35 vs 34.9, both samples for codes and heat, midnight rollover, 16:30 / 16:59 / 17:00 target-date switch, hour in progress. New: `now` exactly on an hour boundary (16:00 for range 15–17, the 15–16 slot is finished and the 16–17 slot is in progress); each of wind, temperature and the hour range tested on both sides of its limit within one window search.
- **Anti-pattern avoided**: new expectations are literals; the ported invariant keeps its own literal limits (60 / 35 / code list) rather than importing the rule constants.

### Changes Required:

#### 1. Matching port and boundary additions

**File**: `tests/unit/window-matching.test.ts`

**Intent**: Port the 37 cases as `it(name, run)`; add the hour-boundary `now` case and any missing both-sides case found during the port.

**Contract**: Ported cases first, new cases in a clearly separated `describe` block so the diff against the script stays mechanical.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0 with all 37 ported matching tests plus the new boundary cases
- `npm run lint` exits 0
- `npm run check:windows` still exits 0

#### Manual Verification:

- Mutation spot check, reverted afterwards: in `match-windows.ts` change `windKmh > maxWindKmh` to `>=`, then `tempC < minTempC` to `<=`, then the exclusive range end to inclusive. Each makes at least one named boundary test fail

---

## Phase 6: Risk #6 DST fall-back fix (red → green)

### Overview

Fix the one production defect this phase found: on a fall-back day two samples share a local `date+hour` key and the earlier one is silently dropped, so a thunderstorm in the first 02:00 hour is not excluded. Decision: exclude the ambiguous hour. Test contract:

- **Behavior asserted**: on 2026-10-25 in Europe/Warsaw, no offered slot is built from, or spans, a repeated local hour; a hazard in either occurrence of 02:00 never lets a window through; spring-forward still excludes the nonexistent hour and nothing else.
- **Regression caught**: the duplicate-key overwrite (a hazard sample replaced by the later benign one) and any future keying change that reintroduces it.
- **Research source**: research §B DST findings (spike: code 95 in the first 02:00 hour, 0–6 window, result `[[0,6]]` today), `match-windows.ts:70-71`; archive plan `2026-11-17-ride-window-search/plan.md:36,65` (DST intent, never covered).
- **Edge/error/boundary**: thunderstorm in the first 02:00 hour; thunderstorm in the second; both benign; range that excludes the repeated hour (unaffected); range 0–6 expecting `[[0,1],[3,6]]`; a day where every slot touches the ambiguous hour reports a forecast gap (not a match); spring-forward 2026-03-29 range 0–6 expecting `[[0,1],[3,6]]` as today.
- **Anti-pattern avoided**: the expected windows are literals derived from the rule "no slot whose start or end local hour is repeated", not from running the fixed function; the red run is captured before the fix lands.

### Changes Required:

#### 1. Red test first

**File**: `tests/unit/window-matching-dst.test.ts`

**Intent**: Matching-level tests with samples built from the Phase 4 conversions (repeated 02:00 pair on the fall-back day, missing 02:00 on spring-forward). Written and run first; the fall-back hazard cases must fail against the current code.

**Contract**: Samples carry distinct values for the two repeated hours (hazard in one, benign in the other) so the dropped-sample defect is visible.

#### 2. Service-level DST case

**File**: `tests/integration/dst-day.test.ts`

**Intent**: One `searchRideWindows` case on the fall-back day with a stubbed forecast and fake clock, mirroring the research spike (code 95 in the first 02:00 hour), asserting no window covers the repeated hour and the model is never sent such a window.

**Contract**: Uses the Phase 3 support helpers; timezone `Europe/Warsaw`.

#### 3. The fix

**File**: `src/lib/weather/match-windows.ts`

**Intent**: Detect a local `date+hour` key that occurs more than once in the samples and treat it as ambiguous. A slot whose start or end sample key is ambiguous is excluded as a forecast gap, never evaluated against one arbitrary occurrence.

**Contract**: No change to the exported signatures or `WindowSearchResult` shape; existing `forecast-gap` reporting carries the reason. The `check:windows` script must keep passing unchanged.

### Success Criteria:

#### Automated Verification:

- The new fall-back hazard tests fail before the fix and pass after it (red run observed and noted in the commit message)
- `npm test` exits 0, including both DST suites
- `npm run lint` exits 0
- `npm run check:windows` still exits 0
- `npm run build` exits 0

#### Manual Verification:

- Reverting the `match-windows.ts` fix makes the fall-back tests fail again (red evidence), then the fix is restored

---

## Phase 7: Port `check-saved-routes.ts`

### Overview

Complete the "port all four" scope. This suite covers none of risks #1 and #6 (it belongs to the neighbourhood of risks #3 and #5); it is a mechanical, low-cost move done after the risk-bearing work. Test contract:

- **Behavior asserted**: unchanged saved-route schema, id, mapping and geometry rules.
- **Regression caught**: toolchain differences only; no new signal intended.
- **Research source**: research §C mapping table.
- **Edge/error/boundary**: as ported (leg-length bounds, schema rejects).
- **Anti-pattern avoided**: no added speculative cases; no oracle changes in a pure port.

### Changes Required:

#### 1. Saved-routes port

**File**: `tests/unit/saved-routes.test.ts`

**Intent**: Port the 12 cases as `it(name, run)`.

**Contract**: Same literals; `@/` imports.

### Success Criteria:

#### Automated Verification:

- `npm test` exits 0 with the 12 ported saved-route tests
- `npm run lint` exits 0
- `npm run check:saved-routes` still exits 0

---

## Phase 8: Cookbook, command docs and known-gap notes

### Overview

Capture what shipped so the next phase (and the next agent) reuses the pattern. Test contract: no new tests; this phase documents the patterns from phases 1–7.

- **Behavior asserted**: n/a (documentation).
- **Regression caught**: a future test written from scratch with a different layout, a mocked internal module, or an implementation-derived oracle.
- **Research source**: research §C (runner shape), §A (cheapest layer), the decisions in this plan.
- **Edge/error/boundary**: n/a.
- **Anti-pattern avoided**: no file:line anchors copied into `test-plan.md`; no backport of research corrections into §2 outside `/10x-test-plan`.

### Changes Required:

#### 1. Test-plan cookbook

**File**: `context/foundation/test-plan.md`

**Intent**: Replace the "TBD" bullets in §6.1 (unit) and §6.2 (integration) with the patterns that shipped; update the §4 stack rows for unit/integration and network-edge mocking; append §6.6 notes.

**Contract**: §6.1 states location (`tests/unit`), naming, explicit `vitest` imports, the `@/` alias, `it.each` tables, the literal-oracle rule and the "exact boundaries only where the cosine is exact" rule. §6.2 states the `searchRideWindows` + per-URL `fetch` stub pattern (support helpers), the fake clock, and "assert behaviour and call counts, not message strings". §6.6 records: `getViteConfig` with `configFile: false` needs the inline env schema (kept in sync with `astro.config.mjs`); the `check:*` scripts stay until Phase 4; rain, crosswind gust and text/verdict gaps are prompt-only by decision; the hot-spot count correction is pending a `/10x-test-plan` backport; Worker `Intl` behaviour is untested.

#### 2. Contributor commands

**File**: `AGENTS.md`

**Intent**: List the new `npm test` command with the other commands.

**Contract**: One line in the Commands section: `npm test` — Vitest unit and integration suite (Node runtime, config in `vitest.config.ts`).

### Success Criteria:

#### Automated Verification:

- `rg "TBD — see §3 Phase 1" context/foundation/test-plan.md` returns nothing
- `npx prettier --check context/foundation/test-plan.md AGENTS.md` exits 0
- `npm test` and `npm run lint` exit 0

#### Manual Verification:

- A reader unfamiliar with the phase can add a new unit test and a new integration test by following §6.1 and §6.2 alone

---

## Testing Strategy

### Unit Tests:

- Guard oracles from physical wind geometry; recommendation output contract; criterion boundaries; local-time conversion literals; DST matching.
- Edge cases per phase are listed in each phase's test contract.

### Integration Tests:

- `searchRideWindows` with `fetch` stubbed per URL: failure shapes of the model answer, over-optimistic answers, hazard windows never reaching the model, an exhausted time budget, and the fall-back DST day.

### Manual Testing Steps:

1. Run each phase's mutation spot check, then revert it; the named test must fail while the mutation is in place.
2. Run `npm test` under Node 22.14.0.
3. Check three conversion literals against an independent source.

## Performance Considerations

Tests are pure logic plus in-memory fetch stubs; the full suite should stay in the low seconds. The CI step adds one `npm test` invocation and installs one dev dependency.

## Migration Notes

None. The `check:*` scripts and their CI steps remain until test-plan Phase 4. The only production change is the conservative fall-back handling in `match-windows.ts`, with no API or type change; on one night per year per DST zone it hides at most the slots touching the repeated hour.

## References

- Related research: `context/changes/testing-runner-ai-boundary/research.md`
- Test plan: `context/foundation/test-plan.md` (§2 risks #1, #6; §3 Phase 1; §6 cookbook)
- Verdict guard: `src/lib/route/verdict-guard.ts:53-87`
- Service composition: `src/lib/services/ride-window-search.ts:66-151`
- Model edge: `src/lib/recommendation/openrouter.ts:70-118`
- Matcher and DST keying: `src/lib/weather/match-windows.ts:70-71,97-127`
- Time conversion: `src/lib/weather/local-time.ts:21-34`, `src/lib/weather/open-meteo.ts:91-120`
- Existing literal-oracle patterns: `scripts/check-window-matching.ts:254-295`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Runner bootstrap, CI wiring and first port

#### Automated

- [x] 1.1 `npm test` exits 0 and reports the 13 ported route tests — 2afafe9
- [x] 1.2 `npm run lint` exits 0 with `vitest.config.ts` and `tests/` included — 2afafe9
- [x] 1.3 `npm run check:windows`, `check:recommendations`, `check:route` and `check:saved-routes` still exit 0 — 2afafe9
- [x] 1.4 `npm run build` exits 0 — 2afafe9

#### Manual

- [x] 1.5 `npm test` also passes under Node 22.14.0 (the `.nvmrc` version; development shell is Node 24) — 2afafe9
- [x] 1.6 The CI run for the change shows the new test step green — 2afafe9

### Phase 2: Risk #1 unit — guard oracles and recommendation contract

#### Automated

- [x] 2.1 `npm test` exits 0, including the 33 ported recommendation tests and the new guard table — 40d30c4
- [x] 2.2 `npm run lint` exits 0 — 40d30c4
- [x] 2.3 No test file under `tests/` references `CAUTION_HEADWIND_SHARE` except the single case that pins it to `0.75`: `rg CAUTION_HEADWIND_SHARE tests` shows one use — 40d30c4

#### Manual

- [x] 2.4 Mutation spot check, reverted afterwards: in `verdict-guard.ts` flip the gust comparison `>` to `>=`, then change the share from `0.75` to `0.8`, then drop `Math.abs` from `headwindKmh`. Each change makes at least one named guard test fail — 40d30c4

### Phase 3: Risk #1 integration — the AI boundary through `searchRideWindows`

#### Automated

- [x] 3.1 `npm test` exits 0 with the integration suite included — 87b8215
- [x] 3.2 `npm run lint` exits 0 — 87b8215
- [x] 3.3 Every failure-shape case asserts a null `recommendation` and a typed status, and no case in the file calls `vi.mock`: `rg "vi\.mock" tests` returns nothing — 87b8215

#### Manual

- [x] 3.4 Mutation spot check, reverted afterwards: (a) make `recommendForWindows` return the model verdict without `applyServerVerdict`; (b) let `parseRecommendations` accept a duplicate `windowIndex`; (c) treat a non-2xx OpenRouter answer as success. Each mutation makes at least one named integration test fail — 87b8215

### Phase 4: Risk #6 unit — local-time conversion

#### Automated

- [x] 4.1 `npm test` exits 0 with both new suites — 3340741
- [x] 4.2 `npm run lint` exits 0 — 3340741

#### Manual

- [x] 4.3 At least three of the literal epoch → local expectations (both Warsaw DST edges and the half-hour zone) were checked against an independent source (for example `TZ=Europe/Warsaw date -d`, or a time-zone website) and the source is noted in a test comment — 3340741

### Phase 5: Risk #6 unit — criterion boundaries

#### Automated

- [x] 5.1 `npm test` exits 0 with all 37 ported matching tests plus the new boundary cases — 0cc5fc3
- [x] 5.2 `npm run lint` exits 0 — 0cc5fc3
- [x] 5.3 `npm run check:windows` still exits 0 — 0cc5fc3

#### Manual

- [x] 5.4 Mutation spot check, reverted afterwards: in `match-windows.ts` change `windKmh > maxWindKmh` to `>=`, then `tempC < minTempC` to `<=`, then the exclusive range end to inclusive. Each makes at least one named boundary test fail — 0cc5fc3

### Phase 6: Risk #6 DST fall-back fix (red → green)

#### Automated

- [x] 6.1 The new fall-back hazard tests fail before the fix and pass after it (red run observed and noted in the commit message) — 87cb6f0
- [x] 6.2 `npm test` exits 0, including both DST suites — 87cb6f0
- [x] 6.3 `npm run lint` exits 0 — 87cb6f0
- [x] 6.4 `npm run check:windows` still exits 0 — 87cb6f0
- [x] 6.5 `npm run build` exits 0 — 87cb6f0

#### Manual

- [x] 6.6 Reverting the `match-windows.ts` fix makes the fall-back tests fail again (red evidence), then the fix is restored — 87cb6f0

### Phase 7: Port `check-saved-routes.ts`

#### Automated

- [x] 7.1 `npm test` exits 0 with the 12 ported saved-route tests — 1550d03
- [x] 7.2 `npm run lint` exits 0 — 1550d03
- [x] 7.3 `npm run check:saved-routes` still exits 0 — 1550d03

### Phase 8: Cookbook, command docs and known-gap notes

#### Automated

- [x] 8.1 `rg "TBD — see §3 Phase 1" context/foundation/test-plan.md` returns nothing — 58a3e22
- [x] 8.2 `npx prettier --check context/foundation/test-plan.md AGENTS.md` exits 0 — 58a3e22
- [x] 8.3 `npm test` and `npm run lint` exit 0 — 58a3e22

#### Manual

- [x] 8.4 A reader unfamiliar with the phase can add a new unit test and a new integration test by following §6.1 and §6.2 alone — 58a3e22
