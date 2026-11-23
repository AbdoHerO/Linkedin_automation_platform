import { Workflow as WorkflowIcon } from "lucide-react";
import Link from "next/link";

import { DateTime } from "@/components/app/date-time";
import { EmptyState } from "@/components/app/states";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { listWorkflows } from "@/services/workflows/crud";
import { WORKFLOW_TEMPLATES } from "@/services/workflows/templates";
import { ACTION_INFO, TRIGGER_INFO } from "@/services/workflows/types";

import { NewWorkflowButtons } from "./automations-client";

export async function AutomationsContent() {
  const user = await requireUser();
  const workflows = await listWorkflows(user.id);
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Your workflows</h2>
          <NewWorkflowButtons templates={[]} />
        </div>
        {workflows.length === 0 ? (
          <EmptyState icon={WorkflowIcon} title="No workflows yet" description="Start from a template below. Templates are created disabled, with automatic publishing off." />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {workflows.map((wf) => {
              const last = wf.executions[0];
              return (
                <Link key={wf.id} href={`/automations/${wf.id}`} className="block">
                  <Card className="h-full transition hover:border-[#0A66C2]">
                    <CardHeader>
                      <CardTitle className="flex items-start justify-between gap-2 text-base">
                        <span>{wf.name}</span>
                        <span className="flex shrink-0 gap-1">
                          <StatusBadge status={!wf.enabled ? "DISABLED" : wf.status === "PAUSED" ? "PAUSED" : "ACTIVE"} label={!wf.enabled ? "Disabled" : wf.status === "PAUSED" ? "Paused" : "Active"} />
                          {wf.allowAutoPublish ? <Badge variant="destructive">Auto-publish on</Badge> : null}
                        </span>
                      </CardTitle>
                      <CardDescription>
                        {TRIGGER_INFO[wf.triggerType].label}
                        {wf.nextRunAt ? (
                          <>
                            {" "}
                            · next run <DateTime value={wf.nextRunAt} />
                          </>
                        ) : null}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                      <p className="text-muted-foreground">{wf.steps.map((s) => ACTION_INFO[s.actionType].label).join(" → ")}</p>
                      {last ? (
                        <p className="text-xs">
                          Last run: <StatusBadge status={last.status} /> <DateTime value={last.createdAt} />
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">Never run</p>
                      )}
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Templates</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {WORKFLOW_TEMPLATES.map((t) => (
            <Card key={t.key}>
              <CardHeader>
                <CardTitle className="text-base">{t.name}</CardTitle>
                <CardDescription>{t.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-xs text-muted-foreground">
                  Trigger: {TRIGGER_INFO[t.triggerType].label}
                  {t.triggerConfig.cron ? ` (${t.triggerConfig.cron})` : ""}
                </p>
                <ol className="list-decimal space-y-0.5 ps-5 text-xs">
                  {t.steps.map((s, i) => (
                    <li key={i}>
                      {ACTION_INFO[s.actionType].label}
                      {ACTION_INFO[s.actionType].external ? <span className="text-amber-600"> (external — needs explicit auto-publish)</span> : null}
                    </li>
                  ))}
                </ol>
                <NewWorkflowButtons templates={[{ key: t.key, label: "Use template" }]} />
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Weekly engine example: every Monday it generates 7 ideas, a weekly plan, drafts, humanizes and audits them, then places them in the Approval Center. Pair it with &quot;Schedule approved drafts&quot; ({humanizeEnum("APPROVED_DRAFT")} trigger) to schedule after you approve.
        </p>
      </section>
    </div>
  );
}
