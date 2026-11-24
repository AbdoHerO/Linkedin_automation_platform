import { Megaphone } from "lucide-react";
import { Suspense } from "react";

import { PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { listAdvocacyPlans } from "@/services/settings";

import { AdvocacyPlanner } from "./advocacy-planner";
import { configured } from "@/lib/config/credentials";

export const metadata = { title: "Team advocacy" };
export const maxDuration = 300;

export default function AdvocacyPage() {
  return (
    <div className="space-y-6">
      <PageTitle icon={Megaphone} tone="pink" title="Team advocacy (planning)" subtitle="Plan an employee advocacy program. Advisory only: nothing is posted for anyone." />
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
      aiConfigured={(await configured.anthropic(user.id))}
      plans={plans.map((p) => ({ id: p.id, organizationName: p.organizationName, teamSize: p.teamSize, goals: p.goals, createdAt: p.createdAt.toISOString(), plan: p.plan as Record<string, unknown> }))}
    />
  );
}
