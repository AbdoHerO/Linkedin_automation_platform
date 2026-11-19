"use client";

import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";

import { cn } from "@/lib/utils";

import { fmtCompact, fmtInt, fmtRatioPct, fmtUsd, humanizeKey, shortDay } from "./format";

/**
 * Recharts views for the analytics dashboard (dataviz method):
 * - categorical slots 1-2 (validated blue/orange, separate light and dark steps), assigned in fixed order;
 * - thin marks: bars <= 24px with a 4px rounded data-end, 2px lines, >= 8px markers with a surface ring;
 * - solid hairline grid, one y-axis per chart, a legend only for 2+ series;
 * - every chart has a table-view twin, and missing values stay gaps/"—" (never 0).
 */

const PALETTE = "[--series-1:#2a78d6] [--series-2:#eb6834] dark:[--series-1:#3987e5] dark:[--series-2:#d95926]";
const AXIS_TICK = { fontSize: 12, fill: "var(--muted-foreground)" };
const GRID = "var(--border)";

interface Series {
  key: string;
  label: string;
  color: "var(--series-1)" | "var(--series-2)";
}

function Legend({ series, mark = "rect" }: { series: Series[]; mark?: "rect" | "line" }) {
  if (series.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span aria-hidden className={cn(mark === "rect" ? "size-2.5 rounded-sm" : "h-0.5 w-3 rounded-full")} style={{ background: s.color }} />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function TooltipCard({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; value: string | null; color?: string; mark?: "line" | "rect" }>;
}) {
  return (
    <div className="min-w-36 rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="mb-1 text-muted-foreground">{title}</p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            {r.color ? <span aria-hidden className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: r.color }} /> : null}
            <span className="font-semibold tabular-nums">{r.value ?? "—"}</span>
            <span className="text-muted-foreground">{r.value === null ? `${r.label} (not available)` : r.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DataTableView({ caption, headers, rows }: { caption: string; headers: string[]; rows: Array<Array<string | null>> }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground">Show data table</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border">
        <table className="w-full text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-muted">
            <tr>
              {headers.map((h, i) => (
                <th key={h} scope="col" className={cn("px-2 py-1.5 font-medium", i === 0 ? "text-start" : "text-end")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t">
                {r.map((c, j) => (
                  <td key={j} className={cn("px-2 py-1", j === 0 ? "text-start" : "text-end tabular-nums")}>
                    {c ?? <span title="Not available from an authorized source">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function bucketLabel(bucket: string, granularity: "day" | "week") {
  return granularity === "week" ? `Week of ${shortDay(bucket)}` : shortDay(bucket);
}

// =====================================================================
// Posts created vs published
// =====================================================================

export function ActivityChart({ series, granularity }: { series: Array<{ bucket: string; created: number; published: number }>; granularity: "day" | "week" }) {
  const keys: Series[] = [
    { key: "created", label: "Created", color: "var(--series-1)" },
    { key: "published", label: "Published", color: "var(--series-2)" },
  ];
  return (
    <div className={cn("space-y-3", PALETTE)}>
      <Legend series={keys} />
      <div className="h-60" role="img" aria-label="Posts created and published per period">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={2} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="bucket" tickFormatter={(b: string) => shortDay(b)} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={16} />
            <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={(p: TooltipContentProps) =>
                p.active && p.payload?.length ? (
                  <TooltipCard
                    title={bucketLabel(String(p.label), granularity)}
                    rows={keys.map((k) => ({ label: k.label, value: fmtInt(p.payload.find((e) => e.dataKey === k.key)?.value as number), color: k.color }))}
                  />
                ) : null
              }
            />
            {keys.map((k) => (
              <Bar key={k.key} dataKey={k.key} name={k.label} fill={k.color} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTableView
        caption="Posts created and published"
        headers={[granularity === "week" ? "Week of" : "Day", "Created", "Published"]}
        rows={series.map((s) => [s.bucket, fmtInt(s.created), fmtInt(s.published)])}
      />
    </div>
  );
}

// =====================================================================
// Ranked horizontal bars (single series)
// =====================================================================

export function RankedBars({
  data,
  valueLabel,
  format = "int",
  caption,
  extraColumns,
}: {
  data: Array<{ label: string; value: number; extra?: Array<string | null> }>;
  valueLabel: string;
  format?: "int" | "usd";
  caption: string;
  extraColumns?: string[];
}) {
  const fmt = format === "usd" ? fmtUsd : fmtInt;
  const height = Math.max(120, data.length * 32 + 24);
  return (
    <div className={cn("space-y-3", PALETTE)}>
      <div style={{ height }} role="img" aria-label={caption}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, left: 0, bottom: 0 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" allowDecimals={format === "usd"} tick={AXIS_TICK} tickLine={false} axisLine={false} tickFormatter={(v: number) => (format === "usd" ? `$${v}` : (fmtCompact(v) ?? ""))} />
            <YAxis type="category" dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} width={150} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={(p: TooltipContentProps) =>
                p.active && p.payload?.length ? (
                  <TooltipCard title={String(p.label)} rows={[{ label: valueLabel, value: fmt(p.payload[0]?.value as number), color: "var(--series-1)" }]} />
                ) : null
              }
            />
            <Bar dataKey="value" name={valueLabel} fill="var(--series-1)" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={false}>
              <LabelList dataKey="value" position="right" formatter={(v: unknown) => fmt(typeof v === "number" ? v : null) ?? ""} style={{ fontSize: 12, fill: "var(--foreground)" }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTableView caption={caption} headers={["", valueLabel, ...(extraColumns ?? [])]} rows={data.map((d) => [d.label, fmt(d.value), ...(d.extra ?? [])])} />
    </div>
  );
}

// =====================================================================
// Content categories: created vs published (two series, horizontal)
// =====================================================================

export function CategoryChart({ data }: { data: Array<{ category: string; created: number; published: number }> }) {
  const keys: Series[] = [
    { key: "created", label: "Created", color: "var(--series-1)" },
    { key: "published", label: "Published", color: "var(--series-2)" },
  ];
  const rows = data.map((d) => ({ ...d, label: humanizeKey(d.category) }));
  const height = Math.max(140, rows.length * 44 + 24);
  return (
    <div className={cn("space-y-3", PALETTE)}>
      <Legend series={keys} />
      <div style={{ height }} role="img" aria-label="Posts by content category">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 32, left: 0, bottom: 0 }} barGap={2} barCategoryGap={10}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <YAxis type="category" dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} width={150} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={(p: TooltipContentProps) =>
                p.active && p.payload?.length ? (
                  <TooltipCard
                    title={String(p.label)}
                    rows={keys.map((k) => ({ label: k.label, value: fmtInt(p.payload.find((e) => e.dataKey === k.key)?.value as number), color: k.color }))}
                  />
                ) : null
              }
            />
            {keys.map((k) => (
              <Bar key={k.key} dataKey={k.key} name={k.label} fill={k.color} radius={[0, 4, 4, 0]} maxBarSize={14} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTableView caption="Posts by category" headers={["Category", "Created", "Published"]} rows={rows.map((r) => [r.label, fmtInt(r.created), fmtInt(r.published)])} />
    </div>
  );
}

// =====================================================================
// Engagement trend (imported metrics only)
// =====================================================================

export interface TrendPoint {
  bucket: string;
  posts: number;
  postsWithMetrics: number;
  impressions: number | null;
  reactions: number | null;
  comments: number | null;
  reposts: number | null;
  engagementRate: number | null;
}

export function EngagementRateChart({ trend, granularity }: { trend: TrendPoint[]; granularity: "day" | "week" }) {
  const data = trend.map((t) => ({ ...t, ratePct: t.engagementRate === null ? null : Math.round(t.engagementRate * 10000) / 100 }));
  return (
    <div className={cn("space-y-3", PALETTE)}>
      <div className="h-56" role="img" aria-label="Engagement rate of posts published in each period">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="bucket" tickFormatter={(b: string) => shortDay(b)} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={16} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
              content={(p: TooltipContentProps) => {
                if (!p.active || !p.payload?.length) return null;
                const point = p.payload[0]?.payload as (typeof data)[number] | undefined;
                if (!point) return null;
                return (
                  <TooltipCard
                    title={bucketLabel(point.bucket, granularity)}
                    rows={[
                      { label: "engagement rate", value: fmtRatioPct(point.engagementRate), color: "var(--series-1)" },
                      { label: `posts with metrics of ${point.posts} published`, value: fmtInt(point.postsWithMetrics) },
                    ]}
                  />
                );
              }}
            />
            <Line
              type="monotone"
              dataKey="ratePct"
              name="Engagement rate"
              stroke="var(--series-1)"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              connectNulls={false}
              dot={{ r: 4, fill: "var(--series-1)", stroke: "var(--card)", strokeWidth: 2 }}
              activeDot={{ r: 5, fill: "var(--series-1)", stroke: "var(--card)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTableView
        caption="Engagement by period"
        headers={[granularity === "week" ? "Week of" : "Day", "Posts", "With metrics", "Impressions", "Reactions", "Comments", "Reposts", "Engagement rate"]}
        rows={trend.map((t) => [
          t.bucket,
          fmtInt(t.posts),
          fmtInt(t.postsWithMetrics),
          fmtInt(t.impressions),
          fmtInt(t.reactions),
          fmtInt(t.comments),
          fmtInt(t.reposts),
          fmtRatioPct(t.engagementRate),
        ])}
      />
    </div>
  );
}

export function ImpressionsChart({ trend, granularity }: { trend: TrendPoint[]; granularity: "day" | "week" }) {
  return (
    <div className={cn("space-y-3", PALETTE)}>
      <div className="h-56" role="img" aria-label="Impressions of posts published in each period">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={trend} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="bucket" tickFormatter={(b: string) => shortDay(b)} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={16} />
            <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => fmtCompact(v) ?? ""} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.6 }}
              content={(p: TooltipContentProps) => {
                if (!p.active || !p.payload?.length) return null;
                const point = p.payload[0]?.payload as TrendPoint | undefined;
                if (!point) return null;
                return (
                  <TooltipCard
                    title={bucketLabel(point.bucket, granularity)}
                    rows={[
                      { label: "impressions", value: fmtInt(point.impressions), color: "var(--series-1)" },
                      { label: "posts with metrics", value: fmtInt(point.postsWithMetrics) },
                    ]}
                  />
                );
              }}
            />
            <Bar dataKey="impressions" name="Impressions" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
