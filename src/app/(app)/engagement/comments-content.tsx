import { History, MessageSquare, TriangleAlert, Users } from "lucide-react";

import { EmptyState, ErrorState } from "@/components/app/states";
import { CommentApiNotice } from "@/components/engagement/notices";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import {
  COMMENT_HISTORY_DAYS,
  getCommentPublishingStatus,
  getCommentThread,
  listCommentBatch,
  listCommentDrafts,
  listCommentedAuthors,
  type CommentedAuthor,
} from "@/services/comments";

import { CommentComposer } from "./comment-composer";
import { CommentDraftCard } from "./comment-draft-card";
import { toCommentDraftView } from "./views";

function param(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length <= 64 ? value : null;
}

/** Engagement → Comments: one post in, comment suggestions out (li-comment). Engagement rounds stay available as a secondary mode. */
export async function CommentsContent({ searchParams }: { searchParams: PageProps<"/engagement">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const focusId = param(params.focus);
  const roundId = param(params.round);

  const [settings, publishing, authors, round, focus] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    getCommentPublishingStatus(user.id),
    listCommentedAuthors(user.id),
    roundId ? listCommentBatch(user.id, roundId) : Promise.resolve([]),
    focusId ? getCommentThread(user.id, focusId) : Promise.resolve(null),
  ]);
  const shownIds = [...round.map((r) => r.id), ...(focus ? [focus.id] : [])];
  const history = await listCommentDrafts(user.id, { take: 30, excludeIds: shownIds });
  const publishingView = { available: publishing.available, message: publishing.message };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <CommentComposer defaultLanguage={settings?.defaultLanguage ?? "EN"} aiConfigured={features.anthropic()} />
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
          <h2 className="text-lg font-semibold">Your suggestions</h2>
          <CommentDraftCard draft={toCommentDraftView(focus)} publishing={publishingView} defaultOpen />
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <History className="size-4" /> Earlier comments
        </h2>
        {history.length ? (
          history.map((d) => <CommentDraftCard key={d.id} draft={toCommentDraftView(d)} publishing={publishingView} />)
        ) : !focus && !round.length ? (
          <EmptyState
            icon={MessageSquare}
            title="No comments yet"
            description="Paste a post above. The comments you get, post or skip are listed here, with follow-ups under each one."
          />
        ) : null}
      </section>
    </div>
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
          <p className="text-xs text-muted-foreground">Nobody yet. Name the author when you paste a post, and repeats are flagged here.</p>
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
