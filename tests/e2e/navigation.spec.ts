import { expect, test } from "@playwright/test";

import { expectHealthyPage } from "./helpers";

/** Every destination of the four sections (and the pages they link to) renders without an error boundary or a 404. */
const ROUTES = [
  // Content
  "/content",
  "/content?filter=review",
  "/content?filter=all",
  "/studio/hooks",
  "/planner",
  "/calendar",
  "/publishing",
  "/carousels",
  "/repurpose",
  // Jobs
  "/jobs",
  "/jobs/cv",
  // Engagement
  "/engagement",
  "/engagement/replies",
  "/engagement/people",
  "/engagement/messages",
  "/engagement/messages?tab=dm",
  // Profile
  "/profile",
  "/profile/voice",
  "/profile/facts",
  // Settings and help
  "/settings",
  "/integrations",
  "/settings/policies",
  "/settings/advocacy",
  "/settings/system",
  "/settings/agents",
  "/settings/email",
  "/settings/users",
  "/settings/keys",
  "/analytics",
  "/automations",
  "/guide",
];

/** Pages merged into the four sections: old links and bookmarks land on the new home. */
const MOVED: [from: string, to: RegExp][] = [
  ["/overview", /\/content$/],
  ["/studio", /\/content$/],
  ["/approvals", /\/content\?filter=review$/],
  ["/engagement-assistant", /\/engagement$/],
  ["/engagement-assistant?tab=replies", /\/engagement\/replies/],
  ["/leads", /\/engagement\/people$/],
  ["/inbox", /\/engagement\/messages$/],
  ["/settings/voice", /\/profile\/voice$/],
  ["/settings/story-bank", /\/profile\/facts$/],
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

for (const [from, to] of MOVED) {
  test(`redirects ${from}`, async ({ page }) => {
    const response = await page.goto(from);
    expect(response?.status(), `${from} HTTP status`).toBeLessThan(400);
    await expect(page).toHaveURL(to);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expectHealthyPage(page);
  });
}

test("the sidebar shows the four sections, then Settings and the video guide", async ({ page }) => {
  await page.goto("/content");
  const sidebar = page.locator('[data-sidebar="sidebar"]').first();
  for (const name of ["Content", "Jobs", "Engagement", "Profile", "Settings", "Video guide"]) {
    await expect(sidebar.getByRole("link", { name, exact: true })).toBeVisible();
  }
  for (const gone of ["Overview", "Approval Center", "Leads & CRM", "Inbox Assistant"]) {
    await expect(sidebar.getByRole("link", { name: gone })).toHaveCount(0);
  }
});
