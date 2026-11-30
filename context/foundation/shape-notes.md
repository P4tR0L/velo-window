---
project: "Velo Window"
context_type: greenfield
product_type: web-app
target_scale:
  users: medium
  qps: low
  data_volume: small
timeline_budget:
  mvp_weeks: 3
  hard_deadline: 2026-07-05
  after_hours_only: true
created: 2026-06-04
updated: 2026-11-30
checkpoint:
  current_phase: 8
  phases_completed: [1, 2, 3, 4, 5, 6, 7]
  gray_areas_resolved:
    - topic: "pain category"
      decision: "decision paralysis — too many weather variables to manually weigh"
    - topic: "insight"
      decision: "personal thresholds not served by weather apps; no tool combines weather-window + intended route + AI advice; motivation lost while scrolling forecasts"
    - topic: "persona scope"
      decision: "primarily yourself — single user solving own cycling problem"
    - topic: "auth strategy"
      decision: "login with email+password or OAuth; flat user model, no roles"
    - topic: "MVP timeline"
      decision: "3 weeks after-hours; map start+turnaround route + weather windows + AI assessment + route CRUD"
    - topic: "business logic core"
      decision: "weather-window matching for a map-defined out-and-back route + AI wind-aware assessment; matching is the domain rule, AI is secondary layer; CRUD entity is the saved route"
    - topic: "NFR targets"
      decision: "response <10s; forecast freshness <3h; privacy; mobile-friendly; high availability"
    - topic: "product type"
      decision: "web-app"
    - topic: "target scale"
      decision: "medium (dozens to a hundred); at 100x scale API rate-limiting becomes critical"
    - topic: "timeline"
      decision: "hard deadline 2026-07-05; after-hours only; 3 weeks effort"
    - topic: "non-goals"
      decision: "no sharing, no gpx import (map points only), no road-level turn-by-turn, no Strava, no own weather model, no realtime tracking, no offline, no multi-sport"
    - topic: "route input for MVP"
      decision: "option 1 — map start + turnaround only; no GPX; durable CRUD is saved routes, not weather snapshots"
  frs_drafted: 8
  quality_check_status: accepted
---

## Vision & Problem Statement

A recreational cyclist wants to ride but faces decision paralysis: too many weather variables (wind speed, temperature, time-of-day) to manually weigh across hourly forecasts. By the time they've scrolled through weather apps and decided, the motivation is gone or the window has passed.

Existing weather apps don't filter by personal cycling thresholds (wind tolerance, minimum temperature, available time slots), and no tool combines weather-window discovery with a rider's intended route and AI-driven go/style advice in a single flow. The insight: the cyclist's personal comfort envelope plus a concrete out-and-back route (start and turnaround on a map) is the missing input — once you have both, finding "go now" moments becomes a lookup against that route's wind exposure, not a research project.

## User & Persona

### Primary persona

**You** — a recreational cyclist who rides regularly but is discouraged by the effort of finding rideable weather windows. You have specific comfort thresholds (max wind speed, min temperature), limited time slots on specific days of the week, and usual out-and-back rides you want to reuse. You want the app to surface "go now" moments with wind-aware advice for your route instead of making you hunt through hourly forecasts.

## Access Control

Login with email + password or OAuth (e.g., Google). Flat user model — every authenticated user sees the same capabilities. No admin role, no role separation. Unauthenticated users cannot access the app beyond the login/sign-up screen.

## Success Criteria

### Primary

- The app finds a valid weather window matching user-defined criteria (day, time slot, min temp, max wind) for a map-defined start → turnaround route AND delivers an AI assessment (go / caution / no-go plus riding-style tips) that the user accepts. Target: 75% acceptance rate of proposed windows/assessments.

### Secondary

- User returns and uses a saved route again the following week (repeat engagement as a proxy for value delivered).

### Guardrails

- Weather data must be accurate and fresh — a stale forecast leading to a bad recommendation is a safety failure.
- AI must never recommend riding during dangerous conditions (storm, extreme wind beyond user threshold, extreme heat). If no safe window exists, say so explicitly rather than forcing a recommendation.

## Functional Requirements

### Ride Planning

- FR-001: User can set ride criteria (day of week, time window, min temperature, max wind speed) and define an out-and-back route by placing start and turnaround points on a map. Priority: must-have
  > Socrates: Counter-argument considered: "Map picking adds UI complexity vs optional start only." Resolution: kept; a durable start→turnaround route is what makes weather advice and CRUD valuable beyond a one-off forecast dump.
