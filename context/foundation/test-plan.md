# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-12-04

## 1. Strategy

Tests follow three non-negotiable principles for this project:

1. **Cost × signal.** The cheapest test that gives a real signal for the
   risk wins. Do not promote to e2e because e2e "feels safer." Do not put a
   vision model on top of a deterministic check that already catches the
   regression.
2. **User concerns are first-class evidence.** Risks anchored in "the
   team is worried about X, and the failure would surface somewhere in
   <area>" carry the same weight as PRD lines or hot-spot data.
3. **Risks are scenarios, not code locations.** This plan documents *what
   could fail* and *why we believe it's likely* — drawn from documents,
   interview, and codebase *signal* (churn, structure, test base). It does
   NOT claim to know which line owns the failure. That knowledge is
   produced by `/10x-research` during each rollout phase. If the plan and
   research disagree about where the failure lives, research is the
   ground truth.

Hot-spot scope used for likelihood weighting: `src`, `supabase` (last 30
days, 61 commits in the repo; scope confirmed 2026-12-04).

Test-base profile: **sparse**. No test runner is configured. Four
script-based checks run in CI through `node:assert` (about 1,800 lines,
360 assertions) and cover pure logic only: window matching, hazard rules,
route geometry, request schemas, and the prompt builder. Nothing covers
API routes, authorization, provider calls, or the UI.

## 2. Risk Map

