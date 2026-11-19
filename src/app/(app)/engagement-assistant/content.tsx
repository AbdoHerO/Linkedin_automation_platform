import { History, MessageSquare, MessagesSquare, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";

import { EmptyState, ErrorState } from "@/components/app/states";
import { BUCKET_GUIDANCE, BucketBadge, BucketCounts } from "@/components/engagement/bucket-badge";
import { REPLY_BUCKET_ORDER, formatUtc } from "@/lib/engagement/formats";
import { CommentApiNotice } from "@/components/engagement/notices";
import { UrlTabs } from "@/components/engagement/url-tabs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TabsContent } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { AppError } from "@/lib/errors";
import {
  COMMENT_HISTORY_DAYS,
  getCommentPublishingStatus,
  getCommentThread,
  listCommentBatch,
  listCommentDrafts,
  listCommentedAuthors,
  type CommentedAuthor,
} from "@/services/comments";
import { getReplyBatch, listPostsForReplies, listReplyBatches, readReplyBatchMeta } from "@/services/replies";

import { CommentComposer } from "./comment-composer";
import { CommentDraftCard } from "./comment-draft-card";
import { ReplyCard } from "./reply-card";
import { ReplyComposer } from "./reply-composer";
import { toCommentDraftView, toReplyDraftView } from "./views";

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

export async function EngagementContent({ searchParams }: { searchParams: PageProps<"/engagement-assistant">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const tab = params.tab === "replies" ? "replies" : "comments";
  const focusId = param(params.focus);
  const roundId = param(params.round);
  const batchId = param(params.batch);

  const [settings, publishing, authors, round, focus, posts, replyBatches, replyRows] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    getCommentPublishingStatus(user.id),
    listCommentedAuthors(user.id),
    roundId ? listCommentBatch(user.id, roundId) : Promise.resolve([]),
    focusId ? getCommentThread(user.id, focusId) : Promise.resolve(null),
    listPostsForReplies(user.id),
    listReplyBatches(user.id),
    loadReplyBatch(user.id, batchId),
  ]);
  const shownIds = [...round.map((r) => r.id), ...(focus ? [focus.id] : [])];
  const history = await listCommentDrafts(user.id, { take: 30, excludeIds: shownIds });
  const language = settings?.defaultLanguage ?? "EN";
  const aiConfigured = features.anthropic();
  const publishingView = { available: publishing.available, message: publishing.message };

  return (
    <UrlTabs
      defaultValue={tab}
      items={[
        { value: "comments", label: "Comments", icon: <MessageSquare /> },
        { value: "replies", label: "Replies", icon: <MessagesSquare /> },
      ]}
    >
      <TabsContent value="comments" className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <CommentComposer defaultLanguage={language} aiConfigured={aiConfigured} />
          <aside className="space-y-4">
            <CommentApiNotice available={publishing.available} message={publishing.message} />
            <WeeklyAuthors authors={authors} />
          </aside>
        </div>

        {roundId ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Engagement round · {round.length} comments</h2>
            {round.length ? (
              <>
                <RoundWarnings rows={round.map((r) => toCommentDraftView(r))} />
                {round.map((r) => (
                  <CommentDraftCard key={r.id} draft={toCommentDraftView(r)} publishing={publishingView} defaultOpen />
                ))}
              </>
            ) : (
              <ErrorState title="Engagement round not found" description="It may belong to another account or was removed." />
            )}
          </section>
        ) : null}

        {focus ? (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Latest draft</h2>
            <CommentDraftCard draft={toCommentDraftView(focus)} publishing={publishingView} defaultOpen />
          </section>
        ) : null}

        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <History className="size-4" /> Comment history
          </h2>
          {history.length ? (
            history.map((d) => <CommentDraftCard key={d.id} draft={toCommentDraftView(d)} publishing={publishingView} />)
          ) : !focus && !round.length ? (
            <EmptyState
              icon={MessageSquare}
              title="No comment drafts yet"
              description="Paste a post above. Comments you draft, post or discard are listed here, with follow-ups under each one."
            />
          ) : null}
        </section>
      </TabsContent>

      <TabsContent value="replies" className="space-y-6">
        <ReplyComposer posts={posts.map((p) => ({ id: p.id, title: p.title, status: p.status }))} defaultLanguage={language} aiConfigured={aiConfigured} />
        {batchId ? replyRows ? <ReplyBatchView rows={replyRows} /> : <ErrorState title="Reply batch not found" description="It may belong to another account." /> : null}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <History className="size-4" /> Previous threads
          </h2>
          {replyBatches.length ? (
            <div className="grid gap-2">
              {replyBatches.map((b) => (
                <Link
                  key={b.batchId}
                  href={`/engagement-assistant?tab=replies&batch=${b.batchId}`}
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
            <EmptyState icon={MessagesSquare} title="No reply batches yet" description="Paste the comments under one of your posts to sort them and draft replies." />
          )}
        </section>
      </TabsContent>
    </UrlTabs>
  );
}

function WeeklyAuthors({ authors }: { authors: CommentedAuthor[] }) {
  const busiest = authors.filter((a) => a.total >= 3);
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Users className="size-4" /> People you commented on this week
        </CardTitle>
        <CardDescription className="text-xs">Last {COMMENT_HISTORY_DAYS} days. Commenting on the same three people every day is visible.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 px-4">
        {authors.length ? (
          <ul className="space-y-1 text-sm">
            {authors.slice(0, 12).map((a) => (
              <li key={a.key} className="flex items-center justify-between gap-2">
                <span className="truncate" dir="auto">
                  {a.name}
                </span>
                <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                  {a.total >= 3 ? <TriangleAlert className="size-3 text-amber-600" /> : null}
                  {a.total} drafted · {a.posted} posted
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Nobody yet. Name the author when you draft, and repeats are flagged here.</p>
        )}
        {busiest.length ? (
          <p className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300">
            {busiest.map((a) => a.name).join(", ")}: three or more this week. Spread your attention.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function RoundWarnings({ rows }: { rows: ReturnType<typeof toCommentDraftView>[] }) {
  const repeated = rows.filter((r) => r.alreadyThisWeek > 0 || r.duplicateInBatch);
  const skips = rows.filter((r) => r.skipSuggestion);
  if (!repeated.length && !skips.length) return null;
  return (
    <div className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
      {repeated.length ? (
        <p>
          <strong>Already commented on this week:</strong>{" "}
          {repeated.map((r) => `${r.authorName ?? "unknown"} (post ${r.postNumber}${r.alreadyThisWeek ? `, ${r.alreadyThisWeek} earlier` : ""}${r.duplicateInBatch ? ", twice in this round" : ""})`).join("; ")}.
        </p>
      ) : null}
      {skips.length ? (
        <p>
          <strong>Worth skipping:</strong> {skips.map((r) => `post ${r.postNumber}`).join(", ")} (see each card).
        </p>
      ) : null}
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
              On <Link href={`/studio/posts/${post.id}`} className="text-[#0A66C2] hover:underline">{post.title}</Link> ·{" "}
            </>
          ) : null}
          Write in this order and stop when the value stops. Nothing is posted until you paste it.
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
