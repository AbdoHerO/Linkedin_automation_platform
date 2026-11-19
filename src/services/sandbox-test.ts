import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { LinkedInApiError } from "@/lib/linkedin/errors";
import { createPostViaPostsApi, createTextPostViaUgcApi, deletePost } from "@/lib/linkedin/posts-api";
import { getAccessToken } from "@/lib/linkedin/token-store";
import { getConnectionStatus, getPersonalAccount } from "@/services/linkedin-connection";
import { enforceRateLimit } from "@/lib/rate-limit";

/**
 * Manual publishing verification without an unwanted public post.
 * LinkedIn has no member sandbox, so the safest real test is a CONNECTIONS-only post that the
 * owner deletes right after checking it. Owner-initiated only (typed confirmation), never automated.
 */

export const TEST_CONFIRMATION = "PUBLISH TEST POST";
const TEST_TEXT = "Test post from my LinkedIn assistant (connections only). It will be deleted in a moment.";

export async function publishSandboxTestPost(userId: string, confirmation: string) {
  if (confirmation !== TEST_CONFIRMATION) throw new AppError("VALIDATION", `Type "${TEST_CONFIRMATION}" to confirm.`);
  await enforceRateLimit(`sandbox:${userId}`, 3, 24 * 3600, "test posts today");
  const status = await getConnectionStatus(userId);
  if (!status.canPublish) throw new AppError("PERMISSION_RESTRICTED", status.issues.join(" ") || "Connect LinkedIn first.");
  const account = (await getPersonalAccount(userId))!;
  const token = await getAccessToken(account.id);
  const settings = await db.userSettings.findUnique({ where: { userId } });

  let result;
  try {
    result =
      settings?.linkedinPublishApi === "UGC"
        ? await createTextPostViaUgcApi({ token, authorUrn: account.memberUrn, text: TEST_TEXT, visibility: "CONNECTIONS" })
        : await createPostViaPostsApi({ token, authorUrn: account.memberUrn, text: TEST_TEXT, visibility: "CONNECTIONS" });
  } catch (error) {
    if (error instanceof LinkedInApiError && error.kind === "PERMISSION_DENIED" && settings?.linkedinPublishApi !== "UGC" && (settings?.ugcFallbackOnDenied ?? true)) {
      result = await createTextPostViaUgcApi({ token, authorUrn: account.memberUrn, text: TEST_TEXT, visibility: "CONNECTIONS" });
    } else if (error instanceof LinkedInApiError) {
      await audit({ userId, action: "sandbox.test_post_failed", entityType: "ConnectedAccount", entityId: account.id, metadata: { kind: error.kind, status: error.status } });
      throw new AppError("PROVIDER_ERROR", error.message);
    } else {
      throw error;
    }
  }
  await db.integration.upsert({
    where: { userId_type: { userId, type: "LINKEDIN" } },
    create: { userId, type: "LINKEDIN", enabled: true, status: "OPERATIONAL", config: { lastTestPost: { urn: result.urn, url: result.url, api: result.api, at: new Date().toISOString() } } as Prisma.InputJsonValue },
    update: { status: "OPERATIONAL", lastCheckedAt: new Date(), lastError: null, config: { lastTestPost: { urn: result.urn, url: result.url, api: result.api, at: new Date().toISOString() } } as Prisma.InputJsonValue },
  });
  await audit({ userId, action: "sandbox.test_post_published", entityType: "ConnectedAccount", entityId: account.id, metadata: { urn: result.urn, api: result.api } });
  return result;
}

export async function deleteSandboxTestPost(userId: string) {
  const integration = await db.integration.findUnique({ where: { userId_type: { userId, type: "LINKEDIN" } } });
  const test = (integration?.config as { lastTestPost?: { urn: string } } | null)?.lastTestPost;
  if (!test?.urn) throw new AppError("NOT_FOUND", "No test post to delete.");
  const account = await getPersonalAccount(userId);
  if (!account) throw new AppError("PERMISSION_RESTRICTED", "LinkedIn is not connected.");
  const token = await getAccessToken(account.id);
  try {
    await deletePost({ token, urn: test.urn });
  } catch (error) {
    if (error instanceof LinkedInApiError) throw new AppError("PROVIDER_ERROR", `${error.message} You can delete it on LinkedIn directly.`);
    throw error;
  }
  await db.integration.update({ where: { userId_type: { userId, type: "LINKEDIN" } }, data: { config: { lastTestPost: null } as Prisma.InputJsonValue } });
  await audit({ userId, action: "sandbox.test_post_deleted", entityType: "ConnectedAccount", entityId: account.id, metadata: { urn: test.urn } });
}

export async function getLastTestPost(userId: string) {
  const integration = await db.integration.findUnique({ where: { userId_type: { userId, type: "LINKEDIN" } } });
  return ((integration?.config as { lastTestPost?: { urn: string; url: string; api: string; at: string } | null } | null)?.lastTestPost ?? null);
}
