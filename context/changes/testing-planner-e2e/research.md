---
date: 2026-12-06T01:25:00+01:00
researcher: Cursor agent
git_commit: dbf44469a1a48990cdaa516ac3bd9f5190b55f97
branch: main
repository: velo-window
topic: "Phase 3 planner E2E: provider-outage alert, assessment facet, marker visibility, CI gate wiring, test-plan fixes"
tags: [research, codebase, e2e, playwright, planner, ride-search, ci, test-plan]
status: complete
last_updated: 2026-12-06
last_updated_by: Cursor agent
---

# Research: Phase 3 planner E2E (outage alert, assessment facet, marker visibility, CI gate, test-plan fixes)

**Date**: 2026-12-06T01:25:00+01:00
**Git Commit**: `dbf4446` (working tree dirty: `context/foundation/test-plan.md` has the uncommitted Phase 3 row and scope note)
**Branch**: main

## Research Question

From `change.md`, five items on top of the existing Playwright setup, `seed.spec.ts` and `planner-search-and-save.spec.ts` (not redone):

1. A spec proving a provider outage shows a visible alert, not an empty or optimistic result.
2. The assessment facet while the AI call is off in the E2E env: model stub in E2E versus integration tests.
3. Key-map-element visibility: a cheap token or contrast check, only if sufficient.
4. `npm test` replaces the four `check:*` steps in CI; decide whether E2E gets a CI step.
5. Fill test-plan section 6.5 and fix the stale section 4 e2e row and section 5 gate rows.

## Summary

- **Item 1 needs no production change and no new mock.** The forecast mock already answers 503 for a start latitude at or above 53 (`tests/e2e/mocks/forecast-mock.mjs:11,16,62-66`), and the map's initial centre is 52.07, zoom 6 (`RoutePicker.tsx:31-32,252`). A spec that places the start north of the map's vertical centre reaches the outage. On this path the server answers 502 `WEATHER_UNAVAILABLE` (`search.ts:44-49`), the hook maps it to a fixed sentence (`useRideWindowSearch.ts:16-20,70`), and `RideSearchResults` renders it with `role="alert"` and renders no windows (`RideSearchResults.tsx:163-167`, `112-143`).
- **Item 2 is a real choice, not a gap to close by default.** With no key the service skips the model (`ride-window-search.ts:79-81`), and the UI shows the forecast plus a non-alert note, with no verdict chip (`RideSearchResults.tsx:77-82,89-103,107-109`). Verdict correctness (caps, malformed output, unavailable) is pinned at service level in integration and unit tests. What no test proves is the UI rendering of a verdict. A model stub in E2E needs production plumbing that does not exist (the OpenRouter URL is a constant, `openrouter.ts:5,75`).
- **Item 3: a contrast check is not sufficient alone, and today it would fail for the Start marker.** On the repo's own tokens and an assumed OSM land colour `#f2efe9`, the Start fill (`--primary`) has contrast 1.49:1 and its border (`--foreground`) 1.13:1; the Turnaround fill is 11.46:1 and the route line 8.13:1 (computed in this research, see Detailed Findings). The land colour is assumed, not measured in the repo.
- **Item 4: the scripts are fully duplicated by Vitest.** All four `check:*` scripts are ported case for case into `tests/unit/*.test.ts`, and CI already runs `npm test` before them (`ci.yml:21-25`). Dropping them loses no named case. E2E in CI needs a Docker-based Supabase, a created test user, generated `.dev.vars.e2e`, and a browser install; none of that exists in CI or in the repo as automation.
- **Item 5:** the stale statements are listed under Detailed Findings with line numbers; section 6.5 can follow the bold-label bullet shape of 6.1 to 6.3.

## Detailed Findings

### 1. Provider-outage alert (item 1)

Path, outage branch only (start latitude at or above 53 against the mock):

