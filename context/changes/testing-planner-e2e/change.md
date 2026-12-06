---
change_id: testing-planner-e2e
title: Planner E2E in the browser and CI gate (test-plan Phase 3)
status: implementing
created: 2026-12-06
updated: 2026-12-06
archived_at: null
---

## Notes

Open a change folder for rollout Phase 3 of context/foundation/test-plan.md: "Planner E2E in the browser" (scope narrowed 2026-12-06, see the Phase 3 scope note under section 3).
Risks covered: #7 (plus cross-cutting CI gate wiring). Test types planned: e2e + gates.
Already in the repo, outside the change chain (do not redo; research starts from them): Playwright setup and auth.setup.ts with local Supabase (4fa2b0d), tests/e2e/seed.spec.ts (signed-out gate), tests/e2e/planner-search-and-save.spec.ts with the server-side forecast mock (dbf4446).
Remaining scope: (1) a spec proving a provider outage shows a visible alert, not an empty or optimistic result (assertions by role and behaviour, not message text); (2) the assessment facet, since the AI call is off in the E2E env: decide a model stub in E2E versus leaving it to the integration tests; (3) key-map-element visibility: a cheap token or contrast check, only if sufficient; (4) npm test replaces the four check:* steps in .github/workflows/ci.yml, and decide whether E2E gets a CI step (CI has no Docker or Supabase today); (5) fill section 6.5 and fix the stale section 4 e2e row and the section 5 gate rows.
Risk response intent for #7: prove a signed-in user completes the flow and sees the right windows or a visible error state; expected values are literals from the forecast the test supplies. Must challenge: "integration tests on the service mean the UI works", "page loads means the flow works". Avoid: E2E where an integration test would catch it, live-provider flakiness, asserting message text, screenshot snapshots, expected values taken from the response the test just received.
After creating the folder, follow the downstream continuation rule (/10x-research next).
