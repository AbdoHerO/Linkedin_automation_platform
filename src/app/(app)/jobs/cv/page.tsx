import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";

import { CvContent } from "./cv-content";

export const metadata = { title: "My CV" };
// Reading a PDF CV (transcription + analysis) can take a minute.
export const maxDuration = 300;

export default function CvPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="My CV"
        description="Upload or paste your CV once. Claude reads it (skills, experience, level, strengths and gaps) and every job score, tailored CV and cover letter uses only these facts. The file itself is not kept: only its text."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <CvContent />
      </Suspense>
    </div>
  );
}