The top failure scenarios this project must protect against, ordered by
risk = impact × likelihood. Risks are failure scenarios in user / business
terms, not test names. The Source column cites the *evidence that surfaced
this risk* — never a specific file as "where the failure lives" (that is
research's job, see §1 principle #3).

| # | Risk (failure scenario) | Impact | Likelihood | Source (evidence — not anchor) |
|---|-------------------------|--------|------------|--------------------------------|
| 1 | The AI assessment says "go" or "caution" in conditions beyond the rider's limits or in dangerous weather, or malformed model output reaches the user as a normal result | High | High | interview Q3, Q4; PRD Guardrails and FR-003; roadmap M-03 changes the assessment inputs |
| 2 | A stale or wrong forecast is shown as a rideable window | High | Medium | interview Q1; PRD Guardrails and NFR (forecast no older than 3h); hot-spot dir `src/lib/weather` (10 commits/30d) |
| 3 | A signed-in user can read, edit, or delete another user's saved routes | High | Medium | PRD US-02 and Access Control; two saved-route migrations under `supabase/migrations`; roadmap M-03 adds new stored data |
| 4 | When the weather or AI provider is down or slow, the user gets an empty or optimistic result instead of a clear error | Medium | Medium | PRD FR-002 Socrates note; PRD NFR (10 s response); interview Q1 |
| 5 | Unauthenticated or malformed requests reach the paid weather and AI calls (resource abuse, server-side validation parity) | Medium | Medium | PRD Access Control and NFR; tech-stack `has_ai: true`; hot-spot dir `src/pages` (7 commits/30d) |
| 6 | Window matching drifts at criterion boundaries or in local time, so a shown slot violates the rider's criteria | High | Low | PRD US-01 acceptance criteria; existing script checks already defend the pure logic; hot-spot dir `src/lib/weather` |
| 7 | A planner UI change makes key map elements invisible or unreadable | Low | Medium | interview Q2; hot-spot dir `src/components/ride-search` (33 commits/30d) |

Scoring follows the rubric: High = user loses access or data, or a
safety-relevant failure is publicly visible, and the area changes weekly
or has burned us; Medium = feature degrades with a workaround; Low =
cosmetic. Outage of an upstream provider itself belongs to observability,
not a test; risk #4 covers only how this app behaves when that happens.

### Risk Response Guidance

| Risk | What would prove protection | Must challenge | Context `/10x-research` must ground | Likely cheapest layer | Anti-pattern to avoid |
|------|-----------------------------|----------------|--------------------------------------|-----------------------|-----------------------|
| #1 | Any model output that is malformed, over-optimistic, or contradicts the weather or hazard data never reaches the user as "go" | "A successful schema parse means the verdict is safe." "Prompt wording is the guard." | Where model output is validated and overridden; what the user sees on rejection; the external boundary to the model provider | integration with the model stubbed at the network edge, plus unit tests on the guard rules | Expected values copied from the guard code; asserting only the happy path |
| #2 | A forecast older than the freshness limit, or with missing or implausible values, is not offered as a window | "A 200 from the weather API means the data is fresh and complete." | Where forecast age and sample completeness are determined; what is displayed; time source | integration with the weather provider stubbed at the network edge and a controlled clock | Mocking internal modules; a fixed "now" that hides the age check |
| #3 | User B gets no data and no mutation on user A's route through every verb (read, list, update, delete) | "Being logged in equals owning the resource." "App-layer filtering makes RLS optional." | Auth and session shape; where ownership is enforced at app layer and in database policies, per operation and role | integration against the endpoints, plus a policy check against a local database if feasible | Testing only as the owner; mocking the database client |
| #4 | A provider failure or timeout produces a clear error state, with no partial result and no fabricated "go" | "The final status is 200, so the request worked." | Error translation per provider; the client-visible error surface; timeout behavior | integration with the network stub in failure and slow modes | Happy-path-only; asserting an error message string instead of the behavior |
| #5 | Signed-out and out-of-range requests are rejected before any external call is made | "The UI form validates, so the server doesn't need to." | How API routes are protected (middleware and per-route); server-side request validation | integration asserting the external stub was never called | Asserting on the schema definition itself; over-mocking the middleware |
| #6 | Each criterion's boundary value, and a local-time or DST-edge slot, gives the correct match result | "The existing script checks cover everything." | The time-zone source; inclusive versus exclusive bounds; how the existing checks derive expected values | unit, ported from the existing script checks | Oracles lifted from the implementation |
| #7 | A deterministic check or one smoke test shows the map elements visible against the map background | "A pixel snapshot is the way to catch this." | Where map element colors originate (design tokens versus literals) | contrast or token check; one browser smoke if that is insufficient | Pixel-perfect snapshots (excluded in §7) |

## 3. Phased Rollout

Each row is a discrete rollout phase that will open its own change folder
via `/10x-new`. Status moves left-to-right through the values below; the
orchestrator updates Status as artifacts appear on disk.

| # | Phase name | Goal (one line) | Risks covered | Test types | Status | Change folder |
|---|------------|-----------------|---------------|------------|--------|---------------|
| 1 | Runner bootstrap and AI-boundary protection | Add the runner, port the existing script checks into it, and prove no malformed or over-optimistic model output reaches the user as "go" | #1, #6 | unit + integration | change opened | `context/changes/testing-runner-ai-boundary/` |
| 2 | Forecast freshness and provider failure | Prove stale, partial, or failed forecast and AI calls never look like a rideable window | #2, #4 | integration | not started | — |
| 3 | Authorization and input boundary | Prove ownership isolation on saved routes and rejection of unauthenticated or invalid requests before any external call | #3, #5 | integration (plus database policy check) | not started | — |
| 4 | Quality gates and planner smoke | Make the runner the CI gate in place of the script steps and add one check that map elements stay visible | #7, cross-cutting | gates, token check or smoke | not started | — |

Status vocabulary (fixed — parser literals): `not started`, `change opened`,
`researched`, `planned`, `implementing`, `complete`.

Order rationale: safety risks (#1, #2) come first because the product
deadline is close and a wrong "go" is the worst outcome. Phase 1 also
bootstraps the runner because the test base has none.

## 4. Stack

The classic test base for this project. AI-native tools (if any) carry a
`checked:` date so future readers can see which lines need re-verification.

| Layer | Tool | Version | Notes |
|-------|------|---------|-------|
| unit + integration | none yet — see Phase 1 | n/a | Current guidance (Astro docs) is Vitest configured through `getViteConfig()`; four script checks on `node:assert` exist today |
| endpoint testing | none yet — see Phase 3 | n/a | Astro Container API (experimental) renders endpoints with a custom `Request`; research decides whether it fits the Cloudflare adapter setup |
| API mocking (network edge) | none yet — see Phase 1 | n/a | Mock only at the HTTP edge for the weather and model providers; never mock internal modules |
| e2e | none | n/a | Not planned; no risk justifies it under cost × signal |
| accessibility | none | n/a | Not covered by a risk in this rollout |
| (optional) AI-native | browser MCP — checked: 2026-12-04 | n/a | Only for the Phase 4 marker-visibility smoke, and only if a token or contrast check is not enough signal |

**Stack grounding tools (current session):**
- Docs: Context7 — resolved Vitest and Astro; confirmed `getViteConfig()` for Vitest and the Container API for endpoint testing; checked: 2026-12-04
- Search: not available in current session (no Exa.ai or search MCP exposed); checked: 2026-12-04
- Runtime/browser: browser MCP available — possible use for Phase 4 smoke, not used so far; checked: 2026-12-04
- Provider/platform: not available in current session for Supabase or Cloudflare; only a git-host MCP is exposed and it does not apply; checked: 2026-12-04

Use docs MCPs for current framework and library APIs and setup details.
Do not use them to infer code failure anchors; those belong in per-phase
`/10x-research`.

## 5. Quality Gates

The full set of gates that must pass before a change reaches production.
"Required after §3 Phase <N>" means the gate is enforced once that rollout
phase lands; before that, the gate is `planned`.

| Gate | Where | Required? | Catches |
|------|-------|-----------|---------|
| lint | local + CI | required (wired) | syntactic, type-aware, and UI-contract drift |
| build | CI | required (wired) | SSR build and config breakage |
| script checks (pure logic) | CI | required (wired); replaced by the runner in §3 Phase 4 | logic regressions in matching, hazards, geometry, schemas, prompt |
| unit + integration | local + CI | required after §3 Phase 1 | AI-guard and matching regressions |
| provider-failure and freshness integration | CI | required after §3 Phase 2 | stale or failed forecast shown as a window |
| authorization and input-boundary integration | CI | required after §3 Phase 3 | cross-user access, unauthenticated or invalid calls reaching providers |
| planner marker-visibility check | CI on PR | optional after §3 Phase 4 | invisible map elements |

## 6. Cookbook Patterns

How to add new tests in this project. Each sub-section is filled in once
the relevant rollout phase ships; before that, the sub-section reads
"TBD — see §3 Phase <N>."

### 6.1 Adding a unit test

- TBD — see §3 Phase 1 (runner setup, location, naming, and how the
  ported script checks are structured).

### 6.2 Adding an integration test

- TBD — see §3 Phase 1 for the model-output-guard pattern (stub at the
  network edge, assert the user-visible outcome).

### 6.3 Adding a test for a provider failure or stale-data case

- TBD — see §3 Phase 2 (controlled clock, partial and failed provider
  responses).

### 6.4 Adding a test for a new API endpoint

- TBD — see §3 Phase 3 (ownership isolation across all verbs; signed-out
  and invalid-input rejection before external calls).

### 6.5 Adding a planner visibility check

- TBD — see §3 Phase 4.

### 6.6 Per-rollout-phase notes

(Optional. After each phase lands, `/10x-implement` appends 2–3 lines here
capturing anything surprising the phase taught.)

## 7. What We Deliberately Don't Test

- **Pixel-perfect UI snapshots** — the layout was just redone and will keep
  changing; snapshots would break constantly and catch little. Re-evaluate
  if the layout stabilizes. (Source: Phase 2 interview Q5.)

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-12-04
- Stack versions last verified: 2026-12-04
- AI-native tool references last verified: 2026-12-04

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive (M-03 GPX import
  changes the assessment inputs and stored data),
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
