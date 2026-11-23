"use client";

import { Download, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import { FOLLOW_UP_OPTIONS, LEAD_SOURCE_OPTIONS, LEAD_STATUS_OPTIONS } from "./constants";
import { formatCount } from "@/lib/format";

export interface LeadFilterValues {
  status: string;
  tag: string;
  source: string;
  followUp: string;
}

export function filtersToQuery(filters: LeadFilterValues): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v && v !== "ALL") params.set(k, v);
  const q = params.toString();
  return q ? `?${q}` : "";
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  allLabel: string;
}) {
  return (
    <Select value={value || "ALL"} onValueChange={onChange}>
      <SelectTrigger size="sm" className="min-w-36" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="ALL">{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function LeadFilters({ filters, tags, total }: { filters: LeadFilterValues; tags: Array<{ name: string }>; total: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const update = (key: keyof LeadFilterValues, value: string) =>
    startTransition(() => router.push(`${pathname}${filtersToQuery({ ...filters, [key]: value })}`));
  const active = Object.values(filters).some((v) => v && v !== "ALL");

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
      <FilterSelect label="Status" value={filters.status} onChange={(v) => update("status", v)} options={LEAD_STATUS_OPTIONS} allLabel="All statuses" />
      <FilterSelect label="Tag" value={filters.tag} onChange={(v) => update("tag", v)} options={tags.map((t) => ({ value: t.name, label: t.name }))} allLabel="All tags" />
      <FilterSelect label="Source" value={filters.source} onChange={(v) => update("source", v)} options={LEAD_SOURCE_OPTIONS} allLabel="All sources" />
      <FilterSelect label="Follow-up" value={filters.followUp} onChange={(v) => update("followUp", v)} options={FOLLOW_UP_OPTIONS} allLabel="Any follow-up" />
      {active ? (
        <Button variant="ghost" size="sm" onClick={() => startTransition(() => router.push(pathname))}>
          <X /> Clear
        </Button>
      ) : null}
      <span className="text-sm text-muted-foreground tabular-nums">
        {formatCount(total)} {total === 1 ? "person" : "people"}
      </span>
      <Button variant="outline" size="sm" asChild className="ms-auto">
        <a href={`/api/leads/export${filtersToQuery(filters)}`} download>
          <Download /> Export CSV
        </a>
      </Button>
    </div>
  );
}