- Mock: any `GET /v1/forecast` whose `latitude` is non-finite or at or above `NORTHERN_OUTAGE_LATITUDE = 53` gets status 503 (`forecast-mock.mjs:16,62-66`). The header comment states specs choose the outage by where they place the start point (`:10-11`). Any other path gets 404 (`:70`).
- App: a non-OK weather response becomes `WeatherServiceError("WEATHER_UNAVAILABLE")` (`open-meteo.ts:54-61`); the route handler turns it into 502 with `{ error: { code: "WEATHER_UNAVAILABLE", ... } }` (`search.ts:44-49`). The model is never reached on this path: the forecast is fetched first (`ride-window-search.ts:117`) and the throw leaves the function before `recommendForWindows` (`:157`).
- Hook: a non-OK response, or a body that is not a search response, sets `{ status: "error", code, message }` using the fixed per-code sentence (`useRideWindowSearch.ts:16-20,67-71`). A network failure or malformed body also maps to `WEATHER_UNAVAILABLE` (`:70,73`).
- View: in the `error` state the panel renders one `<p role="alert">` with the message, and nothing from the success branch (`RideSearchResults.tsx:163-167`). The success branch is what renders "Searched day", window headings, forecast tables and verdict chips (`:112-143`, `76-109`).
- The existing success-path spec already asserts `getByRole("alert")` count 0 (`planner-search-and-save.spec.ts:88`), so an alert in the outage spec is distinguishable from the success path.

What the spec can assert without message text, using only roles and behaviour: the alert is visible; no `level: 3` window heading, no `rowheader`, no "Searched day" text and no verdict label (Go, Caution, No-go) is present; the search button is usable again afterwards. The literal expected values the risk text asks for apply to the success path; on the outage path the expected result is the absence of any window.

Geometry (derived estimate, to be verified when the spec runs): at zoom 6 and latitude about 52 one degree of latitude spans roughly 74 px (256 x 2^6 / 360 / cos 52 deg). The start must be at least 0.93 deg north of 52.07, so at least about 69 px above the map's vertical centre; the lg map is 448 px tall (`h-112`, `RoutePicker.tsx:368`), so clicking 100 to 120 px above centre is inside the frame. A turnaround 40 px east is about 0.88 deg of longitude, roughly 55 to 60 km at latitude 53 to 54, inside `MIN_LEG_KM = 1` to `MAX_LEG_KM = 100` (`geometry.ts:15,18`).

Cheap recovery check available in the same spec: the "Clear route" button exists (`RoutePicker.tsx:385-386`), and a start south of the threshold gives a normal result; this proves the alert is replaced by the success branch, not sticky. Whether that adds value beyond the single-state assertion is a plan decision.

Overlap check against integration tests: `provider-failure.test.ts` and `timeout-weather.test.ts` pin the service and route status (502 and `WEATHER_UNAVAILABLE`); nothing renders the hook or panel (`test-plan.md:375-377`, and the explore pass found no component renderer). So the browser-side mapping from 502 to a visible alert is covered only by this spec.

### 2. Assessment facet (item 2)

Observed behaviour (this inspected path):

- With `OPENROUTER_API_KEY` missing or blank, or under 2 s of budget, the service skips the model, returns `recommendation: null` per window and `recommendationStatus: "unavailable"` (`ride-window-search.ts:74-81`). `.dev.vars.e2e` declares only `SUPABASE_URL` and `SUPABASE_KEY` by name (values not read), so every search in the current E2E env takes this path.
- UI in that case: windows and forecast table render; no verdict block, because the block is gated on `recommendation` being truthy (`RideSearchResults.tsx:89-103`); a muted footer note renders for `unavailable` and `invalid-output`, and it is a `<p>` without a role (`:77-82,107-109`, text at `:10-13`). There is no distinct "AI off" state.
- With a recommendation: `VerdictBadge` renders the literal label Go, Caution or No-go in a `<p>` with token colours (`:15-33`); `verdictAdjusted` adds a one-line note (`:93`). The verdict is conveyed by text, not colour alone.

