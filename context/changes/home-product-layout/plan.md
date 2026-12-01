# App Opens on the One Page Implementation Plan

## Overview

Make the ride planner the home page. A signed-in rider who opens the app lands directly on the dark Material planner built in S-01. The planner moves from `/dashboard` to `/`, `/dashboard` is removed, and the starter welcome page (`Welcome.astro`) and its `Topbar.astro` are deleted. A signed-out visitor at `/` is redirected to `/auth/signin`. No ride-planning behavior changes (MS-04).

## Current State Analysis

- `/` renders `Welcome.astro`, the starter hero ("10x Astro Starter", three starter feature cards, Sign In / Sign Up buttons) on the old `bg-cosmic` glass look (`src/pages/index.astro:1-8`, `src/components/Welcome.astro`).
- The planner is `src/pages/dashboard.astro`: `Layout` with title "Ride planner", `AppBar`, a `max-w-6xl` container, the heading and `<RideSearch client:load />` (`src/pages/dashboard.astro:6-18`).
- `src/middleware.ts` protects routes with `PROTECTED_ROUTES = ["/dashboard"]` and a `startsWith` check, redirecting signed-out users to `/auth/signin` (`src/middleware.ts:4,16-21`). A `"/"` entry would match every path under that check.
- Sign-in and sign-out already redirect to `/` (`src/pages/api/auth/signin.ts:19`, `src/pages/api/auth/signout.ts:9`). Sign-up redirects to `/auth/confirm-email`.
- `AppBar.astro` links the wordmark to `/dashboard` when signed in and `/` when signed out (`src/components/AppBar.astro:15`).
- `Topbar.astro` is used only by `Welcome.astro` (`src/components/Welcome.astro:2,28`) and links to `/dashboard` (`src/components/Topbar.astro:13`). Both become unused once `/` is the planner.
- `bg-cosmic` is still used by the auth pages (`src/pages/auth/signin.astro`, `signup.astro`, `confirm-email.astro`), so the utility stays in `global.css`.
- References to `/dashboard` outside `src`: `AGENTS.md:39`, `README.md:147`, `context/deployment/deploy-plan.md:166`.
- The PRD says unauthenticated users cannot reach the app beyond login and sign-up (Access Control), which is why `/` redirects instead of showing the planner.
- No test runner exists (parked in the roadmap). Verification is `npm run lint`, `npm run build` and manual checks.

## Desired End State

- Signed in: opening `/` shows the planner under the "Velo Window" app bar. The wordmark links to `/`. Signing in lands on the planner.
- Signed out: opening `/` redirects to `/auth/signin`. Signing out ends on the sign-in page.
- `/dashboard` no longer exists (404), signed in or out.
- The starter welcome, "10x Astro Starter" copy and `Topbar` are gone from `src`. Docs no longer name `/dashboard`.

Verify with `npm run lint`, `npm run build`, the greps in each phase, and the manual checks below.

### Key Discoveries:

- Only the route changes: `RideSearch` and the page body move as they are, so the planner behaves exactly as in S-01.
- The middleware's prefix match cannot express "only the root path", so the match needs a root-specific rule while keeping prefix matching for any future protected area (`src/middleware.ts:16`).
- Sign-in and sign-out redirects already target `/`; they need no change and produce the agreed behavior once `/` is protected.
- Signed-out sign-in is still styled with the old `bg-cosmic` glass look until S-03, so signed-out visitors briefly land on a starter-styled form. This is expected, not a defect of this change.
- Saved-route and search API routes enforce their own auth and are unaffected by the page-route change.

## What We're NOT Doing

- No new ride-planning behavior, API, schema or data change (MS-04).
- No signed-out landing page: signed-out visitors are redirected to sign-in, not shown product copy.
- No redirect from `/dashboard` to `/`: the route is removed outright, so old bookmarks get a 404.
- No restyle of sign-in, sign-up or confirm-email (S-03).
- No saved-routes panel redesign (S-04).
- No change to the planner heading, description or tab title ("Ride planner").
- No removal of the `bg-cosmic` utility (auth pages use it).
- No redirect of signed-in users away from `/auth/*` pages.

