import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Local-only secrets (E2E_USERNAME, E2E_PASSWORD, local Supabase URL/key) come from the
// gitignored .env.e2e. It points at the local Supabase stack, never at the hosted project.
// In CI the file is absent and the variables come from the job.
if (existsSync(".env.e2e")) process.loadEnvFile(".env.e2e");

// 4321 is the `astro preview` default (no explicit port in astro.config.mjs).
// E2E_PORT overrides it when that port is taken on this machine.
const PORT = Number(process.env.E2E_PORT ?? 4321);
const baseURL = `http://localhost:${PORT}`;

// The forecast call runs on the server, so page.route() cannot stub it. The app calls this local mock
// instead (tests/e2e/mocks/forecast-mock.mjs). E2E_WEATHER_MOCK_PORT overrides a taken port.
const WEATHER_MOCK_PORT = Number(process.env.E2E_WEATHER_MOCK_PORT ?? 3199);

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "chromium",
      testIgnore: /.*\.setup\.ts/,
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/user.json" },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      // Server-side forecast calls cannot be caught by page.route(), so the app calls this mock.
      command: "node tests/e2e/mocks/forecast-mock.mjs",
      env: { OPENMETEO_MOCK_PORT: String(WEATHER_MOCK_PORT) },
      url: `http://localhost:${WEATHER_MOCK_PORT}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Production-like build + preview, on the port above. Between them, the built copy of the secrets
      // gets WEATHER_BASE_URL pointing at the mock above (see point-build-at-mock.mjs).
      command: `npm run build && node tests/e2e/mocks/point-build-at-mock.mjs && npm run preview -- --port ${PORT}`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      // The Cloudflare build and preview read secrets from .dev.vars. CLOUDFLARE_ENV=e2e makes them
      // read .dev.vars.e2e (local Supabase) instead, so the hosted values in .dev.vars are never used.
      env: { CLOUDFLARE_ENV: "e2e", E2E_WEATHER_MOCK_PORT: String(WEATHER_MOCK_PORT) },
    },
  ],
});
