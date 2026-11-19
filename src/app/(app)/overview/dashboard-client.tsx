"use client";

import { CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";

import { markAllReadAction } from "./actions";

export function RangeFilter({ current, from, to }: { current: string; from: string; to: string }) {
  const router = useRouter();
  const [custom, setCustom] = useState({ from, to });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToggleGroup
        type="single"
        variant="outline"
        value={current}
        onValueChange={(v) => v && v !== "custom" && router.push(`/overview?range=${v}`)}
        aria-label="Date range"
      >
        <ToggleGroupItem value="today">Today</ToggleGroupItem>
        <ToggleGroupItem value="7d">7 days</ToggleGroupItem>
        <ToggleGroupItem value="30d">30 days</ToggleGroupItem>
        <ToggleGroupItem value="90d">90 days</ToggleGroupItem>
        <ToggleGroupItem value="custom">Custom</ToggleGroupItem>
      </ToggleGroup>
      <div className="flex items-center gap-1">
        <Input type="date" className="w-36" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} aria-label="From" />
        <span className="text-muted-foreground">→</span>
        <Input type="date" className="w-36" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} aria-label="To" />
        <Button variant="outline" size="sm" onClick={() => router.push(`/overview?range=custom&from=${custom.from}&to=${custom.to}`)}>
          Apply
        </Button>
      </div>
    </div>
  );
}

export function ActivityChart({ data }: { data: Array<{ day: string; count: number }> }) {
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} fontSize={11} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} />
          <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
          <Bar dataKey="count" name="Posts" fill="#0A66C2" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MarkAllReadButton() {
  const mark = useServerAction(markAllReadAction, { success: null });
  return (
    <PendingButton size="sm" variant="ghost" pending={mark.pending} onClick={() => mark.run()}>
      <CheckCheck /> Mark all read
    </PendingButton>
  );
}
