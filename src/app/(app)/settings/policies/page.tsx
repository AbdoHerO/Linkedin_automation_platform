import { ShieldCheck } from "lucide-react";
import { Suspense } from "react";

import { Em, PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { listPolicies } from "@/services/policies";

import { PolicyTable } from "./policy-table";

export const metadata = { title: "Policies" };

export default function PoliciesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle icon={ShieldCheck} tone="green" title="Automation policies" />
          <PageSkeleton rows={6} />
        </div>
      }
    >
      <Policies />
    </Suspense>
  );
}

async function Policies() {
  const user = await requireUser();
  const policies = await listPolicies(user.id);
  const approval = policies.filter((p) => p.mode === "APPROVAL_REQUIRED").length;
  const automatic = policies.filter((p) => p.mode === "AUTOMATIC").length;
  return (
    <div className="space-y-6">
      <PageTitle
        icon={ShieldCheck}
        tone="green"
        title="Automation policies"
        subtitle={
          <>
            <Em tone="orange">{approval} need your approval</Em> · <Em tone="green">{automatic} automatic</Em> · DMs, invitations and likes are never automated
          </>
        }
      />
      <PolicyTable
        rows={policies.map((p) => ({
          action: p.action,
          label: p.label,
          description: p.description,
          mode: p.mode,
          allowedModes: p.allowedModes,
          external: p.external,
          lockedReason: p.lockedReason ?? null,
        }))}
      />
    </div>
  );
}
