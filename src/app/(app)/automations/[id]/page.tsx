import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { listPolicies } from "@/services/policies";
import { getWorkflow, listWorkflows } from "@/services/workflows/crud";
import { ACTION_INFO, TRIGGER_INFO } from "@/services/workflows/types";

import { ExecutionHistory, WorkflowBuilder } from "./workflow-builder";

export const metadata = { title: "Workflow" };
export const maxDuration = 300;

export default function WorkflowPage({ params }: PageProps<"/automations/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <WorkflowContent params={params} />
    </Suspense>
  );
}

async function WorkflowContent({ params }: { params: PageProps<"/automations/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let wf;
  try {
    wf = await getWorkflow(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  const [others, policies] = await Promise.all([listWorkflows(user.id), listPolicies(user.id)]);
  const publishPolicy = policies.find((p) => p.action === "PUBLISH_POST")?.mode ?? "APPROVAL_REQUIRED";
  return (
    <div className="space-y-6">
      <WorkflowBuilder
        key={wf.updatedAt.toISOString()}
        workflow={{
          id: wf.id,
          name: wf.name,
          description: wf.description,
          triggerType: wf.triggerType,
          triggerConfig: (wf.triggerConfig ?? {}) as Record<string, unknown>,
          conditions: (wf.conditions ?? {}) as Record<string, unknown>,
          enabled: wf.enabled,
          status: wf.status,
          allowAutoPublish: wf.allowAutoPublish,
          nextRunAt: wf.nextRunAt?.toISOString() ?? null,
          steps: wf.steps.map((s) => ({ actionType: s.actionType, name: s.name, config: (s.config ?? {}) as Record<string, unknown>, onFailure: s.onFailure, maxRetries: s.maxRetries })),
        }}
        otherWorkflows={others.filter((o) => o.id !== wf.id).map((o) => ({ id: o.id, name: o.name }))}
        actionInfo={ACTION_INFO}
        triggerInfo={TRIGGER_INFO}
        publishPolicy={publishPolicy}
      />
      <ExecutionHistory
        executions={wf.executions.map((e) => ({
          id: e.id,
          status: e.status,
          triggerType: e.triggerType,
          triggeredBy: e.triggeredBy,
          attempt: e.attempt,
          currentStep: e.currentStep,
          error: e.error,
          createdAt: e.createdAt.toISOString(),
          startedAt: e.startedAt?.toISOString() ?? null,
          finishedAt: e.finishedAt?.toISOString() ?? null,
          logs: e.logs.map((l) => ({ id: l.id, level: l.level, message: l.message, stepPosition: l.stepPosition, createdAt: l.createdAt.toISOString() })),
        }))}
      />
    </div>
  );
}
