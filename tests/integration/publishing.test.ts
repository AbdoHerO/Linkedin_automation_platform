import { afterEach, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { publishPost, resolveUnknownAttempt } from "@/services/publishing";
import { setPolicyMode } from "@/services/policies";
import { createPost } from "@/services/posts";

import { connectLinkedIn, createUser } from "../helpers/db";
import { mockLinkedIn } from "../helpers/linkedin-mock";
import { makeApprovedPost } from "../helpers/posts";

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
});

function okPosts() {
  const mock = mockLinkedIn((call) => {
    if (call.url.endsWith("/rest/posts") && call.method === "POST") {
      return { status: 201, headers: { "x-restli-id": "urn:li:share:7000000000000000001" } };
    }
    return { status: 404, body: { message: "unexpected call" } };
  });
  restore = mock.restore;
  return mock;
}

describe("official LinkedIn publishing (Module 7) with approval gates", () => {
  it("publishes an approved post through the Posts API with version headers and escaped commentary", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id, { sub: "abc123" });
    const { post } = await makeApprovedPost(user.id, "Shipping (fast) matters_more.\n\nWhat would you cut?");
    const mock = okPosts();

    const result = await publishPost(user.id, post.id, { trigger: "USER", confirmed: true });
    expect(result.alreadyPublished).toBe(false);
    expect(mock.calls).toHaveLength(1);
    const call = mock.calls[0];
    expect(call.headers["linkedin-version"]).toMatch(/^\d{6}$/);
    expect(call.headers["x-restli-protocol-version"]).toBe("2.0.0");
    expect(call.headers.authorization).toBe("Bearer test-access-token-value-123456");
    const body = call.body as { author: string; commentary: string; lifecycleState: string };
    expect(body.author).toBe("urn:li:person:abc123");
    expect(body.lifecycleState).toBe("PUBLISHED");
    expect(body.commentary).toContain("Shipping \\(fast\\) matters\\_more.");
    expect(body.commentary).toContain("{hashtag|\\#|shipping}");

    const saved = await db.post.findUniqueOrThrow({ where: { id: post.id } });
    expect(saved.status).toBe("PUBLISHED");
    expect(saved.linkedinPostUrn).toBe("urn:li:share:7000000000000000001");
    expect(saved.linkedinPostUrl).toBe("https://www.linkedin.com/feed/update/urn:li:share:7000000000000000001/");
  });

  it("never publishes the same approved version twice (idempotency)", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id);
    const { post } = await makeApprovedPost(user.id);
    const mock = okPosts();
    await publishPost(user.id, post.id, { trigger: "USER", confirmed: true });
    const second = await publishPost(user.id, post.id, { trigger: "USER", confirmed: true });
    expect(second.alreadyPublished).toBe(true);
    expect(mock.calls).toHaveLength(1);
  });

  it("prevents duplicate publishing under concurrent requests", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id);
    const { post } = await makeApprovedPost(user.id);
    const mock = okPosts();
    const results = await Promise.allSettled([
      publishPost(user.id, post.id, { trigger: "USER", confirmed: true }),
      publishPost(user.id, post.id, { trigger: "USER", confirmed: true }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(mock.calls).toHaveLength(1);
  });

  it("refuses unapproved content and requires confirmation for publish-now", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id);
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "draft only", source: "MANUAL_EDIT" });
    const mock = okPosts();
    await expect(publishPost(user.id, post.id, { trigger: "USER", confirmed: true })).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });
    const { post: approved } = await makeApprovedPost(user.id);
    await expect(publishPost(user.id, approved.id, { trigger: "USER" })).rejects.toBeInstanceOf(AppError);
    expect(mock.calls).toHaveLength(0);
  });

  it("blocks publishing when ownership is not confirmed or the token expired", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id, { ownershipConfirmed: false });
    const { post } = await makeApprovedPost(user.id);
    const mock = okPosts();
    await expect(publishPost(user.id, post.id, { trigger: "USER", confirmed: true })).rejects.toBeInstanceOf(AppError);

    const other = await createUser();
    await connectLinkedIn(other.id, { expiresInDays: -1 });
    const { post: p2 } = await makeApprovedPost(other.id);
    await expect(publishPost(other.id, p2.id, { trigger: "USER", confirmed: true })).rejects.toBeInstanceOf(AppError);
    expect(mock.calls).toHaveLength(0);
  });

  it("blocks automated publishing unless the policy AND the workflow explicitly allow it", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id);
    const { post } = await makeApprovedPost(user.id);
    const mock = okPosts();
    await expect(publishPost(user.id, post.id, { trigger: "WORKFLOW", scheduledBy: "WORKFLOW" })).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });
    await setPolicyMode(user.id, "PUBLISH_POST", "DISABLED");
    await expect(publishPost(user.id, post.id, { trigger: "USER", confirmed: true })).rejects.toBeInstanceOf(AppError);
    expect(mock.calls).toHaveLength(0);
  });

  it("marks ambiguous failures UNKNOWN and blocks blind retries until the owner resolves them", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id);
    const { post } = await makeApprovedPost(user.id);
    const mock = mockLinkedIn(() => ({ status: 503, body: { message: "upstream" } }));
    restore = mock.restore;
    await expect(publishPost(user.id, post.id, { trigger: "USER", confirmed: true })).rejects.toBeInstanceOf(AppError);
    const attempt = await db.publishingAttempt.findFirstOrThrow({ where: { postId: post.id } });
    expect(attempt.status).toBe("UNKNOWN");
    await expect(publishPost(user.id, post.id, { trigger: "USER", confirmed: true })).rejects.toBeInstanceOf(AppError);
    expect(mock.calls).toHaveLength(1);

    await resolveUnknownAttempt(user.id, attempt.id, { published: false });
    mock.restore();
    const ok = okPosts();
    await publishPost(user.id, post.id, { trigger: "USER", confirmed: true });
    expect(ok.calls).toHaveLength(1);
  });

  it("falls back to the documented ugcPosts API for text posts when the Posts API returns 403", async () => {
    const user = await createUser();
    await connectLinkedIn(user.id, { sub: "member9" });
    const { post } = await makeApprovedPost(user.id, "Plain text post.");
    const mock = mockLinkedIn((call) => {
      if (call.url.endsWith("/rest/posts")) return { status: 403, body: { message: "Not enough permissions", code: "ACCESS_DENIED" } };
      if (call.url.endsWith("/v2/ugcPosts")) return { status: 201, headers: { "x-restli-id": "urn:li:ugcPost:42" } };
      return { status: 404 };
    });
    restore = mock.restore;
    await publishPost(user.id, post.id, { trigger: "USER", confirmed: true });
    expect(mock.calls.map((c) => c.url)).toEqual(["https://api.linkedin.com/rest/posts", "https://api.linkedin.com/v2/ugcPosts"]);
    const ugcBody = mock.calls[1].body as { author: string; specificContent: Record<string, { shareCommentary: { text: string } }> };
    expect(ugcBody.author).toBe("urn:li:person:member9");
    expect(ugcBody.specificContent["com.linkedin.ugc.ShareContent"].shareCommentary.text).toContain("Plain text post.");
    const attempt = await db.publishingAttempt.findFirstOrThrow({ where: { postId: post.id } });
    expect(attempt.provider).toBe("LINKEDIN_UGC_API");
  });

  it("maps provider errors (401) to a revoked connection without retrying", async () => {
    const user = await createUser();
    const account = await connectLinkedIn(user.id);
    const { post } = await makeApprovedPost(user.id);
    const mock = mockLinkedIn(() => ({ status: 401, body: { message: "Invalid access token" } }));
    restore = mock.restore;
    await expect(publishPost(user.id, post.id, { trigger: "USER", confirmed: true })).rejects.toBeInstanceOf(AppError);
    const after = await db.connectedAccount.findUniqueOrThrow({ where: { id: account.id } });
    expect(after.status).toBe("REVOKED");
    const attempt = await db.publishingAttempt.findFirstOrThrow({ where: { postId: post.id } });
    expect(attempt.status).toBe("FAILED");
  });
});
