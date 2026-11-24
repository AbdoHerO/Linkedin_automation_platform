import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { configured, getCredential } from "@/lib/config/credentials";
import { AppError } from "@/lib/errors";
import { JOB_DESCRIPTION_MAX_CHARS, applyLocalFilters, searchJSearch, type JSearchDeps, type JobSearchFilters, type MappedJob } from "@/lib/jobs/jsearch";
import { safeHttpUrl } from "@/lib/jobs/shared";
import { logger } from "@/lib/logger";
import { enforceRateLimit } from "@/lib/rate-limit";
import { jobExtractPrompt, type JobExtractOutput } from "@/prompts/job-match";
import { MATCH_CAP_PER_RUN, getCareerProfile, scoreJobs, type CareerContext } from "@/services/career";
import { assertPolicyAllows } from "@/services/policies";
import { fetchArticle, parsePublicHttpUrl, type FetchDeps } from "@/services/repurpose";

/**
 * Finding and adding jobs.
 *
 * - "Find jobs" queries JSearch (optional, JSEARCH_API_KEY) once per click: one page of up to 10 jobs.
 *   Results are upserted by (userId, JSEARCH, job_id) so a job found twice keeps its stage, notes,
 *   score and documents. A job the owner deleted stays deleted.
 * - "Add a job" takes a pasted ad or a public link (fetched behind the repurposer's SSRF guard).
 *   Pages behind a login (LinkedIn) are not fetched: the owner pastes the text instead.
 * - New jobs are scored right away when the CV is present, capped at MATCH_CAP_PER_RUN per search.
 * Nothing is ever invented: when JSearch fails, the error is shown and no job is added.
 */

export const AD_MIN_CHARS = 80;
export const AD_MAX_CHARS = 30_000;
export const JSEARCH_SEARCHES_PER_HOUR = 30;

export const JSEARCH_MISSING_MESSAGE =
  "Automatic search is off. Add a JSearch key in Settings → API keys to search automatically. You can still add any job by pasting the ad or its link.";

export async function jsearchConfigured(userId: string | null): Promise<boolean> {
  return configured.jobSearch(userId);
}

export interface FindJobsResult {
  received: number;
  kept: number;
  added: number;
  updated: number;
  scored: number;
  /** Why new jobs were not scored (no CV yet), or a scoring error. Search results are kept either way. */
  scoringNote: string | null;
}

type ProviderFields = Omit<MappedJob, "externalId">;

