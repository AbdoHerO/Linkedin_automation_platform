import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { HooksContent } from "./content";

export const metadata = { title: "Hook Extractor" };
// Extraction calls Claude (Server Actions inherit the page's maximum duration).
export const maxDuration = 300;

export default function HookExtractorPage({ searchParams }: PageProps<"/studio/hooks">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Hook Extractor"
        description="Reverse-engineer why a post's opening works: the matching hook formula, its structure, the tells not to copy, and a blank reusable template (linkedin-hook-extractor, mapped to li-post's 21 formulas)."
      />
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <HooksContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
