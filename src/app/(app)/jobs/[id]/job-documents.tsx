"use client";

import { Download, FileText, LoaderCircle, Mail, MessagesSquare, RefreshCw, Save, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { LanguageSelect } from "@/components/app/form-controls";
import { downloadMarkdown } from "@/components/jobs/download";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { findPlaceholders, interviewPrepToMarkdown, questionCategoryLabel, slugify, textDirection, type InterviewPrepRecord } from "@/lib/jobs/shared";

import { prepareInterviewAction, saveJobDocumentAction, writeCoverLetterAction, writeTailoredCvAction } from "../actions";
import type { JobDetailView } from "./job-detail";

type DocTab = "cv" | "letter" | "interview";

interface DocResult {
  placeholders: string[];
  notes: string[];
}

/** "Tailor my CV", "Write cover letter", "Prepare interview": stored on the job, copy or download as Markdown. */
export function JobDocuments({ job, hasCv, aiConfigured, defaultLanguage }: { job: JobDetailView; hasCv: boolean; aiConfigured: boolean; defaultLanguage: string }) {
  const [tab, setTab] = useState<DocTab>("cv");
  const [language, setLanguage] = useState(defaultLanguage);
  const [notes, setNotes] = useState<Partial<Record<DocTab, string[]>>>({});

  const remember = (key: DocTab) => (r: DocResult) => setNotes((prev) => ({ ...prev, [key]: r.notes }));
  const placeholderNote = (r: DocResult) => (r.placeholders.length ? ` Fill in ${r.placeholders.length} placeholder${r.placeholders.length === 1 ? "" : "s"} before sending.` : "");

  const cv = useServerAction(writeTailoredCvAction, { success: (r) => `Tailored CV written.${placeholderNote(r)}`, onSuccess: remember("cv") });
  const letter = useServerAction(writeCoverLetterAction, { success: (r) => `Cover letter written.${placeholderNote(r)}`, onSuccess: remember("letter") });
  const interview = useServerAction(prepareInterviewAction, { success: (r) => `Interview preparation ready.${placeholderNote(r)}`, onSuccess: remember("interview") });
  const generating = cv.pending || letter.pending || interview.pending;

  const blocked = !hasCv ? "cv" : !aiConfigured ? "ai" : null;
  const baseName = slugify(`${job.title}${job.company ? ` ${job.company}` : ""}`);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your application documents</CardTitle>
        <CardDescription>
          Written from your CV, your career facts and your voice only. Anything Claude does not know becomes a {"{{placeholder}}"} for you to fill in: nothing is invented.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {blocked ? (
          <Alert>
            <TriangleAlert />
            <AlertTitle>{blocked === "cv" ? "Add your CV first" : "Claude is not configured"}</AlertTitle>
            <AlertDescription>
              {blocked === "cv" ? (
                <p>
                  These documents use only the facts in your CV. <Link href="/jobs/cv" className="underline">Add my CV</Link>
                </p>
              ) : (
                <p>Writing documents needs ANTHROPIC_API_KEY.</p>
              )}
            </AlertDescription>
          </Alert>
        ) : null}

        <Tabs value={tab} onValueChange={(v) => setTab(v as DocTab)}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="cv">
                <FileText /> Tailored CV
              </TabsTrigger>
              <TabsTrigger value="letter">
                <Mail /> Cover letter
              </TabsTrigger>
              <TabsTrigger value="interview">
                <MessagesSquare /> Interview
              </TabsTrigger>
            </TabsList>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Language</span>
              <div className="w-40">
                <LanguageSelect value={language} onValueChange={setLanguage} />
              </div>
            </div>
          </div>

          <TabsContent value="cv" className="pt-3">
            <MarkdownDoc
              jobId={job.id}
              field="tailoredCv"
              value={job.tailoredCv}
              fileName={`${baseName}-cv.md`}
              emptyText="A version of your CV for this job: the experience and skills the ad asks for come first, nothing is added that your CV does not show."
              actionLabel="Tailor my CV"
              notes={notes.cv}
              pending={cv.pending}
              disabled={Boolean(blocked) || generating}
              onGenerate={() => void cv.run(job.id, language)}
            />
          </TabsContent>
          <TabsContent value="letter" className="pt-3">
            <MarkdownDoc
              jobId={job.id}
              field="coverLetter"
              value={job.coverLetter}
              fileName={`${baseName}-cover-letter.md`}
              emptyText="A short letter (250-380 words) that names this role and backs the two or three requirements that matter most with real evidence from your CV."
              actionLabel="Write cover letter"
              notes={notes.letter}
              pending={letter.pending}
              disabled={Boolean(blocked) || generating}
              onGenerate={() => void letter.run(job.id, language)}
            />
          </TabsContent>
          <TabsContent value="interview" className="pt-3">
            <InterviewDoc
              prep={job.interviewPrep}
              title={job.title}
              company={job.company}
              fileName={`${baseName}-interview-prep.md`}
              pending={interview.pending}
              disabled={Boolean(blocked) || generating}
              onGenerate={() => void interview.run(job.id, language)}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function Pending({ what }: { what: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
      <LoaderCircle className="size-4 animate-spin" /> Writing your {what}. This takes up to a minute.
    </p>
  );
}

function Placeholders({ text }: { text: string }) {
  const found = findPlaceholders(text);
  if (!found.length) return null;
  return (
    <Alert>
      <TriangleAlert />
      <AlertTitle>Fill in before sending</AlertTitle>
      <AlertDescription>
        <div className="flex flex-wrap gap-1.5">
          {found.map((p) => (
            <code key={p} className="rounded bg-muted px-1.5 py-0.5 text-xs" dir="auto">
              {p}
            </code>
          ))}
        </div>
      </AlertDescription>
    </Alert>
  );
}

function MarkdownDoc({
  jobId,
  field,
  value,
  fileName,
  emptyText,
  actionLabel,
  notes,
  pending,
  disabled,
  onGenerate,
}: {
  jobId: string;
  field: "tailoredCv" | "coverLetter";
  value: string | null;
  fileName: string;
  emptyText: string;
  actionLabel: string;
  notes?: string[];
  pending: boolean;
  disabled: boolean;
  onGenerate: () => void;
}) {
  const [draft, setDraft] = useState(value ?? "");
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    // A new version was written (or saved): adopt the stored copy.
    setSynced(value);
    setDraft(value ?? "");
  }
  const save = useServerAction(saveJobDocumentAction, { success: "Your edits are saved." });
  const dirty = draft !== (value ?? "");

  if (!value) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{emptyText}</p>
        {pending ? (
          <Pending what={actionLabel === "Tailor my CV" ? "CV" : "letter"} />
        ) : (
          <Button disabled={disabled} onClick={onGenerate}>
            {field === "tailoredCv" ? <FileText /> : <Mail />} {actionLabel}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Placeholders text={draft} />
      {notes?.length ? (
        <ul className="list-disc space-y-0.5 ps-5 text-xs text-muted-foreground" dir="auto">
          {notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      ) : null}
      <Textarea
        aria-label={actionLabel}
        dir={textDirection(draft)}
        rows={18}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        className="max-h-[70vh] font-mono text-[13px] leading-relaxed"
        disabled={pending}
      />
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={draft} />
        <Button type="button" size="sm" variant="outline" onClick={() => downloadMarkdown(fileName, draft)}>
          <Download /> Download .md
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={!dirty || save.pending || pending} onClick={() => void save.run(jobId, field, draft)}>
          {save.pending ? <LoaderCircle className="animate-spin" /> : <Save />} Save edits
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={() => {
            if (dirty && !window.confirm("Write a new version? Your unsaved edits will be lost.")) return;
            onGenerate();
          }}
        >
          {pending ? <LoaderCircle className="animate-spin" /> : <RefreshCw />} Write again
        </Button>
      </div>
    </div>
  );
}

function InterviewDoc({
  prep,
  title,
  company,
  fileName,
  pending,
  disabled,
  onGenerate,
}: {
  prep: InterviewPrepRecord | null;
  title: string;
  company: string | null;
  fileName: string;
  pending: boolean;
  disabled: boolean;
  onGenerate: () => void;
}) {
  if (!prep) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          The 8 to 12 questions this employer is most likely to ask, each with a suggested answer built from your real stories (your career facts and CV), plus questions to ask them.
        </p>
        {pending ? (
          <Pending what="interview preparation" />
        ) : (
          <Button disabled={disabled} onClick={onGenerate}>
            <MessagesSquare /> Prepare interview
          </Button>
        )}
      </div>
    );
  }

  const markdown = interviewPrepToMarkdown(prep, { title, company });
  const dir = textDirection(prep.questions.map((q) => q.question).join(" "));

  return (
    <div className="space-y-4">
      <Placeholders text={prep.questions.map((q) => q.answer).join("\n")} />
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={markdown} label="Copy all" />
        <Button type="button" size="sm" variant="outline" onClick={() => downloadMarkdown(fileName, markdown)}>
          <Download /> Download .md
        </Button>
        <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={onGenerate}>
          {pending ? <LoaderCircle className="animate-spin" /> : <RefreshCw />} Prepare again
        </Button>
        {prep.generatedAt ? (
          <span className="text-xs text-muted-foreground">
            Written <DateTime value={prep.generatedAt} />
          </span>
        ) : null}
      </div>

      <ol className="space-y-3" dir={dir}>
        {prep.questions.map((q, i) => (
          <li key={i} className="space-y-2 rounded-lg border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{questionCategoryLabel(q.category)}</span>
              {q.basedOn ? <span className="text-xs text-muted-foreground">Based on: {q.basedOn}</span> : <span className="text-xs text-amber-700 dark:text-amber-400">No real story fits yet: fill in the placeholders</span>}
            </div>
            <p className="font-medium">
              {i + 1}. {q.question}
            </p>
            {q.why ? <p className="text-xs text-muted-foreground">Why they ask: {q.why}</p> : null}
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{q.answer}</p>
          </li>
        ))}
      </ol>

      {prep.questionsToAsk.length ? (
        <div className="space-y-2" dir={dir}>
          <h3 className="text-sm font-medium">Questions to ask them</h3>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {prep.questionsToAsk.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {prep.tips.length ? (
        <div className="space-y-2" dir={dir}>
          <h3 className="text-sm font-medium">Tips</h3>
          <ul className="list-disc space-y-1 ps-5 text-sm">
            {prep.tips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
