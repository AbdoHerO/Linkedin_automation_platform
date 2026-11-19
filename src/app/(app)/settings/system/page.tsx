import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import { Suspense } from "react";

import { DateTime } from "@/components/app/date-time";
import { PageHeader, PageSkeleton } from "@/components/app/states";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getEnvStatus } from "@/lib/env";

export const metadata = { title: "System & audit" };

export default function SystemPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="System & audit"
        description="Configuration status (never the values), AI spend and the immutable audit trail."
      />
      <Suspense fallback={<PageSkeleton rows={5} />}>
        <SystemContent />
      </Suspense>
    </div>
  );
}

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

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Configuration</CardTitle>
          <CardDescription>Read from the server environment (.env.local locally, hosting provider settings in production). Fill values yourself — see docs/ENVIRONMENT_SETUP.md.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {groups.map((g) => (
            <div key={g}>
              <p className="mb-1 text-sm font-semibold">{g}</p>
              <ul className="grid gap-1 md:grid-cols-2">
                {env
                  .filter((e) => e.group === g)
                  .map((e) => (
                    <li key={e.name} className="flex items-start gap-2 text-sm">
                      {e.state === "configured" || e.state === "default" ? (
                        <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                      ) : e.required || e.state === "invalid" ? (
                        <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" />
                      ) : (
                        <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      )}
                      <span>
                        <code className="text-xs">{e.name}</code>{" "}
                        <span className="text-xs text-muted-foreground">
                          {e.state === "default" ? `(default: ${e.displayValue})` : e.state === "configured" && !e.secret ? `= ${e.displayValue}` : e.state === "configured" ? "(configured)" : e.state === "invalid" ? `(invalid: ${e.problem})` : e.required ? "(required, missing)" : "(optional, not set)"}
                        </span>
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AI usage this month</CardTitle>
          <CardDescription>Estimated from the token counts returned by the API and the cached price table. Verify billing in the Anthropic Console.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            {usage._count} calls · {(usage._sum.inputTokens ?? 0).toLocaleString()} input tokens ({(usage._sum.cacheReadTokens ?? 0).toLocaleString()} from cache) · {(usage._sum.outputTokens ?? 0).toLocaleString()} output tokens ·{" "}
            <span className="font-medium">${Number(usage._sum.costUsd ?? 0).toFixed(2)}</span>
          </p>
          {byFeature.length ? (
            <ul className="grid gap-1 sm:grid-cols-2">
              {byFeature.map((f) => (
                <li key={f.feature} className="flex justify-between rounded border px-2 py-1">
                  <span>{f.feature.toLowerCase().replace(/_/g, " ")}</span>
                  <span className="tabular-nums">
                    {f._count} · ${Number(f._sum.costUsd ?? 0).toFixed(3)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Audit trail</CardTitle>
          <CardDescription>Append-only at the database level (updates and deletes are rejected). Latest 100 events.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Entity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="whitespace-nowrap text-xs"><DateTime value={l.createdAt} /></TableCell>
                    <TableCell className="text-xs">{l.actorType.toLowerCase()}</TableCell>
                    <TableCell className="font-mono text-xs">{l.action}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {l.entityType}
                      {l.entityId ? ` · ${l.entityId.slice(0, 10)}` : ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
