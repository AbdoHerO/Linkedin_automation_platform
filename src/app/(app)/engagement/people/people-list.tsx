import { CalendarClock, MessagesSquare, Plus, Trophy, Users } from "lucide-react";

import { Em, StatTile } from "@/components/app/kit";
import { EmptyState } from "@/components/app/states";
import { SURFACE } from "@/components/engagement/bento";
import { LeadFilters, type LeadFilterValues } from "@/components/leads/lead-filters";
import { LeadFormDialog } from "@/components/leads/lead-form-dialog";
import { LeadImportDialog } from "@/components/leads/lead-import-dialog";
import { LeadsTable, type LeadRow } from "@/components/leads/leads-table";
import { TagManagerDialog } from "@/components/leads/tag-manager-dialog";
import { Button } from "@/components/ui/button";
import type { LeadSource, LeadStatus } from "@/generated/prisma/enums";
import { requireUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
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
  const filtered = Object.values(filters).some((v) => v !== "ALL");

  const header = (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="font-heading text-2xl font-extrabold tracking-tight">Your network</h2>
        <p className="text-sm text-muted-foreground">
          {stats.total ? (
            <>
              {stats.total.toLocaleString()} {stats.total === 1 ? "person" : "people"}
              {" · "}
              {stats.followUpsDue ? (
                <Em tone="orange">
                  {stats.followUpsDue} follow-up{stats.followUpsDue === 1 ? "" : "s"} due
                </Em>
              ) : (
                "no follow-up due"
              )}
            </>
          ) : (
            "Recruiters, hiring managers, peers and mentors you stay in touch with"
          )}
        </p>
      </div>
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
      </div>
    </div>
  );

  if (!stats.total) {
    return (
      <section className="space-y-5" aria-label="Your people">
        {header}
        <EmptyState
          icon={Users}
          title="Nobody saved yet"
          description="Add someone you are really in touch with, import LinkedIn's connections export (CSV), or save the people who engaged with your posts (below)."
        />
      </section>
    );
  }

  return (
    <section className="space-y-5" aria-label="Your people">
      {header}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile href="/engagement/people" icon={Users} tone="blue" label="People" value={stats.total.toLocaleString()} hint={filtered ? "Clear the filters" : undefined} />
        <StatTile
          href="/engagement/people?followUp=due"
          icon={CalendarClock}
          tone="orange"
          label="Follow-ups due"
          value={stats.followUpsDue}
          active={filters.followUp === "due"}
        />
        <StatTile
          href="/engagement/people?status=INTERESTED"
          icon={MessagesSquare}
          tone="violet"
          label="In conversation"
          value={stats.byStatus.INTERESTED ?? 0}
          active={filters.status === "INTERESTED"}
        />
        <StatTile
          href="/engagement/people?status=CONVERTED"
          icon={Trophy}
          tone="green"
          label="Opportunities"
          value={stats.byStatus.CONVERTED ?? 0}
          active={filters.status === "CONVERTED"}
        />
      </div>
      <div className={cn(SURFACE, "p-4 md:p-5")}>
        <LeadsTable leads={rows} allTags={tagOptions} todayEnd={endOfTodayUtc().toISOString()} toolbar={<LeadFilters filters={filters} tags={tags} total={rows.length} />} />
      </div>
    </section>
  );
}
