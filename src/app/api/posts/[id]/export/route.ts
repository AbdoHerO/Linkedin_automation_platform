import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http/route-helpers";
import { exportPostText, getPost } from "@/services/posts";

/** GET /api/posts/:id/export?format=md|txt|json — download the current version (owner only). */
export async function GET(request: Request, ctx: RouteContext<"/api/posts/[id]/export">) {
  const user = await getCurrentUser();
  if (!user) return jsonError(401, "Not signed in.");
  const { id } = await ctx.params;
  const format = new URL(request.url).searchParams.get("format") ?? "md";
  try {
    const post = await getPost(user.id, id);
    const safeTitle = post.title.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "post";
    if (format === "json") {
      const body = {
        id: post.id,
        title: post.title,
        status: post.status,
        category: post.category,
        language: post.language,
        tone: post.tone,
        targetAudience: post.targetAudience,
        currentVersion: post.currentVersion && {
          versionNumber: post.currentVersion.versionNumber,
          content: post.currentVersion.content,
          hashtags: post.currentVersion.hashtags,
          cta: post.currentVersion.cta,
          hookAlternatives: post.currentVersion.hookAlternatives,
          contentHash: post.currentVersion.contentHash,
        },
        versions: post.versions.map((v) => ({ versionNumber: v.versionNumber, source: v.source, createdAt: v.createdAt, content: v.content })),
        exportedAt: new Date().toISOString(),
      };
      return new NextResponse(JSON.stringify(body, null, 2), {
        headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${safeTitle}.json"` },
      });
    }
    const fmt = format === "txt" ? "txt" : "md";
    return new NextResponse(exportPostText(post, fmt), {
      headers: {
        "Content-Type": fmt === "md" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeTitle}.${fmt}"`,
      },
    });
  } catch (error) {
    if (error instanceof AppError) return jsonError(404, error.message);
    return jsonError(500, "Export failed.");
  }
}
