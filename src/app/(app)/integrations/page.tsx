import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { IntegrationsContent } from "./integrations-content";

export const metadata = { title: "LinkedIn connection" };

export default function IntegrationsPage({ searchParams }: PageProps<"/integrations">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="LinkedIn connection"
        description="Connect your personal LinkedIn profile (official LinkedIn sign-in). Connecting never posts anything. Secrets are never displayed."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <IntegrationsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
