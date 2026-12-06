// risk: test-plan.md #7 — a planner change breaks the core flow in the browser
// facet: a signed-in rider places start and turnaround, searches, sees the windows the forecast allows,
//        saves the route and finds it again after a reload. With the AI call off, no verdict label (Go,
//        Caution, No-go) is rendered next to the windows. The signed-out gate is covered by seed.spec.ts;
//        the provider-outage alert is a separate facet, not covered here (planner-provider-outage.spec.ts).
// seed: tests/e2e/seed.spec.ts
//
// Real: sign-in session (auth.setup.ts), routing, the search and saved-routes API routes, local Supabase.
// Mocked: the forecast provider (tests/e2e/mocks/forecast-mock.mjs, called by the server) and the map
// tiles (page.route, browser-side). The AI call is off: .dev.vars.e2e has no OPENROUTER_API_KEY.
//
// The mock's forecast is 15 C and 10 km/h every hour except 11:00, where the wind is 40 km/h. With a
// 30 km/h limit and a 08:00-14:00 range, the only windows are 08:00-11:00 and 12:00-14:00.
import { test, expect } from "@playwright/test";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// 1x1 transparent PNG, so no map tile request leaves the machine.
const TILE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("risk #7: planner core flow", () => {
  let routeName: string | null = null;

  test.afterEach(async ({ page, baseURL }) => {
    // Cleanup through the API. A body-less DELETE needs the app's own Origin, as a browser sends it.
    if (routeName === null) return;
    const name = routeName;
    const headers = { Origin: new URL(baseURL ?? "").origin };

    const list = await page.request.get("/api/saved-routes");
    await expect(list).toBeOK();
    const { routes } = (await list.json()) as { routes: { id: string; name: string }[] };
    for (const route of routes.filter((saved) => saved.name === name)) {
      const removed = await page.request.delete(`/api/saved-routes/${route.id}`, { headers });
      await expect(removed).toBeOK();
    }

    const after = await page.request.get("/api/saved-routes");
    await expect(after).toBeOK();
    const remaining = ((await after.json()) as { routes: { name: string }[] }).routes;
    expect(remaining.filter((saved) => saved.name === name)).toEqual([]);
    routeName = null;
  });

  test("a signed-in rider finds the windows the forecast allows and keeps the route after a reload", async ({
    page,
  }, testInfo) => {
    const token = `E2E-${Date.now()}-${testInfo.parallelIndex}`;
    routeName = token;
    testInfo.annotations.push({ type: "test-data", description: token });
    const tomorrow = WEEKDAYS[(new Date().getUTCDay() + 1) % 7];

    await page.route("https://tile.openstreetmap.org/**", (route) =>
      route.fulfill({ status: 200, contentType: "image/png", body: TILE_PNG }),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Ride planner" })).toBeVisible();
    // The planner is one React island; the map's zoom control exists only after it has hydrated.
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();

    // Place the start, then a turnaround due east of it, on the map.
    const box = await page.getByLabel("Route", { exact: true }).boundingBox();
    expect(box).not.toBeNull();
    const centreX = (box?.x ?? 0) + (box?.width ?? 0) / 2;
    const centreY = (box?.y ?? 0) + (box?.height ?? 0) / 2;
    await page.mouse.click(centreX - 20, centreY + 40);
    await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
    await page.mouse.click(centreX + 20, centreY + 40);
    await expect(page.getByRole("button", { name: "Turnaround", exact: true })).toBeVisible();
    await expect(page.getByText(/^\d+\.\d km one way, outbound heading E$/)).toBeVisible();

    // Ask for tomorrow, 08:00 to 14:00, wind up to 30 km/h.
    await page.getByLabel("Day of the week").selectOption({ label: tomorrow });
    await page.getByLabel("From").selectOption({ label: "08:00" });
    await page.getByLabel("Until").selectOption({ label: "14:00" });
    await page.getByLabel("Max wind (km/h)").selectOption({ label: "30 km/h" });
    await page.getByRole("button", { name: "Find ride windows" }).click();

    // The windows are exactly the ones the forecast allows: the 11:00 slot (40 km/h) is not offered.
    await expect(page.getByText(`Searched day: ${tomorrow}`, { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "08:00–11:00" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "12:00–14:00" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 3, name: /^\d\d:00–\d\d:00$/ })).toHaveCount(2);
    await expect(page.getByRole("rowheader", { name: "11:00" })).toHaveCount(0);
    const firstWindow = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "08:00–11:00" }) });
    await expect(firstWindow.getByRole("rowheader")).toHaveText(["08:00", "09:00", "10:00"]);
    await expect(firstWindow.getByRole("cell", { name: "10 km/h" })).toHaveCount(3);
    await expect(page.getByRole("alert")).toHaveCount(0);
    // The AI call is off, so no verdict label may appear next to the windows. An exact whole-text match
    // cannot collide with a window heading or a table cell.
    await expect(page.getByText(/^(Go|Caution|No-go)$/)).toHaveCount(0);

    // Save the route under a unique name.
    await page.getByLabel("Name", { exact: true }).fill(token);
    await page.getByRole("button", { name: "Save route" }).click();
    const saved = page.getByRole("button", { name: new RegExp(`^${token}`) });
    await expect(saved).toBeVisible();

    // The saved route survives a real page reload, and loading it puts it back on the map.
    await page.reload();
    await expect(page.getByRole("button", { name: "Zoom in" })).toBeVisible();
    await expect(saved).toBeVisible();
    await expect(page.getByRole("button", { name: "Start", exact: true })).toHaveCount(0);
    await saved.click();
    await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Turnaround", exact: true })).toBeVisible();
    await expect(page.getByText(/^\d+\.\d km one way, outbound heading E$/)).toBeVisible();
  });
});
