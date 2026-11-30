---
project: Velo Window
version: 2
status: draft
created: 2026-11-17
updated: 2026-11-30
prd_version: 2
main_goal: speed
top_blocker: decisions
milestone_id: first-usable-ride-planner
milestone_seq: 1
milestone_status: open
---

# Roadmap: Velo Window

> Derived from `context/foundation/prd.md` (v2) + auto-researched codebase baseline.
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-01: First usable ride planner** — Status: open

- **Intent:** A signed-in cyclist can define an out-and-back route on a map (start + turnaround), turn their personal limits into matching ride windows, get an AI wind-aware assessment of that route for each window, and keep a reusable library of saved routes — the full scope of PRD v2.
- **Source materials:** `context/foundation/prd.md` (v2)
- **Done when:** every S-NN below is `done`.
- **Scope anchors:** FR-001 – FR-008, US-01, US-02.

## Vision recap

Recreational cyclists lose the urge to ride while manually weighing wind, temperature and time of day across hourly forecasts, and no existing tool filters forecasts by a rider's own limits or pairs a window with advice for a route they actually intend to ride. Velo Window takes the cyclist's comfort envelope — maximum wind, minimum temperature, available time slots — plus a map-defined start → turnaround route, and turns finding a rideable window into a lookup, each window paired with an AI assessment of that route against wind and conditions. The durable asset the rider keeps is the **saved route**, not a weather snapshot. The core hypothesis is that personal envelope + intended route is the missing input: once the app has both, "go now" moments can be found for the rider instead of by them.

## North star

**S-02: User gets an AI route assessment with riding-style tips for each matched window** — the smallest flow that meets the PRD's primary success criterion (a matching window _and_ an assessment the user accepts); with `main_goal: speed`, it comes immediately after its only prerequisite, `S-01`.

> "North star" here means the smallest end-to-end slice whose successful delivery would prove the core hypothesis. It is placed as early as its prerequisites allow, because everything else only matters if this works. Map start+turnaround (S-03) and route CRUD (S-04/S-05) make the assessment route-grounded and reusable; they extend the north star rather than replace it.

## At a glance

| ID   | Change ID                 | Outcome (user can …)                                                                                    | Prerequisites | PRD refs                                                       | Status   |
| ---- | ------------------------- | ------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------- | -------- |
| S-01 | ride-window-search        | enter ride criteria and see the matching weather windows, or a clear reason none match                | —             | US-01, FR-001, FR-002, NFR: freshness, NFR: mobile, NFR: location privacy, Guardrails | done |
| S-02 | ai-ride-recommendation    | get an AI route assessment with riding-style tips for each matched window                             | S-01          | US-01, FR-003, NFR: response time, Guardrails                  | done |
| S-03 | map-route-start-turnaround | define an out-and-back route by placing start and turnaround points on a map, used for weather + AI   | S-02          | US-01, FR-001, FR-002, FR-003, NFR: location privacy            | done |
| S-04 | saved-routes-save-browse  | save a named route (start + turnaround, optional criteria/notes) and browse/select saved routes       | S-03          | US-02, FR-004, FR-005, NFR: location privacy                   | done |
| S-05 | saved-routes-edit-delete  | edit a saved route's name, points, criteria, or notes, and delete a saved route                       | S-04          | US-02, FR-006, FR-007                                          | done |
| S-06 | third-party-sign-in       | create an account and sign in with a third-party identity provider                                    | —             | FR-008                                                         | blocked  |

The PRD's non-functional requirements are unnumbered, so they are cited by topic: `NFR: freshness` = weather data no older than 3 hours when shown; `NFR: response time` = search + assessment within 10 seconds; `NFR: mobile` = fully usable on a phone; `NFR: location privacy` = location/route points shared only for weather lookup and AI assessment, retained only when the user saves a route. `Guardrails` = PRD §Success Criteria → Guardrails (fresh data; no recommendation in dangerous conditions).

## Streams

Navigation aid — groups items that share a Prerequisites chain. Canonical ordering still lives in the dependency graph below; this table is the proposed reading order across parallel tracks.

