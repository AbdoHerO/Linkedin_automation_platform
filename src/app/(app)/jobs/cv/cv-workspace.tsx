"use client";

import { ArrowRight, BriefcaseBusiness, CircleAlert, CircleCheck, ClipboardPaste, Download, FileText, FileUp, GraduationCap, Info, LoaderCircle, Plus, RefreshCw, Save, ScanSearch, Sparkles, Target, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { CharCount, isRtlLanguage } from "@/components/app/form-controls";
import { HeroCard, IconBadge, Pill, type Tone } from "@/components/app/kit";
import { NONE, SimpleSelect } from "@/components/jobs/simple-select";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { formatCount } from "@/lib/format";
import { EXPERIENCE_LABELS, EXPERIENCE_LEVELS, WORK_MODE_LABELS, WORK_MODE_PREFERENCES, type ExperienceLevel, type WorkModePreference } from "@/lib/jobs/shared";
import { cn } from "@/lib/utils";
import type { CareerTargetsInput, CvAnalysis } from "@/services/career";

import { analyzeCvAction, saveTargetsAction } from "../actions";
import { CvPdfCard } from "./cv-pdf-card";
import { LEVEL_SHORT } from "./levels";

export interface CvView {
  fileName: string | null;
  chars: number;
  analyzedAt: string | null;
  analysis: CvAnalysis | null;
  targets: CareerTargetsInput;
  targetsSavedAt: string | null;
  /** A photo is saved for the PDF CV. */
  hasPhoto: boolean;
}

function formatBytes(n: number) {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`;
}

interface Limits {
  minChars: number;
  maxChars: number;
  pdfMaxBytes: number;
}

const brandTile = "flex size-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30";

export function CvWorkspace({ cv, aiConfigured, limits }: { cv: CvView; aiConfigured: boolean; limits: Limits }) {
  const hasCv = cv.chars > 0;
  const [replacing, setReplacing] = useState(false);
  const targets = <TargetsForm key={cv.targetsSavedAt ?? "new"} targets={cv.targets} suggestions={cv.analysis?.suggestedRoles ?? []} />;

  return (
    <div className="space-y-6">
      {hasCv && !replacing ? (
        <HeroCard>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div aria-hidden className={brandTile}>
              <FileText className="size-8" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-heading text-lg font-bold" dir="auto">
                {cv.fileName ?? "CV pasted as text"}
              </p>
              <p className="text-sm text-muted-foreground">
                {formatCount(cv.chars)} characters kept
                {cv.analyzedAt ? (
                  <>
                    {" "}
                    · read on <DateTime value={cv.analyzedAt} format="date" />
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setReplacing(true)}>
                <RefreshCw /> Replace my CV
              </Button>
              <Button variant="outline" asChild>
                <a href="/api/cv/pdf" download>
                  <Download /> PDF
                </a>
              </Button>
              <Button asChild>
                <Link href="/jobs">
                  Find jobs <ArrowRight className="rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>
        </HeroCard>
      ) : (
        <CvUploader aiConfigured={aiConfigured} limits={limits} replacing={hasCv} onDone={() => setReplacing(false)} onCancel={hasCv ? () => setReplacing(false) : undefined} />
      )}

      {cv.analysis ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_330px]">
          <div className="min-w-0 space-y-6">
            <AnalysisView analysis={cv.analysis} />
          </div>
          <aside className="min-w-0 space-y-6">
            <CvPdfCard hasPhoto={cv.hasPhoto} />
            {targets}
            <SideCards analysis={cv.analysis} />
          </aside>
        </div>
      ) : (
        targets
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Upload or paste
// ---------------------------------------------------------------------------------------------

type Source = "file" | "paste";

const PILL_TAB = "rounded-full px-4 data-active:bg-primary/10 data-active:text-primary data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-primary/20 dark:data-active:text-primary";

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
  const [dragging, setDragging] = useState(false);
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
    <HeroCard>
      <div className="flex gap-6">
        <div aria-hidden className="hidden size-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-card/70 shadow-card ring-1 ring-white lg:flex dark:bg-white/10 dark:ring-white/10">
          <div className={brandTile}>
            <FileUp className="size-8" />
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="font-heading text-lg font-bold">{replacing ? "Replace my CV" : "Add my CV"}</h2>
            <p className="text-sm text-muted-foreground">A PDF (up to {formatBytes(limits.pdfMaxBytes)}), a .txt file, or the text pasted.</p>
          </div>

          <Tabs value={source} onValueChange={(v) => setSource(v as Source)}>
            <TabsList className="rounded-full bg-card/90 p-1 shadow-xs group-data-horizontal/tabs:h-10 dark:bg-white/10">
              <TabsTrigger value="file" className={PILL_TAB}>
                <FileUp /> Upload a file
              </TabsTrigger>
              <TabsTrigger value="paste" className={PILL_TAB}>
                <ClipboardPaste /> Paste the text
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {source === "file" ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void onFile(dropped);
              }}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-2xl border-2 border-dashed bg-card/70 p-4 transition-colors dark:bg-white/5",
                dragging ? "border-primary bg-primary/5" : "border-primary/25",
              )}
            >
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
              <span className="text-sm text-muted-foreground">{fileNote ?? "or drop it here. LinkedIn's “More → Save to PDF” works too."}</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <Label htmlFor="cv-text">Your CV</Label>
                <CharCount value={text} max={limits.maxChars} />
              </div>
              <Textarea
                id="cv-text"
                dir="auto"
                rows={12}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste the whole CV: summary, every role with dates, education, skills, languages."
                className="max-h-[60vh] rounded-2xl border-white/80 bg-card shadow-card dark:border-white/10"
              />
              {fileNote ? <p className="px-1 text-xs text-muted-foreground">{fileNote}</p> : null}
            </div>
          )}

          {error ? (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <span className="min-w-0 flex-1 text-xs text-muted-foreground">
              {!aiConfigured
                ? "Reading a CV needs a Claude API key (Settings → API keys)."
                : analyze.pending
                  ? "Reading your CV. A PDF can take up to a minute."
                  : source === "paste" && !textReady
                    ? `Paste at least ${limits.minChars} characters.`
                    : "Only the text is kept, never the file. Your jobs and targets stay."}
            </span>
            {onCancel ? (
              <Button variant="ghost" disabled={analyze.pending} onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
            <Button size="lg" disabled={!ready || analyze.pending} onClick={submit}>
              {analyze.pending ? <LoaderCircle className="animate-spin" /> : <ScanSearch />} Analyze my CV
            </Button>
          </div>
        </div>
      </div>
    </HeroCard>
  );
}

// ---------------------------------------------------------------------------------------------
// What Claude read
// ---------------------------------------------------------------------------------------------

function CardHeading({ icon, tone, title, children }: { icon: LucideIcon; tone: Tone; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <IconBadge icon={icon} tone={tone} size="sm" />
      <h2 className="font-heading text-[1.05rem] font-bold">{title}</h2>
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-muted/60 p-3">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="font-heading text-xl font-extrabold tracking-tight">{value}</p>
    </div>
  );
}

function CheckList({ items, tone, dir }: { items: string[]; tone: "good" | "warn"; dir: "rtl" | "ltr" }) {
  const Icon = tone === "good" ? CircleCheck : CircleAlert;
  return (
    <ul className="space-y-2 text-sm" dir={dir}>
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5">
          <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "good" ? "text-emerald-500" : "text-amber-500")} aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function AnalysisView({ analysis }: { analysis: CvAnalysis }) {
  const dir = isRtlLanguage(analysis.language) ? "rtl" : "ltr";
  const facts: Array<[string, string | null]> = [
    ["Current title", analysis.currentTitle],
    ["Industries", analysis.industries.join(", ") || null],
    ["Languages", analysis.languages.map((l) => `${l.language}${l.level ? ` (${l.level})` : ""}`).join(", ") || null],
    ["Locations", analysis.locations.join(", ") || null],
  ];

  return (
    <>
      <Card>
        <CardContent className="space-y-5">
          <CardHeading icon={ScanSearch} tone="blue" title="What Claude read in your CV" />
          <p className="text-sm leading-relaxed" dir={dir}>
            {analysis.summary}
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Level" value={LEVEL_SHORT[analysis.seniority]} />
            <Stat label="Experience" value={analysis.yearsOfExperience !== null ? `${analysis.yearsOfExperience} yrs` : "–"} />
            <Stat label="Skills" value={analysis.skills.length} />
            <Stat label="Roles" value={analysis.roles.length} />
          </div>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-sm font-medium" dir="auto">
                  {value ?? <span className="font-normal text-muted-foreground">Not stated</span>}
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      {analysis.skills.length ? (
        <Card>
          <CardContent className="space-y-3">
            <CardHeading icon={Sparkles} tone="blue" title="Skills">
              <span className="ms-auto text-xs font-semibold text-muted-foreground tabular-nums">{analysis.skills.length}</span>
            </CardHeading>
            <div className="flex flex-wrap gap-1.5">
              {analysis.skills.map((skill) => (
                <Pill key={skill} tone="blue">
                  <span dir="auto">{skill}</span>
                </Pill>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {analysis.strengths.length || analysis.gaps.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="space-y-3">
              <CardHeading icon={CircleCheck} tone="green" title="Strengths" />
              {analysis.strengths.length ? <CheckList items={analysis.strengths} tone="good" dir={dir} /> : <p className="text-sm text-muted-foreground">None stated.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3">
              <CardHeading icon={CircleAlert} tone="amber" title="Gaps to work on" />
              {analysis.gaps.length ? <CheckList items={analysis.gaps} tone="warn" dir={dir} /> : <p className="text-sm text-muted-foreground">No gap found.</p>}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {analysis.roles.length ? (
        <Card>
          <CardContent className="space-y-4">
            <CardHeading icon={BriefcaseBusiness} tone="violet" title="Experience">
              <span className="ms-auto text-xs font-semibold text-muted-foreground tabular-nums">{analysis.roles.length} roles</span>
            </CardHeading>
            <ol className="relative space-y-4 border-s-2 border-dashed border-border ps-5">
              {analysis.roles.map((role, i) => (
                <li key={i} className="relative" dir="auto">
                  <span className="absolute top-1.5 -start-[27px] size-3 rounded-full bg-primary ring-4 ring-card" aria-hidden />
                  <p className="text-sm font-semibold">
                    {role.title}
                    {role.company ? <span className="font-normal text-muted-foreground"> · {role.company}</span> : null}
                  </p>
                  {role.start || role.end ? (
                    <p className="text-xs text-muted-foreground">
                      {role.start ?? "?"} – {role.end ?? "?"}
                    </p>
                  ) : null}
                  {role.highlights.length ? (
                    <ul className="mt-1 list-disc space-y-0.5 ps-5 text-sm">
                      {role.highlights.map((h, j) => (
                        <li key={j}>{h}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}

function SideCards({ analysis }: { analysis: CvAnalysis }) {
  return (
    <>
      {analysis.suggestedRoles.length ? (
        <Card>
          <CardContent className="space-y-3">
            <CardHeading icon={Target} tone="green" title="Roles you are competitive for" />
            <div className="flex flex-wrap gap-1.5">
              {analysis.suggestedRoles.map((role) => (
                <Pill key={role} tone="green">
                  <span dir="auto">{role}</span>
                </Pill>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}
      {analysis.education.length ? (
        <Card>
          <CardContent className="space-y-3">
            <CardHeading icon={GraduationCap} tone="violet" title="Education" />
            <ul className="space-y-2 text-sm" dir="auto">
              {analysis.education.map((e, i) => (
                <li key={i}>
                  <span className="font-medium">{e.degree}</span>
                  {e.school || e.year ? <span className="block text-xs text-muted-foreground">{[e.school, e.year].filter(Boolean).join(" · ")}</span> : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      {analysis.notes.length ? (
        <Card>
          <CardContent className="space-y-3">
            <CardHeading icon={Info} tone="slate" title="Notes" />
            <ul className="list-disc space-y-1 ps-5 text-sm" dir={isRtlLanguage(analysis.language) ? "rtl" : "ltr"}>
              {analysis.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </>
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

/** What the owner wants: prefills job searches and is part of every match score. Stacks in the side column. */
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
    <Card className="@container">
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <CardHeading icon={Target} tone="blue" title="What you are looking for" />
          <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="target-roles">Target roles (one per line)</Label>
              <Textarea id="target-roles" dir="auto" rows={4} value={roles} onChange={(e) => setRoles(e.target.value)} placeholder={"Data analyst\nBusiness intelligence analyst"} />
              {missing.length ? (
                <div className="flex flex-wrap items-center gap-1">
                  {missing.slice(0, 6).map((role) => (
                    <button
                      key={role}
                      type="button"
                      className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/15 dark:bg-primary/20"
                      onClick={() => setRoles((prev) => [...lines(prev), role].join("\n"))}
                    >
                      <Plus className="size-3" aria-hidden /> {role}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target-locations">Target locations (one per line)</Label>
              <Textarea id="target-locations" dir="auto" rows={4} value={locations} onChange={(e) => setLocations(e.target.value)} placeholder={"Casablanca, Morocco\nParis, France"} />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 @xl:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="target-mode">Work mode</Label>
              <SimpleSelect id="target-mode" value={workMode} onValueChange={(v) => setWorkMode(v as WorkModePreference)} options={WORK_MODES} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target-salary">Minimum salary per year</Label>
              <div className="flex gap-2">
                <Input id="target-salary" inputMode="numeric" value={salary} placeholder="Not set" onChange={(e) => setSalary(e.target.value.replace(/[^\d\s,]/g, ""))} />
                <Input aria-label="Currency" className="w-20 uppercase" value={currency} maxLength={3} placeholder="MAD" onChange={(e) => setCurrency(e.target.value.replace(/[^a-z]/gi, ""))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="target-level">Experience level</Label>
              <SimpleSelect id="target-level" value={level} onValueChange={setLevel} options={LEVELS} />
            </div>
          </div>
          <Button type="submit" disabled={save.pending}>
            {save.pending ? <LoaderCircle className="animate-spin" /> : <Save />} Save targets
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
