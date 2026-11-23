"use client";

import { ArrowLeft, BriefcaseBusiness, Building2, CalendarDays, ExternalLink, Gauge, LoaderCircle, Mail, MapPin, Paperclip, Save, Trash2, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { ComposeEmailButton, markdownToEmailText } from "@/components/email/compose-email";
import { ScoreBadge } from "@/components/jobs/score-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { STAGE_LABELS, VERDICT_LABELS, WORK_MODE_LABELS, type InterviewPrepRecord, type JobStageValue, type MatchAnalysisRecord } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";

import { deleteJobAction, scoreJobAction, setJobStageAction, updateJobTrackingAction } from "../actions";
import { StageBadge } from "../job-list";
import { JobDocuments } from "./job-documents";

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

export function JobDetail({ job, hasCv, aiConfigured, defaultLanguage, gmail }: { job: JobDetailView; hasCv: boolean; aiConfigured: boolean; defaultLanguage: string; gmail: { fromEmail: string | null; ownerName: string } }) {
  const facts = [
    job.company ? { icon: Building2, text: job.company } : null,
    job.location ? { icon: MapPin, text: job.location } : null,
    job.workMode !== "UNKNOWN" || job.employmentType
      ? { icon: BriefcaseBusiness, text: [job.workMode !== "UNKNOWN" ? WORK_MODE_LABELS[job.workMode] : null, job.employmentType].filter(Boolean).join(" · ") }
      : null,
    job.salary ? { icon: Wallet, text: job.salary } : null,
  ].filter((f): f is { icon: typeof Building2; text: string } => Boolean(f));

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link href="/jobs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" /> All jobs
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-2xl font-semibold tracking-tight" dir="auto">
                {job.title}
              </h1>
              <StageBadge stage={job.stage} />
            </div>
            {facts.length ? (
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {facts.map((f, i) => (
                  <li key={i} className="flex items-center gap-1" dir="auto">
                    <f.icon className="size-4 shrink-0" /> {f.text}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" />
              {job.postedAt ? (
                <>
                  Posted <DateTime value={job.postedAt} format="date" /> ·{" "}
                </>
              ) : null}
              {job.source === "JSEARCH" ? "Found by job search" : "Added by you"} on <DateTime value={job.createdAt} format="date" />
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <ComposeEmailButton
              fromEmail={gmail.fromEmail}
              defaults={applicationDraft(job, defaultLanguage, gmail.ownerName)}
              jobId={job.id}
              offerMarkApplied
              label="Email my application"
              variant="default"
            />
            {job.applyUrl ? (
              <Button asChild variant="outline">
                <a href={job.applyUrl} target="_blank" rel="noopener noreferrer nofollow">
                  Apply on their site <ExternalLink />
                </a>
              </Button>
            ) : null}
            {job.url && job.url !== job.applyUrl ? (
              <Button asChild variant="outline">
                <a href={job.url} target="_blank" rel="noopener noreferrer nofollow">
                  Open the ad <ExternalLink />
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <MatchCard job={job} hasCv={hasCv} aiConfigured={aiConfigured} />
          <JobDocuments job={job} hasCv={hasCv} aiConfigured={aiConfigured} defaultLanguage={defaultLanguage} />
          <DescriptionCard description={job.description} />
        </div>
        <div className="min-w-0 space-y-6">
          <TrackerCard job={job} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Match
// ---------------------------------------------------------------------------------------------

function Bullets({ items, tone }: { items: string[]; tone: "good" | "warn" }) {
  return (
    <ul className="space-y-1.5 text-sm" dir="auto">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2">
          <span className={cn("mt-2 size-1.5 shrink-0 rounded-full", tone === "good" ? "bg-emerald-500" : "bg-amber-500")} aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function MatchCard({ job, hasCv, aiConfigured }: { job: JobDetailView; hasCv: boolean; aiConfigured: boolean }) {
  const score = useServerAction(scoreJobAction, { success: "Match score updated." });
  const match = job.match;
  const canScore = hasCv && aiConfigured;

  const button = (
    <Button variant="outline" size="sm" disabled={!canScore || score.pending} onClick={() => void score.run(job.id)}>
      {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />} {match ? "Score again" : "Score this job"}
    </Button>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>How well it matches your CV</CardTitle>
        <CardDescription>Judged only from your CV, your career facts and your targets. Facts the ad does not state are not held against it.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {job.matchScore !== null && match ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ScoreBadge score={job.matchScore} size="lg" />
              <div className="flex items-center gap-3">
                <span className="rounded-full border px-2.5 py-0.5 text-sm font-medium">{VERDICT_LABELS[match.verdict]}</span>
                {button}
              </div>
            </div>
            {match.summary ? (
              <p className="text-sm leading-relaxed" dir="auto">
                {match.summary}
              </p>
            ) : null}
            <div className="grid gap-5 md:grid-cols-2">
              {match.strengths.length ? (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium">What you bring</h3>
                  <Bullets items={match.strengths} tone="good" />
                </div>
              ) : null}
              {match.gaps.length ? (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium">What is missing</h3>
                  <Bullets items={match.gaps} tone="warn" />
                </div>
              ) : null}
            </div>
            {match.keywords.length ? (
              <div className="space-y-2">
                <h3 className="text-sm font-medium">Keywords of the ad missing from your CV</h3>
                <div className="flex flex-wrap gap-1.5">
                  {match.keywords.map((k) => (
                    <span key={k} className="rounded-full border border-dashed px-2.5 py-0.5 text-xs" dir="auto">
                      {k}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">Add one to your CV only if it is true for you.</p>
              </div>
            ) : null}
            {match.recommendation ? (
              <p className="rounded-lg bg-muted/60 p-3 text-sm" dir="auto">
                <span className="font-medium">Advice: </span>
                {match.recommendation}
              </p>
            ) : null}
            {match.scoredAt ? (
              <p className="text-xs text-muted-foreground">
                Scored <DateTime value={match.scoredAt} />
              </p>
            ) : null}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {button}
            <span className="text-sm text-muted-foreground">
              {!hasCv ? (
                <>
                  Add <Link href="/jobs/cv" className="underline">your CV</Link> first: the score uses only its facts.
                </>
              ) : !aiConfigured ? (
                "Scoring needs ANTHROPIC_API_KEY."
              ) : (
                "A score from 0 to 100 with what fits, what is missing and the keywords to check."
              )}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Tracker
// ---------------------------------------------------------------------------------------------

const PIPELINE: JobStageValue[] = ["SAVED", "APPLIED", "INTERVIEW", "OFFER", "REJECTED"];

function TrackerCard({ job }: { job: JobDetailView }) {
  const router = useRouter();
  const [appliedAt, setAppliedAt] = useState(job.appliedAt ?? "");
  const [notes, setNotes] = useState(job.notes ?? "");
  const [synced, setSynced] = useState({ appliedAt: job.appliedAt, notes: job.notes });
  if (synced.appliedAt !== job.appliedAt || synced.notes !== job.notes) {
    // The server copy changed (saved, or "Applied" set the date): adopt only the field that changed,
    // so unsaved notes survive a stage change.
    if (synced.appliedAt !== job.appliedAt) setAppliedAt(job.appliedAt ?? "");
    if (synced.notes !== job.notes) setNotes(job.notes ?? "");
    setSynced({ appliedAt: job.appliedAt, notes: job.notes });
  }
  const stage = useServerAction(setJobStageAction, {
    success: (r) => (r.stage === "DISMISSED" ? "Dismissed. It stays under “Dismissed” in your list." : `Moved to ${STAGE_LABELS[r.stage as JobStageValue]}.`),
  });
  const save = useServerAction(updateJobTrackingAction, { success: "Saved." });
  const remove = useServerAction(deleteJobAction, {
    success: "Job deleted.",
    onSuccess: () => router.replace("/jobs"),
  });

  const dirty = appliedAt !== (job.appliedAt ?? "") || notes !== (job.notes ?? "");
  const busy = stage.pending || save.pending || remove.pending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Application tracker</CardTitle>
        <CardDescription>Only for you: nothing is sent to the employer unless you send an email yourself.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-medium">Stage</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stage">
            {PIPELINE.map((s) => (
              <Button
                key={s}
                type="button"
                size="sm"
                variant={job.stage === s ? "default" : "outline"}
                aria-pressed={job.stage === s}
                disabled={busy}
                onClick={() => job.stage !== s && void stage.run(job.id, s)}
              >
                {STAGE_LABELS[s]}
              </Button>
            ))}
          </div>
          {job.stage === "DISMISSED" ? (
            <p className="text-xs text-muted-foreground">This job is dismissed. Pick a stage to bring it back.</p>
          ) : (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void stage.run(job.id, "DISMISSED")}>
              <X /> Dismiss this job
            </Button>
          )}
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save.run(job.id, { appliedAt: appliedAt || null, notes });
          }}
        >
          <Field>
            <FieldLabel htmlFor="applied-at">Applied on</FieldLabel>
            <Input id="applied-at" type="date" value={appliedAt} onChange={(e) => setAppliedAt(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="job-notes">Notes</FieldLabel>
            <Textarea id="job-notes" dir="auto" rows={5} maxLength={10_000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contact person, interview dates, what you sent…" />
          </Field>
          <Button type="submit" variant="outline" size="sm" disabled={!dirty || busy}>
            {save.pending ? <LoaderCircle className="animate-spin" /> : <Save />} Save notes
          </Button>
        </form>

        {job.emails.length ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">Emails sent</p>
            <ul className="space-y-2">
              {job.emails.map((e) => (
                <li key={e.id} className="rounded-lg border p-2.5 text-xs">
                  <p className="flex items-center gap-1.5 font-medium">
                    <Mail className="size-3.5 text-primary" /> {e.subject}
                    {e.status === "FAILED" ? <span className="text-destructive">(failed)</span> : null}
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    To {e.to.join(", ")} · <DateTime value={e.createdAt} format="datetime" />
                  </p>
                  {e.attachments.length ? (
                    <p className="mt-0.5 flex items-center gap-1 text-muted-foreground">
                      <Paperclip className="size-3" /> {e.attachments.join(", ")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={busy}>
              <Trash2 /> Delete this job
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this job?</AlertDialogTitle>
              <AlertDialogDescription>Its score, notes and documents are removed from your list. A search will not bring it back.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => void remove.run(job.id)}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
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
      <CardHeader>
        <CardTitle>The job ad</CardTitle>
      </CardHeader>
      <CardContent>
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
