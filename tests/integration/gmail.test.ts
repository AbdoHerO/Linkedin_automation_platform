import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { POST } from "@/app/api/mcp/route";
import { db } from "@/lib/db";
import { __setGoogleFetchForTests, GMAIL_SEND_SCOPE } from "@/lib/google/oauth";
import { createApiToken } from "@/services/api-tokens";
import { sendEmail } from "@/services/email";
import { beginGoogleAuthorization, completeGoogleAuthorization, disconnectGoogle, getGmailAccess, getGoogleStatus } from "@/services/google-connection";
import { setPolicyMode } from "@/services/policies";

import { createUser } from "../helpers/db";

/** A fake Google: OAuth token endpoint, userinfo, revoke and the Gmail send API. No test ever reaches Google. */
interface FakeGoogle {
  calls: Array<{ url: string; body: string }>;
  sent: string[];
  scope: string;
  sub: string;
  email: string;
  sendStatus: number;
  refreshError: string | null;
}
let fake: FakeGoogle;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  process.env.GOOGLE_CLIENT_ID = "test-google-client-id-000000000000.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
  fake = { calls: [], sent: [], scope: `openid https://www.googleapis.com/auth/userinfo.email ${GMAIL_SEND_SCOPE}`, sub: "g-sub-1", email: "sara.demo@gmail.com", sendStatus: 200, refreshError: null };
  __setGoogleFetchForTests(async (url, init) => {
    const body = typeof init?.body === "string" ? init.body : "";
    fake.calls.push({ url, body });
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      const params = new URLSearchParams(body);
      if (params.get("grant_type") === "refresh_token") {
        if (fake.refreshError) return json({ error: fake.refreshError }, 400);
        return json({ access_token: "access-refreshed", expires_in: 3599, scope: fake.scope, token_type: "Bearer" });
      }
      return json({ access_token: "access-1", expires_in: 3599, refresh_token: "refresh-1", scope: fake.scope, token_type: "Bearer" });
    }
    if (url.startsWith("https://openidconnect.googleapis.com/v1/userinfo")) return json({ sub: fake.sub, email: fake.email, email_verified: true, name: "Sara Démo" });
    if (url.startsWith("https://oauth2.googleapis.com/revoke")) return json({});
    if (url.startsWith("https://gmail.googleapis.com/gmail/v1/users/me/messages/send")) {
      fake.sent.push(JSON.parse(body).raw);
      return fake.sendStatus === 200 ? json({ id: `msg-${fake.sent.length}`, threadId: "thread-1", labelIds: ["SENT"] }) : json({ error: { message: "Insufficient Permission", status: "PERMISSION_DENIED" } }, fake.sendStatus);
    }
    throw new Error(`unexpected request ${url}`);
  });
});

afterEach(() => {
  __setGoogleFetchForTests(null);
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
});

async function connect(userId: string) {
  const { state, url } = await beginGoogleAuthorization(userId);
  const outcome = await completeGoogleAuthorization({ userId, stateFromQuery: state, stateFromCookie: state, code: "auth-code", error: null });
  return { url, outcome };
}

const decode = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");