## Implementation Approach

Phase 1 turns the planner into the home route and fixes access: move the page, make the middleware protect the root path, and point the app bar wordmark at `/`. Phase 2 deletes the now-unused starter welcome and top bar and brings the docs in line.

## Phase 1: Planner becomes the home page

### Overview

Move the planner page to `/`, protect `/` for signed-out visitors, remove `/dashboard`, and make the app bar wordmark always link to `/`. After this phase the app opens on the planner.

### Changes Required:

#### 1. Planner page at the root

**File**: `src/pages/index.astro` (replaced) and `src/pages/dashboard.astro` (deleted)

**Intent**: The planner page becomes the home page with its markup unchanged, and the old route disappears.

**Contract**: `index.astro` takes over the full content of `dashboard.astro` (Layout title "Ride planner", `AppBar`, container, heading, description, `<RideSearch client:load />`). `dashboard.astro` is deleted with no replacement and no redirect, so `/dashboard` returns the default 404.

#### 2. Root-path protection

**File**: `src/middleware.ts`

**Intent**: Signed-out visitors at `/` go to `/auth/signin`, without protecting every path.

**Contract**: `PROTECTED_ROUTES` becomes `["/"]`. The matcher treats the `"/"` entry as an exact match on `context.url.pathname` and keeps `startsWith` for any other entry, so future protected prefixes still work. All other paths (`/auth/*`, `/api/*`) are unchanged. The redirect target stays `/auth/signin`. The user lookup and `locals.user` assignment are unchanged.

#### 3. App bar wordmark

**File**: `src/components/AppBar.astro`

**Intent**: The home page is `/` for everyone, so the wordmark no longer branches on sign-in state.

**Contract**: The wordmark `href` is `/`. The signed-in and signed-out action groups stay as they are (the signed-out group is reused by S-03).

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- The old planner page is gone: `Test-Path src/pages/dashboard.astro` returns `False`

#### Manual Verification:

- Signed in, opening `/` shows the "Velo Window" app bar and the planner; the tab title reads "Ride planner"; the wordmark link goes to `/`
- Signed out, opening `/` redirects to `/auth/signin`; `/auth/signin`, `/auth/signup` and `/auth/confirm-email` still load without a redirect loop
- Signing in from `/auth/signin` lands on the planner at `/`; "Sign out" ends on the sign-in page
- `/dashboard` returns a 404 both signed in and signed out
- Planner regression check at 375 px and 1280 px: place a start and a turnaround, run a search, read the results; saved routes still load, save, edit and delete

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Remove the starter welcome and fix references

### Overview

Delete the starter welcome and the top bar only it used, then update the documents that still name `/dashboard`.

### Changes Required:

#### 1. Delete the starter welcome and top bar

**File**: `src/components/Welcome.astro` (deleted), `src/components/Topbar.astro` (deleted)

**Intent**: Remove the starter presentation (MS-01) now that nothing renders it.

**Contract**: Both files are deleted. Nothing else imports them (confirmed: `Welcome` is imported only by the old `index.astro`; `Topbar` only by `Welcome`). `bg-cosmic` in `global.css` stays.

#### 2. Update repository docs

**File**: `AGENTS.md`, `README.md`, `context/deployment/deploy-plan.md`

**Intent**: Remove references to the deleted `/dashboard` route.

**Contract**: `AGENTS.md` "Protected page example" names `src/pages/index.astro`. The `README.md` auth routes table row becomes `/` ("Ride planner (redirects to `/auth/signin` if unauthenticated)"), and the sentence about `PROTECTED_ROUTES` notes that `"/"` matches the root path only and other entries match as prefixes. The `deploy-plan.md` smoke-check line expects that `/` redirects to `/auth/signin` when signed out, instead of "homepage renders; `/dashboard` redirects".

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- No starter welcome or top bar remains: ``rg "Welcome|Topbar|10x Astro Starter" src`` returns no matches
- No route or file references to the removed page remain: `rg "dashboard\.astro|[^m]/dashboard" src README.md AGENTS.md context/deployment/deploy-plan.md` returns no matches

