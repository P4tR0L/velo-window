---
project: Velo Window
version: 3
status: draft
created: 2026-11-17
updated: 2026-12-02
prd_version: "—"
main_goal: quality
top_blocker: none
milestone_id: usable-planner-layout
milestone_seq: 2
milestone_status: open
---

# Roadmap: Velo Window

> Derived from the user's milestone description + auto-researched codebase baseline (confirmed 2026-12-01).
> Edit-in-place; the next milestone continues this file. Archive only when an independent roadmap replaces it.
> Slices below are listed in dependency order. The "At a glance" table is the index.

## Milestone

**M-02: Usable planner layout** — Status: open

- **Intent:** A cyclist can plan a ride on one dark page in a Material Design vibe, including on a phone. Opening the app lands on that page. Account screens use the same visual language. Saved routes live on the same page. The starter presentation is gone. No new ride-planning behavior is added.
- **Source materials:** user description (anchors below). Verbatim: "I just want to have UI redesign - currently it is not really user friendly and it is based on default Astro Starter layout - not great UX." Confirmed scope: a product layout for the existing planner, sign-in, and saved routes, with the starter home included because it is the starter layout.
- **Done when:** every S-NN below is `done`.
- **Scope anchors:**
  - MS-01: Replace the default Astro starter layout with a product layout for Velo Window.
  - MS-02: The ride planner is understandable and usable on that layout, including on a phone: place a start and turnaround, see matching windows, and read the assessment.
  - MS-03: Home, account screens (sign-up and sign-in), and saved routes use that same layout.
  - MS-04: The redesign adds no new ride-planning behavior.

## Vision recap

A cyclist can already define an out-and-back route, find hours that match their own limits, read an assessment of that route, and keep the route for next time. They do that work in a layout that is still the default starter, and the result is hard to use. This milestone keeps those flows and makes them understandable on a layout built for Velo Window, including on a phone.

## North star

**S-01: User can place a start and a turnaround, see the matching windows, and read the assessment on one dark Material page that is understandable on a phone** — with layout quality as the sequencing goal, this page proves the redesign. Account screens and the saved-route panel follow it.

> "North star" here means the smallest end-to-end slice whose successful delivery would prove the redesign works. It is placed as early as its prerequisites allow, because the other screens only matter if the planner is usable.

## At a glance

| ID   | Change ID                    | Outcome (user can …)                                                                                                      | Prerequisites | PRD refs       | Status  |
| ---- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------- | -------------- | ------- |
| S-01 | planner-product-layout       | place a start and a turnaround, see the matching windows, and read the assessment on one dark Material page understandable on a phone | —             | MS-01, MS-02, MS-04 | done |
| S-02 | home-product-layout          | open the app directly on that one page, with the starter welcome gone                                                   | S-01          | MS-01, MS-03, MS-04 | done |
| S-03 | account-product-layout       | create an account and sign in in the same dark Material style                                                            | S-01          | MS-01, MS-03, MS-04 | done |
| S-04 | saved-routes-product-layout  | browse, select, edit, and delete saved routes on that same page                                                          | S-01          | MS-03, MS-04   | done |

## Baseline

What's already in place in the codebase as of `2026-12-01` (auto-researched + user-confirmed).
This milestone adds no foundations on top of it. The product frame arrives with S-01.

- **Frontend:** present — Astro, React islands, and Tailwind, per `tech-stack.md` (10x Astro Starter). The planner is a real screen (`src/pages/dashboard.astro`). The shell is still the starter: the layout title falls back to "10x Astro Starter" (`src/layouts/Layout.astro`), and the home page is the starter welcome (`src/pages/index.astro`).
- **Backend / API:** present — Astro server routes on Cloudflare, per `tech-stack.md`. Ride-window search, saved routes, and email sign-in are already endpoints under `src/pages/api/`.
- **Data:** present — Supabase Postgres, per `tech-stack.md`. Saved routes have migrations in `supabase/migrations/`.
- **Auth:** present — Supabase email and password, per `tech-stack.md`. Middleware already protects the planner.
- **Deploy / infra:** present — Cloudflare via `wrangler.jsonc`, GitHub Actions in `.github/workflows/ci.yml`. `tech-stack.md` names Cloudflare and GitHub Actions.
- **Observability:** partial — Cloudflare platform logs are on in `wrangler.jsonc`. There is no app logger and no error tracker in `src/`.

## Foundations

None in this milestone. The interface stack, API, data, auth, and deploy are already present (see Baseline). The product frame is introduced in S-01, the first screen that needs it. Home, account, and saved routes reuse that frame. Platform logs stay as they are; this milestone does not add an error tracker.

## Slices

### S-01: Planner on a product layout

- **Outcome:** User can place a start and a turnaround, see the matching windows, and read the assessment on one dark Material page that is understandable on a phone.
- **Change ID:** planner-product-layout
- **PRD refs:** MS-01, MS-02, MS-04
- **Prerequisites:** —
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - Resolved 2026-12-01: the signed-in app is one page, dark theme, Material Design as the visual vibe. — Owner: user. Block: no.
  - How the map, criteria, windows, and assessment stack on that one page, on a phone and on a wider screen? Planning proposes the stack. — Owner: planning. Block: no.
- **Risk:** First because it proves the redesign and sets the one page the later slices join. The stack of regions is proposed in planning, inside the one-page dark Material direction.
- **Status:** done

### S-02: App opens on the one page

- **Outcome:** User can open the app directly on that one page, with the starter welcome gone.
- **Change ID:** home-product-layout
- **PRD refs:** MS-01, MS-03, MS-04
- **Prerequisites:** S-01
- **Parallel with:** S-03, S-04
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Follows the planner so the entry point is the one page from S-01, not a second home screen.
- **Status:** done

