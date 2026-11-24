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
  await page.goto("/content");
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
  await expect(page.getByText("Set up the LinkedIn app first")).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect LinkedIn" })).toBeDisabled();
});

test("API keys: the owner saves a shared key, sees only its last characters, and removes it", async ({ page }) => {
  const key = "e2e-rapidapi-key-not-real-0000000042";
  await page.goto("/settings/keys");
  await expectHealthyPage(page);
  await expect(page.getByRole("heading", { level: 1, name: "API keys & apps" })).toBeVisible();

  const card = page.getByRole("region", { name: "JSearch (job search)" });
  await expect(card.getByRole("radio", { name: "For everyone" })).toBeChecked();
  await card.getByLabel("RapidAPI key").fill(key);
  await card.getByRole("button", { name: "Save for everyone" }).click();
  await expect(card.getByText("Shared …0042")).toBeVisible();
  await expect(card.getByText("Ready")).toBeVisible();
  expect(await page.content()).not.toContain(key);

  await card.getByRole("button", { name: "Remove RapidAPI key" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(card.getByText("Shared …0042")).toHaveCount(0);
  await expect(card.getByText("Optional", { exact: true })).toBeVisible();
});
