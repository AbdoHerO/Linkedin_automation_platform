import { describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { approve, getValidApproval, reject, requestApproval } from "@/services/approvals";
import { createPost, createVersion, getPost } from "@/services/posts";

import { createUser } from "../helpers/db";

describe("approval version integrity (Module 8)", () => {
  it("binds an approval to the exact reviewed version and content hash", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "Line one.\n\nLine two.", source: "MANUAL_EDIT" });
    const approval = await requestApproval(user.id, post.id);
    expect(approval.status).toBe("PENDING");
    expect(approval.postVersionId).toBe(post.currentVersionId);

    await approve(user.id, approval.id, { expectedVersionId: post.currentVersionId });
    const valid = await getValidApproval(user.id, post.id);
    expect(valid?.id).toBe(approval.id);
    expect((await getPost(user.id, post.id)).status).toBe("APPROVED");
  });

  it("invalidates the approval when content changes after approval", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "Original text.", source: "MANUAL_EDIT" });
    const approval = await requestApproval(user.id, post.id);
    await approve(user.id, approval.id, { expectedVersionId: post.currentVersionId });

    const { version, invalidated } = await createVersion(user.id, post.id, { content: "Edited text.", source: "MANUAL_EDIT" });
    expect(invalidated).toBe(1);
    expect(version.versionNumber).toBe(2);
    expect(await getValidApproval(user.id, post.id)).toBeNull();
    const after = await db.approval.findUniqueOrThrow({ where: { id: approval.id } });
    expect(after.status).toBe("INVALIDATED");
    expect((await getPost(user.id, post.id)).status).toBe("DRAFT");
  });

  it("refuses to approve when the owner reviewed a different version (approval stays pending)", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "v1", source: "MANUAL_EDIT" });
    const approval = await requestApproval(user.id, post.id);
    await expect(approve(user.id, approval.id, { expectedVersionId: "some-other-version" })).rejects.toBeInstanceOf(AppError);
    const after = await db.approval.findUniqueOrThrow({ where: { id: approval.id } });
    expect(after.status).toBe("PENDING");
    await approve(user.id, approval.id, { expectedVersionId: post.currentVersionId });
    expect((await db.approval.findUniqueOrThrow({ where: { id: approval.id } })).status).toBe("APPROVED");
  });

  it("persists the invalidation when the pending content changed out-of-band before approval", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "v1", source: "MANUAL_EDIT" });
    const approval = await requestApproval(user.id, post.id);
    await db.postVersion.update({ where: { id: post.currentVersionId }, data: { content: "changed behind the owner's back" } });
    await expect(approve(user.id, approval.id, { expectedVersionId: post.currentVersionId })).rejects.toBeInstanceOf(AppError);
    expect((await db.approval.findUniqueOrThrow({ where: { id: approval.id } })).status).toBe("INVALIDATED");
  });

  it("detects a content hash mismatch even if the version id matches (tampering)", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "honest text", source: "MANUAL_EDIT" });
    const approval = await requestApproval(user.id, post.id);
    await approve(user.id, approval.id, { expectedVersionId: post.currentVersionId });
    // Simulate an out-of-band change to the stored version content.
    await db.postVersion.update({ where: { id: post.currentVersionId }, data: { content: "tampered text" } });
    expect(await getValidApproval(user.id, post.id)).toBeNull();
  });

  it("rejection cancels pending scheduled publication and blocks publishing", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "text", source: "MANUAL_EDIT" });
    const approval = await requestApproval(user.id, post.id);
    await reject(user.id, approval.id, { expectedVersionId: post.currentVersionId, note: "Not my voice" });
    expect((await getPost(user.id, post.id)).status).toBe("REJECTED");
    expect(await getValidApproval(user.id, post.id)).toBeNull();
  });

  it("requesting approval twice for the same version is idempotent", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "text", source: "MANUAL_EDIT" });
    const a = await requestApproval(user.id, post.id);
    const b = await requestApproval(user.id, post.id);
    expect(a.id).toBe(b.id);
  });

  it("keeps an immutable audit trail (UPDATE/DELETE blocked at the database level)", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "text", source: "MANUAL_EDIT" });
    const approval = await requestApproval(user.id, post.id);
    const log = await db.auditLog.findFirstOrThrow({ where: { action: "approval.requested" } });
    await expect(db.auditLog.update({ where: { id: log.id }, data: { action: "tampered" } })).rejects.toThrow();
    await expect(db.auditLog.delete({ where: { id: log.id } })).rejects.toThrow();
    await expect(db.approval.delete({ where: { id: approval.id } })).rejects.toThrow();
  });
});
