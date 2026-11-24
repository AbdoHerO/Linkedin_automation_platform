import { CalendarClock, ChartColumn, ChevronRight, History, Layers, MessageSquare, Send, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { Pill } from "@/components/app/kit";
import { EmptyState, ErrorState } from "@/components/app/states";
import { BentoCard, daysAgo, GroupTitle, Note, PersonLine } from "@/components/engagement/bento";
import { CommentApiNotice } from "@/components/engagement/notices";
import { connectionNoteHref } from "@/components/leads/constants";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import {
  authorKey,
  COMMENT_HISTORY_DAYS,
  getCommentPublishingStatus,
  getCommentThread,
  listCommentBatch,
  listCommentDrafts,
  listCommentedAuthors,
  type CommentedAuthor,
} from "@/services/comments";
import { listLeads } from "@/services/leads";

import { CommentComposer } from "./comment-composer";
import { CommentDraftCard } from "./comment-draft-card";
import { toCommentDraftView } from "./views";
import { configured } from "@/lib/config/credentials";

const FOLLOW_UPS_SHOWN = 5;

function param(value: string | string[] | undefined): string | null {
  return typeof value === "string" && value.length <= 64 ? value : null;
}

/** Engagement → Comments: one post in, comment suggestions out (li-comment). Engagement rounds stay available as a secondary mode. */
export async function CommentsContent({ searchParams }: { searchParams: PageProps<"/engagement">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const focusId = param(params.focus);
  const roundId = param(params.round);

  const [settings, publishing, authors, round, focus, due] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    getCommentPublishingStatus(user.id),
    listCommentedAuthors(user.id),
    roundId ? listCommentBatch(user.id, roundId) : Promise.resolve([]),
    focusId ? getCommentThread(user.id, focusId) : Promise.resolve(null),
    listLeads(user.id, { followUp: "due", take: 100 }),
  ]);
  const shownIds = [...round.map((r) => r.id), ...(focus ? [focus.id] : [])];
  const history = await listCommentDrafts(user.id, { take: 30, excludeIds: shownIds });
  const publishingView = { available: publishing.available, message: publishing.message };
  const now = new Date();

  // Roles are stored on the drafts, not on the weekly author summary: take the latest one seen for each author.
  const roles = new Map<string, string>();
  for (const d of [...(focus ? [focus] : []), ...round, ...history]) {
    const key = authorKey(d.sourceAuthorName);
    if (key && d.sourceAuthorRole && !roles.has(key)) roles.set(key, d.sourceAuthorRole);
  }
  const followUps = [...due].sort((a, b) => (a.followUpAt?.getTime() ?? 0) - (b.followUpAt?.getTime() ?? 0));
  const apiPill = <CommentApiNotice available={publishing.available} />;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-6">
        <CommentComposer defaultLanguage={settings?.defaultLanguage ?? "EN"} aiConfigured={(await configured.anthropic(user.id))} />

        {roundId ? (
          <section className="space-y-3" aria-label="Engagement round">
            <GroupTitle title="Engagement round" icon={Layers} count={round.length} actions={apiPill} />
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
          <section className="space-y-3" aria-label="Suggestions">
            <GroupTitle title="Suggestions" actions={roundId ? null : apiPill} />
            <CommentDraftCard draft={toCommentDraftView(focus)} publishing={publishingView} standalone />
          </section>
        ) : null}

        <section className="space-y-3" aria-label="Earlier comments">
          <GroupTitle title="Earlier comments" icon={History} count={history.length || undefined} actions={roundId || focus ? null : apiPill} />
          {history.length ? (
            history.map((d) => <CommentDraftCard key={d.id} draft={toCommentDraftView(d)} publishing={publishingView} />)
          ) : !focus && !round.length ? (
            <EmptyState icon={MessageSquare} title="No comments yet" description="Paste a post above: your suggestions and the comments you post are kept here." />
          ) : null}
        </section>
      </div>

      <aside className="space-y-6">
        <FollowUpsDue leads={followUps} />
        <WeeklyAuthors authors={authors} roles={roles} now={now} />
      </aside>
    </div>
  );
}

type DueLead = Awaited<ReturnType<typeof listLeads>>[number];

/** People from the CRM whose follow-up date is today or earlier, most overdue first. */
function FollowUpsDue({ leads }: { leads: DueLead[] }) {
  const shown = leads.slice(0, FOLLOW_UPS_SHOWN);
  const count = leads.length >= 100 ? "99+" : leads.length;
  return (
    <BentoCard icon={CalendarClock} tone="orange" title="Follow-ups due today" count={count}>
      {shown.length ? (
        <ul className="divide-y divide-border/70">
          {shown.map((l) => (
            <li key={l.id} className="py-2.5 first:pt-0 last:pb-0">
              <PersonLine
                name={l.fullName}
                role={[l.jobTitle, l.company].filter(Boolean).join(" · ") || null}
                href={`/engagement/people/${l.id}`}
                trailing={
                  <Button asChild size="sm" variant="soft" className="shrink-0 rounded-full">
                    <Link href={connectionNoteHref(l.id)} aria-label={`Write connection note to ${l.fullName}`} title="Write connection note">
                      <Send className="rtl:-scale-x-100" /> Note
                    </Link>
                  </Button>
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">Nobody to get back to today.</p>
      )}
      <Link
        href={shown.length < leads.length ? "/engagement/people?followUp=due" : "/engagement/people"}
        className="mt-3 flex items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted/60 hover:text-primary"
      >
        {shown.length < leads.length ? `All ${count} follow-ups` : "All people"}
        <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden />
      </Link>
    </BentoCard>
  );
}

function WeeklyAuthors({ authors, roles, now }: { authors: CommentedAuthor[]; roles: Map<string, string>; now: Date }) {
  const busiest = authors.filter((a) => a.total >= 3);
  return (
    <BentoCard icon={ChartColumn} tone="green" title="People you commented on this week" subtitle={`Last ${COMMENT_HISTORY_DAYS} days`}>
      {authors.length ? (
        <ul className="divide-y divide-border/70">
          {authors.slice(0, 8).map((a) => (
            <li key={a.key} className="py-2.5 first:pt-0 last:pb-0">
              <PersonLine
                name={a.name}
                role={roles.get(a.key) ?? null}
                trailing={
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Pill tone={a.total >= 3 ? "amber" : "violet"} icon={a.total >= 3 ? TriangleAlert : undefined}>
                      {daysAgo(a.lastAt, now)}
                    </Pill>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {a.posted}/{a.total} posted
                    </span>
                  </div>
                }
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">Nobody yet. Name the author when you paste a post.</p>
      )}
      {busiest.length ? (
        <Note tone="amber" icon={TriangleAlert} className="mt-3">
          {busiest.map((a) => a.name).join(", ")}: three or more this week. Spread your attention.
        </Note>
      ) : null}
    </BentoCard>
  );
}

function RoundWarnings({ rows }: { rows: ReturnType<typeof toCommentDraftView>[] }) {
  const repeated = rows.filter((r) => r.alreadyThisWeek > 0 || r.duplicateInBatch);
  const skips = rows.filter((r) => r.skipSuggestion);
  if (!repeated.length && !skips.length) return null;
  return (
    <Note tone="amber" icon={TriangleAlert}>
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
    </Note>
  );
}
