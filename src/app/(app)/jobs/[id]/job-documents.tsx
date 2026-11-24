"use client";

import { Download, FileText, LoaderCircle, Mail, MessagesSquare, RefreshCw, Save, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { LanguageSelect } from "@/components/app/form-controls";
import { IconBadge, Pill } from "@/components/app/kit";
import { downloadMarkdown } from "@/components/jobs/download";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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

const TAB =
  "flex-none rounded-none px-0.5 text-sm font-semibold after:bg-primary group-data-horizontal/tabs:after:bottom-0 data-active:text-primary dark:data-active:text-primary";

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
    <Card className="gap-0 py-0">
      <Tabs value={tab} onValueChange={(v) => setTab(v as DocTab)} className="gap-0">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b px-5 pt-3">
          <IconBadge icon={FileText} tone="violet" size="sm" className="mb-2" />
          <TabsList variant="line" className="gap-5 p-0 group-data-horizontal/tabs:h-11" aria-label="Application documents">
            <TabsTrigger value="cv" className={TAB}>
              Tailored CV
            </TabsTrigger>
            <TabsTrigger value="letter" className={TAB}>
              Cover letter
            </TabsTrigger>
            <TabsTrigger value="interview" className={TAB}>
              Interview prep
            </TabsTrigger>
          </TabsList>
          <div className="ms-auto mb-2 w-40">
            <LanguageSelect value={language} onValueChange={setLanguage} />
          </div>
        </div>

        <div className="p-5">
          {blocked ? (
            <p className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <TriangleAlert className="size-4 shrink-0" aria-hidden />
              {blocked === "cv" ? (
                <>
                  These documents use only the facts in your CV.{" "}
                  <Link href="/jobs/cv" className="font-semibold underline">
                    Add my CV
                  </Link>
                </>
              ) : (
                "Writing documents needs a Claude API key (Settings → API keys)."
              )}
            </p>
          ) : null}

          <TabsContent value="cv">
            <MarkdownDoc
              jobId={job.id}
              field="tailoredCv"
              value={job.tailoredCv}
              fileName={`${baseName}-cv.md`}
              emptyText="Your CV reordered for this job, in the language you choose above: what the ad asks for comes first, nothing is added that your CV does not show. Download it as a PDF in a standard CV layout."
              actionLabel="Tailor my CV"
              notes={notes.cv}
              pending={cv.pending}
              disabled={Boolean(blocked) || generating}
              onGenerate={() => void cv.run(job.id, language)}
            />
          </TabsContent>
          <TabsContent value="letter">
            <MarkdownDoc
              jobId={job.id}
              field="coverLetter"
              value={job.coverLetter}
              fileName={`${baseName}-cover-letter.md`}
              emptyText="A short letter (250-380 words) that backs the two or three requirements that matter most with evidence from your CV."
              actionLabel="Write cover letter"
              notes={notes.letter}
              pending={letter.pending}
              disabled={Boolean(blocked) || generating}
              onGenerate={() => void letter.run(job.id, language)}
            />
          </TabsContent>
          <TabsContent value="interview">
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
        </div>
      </Tabs>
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

function EmptyDoc({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border-2 border-dashed border-border/80 p-5">
      <p className="text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

function Placeholders({ text }: { text: string }) {
  const found = findPlaceholders(text);
  if (!found.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
      <TriangleAlert className="size-4 shrink-0" aria-hidden />
      <span className="me-1 font-semibold">Fill in before sending:</span>
      {found.map((p) => (
        <code key={p} className="rounded-md bg-white/70 px-1.5 py-0.5 text-xs dark:bg-white/10" dir="auto">
          {p}
        </code>
      ))}
    </div>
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
      <EmptyDoc text={emptyText}>
        {pending ? (
          <Pending what={field === "tailoredCv" ? "CV" : "letter"} />
        ) : (
          <Button disabled={disabled} onClick={onGenerate}>
            {field === "tailoredCv" ? <FileText /> : <Mail />} {actionLabel}
          </Button>
        )}
      </EmptyDoc>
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
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_10.5rem]">
        <Textarea
          aria-label={actionLabel}
          dir={textDirection(draft)}
          rows={16}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="max-h-[70vh] rounded-2xl text-[13px] leading-relaxed"
          disabled={pending}
        />
        <div className="flex flex-wrap content-start gap-2 lg:flex-col lg:items-stretch">
          <CopyButton text={draft} size="default" />
          {field === "tailoredCv" ? (
            <Button asChild title={dirty ? "Save your edits first: the PDF uses the saved version." : "Your CV for this job, in the standard CV layout"}>
              <a href={`/api/jobs/${jobId}/cv-pdf`} download aria-disabled={dirty} onClick={(e) => dirty && e.preventDefault()} className={dirty ? "pointer-events-auto opacity-60" : undefined}>
                <Download /> Download PDF
              </a>
            </Button>
          ) : null}
          <Button type="button" variant={field === "tailoredCv" ? "outline" : "default"} onClick={() => downloadMarkdown(fileName, draft)}>
            <Download /> Download .md
          </Button>
          <Button type="button" variant="outline" disabled={!dirty || save.pending || pending} onClick={() => void save.run(jobId, field, draft)}>
            {save.pending ? <LoaderCircle className="animate-spin" /> : <Save />} Save edits
          </Button>
          <Button
            type="button"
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
      <EmptyDoc text="The 8 to 12 questions this employer is most likely to ask, each with an answer built from your real stories, plus questions to ask them.">
        {pending ? (
          <Pending what="interview preparation" />
        ) : (
          <Button disabled={disabled} onClick={onGenerate}>
            <MessagesSquare /> Prepare interview
          </Button>
        )}
      </EmptyDoc>
    );
  }

  const markdown = interviewPrepToMarkdown(prep, { title, company });
  const dir = textDirection(prep.questions.map((q) => q.question).join(" "));

  return (
    <div className="space-y-4">
      <Placeholders text={prep.questions.map((q) => q.answer).join("\n")} />
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={markdown} label="Copy all" />
        <Button type="button" size="sm" onClick={() => downloadMarkdown(fileName, markdown)}>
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
          <li key={i} className="space-y-2 rounded-2xl bg-muted/50 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="violet">{questionCategoryLabel(q.category)}</Pill>
              {q.basedOn ? (
                <span className="text-xs text-muted-foreground">Based on: {q.basedOn}</span>
              ) : (
                <span className="text-xs text-amber-700 dark:text-amber-400">No real story fits yet: fill in the placeholders</span>
              )}
            </div>
            <p className="font-semibold">
              {i + 1}. {q.question}
            </p>
            {q.why ? <p className="text-xs text-muted-foreground">Why they ask: {q.why}</p> : null}
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{q.answer}</p>
          </li>
        ))}
      </ol>

      {prep.questionsToAsk.length || prep.tips.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2" dir={dir}>
          {prep.questionsToAsk.length ? (
            <div className="space-y-2 rounded-2xl border p-4">
              <h3 className="text-sm font-bold">Questions to ask them</h3>
              <ul className="list-disc space-y-1 ps-5 text-sm">
                {prep.questionsToAsk.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {prep.tips.length ? (
            <div className="space-y-2 rounded-2xl border p-4">
              <h3 className="text-sm font-bold">Tips</h3>
              <ul className="list-disc space-y-1 ps-5 text-sm">
                {prep.tips.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