describe("Gmail connection", () => {
  it("asks only for identity and gmail.send, with offline access, and stores the tokens encrypted", async () => {
    const user = await createUser();
    const { url, outcome } = await connect(user.id);
    const auth = new URL(url);
    expect(auth.origin + auth.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(auth.searchParams.get("scope")).toBe(`openid email profile ${GMAIL_SEND_SCOPE}`);
    expect(auth.searchParams.get("access_type")).toBe("offline");
    expect(auth.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/integrations/google/callback");
    expect(outcome).toEqual({ kind: "connected", email: "sara.demo@gmail.com" });

    const status = await getGoogleStatus(user.id);
    expect(status).toMatchObject({ configured: true, connected: true, canSend: true, email: "sara.demo@gmail.com" });
    const cred = await db.oAuthCredential.findFirstOrThrow({ where: { connectedAccount: { userId: user.id, provider: "GOOGLE" } } });
    expect(cred.accessTokenEnc).not.toContain("access-1");
    expect(cred.refreshTokenEnc).not.toContain("refresh-1");
    // The LinkedIn side is untouched.
    expect(await db.connectedAccount.count({ where: { userId: user.id, provider: "LINKEDIN" } })).toBe(0);
  });

  it("refuses a state mismatch, a missing send permission, and a Google account used by another user", async () => {
    const user = await createUser();
    const { state } = await beginGoogleAuthorization(user.id);
    expect(await completeGoogleAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: "other", code: "x", error: null })).toMatchObject({ kind: "error", code: "state_mismatch" });

    fake.scope = "openid https://www.googleapis.com/auth/userinfo.email";
    const noSend = await connect(user.id);
    expect(noSend.outcome).toMatchObject({ kind: "error", code: "scope_missing" });
    expect(fake.calls.some((c) => c.url.startsWith("https://oauth2.googleapis.com/revoke"))).toBe(true);
    expect((await getGoogleStatus(user.id)).connected).toBe(false);

    fake.scope = `openid ${GMAIL_SEND_SCOPE}`;
    await connect(user.id);
    const other = await createUser();
    expect((await connect(other.id)).outcome).toMatchObject({ kind: "error", code: "account_in_use" });
  });

  it("refreshes an expired access token, and asks to reconnect when Google revoked it", async () => {
    const user = await createUser();
    await connect(user.id);
    await db.oAuthCredential.updateMany({ where: { connectedAccount: { userId: user.id } }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await getGmailAccess(user.id)).accessToken).toBe("access-refreshed");

    await db.oAuthCredential.updateMany({ where: { connectedAccount: { userId: user.id } }, data: { expiresAt: new Date(Date.now() - 1000) } });
    fake.refreshError = "invalid_grant";
    await expect(getGmailAccess(user.id)).rejects.toThrow(/Reconnect Gmail/);
    expect(await getGoogleStatus(user.id)).toMatchObject({ connected: true, canSend: false, status: "REVOKED" });
  });

  it("disconnects: revokes at Google and deletes the tokens", async () => {
    const user = await createUser();
    await connect(user.id);
    expect(await disconnectGoogle(user.id)).toMatchObject({ disconnected: true, revokedAtGoogle: true });
    expect(await db.oAuthCredential.count({ where: { connectedAccount: { userId: user.id } } })).toBe(0);
    expect((await getGoogleStatus(user.id)).connected).toBe(false);
  });
});

