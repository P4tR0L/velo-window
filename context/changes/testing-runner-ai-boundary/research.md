---
date: 2026-12-04T19:55:00+01:00
researcher: Patryk Kaczmarek
git_commit: 015cd995e65ccc53022654d03c3e56abe6478a04
branch: main
repository: velo-window
topic: "Test-plan Phase 1: runner bootstrap, AI-boundary protection (Risk #1) and window-matching boundaries (Risk #6)"
tags: [research, testing, vitest, ai-boundary, verdict-guard, match-windows, dst, cloudflare]
status: complete
last_updated: 2026-12-04
last_updated_by: Patryk Kaczmarek
---

# Research: Phase 1 — runner bootstrap, Risk #1 (AI verdict boundary), Risk #6 (window matching)

**Date**: 2026-12-04T19:55:00+01:00
**Researcher**: Patryk Kaczmarek
**Git Commit**: 015cd995e65ccc53022654d03c3e56abe6478a04 (working tree: only untracked `context/` files; no source changes)
**Branch**: main
**Repository**: velo-window

## Research Question

Ground rollout Phase 1 of `context/foundation/test-plan.md` (change `testing-runner-ai-boundary`): for Risk #1 and Risk #6, ground the real failure path in code, verify or correct the response guidance, locate existing tests, name the cheapest useful layer, flag speculative risks and misleading hot-spot evidence; and ground how to bootstrap the runner (Cloudflare/workerd adapter constraints, ESLint and CI wiring) and how the four existing script checks map into it.

## Summary

1. **`getViteConfig()` from the project's `astro.config.mjs` does not start under Vitest.** Observed with `vitest@5.1.2`, `@astrojs/cloudflare@13.5.0`, `@cloudflare/vite-plugin@1.40.0`: startup error "The following environment options are incompatible with the Cloudflare Vite plugin: "ssr" environment: `resolve.external` …". The test-plan guidance ("Vitest via `getViteConfig()`") is correct only with `getViteConfig(..., { configFile: false, … })` plus an inline `env.schema`; that variant ran 3 of 3 spike tests, including `import "@/…"`, `astro:env/server`, fake clock and a stubbed `fetch`.
2. **Risk #1 is real but narrower than the plan states.** Malformed or unusable model output never produces a verdict (observed: `recommendation: null` + typed status). The only server-side guard on a *schema-valid* verdict is a wind-headwind cap (`verdictCap`); every other dimension (rain, crosswind gusts, text/verdict consistency) is guarded by the prompt alone. "A successful schema parse means the verdict is safe" and "prompt wording is the guard" are both false for those dimensions (observed/derived below).
3. **Risk #6 hides a real defect that the existing checks cannot see:** the matcher keys samples by local `date+hour`, and on a DST fall-back day two provider samples share one key; the earlier one is silently dropped. Observed: a thunderstorm code in the first 02:00 hour of 2026-10-25 (Europe/Warsaw) does not exclude any slot, and a 0–6 window is offered. The four script checks never call the timezone conversion at all.
4. **Hot-spot evidence needs a correction:** `git log --since=2026-11-04 -- src/lib/weather` returns 4 commits (last on 2026-11-30), not 10. In a repo whose first commit is 2026-06-04 and which has 61 commits in that window, churn is a weak likelihood signal for either risk.

## Detailed Findings

### A. Risk #1 — where model output is validated, overridden and shown

**Flow (this inspected path: `POST /api/ride-windows/search` → `searchRideWindows`):**

