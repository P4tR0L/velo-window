// risk: test-plan.md #7 — a planner change breaks the core flow in the browser
// facet: with the forecast provider down for the chosen start, a signed-in rider who searches sees a visible
//        alert and no window of any kind, and can search again; after "Clear route", a start the provider can
//        serve gives the normal windows and no alert, so the error state is replaced, not sticky.
//        The typed error code (502 WEATHER_UNAVAILABLE) stays with the integration tests.
// seed: tests/e2e/seed.spec.ts
//
// Real: sign-in session (auth.setup.ts), routing, the search API route, the client hook and results panel.
// Mocked: the forecast provider (tests/e2e/mocks/forecast-mock.mjs, called by the server) and the map tiles
// (page.route, browser-side). Nothing is created, so there is nothing to clean up.
//
// The outage threshold lives in the mock: a start at or above 53 degrees north gets a 503. The map opens on
// 52.07 N at zoom 6 (about 74 px per degree of latitude), so a start about 110 px above the map's vertical
// centre is near 53.5 N (outage) and one 40 px below it is near 51.5 N (served). Measured: the -110 px start
// reached the outage (the alert appeared) without adjustment. "Clear route" only clears the points; the map
// stays on the same view, so the box centre is unchanged for the second pair of clicks.
// The success half uses the mock's forecast: 15 C and 10 km/h every hour except 11:00 (40 km/h). With a
// 30 km/h limit and a 08:00-14:00 range, the only windows are 08:00-11:00 and 12:00-14:00.
import { test, expect, type Page } from "@playwright/test";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// 1x1 transparent PNG, so no map tile request leaves the machine.
const TILE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

// Pixel offsets from the map's centre. The outage start is well above it; the served start is below it.
const OUTAGE_START_OFFSET_Y = -110;
const SERVED_START_OFFSET_Y = 40;

// Click a start and a turnaround 40 px east of it, at the given vertical offset from the map's centre.
async function placeRoute(page: Page, offsetY: number) {
  const box = await page.getByLabel("Route", { exact: true }).boundingBox();
  expect(box).not.toBeNull();
  const centreX = (box?.x ?? 0) + (box?.width ?? 0) / 2;
  const centreY = (box?.y ?? 0) + (box?.height ?? 0) / 2;
  await page.mouse.click(centreX - 20, centreY + offsetY);
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
  await page.mouse.click(centreX + 20, centreY + offsetY);
  await expect(page.getByRole("button", { name: "Turnaround", exact: true })).toBeVisible();
  await expect(page.getByText(/^\d+\.\d km one way, outbound heading E$/)).toBeVisible();
}

test.describe("risk #7: provider outage", () => {
  test("an outage for the chosen start shows an alert and no windows, and a later search recovers", async ({
    page,
  }) => {
    const tomorrow = WEEKDAYS[(new Date().getUTCDay() + 1) % 7];
    const search = page.getByRole("button", { name: "Find ride windows" });

    await page.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: TILE_PNG }),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Ride planner" })).toBeVisible();
    // The planner is one React island; the map's zoom control exists only after it has hydrated.
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();

    // A start north of the 53 degree line: the provider is down for it.
    await placeRoute(page, OUTAGE_START_OFFSET_Y);
    await page.getByLabel("Day of the week").selectOption({ label: tomorrow });
    await page.getByLabel("From").selectOption({ label: "08:00" });
    await page.getByLabel("Until").selectOption({ label: "14:00" });
    await page.getByLabel("Max wind (km/h)").selectOption({ label: "30 km/h" });
    await search.click();

    // The whole search is an error: one alert, no window of any kind, and the button is usable again.
    await expect(page.getByRole("alert")).toBeVisible();
    // Window headings only: the saved-routes panel has its own level-3 heading, so level 3 alone is too broad.
    await expect(page.getByRole("heading", { level: 3, name: /^\d\d:00–\d\d:00$/ })).toHaveCount(0);
    await expect(page.getByRole("rowheader")).toHaveCount(0);
    await expect(page.getByText("Searched day", { exact: false })).toHaveCount(0);
    await expect(search).toBeEnabled();

    // Recovery through the real button: clear the route, place a start the provider can serve, search again.
    await page.getByRole("button", { name: "Clear route" }).click();
    await expect(page.getByRole("button", { name: "Start", exact: true })).toHaveCount(0);
    await placeRoute(page, SERVED_START_OFFSET_Y);
    await search.click();

    await expect(page.getByText(`Searched day: ${tomorrow}`, { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "08:00–11:00" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "12:00–14:00" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: /^\d\d:00–\d\d:00$/ })).toHaveCount(2);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
});
