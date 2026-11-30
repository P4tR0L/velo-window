# Map Route — Start and Turnaround Implementation Plan

## Overview

Replace the ride search's "typed place or device location" input with a Leaflet map where the rider places a **start** and a **turnaround** point. Weather still comes from the start point. The AI now assesses the out-and-back route (outbound bearing and one-way distance, never coordinates) and returns a `go | caution | no-go` verdict per window, which the server can only ever lower, never raise, using a deterministic headwind rule.

## Current State Analysis

- One weather anchor: `searchRideWindows` resolves a single lat/lon, from a geocoded place or raw `coords`, and the label is fixed to "Your current location" for coords (`src/lib/services/ride-window-search.ts:97-110`).
- The request contract is `location: place | coords` (`src/lib/schemas/ride-search-request.ts:8-18`). The hook builds it, using `navigator.geolocation` when the place box is empty (`src/components/hooks/useRideWindowSearch.ts:61-109`).
- The AI is deliberately location-blind: the system prompt forbids naming places or guessing location (`src/lib/recommendation/prompt.ts:10-24`), and `buildRecommendationPrompt` accepts only windows and criteria (`prompt.ts:55`). S-02 deferred route geometry to this slice.
- The AI contract is `summary / routeAdvice / styleTips` with strict JSON schema and all-or-nothing zod parsing (`src/lib/recommendation/output-schema.ts:17-92`). There is no verdict.
- Matched windows already satisfy the rider's sustained-wind limit and exclude hazards (`match-windows.ts`), so a verdict cap needs a threshold below the limit to be meaningful.
- No map code or dependency exists. No CSP or security headers exist, so third-party tiles are not blocked. Islands use `client:load` only (`src/pages/dashboard.astro:16`).
- No test runner: verification is `scripts/check-*.ts` (node `--experimental-strip-types`) plus lint and build in CI (`.github/workflows/ci.yml`). `main` auto-deploys.

## Desired End State

A signed-in rider opens the ride planner and sees a map. They tap a start point and a turnaround point (or use "Use my location" to centre the map first), see the straight line, one-way distance and outbound heading, choose their criteria and search. Each matched window shows an AI assessment of that route: a verdict badge, summary, route advice and style tips, with a short note when the server lowered the verdict because of headwind. Route points exist only in memory and in the request body; they are never stored, logged, returned, or sent to the AI.

Verify by running the check scripts, lint and build, then the manual walkthrough in Phase 3.

### Key Discoveries:

- Wind direction is "from" degrees (`src/types.ts` `HourlySample.windDirectionDeg`), so headwind on a leg heading `B` is `speed × cos(windFrom − B)`; the return leg is the exact mirror, so the worst leg is `speed × |cos(windFrom − B)|`.
- `RECOMMENDATION_JSON_SCHEMA` is walked by an existing check that asserts every object is closed and counts objects (`scripts/check-recommendations.ts:380-409`). Adding a required enum field keeps that valid.
- `scripts/check-recommendations.ts:20-38` builds `RideSearchRequest` fixtures with `kind: "place"/"coords"`; these must change with the schema.
- Leaflet touches `window` at import time, so it must never be statically imported by a module the island pulls in during SSR on workerd.

## What We're NOT Doing

- GPX import, road-network routing, turn-by-turn, or any path other than the straight line between two points.
- Saving routes or any persistence of route points (S-04/S-05); no `localStorage` or `sessionStorage`.
- Place-name search or geocoding; `geocodePlace` and the `place` request kind are removed.
- Weather sampled along the route; one forecast at the start point only.
- Routes longer than 100 km or shorter than 1 km one-way.
- A keyed tile provider, vector tiles, or a CSP.
- A test runner or UI tests.
- Changing the existing hazard rules or the matcher.

## Implementation Approach

Build the pure route math and verdict cap first (no behaviour change, fully checkable offline). Then switch the server contract and AI together. Then build the map UI and results. Phases 2 and 3 change a contract the UI depends on and `main` auto-deploys, so they must reach `main` in one push or PR (separate commits and verification steps are fine). The route geometry module stays dependency-free (type imports only, `.ts` extensions) so both the zod schema and the check scripts can import it, matching `src/types.ts` and `src/lib/ride-criteria.ts`.

## Critical Implementation Details

