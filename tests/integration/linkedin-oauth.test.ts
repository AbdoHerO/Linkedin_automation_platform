import { afterEach, describe, expect, it } from "vitest";

import { sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { beginAuthorization, completeAuthorization, confirmOwnership, disconnect, getConnectionStatus } from "@/services/linkedin-connection";

import { createUser } from "../helpers/db";
import { mockLinkedIn } from "../helpers/linkedin-mock";

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

function mockTokenAndIdentity(sub = "member-1") {
  const mock = mockLinkedIn((call) => {
    if (call.url.includes("/oauth/v2/accessToken")) {
      return { status: 200, body: { access_token: "AQX_secret_access_token_value", expires_in: 5184000, scope: "openid,profile,email,w_member_social" } };
    }
    if (call.url.includes("/v2/userinfo")) {
      return { status: 200, body: { sub, name: "Abdo Test", email: "member@example.com", email_verified: true, picture: "https://media.example/p.jpg" } };
    }
    return { status: 404 };
  });
  restore = mock.restore;
  return mock;
}

describe("LinkedIn OAuth 2.0 authorization code flow (Part 7)", () => {
  it("creates a hashed single-use state and an authorization URL with exactly the configured scopes", async () => {
    const user = await createUser();
    const { state, url } = await beginAuthorization(user.id, "CONNECT");
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe("https://www.linkedin.com/oauth/v2/authorization");
    expect(parsed.searchParams.get("response_type")).toBe("code");
    expect(parsed.searchParams.get("scope")).toBe("openid profile email w_member_social");
    expect(parsed.searchParams.get("state")).toBe(state);
    const row = await db.oAuthState.findUniqueOrThrow({ where: { stateHash: sha256Hex(state) } });
    expect(row.userId).toBe(user.id);
    const raw = await db.oAuthState.findFirst({ where: { stateHash: state } });
    expect(raw).toBeNull(); // the raw state is never stored
  });

  it("rejects a state that does not match the cookie (CSRF)", async () => {
    const user = await createUser();
    const { state } = await beginAuthorization(user.id, "CONNECT");
    const outcome = await completeAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: "different", code: "c", error: null, errorDescription: null });
    expect(outcome).toMatchObject({ kind: "error", code: "state_mismatch" });
  });

  it("rejects reused or foreign states", async () => {
    const user = await createUser();
    const other = await createUser();
    const { state } = await beginAuthorization(user.id, "CONNECT");
    mockTokenAndIdentity();
    const foreign = await completeAuthorization({ userId: other.id, stateFromQuery: state, stateFromCookie: state, code: "c", error: null, errorDescription: null });
    expect(foreign).toMatchObject({ kind: "error", code: "state_invalid" });
    const first = await completeAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: state, code: "c", error: null, errorDescription: null });
    expect(first.kind).toBe("connected");
    const reused = await completeAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: state, code: "c", error: null, errorDescription: null });
    expect(reused).toMatchObject({ kind: "error", code: "state_invalid" });
  });

  it("handles denied authorization from LinkedIn", async () => {
    const user = await createUser();
    const { state } = await beginAuthorization(user.id, "CONNECT");
    const outcome = await completeAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: state, code: null, error: "user_cancelled_authorize", errorDescription: "The user cancelled" });
    expect(outcome.kind).toBe("cancelled");
  });

  it("handles provider errors during the token exchange", async () => {
    const user = await createUser();
    const { state } = await beginAuthorization(user.id, "CONNECT");
    const mock = mockLinkedIn(() => ({ status: 400, body: { error: "invalid_request", error_description: "Unable to retrieve access token" } }));
    restore = mock.restore;
    const outcome = await completeAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: state, code: "bad", error: null, errorDescription: null });
    expect(outcome.kind).toBe("error");
    expect(await db.connectedAccount.count()).toBe(0);
  });

  it("stores tokens encrypted, records identity and requires ownership confirmation", async () => {
    const user = await createUser();
    const { state } = await beginAuthorization(user.id, "CONNECT");
    mockTokenAndIdentity("member-xyz");
    const outcome = await completeAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: state, code: "c", error: null, errorDescription: null });
    expect(outcome).toMatchObject({ kind: "connected", needsOwnershipConfirmation: true });

    const account = await db.connectedAccount.findFirstOrThrow({ where: { userId: user.id } });
    expect(account.memberUrn).toBe("urn:li:person:member-xyz");
    const credential = await db.oAuthCredential.findUniqueOrThrow({ where: { connectedAccountId: account.id } });
    expect(credential.accessTokenEnc.startsWith("enc:v1:")).toBe(true);
    expect(credential.accessTokenEnc).not.toContain("AQX_secret_access_token_value");

    let status = await getConnectionStatus(user.id);
    expect(status.canPublish).toBe(false);
    await confirmOwnership(user.id, account.id);
    status = await getConnectionStatus(user.id);
    expect(status.canPublish).toBe(true);

    const logs = await db.auditLog.findMany({ where: { userId: user.id } });
    expect(JSON.stringify(logs)).not.toContain("AQX_secret_access_token_value");
  });

  it("prevents ownership confusion: another user's account and a different account on reconnect", async () => {
    const a = await createUser();
    const b = await createUser();
    const s1 = await beginAuthorization(a.id, "CONNECT");
    mockTokenAndIdentity("shared-member");
    await completeAuthorization({ userId: a.id, stateFromQuery: s1.state, stateFromCookie: s1.state, code: "c", error: null, errorDescription: null });

    const s2 = await beginAuthorization(b.id, "CONNECT");
    const taken = await completeAuthorization({ userId: b.id, stateFromQuery: s2.state, stateFromCookie: s2.state, code: "c", error: null, errorDescription: null });
    expect(taken).toMatchObject({ kind: "error", code: "account_in_use" });

    restore?.();
    const s3 = await beginAuthorization(a.id, "RECONNECT");
    mockTokenAndIdentity("someone-else");
    const different = await completeAuthorization({ userId: a.id, stateFromQuery: s3.state, stateFromCookie: s3.state, code: "c", error: null, errorDescription: null });
    expect(different).toMatchObject({ kind: "error", code: "different_account" });
  });

  it("reports token expiry and supports disconnect (tokens deleted)", async () => {
    const user = await createUser();
    const { state } = await beginAuthorization(user.id, "CONNECT");
    mockTokenAndIdentity();
    await completeAuthorization({ userId: user.id, stateFromQuery: state, stateFromCookie: state, code: "c", error: null, errorDescription: null });
    const account = await db.connectedAccount.findFirstOrThrow({ where: { userId: user.id } });
    await db.connectedAccount.update({ where: { id: account.id }, data: { expiresAt: new Date(Date.now() - 1000), ownershipConfirmedAt: new Date() } });
    const status = await getConnectionStatus(user.id);
    expect(status.status).toBe("EXPIRED");
    expect(status.canPublish).toBe(false);

    await disconnect(user.id);
    expect(await db.oAuthCredential.count({ where: { connectedAccountId: account.id } })).toBe(0);
    expect((await db.connectedAccount.findUniqueOrThrow({ where: { id: account.id } })).status).toBe("DISCONNECTED");
  });
});
