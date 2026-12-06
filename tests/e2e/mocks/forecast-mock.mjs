// Mock of the Open-Meteo forecast API for E2E runs (risk #7, context/foundation/test-plan.md).
// The app calls the forecast on the server, so page.route() cannot intercept it. The E2E build
// points WEATHER_BASE_URL here (see playwright.config.ts). Run: node tests/e2e/mocks/forecast-mock.mjs
//
// The body is time-relative, because the app rejects a forecast whose first day is not today:
// 8 days of hourly rows in UTC, starting at today's UTC midnight.
//   - Every hour: 15 C, wind 10 km/h, gust 20 km/h, WMO code 1, 0 % rain, wind from 270 degrees.
//   - Hour 11 of every day: wind 40 km/h, gust 45 km/h. A search with a 30 km/h wind limit
//     therefore loses exactly the 11:00 slot, whatever day it targets.
//   - A start point at or above NORTHERN_OUTAGE_LATITUDE gets a 503: the provider is "down" there.
//     Specs choose that outage by where they place the start point.
// Anything else answers 404, never a guess. GET / answers 200 so Playwright's webServer knows it is up.
import { createServer } from "node:http";
import process from "node:process";

const PORT = Number(process.env.OPENMETEO_MOCK_PORT ?? 3199);
const NORTHERN_OUTAGE_LATITUDE = 53;
const WINDY_HOUR = 11;
const DAYS = 8;
const SECONDS_PER_HOUR = 3600;

function buildBody() {
  const now = new Date();
  const startSeconds = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 1000);
  const hourly = {
    time: [],
    temperature_2m: [],
    wind_speed_10m: [],
    wind_gusts_10m: [],
    weather_code: [],
    precipitation_probability: [],
    wind_direction_10m: [],
  };
  for (let index = 0; index < DAYS * 24; index++) {
    const windy = index % 24 === WINDY_HOUR;
    hourly.time.push(startSeconds + index * SECONDS_PER_HOUR);
    hourly.temperature_2m.push(15);
    hourly.wind_speed_10m.push(windy ? 40 : 10);
    hourly.wind_gusts_10m.push(windy ? 45 : 20);
    hourly.weather_code.push(1);
    hourly.precipitation_probability.push(0);
    hourly.wind_direction_10m.push(270);
  }
  return { timezone: "UTC", hourly };
}

/**
 * @param {import("node:http").ServerResponse} response
 * @param {number} status
 * @param {unknown} body
 */
function send(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  if (request.method === "GET" && url.pathname === "/") {
    send(response, 200, { ok: true });
    return;
  }
  if (request.method === "GET" && url.pathname === "/v1/forecast") {
    const latitude = Number(url.searchParams.get("latitude"));
    if (!Number.isFinite(latitude) || latitude >= NORTHERN_OUTAGE_LATITUDE) {
      send(response, 503, { error: true, reason: "forecast provider unavailable" });
      return;
    }
    send(response, 200, buildBody());
    return;
  }
  send(response, 404, { error: true, reason: "unknown path" });
});

server.listen(PORT);
