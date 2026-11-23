"use client";

import { ArrowDown, ChevronDown, ChevronUp, Play, Plus, RotateCcw, Save, Square, Trash2, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { EmptyState } from "@/components/app/states";
import { humanizeEnum, StatusBadge } from "@/components/app/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import {
  cancelExecutionAction,
  deleteWorkflowAction,
  retryExecutionAction,
  runNowAction,
  saveWorkflowAction,
  setAutoPublishAction,
  setEnabledAction,
  setPausedAction,
} from "../actions";

type Info = Record<string, { label: string; description: string; external?: boolean; ai?: boolean }>;

interface StepView {
  actionType: string;
  name: string | null;
  config: Record<string, unknown>;
  onFailure: string;
  maxRetries: number;
}

interface WorkflowView {
  id: string;
  name: string;
  description: string | null;
  triggerType: string;
  triggerConfig: Record<string, unknown>;
  conditions: Record<string, unknown>;
  enabled: boolean;
  status: string;
  allowAutoPublish: boolean;
  nextRunAt: string | null;
  steps: StepView[];
}

const CRON_PRESETS = [
  { value: "0 7 * * 1", label: "Every Monday 07:00" },
  { value: "0 8 * * 1", label: "Every Monday 08:00" },
  { value: "0 8 * * 1-5", label: "Weekdays 08:00" },
  { value: "0 9 * * *", label: "Every day 09:00" },
  { value: "0 18 * * 5", label: "Every Friday 18:00" },
];

const DEFAULT_CONFIG: Record<string, Record<string, unknown>> = {
  GENERATE_IDEAS: { count: 7, language: "EN" },
  GENERATE_PLAN: { period: "WEEK", postsPerWeek: 4, startInDays: 0, language: "EN" },
  GENERATE_DRAFTS: { source: "PLAN", max: 7, language: "EN" },
  HUMANIZE: { aiRewrite: false },
  AUDIT: {},
  CREATE_DRAFT: { idea: "", language: "EN" },
  REQUEST_APPROVAL: {},
  SCHEDULE_APPROVED: { fallbackHourLocal: 8 },
  PUBLISH: {},
  GENERATE_REPORT: { periodDays: 7 },
  NOTIFY: { title: "Workflow update", body: "" },
  CHECK_CONNECTION: {},
};

