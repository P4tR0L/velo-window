# Map Route — Start and Turnaround — Plan Brief

> Full plan: `context/changes/map-route-start-turnaround/plan.md`

## What & Why

Riders define an out-and-back route by tapping a start and a turnaround point on a map, instead of typing a place or relying on device location. Weather comes from the start point, and the AI assesses that route (wind direction relative to the heading) with a go / caution / no-go verdict. This is roadmap item S-03 and what PRD v2 (US-01, FR-001–FR-003) asks for; it gives the later saved-routes slices a durable geometry to store.

## Starting Point

The ride search uses one lat/lon from a typed place or device geolocation (`src/lib/services/ride-window-search.ts:97-110`). The AI prompt is deliberately location-free and returns only summary, route advice and style tips, with no verdict. No map code or dependency exists.

## Desired End State

On the ride planner the rider taps two points on a mobile-friendly map, sees distance and heading, searches, and gets matched windows. Each window shows a Go / Caution / No-go badge with route-aware advice, plus a note when the server lowered the verdict because of headwind. Route points are never stored, logged, returned, or sent to the AI.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Start input | Map taps plus a "Use my location" button that only centres the map; place box and geocoding removed | Keeps the geolocation shortcut while dropping the geocode call and extra UI | Plan |
| Map library | Leaflet with OpenStreetMap raster tiles, loaded client-side only | Small, no API key, no WebGL, no CSP or secrets changes | Plan |
| AI geometry | Outbound bearing and one-way distance only, no coordinates | Everything wind-relative advice needs, and the "AI never sees location" guardrail holds | Plan |
| Verdict | Required `go / caution / no-go` per window; AI proposes, server may only lower it | Meets FR-003 while keeping the guardrail deterministic | Plan |
| Verdict cap | Headwind component of at least 75% of the max wind gives at most "caution"; gust headwind above the limit gives "no-go" | Matched windows already meet the sustained limit, so the cap needs a lower threshold to matter | Plan |
| Unknown wind direction | Treated as full headwind in the cap | Conservative; avoids a "go" when direction is missing | Plan |
| Distance bounds | 1–100 km one-way, enforced in the UI and the server schema | Stable bearing and one forecast point stays representative | Plan |
| Verification | New `check:route` script plus updated recommendation checks, in CI | No test runner exists; matches the S-01/S-02 pattern | Plan |

## Scope

**In scope:** map picker, route request contract, route-aware prompt, verdict and server cap, results UI, removal of place/geocoding, check scripts.

**Out of scope:** GPX, road routing, saving routes, place search, weather along the route, keyed tiles, CSP, test runner.

## Architecture / Approach

Pure route math and the verdict cap come first, as dependency-free modules that both the zod schema and the check scripts import. The request then carries `route: { start, turnaround }`. The service forecasts at the start, derives distance and bearing, passes them to the prompt, and combines the AI verdict with the cap. In the browser, `RoutePicker` loads Leaflet dynamically after mount so workerd SSR never touches it.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Route geometry and verdict guard core | Tested distance, bearing, headwind and cap math; `check:route` in CI | Math or boundary mistakes; mitigated by named boundary cases |
| 2. Route-aware API and AI contract | `route` schema with bounds, service wiring, prompt, required verdict, server cap, geocoding removed | The UI breaks until Phase 3; mitigated by landing 2 and 3 together |
| 3. Map picker UI and results | Leaflet `RoutePicker`, hook/form rewiring, verdict display | Leaflet SSR crash and mobile touch behaviour; mitigated by dynamic import and a phone-width walkthrough |

**Prerequisites:** Phase 1 has none. All phases need the existing OpenRouter and Supabase env for build and manual runs. `main` auto-deploys, so Phases 2 and 3 must ship in one push or PR.
**Estimated effort:** ~3 sessions across 3 phases.

## Open Risks & Assumptions

- The 75% cap threshold and the gust rule are starting values; tune them after real rides.
- OpenStreetMap's tile policy suits MVP traffic only; a keyed provider is the upgrade path.
- One forecast at the start point is assumed representative within 100 km; terrain effects are not modelled.
- Unknown wind direction is treated as worst case (assumption, not asked).
- No-go windows still appear in the list with a No-go badge.

## Success Criteria (Summary)

- A rider can place start and turnaround on a phone, search, and see windows with route-aware advice and a verdict.
- The verdict can never be better than the server rule allows; routes outside 1–100 km are refused before any request.
- Route points are used only for the weather lookup (rounded start) and the server's own distance and bearing math; the AI sees only bearing and distance, and nothing is stored or logged.
