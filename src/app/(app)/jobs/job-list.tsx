"use client";

import { Bookmark, BriefcaseBusiness, Building2, CalendarDays, Gauge, LoaderCircle, MapPin, Wallet, X } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { DateTime } from "@/components/app/date-time";
import { EmptyState } from "@/components/app/states";
import { ScoreBadge } from "@/components/jobs/score-badge";
import { SimpleSelect } from "@/components/jobs/simple-select";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";
import { JOB_STAGES, STAGE_FILTERS, STAGE_LABELS, VERDICT_LABELS, WORK_MODE_LABELS, type JobSort, type JobStageValue, type MatchAnalysisRecord, type StageFilter } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";

import { scoreUnscoredJobsAction, setJobStageAction } from "./actions";

export interface JobCardView {
  id: string;
  source: "MANUAL" | "JSEARCH";
  title: string;
  company: string | null;
  location: string | null;
  workMode: string;
  employmentType: string | null;
  salary: string | null;
  postedAt: string | null;
  createdAt: string;
  appliedAt: string | null;
  stage: JobStageValue;
  matchScore: number | null;
  verdict: MatchAnalysisRecord["verdict"] | null;
  summary: string | null;
}

const STAGE_OPTIONS = JOB_STAGES.filter((s) => s !== "NEW").map((s) => ({ value: s, label: STAGE_LABELS[s] }));

const STAGE_STYLES: Record<JobStageValue, string> = {
  NEW: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  SAVED: "bg-muted text-foreground",
  APPLIED: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400",
  INTERVIEW: "bg-violet-500/15 text-violet-700 dark:text-violet-400",
  OFFER: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  REJECTED: "bg-rose-500/15 text-rose-700 dark:text-rose-400",
  DISMISSED: "bg-muted text-muted-foreground",
};

export function StageBadge({ stage }: { stage: JobStageValue }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", STAGE_STYLES[stage])}>{STAGE_LABELS[stage]}</span>;
}

function href(stage: StageFilter, sort: JobSort) {
  const params = new URLSearchParams();
  if (stage !== "ALL") params.set("stage", stage);
  if (sort !== "score") params.set("sort", sort);
  const query = params.toString();
  return query ? `/jobs?${query}` : "/jobs";
}

