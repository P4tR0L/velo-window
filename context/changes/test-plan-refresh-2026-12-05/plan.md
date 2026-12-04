# Test-Plan Refresh 2026-12-05 Implementation Plan

## Overview

Edit `context/foundation/test-plan.md` (the guide) and nothing else. The user directed two changes on 2026-12-05: the browser E2E phase runs before the authorization phase, and the old Phase 4 ("quality gates and planner smoke") becomes "Planner E2E in the browser", covering the core planner flow. The guide is edited only through this change. Three phases, each leaving the guide internally consistent: structure and numbering, then risk #7 content, then stack, gates, negative space and ledger.

No code, config, CI or roadmap file changes. `roadmap.md` still lists "Automated test runner" under Parked; that is fixed through `/10x-roadmap`, not here.

## Current State Analysis

- §3 lists four phases: 1 runner and AI boundary (`complete`), 2 forecast and provider failure (`planned`), 3 authorization and input boundary (`not started`), 4 quality gates and planner smoke (`not started`). Phase 2's own plan (`testing-forecast-failure/plan.md`) has every Progress row `[x]` with a SHA, and its `change.md` says `implemented` (research §5).
- Phase numbers appear in prose in §4 (Vitest note, endpoint testing row, AI-native row, grounding bullets), §5 (the table and its lead-in), §6.4, §6.5 and the §6.6 Phase 1 note. The Phase 1 and Phase 2 notes in §6.6 keep their numbers (research §5).
- Risk #7 today is "A planner UI change makes key map elements invisible or unreadable", Impact Low, Likelihood Medium, answered by a token or contrast check with a browser smoke as fallback.
- §4 says e2e is "none, not planned" and lists a browser MCP row; §5 has an optional marker-visibility gate; §7 excludes pixel snapshots.
- The guide's "Test-base profile: sparse. No test runner is configured ... Nothing covers API routes, authorization, provider calls, or the UI" is false for the runner and for provider and route tests (research §5).
- `/10x-e2e-setup` and `/10x-e2e` are present on this machine but `.cursor/skills/` is gitignored; `@playwright/test`, `playwright.config.*`, `tests/e2e` and `playwright-cli` do not exist; CI has no browser, Docker or Supabase step (research §1, §4).
- No `context/foundation/lessons.md` exists. No roadmap item carries this change id, so there is no roadmap status to sync.

## Desired End State

The guide describes the rollout as the user ordered it, with risk #7 defined as the core flow in the browser, and every cross-reference and gate row agreeing with the new order.

