import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";

import { CarouselEditorContent } from "./editor-content";

export const metadata = { title: "Edit carousel" };
export const maxDuration = 300;

export default function CarouselEditorPage({ params }: PageProps<"/carousels/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton rows={6} />}>
      <CarouselEditorContent params={params} />
    </Suspense>
  );
}
