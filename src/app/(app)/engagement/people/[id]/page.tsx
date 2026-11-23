import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { SplitSkeleton } from "@/components/engagement/bento";

import { PersonDetailContent } from "./content";

export const metadata = { title: "Person" };
// The AI summary runs from this page's Server Actions.
export const maxDuration = 300;

export default function PersonPage({ params }: PageProps<"/engagement/people/[id]">) {
  return (
    <div className="space-y-4">
      <Link href="/engagement/people" className="inline-flex items-center gap-1.5 rounded-full px-1 text-sm font-semibold text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4 rtl:rotate-180" /> All people
      </Link>
      <Suspense fallback={<SplitSkeleton rows={2} />}>
        <PersonDetailContent params={params} />
      </Suspense>
    </div>
  );
}