| Stream | Theme                                           | Chain                             | Note                                                                                                                             |
| ------ | ----------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| A      | Find a window and assess a map-defined route    | `S-01` → `S-02` → `S-03`          | North star is `S-02`; `S-03` grounds planning in start+turnaround on a map (PRD v2).                                             |
| B      | Saved routes (CRUD)                             | `S-04` → `S-05`                   | Joins Stream A at `S-03`; durable entity is the route, not a weather log.                                                        |
| C      | Sign-in options                                 | `S-06`                            | Standalone; can run at any point once its scope question is answered.                                                           |

## Baseline

What's already in place in the codebase as of `2026-11-17` (auto-researched + user-confirmed).
This milestone adds no foundations on top of it.

- **Frontend:** partial — Astro + React islands + Tailwind + shadcn/ui wired (`astro.config.mjs`, `components.json`); only starter pages (welcome, dashboard placeholder, auth pages). No ride or weather UI.
- **Backend / API:** partial — server-rendered Astro on Cloudflare Workers (`astro.config.mjs`); only the three auth endpoints (`src/pages/api/auth/`). No weather, AI, or window-matching logic; no input-validation library installed.
- **Data:** partial — Supabase server client wired (`src/lib/supabase.ts`); no migrations, tables, row-level security policies, generated types, or shared entity types.
- **Auth:** present — Supabase email+password sign-up / sign-in / sign-out (`src/pages/api/auth/`, `src/pages/auth/`); middleware protects `/dashboard` (`src/middleware.ts`). No third-party sign-in (only a disabled Apple stub in `supabase/config.toml`).
- **Deploy / infra:** present — Cloudflare Workers (`wrangler.jsonc`); manual deploy and auto-deploy on push to `main` verified (`context/deployment/deploy-plan.md`). CI (`.github/workflows/ci.yml`) runs lint + build on `main` (trigger corrected from a non-existent `master` branch on 2026-11-17). No secrets declared yet for a weather source or an AI service.
- **Observability:** partial — Cloudflare platform logs enabled (`wrangler.jsonc`); no app logger, no error tracking.
- **Testing:** absent — no test runner installed. CI (`.github/workflows/ci.yml`) already runs lint + build on `main`. An automated test suite is parked (see Parked); each slice is checked by those existing CI steps plus the checks written into its plan. Line endings are pinned to LF (`.gitattributes`), so local lint on Windows matches CI.

## Foundations

None in this milestone. Auth and deploy already exist (see Baseline). Everything else arrives with the first slice that needs it, so it is shaped by a working feature instead of guessed up front — the app's own layout and first product endpoint come with S-01, app logging and the weather/AI credentials with the first slice that calls those services (S-01, S-02), map UI with S-03, and the first data tables with S-04 (saved routes). The safety rules (dangerous windows are never offered; AI advice stays bounded by the window's forecast and the user-defined route) are part of S-01, S-02, and S-03, checked there, not by a separate test-runner foundation.

## Slices

### S-01: Ride window search

- **Outcome:** User can enter ride criteria (day of week, time window, minimum temperature, maximum wind, optional starting location) and see the matching weather windows — or a clear reason why none match.
- **Change ID:** ride-window-search
- **PRD refs:** US-01, FR-001, FR-002, NFR: freshness, NFR: mobile, NFR: location privacy, Guardrails
- **Prerequisites:** —
- **Parallel with:** S-06
- **Blockers:** —
- **Unknowns:**
  - Resolved 2026-11-17: when the user gives no starting location, the weather search uses the device's current location, requested at search time and never stored; if permission is denied, the user types a place instead. — Owner: user. Block: no.
  - What counts as dangerous weather regardless of the user's own limits — thunderstorms, heat above what temperature, gusts above what speed? Planning can propose defaults for you to confirm. — Owner: user. Block: no.
