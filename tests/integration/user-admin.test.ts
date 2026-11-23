import { describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { authenticateApiToken, createApiToken } from "@/services/api-tokens";
import { acceptInvite, createInvite, getInviteByToken, listUsers, revokeInvite, setUserDisabled, setUserRole } from "@/services/user-admin";

import { createUser } from "../helpers/db";

const STRONG = "Correct-Horse-42!";

async function owner() {
  const u = await createUser();
  return db.user.update({ where: { id: u.id }, data: { role: "OWNER" } });
}

describe("multi-user: invitations", () => {
  it("an invited person gets a separate account with their own settings and policies", async () => {
    const admin = await owner();
    const invite = await createInvite(admin.id, { name: "Yasmine", email: "Yasmine@Example.com", role: "MEMBER" });
    expect(invite.token.length).toBeGreaterThan(30);
    expect(await getInviteByToken(invite.token)).toMatchObject({ name: "Yasmine", email: "yasmine@example.com", role: "MEMBER" });

    const created = await acceptInvite({ token: invite.token, name: "Yasmine B.", password: STRONG });
    const member = await db.user.findUniqueOrThrow({ where: { id: created.id }, include: { settings: true, actionPolicies: true, memberships: true } });
    expect(member).toMatchObject({ email: "yasmine@example.com", name: "Yasmine B.", role: "MEMBER", disabledAt: null });
    expect(member.settings).not.toBeNull();
    expect(member.actionPolicies.length).toBeGreaterThan(0);
    expect(member.memberships).toHaveLength(1);

    // One-time link.
    expect(await getInviteByToken(invite.token)).toBeNull();
    await expect(acceptInvite({ token: invite.token, name: "Again", password: STRONG })).rejects.toThrow(/invalid or has expired/);
    expect((await listUsers(admin.id)).map((u) => u.email)).toEqual([admin.email, "yasmine@example.com"]);
  });

  it("refuses weak passwords, existing emails, expired or revoked links, and members who try to invite", async () => {
    const admin = await owner();
    const first = await createInvite(admin.id, { name: "A", email: "a@example.com", role: "MEMBER" });
    await expect(acceptInvite({ token: first.token, name: "A", password: "short" })).rejects.toThrow(/at least/);
    await expect(createInvite(admin.id, { name: "Me", email: admin.email, role: "MEMBER" })).rejects.toThrow(/already has an account/);

    await revokeInvite(admin.id, first.id);
    expect(await getInviteByToken(first.token)).toBeNull();

    const second = await createInvite(admin.id, { name: "B", email: "b@example.com", role: "MEMBER" });
    await db.userInvite.update({ where: { id: second.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await getInviteByToken(second.token)).toBeNull();

    const third = await createInvite(admin.id, { name: "C", email: "c@example.com", role: "MEMBER" });
    const member = await acceptInvite({ token: third.token, name: "C", password: STRONG });
    await expect(createInvite(member.id, { name: "D", email: "d@example.com", role: "MEMBER" })).rejects.toThrow(/Only the owner or an admin/);
    await expect(listUsers(member.id)).rejects.toThrow(/Only the owner or an admin/);
  });

  it("a newer invite for the same email replaces the pending one", async () => {
    const admin = await owner();
    const a = await createInvite(admin.id, { name: "Sam", email: "sam@example.com", role: "MEMBER" });
    const b = await createInvite(admin.id, { name: "Sam", email: "sam@example.com", role: "MEMBER" });
    expect(await getInviteByToken(a.token)).toBeNull();
    expect(await getInviteByToken(b.token)).not.toBeNull();
  });
});

describe("multi-user: roles and disabling", () => {
  it("only the owner invites admins and changes roles; the owner cannot be disabled", async () => {
    const admin = await owner();
    const inv = await createInvite(admin.id, { name: "Ali", email: "ali@example.com", role: "ADMIN" });
    const ali = await acceptInvite({ token: inv.token, name: "Ali", password: STRONG });
    expect((await db.user.findUniqueOrThrow({ where: { id: ali.id } })).role).toBe("ADMIN");

    // An admin can invite members, not admins, and cannot touch the owner.
    await expect(createInvite(ali.id, { name: "X", email: "x@example.com", role: "ADMIN" })).rejects.toThrow(/Only the owner can invite admins/);
    await expect(setUserDisabled(ali.id, admin.id, true)).rejects.toThrow(/owner account cannot be disabled/);
    await expect(setUserRole(ali.id, admin.id, "MEMBER")).rejects.toThrow(/Only the owner can change roles/);
    await expect(setUserDisabled(admin.id, admin.id, true)).rejects.toThrow(/your own account/);

    await setUserRole(admin.id, ali.id, "MEMBER");
    expect((await db.user.findUniqueOrThrow({ where: { id: ali.id } })).role).toBe("MEMBER");
  });

  it("disabling an account cuts its agent tokens; enabling restores them", async () => {
    const admin = await owner();
    const inv = await createInvite(admin.id, { name: "Lina", email: "lina@example.com", role: "MEMBER" });
    const lina = await acceptInvite({ token: inv.token, name: "Lina", password: STRONG });
    const { token } = await createApiToken(lina.id, { name: "Agent", scopes: ["read"], expiresInDays: 30 });
    expect(await authenticateApiToken(token)).toMatchObject({ userId: lina.id });

    await setUserDisabled(admin.id, lina.id, true);
    expect(await authenticateApiToken(token)).toBeNull();
    await setUserDisabled(admin.id, lina.id, false);
    expect(await authenticateApiToken(token)).toMatchObject({ userId: lina.id });

    const audit = await db.auditLog.findMany({ where: { userId: admin.id, action: { in: ["user.disabled", "user.enabled", "user.invited"] } } });
    expect(audit.map((a) => a.action).sort()).toEqual(["user.disabled", "user.enabled", "user.invited"]);
  });
});
