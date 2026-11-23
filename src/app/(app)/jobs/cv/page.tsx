import { Suspense } from "react";

import { PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";

import { JobsNav } from "../jobs-nav";
import { CvContent } from "./cv-content";

export const metadata = { title: "My CV" };
// Reading a PDF CV (transcription + analysis) can take a minute.
export const maxDuration = 300;

export default function CvPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle title="My CV" actions={<JobsNav active="cv" />} />
          <PageSkeleton rows={4} />
        </div>
      }
    >
      <CvContent />
    </Suspense>
  );
}
