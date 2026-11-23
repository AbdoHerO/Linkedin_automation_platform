import fs from "node:fs";
import path from "node:path";

import { expect, test as setup } from "@playwright/test";

import { AUTH_FILE, OWNER } from "./helpers";

/**
 * Runs first, on an empty database: the app must send a new visitor to /setup,
 * create the owner, sign them in, and then lock setup.
 */
setup("first visit → setup → owner account → Content", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByText("Create the owner account")).toBeVisible();

  await page.getByLabel("Full name").fill(OWNER.name);
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password", { exact: true }).fill(OWNER.password);
  await page.getByLabel("Confirm password").fill(OWNER.password);
  await page.getByRole("button", { name: "Create owner account" }).click();

  await expect(page).toHaveURL(/\/content\?welcome=1$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  await page.context().storageState({ path: AUTH_FILE });

  // Setup is locked once an owner exists.
  await page.goto("/setup");
  await expect(page.getByRole("button", { name: "Create owner account" })).toHaveCount(0);
});