#### Manual Verification:

- Signed out, `/` redirects to sign-in; signed in, `/` shows the planner (quick re-check after the deletions)
- Sign-in, sign-up and sign-out flows still work end to end
- The Supabase-dashboard wording in README and the deploy plan is untouched

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding.

---

## Testing Strategy

### Unit Tests:

- None added. The repository has no test runner (parked in the roadmap) and the change has no logic beyond one path-matching rule.

### Integration Tests:

- None added. `npm run lint`, `npm run build` and the greps are the automated gates.

### Manual Testing Steps:

1. Signed out: open `/` and confirm the redirect to `/auth/signin`; open `/dashboard` and confirm a 404.
2. Sign in and confirm the landing on the planner at `/`.
3. Run a search and use one saved route at 375 px and 1280 px.
4. Sign out and confirm the landing on the sign-in page.
5. Open `/auth/signup` signed out and confirm it loads.

## Performance Considerations

None. The change removes a page and adds no runtime work; the middleware gains one string comparison.

## Migration Notes

None for data. `/dashboard` bookmarks stop working by choice. Supabase auth redirect URLs are origin-level (`deploy-plan.md:95`) and do not name `/dashboard`.

## References

- Roadmap item S-02: `context/foundation/roadmap.md`
- PRD access control: `context/foundation/prd.md`
- Prior layout change: `context/archive/2026-12-01-planner-product-layout/plan.md`
- Planner page today: `src/pages/dashboard.astro:6-18`
- Route protection: `src/middleware.ts:4,16-21`
- Auth redirects: `src/pages/api/auth/signin.ts:19`, `src/pages/api/auth/signout.ts:9`
- App bar wordmark: `src/components/AppBar.astro:15`
- Starter welcome: `src/components/Welcome.astro`, `src/components/Topbar.astro`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Planner becomes the home page

#### Automated

- [x] 1.1 Linting passes: `npm run lint` — db37fcd
- [x] 1.2 Production build passes: `npm run build` — db37fcd
- [x] 1.3 The old planner page is gone: `Test-Path src/pages/dashboard.astro` returns `False` — db37fcd

#### Manual

- [x] 1.4 Signed in, opening `/` shows the "Velo Window" app bar and the planner; the tab title reads "Ride planner"; the wordmark link goes to `/` — db37fcd
- [x] 1.5 Signed out, opening `/` redirects to `/auth/signin`; `/auth/signin`, `/auth/signup` and `/auth/confirm-email` still load without a redirect loop — db37fcd
- [x] 1.6 Signing in from `/auth/signin` lands on the planner at `/`; "Sign out" ends on the sign-in page — db37fcd
- [x] 1.7 `/dashboard` returns a 404 both signed in and signed out — db37fcd
- [x] 1.8 Planner regression check at 375 px and 1280 px: place a start and a turnaround, run a search, read the results; saved routes still load, save, edit and delete — db37fcd

### Phase 2: Remove the starter welcome and fix references

#### Automated

- [x] 2.1 Linting passes: `npm run lint` — 1a65106
- [x] 2.2 Production build passes: `npm run build` — 1a65106
- [x] 2.3 No starter welcome or top bar remains: ``rg "Welcome|Topbar|10x Astro Starter" src`` returns no matches — 1a65106
- [x] 2.4 No route or file references to the removed page remain: `rg "dashboard\.astro|[^m]/dashboard" src README.md AGENTS.md context/deployment/deploy-plan.md` returns no matches — 1a65106

#### Manual

- [x] 2.5 Signed out, `/` redirects to sign-in; signed in, `/` shows the planner (quick re-check after the deletions) — 1a65106
- [x] 2.6 Sign-in, sign-up and sign-out flows still work end to end — 1a65106
- [x] 2.7 The Supabase-dashboard wording in README and the deploy plan is untouched — 1a65106