export function JobList({
  jobs,
  stage,
  sort,
  counts,
  unscored,
  scoreCap,
  canScore,
  searchConfigured,
}: {
  jobs: JobCardView[];
  stage: StageFilter;
  sort: JobSort;
  counts: Record<StageFilter, number>;
  unscored: number;
  scoreCap: number;
  canScore: boolean;
  searchConfigured: boolean;
}) {
  const score = useServerAction(scoreUnscoredJobsAction, {
    success: (r) => (r.error ? null : `${r.scored} of ${r.requested} jobs scored.`),
    onSuccess: (r) => {
      // Some batches were scored before the error: say both.
      if (r.error) toast.warning(`${r.scored} of ${r.requested} jobs scored. ${r.error}`);
    },
  });

  const emptyAll = counts.ALL === 0 && counts.DISMISSED === 0;

  return (
    <section className="space-y-4" aria-labelledby="tracker-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="tracker-title" className="font-heading text-lg font-semibold">
            Your jobs
          </h2>
          <p className="text-sm text-muted-foreground">Saved → Applied → Interview → Offer or Rejected. Dismiss the ones you do not want.</p>
        </div>
        {unscored > 0 && canScore ? (
          <Button variant="outline" size="sm" disabled={score.pending} onClick={() => void score.run()}>
            {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />}
            {unscored > scoreCap ? `Score ${scoreCap} of ${unscored} unscored jobs` : `Score ${unscored} unscored job${unscored === 1 ? "" : "s"}`}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-2" aria-label="Filter by stage">
          {STAGE_FILTERS.map((key) => (
            <Link
              key={key}
              href={href(key, sort)}
              aria-current={stage === key ? "page" : undefined}
              className={cn("rounded-full border px-3 py-1 text-sm", stage === key ? "border-foreground bg-foreground text-background" : "hover:bg-muted")}
            >
              {key === "ALL" ? "All" : STAGE_LABELS[key]} <span className="tabular-nums opacity-70">{counts[key]}</span>
            </Link>
          ))}
        </nav>
        <nav className="flex gap-1 text-sm" aria-label="Sort">
          {(
            [
              ["score", "Best match"],
              ["newest", "Newest"],
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              href={href(stage, key)}
              aria-current={sort === key ? "true" : undefined}
              className={cn("rounded-md px-2.5 py-1", sort === key ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60")}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          icon={BriefcaseBusiness}
          title={emptyAll ? "No jobs yet" : `No ${stage === "ALL" ? "open" : STAGE_LABELS[stage as JobStageValue].toLowerCase()} jobs`}
          description={
            emptyAll
              ? searchConfigured
                ? "Use “Find jobs” above, or add a job you found yourself by pasting the ad."
                : "Add a job you found by pasting the ad (or a public link). Claude reads it and scores it against your CV."
              : "Pick another filter above."
          }
        />
      ) : (
        <ul className="space-y-3">
          {jobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </ul>
      )}
    </section>
  );
}

function JobCard({ job }: { job: JobCardView }) {
  const stage = useServerAction(setJobStageAction, {
    success: (r) => (r.stage === "DISMISSED" ? "Dismissed. Find it again under “Dismissed”." : `Moved to ${STAGE_LABELS[r.stage as JobStageValue]}.`),
  });
  const facts = [
    job.company ? { icon: Building2, text: job.company } : null,
    job.location ? { icon: MapPin, text: job.location } : null,
    job.workMode !== "UNKNOWN" ? { icon: BriefcaseBusiness, text: [WORK_MODE_LABELS[job.workMode], job.employmentType].filter(Boolean).join(" · ") } : job.employmentType ? { icon: BriefcaseBusiness, text: job.employmentType } : null,
    job.salary ? { icon: Wallet, text: job.salary } : null,
  ].filter((f): f is { icon: typeof Building2; text: string } => Boolean(f));

  return (
    <li className={cn("rounded-xl border bg-card p-4 transition", job.stage === "DISMISSED" && "opacity-70")}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="shrink-0 sm:w-24">
          <ScoreBadge score={job.matchScore} />
          {job.verdict ? <p className="mt-1 text-xs text-muted-foreground">{VERDICT_LABELS[job.verdict]}</p> : null}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/jobs/${job.id}`} className="font-medium hover:underline" dir="auto">
              {job.title}
            </Link>
            <StageBadge stage={job.stage} />
            {job.source === "MANUAL" ? <span className="text-xs text-muted-foreground">Added by you</span> : null}
          </div>
          {facts.length ? (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {facts.map((f, i) => (
                <li key={i} className="flex items-center gap-1" dir="auto">
                  <f.icon className="size-3.5 shrink-0" /> {f.text}
                </li>
              ))}
            </ul>
          ) : null}
          {job.summary ? (
            <p className="line-clamp-2 text-sm" dir="auto">
              {job.summary}
            </p>
          ) : null}
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" />
            {job.appliedAt ? (
              <>
                Applied <DateTime value={job.appliedAt} format="date" />
              </>
            ) : job.postedAt ? (
              <>
                Posted <DateTime value={job.postedAt} format="date" />
              </>
            ) : (
              <>
                Added <DateTime value={job.createdAt} format="date" />
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-stretch">
          <Button asChild size="sm" variant="outline">
            <Link href={`/jobs/${job.id}`}>Open</Link>
          </Button>
          {job.stage === "NEW" ? (
            <>
              <Button size="sm" variant="outline" disabled={stage.pending} onClick={() => void stage.run(job.id, "SAVED")}>
                <Bookmark /> Save
              </Button>
              <Button size="sm" variant="ghost" disabled={stage.pending} onClick={() => void stage.run(job.id, "DISMISSED")}>
                <X /> Dismiss
              </Button>
            </>
          ) : (
            <div className="w-36">
              <SimpleSelect value={job.stage} disabled={stage.pending} onValueChange={(v) => void stage.run(job.id, v)} options={STAGE_OPTIONS} />
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
