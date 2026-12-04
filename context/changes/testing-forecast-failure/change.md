---
change_id: testing-forecast-failure
title: Forecast freshness and provider failure tests (test-plan Phase 2)
status: implementing
created: 2026-12-04
updated: 2026-12-04
archived_at: null
---

## Notes

Open a change folder for rollout Phase 2 of context/foundation/test-plan.md: "Forecast freshness and provider failure".
Risks covered: #2, #4. Test types planned: integration.
Risk response intent:
- #2: prove a forecast older than the freshness limit, or with missing or implausible values, is not offered as a window. Challenge the assumption that a 200 from the weather API means the data is fresh and complete.
- #4: prove a weather or AI provider failure or timeout produces a clear error state, with no partial result and no fabricated "go". Challenge the assumption that a final 200 status means the request worked.
After creating the folder, follow the downstream continuation rule.
