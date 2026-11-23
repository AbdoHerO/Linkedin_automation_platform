import { History, MessagesSquare } from "lucide-react";
import Link from "next/link";

import { EmptyState, ErrorState } from "@/components/app/states";
import { BUCKET_GUIDANCE, BucketBadge, BucketCounts } from "@/components/engagement/bucket-badge";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { REPLY_BUCKET_ORDER, formatUtc } from "@/lib/engagement/formats";
import { features } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { getReplyBatch, listPostsForReplies, listReplyBatches, readReplyBatchMeta } from "@/services/replies";

import { toReplyDraftView } from "../views";
import { ReplyCard } from "./reply-card";
import { ReplyComposer } from "./reply-composer";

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
    <div className="space-y-6">
      <ReplyComposer
        posts={posts.map((p) => ({ id: p.id, title: p.title, status: p.status }))}
        defaultLanguage={settings?.defaultLanguage ?? "EN"}
        aiConfigured={features.anthropic()}
      />
      {batchId ? replyRows ? <ReplyBatchView rows={replyRows} /> : <ErrorState title="Comments not found" description="They may belong to another account." /> : null}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <History className="size-4" /> Earlier threads
        </h2>
        {replyBatches.length ? (
          <div className="grid gap-2">
            {replyBatches.map((b) => (
              <Link
                key={b.batchId}
                href={`/engagement/replies?batch=${b.batchId}`}
                scroll={false}
                className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm hover:bg-muted/40 data-[active=true]:border-[#0A66C2]"
                data-active={b.batchId === batchId}
              >
                <span className="font-medium">{b.postTitle ?? (b.postExcerpt ? `“${b.postExcerpt.slice(0, 60)}…”` : "Untitled thread")}</span>
                <span className="text-xs text-muted-foreground">
                  {formatUtc(b.createdAt.toISOString())} · {b.total} comments · {b.replied} replied
                </span>
                <span className="ms-auto flex flex-wrap gap-1">
                  {REPLY_BUCKET_ORDER.filter((k) => b.counts[k]).map((k) => (
                    <BucketBadge key={k} bucket={k} count={b.counts[k]} />
                  ))}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState icon={MessagesSquare} title="No comments sorted yet" description="Paste the comments under one of your posts to sort them and get replies." />
        )}
      </section>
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
    <section className="space-y-4">
      <div className="space-y-2 rounded-xl border p-4">
        <BucketCounts label="REPLIES" total={views.length} noun="comment" order={REPLY_BUCKET_ORDER} counts={counts} />
        <p className="text-xs text-muted-foreground">
          {post ? (
            <>
              On{" "}
              <Link href={`/studio/posts/${post.id}`} className="text-[#0A66C2] hover:underline">
                {post.title}
              </Link>{" "}
              ·{" "}
            </>
          ) : null}
          Answer in this order and stop when the value stops. Nothing is posted until you paste it.
        </p>
        {meta?.threadSummary ? (
          <p className="text-sm">
            <strong>Thread summary:</strong> {meta.threadSummary}
          </p>
        ) : null}
        {meta?.followUpSuggestions.length ? (
          <div className="text-sm">
            <p className="font-medium">Follow-up suggestions</p>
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
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <BucketBadge bucket={bucket} count={items.length} />
              <span className="font-normal text-muted-foreground">{BUCKET_GUIDANCE[bucket]}</span>
              {bucket === "SUPPORT" && items.length > 3 ? <Badge variant="outline">Reply to the first three</Badge> : null}
            </h3>
            {items.map((r) => (
              <ReplyCard key={r.id} reply={r} />
            ))}
          </div>
        );
      })}
    </section>
  );
}
