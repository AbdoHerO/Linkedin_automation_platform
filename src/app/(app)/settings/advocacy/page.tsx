import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { listAdvocacyPlans } from "@/services/settings";

import { AdvocacyPlanner } from "./advocacy-planner";

export const metadata = { title: "Team advocacy" };
export const maxDuration = 300;

export default function AdvocacyPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Team advocacy (planning)"
        description="Plan an employee advocacy program: 14-day launch, operating model, cadence, KPIs and governance (linkedin-employee-advocacy). V1 manages only your own profile — multi-account publishing is disabled; the data model is ready for teams."
      />
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <AdvocacyContent />
      </Suspense>
    </div>
  );
}

async function AdvocacyContent() {
  const user = await requireUser();
  const plans = await listAdvocacyPlans(user.id);
  return (
    <AdvocacyPlanner
      aiConfigured={features.anthropic()}
      plans={plans.map((p) => ({ id: p.id, organizationName: p.organizationName, teamSize: p.teamSize, goals: p.goals, createdAt: p.createdAt.toISOString(), plan: p.plan as Record<string, unknown> }))}
    />
  );
}
