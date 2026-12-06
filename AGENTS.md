# Repository Guidelines

This file provides guidance to AI agents working with code in this repository.

## Hard Rules

- Never use Next.js directives (`"use client"`, `"use server"`). Astro uses its own island architecture.
- Never concatenate Tailwind class strings manually. Use the `cn()` helper from `@/lib/utils`.
- API routes must export `const prerender = false` (the app uses full SSR mode).
- Always enable RLS on new Supabase tables with granular per-operation, per-role policies.
- Unused variables must be prefixed with `_` — all others trigger ESLint errors.
- Never disable or suppress the no-console ESLint rule. If you need runtime logging, use the project's logger (if one exists) or ask.

## Commands

- `npm run dev` — start dev server (Cloudflare workerd runtime)
- `npm run build` — production build (SSR via `@astrojs/cloudflare`)
- `npm run preview` — preview production build
- `npm run lint` — ESLint with type-checked rules
- `npm run lint:fix` — auto-fix lint issues
- `npm test` — Vitest unit and integration suite (Node runtime, config in `vitest.config.ts`; picks up `tests/**/*.test.ts`)
- `npx playwright test` — Playwright E2E suite (`tests/e2e/`, config in `playwright.config.ts`; no npm script). Single spec: `npx playwright test tests/e2e/<name>.spec.ts`. First run `npx playwright install chromium` (once per machine and after a Playwright upgrade), or the setup test fails with "Executable doesn't exist". The wrangler `No environment found ... "e2e"` warnings are harmless.
- `npm run format` — Prettier (includes prettier-plugin-astro + prettier-plugin-tailwindcss)

Pre-commit hooks: husky + lint-staged runs `eslint --fix` on `*.{ts,tsx,astro}` and `prettier --write` on `*.{json,css,md}`.

## Architecture

**Astro 6 SSR app** with React 19 islands, Tailwind 4, Supabase auth, and shadcn/ui components. Deployed to Cloudflare Workers.

### Product and domain

Velo Window finds good cycling-ride windows along a route from weather forecasts, then adds an AI recommendation for each window.

- `POST /api/ride-windows/search` (`src/pages/api/ride-windows/search.ts`) — requires a signed-in user; validates with `src/lib/schemas/ride-search-request.ts`; delegates to `src/lib/services/ride-window-search.ts`.
- Search pipeline: hourly forecast (`src/lib/weather/open-meteo.ts`) → window matching against ride criteria (`src/lib/weather/match-windows.ts`, `danger-rules.ts`, `local-time.ts`) → AI recommendation through OpenRouter (`src/lib/recommendation/`) → server-side verdict check (`src/lib/route/verdict-guard.ts`). The search has time budgets (forecast 8 s, total 9 s); a failed recommendation step never fails the search.
- Saved routes: `src/pages/api/saved-routes/{index,[id]}.ts`, service in `src/lib/services/saved-routes.ts` (+ `saved-routes-http.ts`), schemas in `src/lib/schemas/`, table in `supabase/migrations/`.
- UI islands live in `src/components/ride-search/`; hooks in `src/components/hooks/`.
- There is no logger in the project. Do not add `console.*` calls.

### Rendering mode

Full server-side rendering (`output: "server"` in astro.config.mjs). All pages are server-rendered by default. API routes must export `const prerender = false`.

### Auth flow

- `src/lib/supabase.ts` — creates a Supabase SSR client using `@supabase/ssr` with cookie-based sessions. Uses `astro:env/server` for `SUPABASE_URL` and `SUPABASE_KEY` (server-only secrets declared in astro.config.mjs `env.schema`).
- `src/middleware.ts` — runs on every request, resolves the current user, attaches to `context.locals.user`. Redirects unauthenticated users away from routes listed in `PROTECTED_ROUTES`.
- API endpoints: `src/pages/api/auth/{signin,signup,signout}.ts`
- Auth pages: `src/pages/auth/{signin,signup,confirm-email}.astro`
- Protected page example: `src/pages/index.astro`
- `PROTECTED_ROUTES` currently contains only `/` (exact match). API routes are not covered by it; they check `locals.user` themselves and return 401.

