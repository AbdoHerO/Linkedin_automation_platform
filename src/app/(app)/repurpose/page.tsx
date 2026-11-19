import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { RepurposeContent } from "./repurpose-content";

export const metadata = { title: "Content Repurposer" };
export const maxDuration = 300;

export default function RepurposePage({ searchParams }: PageProps<"/repurpose">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Content Repurposer"
        description="Turn one long asset (transcript, article, newsletter, PDF) into a week of standalone LinkedIn posts: extract the claims, numbers, stories, mechanisms, mistakes and quotable lines first, then plan, then draft one post at a time (linkedin-agent-skill /li-repurpose). The source's meaning and numbers are kept; nothing is invented."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <RepurposeContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