- Matching runs first and removes every slot with a hazard (`src/lib/weather/match-windows.ts:113-127`: `findHazards(start, end)`, then `closeRun(); continue;` when `hazards.length > 0 || tooWindy || tooCold`). The model only ever receives already-matched windows (`src/lib/services/ride-window-search.ts:137-139`).
- The model call is one `fetch` to `OPENROUTER_CHAT_COMPLETIONS_URL` (`src/lib/recommendation/openrouter.ts:75`), asking for strict `json_schema` output (`openrouter.ts:91-93`). The schema comment itself says providers may not enforce it (`src/lib/recommendation/output-schema.ts:14-17`), so the answer is re-validated.
- Validation (`output-schema.ts:67-90`, `openrouter.ts:98-115`): non-2xx, network error, provider `error`, missing/blank content → `RecommendationError("unavailable")`; present but invalid content (bad JSON, schema failure, wrong count, duplicate or out-of-range `windowIndex`) → `"invalid-output"`. All-or-nothing: one bad entry rejects the whole answer.
- Override: on success, each verdict becomes `worseVerdict(aiVerdict, verdictCap(slots, bearing, maxWindKmh))` (`src/lib/route/verdict-guard.ts:84`, called at `ride-window-search.ts:92`). The cap uses server-side `window.slots`, not anything from the model.
- Rejection path: `withoutRecommendation(status)` (`ride-window-search.ts:72-75`, `:98`) returns the window with `recommendation: null`. The UI then renders the forecast table plus a note (`src/components/ride-search/RideSearchResults.tsx:10-13`, `:79-82`) and no verdict badge (badge only inside `recommendation && (` at `:89`). The API still answers HTTP 200 with the windows (`src/pages/api/ride-windows/search.ts:41-42`).
- External boundary: the only network calls in this path are global `fetch` at `open-meteo.ts:57` and `openrouter.ts:75`. The client (`src/components/hooks/useRideWindowSearch.ts:60-69`) only checks `isSearchResponse` shape and passes the server verdict through; it does not recompute it.

**Cap semantics (`verdict-guard.ts:53-62`):** `no-go` if any slot's *gust headwind* is strictly above `maxWindKmh`; `caution` if any slot's *sustained headwind* is `>= 0.75 × maxWindKmh`; otherwise `go`. Headwind is `speed × |cos(windFrom − bearing)|` (`verdict-guard.ts:25-30`), unknown direction = full speed.

**Spike results** (throwaway tests with `fetch` stubbed per URL, Open-Meteo-shaped forecast, fake system time 2026-11-18T10:00Z, Thursday 14–16 window, `maxWindKmh` 25, route heading due east or similar; spike files were deleted, see Appendix for the fixture shape):

| Scenario (model verdict is schema-valid unless stated) | Observed result |
|---|---|
| Model "go", gust 40 km/h from the bearing axis, limit 25 | `no-go`, `verdictAdjusted: true` |
| Model "go", sustained 20 / gust 24 head-on, limit 25 (≥ 75%) | `caution`, `verdictAdjusted: true` |
| Model "go", rain probability 100 %, weather code 65, temp exactly at rider minimum | stays `go`, `verdictAdjusted: false` |
| Any of the three above: model summary text | unchanged "Great conditions, ideal ride." shown beside the capped badge |
| Model content `"go!"` (not JSON) | `recommendationStatus: "invalid-output"`, `recommendation: null` |
| Schema-valid answer with 2 entries for 1 window | `"invalid-output"`, `recommendation: null` |
| OpenRouter HTTP 500 | `"unavailable"`, `recommendation: null`, window still listed |

**Verification of the response guidance:**

