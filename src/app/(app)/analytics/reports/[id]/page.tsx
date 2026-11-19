import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { ReportContent } from "./content";

export const metadata = { title: "Report" };

export default function ReportPage({ params }: PageProps<"/analytics/reports/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/analytics/reports" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All reports
      </Link>
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <ReportContent params={params} />
      </Suspense>
    </div>
  );
}
