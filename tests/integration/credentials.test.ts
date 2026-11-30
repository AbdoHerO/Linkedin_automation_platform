import { afterEach, describe, expect, it } from "vitest";

import { configured, getCredential, invalidateCredentialCache, oauthApp, resolveCredential, storeCredential } from "@/lib/config/credentials";
import { normalizeCredential, credentialField } from "@/lib/config/providers";
import { db } from "@/lib/db";
import { getCredentialsOverview, makeProviderPrivate, removeCredential, saveCredential } from "@/services/credentials";
import { beginAuthorization, getConnectionStatus } from "@/services/linkedin-connection";

import { createUser } from "../helpers/db";

const ENV_KEYS = ["ANTHROPIC_API_KEY", "LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET", "JSEARCH_API_KEY", "OPENAI_API_KEY", "OPENAI_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  invalidateCredentialCache();
});

async function withRole(role: "OWNER" | "ADMIN" | "MEMBER") {
  const u = await createUser();
  return db.user.update({ where: { id: u.id }, data: { role } });
}

const CLAUDE_A = "sk-ant-api03-workspace-key-AAAA1111";
const CLAUDE_B = "sk-ant-api03-personal-key-BBBB2222";

describe("credentials managed in the app", () => {
  it("resolves the person's own key, then the workspace key, then the server environment", async () => {
    const owner = await withRole("OWNER");
    const member = await withRole("MEMBER");
    process.env.ANTHROPIC_API_KEY = "sk-ant-from-the-server-env-0000";

    expect(await resolveCredential("ANTHROPIC_API_KEY", member.id)).toEqual({ value: "sk-ant-from-the-server-env-0000", source: "env" });

    await saveCredential(owner, { scope: "workspace", name: "ANTHROPIC_API_KEY", value: CLAUDE_A });
    expect(await resolveCredential("ANTHROPIC_API_KEY", member.id)).toEqual({ value: CLAUDE_A, source: "workspace" });

    await saveCredential(member, { scope: "personal", name: "ANTHROPIC_API_KEY", value: CLAUDE_B });
    expect(await resolveCredential("ANTHROPIC_API_KEY", member.id)).toEqual({ value: CLAUDE_B, source: "personal" });
    // The owner keeps using the shared key; a personal key never leaks to another account.
    expect(await getCredential("ANTHROPIC_API_KEY", owner.id)).toBe(CLAUDE_A);

    await removeCredential(member, { scope: "personal", name: "ANTHROPIC_API_KEY" });
    expect(await getCredential("ANTHROPIC_API_KEY", member.id)).toBe(CLAUDE_A);

    delete process.env.ANTHROPIC_API_KEY;
    await removeCredential(owner, { scope: "workspace", name: "ANTHROPIC_API_KEY" });
    expect(await configured.anthropic(member.id)).toBe(false);
  });

  it("stores values encrypted, shows only a hint, and never writes a value to the audit log", async () => {
    const owner = await withRole("OWNER");
    await saveCredential(owner, { scope: "workspace", name: "ANTHROPIC_API_KEY", value: CLAUDE_A });
    await saveCredential(owner, { scope: "workspace", name: "LINKEDIN_CLIENT_ID", value: "78abc123def456" });

    const rows = await db.appCredential.findMany({ orderBy: { name: "asc" } });
    expect(rows.map((r) => [r.ownerKey, r.name, r.hint])).toEqual([
      ["workspace", "ANTHROPIC_API_KEY", "…1111"],
      ["workspace", "LINKEDIN_CLIENT_ID", "78abc123def456"],
    ]);
    for (const r of rows) expect(r.valueEnc).not.toContain(r.name === "ANTHROPIC_API_KEY" ? CLAUDE_A : "78abc123def456");

    const overview = await getCredentialsOverview(owner.id);
    expect(JSON.stringify(overview)).not.toContain(CLAUDE_A);
    expect(overview.canManageWorkspace).toBe(true);
    const claude = overview.providers.find((p) => p.id === "anthropic")!;
    expect(claude).toMatchObject({ ready: true, source: "workspace" });

    const logs = await db.auditLog.findMany({ where: { action: "credential.saved" } });
    expect(logs).toHaveLength(2);
    expect(JSON.stringify(logs)).not.toContain(CLAUDE_A);
    expect(logs[0].metadata).toMatchObject({ scope: "workspace" });
  });

  it("only an owner or admin changes the keys shared with everyone", async () => {
    const admin = await withRole("ADMIN");
    const member = await withRole("MEMBER");
    await expect(saveCredential(member, { scope: "workspace", name: "JSEARCH_API_KEY", value: "member-try-0000000000000000" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(removeCredential(member, { scope: "workspace", name: "JSEARCH_API_KEY" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await saveCredential(admin, { scope: "workspace", name: "JSEARCH_API_KEY", value: "admin-shared-00000000000000" });
    await saveCredential(member, { scope: "personal", name: "JSEARCH_API_KEY", value: "member-own-0000000000000000" });
    expect(await getCredential("JSEARCH_API_KEY", member.id)).toBe("member-own-0000000000000000");
    expect((await getCredentialsOverview(member.id)).canManageWorkspace).toBe(false);
  });

  it("makes a provider's shared keys private to the owner: re-encrypted for them, gone for everyone else", async () => {
    const owner = await withRole("OWNER");
    const member = await withRole("MEMBER");
    await saveCredential(owner, { scope: "workspace", name: "OPENAI_API_KEY", value: "sk-shared-openai-0000000000000000" });
    await saveCredential(owner, { scope: "workspace", name: "GOOGLE_CLIENT_ID", value: "1234-shared.apps.googleusercontent.com" });
    await saveCredential(owner, { scope: "workspace", name: "GOOGLE_CLIENT_SECRET", value: "GOCSPX-shared-secret-000000" });
    await saveCredential(owner, { scope: "personal", name: "GOOGLE_CLIENT_ID", value: "9999-own.apps.googleusercontent.com" });
    expect(await getCredential("OPENAI_API_KEY", member.id)).toBe("sk-shared-openai-0000000000000000");

    await expect(makeProviderPrivate(member, "openai")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await makeProviderPrivate(owner, "openai")).toEqual({ provider: "openai", moved: 1, kept: 0 });
    expect(await resolveCredential("OPENAI_API_KEY", owner.id)).toEqual({ value: "sk-shared-openai-0000000000000000", source: "personal" });
    expect(await getCredential("OPENAI_API_KEY", member.id)).toBeUndefined();
    const row = await db.appCredential.findFirstOrThrow({ where: { ownerKey: owner.id, name: "OPENAI_API_KEY" } });
    expect(row.valueEnc).not.toContain("sk-shared");

    // The owner's own Google client id wins and is kept; the shared secret becomes theirs.
    expect(await makeProviderPrivate(owner, "google")).toEqual({ provider: "google", moved: 1, kept: 1 });
    expect(await getCredential("GOOGLE_CLIENT_ID", owner.id)).toBe("9999-own.apps.googleusercontent.com");
    expect(await getCredential("GOOGLE_CLIENT_SECRET", owner.id)).toBe("GOCSPX-shared-secret-000000");
    expect(await db.appCredential.count({ where: { ownerKey: "workspace" } })).toBe(0);
    await expect(makeProviderPrivate(owner, "google")).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.auditLog.count({ where: { userId: owner.id, action: "credential.made_private" } })).toBe(2);
  });

  it("rejects malformed values, including a pasted NAME=value line", async () => {
    const owner = await withRole("OWNER");
    await expect(saveCredential(owner, { scope: "personal", name: "OPENAI_API_KEY", value: "OPENAI_KEY=OPENAI_KEY=sk-proj-abcdefghijklmnopqrstuvwx" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveCredential(owner, { scope: "personal", name: "ANTHROPIC_API_KEY", value: "not a key" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveCredential(owner, { scope: "personal", name: "DATABASE_URL", value: "postgresql://x" })).rejects.toMatchObject({ code: "VALIDATION" });
    // The exact field name before "=" is removed, quotes too.
    expect(normalizeCredential(credentialField("OPENAI_API_KEY")!, ' OPENAI_API_KEY="sk-proj-abcdefghijklmnopqrstuvwx" ')).toEqual({ value: "sk-proj-abcdefghijklmnopqrstuvwx" });
  });

  it("pairs an OAuth app's id and secret from one place only, and LinkedIn uses it", async () => {
    const owner = await withRole("OWNER");
    const member = await withRole("MEMBER");
    delete process.env.LINKEDIN_CLIENT_ID;
    delete process.env.LINKEDIN_CLIENT_SECRET;

    expect(await oauthApp("linkedin", member.id)).toBeNull();
    expect((await getConnectionStatus(member.id)).configured).toBe(false);
    await expect(beginAuthorization(member.id, "CONNECT")).rejects.toMatchObject({ code: "CONFIG_MISSING" });

    await saveCredential(owner, { scope: "workspace", name: "LINKEDIN_CLIENT_ID", value: "shared-client-id" });
    await saveCredential(owner, { scope: "workspace", name: "LINKEDIN_CLIENT_SECRET", value: "shared-secret-123456" });
    // A personal id alone is not paired with the shared secret.
    await saveCredential(member, { scope: "personal", name: "LINKEDIN_CLIENT_ID", value: "member-only-id" });
    expect(await oauthApp("linkedin", member.id)).toEqual({ clientId: "shared-client-id", clientSecret: "shared-secret-123456", source: "workspace" });

    const { url } = await beginAuthorization(member.id, "CONNECT");
    expect(new URL(url).searchParams.get("client_id")).toBe("shared-client-id");
    expect(new URL(url).searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/integrations/linkedin/callback");

    await saveCredential(member, { scope: "personal", name: "LINKEDIN_CLIENT_SECRET", value: "member-own-secret-99" });
    expect(await oauthApp("linkedin", member.id)).toMatchObject({ clientId: "member-only-id", source: "personal" });
  });

  it("deleting an account deletes its own keys but not the shared ones", async () => {
    const owner = await withRole("OWNER");
    const member = await withRole("MEMBER");
    await saveCredential(owner, { scope: "workspace", name: "APIFY_TOKEN", value: "apify_api_shared_000000000000" });
    // Written without an audit row: audit rows are append-only and would block deleting the account in this test.
    await storeCredential({ ownerKey: member.id, userId: member.id, name: "APIFY_TOKEN", value: "apify_api_member_000000000000", secret: true, updatedById: member.id });
    await db.user.delete({ where: { id: member.id } });
    expect(await db.appCredential.findMany({ select: { ownerKey: true } })).toEqual([{ ownerKey: "workspace" }]);
  });
});
