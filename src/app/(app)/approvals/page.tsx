import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { ApprovalsContent } from "./approvals-content";

export const metadata = { title: "Approval Center" };
export const maxDuration = 300;

export default function ApprovalsPage({ searchParams }: PageProps<"/approvals">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Approval Center"
        description="Every externally visible action waits here. An approval is bound to the exact version you reviewed — any edit invalidates it and requires a new approval."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <ApprovalsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
