import { CalendarClock, Plus, Users } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/app/states";
import { LeadFilters, type LeadFilterValues } from "@/components/leads/lead-filters";
import { LeadFormDialog } from "@/components/leads/lead-form-dialog";
import { LeadImportDialog } from "@/components/leads/lead-import-dialog";
import { LeadsTable, type LeadRow } from "@/components/leads/leads-table";
import { TagManagerDialog } from "@/components/leads/tag-manager-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { LeadSource, LeadStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/session";
import { endOfTodayUtc, getLeadStats, LEAD_SOURCES, LEAD_STATUSES, listLeads, listLeadTags, type FollowUpFilter } from "@/services/leads";

const pick = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Engagement → People: the owner's career network (recruiters, hiring managers, peers, mentors).
 * Same Lead model, services and actions as the former Leads & CRM page; only the wording changed.
 */
export async function PeopleList({ searchParams }: { searchParams: PageProps<"/engagement/people">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const status = pick(params.status);
  const source = pick(params.source);
  const followUp = pick(params.followUp);
  const tag = pick(params.tag).slice(0, 40);
  const filters: LeadFilterValues = {
    status: (LEAD_STATUSES as string[]).includes(status) ? status : "ALL",
    source: (LEAD_SOURCES as string[]).includes(source) ? source : "ALL",
    followUp: ["due", "upcoming", "none"].includes(followUp) ? followUp : "ALL",
    tag: tag || "ALL",
  };

  const [leads, tags, stats] = await Promise.all([
    listLeads(user.id, {
      status: filters.status as LeadStatus | "ALL",
      source: filters.source as LeadSource | "ALL",
      followUp: filters.followUp as FollowUpFilter | "ALL",
      tag: filters.tag,
    }),
    listLeadTags(user.id),
    getLeadStats(user.id),
  ]);

  const rows: LeadRow[] = leads.map((l) => ({
    id: l.id,
    fullName: l.fullName,
    linkedinUrl: l.linkedinUrl,
    company: l.company,
    jobTitle: l.jobTitle,
    industry: l.industry,
    location: l.location,
    source: l.source,
    status: l.status,
    notes: l.notes,
    lastInteractionAt: l.lastInteractionAt,
    followUpAt: l.followUpAt,
    aiUpdatedAt: l.aiUpdatedAt,
    tags: l.tags,
    interactions: l._count.replyDrafts + l._count.messageDrafts + l._count.conversations,
  }));
  const tagOptions = tags.map((t) => ({ name: t.name, color: t.color }));

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <LeadFormDialog
        allTags={tagOptions}
        trigger={
          <Button>
            <Plus /> Add a person
          </Button>
        }
      />
      <LeadImportDialog />
      <TagManagerDialog tags={tags.map((t) => ({ id: t.id, name: t.name, color: t.color, leads: t._count.leads }))} />
      <p className="basis-full text-xs text-muted-foreground">
        LinkedIn does not let apps search people, send invitations or send messages. Add the people you meet, import LinkedIn&apos;s connections export (CSV), or
        save the people who engaged with your posts (below).
      </p>
    </div>
  );

  if (!stats.total) {
    return (
      <section className="space-y-4" aria-label="Your people">
        {actions}
        <EmptyState
          icon={Users}
          title="Nobody saved yet"
          description="Add a recruiter, a hiring manager, a peer or a mentor you are really in touch with. Set a follow-up date and the app reminds you here."
        />
      </section>
    );
  }

  const tiles = [
    { label: "People", value: stats.total, href: null },
    { label: "Follow-ups due", value: stats.followUpsDue, href: "/engagement/people?followUp=due" },
    { label: "In conversation", value: stats.byStatus.INTERESTED ?? 0, href: "/engagement/people?status=INTERESTED" },
    { label: "Opportunities", value: stats.byStatus.CONVERTED ?? 0, href: "/engagement/people?status=CONVERTED" },
  ] as const;

  return (
    <section className="space-y-4" aria-label="Your people">
      {actions}
      {stats.followUpsDue && filters.followUp !== "due" ? (
        <Link
          href="/engagement/people?followUp=due"
          className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm hover:bg-amber-500/10"
        >
          <CalendarClock className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <span>
            <strong>
              {stats.followUpsDue} follow-up{stats.followUpsDue === 1 ? "" : "s"} due
            </strong>{" "}
            · show who to get back to today
          </span>
        </Link>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => {
          const body = (
            <CardContent className="space-y-1">
              <p className="text-sm text-muted-foreground">{t.label}</p>
              <p className="text-2xl font-semibold">{t.value.toLocaleString()}</p>
            </CardContent>
          );
          return t.href ? (
            <Link key={t.label} href={t.href} className="rounded-xl transition-colors hover:bg-muted/40">
              <Card size="sm">{body}</Card>
            </Link>
          ) : (
            <Card key={t.label} size="sm">
              {body}
            </Card>
          );
        })}
      </div>
      <LeadFilters filters={filters} tags={tags} total={rows.length} />
      <LeadsTable leads={rows} allTags={tagOptions} todayEnd={endOfTodayUtc().toISOString()} />
    </section>
  );
}