- *"Any malformed output never reaches the user as go"* — **supported** for the inspected path: every malformed/short/duplicate/unusable shape in `parseRecommendations` returns `null`, and no code path builds a verdict without a successful parse. A window with `recommendation: null` is still listed as a matched window, with no verdict (`RideSearchResults.tsx:89-103`).
- *"Over-optimistic never reaches the user as go"* — **only for headwind**. Derived from the code: `WindowSlot` (`src/types.ts:51`) carries `precipProbability` and `tempC` but no `weatherCode` (which exists only on `HourlySample`, `src/types.ts:33`), and `verdictCap` reads only `gustKmh`, `windKmh`, `windDirectionDeg` (`verdict-guard.ts:57-58`). Observed: rain 100 % passes as `go`.
- *"Contradicts the weather or hazard data"* — hazards are excluded **upstream by matching, not by the verdict guard**. The guard cannot see weather codes, so it is no second line of defence if matching misses a hazard (see Risk #6, DST finding).
- **Crosswind gusts are invisible to the cap** (derived + arithmetic). `headwindKmh(100, 90, 0)` evaluated to `6.1e-15`, so a gust perpendicular to the route contributes ~0 to both thresholds. The matcher admits a slot when sustained wind is within the limit and gust is below 60 km/h (`match-windows.ts:114`, `danger-rules.ts:39`; existing case "wind basis: sustained 20 with gust 45 and max 25 passes", `scripts/check-window-matching.ts:137-144`). So a 10 km/h limit, 10 km/h sustained, 59 km/h crosswind gust is admitted and capped at `go`. I did not run this exact input through the service; it follows from the two code paths and the arithmetic above. Whether crosswind gusts should affect the verdict is a product decision, not a test question.
- **Verdict/text contradiction** is not validated anywhere (observed): the model's `summary`/`routeAdvice` can say "ideal" while the badge says No-go. The only hint is a fixed string "Verdict lowered because of headwind on one leg." (`RideSearchResults.tsx:93`), shown for any adjustment, including one caused by gusts.
- **No cap when the model is unavailable** (observed): `recommendForWindows` returns before `applyServerVerdict` (`ride-window-search.ts:77-79`, `:98`). A window whose gust headwind would be `no-go` is listed with only a forecast table and "Recommendation unavailable right now…". It is not shown as "go", but the computed cap is not surfaced either. Product choice for the plan.
- *"A successful schema parse means the verdict is safe"* — **false** (rain case above). *"Prompt wording is the guard"* — **false for wind headwind** (server cap), **true for everything else** (rain, crosswind gusts, text consistency).

**Existing tests (inspected scope: the four files in `scripts/`, pattern search for `searchRideWindows|requestRecommendations|fetchHourlySamples|toLocalDateTime|applyServerVerdict|verdictCap`):**

- `scripts/check-route.ts:181-246` covers `verdictCap` boundaries (74.9 %, exactly 75 %, gust equal to the limit vs +0.01, unknown direction); `:297-322` covers `applyServerVerdict` (cap lowers, `no-go` never improved, `verdictAdjusted` flag).
- `scripts/check-recommendations.ts:280-510` covers `parseRecommendations` rejection shapes and schema/limits agreement.
- **Not covered by any script:** `requestRecommendations` (HTTP + provider error translation), the composition in `recommendForWindows`/`searchRideWindows` (cap applied per window, `recommendation: null` on failure), and the UI note. These are the integration seam the plan asks for.
- Oracle quality: the cap cases use a fixed bearing 0, a fixed limit of 100 and wind directions of 0 or `null` only (`check-route.ts:29`, slot default `windDirectionDeg: 0`). Several expected values are built from the imported implementation constant (`CAUTION_HEADWIND_SHARE * LIMIT_KMH`, lines 195, 212, 225, 299), though the same file pins the constant to `0.75` at line 194. Non-axis bearings are never exercised; at 60° with speed 100, `speed × |cos|` evaluated to `50.000000000000014`, so an exact-boundary expectation at a non-axis angle would be decided by floating-point rounding. Practical likelihood is very low (the bearing is a computed float), so treat this as a test-authoring pitfall, not a product defect.

**Cheapest useful layer:** unit tests for `verdictCap`/`applyServerVerdict` with independently derived scenarios (rider limit and physical wind as literals) + one integration file calling the exported `searchRideWindows(request, { recommendation: { apiKey } })` with global `fetch` stubbed per URL (works today: spike used only `vi.stubGlobal`-style stubbing, a fake clock and no internal mocks). The API route is **not** needed for Risk #1: it adds only auth (401) and zod parsing (`search.ts:22-36`) and imports `astro:env/server`, which belongs to Phase 3.

**Misleading/speculative:**

- The model-index-swap case (valid schema, `windowIndex` values reordered so texts describe the wrong window): the parser reorders by index (`output-schema.ts:80-90`) and cannot detect it. Speculative; no evidence of occurrence.
- XSS from model text: the strings are rendered as React text children (`RideSearchResults.tsx:91-100`); not a Risk #1 path.

### B. Risk #6 — window matching at boundaries and in local time

**Time-zone source:** the request asks Open-Meteo for `timezone=auto` and `timeformat=unixtime` (`open-meteo.ts:91-92`); the response's `timezone` name is the single source. Each epoch is converted with `Intl.DateTimeFormat(…, hourCycle: "h23")` (`src/lib/weather/local-time.ts:10-34`), both for samples (`open-meteo.ts:108`) and for "now" (`ride-window-search.ts:120`). The rider's own time zone is never used.

**Bounds (verified in code):**

| Rule | Operator | Source |
|---|---|---|
| Sustained wind limit | slot passes when `windKmh <= max` (excluded if `>`) | `match-windows.ts:114` |
| Minimum temperature | slot passes when `tempC >= min` (excluded if `<`) | `match-windows.ts:115` |
| Hour range | `startHour` inclusive, `endHour` exclusive | `match-windows.ts:97` |
| Gust hazard | `>= 60` on the end sample | `danger-rules.ts:4,39` |
| Heat hazard | `>= 35` on either sample | `danger-rules.ts:7,36` |
| Search today vs next week | today if `endHour*60 > nowMinutes` | `match-windows.ts:38` |
| Drop a finished hour today | `(hour+1)*60 <= nowMinutes` | `match-windows.ts:99` |

**Existing coverage (inspected: `scripts/check-window-matching.ts`, 37 cases):** wind 25 vs 25.1, temp 10 vs 9.9, gust 60 vs 59.9, heat 35 vs 34.9, both samples for codes/heat, midnight rollover (hour 23 uses next day 00:00), 16:30/16:59/17:00 target-date switch, hour-in-progress. These use **literal** expected values (e.g. `:112-125`, `:166-172`), and the safety invariant (`:254-295`) states "Independent oracle: literal limits, looked up directly in the raw samples" and uses its own literal 60/35 and code list. That part of the guidance ("avoid oracles lifted from the implementation") is already met for matching; the weaker oracles are in `check-route.ts` (above). Small gap: no case with `now` exactly at an hour boundary (e.g. 16:00 for a 15–17 range).

**"The existing script checks cover everything" — false.** Inspected scope: all four files under `scripts/`; searches for `toLocalDateTime`, `Intl`, `Europe/`, `America/`, `DST`, `fetchHourlySamples` found no reference. Matching is fed `LocalNow` and `HourlySample` literals that already carry local date/hour, so the conversion layer (`local-time.ts`, `open-meteo.ts:100-120`) and the "now" derivation are untested.

**DST findings (observed, Europe/Warsaw, via `searchRideWindows` with a stubbed forecast and fake clock):**

- Supporting fact (Node `Intl`, observed): 2026-10-25T00:00Z and 01:00Z both format as local `02:00`; 2026-03-29T00:00Z → `01:00`, 01:00Z → `03:00` (no local 02:00).
- **Fall-back defect.** `findRideWindows` builds `index` with `index.set(sampleKey(date, hour), sample)` over all samples (`match-windows.ts:70-71`), so the later of two samples with the same local key wins. Spike: weather code 95 on the 2026-10-25T00:00Z sample (first 02:00), all else benign, range 0–6 on Sunday → result `windows: [[0,6]]`, `noMatchMessage: null`. The thunderstorm hour is dropped and a six-slot window spanning seven elapsed hours is offered. The verdict guard cannot catch it (no `weatherCode` on `WindowSlot`). Practical exposure: one night per year per DST zone, and only for ranges that include the repeated hour (02:00–03:00 in Europe). The test plan's Likelihood "Low" for #6 holds; impact on that day would be safety-relevant.
- **Spring-forward behaviour (observed, conservative).** Missing local 02:00 makes slot 01 (needs 02) and slot 02 gap-excluded; result `[[0,1],[3,6]]`. This never offers an unevaluated slot; it hides one valid elapsed hour. Acceptable fidelity gap, not a safety failure.
- Prior intent: `context/archive/2026-11-17-ride-window-search/plan.md:36,65` chose `unixtime` + `Intl` conversion "so hours stay correct across a DST change", but nothing covers the duplicate-key outcome. Treat as unaddressed, not as a settled design.

**Cheapest useful layer:** unit tests on `toLocalDateTime` with literal epoch→local expectations (including both DST edges) and on `findRideWindows` with samples built from those; one integration case through `searchRideWindows` (stubbed forecast, fake clock) for the DST day. A test asserting *correct* behaviour on the fall-back day fails today, so the plan must decide: fix the keying in Phase 1, or land the case as a documented known failure.

**Hot-spot evidence:**

- `git log --since=2026-11-04 -- src/lib/weather` → 4 commits (6d50454 2026-11-30, 49486ed 2026-11-19, 16ec39d and 18d0aab 2026-11-18). The plan's "10 commits/30d" was not reproduced with this command; per file in the same window: `match-windows.ts` 2, `local-time.ts` 1, `open-meteo.ts` 3, `danger-rules.ts` 1. The union with `recommendation`, `route`, `services` is 9 commits. The repo's first commit is 2026-06-04, so the 61-commit window is not a short history — but the weather code was last touched 2026-11-30.
- Risk #1's code (`src/lib/recommendation`, `route/verdict-guard.ts`, `services/ride-window-search.ts`) was last touched 2026-11-30 as well. Likelihood for #1 rests on the roadmap (M-03 changes inputs) and the PRD guardrail, not on churn.

### C. Runner bootstrap

**Current state (observed):** no Vitest/Jest/MSW in `node_modules`; no `*.test.*`/`*.spec.*` files under `src` or `scripts`; `package.json` has four `check:*` scripts (lines 12-15) run by CI after lint (`.github/workflows/ci.yml:20-24`) on Node 22; `.nvmrc` pins 22.14.0 (local shell Node was v24.22.1).

**Adapter constraint (observed):** `@astrojs/cloudflare` injects `@cloudflare/vite-plugin` into the Vite config in its `astro:config:setup` hook (`node_modules/@astrojs/cloudflare/dist/index.js:~134-141`, `viteEnvironment: { name: "ssr" }`), and `getViteConfig` runs that hook (`node_modules/astro/dist/config/index.js`, `runHookConfigSetup`). The plugin validates environment options at `configResolved` and throws. Vitest startup fails with the error quoted in the Summary. `getViteConfig(…, { adapter: undefined })` (second argument) failed identically.

**Working configurations (spike on Windows, local Node v24.22.1, `vitest@5.1.2`; `vitest` requires Node `^22.12.0 || ^24.0.0 || >=26.0.0` and `vite ^6.4 || ^7 || ^8`, per Context7; installed `vite` is 7.3.3 via the `overrides` entry):**

| Config | Result |
|---|---|
| `getViteConfig({ test: {…} })` with the project's `astro.config.mjs` | Startup error (above) |
| same, second arg `{ adapter: undefined }` | Startup error |
| `getViteConfig({ test: {…} }, { configFile: false, output: "server", env: { schema: { SUPABASE_URL, SUPABASE_KEY, OPENROUTER_API_KEY, OPENROUTER_MODEL via envField.string({ context: "server", access: "secret", optional: true }) } } })` | 3/3 passed: an extension-less relative import of `local-time`/`match-windows`, `vi.useFakeTimers` + `vi.setSystemTime`, `vi.spyOn(globalThis, "fetch")`, `import("@/lib/services/ride-window-search")`, `import("astro:env/server")` |
| plain `defineConfig` from `vitest/config` + manual `@` alias | 2/3 passed; `import("astro:env/server")` → "Cannot find package" |

Implications:

- Phase 1's targets (`src/lib/**`) import no virtual modules. `astro:env/server` appears only in `src/pages/api/ride-windows/search.ts:2`, `src/lib/supabase.ts:3`, `src/lib/config-status.ts:1`, and `astro:middleware` in `src/middleware.ts:1`. Route/middleware tests (Phase 3) are the first consumers; the `configFile: false` variant resolved `astro:env/server` but I did not import the route or middleware under it.
- Tests ran in Node, not workerd. Timezone behaviour (`Intl`) in the Worker runtime is not exercised by this setup. `@cloudflare/vitest-pool-workers` was not evaluated (not installed; out of the scope the plan asks for).
- Whether `getViteConfig` with `configFile: false` skips React/Tailwind plugins is by construction (the config is not read); I did not test component rendering, which is not in scope.
- Spike side effects: `vitest` was installed with `--no-save`, the spike files were removed, and `npm prune` removed the package (`node_modules/vitest` absent; `git status` shows only the pre-existing untracked `context/` files). npm printed "install-scripts" warnings for `workerd`, `esbuild`, `supabase` postinstalls; Vitest ran regardless.

**Network-edge stubbing:** both providers are called with the global `fetch` (`open-meteo.ts:57`, `openrouter.ts:75`), so stubbing `fetch` per URL is an edge stub with no internal mocking; `msw` is not installed and not needed for this phase (plan choice). Clock: `searchRideWindows` reads `Date.now()` (`ride-window-search.ts:107`) and `new Date()` (`:116`); `vi.setSystemTime` governs both (spike). `AbortSignal.timeout(...)` is created per search (`:108`, `:87`); the budget branch `remainingMs < MIN_RECOMMENDATION_MS` (`:78-79`) can only be reached by advancing the faked clock inside the weather stub — not tried.

**ESLint:** `eslint.config.js` uses `strictTypeChecked` with `projectService`; `tsconfig.json` includes `**/*`, so new `*.test.ts` and `vitest.config.ts` are linted without config changes. Current state: `npx eslint scripts` exits 0, so the existing script files already pass this ruleset. The UI-contract `no-restricted-syntax` rule applies to `src/**/*.{ts,tsx,astro}` strings only (`eslint.config.js`, `uiContractConfig`): tests placed under `src/` would be subject to the hex/`rgb(`/palette-class literal ban; tests outside `src/` would not. `no-console` is `warn` (the scripts use `process.stdout.write`). No Vitest ESLint plugin is installed; whether strict rules such as `unbound-method` flag `vi` mocks was not tested.

**CI:** add one step (e.g. `npm test`) after `npm run lint` (`ci.yml:20`) and before build; Vitest needs no secrets (the build step alone receives `SUPABASE_*`, `ci.yml:25-28`). Plan §5 says the script steps stay required until Phase 4 replaces them, so Phase 1 runs both. Note `package.json` has no `test` script yet and lint-staged only covers `eslint`/`prettier` (`package.json` lint-staged block).

**Mapping the four script checks (inspected: all four files):**

| Script (npm script) | Cases (`run:` entries) | Imports under test | Risk relevance |
|---|---|---|---|
| `check-window-matching.ts` (`check:windows`) | 37 | `ride-criteria`, `danger-rules`, `match-windows`, `describe-no-match` | #6 (matching, hazards, weekday/today logic) |
| `check-recommendations.ts` (`check:recommendations`) | 33 | `compass`, `output-schema`, `prompt`, schema type | #1 (output contract) |
| `check-route.ts` (`check:route`) | 13 | `geometry`, `verdict-guard`, `ride-search-request` schema | #1 (cap) |
| `check-saved-routes.ts` (`check:saved-routes`) | 12 | `geometry`, saved-route schemas, mapping | none of #1/#6 (Risks #3/#5 neighbourhood) |

Total 95 cases; 353 `assert.*(` call sites by regex (the plan's "360 assertions, about 1,800 lines" ≈ 1,792 lines: 543 + 347 + 328 + 574). Each script is a `cases: Case[]` array of `{ name, run }` driven by a fail-fast `runAll()` (e.g. `check-window-matching.ts:66`, `:553-571`), so a port is mechanical: one `it(name, run)` per entry. Constraints that stay while scripts live: scripts load via Node type-stripping, so `src/types.ts` (header comment), `src/lib/schemas/ride-fields.ts` (header comment) and imports in these modules use relative `.ts` paths and no non-relative aliases; tests run through Vitest can use `@/`. Whether `node:assert/strict` works unchanged inside Vitest was not run; Vitest's own `expect` is the documented path.

## Code References

- `src/lib/route/verdict-guard.ts:53-62` - `verdictCap`: gust headwind `>` limit → no-go; sustained `>= 0.75×limit` → caution
- `src/lib/route/verdict-guard.ts:78-87` - `applyServerVerdict`: `worseVerdict(ai, cap)`, `verdictAdjusted = verdict !== aiVerdict`
- `src/lib/services/ride-window-search.ts:66-100` - `recommendForWindows`: skips AI if no key/budget; per-window cap; `withoutRecommendation(status)` on any failure
- `src/lib/services/ride-window-search.ts:103-151` - `searchRideWindows`: forecast fetch, local "now", current-hour check, matching, recommendation
- `src/lib/recommendation/openrouter.ts:70-118` - `requestRecommendations`: the model-provider HTTP edge and error translation
- `src/lib/recommendation/output-schema.ts:67-92` - `parseRecommendations`: all-or-nothing validation
- `src/lib/weather/match-windows.ts:70-71` - sample index keyed by local date+hour (last wins) — DST defect
- `src/lib/weather/match-windows.ts:97-127` - slot loop with bounds and hazards
- `src/lib/weather/local-time.ts:21-34` - epoch → local date/hour/minute via `Intl`
- `src/lib/weather/open-meteo.ts:57,91-92,100-120` - weather HTTP edge, `timezone=auto`, `unixtime`, sample conversion
- `src/components/ride-search/RideSearchResults.tsx:10-13,79-103` - what the user sees on rejection and on a lowered verdict
- `scripts/check-route.ts:181-246,297-322` - existing cap/guard cases
- `scripts/check-window-matching.ts:254-295` - literal-oracle safety invariant
- `@astrojs/cloudflare/dist/index.js:~134-141` - injects `@cloudflare/vite-plugin` into the Vite config
- `.github/workflows/ci.yml:19-28` - CI order: `astro sync`, lint, four checks, build

## Architecture Insights

- The AI boundary is "validate shape, then clamp verdict by wind geometry, matching owns hazards." There is no single check that ties text, verdict and weather together; protection is layered and each layer sees different data (matcher: hazards and limits; cap: wind vectors; prompt: everything else).
- Core logic is pure and exported with relative `.ts` imports; the only I/O is two `fetch` calls, which makes the service-level integration test cheap and mock-free beyond the HTTP edge.
- Astro-specific virtual modules are confined to routes, middleware and two small lib files, so Phase 1 does not need an Astro runtime at all.

## Historical Context (from prior changes)

- `context/archive/2026-11-19-ai-ride-recommendation/plan.md:13,42,259` — a test framework was explicitly out of scope; the script pattern was chosen. Supported by the repo state.
- `context/archive/2026-11-17-ride-window-search/plan.md:36,65` — chose `unixtime` + `Intl` for DST correctness. Partial: conversion is DST-aware (observed), but the duplicate local hour collides in the matcher (observed).
- `context/foundation/roadmap.md:103` — "Automated test runner" was parked; this change is the first to reverse that.
- `context/foundation/lessons.md` does not exist.

## Related Research

- `context/archive/2026-12-02-planner-ui-contract/research.md` and `context/changes/planner-ui-contract/research.md` — UI token work; not related to this phase.

## Open Questions

1. **DST fall-back defect:** fix in Phase 1 (change the sample index so duplicate local hours are not silently dropped, or conservatively exclude slots touching an ambiguous hour), or land the failing case as a known defect? Product/plan decision.
2. **Wind-only cap:** should the server guard cover crosswind gusts, rain probability or heavy-rain codes, or is "prompt only" accepted for them? Without that decision tests can only pin current behaviour.
3. **AI unavailable:** should the server cap verdict be shown when no recommendation exists?
4. **Text/verdict consistency:** accept a lowered badge beside optimistic model text, or validate/replace the text?
5. **Runner config shape:** `getViteConfig` with `configFile: false` + inline env schema (works, duplicates the env schema) versus plain `vitest/config` (works for `src/lib`, lacks `astro:env/server`). Phase 3 needs `astro:env/server`.
6. **Test location:** `tests/` or colocated `*.test.ts`; colocated under `src/` brings the UI-contract literal lint into tests.
7. **Not verified:** runtime-faithful (workerd) behaviour; Node 22.14 (CI/`.nvmrc`) execution of the spike (it ran on Node 24); `node:assert` inside Vitest; the `recommendForWindows` time-budget branch.

## Appendix: spike fixture shape (files deleted)

- Forecast stub: JSON `{ timezone, hourly: { time: [unix seconds…], temperature_2m, wind_speed_10m, wind_gusts_10m, weather_code, precipitation_probability, wind_direction_10m } }`, 8 days of hourly rows from midnight UTC of the day before the target; defaults 15 °C, 10 km/h, gust 20, code 1, rain 0 %, from 270°.
- Model stub: `{ choices: [{ message: { content: JSON.stringify({ recommendations: [{ windowIndex, summary, routeAdvice, styleTips: [2 items], verdict }] }) } }] }`.
- `fetch` replaced per URL (`open-meteo` vs `openrouter`); `vi.useFakeTimers()` + `vi.setSystemTime(...)`; calls `searchRideWindows(request, { recommendation: { apiKey: "k" } })`.