- FR-002: User can find weather windows matching their criteria via weather API lookup (location derived from the route's start point). Priority: must-have
  > Socrates: Counter-argument considered: "Weather API is unreliable or rate-limited — the app becomes useless when the API is down." Resolution: kept; app must show clear error states when API is unavailable. Added as guardrail concern.
- FR-003: User can receive an AI-generated assessment of their map-defined route against each matched weather window (wind direction relative to the route, go/caution/no-go framing) with riding-style tips. Priority: must-have
  > Socrates: Counter-argument considered: "AI hallucinates roads or gives dangerous style advice." Resolution: kept; AI evaluates the user-supplied start→turnaround geometry and must stay bounded by the weather data; guardrail forbids recommendations in dangerous conditions. MVP does not invent a road-level path.

### Route Management

- FR-004: User can save a named route (start point, turnaround point, optional preferred criteria and notes) for reuse. Priority: must-have
  > Socrates: Counter-argument considered: "Saved weather snapshots go stale instantly." Resolution: kept; the durable entity is the route geometry and preferences — weather is re-checked on demand, not stored as the product of record.
- FR-005: User can browse saved routes and select one when planning a ride. Priority: must-have
  > Socrates: Counter-argument considered: "A list of past forecast dumps is noise." Resolution: kept; the list is routes the rider intends to reuse, not expired weather snapshots.
- FR-006: User can edit a saved route's name, map points, preferred criteria, or notes. Priority: must-have
  > Socrates: Counter-argument considered: "Edit adds UI complexity rarely used — scope creep for MVP." Resolution: kept; riders tweak usual loops without deleting and recreating.
- FR-007: User can delete a saved route. Priority: must-have
  > Socrates: No counter-argument; stands as written.

### Authentication

- FR-008: User can create an account and log in via email+password or OAuth. Priority: must-have
  > Socrates: No counter-argument; stands as written.

## User Stories

### US-01: User finds a rideable weather window for a map-defined route

- **Given** a logged-in user with ride criteria set (day, time window, min temp, max wind) and a route defined by start and turnaround points on a map
- **When** they request a weather window search
- **Then** they see matching time slots with an AI assessment of that route against the window's conditions (including wind direction) and riding-style tips for each

#### Acceptance Criteria

- At least one matching window is shown if weather data contains a slot meeting all criteria
- If no window matches, a clear message explains why (e.g., "wind exceeds 25 km/h in all slots on Thursday")
- Each matched window includes an AI assessment of the user-defined route relative to wind and other conditions, plus riding-style tips
- Assessment is grounded in the start → turnaround geometry the user set (not a free-invented route)

### US-02: User manages saved routes

- **Given** a logged-in user who has defined a route (start + turnaround, name, optional notes/criteria)
- **When** they save, browse, edit, or delete routes
- **Then** they can reuse those routes for later weather checks without re-picking map points each time

#### Acceptance Criteria

- User can save a named route with start and turnaround points
- User can browse their saved routes and pick one for a new weather-window search
- User can edit a saved route's name, points, notes, or preferred criteria
- User can delete a saved route

## Business Logic

The app matches a cyclist's personal comfort envelope (wind + temperature thresholds, time availability) against hourly weather forecasts for a user-defined out-and-back route (start and turnaround on a map), then assesses whether that route is sensible for each matched window given wind direction and other conditions.

Inputs the rule consumes (user-facing):

- Max acceptable wind speed (selected from predefined ranges)
- Min acceptable temperature (selected from predefined ranges)
- Day of week and time window (e.g., Thursday 15:00–17:00)
- Start point and turnaround point on a map (out-and-back)

Output: a ranked set of rideable time windows within the user's criteria, each paired with an AI assessment of the defined route under that window's conditions (wind direction relative to the route bearing, temperature, precipitation probability) and riding-style tips.

The user encounters this in the product flow as: define or pick a saved route → set criteria → receive matched windows with route assessments → optionally save or update the route for next time.

## Non-Functional Requirements

- Weather window search + AI assessment delivered within 10 seconds of request.
- Weather data displayed to the user is no older than 3 hours at time of display.
- User location and route-point data are not shared with third parties beyond what is strictly needed for weather lookup and AI assessment. Route points are retained only when the user explicitly saves a route; otherwise they are session-scoped.
- The product is fully usable on mobile devices — the primary use case is checking before heading out on a phone.
- The app is accessible during typical ride-planning hours (mornings, evenings, weekends) with no scheduled downtime during those periods.

## Non-Goals

- **No route sharing between users** — social features are out of MVP scope; the app serves individual planning only.
- **No .gpx import** — route import from external formats is a post-MVP feature; MVP routes are defined by map start + turnaround points only.
- **No road-level turn-by-turn routing** — MVP uses the user-placed points and the bearing between them for wind-aware assessment; it does not compute a full road network path.
- **No Strava/sport platform integrations** — no sync with external fitness ecosystems for MVP.
- **No custom weather prediction model** — rely entirely on existing weather API; building proprietary forecasting is out of scope permanently.
- **No real-time ride tracking or GPS logging** — the app plans rides, it doesn't track them live.
- **No offline-first guarantee** — the app requires internet to fetch weather and generate AI assessments.
- **No multi-sport support** — cycling only; no running, hiking, or other activities.

## Quality cross-check

All elements present. Product reframed 2026-11-30 (map start+turnaround; CRUD = saved routes). Status: accepted.
