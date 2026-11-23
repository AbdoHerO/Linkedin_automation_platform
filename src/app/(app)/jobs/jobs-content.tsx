import { FileText } from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import {
  EXPERIENCE_LEVELS,
  JOB_SORTS,
  STAGE_FILTERS,
  WORK_MODE_PREFERENCES,
  formatSalary,
  guessCountry,
  parseMatchAnalysis,
  type ExperienceLevel,
  type JobSort,
  type StageFilter,
  type WorkModePreference,
} from "@/lib/jobs/shared";
import { MATCH_CAP_PER_RUN, countJobsByStage, countUnscoredJobs, getCareerProfile, listJobs, parseCvAnalysis } from "@/services/career";
import { JSEARCH_MISSING_MESSAGE, jsearchConfigured } from "@/services/job-search";

import { AddJobDialog } from "./add-job-dialog";
import { FindJobsPanel, type SearchDefaults } from "./find-jobs-panel";
import { JobList, type JobCardView } from "./job-list";

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export async function JobsContent({ searchParams }: { searchParams: PageProps<"/jobs">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const stage = pick<StageFilter>(params.stage, STAGE_FILTERS, "ALL");
  const sort = pick<JobSort>(params.sort, JOB_SORTS, "score");

  const [profile, jobs, counts, unscored] = await Promise.all([
    getCareerProfile(user.id),
    listJobs(user.id, { stage, sort }),
    countJobsByStage(user.id),
    countUnscoredJobs(user.id),
  ]);

  const analysis = parseCvAnalysis(profile?.analysis);
  const hasCv = Boolean(profile?.cvText?.trim());
  const aiConfigured = features.anthropic();
  const searchConfigured = jsearchConfigured();

  const location = profile?.targetLocations[0] ?? analysis?.locations[0] ?? "";
  const defaults: SearchDefaults = {
    query: profile?.targetRoles[0] ?? analysis?.suggestedRoles[0] ?? analysis?.currentTitle ?? "",
    roleSuggestions: [...new Set([...(profile?.targetRoles ?? []), ...(analysis?.suggestedRoles ?? [])])].slice(0, 6),
    location,
    locationSuggestions: profile?.targetLocations.slice(0, 5) ?? [],
    country: guessCountry(location),
    workMode: pick<WorkModePreference>(profile?.workModePreference, WORK_MODE_PREFERENCES, "ANY"),
    minSalary: profile?.salaryMin ?? null,
    salaryCurrency: profile?.salaryCurrency ?? null,
    experienceLevel: profile?.experienceLevel && (EXPERIENCE_LEVELS as readonly string[]).includes(profile.experienceLevel) ? (profile.experienceLevel as ExperienceLevel) : null,
  };

  const views: JobCardView[] = jobs.map((job) => {
    const match = parseMatchAnalysis(job.matchAnalysis);
    return {
      id: job.id,
      source: job.source,
      title: job.title,
      company: job.company,
      location: job.location,
      workMode: job.workMode,
      employmentType: job.employmentType,
      salary: formatSalary(job),
      postedAt: job.postedAt?.toISOString() ?? null,
      createdAt: job.createdAt.toISOString(),
      appliedAt: job.appliedAt?.toISOString() ?? null,
      stage: job.stage,
      matchScore: job.matchScore,
      verdict: match?.verdict ?? null,
      summary: match?.summary ?? null,
    };
  });

  const totalOpen = Object.entries(counts)
    .filter(([key]) => key !== "DISMISSED")
    .reduce((sum, [, n]) => sum + n, 0);

  return (
    <div className="space-y-6">
      {!hasCv ? (
        <Alert>
          <FileText />
          <AlertTitle>Start with your CV</AlertTitle>
          <AlertDescription>
            <p>Every match score, tailored CV and cover letter is built only from the facts in your CV. Add it once; you can still add jobs without it.</p>
            <Button asChild size="sm" className="mt-2">
              <Link href="/jobs/cv">Add my CV</Link>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {searchConfigured ? (
        <FindJobsPanel defaults={defaults} hasCv={hasCv} aiConfigured={aiConfigured} stage={stage} addJob={<AddJobDialog aiConfigured={aiConfigured} variant="outline" />} />
      ) : (
        <Alert>
          <AlertTitle>Automatic job search is off</AlertTitle>
          <AlertDescription>
            <p>{JSEARCH_MISSING_MESSAGE}</p>
            <p>Found a job on LinkedIn or a company site? Copy the ad and add it: Claude reads it, then scores it against your CV.</p>
            <div className="mt-2">
              <AddJobDialog aiConfigured={aiConfigured} variant="default" />
            </div>
          </AlertDescription>
        </Alert>
      )}

      <JobList
        jobs={views}
        stage={stage}
        sort={sort}
        counts={{ ...counts, ALL: totalOpen }}
        unscored={unscored}
        scoreCap={MATCH_CAP_PER_RUN}
        canScore={hasCv && aiConfigured}
        searchConfigured={searchConfigured}
      />
    </div>
  );
}
