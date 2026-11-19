import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { CarouselsContent } from "./carousels-content";

export const metadata = { title: "Carousel Studio" };
export const maxDuration = 300;

export default function CarouselsPage({ searchParams }: PageProps<"/carousels">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Carousel Studio"
        description="Document posts for ideas with sequence: 8-12 slides (cover, stake, one idea per slide, recap, CTA), the 2-3 lines of post text above them, and a 1080x1350 PDF built in your browser (linkedin-agent-skill /li-carousel). Nothing goes to LinkedIn without your approval."
      />
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <CarouselsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
