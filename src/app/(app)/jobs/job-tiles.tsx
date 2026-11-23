"use client";

import { Ban, Bookmark, CalendarDays, EllipsisVertical, Gauge, LoaderCircle, MapPin, StickyNote, Wallet } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { InitialsAvatar, ScoreRing } from "@/components/app/kit";
import { ShortDate } from "@/components/jobs/short-date";
import { STAGE_ICON, stageChangedMessage } from "@/components/jobs/stage";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useServerAction } from "@/hooks/use-server-action";
import { STAGE_LABELS, WORK_MODE_LABELS, type JobStageValue } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";

import { scoreUnscoredJobsAction, setJobStageAction } from "./actions";
import type { JobCardView } from "./views";

const tile = "rounded-[1.375rem] bg-card shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]";

/** "New matches for you": one new job with its score, Save or Dismiss in one click. */
export function MatchCard({ job }: { job: JobCardView }) {
  const stage = useServerAction(setJobStageAction, { success: (r) => stageChangedMessage(r.stage) });
  const place = [job.location, job.workMode !== "UNKNOWN" ? WORK_MODE_LABELS[job.workMode] : null].filter(Boolean).join(" · ");
  return (
    <article className={cn(tile, "flex flex-col gap-3 p-4")}>
      <div className="flex items-start gap-3">
        <InitialsAvatar name={job.company ?? job.title} size={44} />
        <div className="min-w-0 flex-1">
          <Link href={`/jobs/${job.id}`} dir="auto" className="line-clamp-2 leading-snug font-bold hover:text-primary">
            {job.title}
          </Link>
          {job.company ? (
            <p className="truncate text-sm text-muted-foreground" dir="auto">
              {job.company}
            </p>
          ) : null}
          <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
            {place ? (
              <li className="flex items-center gap-1.5" dir="auto">
                <MapPin className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{place}</span>
              </li>
            ) : null}
            {job.salary ? (
              <li className="flex items-center gap-1.5">
                <Wallet className="size-3.5 shrink-0" aria-hidden /> <span className="truncate">{job.salary}</span>
              </li>
            ) : null}
          </ul>
        </div>
        <ScoreRing value={job.matchScore} size={64} label="Match" />
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <Button size="sm" variant="soft" disabled={stage.pending} onClick={() => void stage.run(job.id, "SAVED")}>
          <Bookmark /> Save
        </Button>
        <Button size="sm" variant="ghost" disabled={stage.pending} onClick={() => void stage.run(job.id, "DISMISSED")}>
          <Ban /> Dismiss
        </Button>
      </div>
    </article>
  );
}

const MOVE_TO: JobStageValue[] = ["SAVED", "APPLIED", "INTERVIEW", "OFFER", "REJECTED"];

/** "⋮" on a board card: move the job to another stage without opening it. */
export function StageMenu({ job, className }: { job: Pick<JobCardView, "id" | "title" | "stage">; className?: string }) {
  const stage = useServerAction(setJobStageAction, { success: (r) => stageChangedMessage(r.stage) });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-xs" className={cn("text-muted-foreground", className)} disabled={stage.pending} aria-label={`Move “${job.title}”`}>
          {stage.pending ? <LoaderCircle className="animate-spin" /> : <EllipsisVertical />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Move to</DropdownMenuLabel>
        {MOVE_TO.filter((s) => s !== job.stage).map((s) => {
          const Icon = STAGE_ICON[s];
          return (
            <DropdownMenuItem key={s} onSelect={() => void stage.run(job.id, s)}>
              <Icon /> {STAGE_LABELS[s]}
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void stage.run(job.id, "DISMISSED")}>
          <Ban /> Dismiss
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A job on the pipeline board: who, what, the score, and the latest fact (applied date or the first note). */
export function PipelineCard({ job }: { job: JobCardView }) {
  const showNote = Boolean(job.note) && (job.stage === "INTERVIEW" || job.stage === "OFFER");
  return (
    <div className="group relative rounded-2xl bg-card p-3 shadow-card ring-1 ring-black/[0.035] transition duration-200 focus-within:ring-2 focus-within:ring-ring hover:-translate-y-0.5 hover:shadow-card-hover dark:ring-white/[0.07]">
      <div className="flex items-center justify-between gap-2">
        <InitialsAvatar name={job.company ?? job.title} size={34} />
        <ScoreRing value={job.matchScore} size={38} stroke={4} label="Match" className="pointer-events-none" />
      </div>
      <div className="mt-2 min-w-0">
        <Link href={`/jobs/${job.id}`} dir="auto" className="line-clamp-2 text-sm leading-snug font-semibold [overflow-wrap:anywhere] outline-none group-hover:text-primary after:absolute after:inset-0 after:rounded-2xl">
          {job.title}
        </Link>
        {job.company ? (
          <p className="truncate text-xs text-muted-foreground" dir="auto">
            {job.company}
          </p>
        ) : null}
      </div>
      <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        {showNote ? (
          <>
            <StickyNote className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate" dir="auto">
              {job.note}
            </span>
          </>
        ) : (
          <>
            <CalendarDays className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">
              {job.appliedAt && job.stage !== "SAVED" ? (
                <>
                  Applied <ShortDate value={job.appliedAt} />
                </>
              ) : (
                <>
                  Added <ShortDate value={job.createdAt} />
                </>
              )}
            </span>
          </>
        )}
        <StageMenu job={job} className="relative z-10 ms-auto -me-1" />
      </div>
    </div>
  );
}

/** "Score N unscored jobs": the newest unscored open jobs, capped per click. */
export function ScoreUnscoredButton({ unscored, cap }: { unscored: number; cap: number }) {
  const score = useServerAction(scoreUnscoredJobsAction, {
    success: (r) => (r.error ? null : `${r.scored} of ${r.requested} jobs scored.`),
    onSuccess: (r) => {
      // Some batches were scored before the error: say both.
      if (r.error) toast.warning(`${r.scored} of ${r.requested} jobs scored. ${r.error}`);
    },
  });
  return (
    <Button variant="outline" size="sm" disabled={score.pending} onClick={() => void score.run()}>
      {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />}
      {unscored > cap ? `Score ${cap} of ${unscored} unscored jobs` : `Score ${unscored} unscored job${unscored === 1 ? "" : "s"}`}
    </Button>
  );
}
