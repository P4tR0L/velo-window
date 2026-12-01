# App Opens on the One Page — Plan Brief

> Full plan: `context/changes/home-product-layout/plan.md`

## What & Why

Roadmap S-02: a signed-in cyclist should open the app directly on the one dark Material planner page, with the starter welcome gone. The home page is still the "10x Astro Starter" hero, which is a second, unrelated screen (MS-01, MS-03). No ride-planning behavior changes (MS-04).

## Starting Point

`/` renders the starter `Welcome.astro` (with `Topbar.astro`). The planner is a separate page at `/dashboard`, protected by a prefix match in `src/middleware.ts`. Sign-in and sign-out already redirect to `/`. S-01 delivered the dark tokens, `AppBar` and the planner layout.

## Desired End State

Signed in, `/` is the planner under the "Velo Window" app bar and the wordmark links to `/`. Signed out, `/` redirects to `/auth/signin`. `/dashboard` is gone (404). `Welcome` and `Topbar` no longer exist and the docs no longer name `/dashboard`.

## Key Decisions Made

| Decision                    | Choice                                              | Why (1 sentence)                                                                 |
| --------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Signed-out visitor at `/`   | Redirect to `/auth/signin`                          | PRD says no access beyond login; avoids a second home screen and new copy.       |
| Planner URL                 | Move to `/`                                         | Literal "open directly on that page"; no extra hop.                              |
| `/dashboard`                | Removed, no redirect (user choice)                  | Keeps one canonical URL; old bookmarks 404 by choice.                            |
| Middleware matching         | `"/"` exact match, other entries stay prefix match  | A prefix match on `"/"` would protect every path including `/auth/*`.            |
| Starter files               | Delete `Welcome.astro` and `Topbar.astro`           | Nothing else uses them once `/` is the planner.                                  |
| `bg-cosmic`                 | Keep                                                | Auth pages still use it until S-03.                                              |

## Scope

**In scope:** move the planner to `/`; root-path protection; app bar wordmark to `/`; delete the starter welcome and top bar; update `AGENTS.md`, `README.md` and `deploy-plan.md` references.

**Out of scope:** signed-out landing page; `/dashboard` redirect; auth page restyle (S-03); saved-routes panel redesign (S-04); any ride-planning behavior; test runner.

## Architecture / Approach

Routing only. `index.astro` takes the planner page markup unchanged; the middleware gets a root-specific match; the app bar wordmark always points to `/`. Existing sign-in and sign-out redirects to `/` then produce the intended flow with no change.

## Phases at a Glance

| Phase                                          | What it delivers                                                        | Key risk                                                              |
| ---------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1. Planner becomes the home page               | Planner at `/`, signed-out redirect, `/dashboard` removed, wordmark `/` | Protecting `/` too broadly (redirect loop on `/auth/*`)               |
| 2. Remove the starter welcome and fix references | `Welcome`/`Topbar` deleted, docs updated                                | A missed import or doc reference (caught by build and grep)           |

**Prerequisites:** S-01 done (it is).
**Estimated effort:** ~1 session across 2 small phases.

## Open Risks & Assumptions

- Signed-out visitors land on the old starter-styled sign-in form until S-03 restyles it.
- Bookmarks to `/dashboard` break by choice.
- Assumes Cloudflare serves the default Astro 404 for the removed route.

## Success Criteria (Summary)

- A signed-in rider opens the app and is on the planner immediately.
- A signed-out visitor is sent to sign-in; signing in returns them to the planner.
- No starter welcome content or `/dashboard` route remains.
