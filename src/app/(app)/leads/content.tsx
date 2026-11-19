import { Plus, Users } from "lucide-react";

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

export async function LeadsContent({ searchParams }: { searchParams: PageProps<"/leads">["searchParams"] }) {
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
    <div className="flex flex-wrap gap-2">
      <LeadFormDialog
        allTags={tagOptions}
        trigger={
          <Button>
            <Plus /> Add lead
          </Button>
        }
      />
      <LeadImportDialog />
      <TagManagerDialog tags={tags.map((t) => ({ id: t.id, name: t.name, color: t.color, leads: t._count.leads }))} />
    </div>
  );

  if (!stats.total) {
    return (
      <div className="space-y-4">
        {actions}
        <EmptyState
          icon={Users}
          title="No leads yet"
          description="Add someone you are in a real conversation with, import a CSV (for example LinkedIn's connections export), or add engagers from the Engagement Monitor with one click."
        />
      </div>
    );
  }

  const tiles = [
    { label: "Leads", value: stats.total },
    { label: "Follow-ups due", value: stats.followUpsDue },
    { label: "Interested", value: stats.byStatus.INTERESTED ?? 0 },
    { label: "Converted", value: stats.byStatus.CONVERTED ?? 0 },
  ];

  return (
    <div className="space-y-4">
      {actions}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} size="sm">
            <CardContent className="space-y-1">
              <p className="text-sm text-muted-foreground">{t.label}</p>
              <p className="text-2xl font-semibold">{t.value.toLocaleString()}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <LeadFilters filters={filters} tags={tags} total={rows.length} />
      <LeadsTable leads={rows} allTags={tagOptions} todayEnd={endOfTodayUtc().toISOString()} />
    </div>
  );
}
