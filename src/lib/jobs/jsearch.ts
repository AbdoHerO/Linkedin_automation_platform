import { z } from "zod";

import { AppError } from "@/lib/errors";

import {
  annualSalary,
  safeHttpUrl,
  type DatePosted,
  type EmploymentType,
  type ExperienceLevel,
  type WorkModePreference,
} from "./shared";

/**
 * JSearch client (OpenWeb Ninja, sold through RapidAPI): real-time job postings aggregated from
 * Google for Jobs. Optional: only used when JSEARCH_API_KEY is configured.
 *
 *   GET https://jsearch.p.rapidapi.com/search
 *   Headers: X-RapidAPI-Key, X-RapidAPI-Host: jsearch.p.rapidapi.com
 *   Query:   query (required, free text, e.g. "data analyst in Casablanca"), page, num_pages (1 page = 10 jobs
 *            = 1 request credit), country (ISO 3166-1 alpha-2, default "us"), date_posted
 *            (all | today | 3days | week | month), work_from_home (boolean), employment_types (comma list of
 *            FULLTIME, CONTRACTOR, PARTTIME, INTERN), job_requirements (comma list of under_3_years_experience,
 *            more_than_3_years_experience, no_experience, no_degree)
 *   Response: { status: "OK", request_id, parameters, data: Job[] }
 *   Job fields used: job_id, job_title, employer_name, job_location, job_city, job_state, job_country,
 *            job_is_remote, job_employment_type(s), job_min_salary, job_max_salary, job_salary_currency
 *            (older responses only), job_salary_period, job_description, job_apply_link, apply_options,
 *            job_google_link, job_posted_at_datetime_utc, job_posted_at_timestamp
 *
 * Verified against the OpenWeb Ninja JSearch documentation (Apify mirror of the RapidAPI endpoints) and the
 * RapidAPI listing on 2026-11-22. Older RapidAPI docs named the remote filter `remote_jobs_only`; the current
 * name is `work_from_home`. Salary currency is not always returned: it is stored only when present.
 */

export const JSEARCH_HOST = "jsearch.p.rapidapi.com";
export const JSEARCH_TIMEOUT_MS = 20_000;
export const JSEARCH_PAGE_SIZE = 10;
export const JOB_DESCRIPTION_MAX_CHARS = 30_000;

export interface JobSearchFilters {
  /** Job title or keywords, e.g. "Data analyst". */
  query: string;
  location?: string | null;
  /** ISO 3166-1 alpha-2 code (lowercase). JSearch searches the US when omitted. */
  country?: string | null;
  workMode: WorkModePreference;
  /** Minimum yearly salary; JSearch has no salary filter, so this is applied to the results. */
  minSalary?: number | null;
  salaryCurrency?: string | null;
  experienceLevel?: ExperienceLevel | null;
  employmentType?: EmploymentType | null;
  datePosted: DatePosted;
  page?: number;
}

const REQUIREMENTS: Record<ExperienceLevel, string[]> = {
  entry: ["no_experience", "under_3_years_experience"],
  junior: ["under_3_years_experience"],
  mid: ["more_than_3_years_experience"],
  senior: ["more_than_3_years_experience"],
  lead: ["more_than_3_years_experience"],
};

/** The free-text query JSearch expects: "<role>[ hybrid][ in <location>]". */
export function buildQueryText(filters: Pick<JobSearchFilters, "query" | "location" | "workMode">): string {
  const role = filters.query.replace(/\s+/g, " ").trim();
  const location = filters.location?.replace(/\s+/g, " ").trim();
  const hybrid = filters.workMode === "HYBRID" && !/\bhybrid\b/i.test(role) ? " hybrid" : "";
  return `${role}${hybrid}${location && !/^remote$/i.test(location) ? ` in ${location}` : ""}`;
}

/** Filters -> JSearch query parameters (pure, unit tested). */
export function buildSearchParams(filters: JobSearchFilters): URLSearchParams {
  const params = new URLSearchParams();
  params.set("query", buildQueryText(filters));
  params.set("page", String(Math.max(1, Math.min(50, Math.trunc(filters.page ?? 1)))));
  params.set("num_pages", "1");
  const country = filters.country?.trim().toLowerCase();
  if (country && /^[a-z]{2}$/.test(country)) params.set("country", country);
  if (filters.datePosted && filters.datePosted !== "all") params.set("date_posted", filters.datePosted);
  if (filters.workMode === "REMOTE") params.set("work_from_home", "true");
  if (filters.employmentType) params.set("employment_types", filters.employmentType);
  if (filters.experienceLevel) params.set("job_requirements", REQUIREMENTS[filters.experienceLevel].join(","));
  return params;
}

