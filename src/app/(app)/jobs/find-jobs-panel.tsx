"use client";

import { Info, LoaderCircle, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { JobBoardsRow } from "@/components/jobs/job-boards";
import { NONE, SimpleSelect } from "@/components/jobs/simple-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
import { cn } from "@/lib/utils";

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
const DEFAULT_DATE: DatePosted = "week";

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * The search bar: keywords and place up front, the other filters in a popover. "Find jobs" runs one JSearch page
 * (up to 10 jobs) with these filters; new jobs are scored right away.
 */
export function FindJobsPanel({ defaults, stage, addJob }: { defaults: SearchDefaults; stage: StageFilter; addJob: React.ReactNode }) {
  const router = useRouter();
  const [query, setQuery] = useState(defaults.query);
  const [location, setLocation] = useState(defaults.location);
  const [country, setCountry] = useState(defaults.country ?? "us");
  const [countryTouched, setCountryTouched] = useState(Boolean(defaults.country));
  const [workMode, setWorkMode] = useState<WorkModePreference>(defaults.workMode);
  const [experience, setExperience] = useState<string>(defaults.experienceLevel ?? NONE);
  const [datePosted, setDatePosted] = useState<DatePosted>(DEFAULT_DATE);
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

  const active = [workMode !== "ANY", experience !== NONE, datePosted !== DEFAULT_DATE, employment !== NONE, Boolean(minSalary.trim())].filter(Boolean).length;
  const chip = "flex h-10 items-center gap-2 rounded-full border border-input bg-card px-3.5 text-sm shadow-xs transition-colors dark:bg-input/30";

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <form onSubmit={submit} className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 rounded-[1.375rem] bg-card p-1.5 shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]">
            <label htmlFor="job-query" className="flex min-w-0 flex-[2_1_15rem] items-center gap-2 rounded-full ps-1.5 focus-within:ring-3 focus-within:ring-ring/50">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground" aria-hidden>
                <Search className="size-4" />
              </span>
              <input
                id="job-query"
                value={query}
                maxLength={200}
                list={defaults.roleSuggestions.length ? "job-role-suggestions" : undefined}
                aria-label="Job title or keywords"
                placeholder="Search jobs: title or keywords"
                onChange={(e) => setQuery(e.target.value)}
                className="h-10 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </label>
            {defaults.roleSuggestions.length ? (
              <datalist id="job-role-suggestions">
                {defaults.roleSuggestions.map((role) => (
                  <option key={role} value={role} />
                ))}
              </datalist>
            ) : null}
            <label htmlFor="job-location" className={cn(chip, "min-w-0 flex-[1_1_10rem] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50")}>
              <MapPin className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <input
                id="job-location"
                value={location}
                maxLength={200}
                list={defaults.locationSuggestions.length ? "job-location-suggestions" : undefined}
                aria-label="City or region"
                placeholder="City or region"
                onChange={(e) => onLocation(e.target.value)}
                className="w-full min-w-0 bg-transparent outline-none placeholder:text-muted-foreground"
              />
            </label>
            {defaults.locationSuggestions.length ? (
              <datalist id="job-location-suggestions">
                {defaults.locationSuggestions.map((place) => (
                  <option key={place} value={place} />
                ))}
              </datalist>
            ) : null}
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className={cn(chip, "font-medium hover:bg-muted aria-expanded:bg-muted")}>
                  <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden />
                  Filters
                  {active ? <span className="rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground tabular-nums">{active}</span> : null}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(23rem,calc(100vw-2rem))] gap-3 rounded-2xl p-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1.5">
                    <Label htmlFor="job-country">Country</Label>
                    <SimpleSelect
                      id="job-country"
                      value={country}
                      onValueChange={(v) => {
                        setCountry(v);
                        setCountryTouched(true);
                      }}
                      options={COUNTRIES}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-mode">Work mode</Label>
                    <SimpleSelect id="job-mode" value={workMode} onValueChange={(v) => setWorkMode(v as WorkModePreference)} options={WORK_MODES} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-date">Posted</Label>
                    <SimpleSelect id="job-date" value={datePosted} onValueChange={(v) => setDatePosted(v as DatePosted)} options={DATES} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-level">Experience</Label>
                    <SimpleSelect id="job-level" value={experience} onValueChange={setExperience} options={LEVELS} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="job-type">Contract</Label>
                    <SimpleSelect id="job-type" value={employment} onValueChange={setEmployment} options={TYPES} />
                  </div>
                  <div className="col-span-2 space-y-1.5">
                    <Label htmlFor="job-salary">Minimum salary per year</Label>
                    <div className="flex gap-2">
                      <Input id="job-salary" inputMode="numeric" value={minSalary} placeholder="Any" onChange={(e) => setMinSalary(e.target.value.replace(/[^\d\s,]/g, ""))} />
                      <Input aria-label="Currency" className="w-20 uppercase" value={currency} maxLength={3} placeholder="EUR" onChange={(e) => setCurrency(e.target.value.replace(/[^a-z]/gi, ""))} />
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">Ads stating a lower salary are hidden; ads stating none are kept.</p>
              </PopoverContent>
            </Popover>
          </div>
          <Button type="submit" size="lg" disabled={find.pending || query.trim().length < 2}>
            {find.pending ? <LoaderCircle className="animate-spin" /> : <Search />} Find jobs
          </Button>
        </form>
        {addJob}
      </div>
      <JobBoardsRow query={query} place={location} />
      {find.pending ? (
        <p className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground" aria-live="polite">
          <LoaderCircle className="size-3.5 animate-spin" /> Searching, then scoring new jobs. This can take up to a minute.
        </p>
      ) : note ? (
        <p className="flex items-start gap-1.5 px-2 text-xs text-muted-foreground" aria-live="polite">
          <Info className="mt-px size-3.5 shrink-0" /> {note}
        </p>
      ) : null}
    </div>
  );
}
