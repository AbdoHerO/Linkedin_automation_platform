import { Archive, Bookmark, CalendarDays, FileText, Info, List, Send, Sparkles, SquareKanban, Trophy, Workflow, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { BoardColumn, Em, PageTitle, SectionTitle } from "@/components/app/kit";
import { JobBoardsRow } from "@/components/jobs/job-boards";
import { STAGE_TONE } from "@/components/jobs/stage";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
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
  type JobStageValue,
  type StageFilter,
  type WorkModePreference,
} from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";
import { MATCH_CAP_PER_RUN, countJobsByStage, countUnscoredJobs, getCareerProfile, listJobs, parseCvAnalysis } from "@/services/career";
import { JSEARCH_MISSING_MESSAGE, jsearchConfigured } from "@/services/job-search";

import { AddJobDialog } from "./add-job-dialog";
import { CvCard } from "./cv-card";
import { FindJobsPanel, type SearchDefaults } from "./find-jobs-panel";
import { JobList } from "./job-list";
import { MatchCard, PipelineCard, ScoreUnscoredButton } from "./job-tiles";
import { JobsNav } from "./jobs-nav";
import type { JobCardView } from "./views";
import { configured } from "@/lib/config/credentials";

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function plural(n: number, word: string, many = `${word}s`) {
  return `${n} ${n === 1 ? word : many}`;
}

const BOARD: Array<{ stage: JobStageValue; title: string; icon: LucideIcon; empty: string; hint?: string }> = [
  { stage: "SAVED", title: "Saved", icon: Bookmark, empty: "Save a match to track it." },
  { stage: "APPLIED", title: "Applied", icon: Send, empty: "Jobs you applied to." },
  { stage: "INTERVIEW", title: "Interview", icon: CalendarDays, empty: "No interview yet." },
  { stage: "OFFER", title: "Offer", icon: Trophy, empty: "No offers yet.", hint: "Keep going!" },
];
const BOARD_STAGES = BOARD.map((c) => c.stage);
const COLUMN_LIMIT = 6;
const MATCHES = 3;

type Job = Awaited<ReturnType<typeof listJobs>>[number];

function toView(job: Job, note: string | null): JobCardView {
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
    note,
  };
}

function firstLine(text: string | null): string | null {
  const line = text
    ?.split(/\r?\n/)
    .map((s) => s.trim())
    .find(Boolean);
  return line ? line.slice(0, 120) : null;
}

export async function JobsContent({ searchParams }: { searchParams: PageProps<"/jobs">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  // No parameter = the board; a stage or sort filter (or view=list) = the full list.
  const listView = params.view === "list" || typeof params.stage === "string" || typeof params.sort === "string";
  const stage = pick<StageFilter>(params.stage, STAGE_FILTERS, "ALL");
  const sort = pick<JobSort>(params.sort, JOB_SORTS, "score");

  const [profile, jobs, counts, unscored, notes] = await Promise.all([
    getCareerProfile(user.id),
    listJobs(user.id, listView ? { stage, sort } : { stage: "ALL", sort: "score" }),
    countJobsByStage(user.id),
    countUnscoredJobs(user.id),
    listView
      ? Promise.resolve([] as Array<{ id: string; notes: string | null }>)
      : db.jobOpportunity.findMany({ where: { userId: user.id, deletedAt: null, stage: { in: BOARD_STAGES }, notes: { not: null } }, select: { id: true, notes: true }, take: 200 }),
  ]);

  const analysis = parseCvAnalysis(profile?.analysis);
  const hasCv = Boolean(profile?.cvText?.trim());
  const aiConfigured = (await configured.anthropic(user.id));
  const searchConfigured = await jsearchConfigured(user.id);
  const canScore = hasCv && aiConfigured;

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

  const noteById = new Map(notes.map((n) => [n.id, firstLine(n.notes)]));
  const views = jobs.map((job) => toView(job, noteById.get(job.id) ?? null));
  const totalOpen = Object.entries(counts)
    .filter(([key]) => key !== "DISMISSED")
    .reduce((sum, [, n]) => sum + n, 0);

  const scoreButton = unscored > 0 && canScore ? <ScoreUnscoredButton unscored={unscored} cap={MATCH_CAP_PER_RUN} /> : null;

  return (
    <div className="space-y-6">
      <PageTitle title="Jobs" subtitle={<Subtitle counts={counts} total={totalOpen} />} actions={<JobsNav active="pipeline" />} />

      {!hasCv ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-900 ring-1 ring-blue-200/70 dark:bg-blue-500/10 dark:text-blue-200 dark:ring-blue-500/20">
          <FileText className="size-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">Start with your CV.</span> Every score, tailored CV and cover letter uses only its facts.
          </span>
          <Button asChild size="sm">
            <Link href="/jobs/cv">Add my CV</Link>
          </Button>
        </div>
      ) : null}

      {searchConfigured ? (
        <FindJobsPanel defaults={defaults} stage={stage} addJob={<AddJobDialog aiConfigured={aiConfigured} variant="outline" size="lg" className="border-primary/40 text-primary hover:text-primary" />} />
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-[1.375rem] bg-card p-2 ps-4 shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]">
          <Info className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-muted-foreground" title={JSEARCH_MISSING_MESSAGE}>
            Automatic job search is off. Add the jobs you find by pasting the ad.
          </p>
          <AddJobDialog aiConfigured={aiConfigured} variant="default" />
        </div>
      )}
      {searchConfigured ? null : <JobBoardsRow query={defaults.query} place={defaults.location} />}

      {listView ? null : <NewMatches views={views} newCount={counts.NEW} searchConfigured={searchConfigured} scoreButton={scoreButton} />}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-4">
          <SectionTitle
            icon={listView ? List : Workflow}
            title={listView ? "All jobs" : "Your pipeline"}
            actions={
              <>
                {listView ? scoreButton : null}
                <ViewToggle list={listView} />
              </>
            }
          />
          {listView ? (
            <JobList jobs={views} stage={stage} sort={sort} counts={{ ...counts, ALL: totalOpen }} searchConfigured={searchConfigured} />
          ) : (
            <Board views={views} counts={counts} />
          )}
        </div>
        <aside className="space-y-6">
          <CvCard hasCv={hasCv} analysis={analysis} targetRoles={profile?.targetRoles ?? []} />
        </aside>
      </div>
    </div>
  );
}

