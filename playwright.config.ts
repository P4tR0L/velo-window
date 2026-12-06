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
  webServer: {
    // Production-like build + preview, on the port above.
    command: `npm run build && npm run preview -- --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // The Cloudflare build and preview read secrets from .dev.vars. CLOUDFLARE_ENV=e2e makes them
    // read .dev.vars.e2e (local Supabase) instead, so the hosted values in .dev.vars are never used.
    env: { CLOUDFLARE_ENV: "e2e" },
  },
});
