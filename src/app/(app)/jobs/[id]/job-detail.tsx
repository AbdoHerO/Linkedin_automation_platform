"use client";

import { ArrowLeft, ArrowLeftRight, BriefcaseBusiness, CircleAlert, CircleCheck, ExternalLink, Gauge, Lightbulb, LoaderCircle, MapPin, ScrollText, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { HeroCard, IconBadge, InitialsAvatar, Pill, ScoreRing, type Tone } from "@/components/app/kit";
import { ComposeEmailButton, markdownToEmailText } from "@/components/email/compose-email";
import { StagePill } from "@/components/jobs/stage";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useServerAction } from "@/hooks/use-server-action";
import { VERDICT_LABELS, WORK_MODE_LABELS, scoreBand, type InterviewPrepRecord, type JobStageValue, type MatchAnalysisRecord } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";

import { scoreJobAction } from "../actions";
import { employmentLabel } from "../views";
import { JobDocuments } from "./job-documents";
import { DeleteJobButton, EmailsCard, JourneyCard, NotesCard } from "./job-side";

export interface JobDetailView {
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
  url: string | null;
  applyUrl: string | null;
  description: string;
  stage: JobStageValue;
  matchScore: number | null;
  match: MatchAnalysisRecord | null;
  /** yyyy-mm-dd */
  appliedAt: string | null;
  notes: string | null;
  tailoredCv: string | null;
  coverLetter: string | null;
  interviewPrep: InterviewPrepRecord | null;
  emails: Array<{ id: string; to: string[]; subject: string; status: "SENT" | "FAILED"; createdAt: string; attachments: string[] }>;
}

/** Subject and body to start an application email from (the cover letter when written). */
function applicationDraft(job: JobDetailView, language: string, ownerName: string) {
  const fr = language === "FR";
  const subject = fr ? `Candidature : ${job.title}${job.company ? ` — ${job.company}` : ""}` : `Application: ${job.title}${job.company ? ` — ${job.company}` : ""}`;
  const body = job.coverLetter
    ? markdownToEmailText(job.coverLetter)
    : fr
      ? `Bonjour,

Je vous adresse ma candidature pour le poste de ${job.title}. Vous trouverez mon CV en pièce jointe.

{{une ou deux phrases sur ce que vous apportez}}

Je serais heureux·se d'en parler avec vous.

Cordialement,
${ownerName}`
      : `Hello,

Please find attached my application for the ${job.title} role.

{{one or two sentences on what you bring}}

I would be glad to talk.

Best regards,
${ownerName}`;
  return { subject, body };
}

const VERDICT_TONE: Record<MatchAnalysisRecord["verdict"], Tone> = { APPLY: "green", CONSIDER: "amber", SKIP: "slate" };

function FactChip({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-sm font-medium shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]" dir="auto">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      {children}
    </span>
  );
}

