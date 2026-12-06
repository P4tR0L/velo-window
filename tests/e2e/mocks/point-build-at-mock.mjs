// Runs between `npm run build` and `npm run preview` in the E2E app server (playwright.config.ts).
// The Cloudflare preview reads secrets from dist/server/.dev.vars, a copy made at build time, so the
// forecast mock's URL is appended to that copy only. Dev and deploy builds never see it.
import { appendFileSync } from "node:fs";
import process from "node:process";

const port = process.env.E2E_WEATHER_MOCK_PORT ?? "3199";
appendFileSync("dist/server/.dev.vars", `\nWEATHER_BASE_URL=http://localhost:${port}\n`);
