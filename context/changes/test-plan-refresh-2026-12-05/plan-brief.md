# Test-Plan Refresh 2026-12-05 — Plan Brief

> Full plan: `context/changes/test-plan-refresh-2026-12-05/plan.md`
> Research: `context/changes/test-plan-refresh-2026-12-05/research.md`

## What & Why

The user changed the test rollout on 2026-12-05: a browser E2E for the core planner flow now runs before the authorization phase, and the old "quality gates and planner smoke" phase becomes "Planner E2E in the browser". The guide `context/foundation/test-plan.md` is edited only through a change, so this plan rewrites the order, risk #7, the stack and gate rows, and the ledger. It edits one Markdown file and nothing else.

## Starting Point

The guide lists Phase 3 as authorization and input boundary and Phase 4 as gates plus a marker-visibility smoke. Risk #7 is a Low-impact cosmetic risk, §4 says e2e is "not planned", and §1 still claims there is no test runner. Phase 2 shows `planned` although every row in its plan is done. No Playwright dependency, config or CI browser step exists; the two E2E skills are installed locally but live in a gitignored folder.

## Desired End State

The guide reads: Phases 1 and 2 `complete`, Phase 3 planner E2E, Phase 4 authorization and input boundary, with a rationale that says the order is the user's choice, not the risk score. Risk #7 is the core flow in the browser (High × High) with guidance that tells the E2E phase's researcher what to prove, challenge and ground. §4 and §5 show E2E tooling and a `planned`, local-only gate. §8 reads 2026-12-05.

## Key Decisions Made

| Decision             | Choice                                                                                                                          | Why (1 sentence)                                                                                   | Source   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------- |
| Phase order          | E2E before authorization, stated as the user's order                                                                            | The user set it on 2026-12-05; #3 and #5 stay unprotected longer and the guide says so             | User     |
| E2E gate placement   | `planned`, local-only; CI promotion after the first spec is green                                                               | CI has no browser, Docker or Supabase step today                                                   | Planning |
| Test-user backend    | Local Supabase through Docker, never the hosted `velo-window-test`                                                              | The setup skill refuses to create users in a shared project and local gives per-run isolation      | Planning |
| Provider control     | Intended direction: env-overridable base URL per provider plus time-relative stub servers; each production change user-approved | Browser interception cannot stub server-side calls, and the stub must build rows relative to "now" | Planning |
| Hot-spot figure      | Keep "33 commits/30d" in risk #7's source                                                                                       | Brief wording kept by decision, though research measured 12 commits (33 file touches)              | Planning |
| Stale §1 paragraph   | Rewrite to match the Vitest suite                                                                                               | It claims no runner and no provider or route tests, which is false                                 | Planning |
| §4 skills wording    | Brief's "not installed as of 2026-12-05; verify first"                                                                          | No extra note about the gitignored skills folder, by decision                                      | Planning |
| Risk ids             | Keep #7 as an id and note that row numbers are stable                                                                           | Renumbering would break references across plans and changes                                        | Plan     |
| E2E and typed errors | Guidance says E2E proves "an alert shows", not the typed code                                                                   | The DOM shows one fixed sentence per code; integration tests own the typed code                    | Research |

## Scope

**In scope:** §1 test-base paragraph, §2 risk #7 and its guidance, §3 order and rationale, §4 stack and grounding, §5 gates, §6.4 to §6.6 renumbering, §7 line, §8 and header dates.

**Out of scope:** `roadmap.md` (its Parked "Automated test runner" is fixed via `/10x-roadmap`), running E2E setup, any production, config, CI or test change, correcting the 33-commit figure, risk renumbering.

## Architecture / Approach

Three sequential edits to one file, each ending with Prettier and `rg` checks so the guide is never left half-renumbered. Research's line numbers are a starting list; the implementer re-searches after each edit. No file:line anchors go into the guide.

## Phases at a Glance

| Phase                                   | What it delivers                                                     | Key risk                                                |
| --------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------- |
| 1. Reorder and reconcile                | §3 swap, Phase 2 `complete`, new rationale, renumbered references    | A stale "Phase 3/4" mention left behind                 |
| 2. Reframe risk #7                      | New §2 row and full guidance row                                     | Promising that E2E proves the typed error code          |
| 3. Stack, gates, negative space, ledger | §4 e2e row and grounding, §5 E2E gate, §7 line, §1 rewrite, §8 dates | Implying the runner or a CI browser step already exists |

**Prerequisites:** none; research is complete.
**Estimated effort:** one session.

## Open Risks & Assumptions

- Risk #7's source keeps the "33 commits/30d" miscount by decision; fix it in a later refresh.
- The Start-marker contrast concern rests on an assumed tile colour, so the guide lists it as research to ground, not as a defect.
- `/10x-e2e-setup` may pick the signed-out redirect as its seed spec; the E2E phase's own plan must name the flows that get specs.

## Success Criteria (Summary)

- The §3 table and every cross-reference agree with the new order, and Phase 2 reads `complete`.
- Risk #7 and its guidance describe the core flow in the browser, with provider control, test user and typed-error limits stated.
- No gate or stack row implies a Playwright runner or CI browser step exists; the E2E gate is `planned` and local-only.