Already proven below the UI: malformed output yields `invalid-output` with no verdict; HTTP, provider and timeout failures yield `unavailable`; blank key and budget skip make zero model calls; over-optimistic verdicts are capped (`tests/integration/ai-boundary.test.ts`, `provider-failure.test.ts`, `timeout-model.test.ts`, `tests/unit/verdict-guard.test.ts`; summary from the explore pass with anchors such as `ai-boundary.test.ts:404-418,435-477`).

Not proven by any test: that `VerdictBadge`, the adjusted-verdict note and the two status notes render what the response says. There is no component renderer: Vitest runs `environment: "node"`, `include: ["tests/**/*.test.ts"]` (`vitest.config.ts:8-12`), and no jsdom or Testing Library dependency is in `package.json`.

Cost of a model stub in E2E:

- The OpenRouter endpoint is a module constant, used directly by `fetch` (`openrouter.ts:5,75`); only `WEATHER_BASE_URL` is overridable (`astro.config.mjs:40-41`, `search.ts:39-41`). A stub would need a new optional base-URL setting through the astro env schema (`astro.config.mjs`), `search.ts`, `searchRideWindows` options and `requestRecommendations`, mirrored in `vitest.config.ts:17-24`, plus a mock server, a build-time append like `point-build-at-mock.mjs:8`, and a non-empty dummy key in `.dev.vars.e2e`. That is a production-code change, which the test plan says must be approved in `/10x-e2e` (`test-plan.md:78`).
- Integration tests keep working under such a change only if the default host is unchanged (`tests/support/fetch-router.ts:22-23`).

Options for the plan (decision stays with the user at plan time):

- A. Leave verdict logic to integration and unit tests; in E2E add only negative, role-free assertions on the AI-off path (no verdict label rendered alongside the windows). Cheapest; leaves chip rendering unproven.
- B. Add the base-URL override and an OpenRouter mock so E2E shows one go, one caution or capped result. Proves the rendering and the cap end to end; costs a production change and overlaps `ai-boundary`.
- C. A one-off component test of `RideSearchResults` (adds a DOM test environment as a new dependency). Out of the "e2e + gates" scope as stated.

### 3. Marker visibility (item 3)

What the planner draws on the map: Start marker, Turnaround marker, route polyline, OSM raster tiles and Leaflet zoom controls; nothing else under `src/` uses Leaflet (`RoutePicker.tsx:128-161,110-125,253`; hazards are not map layers). Markers are `divIcon`s, so the classic default-marker PNG breakage does not apply (`:182-183`, `:145-152`).

Colour sources:

- Start fill `var(--primary)`, Turnaround fill `var(--primary-foreground)` (`RoutePicker.tsx:54-57`); marker border `var(--foreground)` and a shadow from `var(--background)` (`:63-64`); route line `color: "var(--secondary)"`, weight 4, opacity 0.9, dashed (`:117-122`), plus `.route-line { stroke: var(--secondary) }` (`global.css:134-137`).
- The app is dark-only (`Layout.astro:15`, `global.css:6`). Active values: `--primary #d0bcff`, `--primary-foreground #381e72`, `--secondary #4f378b`, `--foreground #e6e0e9` (`global.css:43-53`).
- The ESLint literal-colour rule does not read `global.css` (`eslint.config.js:89-99`). No contrast or WCAG code exists in `.ts`, `.tsx`, `.js` or `.mjs` files (searched by the explore pass).

Computed here (WCAG relative-luminance ratio, assumed land `#f2efe9`, which is the OSM standard-layer land colour; this is background knowledge and was not measured in the repo, and the earlier `test-plan-refresh-2026-12-05/research.md:107-108` carried the same value as a hypothesis):

| Element | Colour | Ratio vs `#f2efe9` |
| --- | --- | --- |
| Start fill | `#d0bcff` | 1.49 |
| Marker border (both markers) | `#e6e0e9` | 1.13 |
| Turnaround fill | `#381e72` | 11.46 |
| Route line | `#4f378b` | 8.13 |

