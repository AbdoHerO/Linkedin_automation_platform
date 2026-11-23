"use client";

import { Ban, Bookmark, BriefcaseBusiness, CalendarDays } from "lucide-react";
import Link from "next/link";

import { InitialsAvatar, Pill, ScoreRing } from "@/components/app/kit";
import { EmptyState } from "@/components/app/states";
import { ShortDate } from "@/components/jobs/short-date";
import { SimpleSelect } from "@/components/jobs/simple-select";
import { StagePill, stageChangedMessage } from "@/components/jobs/stage";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";
import { JOB_STAGES, STAGE_FILTERS, STAGE_LABELS, VERDICT_LABELS, WORK_MODE_LABELS, type JobSort, type JobStageValue, type StageFilter } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";

import { setJobStageAction } from "./actions";
import { employmentLabel, type JobCardView } from "./views";

const STAGE_OPTIONS = JOB_STAGES.filter((s) => s !== "NEW").map((s) => ({ value: s, label: STAGE_LABELS[s] }));

/** List view links always carry view=list, so "All" + "Best match" stays on the list instead of the board. */
function href(stage: StageFilter, sort: JobSort) {
  const params = new URLSearchParams({ view: "list" });
  if (stage !== "ALL") params.set("stage", stage);
  if (sort !== "score") params.set("sort", sort);
  return `/jobs?${params.toString()}`;
}

/** Every job, filterable by stage and sortable: the detailed view behind the board. */
export function JobList({
  jobs,
  stage,
  sort,
  counts,
  searchConfigured,
}: {
  jobs: JobCardView[];
  stage: StageFilter;
  sort: JobSort;
  counts: Record<StageFilter, number>;
  searchConfigured: boolean;
}) {
  const emptyAll = counts.ALL === 0 && counts.DISMISSED === 0;

  return (
    <section className="space-y-4" aria-label="All jobs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-2" aria-label="Filter by stage">
          {STAGE_FILTERS.map((key) => (
            <Link
              key={key}
              href={href(key, sort)}
              aria-current={stage === key ? "page" : undefined}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
                stage === key
                  ? "bg-primary text-primary-foreground shadow-md shadow-primary/25"
                  : "bg-card text-muted-foreground shadow-card ring-1 ring-black/[0.035] hover:text-foreground dark:ring-white/[0.07]",
              )}
            >
              {key === "ALL" ? "All" : STAGE_LABELS[key]}
              <span className="ms-1.5 tabular-nums opacity-80">{counts[key]}</span>
            </Link>
          ))}
        </nav>
        <nav className="inline-flex rounded-full bg-card p-1 shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]" aria-label="Sort">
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
              className={cn("rounded-full px-3 py-1 text-xs font-semibold transition", sort === key ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground")}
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
          description={emptyAll ? (searchConfigured ? "Use “Find jobs” above, or add a job you found by pasting the ad." : "Add a job you found by pasting the ad or a public link.") : "Pick another filter above."}
        />
      ) : (
        <ul className="space-y-3">
          {jobs.map((job) => (
            <JobRow key={job.id} job={job} />
          ))}
        </ul>
      )}
    </section>
  );
}

function JobRow({ job }: { job: JobCardView }) {
  const stage = useServerAction(setJobStageAction, { success: (r) => stageChangedMessage(r.stage) });
  const facts = [job.company, job.location, job.workMode !== "UNKNOWN" ? WORK_MODE_LABELS[job.workMode] : null, employmentLabel(job.employmentType), job.salary].filter(Boolean).join(" · ");

  return (
    <li
      className={cn(
        "group relative flex flex-col gap-3 rounded-[1.375rem] bg-card p-4 shadow-card ring-1 ring-black/[0.035] transition duration-200 focus-within:ring-2 focus-within:ring-ring hover:shadow-card-hover sm:flex-row sm:items-center dark:ring-white/[0.07]",
        job.stage === "DISMISSED" && "opacity-70",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <InitialsAvatar name={job.company ?? job.title} size={44} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/jobs/${job.id}`} dir="auto" className="leading-snug font-bold outline-none group-hover:text-primary after:absolute after:inset-0 after:rounded-[1.375rem]">
              {job.title}
            </Link>
            <StagePill stage={job.stage} />
            {job.verdict ? <Pill>{VERDICT_LABELS[job.verdict]}</Pill> : null}
          </div>
          {facts ? (
            <p className="truncate text-sm text-muted-foreground" dir="auto">
              {facts}
            </p>
          ) : null}
          {job.summary ? (
            <p className="line-clamp-2 text-sm" dir="auto">
              {job.summary}
            </p>
          ) : null}
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" aria-hidden />
            {job.appliedAt ? (
              <>
                Applied <ShortDate value={job.appliedAt} />
              </>
            ) : job.postedAt ? (
              <>
                Posted <ShortDate value={job.postedAt} />
              </>
            ) : (
              <>
                Added <ShortDate value={job.createdAt} />
              </>
            )}
            {job.source === "MANUAL" ? " · added by you" : null}
          </p>
        </div>
      </div>
      <div className="relative z-10 flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
        <ScoreRing value={job.matchScore} size={52} stroke={5} label="Match" className="pointer-events-none" />
        {job.stage === "NEW" ? (
          <div className="flex gap-1.5">
            <Button size="sm" variant="soft" disabled={stage.pending} onClick={() => void stage.run(job.id, "SAVED")}>
              <Bookmark /> Save
            </Button>
            <Button size="sm" variant="ghost" disabled={stage.pending} onClick={() => void stage.run(job.id, "DISMISSED")}>
              <Ban /> Dismiss
            </Button>
          </div>
        ) : (
          <div className="w-36">
            <SimpleSelect value={job.stage} disabled={stage.pending} onValueChange={(v) => void stage.run(job.id, v)} options={STAGE_OPTIONS} aria-label={`Stage of “${job.title}”`} className="rounded-full data-[size=default]:h-8" />
          </div>
        )}
      </div>
    </li>
  );
}
