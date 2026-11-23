import { ExternalLink, Info, MessagesSquare, Radar, Sparkles, TriangleAlert, Users } from "lucide-react";
import { notFound } from "next/navigation";

import { IconBadge, InitialsAvatar, Pill, StatTile } from "@/components/app/kit";
import { BentoCard, Note, SUBTLE, SURFACE } from "@/components/engagement/bento";
import { formatDateTime } from "@/components/leads/constants";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { APIFY_DATA_LABEL } from "@/lib/integrations/apify";
import { cn } from "@/lib/utils";
import { getDefaultIcp, getEngagementImport, readAnalysis, readItems } from "@/services/engagement-monitor";

import { SourceBadge, TIER_LABELS, TIER_TONES } from "../people/stage-badge";
import { EngagerRoster, type RosterRow } from "./engager-roster";
import { AnalyzeForm, DeleteImportButton } from "./import-actions";

const TIER_ICONS = { PROSPECT: Sparkles, PEER: Users, ASPIRATIONAL: Radar, OTHER: MessagesSquare } as const;

export async function EngagementImportContent({ params }: { params: PageProps<"/engagement/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let row: Awaited<ReturnType<typeof getEngagementImport>>;
  try {
    row = await getEngagementImport(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  if (row.kind === "MY_COMMENTS") notFound();
  const defaultIcp = await getDefaultIcp(user.id);
  const items = readItems(row.items);
  const analysis = readAnalysis(row.analysis);
  const byIndex = new Map(analysis?.engagers.map((a) => [a.index, a]) ?? []);
  const rows: RosterRow[] = items.engagers.map((e) => {
    const a = byIndex.get(e.index);
    return {
      index: e.index,
      name: e.name,
      headline: e.headline,
      type: e.type,
      comment: e.comment,
      profileUrl: e.profileUrl,
      leadId: e.leadId ?? null,
      tier: a?.tier ?? null,
      reason: a?.reason ?? null,
      signal: a?.signal ?? null,
      followUp: a?.followUp ?? null,
      followUpNote: a?.followUpNote ?? null,
    };
  });
  const total = items.engagers.length;
  const title = row.kind === "ENGAGERS" ? "Engagers on your post" : "Comment thread on your post";

  return (
    <div className="space-y-6">
      <section aria-label={title} className={cn(SURFACE, "flex flex-col gap-4 p-5 md:flex-row md:items-center md:p-6")}>
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <IconBadge icon={row.kind === "ENGAGERS" ? Users : MessagesSquare} tone="teal" size="lg" />
          <div className="min-w-0">
            <h2 className="font-heading text-2xl leading-tight font-extrabold tracking-tight">{title}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <SourceBadge source={row.source} />
              <Pill tone="slate">
                {total} {total === 1 ? "person" : "people"}
              </Pill>
              <span className="text-xs">{formatDateTime(row.createdAt)}</span>
              {row.postUrl ? (
                <a href={row.postUrl} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-xs items-center gap-1 truncate text-xs font-semibold text-primary hover:underline">
                  <span className="truncate">{row.postUrl}</span> <ExternalLink className="size-3 shrink-0" />
                </a>
              ) : null}
            </div>
          </div>
        </div>
        <DeleteImportButton importId={row.id} />
      </section>

      {row.source === "APIFY" ? (
        <Note tone="amber" icon={TriangleAlert}>
          <strong>{APIFY_DATA_LABEL}.</strong> Fetched through third-party Apify actors from public pages
          {items.apify ? ` on ${formatDateTime(items.apify.fetchedAt)} (about $${items.apify.estimatedCostUsd.toFixed(2)}, ${items.apify.runs} run${items.apify.runs === 1 ? "" : "s"})` : ""}. It
          may be incomplete or out of date. Delete it when you no longer need it.
        </Note>
      ) : null}

      <section aria-label="Fit with who you want to reach" className="space-y-4">
        {analysis ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(["PROSPECT", "PEER", "ASPIRATIONAL", "OTHER"] as const).map((tier) => (
                <StatTile
                  key={tier}
                  icon={TIER_ICONS[tier]}
                  tone={TIER_TONES[tier] ?? "slate"}
                  label={TIER_LABELS[tier]}
                  value={analysis.tiers[tier]}
                  hint={total ? `${Math.round((analysis.tiers[tier] / total) * 100)}% of ${total}` : undefined}
                />
              ))}
            </div>
            <BentoCard icon={Sparkles} tone="green" title="Fit with who you want to reach" subtitle={`Compared with: ${analysis.icpUsed}`}>
              <div className="space-y-3">
                <p className="text-[0.95rem] leading-relaxed">{analysis.summary}</p>
                {analysis.commentThemes.length ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="me-1 text-xs font-semibold text-muted-foreground">Comment themes</span>
                    {analysis.commentThemes.map((t) => (
                      <Pill key={t.theme} tone="blue">
                        {t.theme} · {t.count}
                      </Pill>
                    ))}
                  </div>
                ) : null}
                {analysis.warnings.length ? (
                  <Note tone="blue" icon={Info}>
                    <ul className="list-disc ps-4">
                      {analysis.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </Note>
                ) : null}
                <details className={cn(SUBTLE, "px-3 py-2")}>
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Run the analysis again</summary>
                  <div className="pt-3 pb-1">
                    <AnalyzeForm importId={row.id} defaultIcp={defaultIcp} analysed people={total} />
                  </div>
                </details>
              </div>
            </BentoCard>
          </>
        ) : (
          <BentoCard icon={Sparkles} tone="green" title="Fit with who you want to reach" subtitle="Judged only from each headline and comment. No DMs or outreach lists.">
            <AnalyzeForm importId={row.id} defaultIcp={defaultIcp} analysed={false} people={total} />
          </BentoCard>
        )}
      </section>

      {items.comments && items.stats ? (
        <BentoCard
          icon={MessagesSquare}
          tone="blue"
          title="Comments and replies"
          subtitle={`${items.stats.topLevel} comments · ${items.stats.replies} replies · ${items.stats.uniqueCommenters} people · ${items.stats.ownerReplies} of your replies`}
          actions={items.stats.awaitingReply.length ? <Pill tone="orange">{items.stats.awaitingReply.length} awaiting your reply</Pill> : null}
        >
          <div className="space-y-2.5">
            {items.comments.map((c) => {
              const awaiting = items.stats!.awaitingReply.includes(c.index);
              return (
                <div key={c.index} className={cn(SUBTLE, "space-y-2 p-3.5", awaiting && "ring-2 ring-orange-300/70 dark:ring-orange-500/40")}>
                  <div className="flex items-start gap-3">
                    <InitialsAvatar name={c.author.name} size={32} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        <span className="font-semibold" dir="auto">
                          {c.author.name}
                        </span>
                        {c.author.headline ? (
                          <span className="truncate text-xs text-muted-foreground" dir="auto">
                            {c.author.headline}
                          </span>
                        ) : null}
                        {c.isOwner ? <Pill tone="blue">You</Pill> : null}
                        {awaiting ? <Pill tone="orange">Awaiting your reply</Pill> : null}
                      </div>
                      <p className="content-text text-sm whitespace-pre-wrap" dir="auto">
                        {c.text}
                      </p>
                    </div>
                  </div>
                  {c.replies.length ? (
                    <div className="ms-11 space-y-2 border-s-2 border-border ps-3">
                      {c.replies.map((r) => (
                        <div key={r.index} className="text-sm">
                          <span className="font-semibold" dir="auto">
                            {r.author.name}
                          </span>
                          {r.isOwner ? (
                            <Pill tone="blue" className="ms-2">
                              You
                            </Pill>
                          ) : null}
                          <p className="content-text whitespace-pre-wrap text-muted-foreground" dir="auto">
                            {r.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">The Replies tab drafts replies for you.</p>
          </div>
        </BentoCard>
      ) : null}

      <BentoCard icon={Users} tone="teal" title="People" count={total} subtitle="“Save to People” adds someone only when you click it. Nobody is contacted.">
        <EngagerRoster importId={row.id} rows={rows} />
        {items.skipped?.length ? (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">{items.skipped.length} pasted line(s) were skipped</summary>
            <ul className="mt-2 list-disc ps-5 text-muted-foreground">
              {items.skipped.slice(0, 50).map((s, i) => (
                <li key={i}>
                  {s.line ? `Line ${s.line}` : s.block ? `Block ${s.block}` : "Item"}: {s.reason}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </BentoCard>
    </div>
  );
}