- **Risk:** First slice because every other slice consumes its windows; it holds the core matching rule and the first outside data source, so an unavailable or stale forecast must produce a clear error rather than a confident wrong answer, and windows with dangerous conditions must never be offered.
- **Status:** done
- **Note (PRD v2):** Shipped against the earlier "optional starting location" criteria. S-03 replaces free-form / optional location with required map start + turnaround for the planning flow.

### S-02: AI ride recommendation

- **Outcome:** User can get an AI route recommendation with riding-style tips for each matched window, grounded in that window's conditions.
- **Change ID:** ai-ride-recommendation
- **PRD refs:** US-01, FR-003, NFR: response time, Guardrails
- **Prerequisites:** S-01
- **Parallel with:** S-06
- **Blockers:** —
- **Unknowns:**
  - If the AI service is slow or unavailable, should the matched windows still show (without a recommendation), or should the search report an error? — Owner: user. Block: no.
- **Risk:** Proves the core hypothesis, so it follows S-01 directly; the AI call can push search + recommendation past the response-time target, and its advice must stay bounded by the window's actual weather — never encouraging a ride the window search excluded.
- **Status:** done
- **Note (PRD v2):** Shipped as general route/style advice per window. S-03 reframes the AI output as an assessment of the user-defined start→turnaround route (wind-aware), not an invented path.

### S-03: Map route — start and turnaround

- **Outcome:** User can define an out-and-back route by placing start and turnaround points on a map; weather lookup uses the start point, and the AI assessment evaluates that route against each matched window (including wind direction relative to the route bearing).
- **Change ID:** map-route-start-turnaround
- **PRD refs:** US-01, FR-001, FR-002, FR-003, NFR: location privacy
- **Prerequisites:** S-02
- **Parallel with:** S-06
- **Blockers:** —
- **Unknowns:**
  - Which map library / tile source fits Astro + Cloudflare (e.g. MapLibre, Leaflet) and stays within MVP effort? Planning can propose a default. — Owner: planning. Block: no.
- **Risk:** First slice that makes the intended route concrete; without it, AI advice and later CRUD lack a durable geometry. Scope stays at two map points + bearing — no road-network routing, no GPX.
- **Status:** done

### S-04: Save and browse routes

- **Outcome:** User can save a named route (start + turnaround, optional preferred criteria and notes) and browse/select saved routes when planning.
- **Change ID:** saved-routes-save-browse
- **PRD refs:** US-02, FR-004, FR-005, NFR: location privacy
- **Prerequisites:** S-03
- **Parallel with:** S-06
- **Blockers:** —
- **Unknowns:** —
- **Risk:** First slice that stores user data, so per-user storage and access rules arrive here; a saved route is the only place the app may keep route points (privacy NFR). Business value is reuse of the route, not archival of forecasts.
- **Status:** done

### S-05: Edit and delete saved routes

- **Outcome:** User can edit a saved route's name, map points, preferred criteria, or notes, and delete a saved route.
- **Change ID:** saved-routes-edit-delete
- **PRD refs:** US-02, FR-006, FR-007
- **Prerequisites:** S-04
- **Parallel with:** S-06
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Lowest risk and last on the required chain because it only maintains routes S-04 creates; editing points must not leave orphaned or inconsistent stored coordinates.
- **Status:** done

### S-06: Third-party sign-in

- **Outcome:** User can create an account and sign in with a third-party identity provider, alongside the existing email+password sign-in.
- **Change ID:** third-party-sign-in
- **PRD refs:** FR-008
- **Prerequisites:** —
- **Parallel with:** S-01, S-02, S-03, S-04, S-05
- **Blockers:** —
- **Unknowns:**
  - Is third-party sign-in needed in this milestone, or does the existing email+password sign-in already satisfy FR-008 ("email+password or third-party identity provider")? If it isn't needed, this slice moves to Parked. — Owner: user. Block: yes.
- **Risk:** Independent of the ride flow, so it can run at any point; under `main_goal: speed` it shouldn't take a slot from the required chain until you confirm it's wanted.
- **Status:** blocked

## Backlog Handoff

