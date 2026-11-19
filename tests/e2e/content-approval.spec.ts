import { expect, test, type Page } from "@playwright/test";

import { expectHealthyPage } from "./helpers";

/**
 * The core loop without any external provider:
 * manual draft → versions → placeholders block approval → approval → publish stays locked
 * (no LinkedIn connection in E2E) → editing invalidates the approval.
 */
test.describe.serial("draft → version → approval", () => {
  const title = `E2E post ${Date.now()}`;
  let editorUrl = "";

  const card = (page: Page) => page.locator('[data-slot="card"]', { hasText: title });

  test("write a draft manually (Claude is not configured in E2E)", async ({ page }) => {
    await page.goto("/studio");
    await expectHealthyPage(page);
    await expect(page.getByText("Claude is not configured")).toBeVisible();

    await page.getByRole("tab", { name: "Write manually" }).click();
    await page.getByLabel("Working title").fill(title);
    await page
      .getByLabel("Post", { exact: true })
      .fill("We cut proposal time from 5 hours to 20 minutes.\n\nThe fix was deleting the custom pricing table.\n\nWhat would you delete first?");
    await page.getByRole("button", { name: "Save draft" }).click();

    await expect(page).toHaveURL(/\/studio\/posts\/[\w-]+$/);
    editorUrl = page.url();
    await expect(page.getByLabel("Post text")).toHaveValue(/We cut proposal time/);
  });

  test("placeholders block the approval request until they are filled", async ({ page }) => {
    await page.goto(editorUrl);
    const text = page.getByLabel("Post text");

    await text.fill("We cut proposal time by {{your number}}.\n\nWhat would you delete first?");
    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Saved version 2.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Request approval" })).toBeDisabled();

    await text.fill("We cut proposal time from 5 hours to 20 minutes.\n\nWhat would you delete first?");
    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Saved version 3.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Request approval" })).toBeEnabled();
  });

  test("request approval, approve it, and publishing stays locked without LinkedIn", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: "Request approval" }).click();
    await expect(page.getByText("Sent to the Approval Center.")).toBeVisible();

    await page.goto("/approvals");
    await expectHealthyPage(page);
    await expect(card(page)).toBeVisible();
    await card(page).getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Approved — bound to this exact version.")).toBeVisible();

    await page.goto("/approvals?status=APPROVED");
    await expect(card(page)).toBeVisible();
    await expect(card(page).getByRole("button", { name: "Publish now" })).toBeDisabled();
  });

  test("editing an approved post invalidates the approval", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByLabel("Post text").fill("We cut proposal time from 5 hours to 25 minutes.\n\nWhat would you delete first?");
    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Saved version 4 — previous approval invalidated.")).toBeVisible();

    await page.goto("/approvals?status=APPROVED");
    await expect(card(page)).toHaveCount(0);
    await page.goto("/approvals?status=INVALIDATED");
    await expect(card(page)).toBeVisible();
  });
});
