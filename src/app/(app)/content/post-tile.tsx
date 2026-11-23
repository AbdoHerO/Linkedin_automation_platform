"use client";

import { CalendarClock, CircleCheck, FileText, Star, TriangleAlert, UserRound, Zap } from "lucide-react";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { Pill, scoreTone, TONES } from "@/components/app/kit";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { ContentCard } from "@/services/content";

import { PostCard } from "./post-card";

const LANG: Record<string, string> = { EN: "EN", FR: "FR", AR: "AR", DARIJA: "DARIJA" };

function Score({ icon: Icon, value, label }: { icon: typeof Star; value: number | null; label: string }) {
  if (value === null) return null;
  const tone = scoreTone(value);
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-bold tabular-nums", TONES[tone].badge)} title={`${label} ${value}/100`}>
      <Icon className="size-3.5" aria-hidden /> {value}
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * A post on the board: thumbnail, title, language and scores at a glance. Clicking it opens the full post (text,
 * image, scores and every action) in a side panel, so reviewing never leaves the board.
 */
export function PostTile({ post, canPublish, aiImages }: { post: ContentCard; canPublish: boolean; aiImages: boolean }) {
  const [open, setOpen] = useState(false);
  const rtl = post.language === "AR" || post.language === "DARIJA";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group w-full rounded-2xl bg-card p-3 text-start shadow-card ring-1 ring-black/[0.035] transition duration-200 outline-none hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring dark:ring-white/[0.07]"
      >
        <div className="flex items-center gap-2">
          {post.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- owner-only asset stream
            <img src={`/api/assets/${post.image.assetId}`} alt="" className="size-9 shrink-0 rounded-lg bg-muted object-cover" loading="lazy" />
          ) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <FileText className="size-4" aria-hidden />
            </span>
          )}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            <Pill tone="blue">{LANG[post.language] ?? post.language}</Pill>
            {post.autoScheduled ? (
              <Pill tone="violet" icon={Zap}>
                Auto
              </Pill>
            ) : null}
            {post.status === "FAILED" ? (
              <Pill tone="red" icon={TriangleAlert}>
                Failed
              </Pill>
            ) : null}
          </div>
        </div>
        <p dir={rtl ? "rtl" : "auto"} className="mt-2 line-clamp-3 text-sm leading-snug font-semibold [overflow-wrap:anywhere] group-hover:text-primary">
          {post.title}
        </p>
        {post.placeholders.length ? (
          <p className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <TriangleAlert className="size-3.5" aria-hidden /> Fill {post.placeholders.length} missing fact{post.placeholders.length > 1 ? "s" : ""}
          </p>
        ) : null}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Score icon={Star} value={post.qualityScore} label="Quality" />
          <Score icon={UserRound} value={post.humanScore} label="Human score" />
          {post.status === "SCHEDULED" && post.scheduledAt ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <CalendarClock className="size-3.5" aria-hidden /> <DateTime value={post.scheduledAt} format="datetime" />
            </span>
          ) : null}
          {post.status === "PUBLISHED" && post.publishedAt ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CircleCheck className="size-3.5" aria-hidden /> <DateTime value={post.publishedAt} format="date" />
            </span>
          ) : null}
        </div>
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-background p-0 sm:max-w-xl">
          <SheetHeader className="px-5 pt-5 pb-3">
            <SheetTitle className="font-heading text-lg font-bold">Review the post</SheetTitle>
            <SheetDescription>Read it as your network will, then approve, edit, publish or schedule.</SheetDescription>
          </SheetHeader>
          <div className="px-5 pb-6">
            <PostCard post={post} canPublish={canPublish} aiImages={aiImages} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
