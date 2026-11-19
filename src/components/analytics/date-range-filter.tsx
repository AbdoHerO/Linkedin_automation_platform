"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
  { value: "custom", label: "Custom" },
] as const;

/** One filter row above everything it scopes: presets first, custom range last. Days are UTC. */
export function DateRangeFilter({ range, fromDay, toDay, error }: { range: string; fromDay: string; toDay: string; error?: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [showCustom, setShowCustom] = useState(range === "custom");
  const [from, setFrom] = useState(fromDay);
  const [to, setTo] = useState(toDay);

  const go = (query: string) => startTransition(() => router.push(`${pathname}?${query}`));

  return (
    <div className="flex flex-wrap items-center gap-3" aria-busy={pending}>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={showCustom ? "custom" : range}
        onValueChange={(v) => {
          if (!v) return;
          if (v === "custom") setShowCustom(true);
          else {
            setShowCustom(false);
            go(`range=${v}`);
          }
        }}
        aria-label="Date range"
      >
        {PRESETS.map((p) => (
          <ToggleGroupItem key={p.value} value={p.value}>
            {p.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {showCustom ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            go(`range=custom&from=${from}&to=${to}`);
          }}
        >
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8 w-40" aria-label="From" required />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8 w-40" aria-label="To" required />
          <Button type="submit" size="sm" disabled={pending}>
            Apply
          </Button>
        </form>
      ) : null}
      <span className="text-xs text-muted-foreground">
        {fromDay} → {toDay} (UTC)
      </span>
      {error ? <span className="text-sm text-destructive">{error}</span> : null}
    </div>
  );
}
