# Test stack

## E2E

<!-- Written by /10x-e2e-setup. Re-run it to change this section; other skills only read it. -->

- runner: Playwright Test, @playwright/test 1.65.2
- config: playwright.config.ts
- single-spec command: npx playwright test tests/e2e/<name>.spec.ts
- full-suite command: npx playwright test
- base URL: http://localhost:4321
- port: 4321 (detected from the `astro preview` default; astro.config.mjs sets no port; detected default 4321, override with E2E_PORT)
- web server command: npm run build && npm run preview -- --port $E2E_PORT (4321 when unset); reuseExistingServer outside CI. The entry sets CLOUDFLARE_ENV=e2e, so the Cloudflare build and preview read `.dev.vars.e2e` (local Supabase) instead of `.dev.vars` (hosted)
- auth setup project: setup (tests/e2e/auth.setup.ts), credentials from E2E_USERNAME / E2E_PASSWORD in .env.e2e (local Supabase, gitignored)
- storageState: playwright/.auth/user.json (gitignored)
- seed: tests/e2e/seed.spec.ts — protects risk #7 (planner core flow in the browser); the seed covers its first step, the signed-out gate: `/` redirects to `/auth/signin`
- browser CLI: playwright-cli, command skill at .cursor/skills/playwright-cli/SKILL.md
- updated: 2026-12-06