- §3 order: 1 runner and AI boundary (`complete`), 2 forecast and provider failure (`complete`), 3 planner E2E in the browser (`not started`, risks #7 and cross-cutting), 4 authorization and input boundary (`not started`, risks #3 and #5, content unchanged).
- Order rationale states the order was set by the user on 2026-12-05, not by risk score, and that authorization (#3, High × Medium) and unauthenticated-request protection (#5) stay unprotected longer.
- Risk #7: the reframed scenario, Impact High, Likelihood High, with response guidance that carries the decisions below.
- §4 and §5 describe E2E tooling and an E2E gate that is `planned` and local-only.
- §8 and the header carry 2026-12-05.

Verified by: `npx prettier --check context/foundation/test-plan.md`, the `rg` checks listed per phase, and a read-through of the guide by someone who did not see this conversation.

### Key Discoveries:

- The DOM shows one fixed sentence per error code, not the typed code; an E2E proves "an alert is shown" and the typed code stays with `provider-failure.test.ts`. The risk #7 wording must not promise otherwise (research §7).
- The weather and AI calls are server-side, so browser request interception cannot stub them, and neither base URL can be redirected today (research §2).
- Sign-in env points at the hosted `velo-window-test` project; the setup skill refuses to create users there (research §3).
- A stubbed forecast must be built relative to "now" because the service rejects a body that does not start today (research §2).
- `npm test` is already a CI step; the gate wiring is removing the four `check:*` steps, not adding `npm test` (research §4). The guide today says those steps stay until the gate phase, which is now Phase 3.

## What We're NOT Doing

- No change to `roadmap.md`, `package.json`, CI, `src/` or `tests/`; no E2E setup is run here. This change only edits the guide.
- No file:line anchors in the guide (the guide's own rule, §1 principle 3).
- No new risk rows and no renumbering of risk ids. Row numbers in §2 are stable ids; #7 keeps its id although its new score would sort it higher (a note says so).
- No change to old Phase 3's content (risks #3, #5): it only moves to position 4 and is renumbered.
- No correction of the "33 commits/30d" figure in risk #7's source. The brief's wording is kept by decision on 2026-12-05, even though research measured 12 commits and 33 file touches (see Open Risks).
- No wording in §4 about the skills being local tooling beyond the brief's own "not installed as of 2026-12-05; verify first" (decision 2026-12-05).
- No pixel or screenshot snapshots; §7 keeps that exclusion.
- No decision on the E2E CI promotion: the gate is recorded as local-only and `planned`.

## Implementation Approach

- Edit the guide only; work phase by phase and run the checks after each phase so a half-renumbered guide is never left behind.
- Treat research §5's line list as a starting point, not the truth: search the file for `Phase 3`, `Phase 4`, `§3` and `e2e` after each edit, because line numbers shift.
- Keep the guide's voice: strategy statements, not code anchors; decisions the user made on 2026-12-05 are written as the guide's current position, with the date where it is a checked fact.
- Decisions recorded for the guide text (from the planning interview, 2026-12-05):
  - E2E gate: local-only, `planned`; CI promotion decided after the first spec is green.
  - Test user: local Supabase through Docker, never the hosted `velo-window-test` project.
  - Provider control: intended direction is an env-overridable base URL for each of the two providers plus time-relative stub servers; each production change still needs user approval in `/10x-e2e`.
  - Corrections: rewrite the stale §1 test-base paragraph; keep the brief's hot-spot figure and §4 wording.

## Phase 1: Reorder the rollout and reconcile status

### Overview

Swap old Phases 3 and 4 in §3, reconcile Phase 2, rewrite the order rationale and renumber every cross-reference. Content of risk rows and gate semantics is changed in later phases; this phase only makes numbering and order consistent.

### Changes Required:

#### 1. §3 phase table

**File**: `context/foundation/test-plan.md`

**Intent**: Phase 2 status becomes `complete` (all four sub-phases of its plan are `[x]`). The new Phase 3 is "Planner E2E in the browser": a browser E2E for the core planner flow plus the old Phase 4 gate wiring (the runner's `npm test` replaces the four `check:*` CI steps). The new Phase 4 is "Authorization and input boundary", old Phase 3 unchanged in goal, risks #3 and #5, test types and status.

**Contract**: Table columns unchanged. New Phase 3: risks covered `#7, cross-cutting`, test types `e2e + gates`, status `not started`, change folder `—`. Status vocabulary line is not touched (parser literals).

#### 2. Order rationale

**Intent**: Replace the current paragraph. It must say the order was set by the user on 2026-12-05 and is not by risk score, that safety risks #1 and #2 shipped first because a wrong "go" is the worst outcome and Phase 1 bootstrapped the runner, and that authorization (#3, High × Medium) and unauthenticated-request protection (#5) stay unprotected longer as a result. State it as a trade the user accepted, not as a risk-ranked order.

**Contract**: Plain prose, no new section.

#### 3. Renumber cross-references

**Intent**: Every mention of old Phase 3 or old Phase 4 follows the swap: the Vitest row's "check:\* stay until §3 Phase 4" and the §6.6 Phase 1 note become Phase 3; the endpoint-testing row's "see Phase 3", §6.4's TBD, and the §5 authorization row become Phase 4. §6.5's TBD now points at Phase 3 and its title changes from "Adding a planner visibility check" to "Adding a planner E2E test". Add one sentence under the §2 risk table that row numbers are stable ids and #7 was reframed on 2026-12-05.

**Contract**: The §5 script-checks row text "replaced by the runner in §3 Phase 3". The §5 and §4 rows for E2E and the browser MCP are handled in Phase 3 of this plan; do not touch them here beyond the numbers.

### Success Criteria:

#### Automated Verification:

- `rg "Phase 3|Phase 4|§3" context/foundation/test-plan.md` lists only references that agree with the new order (a checked list in the commit message)
- `rg "TBD — see §3 Phase" context/foundation/test-plan.md` shows §6.4 on Phase 4 and §6.5 on Phase 3
- `npx prettier --check context/foundation/test-plan.md` exits 0

#### Manual Verification:

- The §3 table reads Phases 1 and 2 `complete`, 3 "Planner E2E in the browser", 4 "Authorization and input boundary", and the rationale names the user's order
- No sentence anywhere still says the check scripts or the endpoint work wait for the other phase number

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 2: Reframe risk #7

### Overview

Rewrite risk #7 in the §2 table and its row in Risk Response Guidance so the guide protects the core flow in the browser, and carries the provider-control, test-user and typed-error findings that the E2E phase's research must start from.

### Changes Required:

#### 1. §2 risk #7 row

**File**: `context/foundation/test-plan.md`

**Intent**: Risk text: "A planner change breaks the core flow in the browser (sign in, place start and turnaround, search, see windows and assessment or a clear error, save a route), or makes key map elements invisible". Impact High, Likelihood High. Source: user directive 2026-12-05; hot-spot dir `src/components/ride-search` (33 commits/30d); the §6.6 Phase 2 note that the client hook and results panel are untested; interview Q2.

**Contract**: Source column cites evidence, never a file as the failure's home. The "33 commits/30d" text is kept as in the brief by decision.

#### 2. Risk Response Guidance row #7

**Intent**: Fill the six columns:

- **Proof**: a signed-in user completes the flow and sees the right windows or a visible error state; expected values are literals from the forecast the test supplies.
- **Must challenge**: "Integration tests on the service mean the UI works." "Page loads means the flow works."
- **Research must ground**: how an E2E controls the server-side weather and AI calls (browser interception cannot stub them; intended direction is an env-overridable base URL per provider plus time-relative stub servers, each production change approved in `/10x-e2e`); how the sign-in test user is created (local Supabase through Docker, never the hosted `velo-window-test` project); whether map tiles are stubbed; what the DOM exposes (one fixed sentence per error code, so the E2E proves "an alert shows" and the typed code stays with the integration tests); where map element colours originate and the tile colour a contrast check would assume.
- **Likely cheapest layer**: a few E2E specs, one per risk-bearing flow, not per page; a token or contrast check for marker visibility if that is sufficient.
- **Anti-pattern**: E2E where an integration test would catch it; live-provider flakiness; asserting message text; screenshot snapshots; expected values taken from the response the test just received.

**Contract**: Keep the table's pipe layout and column order; run Prettier to reflow. The "Must challenge" cell is two quoted sentences like the other rows.

### Success Criteria:

#### Automated Verification:

- `rg "key map elements invisible" context/foundation/test-plan.md` matches the §2 row, and `rg "invisible or unreadable" context/foundation/test-plan.md` returns nothing
- `rg "\.(ts|tsx|astro|md|mjs):[0-9]" context/foundation/test-plan.md` returns nothing (no file:line anchors)
- `npx prettier --check context/foundation/test-plan.md` exits 0

#### Manual Verification:

- Reading the §2 table and row #7 guidance alone, a researcher knows what to prove, what to challenge, and which five things to ground before writing a spec
- The guidance does not promise that the E2E proves the typed error code

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase. Phase blocks use plain bullets — the corresponding `- [ ]` checkboxes for these items live in the `## Progress` section at the bottom of the plan.

---

## Phase 3: Stack, gates, negative space and ledger

### Overview

Bring §4, §5, §7, §1 and §8 in line with the new Phase 3 and with the user's decisions.

### Changes Required:

#### 1. §4 stack table and grounding

**File**: `context/foundation/test-plan.md`

**Intent**: The e2e row changes from "none, not planned" to: runner and authoring via `/10x-e2e-setup` and `/10x-e2e` (not installed as of 2026-12-05; verify first); `playwright-cli` generates specs (checked: 2026-12-05). The pinned `@playwright/test` version stays empty (`n/a until setup`) and is filled only after setup. Drop the "(optional) AI-native, browser MCP" row. Replace the browser-MCP grounding bullet with the Context7 note (`/microsoft/playwright-cli`, checked 2026-12-05): `playwright-cli` is an authoring tool that emits Playwright TypeScript (plan, generate, heal); tests run with `npx playwright test`, not through `npm test`; no Playwright dependency exists in the repo and CI has no browser step.

**Contract**: Version column for the e2e row is the only unfilled cell and says why. Keep the `checked:` date format used elsewhere in §4.

#### 2. §5 quality gates

**Intent**: Add an E2E gate row: planner core-flow E2E, where `local`, required `planned (local-only; CI promotion decided after the first spec is green)`, catches a planner change breaking sign-in-to-save in the browser. Keep the marker-visibility row but make it "optional after §3 Phase 3". Add one sentence under the table that CI has no browser, Docker or Supabase step today, which is why the gate starts local-only.

**Contract**: The lead-in's "Required after §3 Phase <N>" convention is unchanged; the E2E row is the one row that uses "planned" in the Required column.

#### 3. §7 negative space

**Intent**: Keep the pixel-snapshot exclusion. Add that E2E asserts by role and behaviour and does not compare screenshots.

**Contract**: Same bullet or one new bullet; source named as the 2026-12-05 refresh.

#### 4. §1 test-base paragraph

**Intent**: Replace the stale "sparse, no runner" paragraph with what is true now: a Vitest runner, unit and integration suites over the AI boundary, forecast freshness and provider failure, the route seam, the four script checks still in CI until Phase 3 of the rollout, and no browser, component or authorization tests yet. Take file and test counts from the repo at edit time, not from research. Keep the hot-spot scope sentence.

**Contract**: One paragraph; the "Test-base profile" label may change to match what is true.

#### 5. §8 ledger and header

**Intent**: Header "Last updated" and the three ledger lines (strategy reviewed, stack versions verified, AI-native tool references verified) read 2026-12-05.

**Contract**: Date format `YYYY-MM-DD` as today.

### Success Criteria:

#### Automated Verification:

- `rg "browser MCP|none, not planned|Not planned; no risk" context/foundation/test-plan.md` returns nothing
- `rg "2026-12-04" context/foundation/test-plan.md` returns only dated historical facts (the 61-commit scope count, the weather correction, live-sample dates), none in §8 or the header
- `rg "No test runner is configured" context/foundation/test-plan.md` returns nothing
- `npx prettier --check context/foundation/test-plan.md` exits 0
- `npm test` and `npm run lint` still exit 0 (nothing but the guide changed)

#### Manual Verification:

- §4 says what is installed and what is not as of 2026-12-05 without implying the runner exists
- §5 shows the E2E gate as `planned` and local-only, and no gate row claims CI runs a browser
- A reader unfamiliar with this conversation understands the rollout order and why from §3 alone

---

## Testing Strategy

### Unit / Integration Tests:

None. Only a Markdown guide changes; the project's suites are unaffected and are run once at the end as a guard.

### Manual Testing Steps:

1. After each phase run the listed `rg` checks and Prettier.
2. Read §2 row #7 guidance and §3 as a new contributor would.
3. Confirm no file:line anchors were added.

## Performance Considerations

None.

## Migration Notes

None. The guide's status vocabulary and table columns are unchanged, so the `/10x-test-plan` orchestrator can still parse it. `context/changes/test-plan-refresh-2026-12-05/` is a one-off change: after Phase 3, the guide's new Phase 3 row is opened separately with `/10x-new`.

## Open Risks & Assumptions

- Risk #7's source still says "33 commits/30d"; research measured 12 commits touching `src/components/ride-search` (33 is the file-touch total). Kept by decision on 2026-12-05; a later refresh can correct it.
- The marker-contrast hypothesis (Start fill about 1.49:1 against an assumed tile colour) uses a tile colour recalled from memory, not measured; the guide only lists it as something research must ground.
- The "workerd preview reads `dist/server/.dev.vars`" candidate from the mocking reference was not run on this repo; the guide does not state it.
- `/10x-e2e-setup` will likely pick the signed-out redirect as its seed spec, not the planner flow; the E2E phase's plan must say which risk-bearing flows get specs.
- The skills live in a gitignored folder; the guide's "verify first" note is the only place this is acknowledged.

## References

- Change identity and brief: `context/changes/test-plan-refresh-2026-12-05/change.md`
- Research: `context/changes/test-plan-refresh-2026-12-05/research.md`
- Guide being edited: `context/foundation/test-plan.md` (§1, §2, §3, §4, §5, §6.4–§6.6, §7, §8)
- Old Phase 2 plan with all Progress rows `[x]`: `context/changes/testing-forecast-failure/plan.md`
- CI: `.github/workflows/ci.yml`
- Skills (local): `.cursor/skills/10x-e2e-setup/SKILL.md`, `.cursor/skills/10x-e2e/SKILL.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Reorder the rollout and reconcile status

#### Automated

- [x] 1.1 `rg "Phase 3|Phase 4|§3" context/foundation/test-plan.md` lists only references that agree with the new order (a checked list in the commit message) — d31f1eb
- [x] 1.2 `rg "TBD — see §3 Phase" context/foundation/test-plan.md` shows §6.4 on Phase 4 and §6.5 on Phase 3 — d31f1eb
- [x] 1.3 `npx prettier --check context/foundation/test-plan.md` exits 0 — d31f1eb

#### Manual

- [x] 1.4 The §3 table reads Phases 1 and 2 `complete`, 3 "Planner E2E in the browser", 4 "Authorization and input boundary", and the rationale names the user's order — d31f1eb
- [x] 1.5 No sentence anywhere still says the check scripts or the endpoint work wait for the other phase number — d31f1eb

### Phase 2: Reframe risk #7

#### Automated

- [x] 2.1 `rg "key map elements invisible" context/foundation/test-plan.md` matches the §2 row, and `rg "invisible or unreadable" context/foundation/test-plan.md` returns nothing — 24658de
- [x] 2.2 `rg "\.(ts|tsx|astro|md|mjs):[0-9]" context/foundation/test-plan.md` returns nothing (no file:line anchors) — 24658de
- [x] 2.3 `npx prettier --check context/foundation/test-plan.md` exits 0 — 24658de

#### Manual

- [x] 2.4 Reading the §2 table and row #7 guidance alone, a researcher knows what to prove, what to challenge, and which five things to ground before writing a spec — 24658de
- [x] 2.5 The guidance does not promise that the E2E proves the typed error code — 24658de

### Phase 3: Stack, gates, negative space and ledger

#### Automated

- [x] 3.1 `rg "browser MCP|none, not planned|Not planned; no risk" context/foundation/test-plan.md` returns nothing — feca5d6
- [x] 3.2 `rg "2026-12-04" context/foundation/test-plan.md` returns only dated historical facts (the 61-commit scope count, the weather correction, live-sample dates), none in §8 or the header — feca5d6
- [x] 3.3 `rg "No test runner is configured" context/foundation/test-plan.md` returns nothing — feca5d6
- [x] 3.4 `npx prettier --check context/foundation/test-plan.md` exits 0 — feca5d6
- [x] 3.5 `npm test` and `npm run lint` still exit 0 (nothing but the guide changed) — feca5d6

#### Manual

- [x] 3.6 §4 says what is installed and what is not as of 2026-12-05 without implying the runner exists — feca5d6
- [x] 3.7 §5 shows the E2E gate as `planned` and local-only, and no gate row claims CI runs a browser — feca5d6
- [x] 3.8 A reader unfamiliar with this conversation understands the rollout order and why from §3 alone — feca5d6
