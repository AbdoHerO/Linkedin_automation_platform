import { expect, type Page } from "@playwright/test";

/** Test-only owner for the throwaway E2E database (never a real account). */
export const OWNER = {
  name: "E2E Owner",
  email: "e2e-owner@example.test",
  password: "E2e-Only-Passw0rd!",
} as const;

export const AUTH_FILE = "tests/e2e/.auth/owner.json";

export async function login(page: Page, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Fails if the page rendered the app error boundary or the 404 page. */
export async function expectHealthyPage(page: Page) {
  await expect(page.getByText("This page could not be loaded")).toHaveCount(0);
  await expect(page.getByText("This page does not exist or you do not have access to it.")).toHaveCount(0);
}