### S-03: Account screens on the product layout

- **Outcome:** User can create an account and sign in in the same dark Material style.
- **Change ID:** account-product-layout
- **PRD refs:** MS-01, MS-03, MS-04
- **Prerequisites:** S-01
- **Parallel with:** S-02, S-04
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Sign-in stays a gate in front of the one page, in the same dark Material style, once that style exists on the planner.
- **Status:** done

### S-04: Saved routes on the product layout

- **Outcome:** User can browse, select, edit, and delete saved routes on that same page.
- **Change ID:** saved-routes-product-layout
- **PRD refs:** MS-03, MS-04
- **Prerequisites:** S-01
- **Parallel with:** S-02, S-03
- **Blockers:** —
- **Unknowns:** —
- **Risk:** The saved-route panel stays on the one planner page, so it follows S-01 rather than becoming its own screen. Browse, edit, and delete stay together because they are that same panel.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID                   | Suggested issue title                                              | Ready for `/10x-plan` | Notes                                              |
| ---------- | --------------------------- | ------------------------------------------------------------------ | --------------------- | -------------------------------------------------- |
| S-01       | planner-product-layout      | Restyle the ride planner into one dark Material page              | yes                   | Run `/10x-plan planner-product-layout`            |
| S-02       | home-product-layout         | Open the app on that one page                                     | no                    | Waits on S-01                                     |
| S-03       | account-product-layout      | Restyle sign-up and sign-in in the dark Material style            | no                    | Waits on S-01                                     |
| S-04       | saved-routes-product-layout | Restyle saved routes on the one page                              | no                    | Waits on S-01                                     |

## Open Roadmap Questions

1. **Resolved 2026-12-01:** The signed-in app is one page. Visual direction is a dark theme in the vibe of Material Design. The stack of map, criteria, windows, and assessment on that page is proposed during planning of S-01. Block: none.

## Parked

- **New ride-planning behavior** — Why parked: MS-04. This milestone changes layout only.
- **Route sharing between users** — Why parked: PRD §Non-Goals (individual planning only).
- **.gpx import** — Why parked: PRD §Non-Goals (post-MVP; map start + turnaround only).
- **Road-level turn-by-turn routing** — Why parked: PRD §Non-Goals.
- **Sport platform integrations** — Why parked: PRD §Non-Goals.
- **Custom weather prediction model** — Why parked: PRD §Non-Goals.
- **Real-time ride tracking or GPS logging** — Why parked: PRD §Non-Goals.
- **Offline-first guarantee** — Why parked: PRD §Non-Goals.
- **Multi-sport support** — Why parked: PRD §Non-Goals (cycling only).
- **Third-party sign-in** — Why parked: closed with M-01 on 2026-12-01. Existing email and password sign-in already satisfies account access.
- **Error tracking beyond platform logs** — Why parked: this milestone is the layout. Platform logs remain the check.
- **Automated test runner** — Why parked: lint and build already run on every push. A test suite is not part of this layout milestone.

## Milestone History

Append-only; carried forward verbatim into each successor milestone.

- **M-01: First usable ride planner** (`first-usable-ride-planner`) — closed 2026-12-01. A signed-in cyclist can define an out-and-back route, find matching ride windows, get an AI wind-aware assessment, and keep a library of saved routes.

## Done

M-01 archives are listed below. Slice IDs restart at S-01 for M-02. `/10x-archive` appends an M-02 entry here — and flips that item's `Status` to `done` — when a change whose `Change ID` matches an M-02 item is archived.

- **S-01: User can enter ride criteria (day of week, time window, minimum temperature, maximum wind, optional starting location) and see the matching weather windows — or a clear reason why none match.** — Archived 2026-11-17 → `context/archive/2026-11-17-ride-window-search/`. Lesson: —.
- **S-02: User can get an AI route recommendation with riding-style tips for each matched window, grounded in that window's conditions.** — Archived 2026-11-19 → `context/archive/2026-11-19-ai-ride-recommendation/`. Lesson: —.
- **S-03: User can define an out-and-back route by placing start and turnaround points on a map; weather lookup uses the start point, and the AI assessment evaluates that route against each matched window (including wind direction relative to the route bearing).** — Archived 2026-11-30 → `context/archive/2026-11-30-map-route-start-turnaround/`. Lesson: —.
- **S-04: User can save a named route (start + turnaround, optional preferred criteria and notes) and browse/select saved routes when planning.** — Archived 2026-11-30 → `context/archive/2026-11-30-saved-routes-save-browse/`. Lesson: —.
- **S-05: User can edit a saved route's name, map points, preferred criteria, or notes, and delete a saved route.** — Archived 2026-11-30 → `context/archive/2026-11-30-saved-routes-edit-delete/`. Lesson: —.
- **S-01: User can place a start and a turnaround, see the matching windows, and read the assessment on one dark Material page that is understandable on a phone.** — Archived 2026-12-01 → `context/archive/2026-12-01-planner-product-layout/`. Lesson: —.
- **S-02: User can open the app directly on that one page, with the starter welcome gone.** — Archived 2026-12-01 → `context/archive/2026-12-01-home-product-layout/`. Lesson: —.
- **S-03: User can create an account and sign in in the same dark Material style.** — Archived 2026-12-02 → `context/archive/2026-12-01-account-product-layout/`. Lesson: —.
- **S-04: User can browse, select, edit, and delete saved routes on that same page.** — Archived 2026-12-02 → `context/archive/2026-12-02-saved-routes-product-layout/`. Lesson: —.