- **Leaflet and SSR**: do not statically import `leaflet` or its CSS from `RoutePicker.tsx` or anything `RideSearch` imports. Load both with dynamic `import()` inside an effect after mount, so workerd never evaluates them. Use `L.divIcon` markers to avoid Leaflet's default marker image assets, which break under bundlers.
- **Verdict ordering**: the final verdict is the worse of the AI's verdict and the server cap (`go < caution < no-go`). The cap is computed from the matched slots only; AI output can never improve it.
- **Unknown wind direction**: a slot with `windDirectionDeg === null` is treated as a full headwind (`|cos| = 1`) when computing the cap, the conservative choice.

## Phase 1: Route geometry and verdict guard core

### Overview

Pure, dependency-free functions and a check script. No UI or API behaviour changes.

### Changes Required:

#### 1. Route geometry

**File**: `src/lib/route/geometry.ts` (new)

**Intent**: Compute what the rest of the slice needs from two points: great-circle distance, initial bearing, and the one-way distance bounds. Keep it free of runtime imports so the schema and scripts can use it.

**Contract**: Exports `RoutePoint { latitude; longitude }`, `MIN_LEG_KM = 1`, `MAX_LEG_KM = 100`, `distanceKm(a, b)` (haversine), `initialBearingDeg(a, b)` normalised to `[0, 360)`, and `isLegLengthAllowed(km)` (inclusive of both bounds). Distance is rounded only for display by callers, never inside the function.

#### 2. Verdict guard

**File**: `src/lib/route/verdict-guard.ts` (new)

**Intent**: Turn the agreed rule into one testable function so the guardrail is deterministic rather than prompt-dependent.

**Contract**: Imports `Verdict` (defined in `src/types.ts`, change 3) and exports `headwindKmh(speedKmh, windFromDeg | null, travelBearingDeg)` returning `speed × |cos(windFrom − bearing)|` (full `speed` when the direction is `null`), `CAUTION_HEADWIND_SHARE = 0.75`, `verdictCap(slots, outboundBearingDeg, maxWindKmh)` returning `"no-go"` if any slot's gust headwind is strictly greater than `maxWindKmh`, else `"caution"` if any slot's sustained headwind is at least `0.75 × maxWindKmh`, else `"go"`, and `worseVerdict(a, b)`. It consumes `WindowSlot` from `src/types.ts` via `import type`.

#### 3. Shared types

**File**: `src/types.ts`

**Intent**: Add the `Verdict` type next to the other shared entities so UI and services share one definition (the guard module re-exports or imports it; define it in one place only).

**Contract**: `export type Verdict = "go" | "caution" | "no-go"` in `src/types.ts`, the single definition; `verdict-guard.ts` imports it as a type.

#### 4. Check script and CI

**Files**: `scripts/check-route.ts` (new), `package.json`, `.github/workflows/ci.yml`

**Intent**: Named cases in the same style as `scripts/check-recommendations.ts` (node:assert, exit non-zero on first failure), run in CI.

**Contract**: `package.json` gets `"check:route": "node --experimental-strip-types scripts/check-route.ts"`; CI runs `npm run check:route` after `check:recommendations`. Cases cover: due-north/east/south/west bearings and antimeridian/wrap normalisation; a known city-pair distance within tolerance; identical points give distance 0; `isLegLengthAllowed` at 0.99/1/100/100.01 km; headwind for head-on, tail-on, crosswind (≈0) and `null` direction; cap boundaries at 74.9% vs 75% of the limit and gust headwind equal to vs just above the limit; unknown direction forces at least `caution` when speed ≥ 75% of the limit; `worseVerdict` ordering.

### Success Criteria:

#### Automated Verification:

- Route checks pass: `npm run check:route`
- Existing checks still pass: `npm run check:windows` and `npm run check:recommendations`
- Linting passes: `npm run lint`

#### Manual Verification:

- Bearing and distance for two real point pairs agree with an independent calculator (within 1° and 0.5%)

**Implementation Note**: After this phase's automated checks pass, pause for manual confirmation before Phase 2.

---

## Phase 2: Route-aware API and AI contract

### Overview

Switch the request to a route, wire distance and bearing through the service, make the AI route-aware with a required verdict, and apply the server cap. Remove place geocoding. This phase breaks the current UI until Phase 3, so do not push it to `main` alone.

### Changes Required:

#### 1. Request schema

**File**: `src/lib/schemas/ride-search-request.ts`

**Intent**: Replace `location` with `route` and reject routes outside the one-way bounds server-side.

**Contract**: `route: { start: { latitude, longitude }, turnaround: { latitude, longitude } }` with the existing latitude/longitude ranges; a `.refine` using `distanceKm` and `isLegLengthAllowed` fails with a plain message on `route`. `kind`, `place` and `coords` are removed.

