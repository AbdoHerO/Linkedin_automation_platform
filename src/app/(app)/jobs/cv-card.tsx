import { ChevronRight, FileText, Target } from "lucide-react";
import Link from "next/link";

import { IconBadge, Pill, TONES } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { CvAnalysis } from "@/services/career";

import { LEVEL_SHORT } from "./cv/levels";

/** Right column of /jobs: what Claude read in the CV (level, years, top skills) and the target roles. */
export function CvCard({ hasCv, analysis, targetRoles }: { hasCv: boolean; analysis: CvAnalysis | null; targetRoles: string[] }) {
  const roles = targetRoles.length ? targetRoles : (analysis?.suggestedRoles ?? []);
  return (
    <Card className="gap-0 py-0">
      <Link href="/jobs/cv" className={cn("group flex items-center gap-3 bg-gradient-to-b px-5 py-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50", TONES.blue.column)}>
        <IconBadge icon={FileText} tone="blue" size="sm" />
        <h2 className="font-heading text-lg font-bold">My CV</h2>
        <ChevronRight className="ms-auto size-5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary rtl:rotate-180" aria-hidden />
      </Link>
      <CardContent className="space-y-4 py-5">
        {analysis ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-muted/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">Level</p>
                <p className="font-heading text-lg font-extrabold tracking-tight">{LEVEL_SHORT[analysis.seniority]}</p>
              </div>
              <div className="rounded-2xl bg-muted/60 p-3">
                <p className="text-xs font-medium text-muted-foreground">Experience</p>
                <p className="font-heading text-lg font-extrabold tracking-tight">{analysis.yearsOfExperience !== null ? `${analysis.yearsOfExperience} yrs` : "–"}</p>
              </div>
            </div>
            {analysis.currentTitle ? (
              <p className="text-sm font-semibold" dir="auto">
                {analysis.currentTitle}
              </p>
            ) : null}
            {analysis.skills.length ? (
              <div className="space-y-2">
                <h3 className="text-sm font-bold">Top skills</h3>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.skills.slice(0, 6).map((skill) => (
                    <Pill key={skill} tone="blue">
                      <span dir="auto">{skill}</span>
                    </Pill>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{hasCv ? "Your CV is saved but not read yet." : "Add your CV once: every score and document uses only its facts."}</p>
        )}
        {roles.length ? (
          <div className="space-y-2 border-t pt-4">
            <h3 className="flex items-center gap-1.5 text-sm font-bold">
              <Target className="size-4 text-muted-foreground" aria-hidden /> {targetRoles.length ? "Target roles" : "Suggested roles"}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {roles.slice(0, 5).map((role) => (
                <Pill key={role} tone="blue">
                  <span dir="auto">{role}</span>
                </Pill>
              ))}
            </div>
          </div>
        ) : null}
        {!analysis ? (
          <Button asChild size="sm" className="w-full">
            <Link href="/jobs/cv">{hasCv ? "Open my CV" : "Add my CV"}</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
