"use client";

import { Ban, Check, CircleX, LoaderCircle, Mail, Paperclip, Pencil, StickyNote, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { IconBadge, Pill } from "@/components/app/kit";
import { ShortDate } from "@/components/jobs/short-date";
import { StagePill, stageChangedMessage } from "@/components/jobs/stage";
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
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { STAGE_LABELS, type JobStageValue } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";

import { deleteJobAction, setJobStageAction, updateJobTrackingAction } from "../actions";
import type { JobDetailView } from "./job-detail";

const STEPS: JobStageValue[] = ["SAVED", "APPLIED", "INTERVIEW", "OFFER"];

/** Saved → Applied → Interview → Offer, each step clickable; Rejected and Dismiss below. Only for you. */
export function JourneyCard({ job }: { job: JobDetailView }) {
  const stage = useServerAction(setJobStageAction, { success: (r) => stageChangedMessage(r.stage) });
  const current = STEPS.indexOf(job.stage);
  // Off the main path (new, rejected, dismissed): the applied date still tells how far it went.
  const reached = current >= 0 ? current - 1 : job.appliedAt ? 1 : -1;
  const busy = stage.pending;

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="font-heading text-[1.05rem] font-bold">Application journey</h2>
          {current < 0 ? <StagePill stage={job.stage} className="ms-auto" /> : null}
          {busy ? <LoaderCircle className={cn("size-4 animate-spin text-muted-foreground", current >= 0 && "ms-auto")} aria-label="Saving" /> : null}
        </div>
        <ol className="space-y-1" aria-label="Stage">
          {STEPS.map((s, i) => {
            const isCurrent = i === current;
            const done = i <= reached;
            return (
              <li key={s} className="relative flex items-center gap-1">
                {i < STEPS.length - 1 ? <span aria-hidden className={cn("absolute start-4 top-[30px] -bottom-2.5 w-0.5 rounded-full", done ? "bg-slate-300 dark:bg-slate-600" : "bg-border")} /> : null}
                <button
                  type="button"
                  aria-pressed={isCurrent}
                  disabled={busy}
                  onClick={() => !isCurrent && void stage.run(job.id, s)}
                  className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1.5 text-start text-sm transition outline-none focus-visible:ring-3 focus-visible:ring-ring/50", !isCurrent && "hover:bg-muted/70")}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "relative flex size-[22px] shrink-0 items-center justify-center rounded-full",
                      done && "bg-slate-400 text-white dark:bg-slate-500",
                      isCurrent && "bg-card ring-2 ring-primary",
                      !done && !isCurrent && "border-2 border-border bg-card",
                    )}
                  >
                    {done ? <Check className="size-3.5" strokeWidth={3} /> : isCurrent ? <span className="size-2.5 rounded-full bg-primary" /> : null}
                  </span>
                  <span className={cn("min-w-0 truncate", isCurrent ? "font-bold" : done ? "font-medium" : "font-medium text-muted-foreground")}>
                    {STAGE_LABELS[s]}
                    {s === "APPLIED" && job.appliedAt ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        (<ShortDate value={`${job.appliedAt}T12:00:00.000Z`} />)
                      </span>
                    ) : null}
                  </span>
                  {isCurrent ? (
                    <Pill tone="blue" className="ms-auto">
                      Current
                    </Pill>
                  ) : null}
                </button>
                {s === "APPLIED" ? <AppliedDateButton job={job} /> : null}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-pressed={job.stage === "REJECTED"}
            disabled={busy}
            className={cn(job.stage === "REJECTED" ? "bg-red-50 text-red-600 hover:bg-red-50 hover:text-red-600 dark:bg-red-500/10 dark:text-red-300" : "text-muted-foreground")}
            onClick={() => job.stage !== "REJECTED" && void stage.run(job.id, "REJECTED")}
          >
            <CircleX /> Rejected
          </Button>
          {job.stage === "DISMISSED" ? (
            <span className="text-xs text-muted-foreground">Pick a step to bring it back.</span>
          ) : (
            <Button type="button" size="sm" variant="ghost" className="text-muted-foreground" disabled={busy} onClick={() => void stage.run(job.id, "DISMISSED")}>
              <Ban /> Dismiss
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/** The applied date (set automatically when the job reaches Applied) can be corrected or cleared. */
function AppliedDateButton({ job }: { job: JobDetailView }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(job.appliedAt ?? "");
  const save = useServerAction(updateJobTrackingAction, { success: "Saved.", onSuccess: () => setOpen(false) });
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(job.appliedAt ?? "");
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label="Edit the applied date">
          <Pencil />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 gap-3 rounded-2xl p-4">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save.run(job.id, { appliedAt: value || null });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="applied-at">Applied on</Label>
            <Input id="applied-at" type="date" value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={save.pending || value === (job.appliedAt ?? "")}>
              {save.pending ? <LoaderCircle className="animate-spin" /> : null} Save
            </Button>
            {job.appliedAt ? (
              <Button type="button" size="sm" variant="ghost" disabled={save.pending} onClick={() => void save.run(job.id, { appliedAt: null })}>
                Clear
              </Button>
            ) : null}
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/** Notes: read at a glance, edit with the pencil. Unsaved edits survive a stage change (no remount). */
export function NotesCard({ job }: { job: JobDetailView }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(job.notes ?? "");
  const save = useServerAction(updateJobTrackingAction, { success: "Saved.", onSuccess: () => setEditing(false) });
  const start = () => {
    setDraft(job.notes ?? "");
    setEditing(true);
  };

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2.5">
          <IconBadge icon={StickyNote} tone="teal" size="sm" />
          <h2 className="font-heading text-[1.05rem] font-bold">Notes</h2>
          {!editing ? (
            <Button type="button" variant="ghost" size="icon-sm" className="ms-auto text-muted-foreground" aria-label="Edit notes" onClick={start}>
              <Pencil />
            </Button>
          ) : null}
        </div>
        {editing ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void save.run(job.id, { notes: draft });
            }}
          >
            <Textarea
              id="job-notes"
              aria-label="Notes"
              dir="auto"
              rows={5}
              maxLength={10_000}
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Contact person, interview dates, what you sent…"
            />
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={save.pending || draft === (job.notes ?? "")}>
                {save.pending ? <LoaderCircle className="animate-spin" /> : null} Save notes
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={save.pending} onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : job.notes ? (
          <p className="text-sm leading-relaxed whitespace-pre-wrap" dir="auto">
            {job.notes}
          </p>
        ) : (
          <button type="button" onClick={start} className="text-start text-sm text-muted-foreground hover:text-primary">
            Add a note: contact person, interview dates, what you sent…
          </button>
        )}
      </CardContent>
    </Card>
  );
}

export function EmailsCard({ emails }: { emails: JobDetailView["emails"] }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2.5">
          <IconBadge icon={Mail} tone="blue" size="sm" />
          <h2 className="font-heading text-[1.05rem] font-bold">Emails sent</h2>
          <Pill tone="blue" className="ms-auto tabular-nums">
            {emails.length}
          </Pill>
        </div>
        <ul className="divide-y">
          {emails.map((e) => (
            <li key={e.id} className="space-y-0.5 py-2.5 text-xs first:pt-0 last:pb-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <span className="min-w-0 truncate" dir="auto">
                  {e.subject}
                </span>
                {e.status === "FAILED" ? (
                  <Pill tone="red" className="shrink-0">
                    Failed
                  </Pill>
                ) : null}
              </p>
              <p className="truncate text-muted-foreground">
                <DateTime value={e.createdAt} format="date" /> · to {e.to.join(", ")}
              </p>
              {e.attachments.length ? (
                <p className="flex items-center gap-1 truncate text-muted-foreground">
                  <Paperclip className="size-3 shrink-0" aria-hidden /> {e.attachments.join(", ")}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function DeleteJobButton({ jobId }: { jobId: string }) {
  const router = useRouter();
  const remove = useServerAction(deleteJobAction, {
    success: "Job deleted.",
    onSuccess: () => router.replace("/jobs"),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={remove.pending}>
          {remove.pending ? <LoaderCircle className="animate-spin" /> : <Trash2 />} Delete this job
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this job?</AlertDialogTitle>
          <AlertDialogDescription>Its score, notes and documents are removed from your list. A search will not bring it back.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => void remove.run(jobId)}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
