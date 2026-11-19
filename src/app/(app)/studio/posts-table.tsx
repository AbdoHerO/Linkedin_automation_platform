"use client";

import type { ColumnDef } from "@tanstack/react-table";
import Link from "next/link";
import { useMemo, useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { DataTable } from "@/components/app/data-table";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Unavailable } from "@/components/app/states";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface PostRow {
  id: string;
  title: string;
  status: string;
  category: string;
  language: string;
  origin: string;
  format: string;
  qualityScore: number | null;
  humanScore: number | null;
  updatedAt: string;
  excerpt: string;
}

const STATUSES = ["ALL", "DRAFT", "PENDING_APPROVAL", "APPROVED", "SCHEDULED", "PUBLISHED", "FAILED", "REJECTED"];

export function PostsTable({ rows }: { rows: PostRow[] }) {
  const [status, setStatus] = useState("ALL");
  const data = useMemo(() => (status === "ALL" ? rows : rows.filter((r) => r.status === status)), [rows, status]);

  const columns: ColumnDef<PostRow>[] = [
    {
      accessorKey: "title",
      header: "Post",
      cell: ({ row }) => (
        <Link href={`/studio/posts/${row.original.id}`} className="block max-w-md space-y-0.5">
          <span className="font-medium hover:underline">{row.original.title}</span>
          <span dir="auto" className="block truncate text-xs text-muted-foreground">
            {row.original.excerpt}
          </span>
        </Link>
      ),
    },
    { accessorKey: "status", header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    { accessorKey: "category", header: "Type", cell: ({ row }) => <span className="text-sm">{humanizeEnum(row.original.category)}</span> },
    { accessorKey: "language", header: "Lang" },
    {
      accessorKey: "qualityScore",
      header: "Quality",
      cell: ({ row }) => (row.original.qualityScore === null ? <Unavailable reason="Not audited yet" /> : <span className="tabular-nums">{row.original.qualityScore}</span>),
    },
    {
      accessorKey: "humanScore",
      header: "Human score",
      cell: ({ row }) => (row.original.humanScore === null ? <Unavailable reason="Not scored yet" /> : <span className="tabular-nums">{row.original.humanScore}</span>),
    },
    {
      accessorKey: "updatedAt",
      header: "Updated",
      cell: ({ row }) => <DateTime value={row.original.updatedAt} className="text-xs text-muted-foreground" />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={data}
      searchPlaceholder="Search posts…"
      emptyMessage="No posts yet — generate your first draft above."
      toolbar={
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s === "ALL" ? "All statuses" : humanizeEnum(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    />
  );
}
