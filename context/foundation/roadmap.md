---
project: Velo Window
version: 4
status: draft
created: 2026-11-17
updated: 2026-12-06
prd_version: "—"
main_goal: quality
top_blocker: none
milestone_id: gpx-precise-advice
milestone_seq: 3
milestone_status: open
---

# Roadmap: Velo Window

> Derived from the user's milestone description + auto-researched codebase baseline (confirmed 2026-12-02).
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-03: Precise advice from an imported GPX** — Status: open

- **Intent:** A cyclist can import a GPX file — a file that already records a ride as a path — and get weather windows and an AI assessment that use that path. The advice is more precise than advice from a start and a turnaround alone. This is a later improvement, not part of the original planner deadline.
- **Source materials:** user description (anchors below). Verbatim: "So after next milestone is done - cyclist should be able to import gpx routes - so they are detailed, so then also weather predictions and AI recommendations will be more precise."
- **Done when:** every S-NN below is `done`.
- **Scope anchors:**
  - MS-01: A cyclist can import a GPX route so the route is detailed.
  - MS-02: Weather predictions use that detailed route and are more precise.
  - MS-03: AI recommendations use that detailed route and are more precise.

## Vision recap

A cyclist can already place a start and a turnaround, see the hours that match their limits, and read an AI assessment of that ride. The route those answers use is only two points, so they cannot reflect the shape of the ride. This milestone lets the cyclist import a recorded path and has the weather and the assessment use that path.

## North star

> "North star" here means the smallest end-to-end slice whose successful delivery would prove the claim — that a detailed imported route makes the weather and the AI assessment more precise. It is the whole milestone, because the description is that one flow.

**S-01: User can import a GPX route and get weather windows and an AI assessment that use that detailed path** — with advice quality as the sequencing goal, this slice is that proof.

## At a glance

| ID   | Change ID                 | Outcome (user can …)                                                                              | Prerequisites | PRD refs             | Status |
| ---- | ------------------------- | ------------------------------------------------------------------------------------------------- | ------------- | -------------------- | ------ |
| S-01 | import-gpx-precise-advice | import a GPX route and get weather windows and an AI assessment that use that detailed path       | —             | MS-01, MS-02, MS-03  | ready  |

## Baseline

What's already in place in the codebase as of `2026-12-06` (auto-researched; the automated tests line refreshed on 2026-12-06, the rest confirmed 2026-12-02).
This milestone adds no foundations on top of it. The detailed path arrives inside S-01, the first slice that needs it.

- **Frontend:** present — Astro with React islands, per `tech-stack.md`. The planner is already one product page.
- **Backend / API:** present — Astro server routes on Cloudflare, per `tech-stack.md`. Window search, saved routes, and sign-in are already endpoints.
- **Data:** present — Supabase Postgres, per `tech-stack.md`. A saved route is a start and a turnaround. No recorded path is stored.
- **Auth:** present — Supabase email and password, per `tech-stack.md`. The planner is already behind sign-in.
- **Deploy / infra:** present — Cloudflare and GitHub Actions, per `tech-stack.md`.
- **Observability:** partial — Cloudflare platform logs are on. There is no app logger and no error tracker.
- **Automated tests:** present — a Vitest runner (`npm test`) with unit tests and integration tests in `tests/`, plus shared stubs for the forecast, the AI model, and outbound fetch in `tests/support/`. CI runs lint, `npm test`, and build on every push; the old `check:*` scripts are gone and `npm test` is the only logic gate. Playwright browser tests for the planner exist in `tests/e2e/` (sign-in gate, search-and-save, provider-outage alert) and run locally only, not in CI. Test-plan Phase 4 (authorization and input boundary) is not started.

## Foundations

None in this milestone. The interface, API, data store, auth, and deploy are already present (see Baseline). A recorded path is introduced in S-01, because that is the first time weather and the AI assessment need it. Platform logs stay as they are.

## Slices

### S-01: Import a GPX and get precise advice

- **Outcome:** User can import a GPX route and get weather windows and an AI assessment that use that detailed path.
- **Change ID:** import-gpx-precise-advice
- **PRD refs:** MS-01, MS-02, MS-03
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - How the detailed path changes the weather lookup and the AI assessment, so both are more precise than a start and a turnaround? Planning proposes the rule. — Owner: planning. Block: no.
  - A cyclist with no GPX file can still plan from a start and a turnaround on the map. Planning keeps that path. — Owner: planning. Block: no.
- **Risk:** This is the whole milestone because an import that does not change the weather and the assessment would miss the claim. The recorded path is stored here, as the first use, rather than in a separate data project ahead of it.
- **Status:** ready

## Backlog Handoff