/** "1 interview · 2 new matches · 3 applied", from the stage counts; a neutral line when there is nothing. */
function Subtitle({ counts, total }: { counts: Record<JobStageValue, number>; total: number }) {
  const parts: React.ReactNode[] = [];
  if (counts.OFFER) parts.push(<Em key="offer" tone="orange">{plural(counts.OFFER, "offer")}</Em>);
  if (counts.INTERVIEW) parts.push(<Em key="interview" tone="violet">{plural(counts.INTERVIEW, "interview")}</Em>);
  if (counts.NEW) parts.push(<Em key="new">{plural(counts.NEW, "new match", "new matches")}</Em>);
  if (counts.APPLIED) parts.push(<span key="applied">{counts.APPLIED} applied</span>);
  if (!parts.length) return <>{total ? "Nothing new: search again or add a job you found" : "Find a role that fits your CV"}</>;
  return (
    <>
      {parts.slice(0, 3).map((part, i) => (
        <span key={i}>
          {i ? " · " : null}
          {part}
        </span>
      ))}
    </>
  );
}

function ViewToggle({ list }: { list: boolean }) {
  const item = (current: boolean) =>
    cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition", current ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground");
  return (
    <nav aria-label="Jobs view" className="inline-flex rounded-full bg-card p-1 shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]">
      <Link href="/jobs" aria-current={list ? undefined : "page"} className={item(!list)}>
        <SquareKanban className="size-3.5" aria-hidden /> Board
      </Link>
      <Link href="/jobs?view=list" aria-current={list ? "page" : undefined} className={item(list)}>
        <List className="size-3.5" aria-hidden /> List
      </Link>
    </nav>
  );
}

function NewMatches({ views, newCount, searchConfigured, scoreButton }: { views: JobCardView[]; newCount: number; searchConfigured: boolean; scoreButton: React.ReactNode }) {
  // listJobs sorts by score (unscored last), so the first NEW jobs are the best matches.
  const top = views.filter((v) => v.stage === "NEW").slice(0, MATCHES);
  return (
    <section aria-label="New matches for you" className="space-y-3">
      <SectionTitle
        icon={Sparkles}
        title="New matches for you"
        actions={
          <>
            {scoreButton}
            {newCount > MATCHES ? (
              <Link href="/jobs?view=list&stage=NEW" className="text-xs font-semibold text-primary hover:underline">
                See all {newCount}
              </Link>
            ) : null}
          </>
        }
      />
      {top.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {top.map((job) => (
            <MatchCard key={job.id} job={job} />
          ))}
        </div>
      ) : (
        <p className="rounded-[1.375rem] border-2 border-dashed border-border/80 bg-card/60 px-4 py-5 text-center text-sm text-muted-foreground">
          No new jobs right now. {searchConfigured ? "Run a search above, or add one you found." : "Add one you found."}
        </p>
      )}
    </section>
  );
}

function Board({ views, counts }: { views: JobCardView[]; counts: Record<JobStageValue, number> }) {
  return (
    <div className="space-y-3">
      <section aria-label="Pipeline" className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {BOARD.map((col) => {
          const jobs = views.filter((v) => v.stage === col.stage);
          const extra = counts[col.stage] - Math.min(jobs.length, COLUMN_LIMIT);
          return (
            <BoardColumn
              key={col.stage}
              title={col.title}
              count={counts[col.stage]}
              icon={col.icon}
              tone={STAGE_TONE[col.stage]}
              empty={
                <span className="flex flex-col items-center gap-2">
                  <col.icon className="size-7 opacity-40" aria-hidden />
                  <span>
                    <span className="block font-medium text-foreground/80">{col.empty}</span>
                    {col.hint ? <span className="text-xs">{col.hint}</span> : null}
                  </span>
                </span>
              }
              footer={
                extra > 0 ? (
                  <Link
                    href={`/jobs?view=list&stage=${col.stage}`}
                    className="block rounded-xl py-1.5 text-center text-xs font-semibold text-muted-foreground hover:bg-card hover:text-primary"
                  >
                    + {extra} more
                  </Link>
                ) : null
              }
            >
              {jobs.slice(0, COLUMN_LIMIT).map((job) => (
                <PipelineCard key={job.id} job={job} />
              ))}
            </BoardColumn>
          );
        })}
      </section>
      {counts.REJECTED || counts.DISMISSED ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-sm text-muted-foreground">
          <Archive className="size-4" aria-hidden /> Closed:
          {counts.REJECTED ? (
            <Link href="/jobs?view=list&stage=REJECTED" className="font-semibold hover:text-primary hover:underline">
              {counts.REJECTED} rejected
            </Link>
          ) : null}
          {counts.REJECTED && counts.DISMISSED ? <span aria-hidden>·</span> : null}
          {counts.DISMISSED ? (
            <Link href="/jobs?view=list&stage=DISMISSED" className="font-semibold hover:text-primary hover:underline">
              {counts.DISMISSED} dismissed
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
