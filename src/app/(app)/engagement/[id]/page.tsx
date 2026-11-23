import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { EngagementImportContent } from "./content";

export const metadata = { title: "Engagement import" };
// The ICP analysis calls Claude from this page's Server Actions.
export const maxDuration = 300;

export default function EngagementImportPage({ params }: PageProps<"/engagement/[id]">) {
  return (
    <div className="space-y-4">
      <Link href="/engagement/people" className="inline-flex items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4 rtl:rotate-180" /> People
      </Link>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <EngagementImportContent params={params} />
      </Suspense>
    </div>
  );
}
