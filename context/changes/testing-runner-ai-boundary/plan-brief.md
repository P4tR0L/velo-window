# Test Runner Bootstrap and AI-Boundary Protection — Plan Brief

> Full plan: `context/changes/testing-runner-ai-boundary/plan.md`
> Research: `context/changes/testing-runner-ai-boundary/research.md`

## What & Why

Add the project's first test runner (Vitest), port the four script checks into it, and prove two risks from `context/foundation/test-plan.md`: no malformed, over-optimistic or hazard-contradicting model output reaches the user as "go" (Risk #1), and window matching is correct at every criterion boundary and in local-time / DST-edge slots (Risk #6). A wrong "go" is the worst outcome for the product, and research found a real DST defect no existing check can see.

## Starting Point

There is no runner; four `node:assert` scripts (95 cases) cover pure logic and run in CI. The server guard clamps only headwind, hazards are excluded earlier by matching, and nothing covers the model HTTP edge, the per-window cap composition, the time-zone conversion, or a DST day.

## Desired End State

`npm test` runs unit and integration suites locally and in CI: the 95 ported cases, physically derived guard scenarios, a `searchRideWindows` integration suite with `fetch` stubbed per URL, time-zone conversion literals, and a fixed DST fall-back day. `test-plan.md` §6.1 / §6.2 explain how to add the next test. The old scripts keep running until test-plan Phase 4.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Runner config | Vitest via `getViteConfig(…, { configFile: false })` + inline env schema | The project's `astro.config.mjs` crashes under the Cloudflare Vite plugin; this variant ran alias, fake clock, fetch stub and `astro:env/server` | Research |
| Test location | Top-level `tests/` (`unit`, `integration`, `support`) | Keeps tests out of the `src/**` UI-contract colour lint | Plan |
| Network stubbing | Global `fetch` per URL, no MSW, no internal mocks | Both providers use global `fetch`; matches the test plan's "edge only" rule | Research |
| DST fall-back | Fix now: a repeated local hour is ambiguous, slots touching it are excluded as a forecast gap | Never offers a slot built from an overwritten (possibly hazardous) sample; consistent with the conservative spring-forward behaviour | Plan |
| Server cap scope | Pin headwind-only; record rain / crosswind-gust gaps as prompt-only | A rain cap has no rider criterion to cap against; changing verdict rules is a product change, not test work | Plan |
| AI unavailable | No verdict at all; tests prove no "go" | Matches current UI and PRD wording; provider failure depth belongs to test-plan Phase 2 | Plan |
| Text vs lowered verdict | Accept; test asserts `verdictAdjusted` is set | The flag drives the existing UI note; text replacement or keyword validation is out of scope | Plan |
| Script checks | Keep scripts and CI steps until test-plan Phase 4; port without editing them | Test-plan §5 gate order | Research |
| Oracles | Literal physical values; exact boundaries only where the cosine is exact | Avoids implementation-derived expectations and float-rounding boundaries | Research |

## Scope

**In scope:** Vitest bootstrap and CI step; port of all four scripts; guard oracle table; `searchRideWindows` integration suite; `toLocalDateTime` and `fetchHourlySamples` mapping tests; boundary additions; the DST fall-back fix in `match-windows.ts`; test-plan §6 cookbook and `AGENTS.md` command line.

**Out of scope:** changing the cap's wind-only scope; showing the cap when the AI is down; text/verdict validation; API route, middleware and auth tests; workerd runtime tests; MSW; browser or pixel tests; removing the scripts; backporting corrections into test-plan §2.

## Architecture / Approach

Tests run in Node under Vitest with Astro's Vite config minus the adapter. Integration tests call the exported `searchRideWindows` with one shared `fetch` router (Open-Meteo vs OpenRouter), a forecast builder, a model-answer builder and a fake clock. Only `fetch` is stubbed. Unit tests use literal expectations from rider limits, wind geometry and external time-zone sources. The one production change follows a red → green cycle.

## Phases at a Glance

| Phase | What it delivers | Key risk |
|---|---|---|
| 1. Runner bootstrap + first port | `npm test`, `vitest.config.ts`, CI step, ported route suite (13) | Astro/Cloudflare plugin or lint friction; Node 22.14 differences |
| 2. Risk #1 unit | Ported recommendations (33) + physical guard table, weak oracles removed | Float error at non-axis boundaries |
| 3. Risk #1 integration | `searchRideWindows` suite: malformed, optimistic, unavailable, budget, hazard invariant | Fixture realism; fake-clock budget branch |
| 4. Risk #6 local time | Literal epoch → local tests, both Warsaw DST edges, provider mapping | Oracle independence |
| 5. Risk #6 boundaries | Ported matching (37) + hour-boundary `now` case | Mechanical port drift |
| 6. DST fall-back fix | Red → green fix, spring-forward regression, service-level DST day | Only production change; must not alter other results |
| 7. Port saved-routes | Ported 12 cases | None (mechanical) |
| 8. Cookbook | Test-plan §6.1 / §6.2 / §6.6, `AGENTS.md` command | Docs drifting from what shipped |

**Prerequisites:** none beyond Node 22+ and the existing install; Vitest becomes a new dev dependency.
**Estimated effort:** ~4-6 sessions across 8 small phases.

## Open Risks & Assumptions

- Tests run in Node, not workerd; Worker `Intl` behaviour is not exercised.
- `node:assert` inside Vitest and Node 22.14.0 execution are unverified until Phase 1.
- Lint rules such as `unbound-method` may flag Vitest mocks; fixes (typed helpers, not rule suppression) are decided during Phase 1.
- Rain and crosswind-gust gaps stay open by decision; M-03 changes the assessment inputs and should revisit them.
- Test-plan §2 corrections (hot-spot count, headwind-only cap wording) need a `/10x-test-plan` backport.

## Success Criteria (Summary)

- A wrong or malformed model answer never produces a "go" in the integration suite, and every guard scenario fails when the guard is mutated.
- Every criterion boundary and both DST edges have literal, independently sourced expectations; the fall-back hazard hour can no longer be dropped.
- `npm test`, `npm run lint`, the four scripts and the build all pass, locally and in CI.
