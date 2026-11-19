import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { listPolicies } from "@/services/policies";

import { PolicyTable } from "./policy-table";

export const metadata = { title: "Policies" };

export default function PoliciesPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Automation policies"
        description="What may happen automatically, what needs your approval, and what is disabled. External actions always require an approved content version; DMs, invitations and likes are never automated."
      />
      <Suspense fallback={<PageSkeleton rows={6} />}>
        <Policies />
      </Suspense>
    </div>
  );
}

async function Policies() {
  const user = await requireUser();
  const policies = await listPolicies(user.id);
  return (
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
  );
}