#### 2. Search service

**File**: `src/lib/services/ride-window-search.ts`

**Intent**: Use the start point for the forecast, compute the route summary once, and post-process verdicts.

**Contract**: Remove `geocodePlace` use, `DEVICE_LOCATION_LABEL` and the place branch. Forecast uses `route.start`. The response `location.label` becomes a derived string such as `Out-and-back, 12.4 km each way, heading NE` (distance to one decimal, outbound compass point via `compassPoint`); `location.timezone` is unchanged. `recommendForWindows` receives the route summary (`distanceKm`, `outboundBearingDeg`) and, after parsing, sets each window's `verdict = worseVerdict(ai.verdict, verdictCap(window.slots, bearing, criteria.maxWindKmh))` and `verdictAdjusted = (final !== ai.verdict)`. Coordinates are never put in the label, the response, logs, or the prompt.

#### 3. Prompt

**File**: `src/lib/recommendation/prompt.ts`

**Intent**: Give the model the route geometry as derived facts and define the verdict, without exposing location.

**Contract**: `buildRecommendationPrompt({ windows, criteria, route })` where `route = { distanceKm, outboundBearingDeg }`. The user message adds one line with the one-way distance and the outbound/return headings (degrees and compass point), and each slot line adds the precomputed outbound-leg headwind/tailwind/crosswind in km/h so the model does not do trigonometry. The system prompt keeps "never name places, roads or location", drops the "cannot know the route" wording in favour of "the route is a straight out-and-back between two points; do not invent roads", and defines the verdict (`go` comfortable; `caution` notable headwind or gusts on a leg; `no-go` not advisable) and the output shape with `verdict`.

#### 4. AI output contract

**File**: `src/lib/recommendation/output-schema.ts`, `src/types.ts`

**Intent**: Require a verdict from the model and carry it, plus the adjusted flag, to the client.

**Contract**: JSON schema and zod entry gain required `verdict` (`enum: go | caution | no-go`); strictness and all-or-nothing parsing are unchanged. `WindowRecommendation` gains `verdict: Verdict` and `verdictAdjusted: boolean`; `parseRecommendations` returns `verdictAdjusted: false` (the service sets the final values). `ApiErrorCode` loses `PLACE_NOT_FOUND`; `SearchErrorCode` loses `LOCATION_DENIED`.

#### 5. Remove geocoding

**Files**: `src/lib/weather/open-meteo.ts`, `src/lib/weather/weather-service-error.ts`, `src/pages/api/ride-windows/search.ts`

**Intent**: Delete code made unreachable by the new input.

**Contract**: Remove `geocodePlace` and its types, the `PLACE_NOT_FOUND` code and its 404 branch in the route handler; `WEATHER_UNAVAILABLE` handling and `prerender = false` stay as is.

#### 6. Update checks

**Files**: `scripts/check-recommendations.ts`, `scripts/check-route.ts`

**Intent**: Keep existing guarantees under the new contract and cover the new rules.

**Contract**: Replace the `place`/`coords` fixtures with a route fixture whose coordinates and place names must not appear in the prompt (the existing no-coordinates regex and fixture-text checks stay). Add cases: prompt contains the distance, heading and per-slot headwind facts; parser requires `verdict` and rejects unknown values; the JSON schema still has two closed objects with `verdict` required; request schema accepts a 1 km and 100 km route and rejects 0.99 km, 100.01 km and identical points; the service-level cap application is covered through `verdictCap` plus `worseVerdict` cases for AI `go` capped to `caution`/`no-go`, AI `no-go` never improved, and `verdictAdjusted` semantics (extract the verdict combination into a small pure helper in `verdict-guard.ts` so it can be checked offline).

### Success Criteria:

#### Automated Verification:

- Route and schema checks pass: `npm run check:route`
- Recommendation checks pass with the new fixtures: `npm run check:recommendations`
- Window matching checks still pass: `npm run check:windows`
- Linting passes: `npm run lint`
- Production build succeeds: `npm run build`

#### Manual Verification:

- A signed-in `fetch` to `/api/ride-windows/search` with a valid route returns windows whose recommendations carry a verdict, and the label shows distance and heading with no coordinates
- Routes of 0.5 km and 150 km return `400 INVALID_REQUEST`

**Implementation Note**: After this phase's automated checks pass, pause for manual confirmation before Phase 3. Do not push Phase 2 to `main` without Phase 3.

---

## Phase 3: Map picker UI and results

### Overview

