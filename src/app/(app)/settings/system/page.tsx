import { Activity, CircleCheck, CircleDashed, CircleDollarSign, CircleX, Cpu, ScrollText, Server, Settings2 } from "lucide-react";
import { Suspense } from "react";

import { DateTime } from "@/components/app/date-time";
import { Em, PageTitle, Pill, StatTile } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getEnvStatus } from "@/lib/env";

import { SettingsCard } from "../settings-card";

export const metadata = { title: "System & audit" };

export default function SystemPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle icon={Server} tone="slate" title="System & audit" />
          <PageSkeleton rows={5} />
        </div>
      }
    >
      <SystemContent />
    </Suspense>
  );
}

const tokens = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}k` : String(n));

async function SystemContent() {
  const user = await requireUser();
  const env = getEnvStatus();
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [usage, byFeature, logs] = await Promise.all([
    db.aIUsage.aggregate({ where: { userId: user.id, createdAt: { gte: monthStart } }, _sum: { costUsd: true, inputTokens: true, outputTokens: true, cacheReadTokens: true }, _count: true }),
    db.aIUsage.groupBy({ by: ["feature"], where: { userId: user.id, createdAt: { gte: monthStart } }, _sum: { costUsd: true }, _count: true }),
    db.auditLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  const groups = [...new Set(env.map((e) => e.group))];
  const ok = env.filter((e) => e.state === "configured" || e.state === "default").length;
  const problems = env.filter((e) => e.state === "invalid" || (e.required && e.state !== "configured" && e.state !== "default")).length;
  const cost = Number(usage._sum.costUsd ?? 0);
  const features = [...byFeature].sort((a, b) => Number(b._sum.costUsd ?? 0) - Number(a._sum.costUsd ?? 0));
  const maxCost = Math.max(...features.map((f) => Number(f._sum.costUsd ?? 0)), 0.000001);

  return (
    <div className="space-y-6">
      <PageTitle
        icon={Server}
        tone="slate"
        title="System & audit"
        subtitle={
          <>
            {problems ? <Em tone="red">{problems === 1 ? "1 setting needs attention" : `${problems} settings need attention`}</Em> : <Em tone="green">Configuration OK</Em>} · ${cost.toFixed(2)} of AI this month · values are never shown
          </>
        }
      />

      <section aria-label="This month" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile icon={Activity} tone="blue" label="AI calls this month" value={usage._count} />
        <StatTile icon={Cpu} tone="violet" label="Tokens in / out" value={`${tokens(usage._sum.inputTokens ?? 0)} / ${tokens(usage._sum.outputTokens ?? 0)}`} hint={`${tokens(usage._sum.cacheReadTokens ?? 0)} input tokens from cache`} />
        <StatTile icon={CircleDollarSign} tone="green" label="Estimated cost" value={`$${cost.toFixed(2)}`} hint="Verify billing in the Anthropic Console" />
        <StatTile icon={Settings2} tone={problems ? "red" : "teal"} label="Configured" value={`${ok} / ${env.length}`} hint={problems ? `${problems} to fix` : undefined} />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <SettingsCard icon={Settings2} tone="slate" title="Configuration" hint="Server environment. Provider keys (Claude, LinkedIn, Google, OpenAI, JSearch, Apify) are managed in Settings → API keys.">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g} className="rounded-2xl bg-muted/40 p-3 dark:bg-white/[0.03]">
                <p className="mb-2 text-sm font-semibold">{g}</p>
                <ul className="space-y-1.5">
                  {env
                    .filter((e) => e.group === g)
                    .map((e) => (
                      <li key={e.name} className="flex items-start gap-2 text-sm">
                        {e.state === "configured" || e.state === "default" ? (
                          <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="OK" />
                        ) : e.required || e.state === "invalid" ? (
                          <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="Problem" />
                        ) : (
                          <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Optional" />
                        )}
                        <span className="min-w-0 break-words">
                          <code className="text-xs">{e.name}</code>{" "}
                          <span className="text-xs text-muted-foreground">
                            {e.state === "default"
                              ? `(default: ${e.displayValue})`
                              : e.state === "configured" && !e.secret
                                ? `= ${e.displayValue}`
                                : e.state === "configured"
                                  ? "(configured)"
                                  : e.state === "invalid"
                                    ? `(invalid: ${e.problem})`
                                    : e.required
                                      ? "(required, missing)"
                                      : "(optional, not set)"}
                          </span>
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </SettingsCard>

        <SettingsCard icon={CircleDollarSign} tone="green" title="AI spend by feature">
          {features.length ? (
            <ul className="space-y-2.5">
              {features.map((f) => {
                const value = Number(f._sum.costUsd ?? 0);
                return (
                  <li key={f.feature} className="space-y-1 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate capitalize">{f.feature.toLowerCase().replace(/_/g, " ")}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {f._count} · <span className="font-semibold text-foreground">${value.toFixed(3)}</span>
                      </span>
                    </div>
                    <span className="block h-2 overflow-hidden rounded-full bg-muted dark:bg-white/10">
                      <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(2, Math.round((value / maxCost) * 100))}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">No AI calls this month.</p>
          )}
        </SettingsCard>
      </div>

      <SettingsCard icon={ScrollText} tone="violet" title="Audit trail" hint="Append-only: updates and deletes are rejected by the database. Latest 100 events." actions={<Pill tone="violet">{logs.length}</Pill>}>
        <div className="max-h-[32rem] overflow-auto rounded-2xl ring-1 ring-black/[0.05] dark:ring-white/[0.07]">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="ps-4">When</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead className="pe-4">Entity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="ps-4 text-xs whitespace-nowrap">
                    <DateTime value={l.createdAt} />
                  </TableCell>
                  <TableCell className="text-xs">
                    <Pill tone={l.actorType === "USER" ? "blue" : l.actorType === "SYSTEM" ? "slate" : "violet"}>{l.actorType.toLowerCase()}</Pill>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{l.action}</TableCell>
                  <TableCell className="pe-4 text-xs text-muted-foreground">
                    {l.entityType}
                    {l.entityId ? ` · ${l.entityId.slice(0, 10)}` : ""}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </SettingsCard>
    </div>
  );
}
