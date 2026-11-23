"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ExternalLink, UserPlus } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { DataTable } from "@/components/app/data-table";
import { PendingButton } from "@/components/app/form-controls";
import { InitialsAvatar, Pill } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";

import { addEngagerToCrmAction } from "../people/monitor-actions";
import { TIER_LABELS, TierBadge } from "../people/stage-badge";

export interface RosterRow {
  index: number;
  name: string;
  headline: string | null;
  type: string;
  comment: string | null;
  profileUrl: string | null;
  leadId: string | null;
  tier: string | null;
  reason: string | null;
  signal: string | null;
  followUp: string | null;
  followUpNote: string | null;
}

const FOLLOW_UP_LABELS: Record<string, string> = {
  REPLY_TO_COMMENT: "Reply to their comment",
  COMMENT_BACK: "Comment on their next post",
  ADD_TO_CRM: "Worth saving to People",
  NONE: "No follow-up",
};

function AddToCrmButton({ importId, row }: { importId: string; row: RosterRow }) {
  const add = useServerAction(addEngagerToCrmAction, {
    success: (d) => (d.alreadyAdded ? `${row.name} is already in People` : `${row.name} saved to People`),
  });
  if (row.leadId) {
    return (
      <Button variant="ghost" size="sm" asChild>
        <Link href={`/engagement/people/${row.leadId}`}>View person</Link>
      </Button>
    );
  }
  return (
    <PendingButton variant="soft" size="sm" pending={add.pending} onClick={() => void add.run(importId, row.index)}>
      <UserPlus /> Save to People
    </PendingButton>
  );
}

export function EngagerRoster({ importId, rows }: { importId: string; rows: RosterRow[] }) {
  const columns = useMemo<ColumnDef<RosterRow>[]>(
    () => [
      { id: "index", header: "#", accessorFn: (r) => r.index, cell: ({ row }) => <span className="text-muted-foreground tabular-nums">{row.original.index}</span> },
      {
        id: "person",
        header: "Person",
        accessorFn: (r) => `${r.name} ${r.headline ?? ""}`,
        sortingFn: (a, b) => a.original.name.localeCompare(b.original.name),
        cell: ({ row }) => {
          const r = row.original;
          return (
            <div className="flex max-w-sm min-w-56 items-start gap-3">
              <InitialsAvatar name={r.name} size={34} />
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold" dir="auto">
                    {r.name}
                  </span>
                  {r.profileUrl ? (
                    <a href={r.profileUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground" aria-label={`${r.name} on LinkedIn`}>
                      <ExternalLink className="size-3.5" />
                    </a>
                  ) : null}
                </div>
                <p className="text-xs whitespace-normal text-muted-foreground" dir="auto">
                  {r.headline ?? "No headline"}
                </p>
                {r.comment ? (
                  <p className="line-clamp-3 text-xs whitespace-normal" dir="auto">
                    “{r.comment}”
                  </p>
                ) : null}
              </div>
            </div>
          );
        },
      },
      {
        id: "type",
        header: "Type",
        accessorFn: (r) => r.type,
        cell: ({ row }) => (
          <Pill tone="slate" className="capitalize">
            {row.original.type}
          </Pill>
        ),
      },
      {
        id: "tier",
        header: "Fit",
        accessorFn: (r) => (r.tier ? TIER_LABELS[r.tier] : ""),
        cell: ({ row }) =>
          row.original.tier ? (
            <div className="max-w-xs min-w-40 space-y-1">
              <TierBadge tier={row.original.tier} />
              <p className="text-xs whitespace-normal text-muted-foreground">{row.original.reason}</p>
            </div>
          ) : (
            <span className="text-muted-foreground" title="Not analysed yet">
              —
            </span>
          ),
      },
      {
        id: "followUp",
        header: "Suggested follow-up",
        accessorFn: (r) => (r.followUp ? FOLLOW_UP_LABELS[r.followUp] : ""),
        cell: ({ row }) =>
          row.original.followUp ? (
            <div className="max-w-xs min-w-40 space-y-0.5">
              <p className="text-sm font-medium">{FOLLOW_UP_LABELS[row.original.followUp] ?? row.original.followUp}</p>
              {row.original.followUpNote ? <p className="text-xs whitespace-normal text-muted-foreground">{row.original.followUpNote}</p> : null}
            </div>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => <AddToCrmButton importId={importId} row={row.original} />,
      },
    ],
    [importId],
  );
  return <DataTable columns={columns} data={rows} searchPlaceholder="Search people, headlines, tiers…" emptyMessage="Nobody found." pageSize={25} />;
}
