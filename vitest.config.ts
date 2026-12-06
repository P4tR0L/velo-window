import { envField, getViteConfig } from "astro/config";
// Loads Vite's `test` option types. A triple-slash reference is an error under strictTypeChecked.
import "vitest/config";

// configFile: false skips astro.config.mjs; the Cloudflare Vite plugin it loads crashes Vitest on the ssr environment.
export default getViteConfig(
  {
    test: {
      environment: "node",
      include: ["tests/**/*.test.ts"],
      setupFiles: ["tests/support/astro-env.setup.ts"],
    },
  },
  {
    configFile: false,
    output: "server",
    env: {
      schema: {
        SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
        SUPABASE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
        OPENROUTER_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
        OPENROUTER_MODEL: envField.string({ context: "server", access: "secret", optional: true }),
        WEATHER_BASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      },
    },
  },
);
