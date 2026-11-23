"use client";

import { ArrowRight, ClipboardPaste, FileText, FileUp, LoaderCircle, Plus, RefreshCw, Save, ScanSearch, Target } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { CharCount, isRtlLanguage } from "@/components/app/form-controls";
import { NONE, SimpleSelect } from "@/components/jobs/simple-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { formatCount } from "@/lib/format";
import { EXPERIENCE_LABELS, EXPERIENCE_LEVELS, WORK_MODE_LABELS, WORK_MODE_PREFERENCES, type ExperienceLevel, type WorkModePreference } from "@/lib/jobs/shared";
import type { CareerTargetsInput, CvAnalysis } from "@/services/career";

import { analyzeCvAction, saveTargetsAction } from "../actions";

export interface CvView {
  fileName: string | null;
  chars: number;
  analyzedAt: string | null;
  analysis: CvAnalysis | null;
  targets: CareerTargetsInput;
  targetsSavedAt: string | null;
}

function formatBytes(n: number) {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
}

interface Limits {
  minChars: number;
  maxChars: number;
  pdfMaxBytes: number;
}

export function CvWorkspace({ cv, aiConfigured, limits }: { cv: CvView; aiConfigured: boolean; limits: Limits }) {
  const hasCv = cv.chars > 0;
  const [replacing, setReplacing] = useState(false);

  return (
    <div className="space-y-6">
      {hasCv && !replacing ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
          <FileText className="size-5 text-muted-foreground" />
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-medium">{cv.fileName ?? "CV pasted as text"}</span>
            <span className="text-muted-foreground">
              {" "}
              · {formatCount(cv.chars)} characters kept
              {cv.analyzedAt ? (
                <>
                  {" "}
                  · read on <DateTime value={cv.analyzedAt} format="date" />
                </>
              ) : null}
            </span>
          </p>
          <Button variant="outline" size="sm" onClick={() => setReplacing(true)}>
            <RefreshCw /> Replace my CV
          </Button>
          <Button asChild size="sm">
            <Link href="/jobs">
              Find jobs <ArrowRight />
            </Link>
          </Button>
        </div>
      ) : (
        <CvUploader aiConfigured={aiConfigured} limits={limits} replacing={hasCv} onDone={() => setReplacing(false)} onCancel={hasCv ? () => setReplacing(false) : undefined} />
      )}

      {cv.analysis ? <AnalysisView analysis={cv.analysis} /> : null}

      <TargetsForm key={cv.targetsSavedAt ?? "new"} targets={cv.targets} suggestions={cv.analysis?.suggestedRoles ?? []} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Upload or paste
// ---------------------------------------------------------------------------------------------

type Source = "file" | "paste";

function CvUploader({
  aiConfigured,
  limits,
  replacing,
  onDone,
  onCancel,
}: {
  aiConfigured: boolean;
  limits: Limits;
  replacing: boolean;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [source, setSource] = useState<Source>("file");
  const [pdf, setPdf] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const analyze = useServerAction(analyzeCvAction, {
    success: (r) => `CV read: ${r.skills} skills found, level ${EXPERIENCE_LABELS[r.seniority].toLowerCase()}.${r.prefilledTargets ? " Your targets were prefilled below: check them." : ""}`,
    onSuccess: () => {
      setPdf(null);
      setText("");
      setFileNote(null);
      setError(null);
      onDone();
    },
    onError: setError,
  });

  const onFile = async (file: File) => {
    setError(null);
    setPdf(null);
    setFileNote(null);
    const name = file.name;
    if (/\.pdf$/i.test(name) || file.type === "application/pdf") {
      if (file.size > limits.pdfMaxBytes) {
        setError(`This PDF is ${formatBytes(file.size)}. PDFs up to ${formatBytes(limits.pdfMaxBytes)} can be read: export a lighter PDF, or paste the text.`);
        return;
      }
      setPdf(file);
      setFileNote(`${name} (PDF, ${formatBytes(file.size)}): Claude reads it directly.`);
      return;
    }
    if (/\.(txt|md)$/i.test(name) || file.type.startsWith("text/")) {
      const content = await file.text();
      setText(content);
      setSource("paste");
      setFileNote(`${name} loaded: check the text below.`);
      return;
    }
    setError("Use a PDF or a .txt file. For a Word document, save it as PDF first, or paste the text.");
  };

  const textReady = text.trim().length >= limits.minChars && text.length <= limits.maxChars;
  const ready = aiConfigured && (source === "file" ? Boolean(pdf) : textReady);

  const submit = () => {
    setError(null);
    const form = new FormData();
    if (source === "file" && pdf) form.set("file", pdf);
    else form.set("text", text);
    void analyze.run(form);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileUp className="size-5 text-[#0A66C2]" /> {replacing ? "Replace my CV" : "Add my CV"}
        </CardTitle>
        <CardDescription>
          A PDF (up to {formatBytes(limits.pdfMaxBytes)}), a .txt file, or the text pasted. Tip: LinkedIn&apos;s &quot;More → Save to PDF&quot; on your profile works too.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={source} onValueChange={(v) => setSource(v as Source)}>
          <TabsList>
            <TabsTrigger value="file">
              <FileUp /> Upload a file
            </TabsTrigger>
            <TabsTrigger value="paste">
              <ClipboardPaste /> Paste the text
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {source === "file" ? (
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={input}
              type="file"
              className="sr-only"
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              aria-label="CV file"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) void onFile(picked);
                e.target.value = "";
              }}
            />
            <Button type="button" variant="outline" onClick={() => input.current?.click()}>
              <FileUp /> Choose a file
            </Button>
            <span className="text-sm text-muted-foreground">{fileNote ?? "No file chosen."}</span>
          </div>
        ) : (
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="cv-text">Your CV</FieldLabel>
              <CharCount value={text} max={limits.maxChars} />
            </div>
            <Textarea id="cv-text" dir="auto" rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the whole CV: summary, every role with dates, education, skills, languages." className="max-h-[60vh]" />
            {fileNote ? <FieldDescription>{fileNote}</FieldDescription> : null}
          </Field>
        )}

        {error ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!ready || analyze.pending} onClick={submit}>
            {analyze.pending ? <LoaderCircle className="animate-spin" /> : <ScanSearch />} Analyze my CV
          </Button>
          {onCancel ? (
            <Button variant="ghost" disabled={analyze.pending} onClick={onCancel}>
              Cancel
            </Button>
          ) : null}
          <span className="text-xs text-muted-foreground">
            {!aiConfigured
              ? "Reading a CV needs ANTHROPIC_API_KEY."
              : analyze.pending
                ? "Reading your CV. A PDF can take up to a minute."
                : source === "paste" && !textReady
                  ? `Paste at least ${limits.minChars} characters.`
                  : "Your previous CV and its reading are replaced; your jobs and targets are kept."}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// What Claude read
// ---------------------------------------------------------------------------------------------

function ListBlock({ title, items, tone, dir }: { title: string; items: string[]; tone?: "good" | "warn"; dir: "rtl" | "ltr" }) {
  if (!items.length) return null;
  const marker = tone === "good" ? "bg-emerald-500" : tone === "warn" ? "bg-amber-500" : "bg-muted-foreground";
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="space-y-1.5 text-sm" dir={dir}>
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className={`mt-2 size-1.5 shrink-0 rounded-full ${marker}`} aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chips({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span key={item} className="rounded-full border px-2.5 py-0.5 text-xs" dir="auto">
          {item}
        </span>
      ))}
    </div>
  );
}