// ---------------------------------------------------------------------------------------------
// Response mapping
// ---------------------------------------------------------------------------------------------

const looseString = z.string().nullish().catch(null);
const looseNumber = z.coerce.number().nullish().catch(null);

const rawJobSchema = z.object({
  job_id: looseString,
  job_title: looseString,
  employer_name: looseString,
  job_publisher: looseString,
  job_location: looseString,
  job_city: looseString,
  job_state: looseString,
  job_country: looseString,
  job_is_remote: z.boolean().nullish().catch(null),
  job_employment_type: looseString,
  job_employment_types: z.array(z.string()).nullish().catch(null),
  job_min_salary: looseNumber,
  job_max_salary: looseNumber,
  job_salary_currency: looseString,
  job_salary_period: looseString,
  job_description: looseString,
  job_apply_link: looseString,
  apply_options: z
    .array(z.object({ apply_link: looseString }))
    .nullish()
    .catch(null),
  job_google_link: looseString,
  job_posted_at_datetime_utc: looseString,
  job_posted_at_timestamp: looseNumber,
});

export type RawJSearchJob = z.input<typeof rawJobSchema>;

export interface MappedJob {
  externalId: string;
  title: string;
  company: string | null;
  location: string | null;
  workMode: "REMOTE" | "HYBRID" | "ONSITE" | "UNKNOWN";
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod: string | null;
  description: string;
  applyUrl: string | null;
  url: string | null;
  postedAt: Date | null;
}

const EMPLOYMENT_LABELS: Record<string, string> = { FULLTIME: "Full-time", PARTTIME: "Part-time", CONTRACTOR: "Contract", INTERN: "Internship" };

function clean(value: string | null | undefined, max = 300): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

function salaryValue(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

function postedDate(iso: string | null | undefined, timestamp: number | null | undefined): Date | null {
  if (iso) {
    const date = new Date(iso);
    if (!Number.isNaN(date.getTime())) return date;
  }
  if (timestamp && Number.isFinite(timestamp)) {
    const date = new Date(timestamp < 1e12 ? timestamp * 1000 : timestamp);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return null;
}

/** One JSearch job -> the fields stored on JobOpportunity. Returns null when the id or title is missing. */
export function mapJSearchJob(input: unknown): MappedJob | null {
  const parsed = rawJobSchema.safeParse(input);
  if (!parsed.success) return null;
  const raw = parsed.data;
  const externalId = clean(raw.job_id, 200);
  const title = clean(raw.job_title, 200);
  if (!externalId || !title) return null;

  const city = clean(raw.job_city, 100);
  const state = clean(raw.job_state, 100);
  const country = clean(raw.job_country, 100);
  const location = clean(raw.job_location, 200) ?? clean([city, state, country].filter(Boolean).join(", "), 200);
  const description = (raw.job_description ?? "").trim().slice(0, JOB_DESCRIPTION_MAX_CHARS);

  let workMode: MappedJob["workMode"] = "UNKNOWN";
  if (raw.job_is_remote === true) workMode = "REMOTE";
  else if (/\bhybrid\b/i.test(`${title}\n${description.slice(0, 4000)}`)) workMode = "HYBRID";
  else if (city || state) workMode = "ONSITE";

  const types = raw.job_employment_types?.filter(Boolean) ?? [];
  const employmentType =
    clean(raw.job_employment_type, 60) ?? (types.length ? types.map((t) => EMPLOYMENT_LABELS[t.toUpperCase()] ?? t).join(", ") : null);

  let salaryMin = salaryValue(raw.job_min_salary);
  let salaryMax = salaryValue(raw.job_max_salary);
  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];
  const hasSalary = salaryMin !== null || salaryMax !== null;
  const currency = clean(raw.job_salary_currency, 8)?.toUpperCase() ?? null;
  const period = clean(raw.job_salary_period, 16)?.toUpperCase() ?? null;

  const applyUrl = safeHttpUrl(raw.job_apply_link) ?? safeHttpUrl(raw.apply_options?.find((o) => safeHttpUrl(o.apply_link))?.apply_link ?? null);

  return {
    externalId,
    title,
    company: clean(raw.employer_name, 200),
    location,
    workMode,
    employmentType,
    salaryMin,
    salaryMax,
    salaryCurrency: hasSalary && currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    salaryPeriod: hasSalary ? period : null,
    description,
    applyUrl,
    url: safeHttpUrl(raw.job_google_link) ?? applyUrl,
    postedAt: postedDate(raw.job_posted_at_datetime_utc, raw.job_posted_at_timestamp),
  };
}

/**
 * Applies the filters JSearch cannot apply itself:
 * - minimum yearly salary: jobs with a known salary below it are dropped (jobs that state no salary, or a
 *   salary in another currency, are kept: they cannot be compared honestly);
 * - on-site only: remote jobs are dropped.
 */
export function applyLocalFilters(jobs: MappedJob[], filters: Pick<JobSearchFilters, "minSalary" | "salaryCurrency" | "workMode">): MappedJob[] {
  const min = filters.minSalary && filters.minSalary > 0 ? filters.minSalary : null;
  const currency = filters.salaryCurrency?.trim().toUpperCase() || null;
  return jobs.filter((job) => {
    if (filters.workMode === "ONSITE" && job.workMode === "REMOTE") return false;
    if (min === null) return true;
    const yearly = annualSalary(job);
    if (yearly === null) return true;
    if (currency && job.salaryCurrency && job.salaryCurrency !== currency) return true;
    return yearly >= min;
  });
}

// ---------------------------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------------------------

const responseSchema = z.object({
  status: z.string().nullish(),
  request_id: z.string().nullish(),
  data: z.array(z.unknown()).nullish(),
  error: z.object({ message: z.string().nullish() }).nullish().catch(null),
  message: z.string().nullish(),
});

export interface JSearchResult {
  jobs: MappedJob[];
  /** Jobs JSearch returned before local filters and mapping. */
  received: number;
  requestId: string | null;
}

export interface JSearchDeps {
  fetch?: typeof fetch;
  timeoutMs?: number;
}

function providerMessage(body: unknown): string | null {
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) return null;
  const text = parsed.data.error?.message ?? parsed.data.message ?? null;
  return text ? text.replace(/\s+/g, " ").trim().slice(0, 200) : null;
}

