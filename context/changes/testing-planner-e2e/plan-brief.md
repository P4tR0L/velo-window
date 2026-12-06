# Planner E2E, Marker Check and CI Gate — Plan Brief

> Full plan: `context/changes/testing-planner-e2e/plan.md`
> Research: `context/changes/testing-planner-e2e/research.md`

## What & Why

Rollout Phase 3 of the test plan finishes risk #7 (a planner change breaks the core flow in the browser, or hides key map elements). Two E2E specs already exist. This change adds the missing outage case, a cheap colour check for the map markers and route line, and makes `npm test` the only CI logic gate. It brings `test-plan.md` back in line with the repo.

## Starting Point

The forecast mock already returns 503 for a start at or above 53° latitude, and the results panel renders a `role="alert"` on error, but no test drives that path in a browser. With no AI key in the E2E env the model is skipped, so no verdict chip shows, and nothing asserts that. Marker colours come from design tokens: Start's fill is about 1.49:1 against the assumed OSM land colour, and no test looks at it. CI still runs four `check:*` scripts that Vitest already duplicates case for case. The test plan still describes E2E as not installed.

## Desired End State

`npx playwright test` proves a provider outage shows an alert and no window, then recovers to normal windows after "Clear route". `npm test` guards marker and line contrast against the land colour, with Start's weakness recorded as a known gap. CI runs lint, `npm test` and build only. `test-plan.md` has a working §6.5 and no stale statements about E2E, the gates or the scripts.

## Key Decisions Made

| Decision          | Choice                                                                                  | Why (1 sentence)                                                                  | Source   |
| ----------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------- |
| Assessment facet  | Option A: only a no-verdict-label assertion in E2E; no model stub                       | A stub needs a production base-URL change and overlaps the AI-boundary tests      | Question |
| Marker visibility | Token unit test; Turnaround and line at 3:1, Start pinned at today's ratio as a known gap | The gate stays green and catches regressions without a product colour change      | Question |
| E2E in CI         | Local-only, reason documented                                                           | CI has no Docker, Supabase, test-user script or browser step                      | Question |
| `check:*` scripts | Drop the CI steps and delete scripts and `package.json` entries                         | One source of truth; the Vitest ports already cover every case                    | Question |
| Outage spec depth | Outage state plus recovery after "Clear route"                                          | Proves the alert is replaced, not sticky                                          | Question |
| Outage trigger    | Click north of 53° against the existing mock; no mock or production change              | The mock already selects the outage by start latitude                             | Research |

## Scope

**In scope:** the outage spec, one AI-off assertion, the marker contrast unit test, removal of the `check:*` scripts and CI steps, test-plan §1, §4, §5, §6.1, §6.5, §6.6.

**Out of scope:** a model stub or any production change, a component test, changing Start's colour, an E2E CI job or test-user script, screenshot checks, message-text assertions.

## Architecture / Approach

The outage spec picks its scenario by where it clicks, so it creates no data and needs no cleanup. Assertions use roles and counts, never message text. The contrast test reads the `.dark` tokens from `global.css`, computes WCAG contrast against a literal land colour, and uses literal floors, not component constants. Each new check gets a mutation spot check: break the code, see a named test fail, revert.

## Phases at a Glance

| Phase                     | What it delivers                                                          | Key risk                                                  |
| ------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1. Outage spec            | New E2E spec with recovery, plus the AI-off no-verdict assertion          | Click geometry for the 53° line is a derived estimate     |
| 2. Marker contrast check  | Unit test over tokens, Start pinned as known gap                          | Land colour is assumed, not measured                      |
| 3. `npm test` as the gate | Four CI steps, scripts and entries removed; stale references reworded     | A script case with no Vitest twin (checked before delete) |
| 4. Test-plan update       | §6.5 written; §1, §4, §5, §6.1, §6.6 corrected; E2E local-only recorded   | Counts copied instead of re-measured                      |

**Prerequisites:** Docker and local Supabase for the E2E runs; `.env.e2e` and `.dev.vars.e2e` present.
**Estimated effort:** about 3 to 4 short sessions, one per phase (phases 3 and 4 can share one).

## Open Risks & Assumptions

- The outage click geometry (at least 0.93° north of the map centre at zoom 6) is derived, not yet run in a browser.
- The OSM land colour `#f2efe9` is background knowledge; the real tile colour may differ.
- Verdict chip rendering, the adjusted-verdict note and the status notes stay unproven in the browser; this is accepted and recorded.
- E2E regressions are caught only locally until someone builds the CI prerequisites.

## Success Criteria (Summary)

- A provider outage shows an alert, no window and a usable search button; a later normal search shows windows and no alert.
- The Turnaround fill and route line stay at or above 3:1 against the land colour, and Start and the border never get worse than today's ratio.
- CI runs lint, `npm test` and build, and no file refers to a deleted `check:*` script.
- `test-plan.md` §5 and §6.5 match the repo and `ci.yml`.
