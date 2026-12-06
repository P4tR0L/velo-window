# Velo Window

![Velo Window](./public/banner.svg)

Velo Window finds good cycling-ride windows along a route. You draw an out-and-back route on a map (start and turnaround point), set your comfort limits, and the app matches them against hourly weather forecasts. An AI recommendation then rates each matching window as go, caution or no-go, with riding-style tips.

## Features

- **Route on a map** - place a start and a turnaround point; wind is assessed against the bearing between them.
- **Ride criteria** - day of week, time window, minimum temperature and maximum wind speed.
- **Weather-window search** - hourly forecasts from [Open-Meteo](https://open-meteo.com/), matched against your criteria, with danger rules for storms, extreme wind and heat.
- **AI recommendation** - per-window assessment through [OpenRouter](https://openrouter.ai/), checked server-side so it never recommends riding in dangerous conditions. If the AI step fails, the search still returns the windows.
- **Saved routes** - save, browse, edit and delete routes for reuse.
- **Auth** - email/password sign-in with Supabase; all ride features require a signed-in user.

## Tech Stack

- [Astro](https://astro.build/) v6 - server-rendered (SSR) web framework
- [React](https://react.dev/) v19 - interactive islands
- [TypeScript](https://www.typescriptlang.org/) v5
- [Tailwind CSS](https://tailwindcss.com/) v4 and [shadcn/ui](https://ui.shadcn.com/) (new-york style)
- [Leaflet](https://leafletjs.com/) - map route picker
- [Supabase](https://supabase.com/) - auth and Postgres (saved routes, with RLS)
- [Zod](https://zod.dev/) - request validation
- [Vitest](https://vitest.dev/) and [Playwright](https://playwright.dev/) - unit/integration and E2E tests
- [Cloudflare Workers](https://workers.cloudflare.com/) - deployment target

## Prerequisites

- Node.js v22.14.0 (see `.nvmrc`)
- npm (comes with Node.js)
- [Docker](https://www.docker.com/) for local Supabase (~7 GB RAM)
- An [OpenRouter](https://openrouter.ai/) API key for AI recommendations

## Getting Started

1. Clone the repository and install dependencies:

```bash
git clone https://github.com/P4tR0L/velo-window.git
cd velo-window
npm install
```

2. Create your env files from the template:

```bash
cp .env.example .env
cp .env.example .dev.vars
```

On Windows PowerShell, use `Copy-Item` instead:

```powershell
Copy-Item .env.example .env
Copy-Item .env.example .dev.vars
```

`.env` is used by Node tooling, `.dev.vars` by the Cloudflare dev runtime. Both are gitignored.

3. Start local Supabase and copy the printed credentials into both files (see [Supabase Configuration](#supabase-configuration)):

```bash
npx supabase start
```

4. Set `OPENROUTER_API_KEY` in `.env` and `.dev.vars`.

5. Run the dev server:

```bash
npm run dev
```

## Environment Variables

All are declared as optional server-only secrets in `astro.config.mjs` and are never exposed to the client.

| Variable             | Description                                                                |
| -------------------- | -------------------------------------------------------------------------- |
| `SUPABASE_URL`       | Supabase project URL                                                       |
| `SUPABASE_KEY`       | Supabase `anon` public key                                                 |
| `OPENROUTER_API_KEY` | OpenRouter key for AI recommendations                                      |
| `OPENROUTER_MODEL`   | Optional model override; a fast, low-cost default is used when unset       |
| `WEATHER_BASE_URL`   | Leave unset. Only E2E sets it, pointing the forecast call at a mock server |
| `E2E_USERNAME`       | Test account for the Playwright suite (local `.env.e2e` only)              |
| `E2E_PASSWORD`       | Password for the Playwright test account (local `.env.e2e` only)           |

## Available Scripts

- `npm run dev` - start the dev server (Cloudflare workerd runtime)
- `npm run build` - production build
- `npm run preview` - preview the production build
- `npm run lint` - ESLint with type-checked rules
- `npm run lint:fix` - auto-fix ESLint issues
- `npm test` - Vitest unit and integration tests (`tests/unit`, `tests/integration`)
- `npx playwright test` - Playwright E2E tests (`tests/e2e`)
- `npm run format` - Prettier

## Testing

- **Unit and integration:** `npm test` runs on Node and needs no external services.
- **E2E:** runs against local Supabase and a mock forecast server, never the hosted project. It needs a gitignored `.env.e2e` (`E2E_USERNAME`, `E2E_PASSWORD`, local Supabase) and `.dev.vars.e2e`. Use `E2E_PORT` (default 4321) and `E2E_WEATHER_MOCK_PORT` (default 3199) if those ports are taken.

Install the Playwright browser once per machine, and again after a Playwright upgrade:

```bash
npx playwright install chromium
```

```bash
npx playwright test
npx playwright test tests/e2e/<name>.spec.ts
```

The E2E web server logs `No environment found in configuration with name "e2e"` warnings from wrangler. They are harmless: `CLOUDFLARE_ENV=e2e` only selects `.dev.vars.e2e`.

The test strategy is in `context/foundation/test-plan.md` and `test-stack.md`.

## Project Structure

```md
.
├── src/
│ ├── pages/ # Astro pages
│ │ ├── api/ # API routes (auth, ride-windows, saved-routes)
│ │ └── auth/ # Sign-in, sign-up, confirm-email pages
│ ├── components/
│ │ ├── ride-search/ # Planner islands (form, map picker, results, saved routes)
│ │ ├── auth/ # Auth forms
│ │ ├── hooks/ # React hooks
│ │ └── ui/ # shadcn/ui components
│ ├── lib/
│ │ ├── weather/ # Open-Meteo client, window matching, danger rules
│ │ ├── recommendation/ # OpenRouter recommendation
│ │ ├── route/ # Route geometry and verdict guard
│ │ ├── services/ # Search and saved-routes business logic
│ │ └── schemas/ # Zod schemas
│ ├── dev/ # Dev-only pages (/dev/planner-states UI kitchen sink)
│ ├── layouts/ # Astro layouts
│ ├── styles/ # Global CSS and design tokens
│ ├── middleware.ts # Session resolution and route protection
│ └── types.ts # Shared types
├── supabase/migrations/ # SQL migrations (RLS enabled)
├── tests/ # unit, integration, e2e, shared support
├── context/ # Product docs (PRD, roadmap, test plan) and change artifacts
├── public/ # Static assets
└── wrangler.jsonc # Cloudflare Workers config
```

## How a Search Works

`POST /api/ride-windows/search` requires a signed-in user and runs this pipeline:

1. Validate the request against the ride-search schema.
2. Fetch the hourly forecast for the route's start point (8 s budget).
3. Match forecast hours against the rider's criteria and apply danger rules.
4. Ask the AI for a go/caution/no-go recommendation for each window.
5. Verify the verdict server-side so it cannot contradict the weather data.

The whole search has a 9 s budget. A failed recommendation step never fails the search.

## Supabase Configuration

This project uses [Supabase](https://supabase.com/) for auth and the `saved_routes` table. Migrations live in `supabase/migrations/` and apply automatically when the local stack starts.

### Local setup (no cloud project needed)

1. Start the local stack (downloads Docker images on first run):

```bash
npx supabase start
```

2. Copy the credentials printed by the CLI into `.env` and `.dev.vars`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon key from CLI output>
```

3. Stop the stack when done:

```bash
npx supabase stop
```

The local Studio UI is at `http://localhost:54323`.

### Using a cloud Supabase project instead

Set these in `.env` and `.dev.vars`, and apply the migrations with `npx supabase db push`:

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-key>
```

Both values are under Supabase dashboard → Settings → API.

### Email confirmation in local development

By default Supabase requires email confirmation before sign-in. To skip it during development, open the Supabase dashboard, go to **Authentication → Email → Confirm email** and turn it off.

### Routes

| Route                      | Description                                                      |
| -------------------------- | ---------------------------------------------------------------- |
| `/`                        | Ride planner (redirects to `/auth/signin` if unauthenticated)    |
| `/auth/signin`             | Email/password sign-in                                           |
| `/auth/signup`             | Email/password sign-up                                           |
| `/auth/confirm-email`      | Post-signup "check your inbox" page                              |
| `/api/ride-windows/search` | `POST` weather-window search (401 if not signed in)              |
| `/api/saved-routes`        | Saved routes list/create; `/api/saved-routes/[id]` for one route |

Page protection is in `src/middleware.ts` via the `PROTECTED_ROUTES` array (currently only `/`, exact match; other entries match as prefixes). API routes are not covered by it and check `locals.user` themselves.

## Deployment

The app deploys to [Cloudflare Workers](https://workers.cloudflare.com/).

```bash
npm run build
npx wrangler deploy
```

Set `SUPABASE_URL`, `SUPABASE_KEY`, `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`) as secrets in the Cloudflare dashboard or with `npx wrangler secret put`. Do not set `WEATHER_BASE_URL` in production.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs `astro sync`, lint, `npm test` and build on every push and PR to `main`. It does not run the Playwright suite. Add `SUPABASE_URL` and `SUPABASE_KEY` as repository secrets for the build step.

## Project Docs

Product requirements, roadmap and test strategy are in `context/foundation/` (`prd.md`, `roadmap.md`, `test-plan.md`). Contributor and agent conventions are in `AGENTS.md`.

## License

MIT
