import { expect, test } from "@playwright/test";

import { expectHealthyPage } from "./helpers";

test.describe.serial("AI agents (MCP) tokens", () => {
  test("create a token, see it once, use it on /api/mcp, revoke it", async ({ page, request }) => {
    await page.goto("/settings/agents");
    await expectHealthyPage(page);
    await expect(page.getByRole("heading", { name: "AI agents (MCP)" })).toBeVisible();
    await expect(page.getByText(/\/api\/mcp$/).first()).toBeVisible();

    const name = `E2E agent ${Date.now()}`;
    await page.locator("#token-name").fill(name);
    await page.getByRole("button", { name: "Create token" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Your new token")).toBeVisible();
    const token = (await dialog.locator("code").first().textContent())!.trim();
    expect(token).toMatch(/^alk_/);
    await dialog.getByRole("button", { name: "I saved it" }).click();

    // The agent can talk to the MCP server with it (read + write by default).
    const list = await request.post("/api/mcp", {
      headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream", "content-type": "application/json" },
      data: { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} },
    });
    expect(list.status()).toBe(200);
    const names = ((await list.json()).result.tools as Array<{ name: string }>).map((t) => t.name);
    expect(names).toContain("generate_post");
    expect(names).not.toContain("publish_post_now");

    // The token is never shown again; revoke it.
    await page.reload();
    await expect(page.getByText(token)).toHaveCount(0);
    page.once("dialog", (d) => d.accept());
    await page.locator("li", { hasText: name }).getByRole("button", { name: "Revoke" }).click();
    await expect(page.locator("li", { hasText: name }).getByText("Revoked")).toBeVisible();

    const after = await request.post("/api/mcp", {
      headers: { authorization: `Bearer ${token}`, accept: "application/json, text/event-stream", "content-type": "application/json" },
      data: { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
    });
    expect(after.status()).toBe(401);
  });
});

test.describe.serial("multi-user invitations", () => {
  const email = `invitee-${Date.now()}@example.test`;
  let link = "";

  test("the owner creates a one-time invitation link", async ({ page }) => {
    await page.goto("/settings/users");
    await expectHealthyPage(page);
    await expect(page.getByText(/callback URL is the same for all users/)).toBeVisible();
    await page.locator("#invite-name").fill("Invited Person");
    await page.locator("#invite-email").fill(email);
    await page.getByRole("button", { name: "Create invitation link" }).click();
    const code = page.locator("code", { hasText: "/invite/" });
    await expect(code).toBeVisible();
    link = (await code.textContent())!.trim();
    expect(link).toMatch(/\/invite\/[\w-]{30,}$/);
    await expect(page.getByText("Pending invitations")).toBeVisible();
  });

  test("the invited person creates an account and gets an empty, private workspace", async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();
    await page.goto(new URL(link).pathname);
    await expect(page.getByText("Create your account")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await page.getByLabel("Password", { exact: true }).fill("Invitee-Passw0rd!");
    await page.getByLabel("Confirm password").fill("Invitee-Passw0rd!");
    await page.getByRole("button", { name: "Create my account" }).click();

    await expect(page).toHaveURL(/\/content\?welcome=1$/);
    await expectHealthyPage(page);
    await page.goto("/content?filter=all");
    await expect(page.locator('[id^="post-"]')).toHaveCount(0); // none of the owner's posts
    // Members do not manage users.
    await page.goto("/settings/users");
    await expect(page.getByText(/Only the owner or an admin can invite/)).toBeVisible();

    // The link works only once.
    await page.goto(new URL(link).pathname);
    await expect(page.getByText(/invalid, already used or expired/)).toBeVisible();
    await context.close();
  });

  test("the owner sees the new member and can disable the account", async ({ page }) => {
    await page.goto("/settings/users");
    const row = page.locator("li", { hasText: email });
    await expect(row).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await row.getByRole("button", { name: "Disable" }).click();
    await expect(row.getByText("Disabled")).toBeVisible();
  });
});
