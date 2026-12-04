---
change_id: testing-runner-ai-boundary
title: Test runner bootstrap and AI-boundary protection (test-plan Phase 1)
status: implementing
created: 2026-12-04
updated: 2026-12-04
archived_at: null
---

## Notes

Open a change folder for rollout Phase 1 of context/foundation/test-plan.md: "Runner bootstrap and AI-boundary protection".
Risks covered: #1, #6. Test types planned: unit + integration.
Risk response intent:
- #1: prove that any model output that is malformed, over-optimistic, or contradicts the weather or hazard data never reaches the user as "go". Challenge the assumption that a successful schema parse means the verdict is safe.
- #6: prove each criterion's boundary value and a local-time or DST-edge slot gives the correct match, ported from the existing script checks without lifting expected values from the implementation.
Also: bootstrap the test runner (no runner exists today) and port the four existing script checks into it.
After creating the folder, follow the downstream continuation rule.
