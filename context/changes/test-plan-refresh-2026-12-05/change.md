---
change_id: test-plan-refresh-2026-12-05
title: Refresh test plan - reorder phases, add planner E2E
status: implementing
created: 2026-12-05
updated: 2026-12-05
archived_at: null
---

## Notes

Open a refresh change for context/foundation/test-plan.md (user-directed, 2026-12-05). Interview skipped: user said nothing changed except the order and the Phase 4 scope.

Edits this change must make to the guide (the guide is edited only through this change; never add file:line anchors):

1. Reorder section 3: old Phase 4 runs before old Phase 3. New Phase 3 = "Planner E2E in the browser" (browser E2E for the core planner flow, plus the old Phase 4 gate wiring: npm test replaces the check:\* CI steps). New Phase 4 = "Authorization and input boundary" (old Phase 3, content unchanged, risks #3 and #5). Rewrite the order rationale: order set by the user on 2026-12-05, not by risk score; authorization (#3, High x Medium) and unauthenticated-request protection (#5) stay unprotected longer.
2. Reconcile old Phase 2 (testing-forecast-failure) from `planned` to `complete`: all 4 sub-phases in its plan.md are [x].
3. Reframe risk #7 as: "A planner change breaks the core flow in the browser (sign in, place start and turnaround, search, see windows and assessment or a clear error, save a route), or makes key map elements invisible". Impact High, Likelihood High. Source: user directive 2026-12-05; hot-spot dir src/components/ride-search (33 commits/30d); section 6.6 Phase 2 note that the client hook and results panel are untested; interview Q2.
4. Risk Response Guidance for #7: prove a signed-in user completes the flow and sees the right windows or a visible typed error (expected values are literals from the forecast the test supplies). Must challenge: "integration tests on the service mean the UI works"; "page loads means the flow works"; the weather and AI calls are server-side, so browser request interception cannot stub them, and research must find how an E2E controls them (stub server, base-URL override, or live providers); sign-in goes through Supabase, so research must decide how the test user is created (local Supabase needs Docker). Cheapest layer: a few E2E specs, one per risk-bearing flow, not per page; a token or contrast check for marker visibility if sufficient. Anti-patterns: E2E where an integration test would catch it, live-provider flakiness, asserting message text, screenshot snapshots, expected values taken from the response the test just received.
5. Section 4: change the e2e row from "none, not planned" to "runner and authoring via /10x-e2e-setup and /10x-e2e (not installed as of 2026-12-05; verify first); playwright-cli generates specs (checked: 2026-12-05)". Drop the browser MCP row. Fill the pinned @playwright/test version only after setup. Grounding note (Context7, /microsoft/playwright-cli, checked 2026-12-05): playwright-cli is an authoring tool that emits Playwright TypeScript (plan, generate, heal); tests run with `npx playwright test`; no Playwright dependency exists in the repo and CI has no browser step.
6. Section 5: add the E2E gate as `planned` (local-only versus CI decided in research). Section 7: keep "no pixel snapshots"; E2E asserts by role and behaviour.
7. Section 8: update the freshness ledger dates.

Out of scope for this change: roadmap.md still lists "Automated test runner" under Parked, which is now false; fix via /10x-roadmap.
Phase 1 of the refresh's own research: check whether /10x-e2e-setup and /10x-e2e are installed and read what they prescribe; if missing, report a blocker instead of hand-rolling a Playwright setup.
After creating the folder, follow the downstream continuation rule (/10x-research next).
