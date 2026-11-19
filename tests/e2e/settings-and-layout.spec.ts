import { expect, test } from "@playwright/test";

import { expectHealthyPage } from "./helpers";

test("messaging, invitations and likes are locked to Disabled", async ({ page }) => {
  await page.goto("/settings/policies");
  await expectHealthyPage(page);
  for (const label of ["Send DM", "Send invitation", "Like content"]) {
    const row = page.getByRole("row").filter({ has: page.getByText(label, { exact: true }) });
    await expect(row).toContainText("Disabled");
    await expect(row.getByRole("combobox")).toHaveCount(0);
  }
  // Publishing is configurable but must not default to automatic.
  const publishRow = page.getByRole("row").filter({ has: page.getByText("Publish post", { exact: true }) });
  await expect(publishRow.getByRole("combobox")).not.toHaveText(/Automatic/);
});

test("the interface switches to right-to-left and remembers it", async ({ page }) => {
  await page.goto("/overview");
  await expect(page.locator("html")).not.toHaveAttribute("dir", "rtl");

  await page.getByRole("button", { name: "Toggle right-to-left interface" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");

  await page.getByRole("button", { name: "Toggle right-to-left interface" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("integrations show LinkedIn as not configured and never offer a fake connection", async ({ page }) => {
  await page.goto("/integrations");
  await expectHealthyPage(page);
  await expect(page.getByText("Configuration needed in .env.local")).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect LinkedIn" })).toBeDisabled();
});
