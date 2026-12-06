// Seed spec: the pattern every later E2E test copies (role-based locators, self-contained,
// waits for state, test name tied to a risk).
// Protects risk #7 (context/foundation/test-plan.md): a planner change breaks the core flow in the
// browser. This seed covers its first step: the planner is behind sign-in. The sign-in step itself
// is exercised by tests/e2e/auth.setup.ts, which every other spec depends on.
import { test, expect } from "@playwright/test";

// This risk is the signed-out path, so this spec opts out of the saved session.
test.use({ storageState: { cookies: [], origins: [] } });

test("risk #7: a signed-out visitor to the planner is sent to sign-in and never sees the planner", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/auth\/signin$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ride planner" })).toBeHidden();

  // Nothing to clean up: the test creates no data and does not sign the shared test user out.
});
