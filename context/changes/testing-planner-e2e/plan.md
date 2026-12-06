# Planner E2E, Marker Check and CI Gate Implementation Plan

## Overview

Rollout Phase 3 of `context/foundation/test-plan.md`, narrowed on 2026-12-06 to what the existing Playwright setup, `seed.spec.ts` and `planner-search-and-save.spec.ts` do not cover. All of it serves risk #7 (a planner change breaks the core flow in the browser, or makes key map elements invisible), plus one cross-cutting gate change.

- A new E2E spec proves a provider outage shows a visible alert and no window, and that the alert is replaced by normal windows once the rider clears the route and picks a start the provider can serve.
- The AI-off success path gets one role-free negative assertion: no verdict label is rendered next to the windows.
- A Vitest unit test checks the map-marker and route-line colours from the design tokens against the OSM land colour. Start's current low contrast is recorded as a known gap, not fixed.
- `npm test` becomes the only CI logic gate: the four `check:*` CI steps, scripts and `package.json` entries are removed.
- `test-plan.md` is brought up to date, §6.5 is written, and E2E is recorded as local-only with the reason.

## Current State Analysis

- The forecast mock answers 503 for a start latitude at or above 53 and 404 for unknown paths (`tests/e2e/mocks/forecast-mock.mjs:16,62-70`). The map starts centred on 52.07, 19.48 at zoom 6 (`RoutePicker.tsx:31-32`), so a click above the map's vertical centre reaches the outage.
- On that path the server answers 502 `WEATHER_UNAVAILABLE`, the hook sets an error state with a fixed sentence, and `RideSearchResults` renders one `<p role="alert">` with none of the success branch (`RideSearchResults.tsx:163-167`). Integration tests pin the 502; nothing renders the hook or panel, so this spec is the only proof of the browser-side mapping.
- The existing success-path spec already asserts `getByRole("alert")` count 0 and exact window headings (`planner-search-and-save.spec.ts:88`). It sets no `OPENROUTER_API_KEY`, so every E2E search skips the model: windows and forecast render, a non-alert status note appears for `unavailable`, and no verdict chip (`RideSearchResults.tsx:89-103,107-109`). The chip is a `<p>` whose whole text is "Go", "Caution" or "No-go" (`:15-33`).
- Marker fills, border and the route line use tokens: Start `var(--primary)`, Turnaround `var(--primary-foreground)`, border `var(--foreground)`, line `var(--secondary)` (`RoutePicker.tsx:54-64,117-122`, `global.css:134-137`). The app is dark-only, so the `.dark` block is the live palette (`global.css:43-53`). Contrast against the assumed OSM land colour `#f2efe9`: Start fill 1.49, marker border 1.13, Turnaround fill 11.46, route line 8.13 (computed in research; the land colour is background knowledge, not measured in the repo).
- `package.json:13-16` and `ci.yml:22-25` are the only live references to `check:*`; four test files and `ai-boundary.test.ts:46` mention `scripts/check-*.ts` in comments, and `test-plan.md:193` in the cookbook. All four scripts are ported case for case into `tests/unit/*.test.ts`, and CI already runs `npm test` before them.
- E2E in CI would need Docker Supabase, a scripted test user, generated `.dev.vars.e2e` and a browser install; none exists as automation (research §4). The user chose to keep E2E local-only.
- `context/foundation/lessons.md` does not exist. The roadmap has no item with Change ID `testing-planner-e2e`, so there is no roadmap status to sync.

## Desired End State

- `npx playwright test` (local Supabase running) passes three specs: signed-out gate, search-and-save, and the new outage spec. The outage spec shows an alert and no window for a north-of-53° start, then normal windows and no alert after recovery.
- The search-and-save spec also asserts no verdict label is present on the AI-off path.
- `npm test` includes a marker-contrast unit test that fails if the Turnaround fill or route line drops below 3:1 against the land colour, or if Start's fill or the marker border gets worse than today's pinned floor.
- CI runs lint, `npm test` and build; `scripts/` and the `check:*` entries no longer exist; no file points at them.
- `test-plan.md` §1, §4, §5, §6.1, §6.5 and §6.6 match the repo, and Phase 3 is marked complete once all phases land.