So on light tiles the Start marker's fill and its border are both near the land colour; only the shadow (45 % of `--background`) separates it. A token contrast gate with a 3:1 floor for non-text graphics would fail on Start today; that is a product finding the gate would surface, not a flake.

What E2E does and does not see: the existing spec waits for `getByRole("button", { name: "Start" })` to be visible (`planner-search-and-save.spec.ts:68-70`). Markers are focusable with an `aria-label` (`RoutePicker.tsx:154-161`). Map tiles are stubbed to a 1x1 transparent PNG (`planner-search-and-save.spec.ts:16-19,54-56`), so there is no real basemap behind the markers in E2E. Playwright's visibility rule (knowledge, not repo evidence): a non-empty bounding box and not `visibility:hidden`; `opacity: 0` and a transparent fill still count as visible. The route line has no assertion and no accessible role.

Failure modes against the cheap check:

| Failure | Token or contrast test | Browser |
| --- | --- | --- |
| Low contrast of marker or line on light tiles | catches it (reference tile colour fixed in the test) | only with real or painted tiles |
| A `var(--x)` renamed or removed in `.dark` | partial (names used by `RoutePicker` resolved against `.dark`) | yes |
| `leaflet.css` import broken | no | yes (broken panes, controls) |
| Map init failure swallowed (`RoutePicker.tsx:284-286`) | no | yes: the Start marker never appears, the existing spec fails |
| Polyline stroke or opacity regression | partial (token only) | needs an assertion on computed stroke; none exists |

Conclusion for the plan: the cheap check is sufficient for the colour-pair subclass only; map-load and DOM-presence failures are already caught by the existing spec's marker assertions. "Key elements" can be scoped to the two markers and the line, with the line checked by tokens only. Open choice: where the check lives (a Vitest unit test reading `global.css` and the marker constants, which would first require a decision on the Start marker colour or an accepted failing/allow-listed state).

### 4. CI gate wiring (item 4)

Scripts versus Vitest (inspected: the four `scripts/check-*.ts` files and `tests/unit/*.test.ts`; explore pass summary):

- `check:windows` has 37 named cases, all in `tests/unit/window-matching.test.ts` (which adds 3 more), with DST coverage in `window-matching-dst.test.ts` and `integration/dst-day.test.ts`. `check:recommendations` has 33 cases, all in `tests/unit/recommendations.test.ts`. `check:route` has 13 cases in `tests/unit/route.test.ts`, extended by `verdict-guard.test.ts`. `check:saved-routes` has 14 cases in `tests/unit/saved-routes.test.ts`. Each unit file's header says it is a port (`:1-4`).
- No script-only assertion was found. Besides `package.json:12-16` and `ci.yml:22-25`, references are in docs and history (`context/foundation/roadmap.md:60`, `test-plan.md`, archived changes) and one comment in `ai-boundary.test.ts:46`; no husky hook, `AGENTS.md` or README entry. `scripts/` contains only these four files.
- CI today runs `npm test` (`ci.yml:21`) and then the four scripts (`:22-25`); the work is removing those four lines and deciding whether to delete the scripts and `package.json` entries (plan decision; the AGENTS.md command list does not mention them).
- `npm test` excludes E2E only because its `include` pattern is `*.test.ts` (`vitest.config.ts:10`), while specs are `*.spec.ts`. CI relies on `tests/support/astro-env.setup.ts` since commit `4a6e75d`, so model-call tests pass without a `.env`.

E2E in CI (what is observed, then knowledge):

