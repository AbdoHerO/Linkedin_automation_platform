import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { getConnectionStatus } from "@/services/linkedin-connection";
import { getPost } from "@/services/posts";

import { PostEditor, type EditorPost, type HookAlt } from "./post-editor";
import { configured } from "@/lib/config/credentials";

export async function EditorContent({ params }: { params: PageProps<"/studio/posts/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let post;
  try {
    post = await getPost(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  const connection = await getConnectionStatus(user.id);
  const v = post.currentVersion;
  const data: EditorPost = {
    id: post.id,
    title: post.title,
    status: post.status,
    category: post.category,
    language: post.language,
    tone: post.tone ?? "",
    targetAudience: post.targetAudience ?? "",
    format: post.format,
    origin: post.origin,
    qualityScore: post.qualityScore,
    humanScore: post.humanScore,
    linkedinPostUrl: post.linkedinPostUrl,
    scheduledAt: post.scheduledAt?.toISOString() ?? null,
    current: v
      ? {
          id: v.id,
          versionNumber: v.versionNumber,
          content: v.content,
          hashtags: v.hashtags,
          cta: v.cta ?? "",
          hookAlternatives: (v.hookAlternatives as HookAlt[] | null) ?? [],
          selectedHookIndex: v.selectedHookIndex,
          detectorReport: (v.detectorReport as Record<string, unknown> | null) ?? null,
          auditReport: (v.auditReport as Record<string, unknown> | null) ?? null,
          aiMetadata: (v.aiMetadata as Record<string, unknown> | null) ?? null,
          changeNote: v.changeNote,
          contentHash: v.contentHash,
        }
      : null,
    versions: post.versions.map((x) => ({
      id: x.id,
      versionNumber: x.versionNumber,
      source: x.source,
      changeNote: x.changeNote,
      createdAt: x.createdAt.toISOString(),
      contentHash: x.contentHash,
      humanScore: x.humanScore,
      qualityScore: x.qualityScore,
      content: x.content,
    })),
    approvals: post.approvals.map((a) => ({
      id: a.id,
      status: a.status,
      postVersionId: a.postVersionId,
      createdAt: a.createdAt.toISOString(),
      decidedAt: a.decidedAt?.toISOString() ?? null,
      decisionNote: a.decisionNote,
      invalidationReason: a.invalidationReason,
    })),
    attempts: post.publishingAttempts.map((t) => ({
      id: t.id,
      status: t.status,
      startedAt: t.startedAt.toISOString(),
      errorMessage: t.errorMessage,
      linkedinPostUrl: t.linkedinPostUrl,
    })),
    assets: post.assets.map((a) => ({ id: a.id, kind: a.kind, fileName: a.fileName, mimeType: a.mimeType, sizeBytes: a.sizeBytes, altText: a.altText })),
  };
  return <PostEditor post={data} aiConfigured={(await configured.anthropic(user.id))} canPublish={connection.canPublish} />;
}