function StepConfigEditor({ step, onChange }: { step: StepView; onChange: (config: Record<string, unknown>) => void }) {
  const c = step.config;
  const set = (k: string, v: unknown) => onChange({ ...c, [k]: v });
  const num = (k: string, min: number, max: number, label: string) => (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Input type="number" min={min} max={max} value={Number(c[k] ?? min)} onChange={(e) => set(k, Number(e.target.value))} />
    </Field>
  );
  const language = (
    <Field>
      <FieldLabel>Language</FieldLabel>
      <LanguageSelect value={String(c.language ?? "EN")} onValueChange={(v) => set("language", v)} />
    </Field>
  );
  switch (step.actionType) {
    case "GENERATE_IDEAS":
      return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{num("count", 1, 20, "Number of ideas")}{language}</div>;
    case "GENERATE_PLAN":
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel>Period</FieldLabel>
            <Select value={String(c.period ?? "WEEK")} onValueChange={(v) => set("period", v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="WEEK">Week</SelectItem>
                <SelectItem value="MONTH">Month</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {num("postsPerWeek", 1, 7, "Posts per week")}
          {num("startInDays", 0, 30, "Start in N days")}
          {language}
        </div>
      );
    case "GENERATE_DRAFTS":
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel>Source</FieldLabel>
            <Select value={String(c.source ?? "PLAN")} onValueChange={(v) => set("source", v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PLAN">Slots of the plan created earlier in this run</SelectItem>
                <SelectItem value="IDEAS">Ideas generated earlier in this run</SelectItem>
                <SelectItem value="TRIGGER_CALENDAR_ITEM">The calendar slot that triggered the run</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {num("max", 1, 14, "Max drafts")}
          {language}
        </div>
      );
    case "HUMANIZE":
      return (
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={Boolean(c.aiRewrite)} onCheckedChange={(v) => set("aiRewrite", v)} /> Also rewrite flagged structures with Claude
        </label>
      );
    case "CREATE_DRAFT":
      return (
        <div className="grid gap-3">
          <Field>
            <FieldLabel>Idea</FieldLabel>
            <Textarea dir="auto" value={String(c.idea ?? "")} onChange={(e) => set("idea", e.target.value)} />
          </Field>
          {language}
        </div>
      );
    case "SCHEDULE_APPROVED":
      return num("fallbackHourLocal", 0, 23, "Fallback hour (local) when a post has no calendar time");
    case "GENERATE_REPORT":
      return num("periodDays", 1, 90, "Report period (days)");
    case "NOTIFY":
      return (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel>Title</FieldLabel>
            <Input value={String(c.title ?? "")} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field>
            <FieldLabel>Message</FieldLabel>
            <Input value={String(c.body ?? "")} onChange={(e) => set("body", e.target.value)} />
          </Field>
        </div>
      );
    default:
      return <p className="text-xs text-muted-foreground">No configuration needed.</p>;
  }
}

export function WorkflowBuilder({
  workflow,
  otherWorkflows,
  actionInfo,
  triggerInfo,
  publishPolicy,
}: {
  workflow: WorkflowView;
  otherWorkflows: Array<{ id: string; name: string }>;
  actionInfo: Info;
  triggerInfo: Info;
  publishPolicy: string;
}) {
  const router = useRouter();
  const [wf, setWf] = useState(workflow);
  const [addType, setAddType] = useState("NOTIFY");
  const [autoOpen, setAutoOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const save = useServerAction(saveWorkflowAction);
  const enable = useServerAction(setEnabledAction);
  const pause = useServerAction(setPausedAction);
  const autoPublish = useServerAction(setAutoPublishAction, { onSuccess: () => setAutoOpen(false) });
  const run = useServerAction(runNowAction, { success: (r) => `Run ${humanizeEnum(r.status).toLowerCase()}.` });
  const remove = useServerAction(deleteWorkflowAction, { onSuccess: () => router.push("/automations") });

  const cron = String(wf.triggerConfig.cron ?? (wf.triggerType === "WEEKLY_REPORT" ? "0 8 * * 1" : ""));
  const setTrigger = (k: string, v: unknown) => setWf({ ...wf, triggerConfig: { ...wf.triggerConfig, [k]: v } });
  const setCond = (k: string, v: unknown) => setWf({ ...wf, conditions: { ...wf.conditions, [k]: v } });
  const setStep = (i: number, patch: Partial<StepView>) => setWf({ ...wf, steps: wf.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const moveStep = (i: number, d: -1 | 1) => {
    const steps = [...wf.steps];
    const j = i + d;
    if (j < 0 || j >= steps.length) return;
    [steps[i], steps[j]] = [steps[j], steps[i]];
    setWf({ ...wf, steps });
  };
  const hasExternal = wf.steps.some((s) => actionInfo[s.actionType]?.external);

  const payload = () => ({
    name: wf.name,
    description: wf.description,
    triggerType: wf.triggerType,
    triggerConfig: Object.fromEntries(Object.entries(wf.triggerConfig).filter(([, v]) => v !== "" && v !== null && v !== undefined)),
    conditions: Object.fromEntries(Object.entries(wf.conditions).filter(([, v]) => v !== "" && v !== null && v !== undefined && v !== false)),
    steps: wf.steps.map((s) => ({ ...s, name: s.name || null })),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <Link href="/automations" className="text-xs text-muted-foreground hover:underline">
            ← Automations
          </Link>
          <Input value={wf.name} onChange={(e) => setWf({ ...wf, name: e.target.value })} className="h-auto border-none px-0 text-2xl font-semibold shadow-none focus-visible:ring-0" aria-label="Workflow name" />
          <Textarea value={wf.description ?? ""} onChange={(e) => setWf({ ...wf, description: e.target.value })} placeholder="Description" className="min-h-12 text-sm" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={workflow.enabled} onCheckedChange={(v) => enable.run({ workflowId: wf.id, enabled: v })} /> Enabled
          </label>
          {workflow.enabled ? (
            <Button variant="outline" onClick={() => pause.run({ workflowId: wf.id, paused: workflow.status !== "PAUSED" })}>
              {workflow.status === "PAUSED" ? "Resume" : "Pause"}
            </Button>
          ) : null}
          <PendingButton pending={run.pending} onClick={() => run.run({ workflowId: wf.id })}>
            <Play /> Run now
          </PendingButton>
          <PendingButton variant="outline" pending={save.pending} onClick={() => save.run({ workflowId: wf.id, workflow: payload() })}>
            <Save /> Save
          </PendingButton>
          <Button variant="ghost" size="icon" aria-label="Delete workflow" onClick={() => remove.run({ workflowId: wf.id })}>
            <Trash2 />
          </Button>
        </div>
      </div>
      {workflow.nextRunAt ? <p className="text-sm text-muted-foreground">Next scheduled run: <DateTime value={workflow.nextRunAt} /></p> : null}

      {hasExternal ? (
        <Alert variant={workflow.allowAutoPublish ? "destructive" : "default"}>
          <Zap />
          <AlertTitle>Automatic publishing is {workflow.allowAutoPublish ? "ENABLED" : "disabled"} for this workflow</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              Schedule/Publish steps only run if this switch is on AND the &quot;Publish post&quot; policy is Automatic (currently: {humanizeEnum(publishPolicy)}). Posts must still be approved; rejected or unapproved content is never published.
            </p>
            <Button variant="outline" size="sm" onClick={() => (workflow.allowAutoPublish ? autoPublish.run({ workflowId: wf.id, allow: false }) : setAutoOpen(true))}>
              {workflow.allowAutoPublish ? "Disable automatic publishing" : "Enable automatic publishing…"}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Visual flow */}
      <div className="mx-auto max-w-3xl space-y-2">
        <Card className="border-[#0A66C2]/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap className="size-4 text-[#0A66C2]" /> Trigger
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <Select value={wf.triggerType} onValueChange={(v) => setWf({ ...wf, triggerType: v, triggerConfig: {} })}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(triggerInfo).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>{triggerInfo[wf.triggerType]?.description}</FieldDescription>
            </Field>
            {wf.triggerType === "SCHEDULE" || wf.triggerType === "WEEKLY_REPORT" ? (
              <>
                <Field>
                  <FieldLabel>Schedule</FieldLabel>
                  <Select value={CRON_PRESETS.some((p) => p.value === cron) ? cron : "custom"} onValueChange={(v) => v !== "custom" && setTrigger("cron", v)}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CRON_PRESETS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="custom">Custom cron…</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>Cron expression</FieldLabel>
                  <Input value={cron} onChange={(e) => setTrigger("cron", e.target.value)} placeholder="m h dom mon dow" className="font-mono" />
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel>Timezone</FieldLabel>
                  <Input value={String(wf.triggerConfig.timezone ?? "UTC")} onChange={(e) => setTrigger("timezone", e.target.value)} />
                </Field>
              </>
            ) : null}
            {wf.triggerType === "CALENDAR_EVENT" ? (
              <Field>
                <FieldLabel>Hours before the slot</FieldLabel>
                <Input type="number" min={1} max={168} value={Number(wf.triggerConfig.leadHours ?? 24)} onChange={(e) => setTrigger("leadHours", Number(e.target.value))} />
              </Field>
            ) : null}
            {wf.triggerType === "WORKFLOW_COMPLETED" ? (
              <Field className="sm:col-span-2">
                <FieldLabel>After this workflow succeeds</FieldLabel>
                <Select value={String(wf.triggerConfig.sourceWorkflowId ?? "")} onValueChange={(v) => setTrigger("sourceWorkflowId", v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose a workflow" />
                  </SelectTrigger>
                  <SelectContent>
                    {otherWorkflows.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
            <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:col-span-2 sm:grid-cols-3">
              <Field>
                <FieldLabel>Skip if pending approvals exceed</FieldLabel>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={wf.conditions.maxPendingApprovals === undefined ? "" : Number(wf.conditions.maxPendingApprovals)}
                  onChange={(e) => setCond("maxPendingApprovals", e.target.value === "" ? undefined : Number(e.target.value))}
                  placeholder="no limit"
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={Boolean(wf.conditions.requireLinkedInConnected)} onCheckedChange={(v) => setCond("requireLinkedInConnected", v)} /> Only if LinkedIn connected
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={Boolean(wf.conditions.weekdaysOnly)} onCheckedChange={(v) => setCond("weekdaysOnly", v)} /> Weekdays only
              </label>
            </div>
          </CardContent>
        </Card>

        {wf.steps.map((step, i) => (
          <div key={i} className="space-y-2">
            <div className="flex justify-center text-muted-foreground">
              <ArrowDown className="size-4" />
            </div>
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div className="space-y-1">
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    <span className="flex size-6 items-center justify-center rounded-full bg-muted text-xs">{i + 1}</span>
                    {actionInfo[step.actionType]?.label ?? step.actionType}
                    {actionInfo[step.actionType]?.ai ? <Badge variant="outline">Claude</Badge> : null}
                    {actionInfo[step.actionType]?.external ? <Badge variant="destructive">External</Badge> : null}
                  </CardTitle>
                  <CardDescription>{actionInfo[step.actionType]?.description}</CardDescription>
                </div>
                <div className="flex shrink-0">
                  <Button size="icon" variant="ghost" aria-label="Move up" onClick={() => moveStep(i, -1)} disabled={i === 0}>
                    <ChevronUp />
                  </Button>
                  <Button size="icon" variant="ghost" aria-label="Move down" onClick={() => moveStep(i, 1)} disabled={i === wf.steps.length - 1}>
                    <ChevronDown />
                  </Button>
                  <Button size="icon" variant="ghost" aria-label="Remove step" onClick={() => setWf({ ...wf, steps: wf.steps.filter((_, j) => j !== i) })} disabled={wf.steps.length === 1}>
                    <Trash2 />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <StepConfigEditor step={step} onChange={(config) => setStep(i, { config })} />
                <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>On failure</FieldLabel>
                    <Select value={step.onFailure} onValueChange={(v) => setStep(i, { onFailure: v })}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="STOP">Stop the run</SelectItem>
                        <SelectItem value="CONTINUE">Log and continue</SelectItem>
                        <SelectItem value="RETRY">Retry, then stop</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  {step.onFailure === "RETRY" ? (
                    <Field>
                      <FieldLabel>Max retries</FieldLabel>
                      <Input type="number" min={0} max={5} value={step.maxRetries} onChange={(e) => setStep(i, { maxRetries: Number(e.target.value) })} />
                    </Field>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </div>
        ))}

        <div className="flex justify-center text-muted-foreground">
          <ArrowDown className="size-4" />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-dashed p-3">
          <Select value={addType} onValueChange={setAddType}>
            <SelectTrigger className="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(actionInfo).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => setWf({ ...wf, steps: [...wf.steps, { actionType: addType, name: null, config: { ...(DEFAULT_CONFIG[addType] ?? {}) }, onFailure: "STOP", maxRetries: 2 }] })} disabled={wf.steps.length >= 20}>
            <Plus /> Add step
          </Button>
        </div>
      </div>

      <AlertDialog open={autoOpen} onOpenChange={setAutoOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Enable automatic publishing for “{workflow.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This workflow could then schedule or publish APPROVED posts to your LinkedIn profile without a second click. It still requires the &quot;Publish post&quot; policy set to Automatic, a valid approval for the exact version, and a connected account. Type <strong>ENABLE AUTO-PUBLISH</strong> to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="ENABLE AUTO-PUBLISH" />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <PendingButton variant="destructive" pending={autoPublish.pending} disabled={confirmText !== "ENABLE AUTO-PUBLISH"} onClick={() => autoPublish.run({ workflowId: wf.id, allow: true, confirmation: confirmText })}>
              Enable
            </PendingButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface ExecutionView {
  id: string;
  status: string;
  triggerType: string;
  triggeredBy: string;
  attempt: number;
  currentStep: number;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  logs: Array<{ id: string; level: string; message: string; stepPosition: number | null; createdAt: string }>;
}

export function ExecutionHistory({ executions }: { executions: ExecutionView[] }) {
  const cancel = useServerAction(cancelExecutionAction);
  const retry = useServerAction(retryExecutionAction);
  return (
    <section className="mx-auto max-w-3xl space-y-3">
      <h2 className="text-lg font-semibold">Execution history</h2>
      {executions.length === 0 ? (
        <EmptyState title="No runs yet" description="Use Run now, or enable the workflow so its trigger can start it." />
      ) : (
        executions.map((e) => (
          <Collapsible key={e.id} className="rounded-xl border">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3">
              <CollapsibleTrigger className="flex flex-1 flex-wrap items-center gap-2 text-start text-sm">
                <StatusBadge status={e.status} />
                <DateTime value={e.createdAt} />
                <span className="text-xs text-muted-foreground">
                  {humanizeEnum(e.triggerType)} · by {e.triggeredBy.toLowerCase()} · attempt {e.attempt} · step {e.currentStep}
                </span>
                <ChevronDown className="size-4 text-muted-foreground" />
              </CollapsibleTrigger>
              <div className="flex gap-1">
                {["QUEUED", "RUNNING"].includes(e.status) ? (
                  <Button size="sm" variant="ghost" onClick={() => cancel.run({ executionId: e.id })}>
                    <Square /> Cancel
                  </Button>
                ) : null}
                {["FAILED", "CANCELLED"].includes(e.status) ? (
                  <PendingButton size="sm" variant="ghost" pending={retry.pending} onClick={() => retry.run({ executionId: e.id })}>
                    <RotateCcw /> Retry
                  </PendingButton>
                ) : null}
              </div>
            </div>
            <CollapsibleContent className="border-t bg-muted/30 p-3">
              {e.error ? <p className="mb-2 text-sm text-destructive">{e.error}</p> : null}
              <ol className="space-y-1 font-mono text-xs">
                {e.logs.map((l) => (
                  <li key={l.id} className={l.level === "ERROR" ? "text-destructive" : l.level === "WARN" ? "text-amber-700 dark:text-amber-400" : ""}>
                    <DateTime value={l.createdAt} format="time-seconds" /> {l.stepPosition !== null ? `[step ${l.stepPosition + 1}] ` : ""}
                    {l.message}
                  </li>
                ))}
              </ol>
            </CollapsibleContent>
          </Collapsible>
        ))
      )}
    </section>
  );
}
