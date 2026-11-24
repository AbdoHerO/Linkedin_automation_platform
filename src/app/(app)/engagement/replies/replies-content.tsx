import { History, ListOrdered, MessagesSquare } from "lucide-react";
import Link from "next/link";

import { Pill } from "@/components/app/kit";
import { EmptyState, ErrorState } from "@/components/app/states";
import { BentoCard, SURFACE } from "@/components/engagement/bento";
import { BUCKET_GUIDANCE, BucketBadge, BucketCounts } from "@/components/engagement/bucket-badge";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { REPLY_BUCKET_ORDER, formatUtc } from "@/lib/engagement/formats";
import { AppError } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { getReplyBatch, listPostsForReplies, listReplyBatches, readReplyBatchMeta } from "@/services/replies";

import { toReplyDraftView } from "../views";
import { ReplyCard } from "./reply-card";
import { ReplyComposer } from "./reply-composer";
import { configured } from "@/lib/config/credentials";

function param(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length <= 64 ? value : null;
}

async function loadReplyBatch(userId: string, batchId: string | null) {
  if (!batchId) return null;
  try {
    return await getReplyBatch(userId, batchId);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  }
}

/** Engagement → Replies: the comments under your own posts, sorted and answered in order (li-reply). */
export async function RepliesContent({ searchParams }: { searchParams: PageProps<"/engagement/replies">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const batchId = param(params.batch);

  const [settings, posts, replyBatches, replyRows] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    listPostsForReplies(user.id),
    listReplyBatches(user.id),
    loadReplyBatch(user.id, batchId),
  ]);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-6">
        <ReplyComposer
          posts={posts.map((p) => ({ id: p.id, title: p.title, status: p.status }))}
          defaultLanguage={settings?.defaultLanguage ?? "EN"}
          aiConfigured={(await configured.anthropic(user.id))}
        />
        {batchId ? (
          replyRows ? (
            <ReplyBatchView rows={replyRows} />
          ) : (
            <ErrorState title="Comments not found" description="They may belong to another account." />
          )
        ) : replyBatches.length ? null : (
          <EmptyState icon={MessagesSquare} title="No comments sorted yet" description="Paste the comments under one of your posts to sort them and get replies." />
        )}
      </div>

      <aside className="space-y-6">
        <BentoCard icon={History} tone="violet" title="Earlier threads" count={replyBatches.length || undefined}>
          {replyBatches.length ? (
            <ul className="space-y-1.5">
              {replyBatches.map((b) => {
                const active = b.batchId === batchId;
                return (
                  <li key={b.batchId}>
                    <Link
                      href={`/engagement/replies?batch=${b.batchId}`}
                      scroll={false}
                      aria-current={active ? "page" : undefined}
                      className={cn("block rounded-2xl p-3 transition hover:bg-muted/60", active && "bg-primary/10 ring-1 ring-primary/30 hover:bg-primary/10")}
                    >
                      <p dir="auto" className="line-clamp-2 text-sm leading-snug font-semibold">
                        {b.postTitle ?? (b.postExcerpt ? `“${b.postExcerpt.slice(0, 80)}…”` : "Untitled thread")}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatUtc(b.createdAt.toISOString(), false)} · {b.total} comments · {b.replied} replied
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {REPLY_BUCKET_ORDER.filter((k) => b.counts[k]).map((k) => (
                          <BucketBadge key={k} bucket={k} count={b.counts[k]} />
                        ))}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">The threads you sort are kept here.</p>
          )}
        </BentoCard>
      </aside>
    </div>
  );
}

function ReplyBatchView({ rows }: { rows: Awaited<ReturnType<typeof getReplyBatch>> }) {
  const meta = readReplyBatchMeta(rows[0]?.aiMetadata ?? null);
  const views = rows.map((r) => toReplyDraftView(r));
  const counts: Record<string, number> = {};
  for (const v of views) counts[v.bucket] = (counts[v.bucket] ?? 0) + 1;
  const post = rows[0]?.post;
  return (
    <section className="space-y-5" aria-label="Replies">
      <div className={cn(SURFACE, "space-y-4 p-5")}>
        <div className="flex flex-wrap items-center gap-2">
          <ListOrdered className="size-5 text-muted-foreground" aria-hidden />
          <h2 className="font-heading text-lg font-bold tracking-tight">
            {views.length} comment{views.length === 1 ? "" : "s"}, in the order to answer
          </h2>
          {post ? (
            <Link href={`/studio/posts/${post.id}`} dir="auto" className="ms-auto max-w-xs truncate text-xs font-semibold text-primary hover:underline">
              On {post.title}
            </Link>
          ) : null}
        </div>
        <BucketCounts order={REPLY_BUCKET_ORDER} counts={counts} />
        {meta?.threadSummary ? (
          <p className="text-sm">
            <span className="font-semibold">Thread summary:</span> <span className="text-muted-foreground">{meta.threadSummary}</span>
          </p>
        ) : null}
        {meta?.followUpSuggestions.length ? (
          <div className="text-sm">
            <p className="font-semibold">Follow-up suggestions</p>
            <ul className="list-disc ps-5 text-muted-foreground">
              {meta.followUpSuggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {meta?.notes.length ? (
          <ul className="list-disc ps-5 text-xs text-muted-foreground">
            {meta.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {REPLY_BUCKET_ORDER.map((bucket) => {
        const items = views.filter((v) => v.bucket === bucket);
        if (!items.length) return null;
        return (
          <div key={bucket} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <BucketBadge bucket={bucket} count={items.length} className="px-3 py-1 text-sm" />
              <p className="text-xs text-muted-foreground">{BUCKET_GUIDANCE[bucket]}</p>
              {bucket === "SUPPORT" && items.length > 3 ? <Pill tone="slate">Reply to the first three</Pill> : null}
            </div>
            {items.map((r) => (
              <ReplyCard key={r.id} reply={r} />
            ))}
          </div>
        );
      })}
    </section>
  );
}