- Needs: `.env.e2e` or job env with `E2E_USERNAME` and `E2E_PASSWORD` (`playwright.config.ts:7-9`, `auth.setup.ts:6-9`); `.dev.vars.e2e` with the local Supabase URL and key, read because the E2E server runs with `CLOUDFLARE_ENV=e2e` (`playwright.config.ts:56-58`); the forecast mock plus a build that appends `WEATHER_BASE_URL` (`point-build-at-mock.mjs:8`); both saved-routes migrations (`supabase/migrations/`).
- Not automated in the repo: creating the test user (`test-stack.md` only names the variables), and `supabase/seed.sql` does not exist although `supabase/config.toml` points at it (`config.toml:60-65` per the explore pass; whether `supabase start` tolerates the missing file was not tested).
- The Playwright config is already CI-aware: `forbidOnly`, 2 retries, 1 worker, no server reuse when `CI` is set, and a 180 s server timeout (`playwright.config.ts:21-23,53-54`).
- `ci.yml` builds once with the hosted-project secrets (`:26-29`); the E2E server builds again with `CLOUDFLARE_ENV=e2e` through the Playwright `webServer` (`playwright.config.ts:50-56`). A shared `dist` between the two is not safe; the E2E build overwrites it.
- Knowledge, not repo evidence: GitHub-hosted `ubuntu-latest` runners include Docker, so `npx supabase start` is feasible. Estimated extra wall clock (an estimate, not measured): Supabase image pull and start about 2 to 8 min cold, browser install about 1 to 3 min, E2E build and start about 1 to 3 min, specs a few minutes.

Options for the plan: keep E2E local-only (the current gate row) and document why; a separate, non-blocking job (manual or scheduled) with a scripted user and generated `.dev.vars.e2e`; or a blocking PR job. A user-creation script is a prerequisite for either CI option.

### 5. test-plan.md fixes (item 5)

Stale or future-tense statements, quoted from `context/foundation/test-plan.md` with lines checked against the file (lines from the explore pass confirmed where read directly):

- Section 1 (`:33-40`): "growing, server-side only" and "There are no browser, component, or authorization tests yet" — a Playwright runner and two E2E specs exist (`package.json` `@playwright/test`, `tests/e2e/`).
- Section 4 e2e row (`:120-121`): "n/a until setup", "Not installed as of 2026-12-05", "`@playwright/test` is not a dependency yet" — installed at `^1.65.2` (`package.json`; `test-stack.md` says 1.65.2).
- Section 4 grounding note (`:127-128`): "No Playwright dependency exists in the repo and CI has no browser step" — the first half is stale, the second still true.
- Section 4 unit row (`:117`): says the `check:*` checks stay until Phase 3; changes with item 4.
- Section 5 (`:143-150`): "script checks ... required (wired); replaced by the runner in section 3 Phase 3"; "unit + integration required after Phase 1" and "provider-failure and freshness integration required after Phase 2" read as future although both phases are complete (`:88-89`) and `npm test` runs in CI (`ci.yml:21`); "planner core-flow E2E ... local ... planned" while the spec exists; "planner marker-visibility check ... optional after Phase 3" depends on item 3.
- Section 6.6 Phase 2 note (`:375-377`): "The client hook and the results panel are untested (no component renderer, no e2e)" — partly stale: the success path of both is now exercised by the search-and-save spec; the results panel's verdict and status-note rendering is still untested (Findings 2).
- Section 6.6 Phase 1 note (`:336-337`, confirmed): the `check:*` steps "stay until Phase 3" — resolves with item 4.
- Section 6.5 (`:321-323`) is "TBD". Sections 6.1 to 6.3 use bold-label bullets (Run, Where and naming, Seam and similar) with concrete paths, commands and anti-patterns; 6.4 is a single TBD line. Section 6.5 can follow 6.1 to 6.3, listing: run commands (`npx playwright test`, single spec), spec location and naming, the seed and auth setup (`storageState`), the three env names (`.env.e2e`, `.dev.vars.e2e`, `CLOUDFLARE_ENV`), the server-side forecast mock and the latitude-based outage, tile stubbing, role and behaviour assertions, cleanup by API, and the "no E2E where an integration test would catch it" guard.
- The §2 risk #7 row's hot-spot count ("33 commits/30d", `:58`) was flagged as a commit-versus-touch count by an earlier pass; not part of this change's five items.