| Roadmap ID | Change ID                 | Suggested issue title                                              | Ready for `/10x-plan` | Notes                                              |
| ---------- | ------------------------- | ------------------------------------------------------------------ | --------------------- | -------------------------------------------------- |
| S-01       | import-gpx-precise-advice | Import a GPX route and assess weather and the ride against that path | yes                   | Run `/10x-plan import-gpx-precise-advice`         |

## Open Roadmap Questions

None. How the path changes the advice, and keeping map planning for riders without a file, sit on S-01. Neither blocks planning.

## Parked

- **Route sharing between users** — Why parked: PRD §Non-Goals (individual planning only).
- **Road-level turn-by-turn routing** — Why parked: PRD §Non-Goals. Importing a recorded path does not mean the app computes a road route.
- **Sport platform integrations** — Why parked: PRD §Non-Goals.
- **Custom weather prediction model** — Why parked: PRD §Non-Goals.
- **Real-time ride tracking or GPS logging** — Why parked: PRD §Non-Goals.
- **Offline-first guarantee** — Why parked: PRD §Non-Goals.
- **Multi-sport support** — Why parked: PRD §Non-Goals (cycling only).
- **Third-party sign-in** — Why parked: closed with M-01 on 2026-12-01. Existing email and password sign-in already satisfies account access.
- **Removing map start and turnaround** — Why parked: not in the milestone description. Riders without a file keep that way of planning.
- **Error tracking beyond platform logs** — Why parked: this milestone is the imported path and the advice that uses it. Platform logs remain the check.
- **Remaining test-plan rollout (Phase 4 authorization and input boundary, and running E2E in CI)** — Why parked: the unit, integration, and local browser suites already exist (see Baseline), and the rest of the rollout is tracked in `context/foundation/test-plan.md`, not as a slice here. Writing new tests for S-01's own behavior is part of that slice's plan, not a separate item.

## Milestone History

Append-only; carried forward verbatim into each successor milestone.

- **M-01: First usable ride planner** (`first-usable-ride-planner`) — closed 2026-12-01. A signed-in cyclist can define an out-and-back route, find matching ride windows, get an AI wind-aware assessment, and keep a library of saved routes.
- **M-02: Usable planner layout** (`usable-planner-layout`) — closed 2026-12-02. A cyclist plans a ride on one dark page that works on a phone; the app opens there, account screens match, and saved routes stay on that page.

## Done

M-01 and M-02 archives are listed below. Slice IDs restart at S-01 for M-03. `/10x-archive` appends an M-03 entry here — and flips that item's `Status` to `done` — when a change whose `Change ID` matches an M-03 item is archived.

- **S-01: User can enter ride criteria (day of week, time window, minimum temperature, maximum wind, optional starting location) and see the matching weather windows — or a clear reason why none match.** — Archived 2026-11-17 → `context/archive/2026-11-17-ride-window-search/`. Lesson: —.
- **S-02: User can get an AI route recommendation with riding-style tips for each matched window, grounded in that window's conditions.** — Archived 2026-11-19 → `context/archive/2026-11-19-ai-ride-recommendation/`. Lesson: —.
- **S-03: User can define an out-and-back route by placing start and turnaround points on a map; weather lookup uses the start point, and the AI assessment evaluates that route against each matched window (including wind direction relative to the route bearing).** — Archived 2026-11-30 → `context/archive/2026-11-30-map-route-start-turnaround/`. Lesson: —.
- **S-04: User can save a named route (start + turnaround, optional preferred criteria and notes) and browse/select saved routes when planning.** — Archived 2026-11-30 → `context/archive/2026-11-30-saved-routes-save-browse/`. Lesson: —.
- **S-05: User can edit a saved route's name, map points, preferred criteria, or notes, and delete a saved route.** — Archived 2026-11-30 → `context/archive/2026-11-30-saved-routes-edit-delete/`. Lesson: —.
- **S-01: User can place a start and a turnaround, see the matching windows, and read the assessment on one dark Material page that is understandable on a phone.** — Archived 2026-12-01 → `context/archive/2026-12-01-planner-product-layout/`. Lesson: —.
- **S-02: User can open the app directly on that one page, with the starter welcome gone.** — Archived 2026-12-01 → `context/archive/2026-12-01-home-product-layout/`. Lesson: —.
- **S-03: User can create an account and sign in in the same dark Material style.** — Archived 2026-12-02 → `context/archive/2026-12-01-account-product-layout/`. Lesson: —.
- **S-04: User can browse, select, edit, and delete saved routes on that same page.** — Archived 2026-12-02 → `context/archive/2026-12-02-saved-routes-product-layout/`. Lesson: —.
