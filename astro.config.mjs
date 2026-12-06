// @ts-check
import { defineConfig, envField } from "astro/config";

import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import cloudflare from "@astrojs/cloudflare";

// Registers the kitchen-sink page only under `astro dev`, so its client bundle never reaches a production build.
/** @type {import("astro").AstroIntegration} */
const devRoutes = {
  name: "dev-routes",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") {
        injectRoute({
          pattern: "/dev/planner-states",
          entrypoint: "./src/dev/planner-states.astro",
          prerender: false,
        });
      }
    },
  },
};

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [react(), sitemap(), devRoutes],
  vite: {
    plugins: [tailwindcss()],
  },
  adapter: cloudflare(),
  env: {
    schema: {
      SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      OPENROUTER_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      OPENROUTER_MODEL: envField.string({ context: "server", access: "secret", optional: true }),
      // Unset in production. Local E2E runs point it at a mock forecast server (tests/e2e/mocks).
      WEATHER_BASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
    },
  },
});