export function JobDetail({ job, hasCv, aiConfigured, defaultLanguage, gmail }: { job: JobDetailView; hasCv: boolean; aiConfigured: boolean; defaultLanguage: string; gmail: { fromEmail: string | null; ownerName: string } }) {
  const contract = employmentLabel(job.employmentType);
  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="space-y-1">
          <Link href="/jobs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden /> All jobs
          </Link>
          <h1 className="font-heading text-[2rem] leading-tight font-extrabold tracking-tight md:text-[2.5rem]" dir="auto">
            {job.title}
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <InitialsAvatar name={job.company ?? job.title} size={56} className="shadow-card" />
          <div className="min-w-0 space-y-2">
            {job.company ? (
              <p className="font-heading text-lg font-bold" dir="auto">
                {job.company}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              {job.location ? <FactChip icon={MapPin}>{job.location}</FactChip> : null}
              {job.workMode !== "UNKNOWN" ? <FactChip icon={ArrowLeftRight}>{WORK_MODE_LABELS[job.workMode] ?? job.workMode}</FactChip> : null}
              {contract ? <FactChip icon={BriefcaseBusiness}>{contract}</FactChip> : null}
              {job.salary ? <FactChip icon={Wallet}>{job.salary}</FactChip> : null}
              <StagePill stage={job.stage} className="px-3 py-1.5 text-sm" />
            </div>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-6">
          <MatchHero job={job} hasCv={hasCv} aiConfigured={aiConfigured} defaultLanguage={defaultLanguage} gmail={gmail} />
          {job.match ? <MatchCards match={job.match} /> : null}
          <JobDocuments job={job} hasCv={hasCv} aiConfigured={aiConfigured} defaultLanguage={defaultLanguage} />
          <DescriptionCard description={job.description} />
          <p className="px-1 text-xs text-muted-foreground">
            {job.postedAt ? (
              <>
                Posted <DateTime value={job.postedAt} format="date" /> ·{" "}
              </>
            ) : null}
            {job.source === "JSEARCH" ? "Found by job search" : "Added by you"} on <DateTime value={job.createdAt} format="date" />
          </p>
        </div>
        <aside className="min-w-0 space-y-6">
          <JourneyCard job={job} />
          <NotesCard job={job} />
          {job.emails.length ? <EmailsCard emails={job.emails} /> : null}
          <DeleteJobButton jobId={job.id} />
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------------------------------

function MatchHero({ job, hasCv, aiConfigured, defaultLanguage, gmail }: { job: JobDetailView; hasCv: boolean; aiConfigured: boolean; defaultLanguage: string; gmail: { fromEmail: string | null; ownerName: string } }) {
  const score = useServerAction(scoreJobAction, { success: "Match score updated." });
  const match = job.match;
  const scored = job.matchScore !== null && match !== null;
  const canScore = hasCv && aiConfigured;

  return (
    <HeroCard>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
        <div className="flex shrink-0 justify-center sm:border-e sm:border-foreground/10 sm:pe-6">
          <div className="rounded-full bg-card/70 p-2 shadow-card ring-1 ring-white/70 dark:bg-white/5 dark:ring-white/10">
            <ScoreRing value={scored ? job.matchScore : null} size={128} stroke={10} label={scored ? scoreBand(job.matchScore!).label : "Not scored"} />
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {match ? (
              <Pill tone={VERDICT_TONE[match.verdict]} icon={match.verdict === "APPLY" ? CircleCheck : undefined}>
                {VERDICT_LABELS[match.verdict]}
              </Pill>
            ) : null}
            {match?.scoredAt ? (
              <span className="text-xs text-muted-foreground">
                Scored <DateTime value={match.scoredAt} format="date" />
              </span>
            ) : null}
            {scored ? (
              <Button variant="ghost" size="sm" className="ms-auto" disabled={!canScore || score.pending} onClick={() => void score.run(job.id)}>
                {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />} Score again
              </Button>
            ) : null}
          </div>
          {scored ? (
            <>
              {match.summary ? (
                <p className="line-clamp-4 text-base leading-relaxed font-medium" dir="auto">
                  {match.summary}
                </p>
              ) : null}
              {match.recommendation ? (
                <p className="flex gap-2 text-sm text-muted-foreground" dir="auto">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
                  <span className="line-clamp-2">{match.recommendation}</span>
                </p>
              ) : null}
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="soft" disabled={!canScore || score.pending} onClick={() => void score.run(job.id)}>
                {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />} Score this job
              </Button>
              <span className="text-sm text-muted-foreground">
                {!hasCv ? (
                  <>
                    Add{" "}
                    <Link href="/jobs/cv" className="font-semibold text-primary hover:underline">
                      your CV
                    </Link>{" "}
                    first: the score uses only its facts.
                  </>
                ) : !aiConfigured ? (
                  "Scoring needs a Claude API key (Settings → API keys)."
                ) : (
                  "See what fits, what is missing and the keywords to check."
                )}
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <ComposeEmailButton fromEmail={gmail.fromEmail} defaults={applicationDraft(job, defaultLanguage, gmail.ownerName)} jobId={job.id} offerMarkApplied label="Email my application" variant="default" />
            {job.applyUrl ? (
              <Button asChild variant="outline">
                <a href={job.applyUrl} target="_blank" rel="noopener noreferrer nofollow">
                  Apply on their site <ExternalLink />
                </a>
              </Button>
            ) : null}
            {job.url && job.url !== job.applyUrl ? (
              <Button asChild variant="ghost">
                <a href={job.url} target="_blank" rel="noopener noreferrer nofollow">
                  Open the ad <ExternalLink />
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </HeroCard>
  );
}

function MatchCards({ match }: { match: MatchAnalysisRecord }) {
  if (!match.strengths.length && !match.gaps.length && !match.keywords.length) return null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2.5">
            <IconBadge icon={CircleCheck} tone="green" size="sm" />
            <h2 className="font-heading text-[1.05rem] font-bold">What you bring</h2>
          </div>
          {match.strengths.length ? (
            <ul className="space-y-2 text-sm" dir="auto">
              {match.strengths.map((item, i) => (
                <li key={i} className="flex gap-2.5">
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nothing specific yet.</p>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2.5">
            <IconBadge icon={CircleAlert} tone="amber" size="sm" />
            <h2 className="font-heading text-[1.05rem] font-bold">What is missing</h2>
          </div>
          {match.gaps.length ? (
            <ul className="space-y-2 text-sm" dir="auto">
              {match.gaps.map((item, i) => (
                <li key={i} className="flex gap-2.5">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No gap found.</p>
          )}
          {match.keywords.length ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t pt-3" title="Keywords of the ad missing from your CV. Add one only if it is true for you.">
              <span className="me-1 text-xs font-bold">Keywords:</span>
              {match.keywords.map((k) => (
                <Pill key={k} tone="blue">
                  <span dir="auto">{k}</span>
                </Pill>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The ad
// ---------------------------------------------------------------------------------------------

function DescriptionCard({ description }: { description: string }) {
  const [open, setOpen] = useState(false);
  if (!description.trim()) return null;
  const long = description.length > 1200;
  const collapsed = long && !open;
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2.5">
          <IconBadge icon={ScrollText} tone="slate" size="sm" />
          <h2 className="font-heading text-[1.05rem] font-bold">The job ad</h2>
        </div>
        <div className={cn("relative", collapsed && "max-h-64 overflow-hidden")}>
          <p className="text-sm leading-relaxed whitespace-pre-wrap" dir="auto">
            {description}
          </p>
          {collapsed ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-card to-transparent" /> : null}
        </div>
        {long ? (
          <Button variant="link" size="sm" className="px-0" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? "Show less" : "Show the whole ad"}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
