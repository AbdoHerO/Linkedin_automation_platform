import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { PersonDetailContent } from "./content";

export const metadata = { title: "Person" };
// The AI summary runs from this page's Server Actions.
export const maxDuration = 300;

export default function PersonPage({ params }: PageProps<"/engagement/people/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/engagement/people" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4 rtl:rotate-180" /> All people
      </Link>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <PersonDetailContent params={params} />
      </Suspense>
    </div>
  );
}
