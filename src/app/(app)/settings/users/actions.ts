"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { getAppUrl } from "@/lib/env";
import { createInvite, revokeInvite, setUserDisabled, setUserRole } from "@/services/user-admin";

const id = z.string().trim().min(1).max(64);

/** Returns the one-time invitation link (shown once to the admin). */
export async function inviteUserAction(input: { name: string; email: string; role: "ADMIN" | "MEMBER" }) {
  return runAction(async (user) => {
    const data = z.object({ name: z.string().trim().min(1).max(120), email: z.string().trim().email().max(254), role: z.enum(["ADMIN", "MEMBER"]) }).parse(input);
    const res = await createInvite(user.id, data);
    return { link: `${getAppUrl()}/invite/${res.token}`, expiresAt: res.expiresAt.toISOString() };
  });
}

export async function revokeInviteAction(input: { id: string }) {
  return runAction(async (user) => revokeInvite(user.id, id.parse(input.id)), { message: "Invitation revoked." });
}

export async function setUserDisabledAction(input: { id: string; disabled: boolean }) {
  return runAction(async (user) => {
    const data = z.object({ id, disabled: z.boolean() }).parse(input);
    return setUserDisabled(user.id, data.id, data.disabled);
  }, { message: input.disabled ? "Account disabled: signed out and its tokens stop working." : "Account enabled." });
}

export async function setUserRoleAction(input: { id: string; role: "ADMIN" | "MEMBER" }) {
  return runAction(async (user) => {
    const data = z.object({ id, role: z.enum(["ADMIN", "MEMBER"]) }).parse(input);
    return setUserRole(user.id, data.id, data.role);
  }, { message: "Role updated." });
}
