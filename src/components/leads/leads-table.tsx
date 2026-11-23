"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { ExternalLink, Pencil, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { deleteLeadAction } from "@/app/(app)/engagement/people/actions";
import { DataTable } from "@/components/app/data-table";
import { InitialsAvatar } from "@/components/app/kit";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";

import { connectionNoteHref, formatDay, leadToFormValues, sourceLabel, statusLabel } from "./constants";
import { LeadFormDialog } from "./lead-form-dialog";
import { FollowUpPill, LeadStatusPill } from "./status-pill";
import { TagList } from "./tag-badge";

export interface LeadRow {
  id: string;
  fullName: string;
  linkedinUrl: string | null;
  company: string | null;
  jobTitle: string | null;
  industry: string | null;
  location: string | null;
  source: string;
  status: string;
  notes: string | null;
  lastInteractionAt: Date | null;
  followUpAt: Date | null;
  aiUpdatedAt: Date | null;
  tags: Array<{ id: string; name: string; color: string }>;
  interactions: number;
}

const Dash = () => (
  <span className="text-muted-foreground" title="Not set">
    —
  </span>
);

/** People as a white table: avatar, name and role, status pill, tags, source, last interaction, follow-up. */
export function LeadsTable({
  leads,
  allTags,
  todayEnd,
  toolbar,
}: {
  leads: LeadRow[];
  allTags: Array<{ name: string; color: string }>;
  todayEnd: string;
  toolbar?: React.ReactNode;
}) {
  const [toDelete, setToDelete] = useState<LeadRow | null>(null);
  const remove = useServerAction(deleteLeadAction, { onSuccess: () => setToDelete(null) });

  const columns = useMemo<ColumnDef<LeadRow>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: (l) => `${l.fullName} ${l.jobTitle ?? ""} ${l.company ?? ""} ${l.location ?? ""} ${l.industry ?? ""}`,
        sortingFn: (a, b) => a.original.fullName.localeCompare(b.original.fullName),
        cell: ({ row }) => {
          const l = row.original;
          return (
            <div className="flex min-w-52 items-center gap-3">
              <InitialsAvatar name={l.fullName} size={36} />
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Link href={`/engagement/people/${l.id}`} className="font-semibold hover:text-primary" dir="auto">
                    {l.fullName}
                  </Link>
                  {l.linkedinUrl ? (
                    <a href={l.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground" aria-label={`${l.fullName} on LinkedIn`}>
                      <ExternalLink className="size-3.5" />
                    </a>
                  ) : null}
                </div>
                <p className="max-w-56 truncate text-xs text-muted-foreground" dir="auto">
                  {[l.jobTitle, l.company].filter(Boolean).join(" · ") || "No title or company recorded"}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (l) => statusLabel(l.status),
        cell: ({ row }) => <LeadStatusPill status={row.original.status} className="whitespace-nowrap" />,
      },
      {
        id: "tags",
        header: "Tags",
        accessorFn: (l) => l.tags.map((t) => t.name).join(" "),
        enableSorting: false,
        cell: ({ row }) => (row.original.tags.length ? <TagList tags={row.original.tags} /> : <Dash />),
      },
      {
        id: "source",
        header: "Source",
        accessorFn: (l) => sourceLabel(l.source),
        cell: ({ getValue }) => <span className="text-sm whitespace-nowrap text-muted-foreground">{getValue<string>()}</span>,
      },
      {
        id: "lastInteraction",
        header: "Last interaction",
        accessorFn: (l) => formatDay(l.lastInteractionAt) ?? "",
        cell: ({ row }) => <span className="text-sm tabular-nums text-muted-foreground">{formatDay(row.original.lastInteractionAt) ?? <Dash />}</span>,
      },
      {
        id: "followUp",
        header: "Follow-up",
        accessorFn: (l) => formatDay(l.followUpAt) ?? "",
        cell: ({ row }) => {
          const d = row.original.followUpAt;
          if (!d) return <Dash />;
          return <FollowUpPill date={d} due={new Date(d).toISOString() <= todayEnd} className="whitespace-nowrap" />;
        },
      },
      {
        id: "actions",
        header: () => <span className="sr-only">Actions</span>,
        enableSorting: false,
        cell: ({ row }) => {
          const l = row.original;
          return (
            <div className="flex items-center justify-end gap-0.5">
              <Button variant="ghost" size="icon-sm" asChild>
                <Link href={connectionNoteHref(l.id)} aria-label={`Write a connection note to ${l.fullName}`} title="Write connection note">
                  <Send className="rtl:-scale-x-100" />
                </Link>
              </Button>
              <LeadFormDialog
                leadId={l.id}
                initial={leadToFormValues(l)}
                allTags={allTags}
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${l.fullName}`}>
                    <Pencil />
                  </Button>
                }
              />
              <Button variant="ghost" size="icon-sm" aria-label={`Remove ${l.fullName}`} onClick={() => setToDelete(l)}>
                <Trash2 />
              </Button>
            </div>
          );
        },
      },
    ],
    [allTags, todayEnd],
  );

  return (
    <>
      <DataTable columns={columns} data={leads} searchPlaceholder="Search name, title, company…" emptyMessage="Nobody matches these filters." pageSize={25} toolbar={toolbar} />
      <AlertDialog open={Boolean(toDelete)} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {toDelete?.fullName} from People?</AlertDialogTitle>
            <AlertDialogDescription>
              They are hidden from your list (nothing is deleted on LinkedIn). Linked drafts keep their history. Adding the same LinkedIn URL again brings them back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (toDelete) void remove.run(toDelete.id);
              }}
              disabled={remove.pending}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