| Roadmap ID | Change ID                  | Suggested issue title                                         | Ready for `/10x-plan` | Notes                                                                                          |
| ---------- | -------------------------- | ------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------- |
| S-01       | ride-window-search         | Search matching weather windows from ride criteria            | yes                   | Done / archived                                                                                |
| S-02       | ai-ride-recommendation     | AI route assessment + riding-style tips per window            | no                    | Done / archived                                                                                |
| S-03       | map-route-start-turnaround | Map start + turnaround route for weather and AI assessment    | yes                   | Unblocked (PRD v2); next slice to plan                                                         |
| S-04       | saved-routes-save-browse   | Save named routes and browse/select them                      | no                    | Waits on S-03                                                                                  |
| S-05       | saved-routes-edit-delete   | Edit and delete saved routes                                  | no                    | Waits on S-04                                                                                  |
| S-06       | third-party-sign-in        | Sign in with a third-party identity provider                  | no                    | Blocked: confirm it's in scope (otherwise it moves to Parked)                                  |

## Open Roadmap Questions

The PRD lists no open questions; these remain from sequencing / reframing.

1. **How will the success targets be measured — does accepting an assessment for a saved route count toward the 75% target, and is "returns the following week" read from re-using a saved route?** — Owner: user. Block: none (informs S-02, S-04).
2. **Resolved 2026-11-30:** MVP route input is map start + turnaround only (no GPX); CRUD entity is the saved route. Former S-03 "written path vs map path" blocker is superseded.

## Parked

- **Route sharing between users** — Why parked: PRD §Non-Goals (individual planning only).
- **.gpx import** — Why parked: PRD §Non-Goals (post-MVP; map start + turnaround only for now).
- **Road-level turn-by-turn routing** — Why parked: PRD §Non-Goals (bearing/assessment from two map points only).
- **Sport platform integrations** — Why parked: PRD §Non-Goals.
- **Custom weather prediction model** — Why parked: PRD §Non-Goals (out of scope permanently; external weather data only).
- **Real-time ride tracking or GPS logging** — Why parked: PRD §Non-Goals (the app plans rides, it doesn't track them).
- **Offline-first guarantee** — Why parked: PRD §Non-Goals.
- **Multi-sport support** — Why parked: PRD §Non-Goals (cycling only).
- **Error tracking and alerting beyond the platform's built-in logs** — Why parked: `main_goal: speed`; platform logs plus the minimal app logging added with the first slice that calls outside services are enough to debug this milestone.
- **Automated test runner** — Why parked: CI already runs lint and build on every push to `main`. A test suite is not required to ship this milestone; it returns when the project is ready to add automated tests. The safety rules stay in S-01–S-03.

## Milestone History

Append-only; carried forward verbatim into each successor milestone. No closed milestones yet.

## Done

Empty. `/10x-archive` appends an entry here — and flips that item's `Status` to `done` — when a change whose `Change ID` matches a roadmap item is archived.

- **S-01: User can enter ride criteria (day of week, time window, minimum temperature, maximum wind, optional starting location) and see the matching weather windows — or a clear reason why none match.** — Archived 2026-11-17 → `context/archive/2026-11-17-ride-window-search/`. Lesson: —.
- **S-02: User can get an AI route recommendation with riding-style tips for each matched window, grounded in that window's conditions.** — Archived 2026-11-19 → `context/archive/2026-11-19-ai-ride-recommendation/`. Lesson: —.
- **S-03: User can define an out-and-back route by placing start and turnaround points on a map; weather lookup uses the start point, and the AI assessment evaluates that route against each matched window (including wind direction relative to the route bearing).** — Archived 2026-11-30 → `context/archive/2026-11-30-map-route-start-turnaround/`. Lesson: —.
- **S-04: User can save a named route (start + turnaround, optional preferred criteria and notes) and browse/select saved routes when planning.** — Archived 2026-11-30 → `context/archive/2026-11-30-saved-routes-save-browse/`. Lesson: —.
- **S-05: User can edit a saved route's name, map points, preferred criteria, or notes, and delete a saved route.** — Archived 2026-11-30 → `context/archive/2026-11-30-saved-routes-edit-delete/`. Lesson: —.
