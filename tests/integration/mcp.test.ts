import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/mcp/route";
import { db } from "@/lib/db";
import { MCP_TOOLS } from "@/lib/mcp/server";
import { authenticateApiToken, createApiToken, listApiTokens, revokeApiToken, type TokenScope } from "@/services/api-tokens";
import { setPolicyMode } from "@/services/policies";
import { createPost } from "@/services/posts";

import { createUser } from "../helpers/db";

/** The MCP endpoint, called exactly like an agent would (JSON-RPC over Streamable HTTP, stateless, JSON responses). */
let nextId = 1;
async function rpc(token: string | null, method: string, params: Record<string, unknown> = {}) {
  const res = await POST(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
    }),
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function call(token: string, name: string, args: Record<string, unknown> = {}) {
  const { status, body } = await rpc(token, "tools/call", { name, arguments: args });
  expect(status).toBe(200);
  const result = body.result as { content: Array<{ text: string }>; isError?: boolean };
  const text = result.content[0]?.text ?? "";
  return { isError: Boolean(result.isError), text, data: result.isError ? null : JSON.parse(text) };
}

async function tokenFor(userId: string, scopes: TokenScope[], name = "Test agent") {
  return (await createApiToken(userId, { name, scopes, expiresInDays: 30 })).token;
}

describe("MCP authentication", () => {
  it("rejects a missing, unknown, revoked or expired token, and a disabled user", async () => {
    const user = await createUser();
    expect((await rpc(null, "tools/list")).status).toBe(401);
    expect((await rpc("alk_not-a-real-token-but-long-enough-to-check-0000000", "tools/list")).status).toBe(401);

    const created = await createApiToken(user.id, { name: "Laptop", scopes: ["read"], expiresInDays: 30 });
    expect(created.token).toMatch(/^alk_/);
    expect((await rpc(created.token, "tools/list")).status).toBe(200);
    // Only a hash is stored.
    const row = await db.apiToken.findUniqueOrThrow({ where: { id: created.id } });
    expect(row.tokenHash).not.toContain(created.token.slice(4));
    expect(JSON.stringify(await listApiTokens(user.id))).not.toContain(created.token);

    await revokeApiToken(user.id, created.id);
    expect((await rpc(created.token, "tools/list")).status).toBe(401);

    const expired = await createApiToken(user.id, { name: "Old", scopes: ["read"], expiresInDays: 1 });
    await db.apiToken.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await authenticateApiToken(expired.token)).toBeNull();

    const live = await tokenFor(user.id, ["read"]);
    await db.user.update({ where: { id: user.id }, data: { disabledAt: new Date() } });
    expect((await rpc(live, "tools/list")).status).toBe(401);
  });

  it("validates token creation input", async () => {
    const user = await createUser();
    await expect(createApiToken(user.id, { name: " ", scopes: ["read"], expiresInDays: null })).rejects.toThrow(/name/);
    const t = await createApiToken(user.id, { name: "Writer", scopes: ["write"], expiresInDays: null });
    expect(t.scopes).toEqual(["read", "write"]); // read is always included
    expect(t.expiresAt).toBeNull();
  });
});

