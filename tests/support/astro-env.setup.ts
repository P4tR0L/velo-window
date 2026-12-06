/**
 * Makes `vi.stubEnv` reach handlers that import secrets from `astro:env/server`.
 *
 * Outside a build, Astro inlines the values of the declared secrets into that virtual module from `.env` and
 * `process.env` when the module first loads. A `vi.stubEnv` call made later in a test is ignored, so a suite
 * passes on a machine whose `.env` holds a key and fails in CI, where there is no `.env`. These getters read
 * `process.env` on each access instead, so a test controls the key through `postSearch`.
 */
import { vi } from "vitest";

/** An unset or empty variable is "not configured", as it is for Astro's own secrets. */
function readEnv(name: string): string | undefined {
  const value = process.env[name];
  return value === undefined || value === "" ? undefined : value;
}

vi.mock("astro:env/server", async (importOriginal) => {
  const original = await importOriginal<Record<string, unknown>>();
  return {
    ...original,
    get OPENROUTER_API_KEY(): string | undefined {
      return readEnv("OPENROUTER_API_KEY");
    },
    get OPENROUTER_MODEL(): string | undefined {
      return readEnv("OPENROUTER_MODEL");
    },
    get WEATHER_BASE_URL(): string | undefined {
      return readEnv("WEATHER_BASE_URL");
    },
  };
});
