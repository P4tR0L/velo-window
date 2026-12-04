---
date: 2026-12-05T00:35:00+01:00
researcher: Patryk Kaczmarek
git_commit: 5c1aa58691bba54b759a624ece6cccfbf3493aca
branch: main
repository: velo-window
topic: "Test-plan refresh 2026-12-05: what the guide edits need to know about /10x-e2e-setup, /10x-e2e, and a browser E2E for the planner flow"
tags: [research, test-plan, e2e, playwright, supabase, open-meteo, openrouter, ci]
status: complete
last_updated: 2026-12-05
last_updated_by: Patryk Kaczmarek
---

# Research: Test-plan refresh 2026-12-05

**Date**: 2026-12-05T00:35:00+01:00
**Git Commit**: 5c1aa58691bba54b759a624ece6cccfbf3493aca (main; working tree had only the new change folder untracked)
**Scope note**: The refresh edits only `context/foundation/test-plan.md`. This research changes nothing in `src/`, `tests/`, config or CI.

## Research Question

From `change.md`: (1) are `/10x-e2e-setup` and `/10x-e2e` installed, and what do they prescribe (blocker if missing); (2) what does the guide need to say, grounded in the repo, for the new Phase 3 "Planner E2E in the browser": how an E2E controls the server-side weather and AI calls, how the sign-in test user is created, whether the gate runs in CI or only locally, and what `playwright-cli` is; (3) confirm the facts the seven edits depend on (old Phase 2 status, risk #7 evidence, section cross-references).

## Summary

- **No blocker.** Both skills exist in this checkout, with their references. They are machine-local: `.cursor/skills/` is gitignored (`.gitignore:30`), so a clone or the CI runner does not have them.
- **The brief's "not installed as of 2026-12-05" holds for the runner, not for the skills.** `@playwright/test` is not in `package.json` or `node_modules` (`npm ls @playwright/test` printed `(empty)`); there is no `playwright.config.*`, no `tests/e2e`, no `context/foundation/test-stack.md`, and `playwright-cli` is not on `PATH`. The skills themselves are present. The §4 wording must say which of the two is meant.
- **Neither provider call can be redirected today.** The OpenRouter URL is a hardcoded constant and the weather adapter's `baseUrl` option is never passed by the search service. An E2E that controls the forecast and the assessment needs two small production changes (an env-overridable base URL for each). `/10x-e2e` requires the user to approve such a change before it is made.
- **Sign-in goes to a hosted Supabase project, not a local one.** `.env` and `.dev.vars` both have a `SUPABASE_URL` host of `zihtnyrrcwvwlwgegjmv.supabase.co`, the project ref linked in `supabase/.temp/linked-project.json` (name `velo-window-test`). The setup skill forbids creating test users outside a local stack, so the plan must choose between local Supabase (Docker; the Docker CLI is installed, but its engine was not running during this research) and the hosted `velo-window-test` project.
- **Gate placement is open.** CI today has no browser step and no Docker/Supabase step; it already runs `npm test` and the four `check:*` scripts side by side.
- **One fact in the brief needs a correction before the guide is edited:** "33 commits/30d" for `src/components/ride-search` was measured as 12 commits; 33 is the number of file touches. Separately, `npm test` is already a CI step, so the gate wiring in the new Phase 3 is the removal of the four `check:*` steps, not the addition of `npm test`.

## Detailed Findings

### 1. Are the E2E skills installed, and what do they prescribe

Observed (inspected `.cursor/skills/` with a directory listing, this checkout only):

- `10x-e2e-setup/` has `SKILL.md` and 5 references (`e2e-quality-rules.md`, `playwright-setup-templates.md`, `seed-test-pattern.md`, `test-stack-e2e-schema.md`, `tool-wiring.md`).
- `10x-e2e/` has `SKILL.md` and 6 references (`browser-driven-generation.md`, `e2e-anti-patterns.md`, `e2e-prompt-template.md`, `e2e-quality-rules.md`, `mocking-external-apis.md`, `seed-test-pattern.md`).
- `.cursor/skills/playwright-cli/` does not exist (the command skill that `10x-e2e-setup` step 5 installs).
- `.gitignore:30` ignores `.cursor/skills/`.

What `/10x-e2e-setup` prescribes (`.cursor/skills/10x-e2e-setup/SKILL.md`, steps 1-7): detect, install `@playwright/test` and `npx playwright install chromium`, write `playwright.config.ts` (`webServer` on build + preview, a `setup` project with `storageState` at `playwright/.auth/user.json`, `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`), write `tests/e2e/auth.setup.ts` that signs in through the real UI with `E2E_USERNAME` / `E2E_PASSWORD`, write and green one seed test, wire `playwright-cli`, record a `## E2E` section in `context/foundation/test-stack.md`. It never touches CI workflows, and it will not create a test user outside a local stack ("create users outside the local stack" is on its will-not list). For the seed risk it picks the browser-level risk "quickest to make green without mocks", so for this repo it will likely pick the signed-out redirect rather than the planner flow.

What `/10x-e2e` prescribes (`.cursor/skills/10x-e2e/SKILL.md`): a gate (browser-level fit, feature built, test absent), then plan, generate, review, verify per risk, with a budget of typically one test per risk and rarely more than 1-3 per phase. Verify includes a deliberate break of production behaviour and a residue check on data the test wrote. A standalone run is `/10x-e2e <risk-id>`; it does not edit CI.

Consequence for the guide: the "few specs, one per risk-bearing flow" wording in the brief matches the skill's own budget. The brief's "runner and authoring via /10x-e2e-setup and /10x-e2e" is accurate; "playwright-cli generates specs" is accurate (see 6).

### 2. How the server-side weather and AI calls can be controlled

Observed, this inspected path only (`POST /api/ride-windows/search`):

- The route calls `searchRideWindows(parsed.data, { recommendation: { apiKey: OPENROUTER_API_KEY, model: OPENROUTER_MODEL } })` (`src/pages/api/ride-windows/search.ts:39-41`). The browser only calls the route (`src/components/hooks/useRideWindowSearch.ts:60`), so `page.route()` in a spec cannot see the weather or AI call; this agrees with `10x-e2e/references/mocking-external-apis.md` ("On the server ... the request never passes through the browser").
- Weather: `FORECAST_BASE_URL = "https://api.open-meteo.com"` (`src/lib/weather/open-meteo.ts:6`). `fetchHourlySamples` accepts `options?.baseUrl` (`:13`, `:124`), commented "production call sites never set it". The only production caller passes three arguments (`src/lib/services/ride-window-search.ts:115`), and `SearchOptions` has only a `recommendation` field (`ride-window-search.ts:37-39`). Result: the override exists in the adapter, but nothing carries it from env or request to the adapter.
- AI: `OPENROUTER_CHAT_COMPLETIONS_URL` is a hardcoded `const` (`src/lib/recommendation/openrouter.ts:5`) used at `:75`. There is no override.
- Env plumbing: the four server secrets are declared in `astro.config.mjs` `env.schema` and mirrored inline in `vitest.config.ts`. A new optional variable would need to be added to both (the guide already says so in §6.6 Phase 1).
- Runtime: the build uses `@astrojs/cloudflare` (`astro.config.mjs`), so `npm run preview` runs in workerd. The reference `mocking-external-apis.md` step 4 states, for that adapter, that the preview does not read the process environment and reads a copy of `.dev.vars` in `dist/server/.dev.vars`, and that appending the variable between build and preview worked on one Astro 6 app. It was not run on this repo during this research; treat it as a candidate, not a verified fact for this repo.
- A missing or blank `OPENROUTER_API_KEY` makes the recommendation step skip with status `unavailable` (`ride-window-search.ts:77-79`). So an E2E that must show an assessment needs a key value present (a dummy value is enough once the AI URL is redirected to a stub), and the real key in `.dev.vars` would spend money if the redirect failed.
- The forecast stub must be time-relative. The service rejects a body whose earliest sample is not today's local date or that does not cover the current hour (`ride-window-search.ts`, age proxy block after `:115`; documented in test-plan §6.6 Phase 2). A static JSON fixture served by a stub server would start failing the day after it was written, so the stub must build its rows from the current date at request time. This matches how `tests/support/forecast.ts` builds bodies relative to a controlled `startDate`, but that helper is Vitest support code under `tests/support`; whether an E2E mock server can import it is a plan question.
- Options the guide should list (research decides none for the user): (a) stub servers for both providers started as extra `webServer` entries, plus the two base-URL overrides; (b) live providers (flaky and, for OpenRouter, paid; the guide already names live-provider flakiness as an anti-pattern); (c) leave the weather live and stub only the AI. Option (c) fails the brief's rule that expected values are literals from the forecast the test supplies.
- Browser-side network: the map loads tiles from `https://tile.openstreetmap.org/{z}/{x}/{y}.png` in the browser (`src/components/ride-search/RoutePicker.tsx:39`, `:253`), so `page.route()` can stub tiles. The component's only fallback is for Leaflet failing to load (an empty frame, `RoutePicker.tsx` catch block after `:281`); no code path was inspected for failed tile requests, so what the map does without tiles is unverified. Whether a tile-less map is acceptable for the E2E is a plan question.

### 3. How the sign-in test user is created

Observed:

- Sign-in posts a form to `/api/auth/signin`, which calls `supabase.auth.signInWithPassword` and redirects to `/` on success or to `/auth/signin?error=...` on failure (`src/pages/api/auth/signin.ts:3-19`). Only `/` is in `PROTECTED_ROUTES` (`src/middleware.ts:4`); the search route returns 401 when `locals.user` is missing (`search.ts:22-24`).
- The sign-in form is a React island (`client:load`, `src/pages/auth/signin.astro:10`), so the setup template's hydration warning applies (input typed before hydration is lost).
- `.env` and `.dev.vars` each contain `SUPABASE_URL`, `SUPABASE_KEY` and `OPENROUTER_API_KEY` names; values were not read. For both files the `SUPABASE_URL` host is `zihtnyrrcwvwlwgegjmv.supabase.co`, which equals the `ref` in `supabase/.temp/linked-project.json` (project name `velo-window-test`). Neither file points at `127.0.0.1`.
- A local stack is configured: `supabase/config.toml` has `site_url = "http://127.0.0.1:3000"` (`:154`) and `enable_confirmations = false` (`:209`, `:244`; two sections match, not disambiguated here), and `README.md` documents `npx supabase start` with Docker. The `supabase` CLI is a devDependency. Two migrations exist (`supabase/migrations/20261130140000_saved_routes.sql`, `...210000_saved_routes_update_delete.sql`).
- Docker: `docker --version` printed 28.5.1, and `docker info` failed to connect to the Docker Desktop engine pipe, so the daemon was not running when checked. No process listened on ports 4321, 54321 or 3000.
- The setup skill's rule (`playwright-setup-templates.md`, "Test user (local only)"): confirm the backend is local, otherwise "stop and ask - never create test users in a shared or production backend". Here the backend in env is hosted, so the skill would stop and ask. The decision belongs to the user: local Supabase through Docker (per-run isolation, needs a different `SUPABASE_URL` and key for the E2E run and a way to create the user), or the hosted `velo-window-test` project (no Docker, but the E2E would write saved routes into a shared project).
- Data the flow writes: saving a route writes rows through `/api/saved-routes` (Supabase, row-level security). The `/10x-e2e` verify step requires the test to clean up its own rows and to check for residue.

### 4. Where the E2E gate can run

Observed:

- `.github/workflows/ci.yml` runs on push and pull request to `main`, on `ubuntu-latest`, Node 22: `npm ci`, `npx astro sync`, `npm run lint`, `npm test`, `npm run check:windows`, `check:recommendations`, `check:route`, `check:saved-routes`, then `npm run build` with `SUPABASE_URL` and `SUPABASE_KEY` secrets (`ci.yml:14-31`). There is no browser install, Docker or Supabase step.
- So `npm test` is already a CI step, and the four `check:*` steps run next to it. The brief's phrase "npm test replaces the check:_ CI steps" is consistent with that, but the guide's current text ("The `check:_` scripts and their CI steps stay until §3 Phase 4", §6.6 Phase 1) describes the state before replacement; the replacement itself is still undone.
- Local Node is v24.22.1 while `.nvmrc` and CI use Node 22 (`.nvmrc` named in AGENTS.md); this matters only for `process.loadEnvFile` in the setup template (Node 20.12+), which both satisfy.
- Local-only versus CI is a real choice, with the facts above: CI would need a browser install and a Supabase backend (local stack in the runner, or the hosted project through secrets) plus the two stub servers; local-only needs none of that but gives no PR signal. This research does not choose; the guide's §5 entry stays `planned` per the brief.

### 5. Old Phase 2 reconciliation and cross-references

- `context/changes/testing-forecast-failure/change.md` has `status: implemented`. In its `plan.md`, the `## Progress` section (Phases 1-4, rows 1.1 to 4.4, read in full) has every row `[x]`, each with a commit SHA; the file holds 21 `- [x]` rows. The only 4 occurrences of the text `- [ ]` in that file are prose: three "Implementation Note" lines (`plan.md:119,166,229`) and the convention line (`plan.md:316`). So the reconciliation from `planned` to `complete` is supported.
- Guide lines that mention phase numbers and need renumbering when old Phase 3 and 4 swap (from a grep of `test-plan.md`, current line numbers): `:86` (table row 4), `:102` and `:318` (`check:*` stay until §3 Phase 4), `:103` ("see Phase 3" for endpoint testing), `:107` and `:113` (Phase 4 smoke), `:130` ("replaced by the runner in §3 Phase 4"), `:133` ("required after §3 Phase 3"), `:134` ("optional after §3 Phase 4"), `:300` (§6.4 TBD, Phase 3), `:305` (§6.5 TBD, Phase 4). The Phase 1 and Phase 2 notes in §6.6 keep their numbers.
- Stale text outside the seven edits: §1 "Test-base profile: sparse. No test runner is configured ... Nothing covers API routes, authorization, provider calls, or the UI" (`test-plan.md:33-37`) is false for the runner and for provider and route tests (`tests/integration` has 7 files, `tests/support/route.ts` calls the real handler). The "61 commits" hot-spot scope sentence (`:30-31`) is a count at 2026-12-04. Whether to fix either is a plan decision; the brief lists neither.
- Risk #7 evidence, measured now on `main` with `git log --since='30 days ago'`: `src/components/ride-search` has 12 commits touching it; per-file counts are `RideSearch.tsx` 8, `RideSearchForm.tsx` 7, `SavedRoutesPanel.tsx` 7, `RideSearchResults.tsx` 6, `RoutePicker.tsx` 4, `format.ts` 1, summing to 33. So "33 commits/30d" in the brief and in the current guide is the file-touch total, not the commit count. For comparison, `src` plus `supabase` together have 33 commits in the same window today, and `src/pages` 15, `src/lib/weather` 6. The guide already carried one such miscount (weather, corrected 10 to 4 on 2026-12-04, §6.6 Phase 1). The plan should state the directory figure as 12 commits (or "33 file touches in 12 commits"), dated 2026-12-05.
- Section 6.6 Phase 2 note (`test-plan.md:358-360`): "The client hook and the results panel are untested (no component renderer, no e2e)" - present and supports risk #7's source. `src/components/hooks/useRideWindowSearch.ts` and `RideSearchResults.tsx` are the files it names in effect.
- Roadmap: `context/foundation/roadmap.md:103` still lists "Automated test runner" under Parked; out of scope per the brief (fix via `/10x-roadmap`).

### 6. What `playwright-cli` is (Context7, `/microsoft/playwright-cli`, queried 2026-12-05)

Confirmed by the Context7 excerpts from the project's README and `skills/playwright-cli/references/test-generation.md`: install with `npm install -g @playwright/cli@latest`; every `playwright-cli` action prints the equivalent Playwright TypeScript, and the workflow is plan, generate, heal; generated specs are run with `npx playwright test <file>` (the docs use `PLAYWRIGHT_HTML_OPEN=never` to suppress the report). The npm registry shows `@playwright/cli` 0.1.25 and `@playwright/test` 1.65.2 as latest at the time of this research (`npm view`); the guide's pinned version is to be filled only after setup, so these are context, not the pin. This agrees with the brief's grounding note, including "no Playwright dependency exists in the repo and CI has no browser step".

### 7. The planner flow the E2E drives, and what is observable (risk #7)

Observed on this inspected path:

- Flow: `/auth/signin` (labels `Email`, `Password`, button `Sign in`; `SignInForm.tsx:47,59,81`) then `/` (heading "Ride planner", `src/pages/index.astro`). The route is set by clicking the Leaflet map twice (start, then turnaround; `RoutePicker.tsx:255-266`), or the "Use my location" button only centres the map (`:303-345`), so it cannot place points. Map markers are keyboard-focusable, titled `Start` and `Turnaround`, with `aria-label` set (`:148-161`); the route status line reads "Tap the map to set the start, then the turnaround." until both points exist (`:90-97`).
- Search: select fields labelled "Day of the week", "From", "Until", "Max wind (km/h)", "Min temperature (°C)" (`RideSearchForm.tsx:149-192`), submit button "Find ride windows" (`:211`).
- Result states, in `RideSearchResults.tsx`: loading text; success with a `<ol>` of window cards (a heading with the hour range, a verdict chip with the literal label "Go", "Caution" or "No-go" for `recommendation.verdict`, and an hourly forecast table with Hour, Temp, Wind, Gust, Rain); an empty-result paragraph; and an error state with `role="alert"`. There is a fixed message per error code (`useRideWindowSearch.ts:15-19`), but the typed code itself is not rendered in the DOM; the only code-specific element is the "Go to sign in" link for `UNAUTHENTICATED` (`RideSearchResults.tsx:168-175`). So an E2E can assert "an alert is visible" and, for the recommendation failure, the note paragraph exists, but it cannot read the typed code from the page. This fits the brief's "visible typed error" only as "an alert shows", and it fits the "asserting message text" anti-pattern only if the test avoids matching the string.
- AI failure keeps the windows and shows a note without `role="alert"` (`RideSearchResults.tsx:10-13`, `:104-108`), so the test must locate it by structure or text.
- Save: "Save route" button with a name field (`SavedRoutesPanel.tsx:168,349`), a "Saved" notice (`:24`) and per-row buttons `Edit <name>` and `Delete <name>` (`:538`, `:553`), which a cleanup can use.
- Marker visibility: the app is dark-only (`src/layouts/Layout.astro:15`, `src/styles/global.css:6`). Marker fills come from tokens: Start `var(--primary)` (`#d0bcff` in `.dark`), Turnaround `var(--primary-foreground)` (`#381e72`), border `var(--foreground)` (`#e6e0e9`), route line `--secondary` (`#4f378b`) (`RoutePicker.tsx:54-57`, `:63-65`, `src/styles/global.css:44-54`, `:135-137`). The tiles are OpenStreetMap's light default. Computing WCAG contrast against an assumed tile land colour of `#f2efe9` (an approximation from memory, not measured from a live tile): Start fill 1.49:1, Start border 1.13:1, Start fill versus its own border 1.32:1, Turnaround fill 11.46:1, route line 8.13:1. If the assumed tile colour is close to real, the Start marker has low contrast on the map, and that is the case a token or contrast check would catch without a browser. This is a hypothesis for the plan to verify against real tile colours; it is not a confirmed defect.
- Hydration: `RideSearch` and the sign-in form are islands (`client:load`); the Astro-specific wait in the setup template (`astro-island[ssr]` gone) applies. Astro here is 6.3.1 (`npm ls`), so the Astro 7 preview-daemon note in the template does not apply.

## Code References

- `.gitignore:30` - `.cursor/skills/` is ignored (E2E skills are machine-local)
- `.github/workflows/ci.yml:14-31` - CI steps; no browser/Docker/Supabase step; `npm test` and `check:*` both run
- `package.json` - no `@playwright/test`; `test` is `vitest run`; four `check:*` scripts remain
- `vitest.config.ts` - `include: ["tests/**/*.test.ts"]` (E2E specs under `tests/e2e/*.spec.ts` would not match)
- `src/pages/api/ride-windows/search.ts:22-24,39-41` - 401 without a user; env passed to the service
- `src/lib/weather/open-meteo.ts:6,13,124` - hardcoded base URL; unused `baseUrl` option
- `src/lib/services/ride-window-search.ts:37-39,77-79,115` - `SearchOptions` shape; missing-key skip; adapter call without the override
- `src/lib/recommendation/openrouter.ts:5,75` - hardcoded OpenRouter URL
- `src/middleware.ts:4` - only `/` is protected
- `src/pages/api/auth/signin.ts:3-19` - form post, redirect on success and failure
- `src/components/ride-search/RoutePicker.tsx:39,54-65,148-161,253-266` - tiles, marker tokens, marker a11y, click-to-place
- `src/components/ride-search/RideSearchResults.tsx:10-13,104-108,163-176` - states and the alert
- `src/components/hooks/useRideWindowSearch.ts:15-19,60-73` - fixed message per code, fallback to WEATHER_UNAVAILABLE
- `src/styles/global.css:44-54,135-137` and `src/layouts/Layout.astro:15` - dark tokens, route line, dark-only
- `supabase/config.toml:154,209,244`, `supabase/.temp/linked-project.json` - local stack config; linked hosted project
- `context/foundation/test-plan.md:30-37,86,102-107,111-114,130-134,300,305,318` - lines the refresh touches
- `context/changes/testing-forecast-failure/{change,plan}.md` - status `implemented`; Progress rows
- `context/foundation/roadmap.md:103` - the out-of-scope parked item
- `.cursor/skills/10x-e2e-setup/SKILL.md`, `.cursor/skills/10x-e2e/SKILL.md`, and their `references/` - what the skills prescribe

## Architecture Insights

- The provider seams for E2E are one step behind the seams for integration tests: integration tests stub global `fetch` in Node (`tests/support/fetch-router.ts`), which does not exist for a built workerd preview. The cheapest E2E-controllable seam is the base-URL override, and the weather adapter already carries half of it.
- The freshness rule makes stubbed forecast bodies time-bound, so a stub for E2E must generate rows relative to "now" instead of replaying a file.
- The planner's typed error codes stop at the hook; the DOM shows one fixed sentence per code. A browser test therefore proves "the user sees an error state", while the typed code is proven by the existing route-seam integration tests (`tests/integration/provider-failure.test.ts`). The guide's wording for risk #7 should not promise that E2E proves the typed code.
- Marker visibility is decided by token values plus a base map that the app does not control; a token or contrast check needs an agreed tile reference colour.

## Historical Context (from prior changes)

- `context/changes/testing-forecast-failure/plan.md` - old Phase 2; Progress rows 1.1-4.4 all `[x]` with SHAs; `change.md` status `implemented`.
- `context/changes/testing-forecast-failure/research.md` - earlier research on the freshness proxy and provider failures (source of the age-proxy facts used in section 2).
- `context/archive/2026-12-02-planner-ui-contract/plan.md` - the planner UI contract, the dev-only `/dev/planner-states` page (not registered in production builds) and the "visual gate" done by screenshots at desktop and phone width; relevant because the guide's §7 excludes pixel snapshots while that change used saved screenshots as a manual gate.
- `context/changes/testing-runner-ai-boundary/` - old Phase 1; established the Vitest setup and that the `check:*` scripts stay until the gate wiring.

## Related Research

- `context/changes/testing-forecast-failure/research.md`

## Open Questions

For the plan (user decisions, none settled by this research):

1. **Test-user backend.** Local Supabase through Docker (the engine was not running when checked), or the hosted `velo-window-test` project? The setup skill refuses the hosted option without an explicit decision.
2. **Production changes.** Approve an optional OpenRouter base URL (and its env schema entry and `vitest.config.ts` mirror) and a way to pass the weather base URL from env to the adapter. Without both, the E2E cannot control the forecast and the assessment; with only the AI one it cannot honour "expected values are literals from the forecast the test supplies".
3. **Gate placement.** Local-only, or a CI step (needs a browser install, a Supabase backend and the stub servers on the runner)?
4. **Tiles.** Stub the OSM tile requests in the browser, or let them load?
5. **Skills location.** Because `.cursor/skills/` is gitignored, should the guide say the two skills are local tooling and not part of the repo?
6. **Brief corrections to confirm:** state the `ride-search` hot-spot as 12 commits (33 file touches) rather than "33 commits/30d"; say in §4 that the skills are present and the runner is not; whether to also fix the stale "Test-base profile: sparse" paragraph in §1. (The old Phase 2 reconciliation needs no confirmation: its Progress rows are all `[x]`, section 5.)
7. **Marker visibility.** Does the Start-marker contrast hypothesis need a real tile colour reading before the guide keeps "token or contrast check if sufficient"?