Add the Leaflet route picker, rewire the hook and form, remove the place box and submit-time geolocation, and show the verdict in results.

### Changes Required:

#### 1. Dependency

**File**: `package.json`

**Intent**: Add the map library.

**Contract**: `leaflet@^1.9` as a dependency and `@types/leaflet` as a dev dependency.

#### 2. Route picker

**File**: `src/components/ride-search/RoutePicker.tsx` (new)

**Intent**: A mobile-first map where the first tap sets the start, the second sets the turnaround, markers are draggable, and further taps are ignored; a "Clear route" button resets; a "Use my location" button centres the map.

**Contract**: Props `{ value: { start: RoutePoint | null; turnaround: RoutePoint | null }; onChange(value) }` plus an optional error string. Loads `leaflet` and its CSS with dynamic `import()` after mount and removes the map on unmount (see Critical Implementation Details). OpenStreetMap raster tiles from `https://tile.openstreetmap.org/{z}/{x}/{y}.png` with the required "© OpenStreetMap contributors" attribution. Default view over Poland at a country zoom, no automatic geolocation request on load. A dashed straight line joins the points; below the map it shows one-way distance and outbound heading (via `distanceKm`, `initialBearingDeg`, `compassPoint`). Geolocation uses `getCurrentPosition` with the existing timing constants and, on denial or timeout, shows an inline message and leaves the map usable. The map container has a fixed mobile-friendly height, uses `cn()` for classes, and markers carry accessible labels ("Start", "Turnaround").

#### 3. Form

**File**: `src/components/ride-search/RideSearchForm.tsx`

**Intent**: Replace the place input with the picker and validate the route before submitting.

**Contract**: Holds `route` state; on submit, errors "Place a start and a turnaround point on the map." when either is missing and a distance message when the one-way distance is outside `[MIN_LEG_KM, MAX_LEG_KM]` (shown inline like the existing `rangeError`, no request sent). `onSearch({ criteria, route })`. Existing criteria controls are unchanged.

#### 4. Hook and shell

**Files**: `src/components/hooks/useRideWindowSearch.ts`, `src/components/ride-search/RideSearch.tsx`

**Intent**: Send the route and drop the locating flow.

**Contract**: `RideSearchInput` becomes `{ criteria; route }`; the POST body is `{ ...criteria, route }`. Remove `getDevicePosition`, the `locating` state and its busy label, `LOCATION_DENIED` and `PLACE_NOT_FOUND` messages and codes. Out-of-date comment about in-memory coordinates is updated to refer to the route.

#### 5. Results

**File**: `src/components/ride-search/RideSearchResults.tsx`

**Intent**: Show the verdict prominently and explain a server-lowered verdict.

**Contract**: The recommendation block shows a verdict badge whose text is "Go", "Caution" or "No-go" (colour is secondary to the text), and when `verdictAdjusted` a short line: "Verdict lowered because of headwind on one leg." The existing summary, route advice, tips and unavailable/invalid-output notes are unchanged. No-go windows stay in the list.

#### 6. Copy

**File**: `src/pages/dashboard.astro`

**Intent**: Update the intro line so it mentions the route.

**Contract**: One sentence of copy only.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- All checks pass: `npm run check:route`, `npm run check:windows`, `npm run check:recommendations`
- Production build succeeds: `npm run build`
- No leftover place or geocoding code: `rg "geocodePlace|PLACE_NOT_FOUND|LOCATION_DENIED|kind: \"place\"" src scripts` returns nothing

#### Manual Verification:

- On a 390 px wide viewport the map renders with OpenStreetMap attribution; a hard refresh of `/dashboard` shows no SSR error and no console errors
- Tapping sets start then turnaround; dragging a marker updates the line, distance and heading; extra taps do nothing; "Clear route" resets
- Submitting with no points, with points under 1 km, and with points over 100 km shows the right inline message and sends no request
- "Use my location": allowing centres the map; denying shows the inline message and the map still works
- A search with a valid route shows windows with a verdict badge, summary, route advice and tips; a window the cap lowered shows the "lowered because of headwind" line
- The only third-party requests are OpenStreetMap tiles, the weather API and the AI service; no coordinates appear in the response, the page text, or any log output
- Unauthenticated visitors are still redirected away from `/dashboard`

**Implementation Note**: After this phase's automated checks pass, pause for manual confirmation. Phases 2 and 3 go to `main` together.

---

## Testing Strategy

### Unit Tests:

