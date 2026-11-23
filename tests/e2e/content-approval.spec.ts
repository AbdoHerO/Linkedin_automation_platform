import { expect, test, type Page } from "@playwright/test";

import { expectHealthyPage } from "./helpers";

/**
 * The core loop without any external provider, in the Content workspace:
 * manual draft → versions → placeholders block approval → one-click approval → publish stays locked
 * (no LinkedIn connection in E2E) → editing invalidates the approval.
 */
const DRAFT = ["We cut proposal time from 5 hours to 20 minutes.", "The fix was deleting the custom pricing table.", "What would you delete first?"].join("\n\n");
const WITH_PLACEHOLDER = ["We cut proposal time by {{your number}}.", "What would you delete first?"].join("\n\n");
const FIXED = ["We cut proposal time from 5 hours to 20 minutes.", "What would you delete first?"].join("\n\n");
const EDITED = ["We cut proposal time from 5 hours to 25 minutes.", "What would you delete first?"].join("\n\n");

test.describe.serial("draft → version → approval (Content workspace)", () => {
  const title = `E2E post ${Date.now()}`;
  let editorUrl = "";

  const card = (page: Page) => page.locator('[data-slot="card"]', { hasText: title });

  test("write a draft yourself from Content (Claude is not configured in E2E)", async ({ page }) => {
    await page.goto("/content");
    await expectHealthyPage(page);
    await expect(page.getByText("Claude is not configured on this server")).toBeVisible();

    await page.getByRole("button", { name: "Write it myself" }).click();
    await page.getByLabel("Working title").fill(title);
    await page.getByLabel("Post", { exact: true }).fill(DRAFT);
    await page.getByRole("button", { name: "Save draft" }).click();

    await expect(page).toHaveURL(/\/studio\/posts\/[\w-]+$/);
    editorUrl = page.url();
    await expect(page.getByLabel("Post text")).toHaveValue(/We cut proposal time/);
  });

  test("placeholders block approval until they are filled", async ({ page }) => {
    await page.goto(editorUrl);
    const text = page.getByLabel("Post text");

    await text.fill(WITH_PLACEHOLDER);
    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Saved version 2.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve" })).toBeDisabled();

    await text.fill(FIXED);
    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Saved version 3.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve" })).toBeEnabled();
  });

  test("approve in one click; publishing stays locked without LinkedIn", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Approved. Publish it now or schedule it.")).toBeVisible();

    await page.goto("/content?filter=ready");
    await expectHealthyPage(page);
    await expect(card(page)).toBeVisible();
    await expect(card(page).getByRole("button", { name: "Publish now" })).toBeDisabled();
  });

  test("editing an approved post invalidates the approval", async ({ page }) => {
    await page.goto(editorUrl);
    await page.getByLabel("Post text").fill(EDITED);
    await page.getByRole("button", { name: "Save new version" }).click();
    await expect(page.getByText("Saved version 4 — previous approval invalidated.")).toBeVisible();

    await page.goto("/content?filter=ready");
    await expect(card(page)).toHaveCount(0);
    await page.goto("/content?filter=review");
    await expect(card(page)).toBeVisible();
    await expect(card(page).getByRole("button", { name: "Approve" })).toBeEnabled();
  });
});