## Code References

- `tests/e2e/mocks/forecast-mock.mjs:11,16,62-66` - 503 for latitude at or above 53; 404 for unknown paths (`:70`)
- `src/components/ride-search/RoutePicker.tsx:31-32,252` - Poland centre and zoom 6 as the initial view
- `src/components/ride-search/RoutePicker.tsx:54-64,110-125,128-161` - marker fills, border, polyline, divIcon markers
- `src/components/ride-search/RoutePicker.tsx:284-286` - map init failure swallowed
- `src/components/hooks/useRideWindowSearch.ts:16-20,67-73` - per-code fixed messages; non-OK or unparsable becomes `WEATHER_UNAVAILABLE`
- `src/components/ride-search/RideSearchResults.tsx:15-33,76-109,112-143,163-167` - verdict chip, status notes, success branch, alert
- `src/pages/api/ride-windows/search.ts:39-49` - env wiring and 502 mapping
- `src/lib/services/ride-window-search.ts:74-81,117,157` - model skip, forecast first, recommendation last
- `src/lib/recommendation/openrouter.ts:5,75` - hard-coded model endpoint
- `src/styles/global.css:43-53,134-137` - dark tokens and route-line stroke
- `playwright.config.ts:7-9,21-23,50-58` - env loading, CI settings, E2E server and `CLOUDFLARE_ENV`
- `.github/workflows/ci.yml:21-29` - `npm test`, four `check:*` steps, hosted-secret build
- `vitest.config.ts:8-12` - Node environment, `*.test.ts` include

## Architecture Insights

- Server-side provider calls cannot be intercepted in the browser, so E2E stubs the provider with a local server selected by an env-overridable base URL. This exists for weather only; the model has no equivalent seam.
- The mock selects its behaviour from the request (latitude), so a spec picks a scenario by where it clicks; this keeps each spec self-contained and parallel-safe, and creates no data.
- The UI error surface is one fixed sentence per code, so "an alert shows" is the only claim an E2E can make about errors; the typed code stays with integration tests (`test-plan.md:78`).
- The UI conveys the verdict by text; colour is secondary, so a contrast gate matters for map graphics, not for the verdict chip.

## Historical Context (from prior changes)

- `context/changes/test-plan-refresh-2026-12-05/research.md:107-108` - hypothesis that Start fill versus OSM land is about 1.49:1; this research reproduces the number from the tokens and flags the land colour as still unmeasured.
- `context/changes/test-plan-refresh-2026-12-05/research.md:44,115` - `/10x-e2e-setup` does not create users outside the local stack; `npm test` does not run Playwright.
- `context/changes/testing-forecast-failure/` - Phase 2 integration coverage for provider failure and freshness; its note about the untested hook and panel is partly superseded (Section 5).

## Related Research

- `context/changes/testing-forecast-failure/` and `context/changes/testing-runner-ai-boundary/` (Phases 1 and 2, both complete); no `research.md` read from them for this pass beyond the notes in `test-plan.md` section 6.6.

## Open Questions

1. Assessment facet: option A, B or C (Findings 2). Option B needs approval of a production change.
2. Marker visibility: is a Start colour change in scope, or does the gate record the current ratio? A 3:1 floor fails today for Start.
3. CI: local-only, non-blocking job, or blocking job for E2E; and who owns a scripted test-user and `.dev.vars.e2e` generation (none exists).
4. Delete `scripts/check-*.ts` and the four `package.json` entries, or only drop the CI steps.
5. Whether the supabase `seed.sql` path in `config.toml` needs fixing for `supabase start` in CI (not tested here).
6. Outage spec: one state only, or also the recovery path through "Clear route".
7. Not verified in a running browser: the outage click geometry (derived above), and whether `supabase start` and the full Playwright suite run in a clean CI environment.