function AnalysisView({ analysis }: { analysis: CvAnalysis }) {
  const dir = isRtlLanguage(analysis.language) ? "rtl" : "ltr";
  const facts: Array<[string, string | null]> = [
    ["Current title", analysis.currentTitle],
    ["Level", EXPERIENCE_LABELS[analysis.seniority]],
    ["Experience", analysis.yearsOfExperience !== null ? `About ${analysis.yearsOfExperience} years` : "Not clear from the dates"],
    ["Industries", analysis.industries.join(", ") || null],
    ["Languages", analysis.languages.map((l) => `${l.language}${l.level ? ` (${l.level})` : ""}`).join(", ") || null],
    ["Locations", analysis.locations.join(", ") || null],
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>What Claude read in your CV</CardTitle>
        <CardDescription>Only what your CV says. If something is wrong or missing, fix it in the CV and analyze it again.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm leading-relaxed" dir={dir}>
          {analysis.summary}
        </p>

        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm" dir="auto">
                {value ?? <span className="text-muted-foreground">Not stated</span>}
              </dd>
            </div>
          ))}
        </dl>

        {analysis.skills.length ? (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Skills ({analysis.skills.length})</h3>
            <Chips items={analysis.skills} />
          </div>
        ) : null}

        <div className="grid gap-6 md:grid-cols-2">
          <ListBlock title="Strengths an employer will notice" items={analysis.strengths} tone="good" dir={dir} />
          <ListBlock title="Gaps to work on" items={analysis.gaps} tone="warn" dir={dir} />
        </div>

        {analysis.roles.length ? (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Experience ({analysis.roles.length} roles)</h3>
            <ol className="space-y-3">
              {analysis.roles.map((role, i) => (
                <li key={i} className="rounded-lg border p-3 text-sm" dir="auto">
                  <p className="font-medium">
                    {role.title}
                    {role.company ? <span className="font-normal text-muted-foreground"> · {role.company}</span> : null}
                  </p>
                  {role.start || role.end ? (
                    <p className="text-xs text-muted-foreground">
                      {role.start ?? "?"} – {role.end ?? "?"}
                    </p>
                  ) : null}
                  {role.highlights.length ? (
                    <ul className="mt-1 list-disc space-y-0.5 ps-5">
                      {role.highlights.map((h, j) => (
                        <li key={j}>{h}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ol>
          </div>
        ) : null}

        {analysis.education.length ? (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Education</h3>
            <ul className="space-y-1 text-sm" dir="auto">
              {analysis.education.map((e, i) => (
                <li key={i}>
                  {e.degree}
                  {e.school ? <span className="text-muted-foreground"> · {e.school}</span> : null}
                  {e.year ? <span className="text-muted-foreground"> · {e.year}</span> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {analysis.suggestedRoles.length ? (
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Roles this CV is competitive for today</h3>
            <Chips items={analysis.suggestedRoles} />
          </div>
        ) : null}

        <ListBlock title="Notes" items={analysis.notes} dir={dir} />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------------------------

const WORK_MODES = WORK_MODE_PREFERENCES.map((m) => ({ value: m, label: WORK_MODE_LABELS[m] }));
const LEVELS = [{ value: NONE, label: "Not set" }, ...EXPERIENCE_LEVELS.map((l) => ({ value: l, label: EXPERIENCE_LABELS[l] }))];

const lines = (value: string) =>
  value
    .split(/\n/)
    .map((s) => s.trim())
    .filter(Boolean);

function TargetsForm({ targets, suggestions }: { targets: CareerTargetsInput; suggestions: string[] }) {
  const [roles, setRoles] = useState(targets.targetRoles.join("\n"));
  const [locations, setLocations] = useState(targets.targetLocations.join("\n"));
  const [workMode, setWorkMode] = useState<WorkModePreference>(targets.workModePreference);
  const [salary, setSalary] = useState(targets.salaryMin ? String(targets.salaryMin) : "");
  const [currency, setCurrency] = useState(targets.salaryCurrency ?? "");
  const [level, setLevel] = useState<string>(targets.experienceLevel ?? NONE);
  const save = useServerAction(saveTargetsAction, { success: "Targets saved. They are used for job search and match scores." });

  const roleList = lines(roles);
  const missing = suggestions.filter((s) => !roleList.some((r) => r.toLowerCase() === s.toLowerCase()));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(salary.replace(/[\s,]/g, ""));
    void save.run({
      targetRoles: roleList,
      targetLocations: lines(locations),
      workModePreference: workMode,
      salaryMin: Number.isFinite(amount) && amount > 0 ? Math.round(amount) : null,
      salaryCurrency: currency.trim().toUpperCase() || null,
      experienceLevel: level === NONE ? null : (level as ExperienceLevel),
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Target className="size-5 text-[#0A66C2]" /> What you are looking for
        </CardTitle>
        <CardDescription>Used to prefill job searches and to score each job against what you want, not only what you can do.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="target-roles">Target roles (one per line)</FieldLabel>
              <Textarea id="target-roles" dir="auto" rows={4} value={roles} onChange={(e) => setRoles(e.target.value)} placeholder={"Data analyst\nBusiness intelligence analyst"} />
              {missing.length ? (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-xs text-muted-foreground">Suggested:</span>
                  {missing.slice(0, 6).map((role) => (
                    <button
                      key={role}
                      type="button"
                      className="inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted"
                      onClick={() => setRoles((prev) => [...lines(prev), role].join("\n"))}
                    >
                      <Plus className="size-3" /> {role}
                    </button>
                  ))}
                </div>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="target-locations">Target locations (one per line)</FieldLabel>
              <Textarea id="target-locations" dir="auto" rows={4} value={locations} onChange={(e) => setLocations(e.target.value)} placeholder={"Casablanca, Morocco\nParis, France"} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="target-mode">Work mode</FieldLabel>
              <SimpleSelect id="target-mode" value={workMode} onValueChange={(v) => setWorkMode(v as WorkModePreference)} options={WORK_MODES} />
            </Field>
            <Field>
              <FieldLabel htmlFor="target-salary">Minimum salary per year</FieldLabel>
              <div className="flex gap-2">
                <Input id="target-salary" inputMode="numeric" value={salary} placeholder="Not set" onChange={(e) => setSalary(e.target.value.replace(/[^\d\s,]/g, ""))} />
                <Input aria-label="Currency" className="w-20 uppercase" value={currency} maxLength={3} placeholder="MAD" onChange={(e) => setCurrency(e.target.value.replace(/[^a-z]/gi, ""))} />
              </div>
            </Field>
            <Field>
              <FieldLabel htmlFor="target-level">Experience level</FieldLabel>
              <SimpleSelect id="target-level" value={level} onValueChange={setLevel} options={LEVELS} />
            </Field>
          </div>
          <Button type="submit" variant="outline" disabled={save.pending}>
            {save.pending ? <LoaderCircle className="animate-spin" /> : <Save />} Save targets
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