### Key conventions

- **Path alias**: `@/*` maps to `./src/*` (tsconfig paths).
- **Astro components** for static content/layout; **React components** only when interactivity is needed.
- **Tailwind class merging**: use the `cn()` helper from `@/lib/utils` (clsx + tailwind-merge) for conditional/merged class names. Do not concatenate class strings manually.
- **shadcn/ui**: components live in `src/components/ui/`, "new-york" style variant. Install new ones with `npx shadcn@latest add [name]`.
- **API routes**: use uppercase `GET`, `POST` exports; validate input with zod.
- **Supabase migrations**: `supabase/migrations/` using naming format `YYYYMMDDHHmmss_short_description.sql`. Always enable RLS on new tables with granular per-operation, per-role policies.
- **React**: no Next.js directives ("use client" etc.). Extract hooks to `src/components/hooks/`.
- **Services/helpers** go in `src/lib/` (or `src/lib/services/` for extracted business logic).
- **Shared types** (entities, DTOs) go in `src/types.ts`.

#### UI contract

- Tokens live in `src/styles/global.css` (`:root` / `.dark` published through `@theme inline`). Use shadcn names only; the Material names are removed.
- Components live in `src/components/ui/`. Check there before creating one (`Button`, `Input`, `Textarea`, `Card`) and add missing ones with `npx shadcn@latest add`.
- No hex, rgb, palette classes (`bg-blue-500`), or arbitrary colour values in views. Focus uses `focus-visible` through the shared `focusRingClass` in `src/components/ui/field-styles.ts` (also `controlClass`, `signInLinkClass`, `authLinkClass`).
- The kitchen sink is `/dev/planner-states` (dev only; registered by the `dev-routes` integration in `astro.config.mjs`, page in `src/dev/`).
- The lint rule (`no-restricted-syntax` in `eslint.config.js`) covers every `src/**/*.{ts,tsx,astro}` string, including Astro frontmatter and template attributes. It does not see CSS (`global.css`, `<style>` blocks), so use the literal-value scan for those.

### Environment

- Node.js v22.14.0 (see `.nvmrc`)
- Env vars (all declared as optional server secrets in `astro.config.mjs` `env.schema`; mirror any new one in `vitest.config.ts`): `SUPABASE_URL`, `SUPABASE_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, and `WEATHER_BASE_URL` (leave unset; only E2E sets it, to a mock forecast server). Copy `.env.example` to `.env` for Node, or `.dev.vars` for Cloudflare local dev.
- Local Supabase: `npx supabase start` (requires Docker)
- Cloudflare local dev: secrets go in `.dev.vars` (gitignored)
- E2E: local-only `.env.e2e` (`E2E_USERNAME`, `E2E_PASSWORD`, local Supabase) and `.dev.vars.e2e` (read via `CLOUDFLARE_ENV=e2e`), both gitignored. They point at local Supabase, never the hosted project. `E2E_PORT` (default 4321) and `E2E_WEATHER_MOCK_PORT` (default 3199) override taken ports.
- Deploy: `npx wrangler deploy` (requires Cloudflare account + `wrangler` auth)

## CI

GitHub Actions workflow (`.github/workflows/ci.yml`) runs `astro sync`, lint, `npm test`, and build on every push and PR to `main`. It does not run the Playwright E2E suite. Requires `SUPABASE_URL` and `SUPABASE_KEY` repository secrets for the build step.

## Project workflow files

`context/` holds the 10x workflow artifacts (`foundation/` for PRD-level docs such as `roadmap.md`, `test-plan.md`, `test-stack.md`; `changes/` for active changes; `archive/` for finished ones). Read `context/foundation/test-plan.md` and `test-stack.md` before adding tests.

Tests: `tests/unit/`, `tests/integration/` (Vitest), `tests/e2e/` (Playwright, with mocks in `tests/e2e/mocks/`), shared helpers in `tests/support/`.
