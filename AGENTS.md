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
- `npm test` — Vitest unit and integration suite (Node runtime, config in `vitest.config.ts`)
- `npm run format` — Prettier (includes prettier-plugin-astro + prettier-plugin-tailwindcss)

Pre-commit hooks: husky + lint-staged runs `eslint --fix` on `*.{ts,tsx,astro}` and `prettier --write` on `*.{json,css,md}`.

## Architecture

**Astro 6 SSR app** with React 19 islands, Tailwind 4, Supabase auth, and shadcn/ui components. Deployed to Cloudflare Workers.

### Rendering mode

Full server-side rendering (`output: "server"` in astro.config.mjs). All pages are server-rendered by default. API routes must export `const prerender = false`.

### Auth flow

- `src/lib/supabase.ts` — creates a Supabase SSR client using `@supabase/ssr` with cookie-based sessions. Uses `astro:env/server` for `SUPABASE_URL` and `SUPABASE_KEY` (server-only secrets declared in astro.config.mjs `env.schema`).
- `src/middleware.ts` — runs on every request, resolves the current user, attaches to `context.locals.user`. Redirects unauthenticated users away from routes listed in `PROTECTED_ROUTES`.
- API endpoints: `src/pages/api/auth/{signin,signup,signout}.ts`
- Auth pages: `src/pages/auth/{signin,signup,confirm-email}.astro`
- Protected page example: `src/pages/index.astro`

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
- Env vars: `SUPABASE_URL`, `SUPABASE_KEY` (copy `.env.example` to `.env` for Node, or `.dev.vars` for Cloudflare local dev)
- Local Supabase: `npx supabase start` (requires Docker)
- Cloudflare local dev: secrets go in `.dev.vars` (gitignored)
- Deploy: `npx wrangler deploy` (requires Cloudflare account + `wrangler` auth)

## CI

GitHub Actions workflow (`.github/workflows/ci.yml`) runs lint + build on every push and PR to master. Requires `SUPABASE_URL` and `SUPABASE_KEY` repository secrets for the build step.
