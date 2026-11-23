"use client";

import { Info, LoaderCircle, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { NONE, SimpleSelect } from "@/components/jobs/simple-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";
import {
  COUNTRY_OPTIONS,
  DATE_POSTED,
  DATE_POSTED_LABELS,
  EMPLOYMENT_TYPES,
  EMPLOYMENT_TYPE_LABELS,
  EXPERIENCE_LABELS,
  EXPERIENCE_LEVELS,
  WORK_MODE_LABELS,
  WORK_MODE_PREFERENCES,
  guessCountry,
  type DatePosted,
  type EmploymentType,
  type ExperienceLevel,
  type StageFilter,
  type WorkModePreference,
} from "@/lib/jobs/shared";

import { findJobsAction } from "./actions";

export interface SearchDefaults {
  query: string;
  roleSuggestions: string[];
  location: string;
  locationSuggestions: string[];
  country: string | null;
  workMode: WorkModePreference;
  minSalary: number | null;
  salaryCurrency: string | null;
  experienceLevel: ExperienceLevel | null;
}

const COUNTRIES = [...COUNTRY_OPTIONS].sort((a, b) => a.label.localeCompare(b.label)).map((c) => ({ value: c.code, label: c.label }));
const WORK_MODES = WORK_MODE_PREFERENCES.map((m) => ({ value: m, label: m === "ANY" ? "Any work mode" : WORK_MODE_LABELS[m] }));
const LEVELS = [{ value: NONE, label: "Any level" }, ...EXPERIENCE_LEVELS.map((l) => ({ value: l, label: EXPERIENCE_LABELS[l] }))];
const DATES = DATE_POSTED.map((d) => ({ value: d, label: DATE_POSTED_LABELS[d] }));
const TYPES = [{ value: NONE, label: "Any contract" }, ...EMPLOYMENT_TYPES.map((t) => ({ value: t, label: EMPLOYMENT_TYPE_LABELS[t] }))];

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "Find jobs": one JSearch page (up to 10 jobs) with the owner's filters; new jobs are scored right away. */
export function FindJobsPanel({
  defaults,
  hasCv,
  aiConfigured,
  stage,
  addJob,
}: {
  defaults: SearchDefaults;
  hasCv: boolean;
  aiConfigured: boolean;
  stage: StageFilter;
  addJob: React.ReactNode;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(defaults.query);
  const [location, setLocation] = useState(defaults.location);
  const [country, setCountry] = useState(defaults.country ?? "us");
  const [countryTouched, setCountryTouched] = useState(Boolean(defaults.country));
  const [workMode, setWorkMode] = useState<WorkModePreference>(defaults.workMode);
  const [experience, setExperience] = useState<string>(defaults.experienceLevel ?? NONE);
  const [datePosted, setDatePosted] = useState<DatePosted>("week");
  const [employment, setEmployment] = useState<string>(NONE);
  const [minSalary, setMinSalary] = useState(defaults.minSalary ? String(defaults.minSalary) : "");
  const [currency, setCurrency] = useState(defaults.salaryCurrency ?? "");
  const [note, setNote] = useState<string | null>(null);

  const find = useServerAction(findJobsAction, {
    success: (r) => {
      if (r.received === 0) return null;
      const parts = [`${plural(r.added, "new job")}`, `${r.updated} already in your list`];
      if (r.scored) parts.push(`${r.scored} scored`);
      return `Search done: ${parts.join(", ")}.`;
    },
    onSuccess: (r) => {
      const notes: string[] = [];
      if (r.received === 0) notes.push("JSearch found no job for this search. Try a broader title, another city, or an older date range.");
      else if (r.kept < r.received) notes.push(`${plural(r.received - r.kept, "job")} hidden because the stated salary is below your minimum, or the job is remote while you asked for on-site.`);
      if (r.scoringNote) notes.push(r.scoringNote);
      setNote(notes.length ? notes.join(" ") : null);
      if (r.added > 0 && stage !== "ALL" && stage !== "NEW") router.push("/jobs");
    },
    onError: () => setNote(null),
  });

  const onLocation = (value: string) => {
    setLocation(value);
    if (!countryTouched) {
      const guess = guessCountry(value);
      if (guess) setCountry(guess);
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setNote(null);
    const salary = Number(minSalary.replace(/[\s,]/g, ""));
    void find.run({
      query,
      location: location.trim() || null,
      country,
      workMode,
      minSalary: Number.isFinite(salary) && salary > 0 ? Math.round(salary) : null,
      salaryCurrency: currency.trim().toUpperCase() || null,
      experienceLevel: experience === NONE ? null : (experience as ExperienceLevel),
      employmentType: employment === NONE ? null : (employment as EmploymentType),
      datePosted,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Search className="size-5 text-[#0A66C2]" /> Find jobs
        </CardTitle>
        <CardDescription>
          Searches live job postings (Google for Jobs, through JSearch): up to 10 jobs per search. {hasCv && aiConfigured ? "New jobs get a match score against your CV." : null}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[2fr_2fr_1.3fr]">
            <Field>
              <FieldLabel htmlFor="job-query">Job title or keywords</FieldLabel>
              <Input id="job-query" value={query} maxLength={200} placeholder="e.g. Data analyst" onChange={(e) => setQuery(e.target.value)} />
              {defaults.roleSuggestions.length ? (
                <div className="flex flex-wrap gap-1">
                  {defaults.roleSuggestions.map((role) => (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setQuery(role)}
                      className={`rounded-full border px-2 py-0.5 text-xs ${role === query ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-muted"}`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="job-location">City or region</FieldLabel>
              <Input id="job-location" value={location} maxLength={200} placeholder="e.g. Casablanca" onChange={(e) => onLocation(e.target.value)} />
              {defaults.locationSuggestions.length > 1 ? (
                <div className="flex flex-wrap gap-1">
                  {defaults.locationSuggestions.map((place) => (
                    <button
                      key={place}
                      type="button"
                      onClick={() => onLocation(place)}
                      className={`rounded-full border px-2 py-0.5 text-xs ${place === location ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-muted"}`}
                    >
                      {place}
                    </button>
                  ))}
                </div>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="job-country">Country</FieldLabel>
              <SimpleSelect
                id="job-country"
                value={country}
                onValueChange={(v) => {
                  setCountry(v);
                  setCountryTouched(true);
                }}
                options={COUNTRIES}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field>
              <FieldLabel htmlFor="job-mode">Work mode</FieldLabel>
              <SimpleSelect id="job-mode" value={workMode} onValueChange={(v) => setWorkMode(v as WorkModePreference)} options={WORK_MODES} />
            </Field>
            <Field>
              <FieldLabel htmlFor="job-level">Experience</FieldLabel>
              <SimpleSelect id="job-level" value={experience} onValueChange={setExperience} options={LEVELS} />
            </Field>
            <Field>
              <FieldLabel htmlFor="job-date">Posted</FieldLabel>
              <SimpleSelect id="job-date" value={datePosted} onValueChange={(v) => setDatePosted(v as DatePosted)} options={DATES} />
            </Field>
            <Field>
              <FieldLabel htmlFor="job-type">Contract</FieldLabel>
              <SimpleSelect id="job-type" value={employment} onValueChange={setEmployment} options={TYPES} />
            </Field>
            <Field>
              <FieldLabel htmlFor="job-salary">Minimum salary per year</FieldLabel>
              <div className="flex gap-2">
                <Input id="job-salary" inputMode="numeric" value={minSalary} placeholder="Any" onChange={(e) => setMinSalary(e.target.value.replace(/[^\d\s,]/g, ""))} />
                <Input aria-label="Currency" className="w-20 uppercase" value={currency} maxLength={3} placeholder="EUR" onChange={(e) => setCurrency(e.target.value.replace(/[^a-z]/gi, ""))} />
              </div>
            </Field>
          </div>
          <FieldDescription>
            Minimum salary: jobs that state a lower salary are hidden; jobs that state none are kept (most ads do not). &quot;Hybrid&quot; is added to the search words; &quot;On-site&quot;
            hides remote jobs.
          </FieldDescription>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={find.pending || query.trim().length < 2}>
              {find.pending ? <LoaderCircle className="animate-spin" /> : <Search />} Find jobs
            </Button>
            {addJob}
            <span className="text-xs text-muted-foreground">{find.pending ? "Searching, then scoring new jobs. This can take up to a minute." : "Each search uses one JSearch request."}</span>
          </div>
        </form>

        {note ? (
          <Alert className="mt-4">
            <Info />
            <AlertDescription>{note}</AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