/** Calls JSearch once (one page, one request credit). Errors are AppErrors with a plain message. */
export async function searchJSearch(filters: JobSearchFilters, apiKey: string, deps: JSearchDeps = {}): Promise<JSearchResult> {
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const url = `https://${JSEARCH_HOST}/search?${buildSearchParams(filters).toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? JSEARCH_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "GET",
      headers: { "X-RapidAPI-Key": apiKey, "X-RapidAPI-Host": JSEARCH_HOST, Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    clearTimeout(timer);
    if (controller.signal.aborted) throw new AppError("PROVIDER_UNAVAILABLE", "JSearch did not answer within 20 seconds. Try again in a moment.");
    throw new AppError("PROVIDER_UNAVAILABLE", "Could not reach JSearch. Check the server's internet connection and try again.");
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const detail = providerMessage(body);
    const suffix = detail ? ` JSearch said: "${detail}"` : "";
    if (response.status === 401 || response.status === 403) {
      throw new AppError(
        "CONFIG_MISSING",
        `JSearch refused the request (HTTP ${response.status}). Check the JSearch key (Settings → API keys) and that your RapidAPI account is subscribed to the JSearch API.${suffix}`,
      );
    }
    if (response.status === 429) {
      throw new AppError("RATE_LIMITED", `JSearch quota or rate limit reached (HTTP 429). Wait a little, or check your RapidAPI plan.${suffix}`);
    }
    if (response.status >= 500) throw new AppError("PROVIDER_UNAVAILABLE", `JSearch is unavailable right now (HTTP ${response.status}). Try again later.`);
    throw new AppError("PROVIDER_ERROR", `JSearch could not run this search (HTTP ${response.status}).${suffix}`);
  }

  const parsed = responseSchema.safeParse(body);
  if (!parsed.success || !Array.isArray(parsed.data.data)) {
    throw new AppError("PROVIDER_ERROR", "JSearch returned an answer the app could not read. No jobs were added.");
  }
  if (parsed.data.status && parsed.data.status.toUpperCase() !== "OK") {
    const detail = providerMessage(body);
    throw new AppError("PROVIDER_ERROR", `JSearch reported an error${detail ? `: "${detail}"` : "."} No jobs were added.`);
  }

  const seen = new Set<string>();
  const jobs: MappedJob[] = [];
  for (const item of parsed.data.data) {
    const job = mapJSearchJob(item);
    if (!job || seen.has(job.externalId)) continue;
    seen.add(job.externalId);
    jobs.push(job);
  }
  return { jobs, received: parsed.data.data.length, requestId: parsed.data.request_id ?? null };
}
