"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { checkAnthropic } from "@/services/integrations";
import { confirmOwnership, disconnect, runHealthCheck } from "@/services/linkedin-connection";
import { deleteSandboxTestPost, publishSandboxTestPost } from "@/services/sandbox-test";

export async function confirmOwnershipAction(input: { accountId: string }) {
  return runAction(async (user) => {
    await confirmOwnership(user.id, z.object({ accountId: z.string().min(1).max(64) }).parse(input).accountId);
  });
}

export async function linkedinHealthCheckAction() {
  return runAction(async (user) => runHealthCheck(user.id));
}

export async function disconnectLinkedInAction() {
  return runAction(async (user) => disconnect(user.id));
}

export async function checkAnthropicAction() {
  return runAction(async (user) => checkAnthropic(user.id));
}

export async function sandboxTestPostAction(input: { confirmation: string }) {
  return runAction(async (user) => {
    const res = await publishSandboxTestPost(user.id, z.string().max(40).parse(input.confirmation));
    return { url: res.url, api: res.api };
  });
}

export async function deleteSandboxTestPostAction() {
  return runAction(async (user) => deleteSandboxTestPost(user.id), { message: "Test post deleted on LinkedIn." });
}
