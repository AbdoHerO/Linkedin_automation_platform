import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { LeadsContent } from "./content";

export const metadata = { title: "Leads & CRM" };

export default function LeadsPage({ searchParams }: PageProps<"/leads">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads & CRM"
        description="A simple CRM for people you are actually talking to: notes, tags, statuses and follow-up dates. Nothing here sends invitations or messages — every follow-up is something you do yourself."
      />
      <Suspense fallback={<PageSkeleton rows={6} />}>
        <LeadsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