Verified by: `npx playwright test`, `npm test`, `npm run lint`, `npm run build`, `rg` for stale references, and a mutation spot check per code phase.

### Key Discoveries:

- The mock selects its scenario from the request's latitude, so the spec chooses the outage by where it clicks; no new mock and no production change are needed (research §1).
- The outage geometry is a derived estimate: at zoom 6 one degree of latitude is roughly 74 px, the start must sit at least 0.93° north of 52.07, and the lg map is 448 px tall, so a click 100 to 120 px above centre is inside the frame. It is unverified until the spec runs (research §1).
- Playwright counts an `opacity: 0` or transparent element as visible, and tiles are stubbed to a transparent PNG, so E2E cannot prove marker colour contrast; a token check is the cheap layer for that subclass only (research §3).
- A 3:1 floor would fail for Start today. The decision is to record that ratio, not to change the product colour in a testing phase.
- `RoutePicker.tsx` map-init failure is swallowed (`:284-286`); the existing spec's marker assertions already catch it, so no extra E2E is needed.

## What We're NOT Doing

- No model stub, no OpenRouter base-URL override, no production change for the assessment facet (decided: option A). Verdict rendering of `VerdictBadge`, the adjusted-verdict note and the status notes stays unproven in the browser; it is recorded in §6.6.
- No component test and no jsdom or Testing Library dependency.
- No change to the Start marker colour (decided). The known gap is pinned, not fixed.
- No contrast check of the real basemap; the land colour is an assumed literal, and tiles stay stubbed in E2E.
- No E2E CI job, no user-creation script, no `supabase/seed.sql` fix (decided: local-only). The reason is recorded in §5 and §6.5.
- No screenshot comparison, no assertion on message text, no expected value taken from a response the test just received.
- No redo of the signed-out gate or the search-and-save spec beyond the one negative assertion.
- No fix for the §2 risk #7 hot-spot count (`33 commits/30d`); it is outside the five items.

## Implementation Approach

- **Cost × signal**: E2E only for the browser-side alert (an integration test cannot see it); a plain unit test for token contrast; deletion rather than a new job for the CI gate.
- **Oracles**: literals from the mock's documented behaviour, the PRD-level scenario, and WCAG's 3:1 non-text floor with a named land-colour source. Never import a production constant to compute an expectation. The contrast function is a small helper local to the test, written from the WCAG relative-luminance formula.
- **Assertions by role and behaviour**: alert visible, no window heading, no row header, no "Searched day" text, no verdict label, search button usable again. No message text.
- **Cleanup**: the outage spec creates no data (search is read-only), so it needs no `afterEach`; saved routes are not touched.
- **Red then green for the guard**: run each new check against a deliberate break before accepting it (mutation spot check), as in test-plan §6.3.

## Phase 1: Outage alert spec with recovery, and the AI-off assertion

### Overview

New file `tests/e2e/planner-provider-outage.spec.ts`, plus one added assertion in `tests/e2e/planner-search-and-save.spec.ts`. Test contract:

- **Behavior asserted**: with the forecast provider down for the chosen start, a signed-in rider who searches sees a visible alert and no window of any kind; the search button is usable again. After "Clear route", a start the provider can serve and a new search show the normal windows and no alert, so the error state is replaced, not sticky. On the AI-off success path no verdict label ("Go", "Caution", "No-go") is rendered next to the windows.
- **Regression caught**: the error branch of the panel dropping `role="alert"`, rendering windows or an optimistic result alongside the error; the hook mapping a 502 or network failure to a success or an empty list; the error state surviving a later successful search; the verdict chip rendering with no model answer.
- **Research source**: research §1 (path, mock, geometry), §2 (AI-off UI facts), `RideSearchResults.tsx:15-33,89-109,163-167`, `forecast-mock.mjs:16,62-66`.
- **Edge/error/boundary**: start north of the 53° line (outage) versus south (success); the outage turns the whole search into an error, not a partial result; recovery goes through the real "Clear route" button and a fresh pair of map clicks.
- **Anti-pattern avoided**: no message-text assertion; no screenshot; no live provider; no expected value read from the response (the success half uses the mock's known 11:00 wind literal, as the existing spec does); no E2E case that an integration test already pins (the typed code stays in `provider-failure.test.ts`).

### Changes Required:

#### 1. The outage spec

**File**: `tests/e2e/planner-provider-outage.spec.ts`

**Intent**: One test in `test.describe("risk #7: provider outage")`. Stub tiles as the existing spec does, open the planner, wait for hydration (the "Zoom in" button), place the start 100 to 120 px above the map's vertical centre and a turnaround 40 px east, set a normal criteria range, search, and assert the outage outcome. Then click "Clear route", place a start below the centre and a turnaround east of it, search again and assert the normal windows and no alert.

**Contract**: Same header-comment shape as the existing spec (risk, facet, seed, Real/Mocked list; states that the threshold lives in the mock). Reuse the tile stub and the map-centre click arithmetic from `planner-search-and-save.spec.ts`; extract a shared helper only if the duplication is more than a few lines. The expected recovery windows are the same literals as the success spec (08:00–11:00 and 12:00–14:00 for a 08:00–14:00 range with a 30 km/h limit). Outage assertions use only roles and counts: `getByRole("alert")` visible, `getByRole("heading", { level: 3 })` count 0, `getByRole("rowheader")` count 0, no "Searched day" text, and the "Find ride windows" button enabled. If the derived click geometry does not clear 53°, adjust the pixel offset (and note the measured values in the spec comment); do not change the mock threshold.

#### 2. The AI-off negative assertion

**File**: `tests/e2e/planner-search-and-save.spec.ts`

**Intent**: In the existing success-path block, assert that no verdict label is present next to the windows, so a verdict chip appearing without a model answer fails the spec. Update the header comment so the AI-off facet and the new check are named.

**Contract**: One locator for an element whose whole text is "Go", "Caution" or "No-go" with count 0 (an exact-text match, so a window heading or table cell cannot collide). No other change to the spec's flow or cleanup.

### Success Criteria:

#### Automated Verification:

- `npx playwright test tests/e2e/planner-provider-outage.spec.ts` exits 0 (local Supabase running, `.env.e2e` and `.dev.vars.e2e` present)
- `npx playwright test` exits 0 with all three specs
- `npm run lint` exits 0

#### Manual Verification:

- Mutation spot check, reverted afterwards: remove `role="alert"` from the error branch; make the error branch also render the window list; make the success branch render a verdict label with no recommendation. Each makes at least one named assertion fail
- The outage spec fails if the first start is clicked south of the 53° line (so it cannot pass vacuously through the success path)
- The outage spec passes on three consecutive runs

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

## Phase 2: Marker and route-line contrast token check

### Overview

New unit test `tests/unit/marker-contrast.test.ts`. Test contract:

- **Behavior asserted**: against a literal land colour `#f2efe9` (the OSM standard-layer colour, named as an assumed outside source in a comment), the Turnaround fill and the route line stay at or above 3:1, and Start's fill and the shared marker border stay at or above their pinned floors from today (Start fill 1.4, border 1.1). Every token name `RoutePicker` uses for these elements resolves in the `.dark` block.
- **Regression caught**: a token value edited in `.dark` that makes the Turnaround fill or route line invisible on light tiles; Start or the border getting worse; a `var(--x)` renamed or removed so the marker or line falls back to nothing.
- **Research source**: research §3 (colour sources, computed table, failure-mode comparison), `global.css:43-53,134-137`, `RoutePicker.tsx:54-64,117-122`.
- **Edge/error/boundary**: Start's pinned floor is a known gap below 3:1, labelled as such; a row whose floor is the 3:1 target must come out above it; a control case proves the contrast helper itself (black on white gives 21:1, white on white 1:1).
- **Anti-pattern avoided**: no oracle lifted from the component's own constants (the expected tokens and floors are literals in the test); no screenshot; no claim that this checks the real basemap.

### Changes Required:

#### 1. The token contrast test

**File**: `tests/unit/marker-contrast.test.ts`

**Intent**: Read `src/styles/global.css`, take the hex values for `--primary`, `--primary-foreground`, `--secondary` and `--foreground` from the `.dark` block, compute the WCAG contrast ratio against the land colour, and assert per element. A table of rows `{ name, token, floor }` drives `it.each`, in the cookbook's table-driven shape, each row with a one-line scenario comment. A separate case reads `RoutePicker.tsx` as text and asserts the named tokens it uses for the markers and line are the ones in the table.

**Contract**: Reads files with `node:fs` relative to the repo root (resolved from the test file's location); imports from `vitest` explicitly; asserts with `assert` from `node:assert/strict`. The WCAG formula is written inside the test, not imported. If the `.dark` block is not found or a token is not a six-digit hex, the test fails with a readable reason rather than passing on an empty parse. Start's row carries the comment "known gap: 1.49:1 today, target 3:1; raise the floor when the colour is fixed".

### Success Criteria:

#### Automated Verification:

- `npx vitest run tests/unit/marker-contrast.test.ts` exits 0
- `npm test` exits 0
- `npm run lint` exits 0
- `rg "vi\.mock" tests` returns nothing

#### Manual Verification:

- Mutation spot check, reverted afterwards: change `.dark` `--secondary` to a light value; change `--primary-foreground` to `#f2efe9`; rename `--primary` in `RoutePicker.tsx` to a missing token. Each makes at least one named test fail

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

## Phase 3: `npm test` as the sole logic gate

### Overview

Remove the four duplicate script checks. Test contract (a gate change, not a new test): the same assertions run through Vitest only.

- **Behavior asserted**: CI runs `npm ci`, `astro sync`, `lint`, `npm test`, `build`, in that order, and nothing else for logic; no file references a deleted script.
- **Regression caught**: a duplicate gate that can drift from the Vitest ports; a stale `npm run check:*` instruction.
- **Research source**: research §4 (case-for-case ports: 37, 33, 13, 14 cases; no script-only assertion found), `ci.yml:21-25`, `package.json:13-16`.
- **Edge/error/boundary**: the ports are mechanical copies, so the research's "no named case lost" claim is re-checked before deletion by comparing case names between each script and its test file; any script case with no match is added to the test file first.
- **Anti-pattern avoided**: deleting a script before proving its cases exist elsewhere.

### Changes Required:

#### 1. Verify the ports, then delete

**Files**: `scripts/check-window-matching.ts`, `scripts/check-recommendations.ts`, `scripts/check-route.ts`, `scripts/check-saved-routes.ts` (deleted); `package.json`

**Intent**: Compare the case names in each script with its Vitest file; add any missing case to the test file; delete the four scripts and the four `package.json` entries (the `scripts/` directory goes away if empty).

**Contract**: No other `package.json` change. The deleted scripts stay in git history.

#### 2. Remove the CI steps

**File**: `.github/workflows/ci.yml`

**Intent**: Delete the four `npm run check:*` steps; `npm test` stays before `build`.

**Contract**: The job order is otherwise unchanged; the build step keeps its `SUPABASE_URL` and `SUPABASE_KEY` secrets.

#### 3. Fix references to the deleted scripts

**Files**: `tests/unit/window-matching.test.ts`, `tests/unit/recommendations.test.ts`, `tests/unit/route.test.ts`, `tests/unit/saved-routes.test.ts`, `tests/integration/ai-boundary.test.ts`

**Intent**: Reword the header and inline comments so they say the file is ported from the former script (kept in git history) instead of pointing at a path that no longer exists; keep the existing `cases: Case[]` shape.

**Contract**: Comments only; no assertion changes.

### Success Criteria:

#### Automated Verification:

- Each script's case names are all found in its Vitest file (comparison output recorded in the commit message)
- `npm test` exits 0
- `npm run lint` exits 0
- `npm run build` exits 0
- `rg "check:(windows|recommendations|route|saved-routes)|scripts/check-" --glob "!context/**"` returns nothing

#### Manual Verification:

- The next CI run on the branch is green with the four steps gone

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

## Phase 4: Test-plan update

### Overview

Documentation only, in `context/foundation/test-plan.md`. Fill §6.5 and make every statement this change touched true.

### Changes Required:

#### 1. Strategy and stack sections

**File**: `context/foundation/test-plan.md`

**Intent**: §1 test-base profile: a Playwright runner and three E2E specs now exist, the `check:*` scripts are gone, and browser tests exist while component and authorization tests still do not; refresh the file and test counts with a read-only `vitest run`. §4: the unit row drops the `check:*` mention; the e2e row states the installed `@playwright/test` version (from `test-stack.md`) and what it covers; the grounding note keeps only the still-true half (CI has no browser step).

**Contract**: Counts come from a command run during implementation, not copied from this plan. The "checked:" dates are updated for lines re-verified.

#### 2. Gates and phase status

**File**: `context/foundation/test-plan.md`

**Intent**: §5: remove the "script checks" row; set the unit + integration and provider-failure rows to wired; set the planner core-flow E2E row to local-only with the reason (no Docker, Supabase or browser step in CI; building one needs a scripted test user and generated `.dev.vars.e2e`); set the marker-visibility row to the token check in `npm test` with its known gap. §3: Phase 3 status moves to `complete` only when the other phases are done.

**Contract**: Status values stay within the fixed vocabulary.

#### 3. Cookbook and notes

**File**: `context/foundation/test-plan.md`

**Intent**: §6.5 follows the bold-label bullet shape of §6.1 to §6.3: run commands (full suite and one spec); spec location and naming; the seed spec and `auth.setup.ts` `storageState`; the env names (`.env.e2e`, `.dev.vars.e2e`, `CLOUDFLARE_ENV`); the forecast mock and the latitude-based outage; tile stubbing; role and behaviour assertions; cleanup by API; the guard "no E2E where an integration test would catch it"; the mutation spot check for a spec. §6.1: drop or reword the "Ported script checks" bullet now that the scripts are deleted. §6.6: add a Phase 3 note (assessment facet option A and what stays unproven, Start contrast known gap, the assumed land colour, E2E local-only reason) and correct the Phase 1 and Phase 2 notes that now read as stale (`check:*` "stay until Phase 3"; "client hook and results panel are untested").

**Contract**: Last-updated and freshness-ledger dates set to the implementation date. No other section is rewritten.

### Success Criteria:

#### Automated Verification:

- `rg "TBD — see §3 Phase 3" context/foundation/test-plan.md` returns nothing
- `rg "n/a until setup|Not installed as of|stay until|check:\*" context/foundation/test-plan.md` returns only intentional historical mentions
- `npx prettier --check context/foundation/test-plan.md` exits 0
- `npm test` and `npm run lint` exit 0

#### Manual Verification:

- A reader unfamiliar with the change can add a new planner E2E spec by following §6.5 alone
- §5 states, for each gate, whether it runs locally or in CI, and matches `ci.yml`

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

## Testing Strategy

### Unit Tests:

- `tests/unit/marker-contrast.test.ts` (Phase 2): token-derived contrast with literal floors.

### Integration Tests:

- None added. Service and route behaviour for provider failure and AI skipping is already pinned in `tests/integration`.

### E2E Tests:

- `tests/e2e/planner-provider-outage.spec.ts` (Phase 1): outage alert and recovery.
- One added assertion in `planner-search-and-save.spec.ts` (Phase 1).

### Manual Testing Steps:

1. Start local Supabase (`npx supabase start`), confirm `.env.e2e` and `.dev.vars.e2e`, and run `npx playwright test` three times.
2. Run each phase's mutation spot check, then revert it; the named test must fail while the mutation is in place.
3. Confirm one CI run is green after Phase 3.

## Performance Considerations

The outage spec shares the existing build and mock server and adds a couple of seconds. The contrast test runs in milliseconds. Removing the four script steps shortens CI by their start-up and run time.

## Migration Notes

None for the product: no production code changes. Anyone who ran `npm run check:*` locally switches to `npm test` or `npx vitest run tests/unit/<file>.test.ts`; the scripts remain in git history.

## References

- Related research: `context/changes/testing-planner-e2e/research.md`
- Test plan: `context/foundation/test-plan.md` (§2 risk #7; §3 Phase 3; §5 gates; §6.5)
- E2E setup: `context/foundation/test-stack.md`, `playwright.config.ts`
- Mock: `tests/e2e/mocks/forecast-mock.mjs:11,16,62-70`
- Panel and hook: `src/components/ride-search/RideSearchResults.tsx:15-33,89-109,163-167`, `src/components/hooks/useRideWindowSearch.ts:16-20,67-73`
- Map and tokens: `src/components/ride-search/RoutePicker.tsx:31-32,54-64,117-122`, `src/styles/global.css:43-53,134-137`
- CI: `.github/workflows/ci.yml:21-29`; scripts: `package.json:13-16`
- Existing specs: `tests/e2e/seed.spec.ts`, `tests/e2e/planner-search-and-save.spec.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Outage alert spec with recovery, and the AI-off assertion

#### Automated

- [x] 1.1 `npx playwright test tests/e2e/planner-provider-outage.spec.ts` exits 0 (local Supabase running, `.env.e2e` and `.dev.vars.e2e` present) — d079f82
- [x] 1.2 `npx playwright test` exits 0 with all three specs — d079f82
- [x] 1.3 `npm run lint` exits 0 — d079f82

#### Manual

- [x] 1.4 Mutation spot check, reverted afterwards: remove `role="alert"` from the error branch; make the error branch also render the window list; make the success branch render a verdict label with no recommendation. Each makes at least one named assertion fail — d079f82
- [x] 1.5 The outage spec fails if the first start is clicked south of the 53° line (so it cannot pass vacuously through the success path) — d079f82
- [x] 1.6 The outage spec passes on three consecutive runs — d079f82

### Phase 2: Marker and route-line contrast token check

#### Automated

- [x] 2.1 `npx vitest run tests/unit/marker-contrast.test.ts` exits 0 — 03030a0
- [x] 2.2 `npm test` exits 0 — 03030a0
- [x] 2.3 `npm run lint` exits 0 — 03030a0
- [x] 2.4 `rg "vi\.mock" tests` returns nothing — 03030a0

#### Manual

- [x] 2.5 Mutation spot check, reverted afterwards: change `.dark` `--secondary` to a light value; change `--primary-foreground` to `#f2efe9`; rename `--primary` in `RoutePicker.tsx` to a missing token. Each makes at least one named test fail — 03030a0

### Phase 3: `npm test` as the sole logic gate

#### Automated

- [x] 3.1 Each script's case names are all found in its Vitest file (comparison output recorded in the commit message) — 94758e4
- [x] 3.2 `npm test` exits 0 — 94758e4
- [x] 3.3 `npm run lint` exits 0 — 94758e4
- [x] 3.4 `npm run build` exits 0 — 94758e4
- [x] 3.5 `rg "check:(windows|recommendations|route|saved-routes)|scripts/check-" --glob "!context/**"` returns nothing — 94758e4

#### Manual

- [x] 3.6 The next CI run on the branch is green with the four steps gone — 94758e4

### Phase 4: Test-plan update

#### Automated

- [x] 4.1 `rg "TBD — see §3 Phase 3" context/foundation/test-plan.md` returns nothing — e27741a
- [x] 4.2 `rg "n/a until setup|Not installed as of|stay until|check:\*" context/foundation/test-plan.md` returns only intentional historical mentions — e27741a
- [x] 4.3 `npx prettier --check context/foundation/test-plan.md` exits 0 — e27741a
- [x] 4.4 `npm test` and `npm run lint` exit 0 — e27741a

#### Manual

- [x] 4.5 A reader unfamiliar with the change can add a new planner E2E spec by following §6.5 alone — e27741a
- [x] 4.6 §5 states, for each gate, whether it runs locally or in CI, and matches `ci.yml` — e27741a
