"use client";

import { CalendarX2, Check, ExternalLink, ImageIcon, ImageOff, MoreHorizontal, Pencil, RefreshCw, Trash2, TriangleAlert, Wand2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { isRtlLanguage } from "@/components/app/form-controls";
import { PublishControls } from "@/components/app/publish-controls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";
import type { ContentCard } from "@/services/content";

import { regenerateAction } from "../approvals/actions";
import { cancelScheduleAction } from "../publishing/actions";
import { approveNowAction, archiveContentAction, generateImageAction, removeImageAction } from "./actions";

const STATUS: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Needs review", className: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  PENDING_APPROVAL: { label: "Needs review", className: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  REJECTED: { label: "Rejected — rework it", className: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200" },
  APPROVED: { label: "Approved — ready", className: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" },
  SCHEDULED: { label: "Scheduled", className: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200" },
  PUBLISHING: { label: "Publishing…", className: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200" },
  PUBLISHED: { label: "Published", className: "bg-[#0A66C2] text-white" },
  FAILED: { label: "Failed", className: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200" },
};

export function PostCard({ post, canPublish, aiImages }: { post: ContentCard; canPublish: boolean; aiImages: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const approve = useServerAction(approveNowAction);
  const image = useServerAction(generateImageAction, { success: (r) => r.note ?? (r.kind === "ai" ? "AI image added." : "New image added.") });
  const removeImage = useServerAction(removeImageAction);
  const regenerate = useServerAction(regenerateAction, { success: (r) => `New text (version ${r.versionNumber}).` });
  const unschedule = useServerAction(cancelScheduleAction, { success: "Unscheduled. The post stays approved." });
  const archive = useServerAction(archiveContentAction, { success: "Post deleted." });

  const s = STATUS[post.status] ?? { label: post.status, className: "" };
  const locked = post.status === "PUBLISHED" || post.status === "PUBLISHING";
  const busy = approve.pending || image.pending || removeImage.pending || regenerate.pending || unschedule.pending || archive.pending;
  const long = post.text.length > 420;
  const rtl = isRtlLanguage(post.language);

  return (
    <Card id={`post-${post.id}`} className={cn("scroll-mt-24 gap-0 overflow-hidden py-0", busy && "opacity-70")}>
      {post.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- owner-only asset stream, not a public static image
        <img src={`/api/assets/${post.image.assetId}`} alt={post.image.alt ?? ""} className="aspect-square w-full border-b bg-muted object-cover" loading="lazy" />
      ) : null}
      <CardContent className="space-y-3 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", s.className)}>{s.label}</span>
          {post.autoScheduled ? <Badge variant="outline">Auto Publish</Badge> : null}
          {post.image ? <Badge variant="outline">{post.image.kind === "ai" ? "AI image" : "Template image"}</Badge> : null}
          <span className="ms-auto text-xs text-muted-foreground">
            {post.status === "SCHEDULED" && post.scheduledAt ? (
              <>
                Publishes <DateTime value={post.scheduledAt} format="datetime" />
              </>
            ) : post.status === "PUBLISHED" && post.publishedAt ? (
              <>
                <DateTime value={post.publishedAt} format="datetime" />
              </>
            ) : (
              <>
                Updated <DateTime value={post.updatedAt} format="date" />
              </>
            )}
          </span>
        </div>
        <p dir={rtl ? "rtl" : "ltr"} className="font-medium leading-snug">
          {post.title}
        </p>
        <div dir={rtl ? "rtl" : "ltr"} className={cn("whitespace-pre-line text-sm text-muted-foreground", !expanded && long && "line-clamp-[9]")}>
          {post.text}
        </div>
        {long ? (
          <button type="button" onClick={() => setExpanded((v) => !v)} className="text-xs font-medium text-primary hover:underline">
            {expanded ? "Show less" : "Show all"}
          </button>
        ) : null}
        {post.placeholders.length ? (
          <p className="flex items-start gap-1.5 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> Missing facts to fill in before approving: {post.placeholders.join(", ")}
          </p>
        ) : null}
        {post.lastError ? (
          <p className="flex items-start gap-1.5 rounded-md bg-rose-50 p-2 text-xs text-rose-900 dark:bg-rose-950 dark:text-rose-200">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {post.lastError}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {post.qualityScore !== null ? <span>Quality {post.qualityScore}/100</span> : null}
          {post.humanScore !== null ? <span>Human score {post.humanScore}</span> : null}
          {post.metrics?.impressions != null ? <span>{post.metrics.impressions.toLocaleString()} impressions</span> : null}
          {post.metrics?.reactions != null ? <span>{post.metrics.reactions} reactions</span> : null}
          {post.metrics?.comments != null ? <span>{post.metrics.comments} comments</span> : null}
        </div>
      </CardContent>
      <CardFooter className="flex flex-wrap items-center gap-2 border-t py-3">
        <PrimaryAction post={post} canPublish={canPublish} busy={busy} onApprove={() => post.currentVersionId && approve.run({ postId: post.id, versionId: post.currentVersionId })} onUnschedule={() => unschedule.run({ postId: post.id })} />
        <div className="ms-auto flex items-center gap-1">
          {!locked ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/studio/posts/${post.id}`}>
                <Pencil /> Edit
              </Link>
            </Button>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="More actions" disabled={busy}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {!locked ? (
                <>
                  <DropdownMenuItem onSelect={() => regenerate.run({ postId: post.id })}>
                    <RefreshCw /> Rewrite the text
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => image.run({ postId: post.id, mode: "template" })}>
                    <ImageIcon /> {post.image ? "New template image" : "Add a template image"}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={!aiImages} onSelect={() => image.run({ postId: post.id, mode: "ai" })}>
                    <Wand2 /> {post.image ? "New AI image" : "Add an AI image"}
                    {aiImages ? "" : " (needs OpenAI key)"}
                  </DropdownMenuItem>
                  {post.image ? (
                    <DropdownMenuItem onSelect={() => removeImage.run({ postId: post.id })}>
                      <ImageOff /> Remove the image
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                </>
              ) : null}
              {post.linkedinPostUrl ? (
                <DropdownMenuItem asChild>
                  <a href={post.linkedinPostUrl} target="_blank" rel="noreferrer">
                    <ExternalLink /> View on LinkedIn
                  </a>
                </DropdownMenuItem>
              ) : null}
              {!locked ? (
                <DropdownMenuItem
                  className="text-destructive"
                  onSelect={() => {
                    if (window.confirm("Delete this post? It is archived and leaves the feed. Nothing on LinkedIn changes.")) archive.run({ postId: post.id });
                  }}
                >
                  <Trash2 /> Delete
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardFooter>
    </Card>
  );
}

function PrimaryAction({ post, canPublish, busy, onApprove, onUnschedule }: { post: ContentCard; canPublish: boolean; busy: boolean; onApprove: () => void; onUnschedule: () => void }) {
  switch (post.status) {
    case "DRAFT":
    case "PENDING_APPROVAL":
    case "REJECTED":
      return (
        <Button size="sm" onClick={onApprove} disabled={busy || post.placeholders.length > 0 || !post.currentVersionId} title={post.placeholders.length ? "Fill in the missing facts first (Edit)." : undefined}>
          <Check /> Approve
        </Button>
      );
    case "APPROVED":
    case "FAILED":
      return <PublishControls postId={post.id} canPublish={canPublish} compact />;
    case "SCHEDULED":
      return (
        <Button size="sm" variant="outline" onClick={onUnschedule} disabled={busy}>
          <CalendarX2 /> Unschedule
        </Button>
      );
    case "PUBLISHED":
      return post.linkedinPostUrl ? (
        <Button asChild size="sm" variant="outline">
          <a href={post.linkedinPostUrl} target="_blank" rel="noreferrer">
            <ExternalLink /> View on LinkedIn
          </a>
        </Button>
      ) : null;
    default:
      return null;
  }
}