function providerData(job: MappedJob): ProviderFields {
  const { externalId: _externalId, ...rest } = job;
  return rest;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/** Upserts search results by (userId, JSEARCH, externalId). Returns the ids of the jobs that are new. */
export async function saveSearchResults(userId: string, jobs: MappedJob[]): Promise<{ newIds: string[]; updated: number }> {
  if (!jobs.length) return { newIds: [], updated: 0 };
  const existing = await db.jobOpportunity.findMany({
    where: { userId, source: "JSEARCH", externalId: { in: jobs.map((j) => j.externalId) } },
    select: { id: true, externalId: true, deletedAt: true },
  });
  const byExternalId = new Map(existing.map((row) => [row.externalId, row]));
  const newIds: string[] = [];
  let updated = 0;
  for (const job of jobs) {
    const row = byExternalId.get(job.externalId);
    if (row) {
      if (row.deletedAt) continue; // deleted by the owner: never resurrect
      await db.jobOpportunity.update({ where: { id: row.id }, data: providerData(job) });
      updated++;
      continue;
    }
    try {
      const created = await db.jobOpportunity.create({
        data: { userId, source: "JSEARCH", externalId: job.externalId, stage: "NEW", ...providerData(job) },
        select: { id: true },
      });
      newIds.push(created.id);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error; // a concurrent search saved it first
    }
  }
  return { newIds, updated };
}

/** "Find jobs": one JSearch page with the owner's filters, saved and (when the CV exists) scored. */
export async function findJobs(ctx: CareerContext, filters: JobSearchFilters, deps: JSearchDeps = {}): Promise<FindJobsResult> {
  const apiKey = await getCredential("JSEARCH_API_KEY", ctx.userId);
  if (!apiKey) throw new AppError("CONFIG_MISSING", JSEARCH_MISSING_MESSAGE);
  if (filters.query.trim().length < 2) throw new AppError("VALIDATION", "Type a job title or keywords to search for.");
  await enforceRateLimit(`jsearch:${ctx.userId}`, JSEARCH_SEARCHES_PER_HOUR, 60 * 60, "job searches");

  const result = await searchJSearch(filters, apiKey, deps);
  const kept = applyLocalFilters(result.jobs, filters);
  const { newIds, updated } = await saveSearchResults(ctx.userId, kept);
  const profile = await db.careerProfile.upsert({
    where: { userId: ctx.userId },
    create: { userId: ctx.userId, lastSearchAt: new Date() },
    update: { lastSearchAt: new Date() },
    select: { cvText: true },
  });

  let scored = 0;
  let scoringNote: string | null = null;
  if (newIds.length) {
    if (!profile.cvText?.trim()) {
      scoringNote = "Add your CV to get a match score for each job.";
    } else if (!(await configured.anthropic(ctx.userId))) {
      scoringNote = "Matching needs a Claude API key (Settings → API keys).";
    } else {
      try {
        const scoring = await scoreJobs(ctx, newIds.slice(0, MATCH_CAP_PER_RUN));
        scored = scoring.scored;
        if (scoring.error) scoringNote = `Some jobs were not scored: ${scoring.error}`;
        else if (newIds.length > MATCH_CAP_PER_RUN) scoringNote = `The first ${MATCH_CAP_PER_RUN} new jobs were scored. Use "Score jobs" for the rest.`;
      } catch (error) {
        scoringNote = `Jobs were saved but not scored: ${error instanceof AppError ? error.message : "matching failed. Try \"Score jobs\" later."}`;
        if (!(error instanceof AppError)) logger.warn("career.scoring_failed", { error });
      }
    }
  }

  await audit({
    userId: ctx.userId,
    action: "career.jobs_searched",
    entityType: "JobOpportunity",
    metadata: {
      query: filters.query.slice(0, 120),
      country: filters.country ?? null,
      workMode: filters.workMode,
      datePosted: filters.datePosted,
      received: result.received,
      kept: kept.length,
      added: newIds.length,
      updated,
      scored,
      requestId: result.requestId,
    },
  });
  return { received: result.received, kept: kept.length, added: newIds.length, updated, scored, scoringNote };
}

// ---------------------------------------------------------------------------------------------
// Add a job (paste or link)
// ---------------------------------------------------------------------------------------------

const LOGIN_HOSTS = [/(^|\.)linkedin\.com$/i, /(^|\.)lnkd\.in$/i];

export function loginRequiredMessage(host: string): string {
  const site = /linkedin|lnkd/i.test(host) ? "LinkedIn" : "This site";
  return `${site} only shows the full job to signed-in members, so the app cannot read the link. Open the job, copy the description and paste it here instead.`;
}

/** Hosts whose job pages always sit behind a login wall. */
export function isLoginWalledHost(host: string): boolean {
  return LOGIN_HOSTS.some((pattern) => pattern.test(host));
}

/** A short page that mostly asks to sign in is a login wall, not a job ad. */
export function looksLikeLoginWall(text: string): boolean {
  if (text.length > 2_500) return false;
  return /\b(sign in|log in|login|join now|create (an|your) account|se connecter|connexion|s'identifier|anmelden)\b|تسجيل الدخول/i.test(text);
}

export interface AddJobResult {
  jobId: string;
  title: string;
  duplicate: boolean;
  scored: boolean;
  scoringNote: string | null;
}

function cleanOptional(value: string | null | undefined, max: number): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

/** Facts from the extraction -> JobOpportunity fields (pure, unit tested). */
export function extractedJobData(out: JobExtractOutput, sourceUrl: string | null) {
  let salaryMin = out.salaryMin !== null && Number.isFinite(out.salaryMin) && out.salaryMin > 0 ? Math.round(out.salaryMin) : null;
  let salaryMax = out.salaryMax !== null && Number.isFinite(out.salaryMax) && out.salaryMax > 0 ? Math.round(out.salaryMax) : null;
  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];
  const hasSalary = salaryMin !== null || salaryMax !== null;
  const currency = out.salaryCurrency?.trim().toUpperCase() ?? null;
  return {
    title: cleanOptional(out.title, 200) ?? "",
    company: cleanOptional(out.company, 200),
    location: cleanOptional(out.location, 200),
    workMode: out.workMode,
    employmentType: cleanOptional(out.employmentType, 60),
    salaryMin,
    salaryMax,
    salaryCurrency: hasSalary && currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    salaryPeriod: hasSalary ? out.salaryPeriod : null,
    applyUrl: safeHttpUrl(out.applyUrl) ?? sourceUrl,
    url: sourceUrl,
  };
}

/** "Add a job" from pasted text (or text fetched from a link): Claude extracts the facts, then it is scored. */
export async function addJobFromText(ctx: CareerContext, input: { text: string; url?: string | null }): Promise<AddJobResult> {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const text = input.text.replace(/\r\n?/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
  if (text.length < AD_MIN_CHARS) throw new AppError("VALIDATION", "That is too short for a job ad. Paste the whole description (title, missions, requirements).");
  assertMaxLength("Job ad", text, AD_MAX_CHARS);
  const sourceUrl = input.url ? safeHttpUrl(input.url) : null;

  if (sourceUrl) {
    const existing = await db.jobOpportunity.findFirst({ where: { userId: ctx.userId, url: sourceUrl, deletedAt: null }, select: { id: true, title: true } });
    if (existing) return { jobId: existing.id, title: existing.title, duplicate: true, scored: false, scoringNote: null };
  }

  const res = await runPrompt(jobExtractPrompt, { text, sourceUrl }, { userId: ctx.userId });
  const out = res.data;
  if (!out.isJobAd) {
    throw new AppError("VALIDATION", `This does not look like a single job ad, so nothing was added.${out.reason?.trim() ? ` ${out.reason.trim()}` : ""}`);
  }
  const data = extractedJobData(out, sourceUrl);
  if (!data.title) throw new AppError("VALIDATION", "No job title was found in that text. Paste the full ad, including the title.");

  const job = await db.jobOpportunity.create({
    data: { userId: ctx.userId, source: "MANUAL", stage: "SAVED", description: text.slice(0, JOB_DESCRIPTION_MAX_CHARS), ...data } satisfies Prisma.JobOpportunityUncheckedCreateInput,
    select: { id: true, title: true },
  });
  await audit({
    userId: ctx.userId,
    action: "career.job_added",
    entityType: "JobOpportunity",
    entityId: job.id,
    metadata: { fromUrl: Boolean(sourceUrl), host: sourceUrl ? new URL(sourceUrl).host : null, usageId: res.usageId },
  });

  let scored = false;
  let scoringNote: string | null = null;
  const profile = await getCareerProfile(ctx.userId);
  if (!profile?.cvText?.trim()) {
    scoringNote = "Add your CV to get a match score.";
  } else {
    try {
      scored = (await scoreJobs(ctx, [job.id])).scored > 0;
    } catch (error) {
      scoringNote = `Saved, but not scored: ${error instanceof AppError ? error.message : "matching failed. Use \"Score this job\" later."}`;
    }
  }
  return { jobId: job.id, title: job.title, duplicate: false, scored, scoringNote };
}

/** "Add a job" from a link: refuses login-walled sites, fetches public pages behind the SSRF guard. */
export async function addJobFromUrl(ctx: CareerContext, rawUrl: string, deps: FetchDeps = {}): Promise<AddJobResult> {
  const url = parsePublicHttpUrl(rawUrl);
  if (isLoginWalledHost(url.hostname)) throw new AppError("UNSUPPORTED", loginRequiredMessage(url.hostname));

  const normalized = url.toString();
  const existing = await db.jobOpportunity.findFirst({ where: { userId: ctx.userId, url: normalized, deletedAt: null }, select: { id: true, title: true } });
  if (existing) return { jobId: existing.id, title: existing.title, duplicate: true, scored: false, scoringNote: null };

  await enforceRateLimit(`fetch:${ctx.userId}`, 30, 60 * 60, "page fetches");
  let article: Awaited<ReturnType<typeof fetchArticle>>;
  try {
    article = await fetchArticle(normalized, deps);
  } catch (error) {
    if (error instanceof AppError && /HTTP (401|403|407|999)\b/.test(error.message)) {
      throw new AppError("UNSUPPORTED", loginRequiredMessage(url.hostname));
    }
    throw error;
  }
  const finalHost = new URL(article.finalUrl).hostname;
  if (isLoginWalledHost(finalHost) || looksLikeLoginWall(article.text)) throw new AppError("UNSUPPORTED", loginRequiredMessage(finalHost));
  const text = [article.title, article.text].filter(Boolean).join("\n\n");
  return addJobFromText(ctx, { text: text.slice(0, AD_MAX_CHARS), url: article.finalUrl });
}