describe("Sending email", () => {
  it("sends a UTF-8 message with an attachment from the user's address, logs it and marks the job applied", async () => {
    const user = await createUser();
    await connect(user.id);
    const job = await db.jobOpportunity.create({ data: { userId: user.id, source: "MANUAL", stage: "SAVED", title: "Chef de projet", description: "Ad" } });

    const res = await sendEmail(
      { userId: user.id, actor: "USER" },
      {
        to: "rh@medina.example.com, RH@medina.example.com",
        subject: "Candidature : Chef de projet — Médina",
        body: "Bonjour,\nVeuillez trouver ma candidature.\n\nSara",
        attachments: [{ filename: "CV Sara.pdf", mimeType: "application/pdf", data: Buffer.from("%PDF-1.4 fake") }],
        jobId: job.id,
        markApplied: true,
      },
    );
    expect(res).toMatchObject({ from: "sara.demo@gmail.com", gmailMessageId: "msg-1", threadId: "thread-1", markedApplied: true });
    const mime = decode(fake.sent[0]);
    expect(mime).toContain("From: =?UTF-8?B?");
    expect(mime).toContain("<sara.demo@gmail.com>");
    expect(mime).toContain("To: rh@medina.example.com\r\n"); // de-duplicated, lower-cased
    expect(mime).toMatch(/Subject: =\?UTF-8\?B\?/);
    expect(mime).toContain('Content-Disposition: attachment; filename="CV Sara.pdf"');
    expect(mime).toContain(Buffer.from("Bonjour,\r\nVeuillez trouver ma candidature.\r\n\r\nSara").toString("base64"));

    const row = await db.emailMessage.findFirstOrThrow({ where: { userId: user.id } });
    expect(row).toMatchObject({ status: "SENT", jobId: job.id, sentBy: "USER", to: ["rh@medina.example.com"], attachmentNames: ["CV Sara.pdf"] });
    expect((await db.jobOpportunity.findUniqueOrThrow({ where: { id: job.id } })).stage).toBe("APPLIED");
    const log = await db.auditLog.findFirstOrThrow({ where: { userId: user.id, action: "email.sent" } });
    expect(JSON.stringify(log.metadata)).not.toContain("rh@"); // recipients' addresses are not logged, only domains
    expect(log.metadata).toMatchObject({ domains: ["medina.example.com"], attachments: 1 });
  });

  it("refuses bad input, placeholders, a disabled policy, another user's job, and a missing connection", async () => {
    const user = await createUser();
    await expect(sendEmail({ userId: user.id, actor: "USER" }, { to: "a@b.co", subject: "Hi", body: "Hello" })).rejects.toThrow(/Gmail is not connected/);
    await connect(user.id);
    await expect(sendEmail({ userId: user.id, actor: "USER" }, { to: "not-an-email", subject: "Hi", body: "Hello" })).rejects.toThrow(/Not a valid email/);
    await expect(sendEmail({ userId: user.id, actor: "USER" }, { to: "a@b.co", subject: "Hi", body: "I bring {{your result}}" })).rejects.toThrow(/placeholders/);
    await expect(sendEmail({ userId: user.id, actor: "USER" }, { to: "a@b.co\r\nBcc: x@evil.co", subject: "Hi", body: "Hello" })).rejects.toThrow(/Not a valid email/);

    const other = await createUser();
    const theirJob = await db.jobOpportunity.create({ data: { userId: other.id, source: "MANUAL", stage: "SAVED", title: "X", description: "Y" } });
    await expect(sendEmail({ userId: user.id, actor: "USER" }, { to: "a@b.co", subject: "Hi", body: "Hello", jobId: theirJob.id })).rejects.toThrow(/Job not found/);

    await setPolicyMode(user.id, "SEND_EMAIL", "DISABLED");
    await expect(sendEmail({ userId: user.id, actor: "USER" }, { to: "a@b.co", subject: "Hi", body: "Hello" })).rejects.toThrow(/disabled/i);
    expect(fake.sent).toHaveLength(0);
  });

  it("records a refused send as FAILED with Gmail's reason", async () => {
    const user = await createUser();
    await connect(user.id);
    fake.sendStatus = 403;
    await expect(sendEmail({ userId: user.id, actor: "USER" }, { to: "a@b.co", subject: "Hi", body: "Hello" })).rejects.toThrow(/Gmail refused the message \(HTTP 403/);
    expect(await db.emailMessage.findFirstOrThrow({ where: { userId: user.id } })).toMatchObject({ status: "FAILED" });
  });
});

describe("Sending email through the MCP server", () => {
  async function rpc(token: string, method: string, params: Record<string, unknown> = {}) {
    const res = await POST(
      new Request("http://localhost/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${token}` },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
    return res.json();
  }

  it("is off by default (Manual only), needs the Email permission, and works once the owner allows it", async () => {
    const user = await createUser();
    await connect(user.id);
    const plain = (await createApiToken(user.id, { name: "No email", scopes: ["read", "write"], expiresInDays: 30 })).token;
    const tools = (await rpc(plain, "tools/list")).result.tools.map((t: { name: string }) => t.name);
    expect(tools).toContain("list_emails");
    expect(tools).not.toContain("send_email");

    const mailer = (await createApiToken(user.id, { name: "Mailer", scopes: ["read", "email"], expiresInDays: 30 })).token;
    const args = { to: ["rh@medina.example.com"], subject: "Candidature", body: "Bonjour,\nMa candidature.\nSara" };
    const blocked = await rpc(mailer, "tools/call", { name: "send_email", arguments: args });
    expect(blocked.result.isError).toBe(true);
    expect(blocked.result.content[0].text).toMatch(/POLICY_BLOCKED: .*Manual only/);
    expect(fake.sent).toHaveLength(0);

    await setPolicyMode(user.id, "SEND_EMAIL", "AUTOMATIC");
    const ok = await rpc(mailer, "tools/call", { name: "send_email", arguments: args });
    expect(ok.result.isError).toBeFalsy();
    expect(JSON.parse(ok.result.content[0].text)).toMatchObject({ from: "sara.demo@gmail.com" });
    expect(await db.emailMessage.findFirstOrThrow({ where: { userId: user.id } })).toMatchObject({ sentBy: "AGENT", status: "SENT" });
    expect(await db.auditLog.count({ where: { userId: user.id, actorType: "AGENT", action: "mcp.send_email" } })).toBe(1);
  });
});