describe("MCP tools", () => {
  it("initializes and lists only the tools the token's scopes allow", async () => {
    const user = await createUser();
    const reader = await tokenFor(user.id, ["read"]);
    const init = await rpc(reader, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "vitest", version: "1" } });
    expect(init.body.result.serverInfo.name).toBe("linkedin-career-assistant");
    expect(init.body.result.instructions).toMatch(/never invent facts/i);

    const readTools = (await rpc(reader, "tools/list")).body.result.tools.map((t: { name: string }) => t.name);
    expect(readTools).toContain("get_account");
    expect(readTools).toContain("list_jobs");
    expect(readTools).not.toContain("create_post");
    expect(readTools).not.toContain("publish_post_now");

    const full = await tokenFor(user.id, ["read", "write", "approve", "publish", "email"]);
    const allTools = (await rpc(full, "tools/list")).body.result.tools as Array<{ name: string; inputSchema: { type: string } }>;
    expect(allTools.map((t) => t.name).sort()).toEqual(MCP_TOOLS.map((t) => t.name).sort());
    expect(allTools.every((t) => t.inputSchema.type === "object")).toBe(true);
    expect(new Set(MCP_TOOLS.map((t) => t.name)).size).toBe(MCP_TOOLS.length);
  });

  it("refuses a tool outside the token's scopes even when called directly", async () => {
    const user = await createUser();
    const reader = await tokenFor(user.id, ["read"]);
    const res = await rpc(reader, "tools/call", { name: "create_post", arguments: { content: "Hello" } });
    expect(JSON.stringify(res.body)).toMatch(/not found|create_post/i);
    expect(await db.post.count({ where: { userId: user.id } })).toBe(0);
  });

  it("writes a post, refuses a stale approval, approves the reviewed version, and keeps publishing behind LinkedIn's checks", async () => {
    const user = await createUser();
    const writer = await tokenFor(user.id, ["read", "write", "approve", "publish"], "Claude");

    const account = await call(writer, "get_account");
    expect(account.data.token).toEqual({ name: "Claude", scopes: ["read", "write", "approve", "publish"] });
    expect(account.data.linkedin.canPublish).toBe(false);

    const created = await call(writer, "create_post", { content: "We cut proposal time from 5 hours to 20 minutes.\n\nWhat would you delete first?", language: "EN" });
    const postId = created.data.postId as string;
    const firstVersion = created.data.versionId as string;

    const edited = await call(writer, "edit_post", { postId, content: "We cut proposal time from 5 hours to 25 minutes.\n\nWhat would you delete first?" });
    expect(edited.data.versionNumber).toBe(2);

    const stale = await call(writer, "approve_post", { postId, versionId: firstVersion });
    expect(stale.isError).toBe(true);
    expect(stale.text).toMatch(/changed since/);

    const post = await call(writer, "get_post", { postId });
    expect(post.data.currentVersion.content).toContain("25 minutes");
    const approved = await call(writer, "approve_post", { postId, versionId: post.data.currentVersion.id });
    expect(approved.data.approved).toBe(true);
    const decided = await db.approval.findFirstOrThrow({ where: { postId, status: "APPROVED" } });
    expect(decided.decisionNote).toMatch(/AI agent "Claude"/);

    const ready = await call(writer, "list_posts", { filter: "ready" });
    expect(ready.data.map((p: { id: string }) => p.id)).toEqual([postId]);

    // No LinkedIn connection: the publish preflight refuses, nothing is sent.
    const publish = await call(writer, "publish_post_now", { postId });
    expect(publish.isError).toBe(true);
    expect(await db.publishingAttempt.count({ where: { postId, status: "SUCCEEDED" } })).toBe(0);

    // Every write is in the audit log as the AGENT actor, without the post text.
    const logs = await db.auditLog.findMany({ where: { userId: user.id, actorType: "AGENT" }, orderBy: { createdAt: "asc" } });
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(["mcp.create_post", "mcp.edit_post", "mcp.approve_post"]));
    expect(JSON.stringify(logs.map((l) => l.metadata))).not.toContain("proposal time");
  });

  it("updates the voice and career facts, and tracks a job", async () => {
    const user = await createUser();
    const token = await tokenFor(user.id, ["read", "write"]);

    const voice = await call(token, "update_voice_profile", { voiceMarkdown: "# Voice\nShort sentences. No buzzwords.", wordsToAvoid: ["synergy"] });
    expect(voice.isError).toBe(false);
    const again = await call(token, "get_voice_profile");
    expect(again.data.voiceMarkdown).toContain("Short sentences");
    expect(again.data.wordsToAvoid).toEqual(["synergy"]);

    const fact = await call(token, "save_career_fact", { kind: "RECEIPT", title: "Faster month-end close", body: "Cut the monthly close from 12 to 8 days.", numbers: "12 → 8 days" });
    expect(fact.data.facts).toHaveLength(1);

    const job = await db.jobOpportunity.create({ data: { userId: user.id, source: "MANUAL", stage: "SAVED", title: "Business Analyst", description: "ERP projects." } });
    const applied = await call(token, "set_job_stage", { jobId: job.id, stage: "APPLIED" });
    expect(applied.data.stage).toBe("APPLIED");
    expect(applied.data.appliedAt).not.toBeNull();
    const notes = await call(token, "update_job_notes", { jobId: job.id, notes: "HR call on Tuesday." });
    expect(notes.isError).toBe(false);
    const listed = await call(token, "list_jobs", { stage: "APPLIED" });
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]).not.toHaveProperty("description");

    const person = await call(token, "save_person", { fullName: "Nadia Berrada", jobTitle: "HR manager", status: "CONTACTED", followUpOn: "2026-12-01" });
    expect(person.isError).toBe(false);
    expect((await call(token, "list_people", { status: "CONTACTED" })).data.map((p: { fullName: string }) => p.fullName)).toEqual(["Nadia Berrada"]);
  });

  it("never reaches another user's data", async () => {
    const owner = await createUser();
    const other = await createUser();
    const otherPost = await createPost(other.id, { title: "Private", origin: "MANUAL", content: "Someone else's draft.", source: "MANUAL_EDIT" });
    const token = await tokenFor(owner.id, ["read", "write", "approve"]);

    expect((await call(token, "get_post", { postId: otherPost.id })).isError).toBe(true);
    expect((await call(token, "approve_post", { postId: otherPost.id, versionId: otherPost.currentVersionId! })).isError).toBe(true);
    expect((await call(token, "delete_post", { postId: otherPost.id })).isError).toBe(true);
    expect((await call(token, "list_posts", { filter: "all" })).data).toEqual([]);
    expect(await db.post.findUniqueOrThrow({ where: { id: otherPost.id } })).toMatchObject({ deletedAt: null, status: "DRAFT" });
  });

  it("respects the owner's policies: Manual only blocks agents, the default lets them work", async () => {
    const user = await createUser();
    const token = await tokenFor(user.id, ["read", "write"]);
    expect((await call(token, "create_post", { content: "A draft written by the agent." })).isError).toBe(false);

    await setPolicyMode(user.id, "SAVE_DRAFT", "MANUAL_ONLY");
    const blocked = await call(token, "create_post", { content: "Another draft." });
    expect(blocked.isError).toBe(true);
    expect(blocked.text).toMatch(/POLICY_BLOCKED: .*Manual only.*AI agents cannot/);
    expect(await db.post.count({ where: { userId: user.id } })).toBe(1);
  });

  it("reports invalid arguments plainly", async () => {
    const user = await createUser();
    const token = await tokenFor(user.id, ["read", "write"]);
    const bad = await call(token, "set_job_stage", { jobId: "x", stage: "HIRED" });
    expect(bad.isError).toBe(true);
    expect(bad.text).toMatch(/stage|Invalid/i);
  });
});
