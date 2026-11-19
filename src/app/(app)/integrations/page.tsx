import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { IntegrationsContent } from "./integrations-content";

export const metadata = { title: "Integrations" };

export default function IntegrationsPage({ searchParams }: PageProps<"/integrations">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations"
        description="Connect your personal LinkedIn profile through the official OAuth flow and check every provider. Secrets are never displayed — only whether they are configured."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <IntegrationsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
