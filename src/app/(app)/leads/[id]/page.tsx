import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { LeadDetailContent } from "./content";

export const metadata = { title: "Lead" };
// The AI lead summary runs from this page's Server Actions.
export const maxDuration = 300;

export default function LeadDetailPage({ params }: PageProps<"/leads/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/leads" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All leads
      </Link>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <LeadDetailContent params={params} />
      </Suspense>
    </div>
  );
}
