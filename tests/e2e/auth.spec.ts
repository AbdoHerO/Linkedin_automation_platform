import { expect, test } from "@playwright/test";

import { login, OWNER } from "./helpers";

test.describe("authentication", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("protected pages redirect to sign-in and keep the destination", async ({ page }) => {
    await page.goto("/studio");
    await expect(page).toHaveURL(/\/login\?next=%2Fstudio/);
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("a wrong password is rejected without revealing which field was wrong", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(OWNER.email);
    await page.getByLabel("Password").fill("definitely-not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid email or password.")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("sign in returns to the requested page, sign out ends the session", async ({ page }) => {
    await login(page, "/approvals");
    await expect(page).toHaveURL(/\/approvals$/);

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/overview");
    await expect(page).toHaveURL(/\/login\?next=%2Foverview/);
  });

  test("open redirects are refused after sign in", async ({ page }) => {
    await login(page, "//evil.example");
    await expect(page).toHaveURL(/\/overview/);
  });
});
