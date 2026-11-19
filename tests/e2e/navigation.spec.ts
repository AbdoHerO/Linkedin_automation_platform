import { expect, test } from "@playwright/test";

import { expectHealthyPage } from "./helpers";

/** Every sidebar destination renders (empty states included) without an error boundary or a 404. */
const ROUTES = [
  "/overview",
  "/studio",
  "/studio/hooks",
  "/planner",
  "/calendar",
  "/approvals",
  "/publishing",
  "/engagement-assistant",
  "/profile",
  "/carousels",
  "/repurpose",
  "/leads",
  "/inbox",
  "/engagement",
  "/analytics",
  "/automations",
  "/integrations",
  "/settings",
  "/settings/voice",
  "/settings/story-bank",
  "/settings/policies",
  "/settings/advocacy",
  "/settings/system",
  "/guide",
];

for (const route of ROUTES) {
  test(`renders ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const response = await page.goto(route);
    expect(response?.status(), `${route} HTTP status`).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expectHealthyPage(page);
    expect(errors, `${route} uncaught browser errors`).toEqual([]);
  });
}
