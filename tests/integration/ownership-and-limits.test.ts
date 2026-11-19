import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors";
import { hitRateLimit } from "@/lib/rate-limit";
import { approve, requestApproval } from "@/services/approvals";
import { archivePost, createPost, createVersion, getPost, listPosts } from "@/services/posts";
import { createOwnerAccount } from "@/services/users";

import { createUser } from "../helpers/db";

describe("database ownership restrictions", () => {
  it("never exposes or mutates another user's records", async () => {
    const alice = await createUser();
    const mallory = await createUser();
    const post = await createPost(alice.id, { title: "Private", origin: "MANUAL", content: "alice's draft", source: "MANUAL_EDIT" });

    await expect(getPost(mallory.id, post.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(createVersion(mallory.id, post.id, { content: "hijack", source: "MANUAL_EDIT" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(archivePost(mallory.id, post.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await listPosts(mallory.id)).toHaveLength(0);

    const approval = await requestApproval(alice.id, post.id);
    await expect(approve(mallory.id, approval.id, { expectedVersionId: post.currentVersionId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("rate limiting (database-backed)", () => {
  it("blocks after the limit within a window", async () => {
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 3; i++) expect((await hitRateLimit(key, 3, 60)).allowed).toBe(true);
    const blocked = await hitRateLimit(key, 3, 60);
    expect(blocked.allowed).toBe(false);
    expect(blocked.count).toBe(4);
  });
});

describe("owner account setup", () => {
  it("creates exactly one owner and locks setup afterwards", async () => {
    await createOwnerAccount({ name: "Owner", email: "owner@example.com", password: "Str0ng-Passw0rd!" });
    await expect(createOwnerAccount({ name: "Intruder", email: "x@example.com", password: "Str0ng-Passw0rd!" })).rejects.toBeInstanceOf(AppError);
  });

  it("rejects weak passwords", async () => {
    await expect(createOwnerAccount({ name: "Owner", email: "o@example.com", password: "short" })).rejects.toMatchObject({ code: "VALIDATION" });
  });
});