- No runner: named `node:assert` cases in `scripts/check-route.ts` and `scripts/check-recommendations.ts`, run by CI.
- Edge cases: bearing wrap and cardinal directions; exact distance bounds (0.99, 1, 100, 100.01 km) and identical points; cap boundaries at 74.9%/75% of the limit and gust headwind equal to versus above the limit; unknown wind direction; AI verdict never improved by the server; prompt contains route facts but no coordinates or place names.

### Integration Tests:

- None automated; the Phase 2 authenticated `fetch` and the Phase 3 walkthrough cover end to end.

### Manual Testing Steps:

1. Sign in, open `/dashboard` on a phone-width viewport, place two points about 10 km apart and search.
2. Repeat with points under 1 km and over 100 km, and with only one point.
3. Try "Use my location" with permission allowed and denied.
4. Pick the lowest wind limit on a breezy day to see a capped verdict.

## Performance Considerations

The search drops the geocode call, so it makes one fewer subrequest and keeps the same 8 s search and 9 s total budgets. Leaflet loads on the client after mount, so it adds no server work. The prompt grows by one route line and one headwind fragment per slot, negligible against the AI timeout.

## Migration Notes

No stored data. The request contract changes (`location` replaced by `route`); the only client is the dashboard island, changed in the same PR, so no compatibility layer is kept. Existing S-01/S-02 archive docs are left as they are.

## References

- Roadmap item S-03: `context/foundation/roadmap.md`
- PRD: `context/foundation/prd.md` (US-01, FR-001, FR-002, FR-003, NFR: location privacy, Guardrails)
- Prior plans: `context/archive/2026-11-17-ride-window-search/plan.md`, `context/archive/2026-11-19-ai-ride-recommendation/plan.md`
- Pattern to follow for checks: `scripts/check-recommendations.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Route geometry and verdict guard core

#### Automated

- [x] 1.1 Route checks pass: `npm run check:route` — daaad03
- [x] 1.2 Existing checks still pass: `npm run check:windows` and `npm run check:recommendations` — daaad03
- [x] 1.3 Linting passes: `npm run lint` — daaad03

#### Manual

- [x] 1.4 Bearing and distance for two real point pairs agree with an independent calculator (within 1° and 0.5%) — daaad03

### Phase 2: Route-aware API and AI contract

#### Automated

- [x] 2.1 Route and schema checks pass: `npm run check:route` — 6d50454
- [x] 2.2 Recommendation checks pass with the new fixtures: `npm run check:recommendations` — 6d50454
- [x] 2.3 Window matching checks still pass: `npm run check:windows` — 6d50454
- [x] 2.4 Linting passes: `npm run lint` — 6d50454
- [x] 2.5 Production build succeeds: `npm run build` — 6d50454

#### Manual

- [x] 2.6 A signed-in `fetch` to `/api/ride-windows/search` with a valid route returns windows whose recommendations carry a verdict, and the label shows distance and heading with no coordinates — 6d50454
- [x] 2.7 Routes of 0.5 km and 150 km return `400 INVALID_REQUEST` — 6d50454

### Phase 3: Map picker UI and results

#### Automated

- [x] 3.1 Linting passes: `npm run lint` — f09ca32
- [x] 3.2 All checks pass: `npm run check:route`, `npm run check:windows`, `npm run check:recommendations` — f09ca32
- [x] 3.3 Production build succeeds: `npm run build` — f09ca32
- [x] 3.4 No leftover place or geocoding code: `rg "geocodePlace|PLACE_NOT_FOUND|LOCATION_DENIED|kind: \"place\"" src scripts` returns nothing — f09ca32

#### Manual

- [x] 3.5 On a 390 px wide viewport the map renders with OpenStreetMap attribution; a hard refresh of `/dashboard` shows no SSR error and no console errors — f09ca32
- [x] 3.6 Tapping sets start then turnaround; dragging a marker updates the line, distance and heading; extra taps do nothing; "Clear route" resets — f09ca32
- [x] 3.7 Submitting with no points, with points under 1 km, and with points over 100 km shows the right inline message and sends no request — f09ca32
- [x] 3.8 "Use my location": allowing centres the map; denying shows the inline message and the map still works — f09ca32
- [x] 3.9 A search with a valid route shows windows with a verdict badge, summary, route advice and tips; a window the cap lowered shows the "lowered because of headwind" line — f09ca32
- [x] 3.10 The only third-party requests are OpenStreetMap tiles, the weather API and the AI service; no coordinates appear in the response, the page text, or any log output — f09ca32
- [x] 3.11 Unauthenticated visitors are still redirected away from `/dashboard` — f09ca32
