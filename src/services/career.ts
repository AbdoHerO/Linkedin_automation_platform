import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ContentLanguage, JobStage } from "@/generated/prisma/enums";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength, wrapOwner } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import {
  EXPERIENCE_LEVELS,
  WORK_MODE_LABELS,
  WORK_MODE_PREFERENCES,
  findPlaceholders,
  formatSalary,
  parseMatchAnalysis,
  type ExperienceLevel,
  type InterviewPrepRecord,
  type JobSort,
  type MatchAnalysisRecord,
  type StageFilter,
  type WorkModePreference,
} from "@/lib/jobs/shared";
import { coverLetterPrompt, tailoredCvPrompt, type CareerDocInput } from "@/prompts/career-docs";
import { cvAnalysisPrompt, type CvAnalysisOutput } from "@/prompts/cv-analysis";
import { interviewPrepPrompt } from "@/prompts/interview-prep";
import { jobMatchPrompt, type JobForMatch, type JobMatchOutput } from "@/prompts/job-match";
import { assertPolicyAllows } from "@/services/policies";

/**
 * Jobs section (docs/REDESIGN_PLAN.md §4 "Jobs"): the owner's CV and targets, the jobs they found or
 * pasted, match scores, the application tracker and the per-job documents.
 *
 * - The CV file is never stored: only its text (pasted, or transcribed by Claude from the PDF) and
 *   Claude's structured reading of it.
 * - Every query is scoped by userId. Every AI call goes through runPrompt (usage, cost and budget
 *   tracking, structured output validation) and the GENERATE_CONTENT policy.
 * - Career facts come only from the CV text, the story bank and the voice profile; missing facts become
 *   {{placeholders}}. Nothing is ever sent to an employer or to LinkedIn.
 */

export interface CareerContext {
  userId: string;
  automated?: boolean;
}

export const CV_MIN_CHARS = 200;
export const CV_MAX_CHARS = 30_000;
/** Server Actions accept 4 MB bodies (next.config.ts); multipart overhead leaves room for ~3.5 MB PDFs. */
export const CV_PDF_MAX_BYTES = 3_500_000;
export const MATCH_BATCH_SIZE = 5;
/** At most this many jobs are scored per search or per "Score jobs" click (each batch is one Claude call). */
export const MATCH_CAP_PER_RUN = 10;
export const MATCH_DESCRIPTION_CHARS = 6_000;
const CONTEXT_CV_CHARS = 20_000;

// ---------------------------------------------------------------------------------------------
// CV and targets
// ---------------------------------------------------------------------------------------------

export interface CvAnalysis {
  v: 1;
  summary: string;
  currentTitle: string | null;
  seniority: ExperienceLevel;
  yearsOfExperience: number | null;
  skills: string[];
  roles: CvAnalysisOutput["roles"];
  education: CvAnalysisOutput["education"];
  industries: string[];
  languages: CvAnalysisOutput["languages"];
  locations: string[];
  strengths: string[];
  gaps: string[];
  suggestedRoles: string[];
  notes: string[];
  language: string;
  source: "PDF" | "TEXT";
}

const strings = (list: unknown, max = 50): string[] =>
  Array.isArray(list)
    ? list
        .filter((s): s is string => typeof s === "string")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, max)
    : [];

/** Cleans pasted or transcribed CV text (line endings, stray control characters, blank-line runs). */
export function normalizeCvText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

export function toCvAnalysis(out: CvAnalysisOutput, opts: { language: string; source: "PDF" | "TEXT" }): CvAnalysis {
  const years = out.yearsOfExperience;
  return {
    v: 1,
    summary: out.summary.trim(),
    currentTitle: out.currentTitle?.trim() || null,
    seniority: out.seniority,
    yearsOfExperience: typeof years === "number" && Number.isFinite(years) && years >= 0 && years < 70 ? Math.round(years * 10) / 10 : null,
    skills: strings(out.skills, 30),
    roles: out.roles.slice(0, 20).map((r) => ({
      title: r.title.trim(),
      company: r.company?.trim() || null,
      start: r.start?.trim() || null,
      end: r.end?.trim() || null,
      highlights: strings(r.highlights, 3),
    })),
    education: out.education.slice(0, 10).map((e) => ({ degree: e.degree.trim(), school: e.school?.trim() || null, year: e.year?.trim() || null })),
    industries: strings(out.industries, 10),
    languages: out.languages.slice(0, 10).map((l) => ({ language: l.language.trim(), level: l.level?.trim() || null })),
    locations: strings(out.locations, 10),
    strengths: strings(out.strengths, 6),
    gaps: strings(out.gaps, 6),
    suggestedRoles: strings(out.suggestedRoles, 6),
    notes: strings(out.notes, 6),
    language: opts.language,
    source: opts.source,
  };
}

/** Reads the stored analysis JSON defensively; null when absent or in an unknown shape. */
export function parseCvAnalysis(value: unknown): CvAnalysis | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<CvAnalysis>;
  if (typeof v.summary !== "string" || !Array.isArray(v.skills)) return null;
  return {
    v: 1,
    summary: v.summary,
    currentTitle: typeof v.currentTitle === "string" ? v.currentTitle : null,
    seniority: EXPERIENCE_LEVELS.includes(v.seniority as ExperienceLevel) ? (v.seniority as ExperienceLevel) : "mid",
    yearsOfExperience: typeof v.yearsOfExperience === "number" ? v.yearsOfExperience : null,
    skills: strings(v.skills),
    roles: Array.isArray(v.roles) ? v.roles : [],
    education: Array.isArray(v.education) ? v.education : [],
    industries: strings(v.industries),
    languages: Array.isArray(v.languages) ? v.languages : [],
    locations: strings(v.locations),
    strengths: strings(v.strengths),
    gaps: strings(v.gaps),
    suggestedRoles: strings(v.suggestedRoles),
    notes: strings(v.notes),
    language: typeof v.language === "string" ? v.language : "EN",
    source: v.source === "PDF" ? "PDF" : "TEXT",
  };
}

/** The career profile without the CV photo bytes (read those with getCvPhoto in services/cv-documents). */
export async function getCareerProfile(userId: string) {
  return db.careerProfile.findUnique({ where: { userId }, omit: { cvPhoto: true } });
}

async function ownerLanguage(userId: string): Promise<ContentLanguage> {
  const settings = await db.userSettings.findUnique({ where: { userId }, select: { defaultLanguage: true } });
  return settings?.defaultLanguage ?? "EN";
}

export interface AnalyzeCvInput {
  text?: string | null;
  pdf?: { base64: string; fileName: string; sizeBytes: number } | null;
}

/** "Analyze my CV": structured reading via CV_ANALYSIS; stores the text (never the file) and the analysis. */
export async function analyzeCv(ctx: CareerContext, input: AnalyzeCvInput) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });

  let text: string | null = null;
  if (input.pdf) {
    if (input.pdf.sizeBytes > CV_PDF_MAX_BYTES) throw new AppError("VALIDATION", "PDFs up to 3.5 MB can be read. Export a lighter PDF or paste the text of your CV.");
  } else {
    text = normalizeCvText(input.text ?? "");
    if (text.length < CV_MIN_CHARS) throw new AppError("VALIDATION", "That is too short for a CV. Paste the whole text of your CV (at least a few lines per role).");
    assertMaxLength("CV", text, CV_MAX_CHARS);
  }

  const [existing, language] = await Promise.all([getCareerProfile(ctx.userId), ownerLanguage(ctx.userId)]);
  const res = await runPrompt(
    cvAnalysisPrompt,
    {
      cvText: text,
      hasPdfAttachment: Boolean(input.pdf),
      fileName: input.pdf?.fileName ?? null,
      targetRoles: existing?.targetRoles ?? [],
      language,
    },
    { userId: ctx.userId, attachments: input.pdf ? [{ kind: "pdf", base64: input.pdf.base64, title: input.pdf.fileName }] : undefined },
  );
  const out = res.data;
  if (!out.isCv) {
    const why = out.notes.find((n) => n.trim())?.trim();
    throw new AppError("VALIDATION", `This does not look like a CV, so nothing was saved.${why ? ` ${why}` : ""}`);
  }

  const cvText = input.pdf ? normalizeCvText(out.cvText ?? "") : (text as string);
  if (cvText.length < CV_MIN_CHARS) {
    throw new AppError("VALIDATION", "Not enough text could be read from this PDF, so nothing was saved. Paste the text of your CV instead.");
  }
  const analysis = toCvAnalysis(out, { language, source: input.pdf ? "PDF" : "TEXT" });

  // First analysis: prefill the targets the owner has not set yet (they stay editable).
  const prefillRoles = !existing?.targetRoles.length && analysis.suggestedRoles.length ? analysis.suggestedRoles.slice(0, 3) : null;
  const prefillLevel = !existing?.experienceLevel ? analysis.seniority : null;
  const data = {
    cvFileName: input.pdf?.fileName.slice(0, 200) ?? null,
    cvText: cvText.slice(0, CV_MAX_CHARS),
    analysis: analysis as unknown as Prisma.InputJsonValue,
    analyzedAt: new Date(),
    ...(prefillRoles ? { targetRoles: prefillRoles } : {}),
    ...(prefillLevel ? { experienceLevel: prefillLevel } : {}),
  };
  await db.careerProfile.upsert({ where: { userId: ctx.userId }, create: { userId: ctx.userId, ...data }, update: data });
  await audit({
    userId: ctx.userId,
    action: "career.cv_analyzed",
    entityType: "CareerProfile",
    metadata: { source: analysis.source, chars: cvText.length, skills: analysis.skills.length, roles: analysis.roles.length, usageId: res.usageId },
  });
  return { seniority: analysis.seniority, skills: analysis.skills.length, prefilledTargets: Boolean(prefillRoles || prefillLevel) };
}

export interface CareerTargetsInput {
  targetRoles: string[];
  targetLocations: string[];
  workModePreference: WorkModePreference;
  salaryMin: number | null;
  salaryCurrency: string | null;
  experienceLevel: ExperienceLevel | null;
}

/** Trims, drops empties and case-insensitive duplicates, caps the list. */
export function cleanList(values: string[], max = 10, maxChars = 100): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw.replace(/\s+/g, " ").trim().slice(0, maxChars);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    out.push(value);
    if (out.length >= max) break;
  }
  return out;
}

export async function saveCareerTargets(userId: string, input: CareerTargetsInput) {
  const currency = input.salaryCurrency?.trim().toUpperCase() || null;
  if (currency && !/^[A-Z]{3}$/.test(currency)) throw new AppError("VALIDATION", "Use a three-letter currency code, e.g. MAD, EUR or USD.");
  if (!WORK_MODE_PREFERENCES.includes(input.workModePreference)) throw new AppError("VALIDATION", "Choose a work mode.");
  const data = {
    targetRoles: cleanList(input.targetRoles),
    targetLocations: cleanList(input.targetLocations),
    workModePreference: input.workModePreference,
    salaryMin: input.salaryMin && input.salaryMin > 0 ? Math.round(input.salaryMin) : null,
    salaryCurrency: currency,
    experienceLevel: input.experienceLevel,
  };
  const row = await db.careerProfile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  await audit({ userId, action: "career.targets_saved", entityType: "CareerProfile", entityId: row.id, metadata: { roles: data.targetRoles.length, locations: data.targetLocations.length } });
  return { updatedAt: row.updatedAt.toISOString() };
}

// ---------------------------------------------------------------------------------------------
// Jobs and tracker
// ---------------------------------------------------------------------------------------------

export async function listJobs(userId: string, opts: { stage?: StageFilter; sort?: JobSort } = {}) {
  const stage = opts.stage ?? "ALL";
  return db.jobOpportunity.findMany({
    where: { userId, deletedAt: null, stage: stage === "ALL" ? { not: "DISMISSED" } : stage },
    orderBy: opts.sort === "newest" ? [{ createdAt: "desc" }] : [{ matchScore: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    take: 200,
    select: {
      id: true,
      source: true,
      title: true,
      company: true,
      location: true,
      workMode: true,
      employmentType: true,
      salaryMin: true,
      salaryMax: true,
      salaryCurrency: true,
      salaryPeriod: true,
      postedAt: true,
      stage: true,
      matchScore: true,
      matchAnalysis: true,
      appliedAt: true,
      applyUrl: true,
      createdAt: true,
    },
  });
}

export async function countJobsByStage(userId: string): Promise<Record<JobStage, number>> {
  const rows = await db.jobOpportunity.groupBy({ by: ["stage"], where: { userId, deletedAt: null }, _count: { _all: true } });
  const counts = { NEW: 0, SAVED: 0, APPLIED: 0, INTERVIEW: 0, OFFER: 0, REJECTED: 0, DISMISSED: 0 } as Record<JobStage, number>;
  for (const row of rows) counts[row.stage] = row._count._all;
  return counts;
}

export async function countUnscoredJobs(userId: string): Promise<number> {
  return db.jobOpportunity.count({ where: { userId, deletedAt: null, matchScore: null, stage: { notIn: ["DISMISSED", "REJECTED"] } } });
}

export async function getJob(userId: string, jobId: string) {
  const job = await db.jobOpportunity.findFirst({ where: { id: jobId, userId, deletedAt: null } });
  if (!job) throw notFound("Job");
  return job;
}

const APPLIED_STAGES: JobStage[] = ["APPLIED", "INTERVIEW", "OFFER"];

export async function setJobStage(userId: string, jobId: string, stage: JobStage) {
  const job = await getJob(userId, jobId);
  const appliedAt = APPLIED_STAGES.includes(stage) && !job.appliedAt ? new Date() : job.appliedAt;
  const row = await db.jobOpportunity.update({ where: { id: job.id }, data: { stage, appliedAt }, select: { id: true, stage: true, appliedAt: true } });
  await audit({ userId, action: "career.job_stage_changed", entityType: "JobOpportunity", entityId: job.id, metadata: { from: job.stage, to: stage } });
  return { stage: row.stage, appliedAt: row.appliedAt?.toISOString() ?? null };
}

export async function updateJobTracking(userId: string, jobId: string, input: { notes?: string | null; appliedAt?: Date | null }) {
  const job = await getJob(userId, jobId);
  const data: Prisma.JobOpportunityUpdateInput = {};
  if (input.notes !== undefined) data.notes = input.notes?.trim() ? input.notes.trim().slice(0, 10_000) : null;
  if (input.appliedAt !== undefined) data.appliedAt = input.appliedAt;
  const row = await db.jobOpportunity.update({ where: { id: job.id }, data, select: { updatedAt: true } });
  return { updatedAt: row.updatedAt.toISOString() };
}

export async function deleteJob(userId: string, jobId: string) {
  const job = await getJob(userId, jobId);
  await db.jobOpportunity.update({ where: { id: job.id }, data: { deletedAt: new Date() } });
  await audit({ userId, action: "career.job_deleted", entityType: "JobOpportunity", entityId: job.id, metadata: { source: job.source } });
  return { deleted: true };
}

export type JobDocumentField = "tailoredCv" | "coverLetter";

/** Saves the owner's edits to a generated document (text only; nothing is sent anywhere). */
export async function saveJobDocument(userId: string, jobId: string, field: JobDocumentField, text: string) {
  const job = await getJob(userId, jobId);
  assertMaxLength("Document", text, 40_000);
  const value = text.trim() ? text.replace(/\r\n?/g, "\n") : null;
  const row = await db.jobOpportunity.update({
    where: { id: job.id },
    data: field === "tailoredCv" ? { tailoredCv: value } : { coverLetter: value },
    select: { updatedAt: true },
  });
  return { updatedAt: row.updatedAt.toISOString() };
}

// ---------------------------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------------------------

export function clampScore(value: number): number | null {
  if (!Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function verdictFor(score: number): MatchAnalysisRecord["verdict"] {
  if (score >= 70) return "APPLY";
  if (score < 45) return "SKIP";
  return "CONSIDER";
}

/**
 * Validates the model's batch answer: only refs that were asked for, one result per ref (first wins),
 * scores clamped to 0-100, lists trimmed and capped, a missing or invalid verdict derived from the score.
 */
export function normalizeMatches(out: JobMatchOutput, refs: string[], now = new Date()): Map<string, { score: number; analysis: MatchAnalysisRecord }> {
  const wanted = new Set(refs.map((r) => r.toUpperCase()));
  const result = new Map<string, { score: number; analysis: MatchAnalysisRecord }>();
  for (const match of out.matches ?? []) {
    const ref = String(match.ref ?? "").trim().toUpperCase();
    if (!wanted.has(ref) || result.has(ref)) continue;
    const score = clampScore(Number(match.score));
    if (score === null) continue;
    const keywordsSeen = new Set<string>();
    const keywords = strings(match.missingKeywords, 20).filter((k) => {
      const key = k.toLowerCase();
      if (keywordsSeen.has(key)) return false;
      keywordsSeen.add(key);
      return true;
    });
    const verdict = match.verdict === "APPLY" || match.verdict === "CONSIDER" || match.verdict === "SKIP" ? match.verdict : verdictFor(score);
    result.set(ref, {
      score,
      analysis: {
        v: 1,
        summary: String(match.summary ?? "").trim(),
        strengths: strings(match.strengths, 4),
        gaps: strings(match.gaps, 4),
        keywords: keywords.slice(0, 8),
        verdict,
        recommendation: String(match.recommendation ?? "").trim(),
        scoredAt: now.toISOString(),
      },
    });
  }
  return result;
}

type CareerProfileRow = NonNullable<Awaited<ReturnType<typeof getCareerProfile>>>;

/** The cached context block for matching and documents: CV, its reading, targets, then voice + story bank. */
export async function buildCareerContext(userId: string, profile: CareerProfileRow): Promise<string> {
  const analysis = parseCvAnalysis(profile.analysis);
  const parts: string[] = ["OWNER'S CV (with the career facts below, the ONLY source of facts about the owner's career):"];
  parts.push(wrapOwner("cv", (profile.cvText ?? "").slice(0, CONTEXT_CV_CHARS)));
  if (analysis) {
    parts.push(
      [
        "CV READING (from the CV above):",
        `Summary: ${analysis.summary}`,
        `Seniority: ${analysis.seniority}${analysis.yearsOfExperience !== null ? `, about ${analysis.yearsOfExperience} years of experience` : ""}`,
        analysis.skills.length ? `Skills: ${analysis.skills.join(", ")}` : "",
        analysis.languages.length ? `Languages: ${analysis.languages.map((l) => `${l.language}${l.level ? ` (${l.level})` : ""}`).join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  const salary = profile.salaryMin ? `${profile.salaryMin}${profile.salaryCurrency ? ` ${profile.salaryCurrency}` : ""} per year minimum` : "not set";
  parts.push(
    [
      "OWNER'S TARGETS:",
      `Target roles: ${profile.targetRoles.length ? profile.targetRoles.join("; ") : "not set"}`,
      `Target locations: ${profile.targetLocations.length ? profile.targetLocations.join("; ") : "not set"}`,
      `Work mode: ${WORK_MODE_LABELS[profile.workModePreference] ?? profile.workModePreference}`,
      `Salary: ${salary}`,
      `Experience level they target: ${profile.experienceLevel ?? "not set"}`,
    ].join("\n"),
  );
  const voice = await buildVoiceContext(userId);
  if (voice) parts.push(voice);
  return parts.join("\n\n");
}

async function requireCv(userId: string): Promise<CareerProfileRow> {
  const profile = await getCareerProfile(userId);
  if (!profile?.cvText?.trim()) {
    throw new AppError("VALIDATION", "Add your CV first (Jobs → My CV). Matching and documents use only the facts in your CV.");
  }
  return profile;
}

function jobForMatch(ref: string, job: { title: string; company: string | null; location: string | null; workMode: string; employmentType: string | null; salaryMin: number | null; salaryMax: number | null; salaryCurrency: string | null; salaryPeriod: string | null; description: string }): JobForMatch {
  return {
    ref,
    title: job.title,
    company: job.company,
    location: job.location,
    workMode: WORK_MODE_LABELS[job.workMode] ?? job.workMode,
    employmentType: job.employmentType,
    salary: formatSalary(job),
    description: job.description.slice(0, MATCH_DESCRIPTION_CHARS),
  };
}

export interface ScoreResult {
  scored: number;
  requested: number;
  /** Set when some batches failed after others succeeded. */
  error: string | null;
}

/** Scores up to MATCH_CAP_PER_RUN of the given jobs, MATCH_BATCH_SIZE per Claude call. */
export async function scoreJobs(ctx: CareerContext, jobIds: string[]): Promise<ScoreResult> {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const ids = [...new Set(jobIds)].slice(0, MATCH_CAP_PER_RUN);
  if (!ids.length) return { scored: 0, requested: 0, error: null };
  const profile = await requireCv(ctx.userId);
  const jobs = await db.jobOpportunity.findMany({ where: { userId: ctx.userId, id: { in: ids }, deletedAt: null } });
  if (!jobs.length) return { scored: 0, requested: 0, error: null };

  const [context, language] = await Promise.all([buildCareerContext(ctx.userId, profile), ownerLanguage(ctx.userId)]);
  let scored = 0;
  let firstError: unknown = null;
  for (let start = 0; start < jobs.length; start += MATCH_BATCH_SIZE) {
    const batch = jobs.slice(start, start + MATCH_BATCH_SIZE);
    const refs = batch.map((_, i) => `J${i + 1}`);
    try {
      const res = await runPrompt(jobMatchPrompt, { jobs: batch.map((job, i) => jobForMatch(refs[i], job)), language }, { userId: ctx.userId, context });
      const matches = normalizeMatches(res.data, refs);
      for (const [i, job] of batch.entries()) {
        const match = matches.get(refs[i]);
        if (!match) continue;
        await db.jobOpportunity.update({
          where: { id: job.id },
          data: { matchScore: match.score, matchAnalysis: match.analysis as unknown as Prisma.InputJsonValue },
        });
        scored++;
      }
    } catch (error) {
      firstError ??= error;
      break;
    }
  }
  if (firstError && scored === 0) throw firstError;
  await audit({ userId: ctx.userId, action: "career.jobs_scored", entityType: "JobOpportunity", metadata: { requested: jobs.length, scored } });
  const error = firstError ? (firstError instanceof AppError ? firstError.message : "Scoring stopped early. Try again for the rest.") : null;
  return { scored, requested: jobs.length, error };
}

/** "Score jobs": the newest unscored jobs that are still open, capped per run. */
export async function scoreUnscoredJobs(ctx: CareerContext): Promise<ScoreResult> {
  const pending = await db.jobOpportunity.findMany({
    where: { userId: ctx.userId, deletedAt: null, matchScore: null, stage: { notIn: ["DISMISSED", "REJECTED"] } },
    orderBy: { createdAt: "desc" },
    take: MATCH_CAP_PER_RUN,
    select: { id: true },
  });
  if (!pending.length) throw new AppError("VALIDATION", "Every job in your list already has a score.");
  return scoreJobs(ctx, pending.map((p) => p.id));
}

// ---------------------------------------------------------------------------------------------
// Per-job documents
// ---------------------------------------------------------------------------------------------

async function prepareDoc(ctx: CareerContext, jobId: string, language?: ContentLanguage) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const job = await getJob(ctx.userId, jobId);
  const profile = await requireCv(ctx.userId);
  const [context, defaultLanguage, owner] = await Promise.all([
    buildCareerContext(ctx.userId, profile),
    ownerLanguage(ctx.userId),
    db.user.findUnique({ where: { id: ctx.userId }, select: { name: true } }),
  ]);
  const match = parseMatchAnalysis(job.matchAnalysis);
  const input: CareerDocInput = {
    job: { title: job.title, company: job.company, location: job.location, description: job.description.slice(0, 15_000) },
    language: language ?? defaultLanguage,
    ownerName: owner?.name ?? null,
    match: match ? { strengths: match.strengths, gaps: match.gaps, keywords: match.keywords } : null,
  };
  return { job, input, context };
}

export interface DocResult {
  placeholders: string[];
  notes: string[];
}

export async function writeTailoredCv(ctx: CareerContext, jobId: string, opts: { language?: ContentLanguage } = {}): Promise<DocResult> {
  const { job, input, context } = await prepareDoc(ctx, jobId, opts.language);
  const res = await runPrompt(tailoredCvPrompt, input, { userId: ctx.userId, context });
  const markdown = res.data.markdown.trim();
  if (!markdown) throw new AppError("AI_INVALID_OUTPUT", "Claude returned an empty CV. Please try again.");
  await db.jobOpportunity.update({ where: { id: job.id }, data: { tailoredCv: markdown } });
  await audit({ userId: ctx.userId, action: "career.cv_tailored", entityType: "JobOpportunity", entityId: job.id, metadata: { language: input.language, usageId: res.usageId } });
  return { placeholders: findPlaceholders(markdown), notes: [...strings(res.data.changes, 6), ...strings(res.data.notes, 6)] };
}

export async function writeCoverLetter(ctx: CareerContext, jobId: string, opts: { language?: ContentLanguage } = {}): Promise<DocResult> {
  const { job, input, context } = await prepareDoc(ctx, jobId, opts.language);
  const res = await runPrompt(coverLetterPrompt, input, { userId: ctx.userId, context });
  const markdown = res.data.markdown.trim();
  if (!markdown) throw new AppError("AI_INVALID_OUTPUT", "Claude returned an empty letter. Please try again.");
  await db.jobOpportunity.update({ where: { id: job.id }, data: { coverLetter: markdown } });
  await audit({ userId: ctx.userId, action: "career.cover_letter_written", entityType: "JobOpportunity", entityId: job.id, metadata: { language: input.language, usageId: res.usageId } });
  return { placeholders: findPlaceholders(markdown), notes: strings(res.data.notes, 6) };
}

export async function prepareInterview(ctx: CareerContext, jobId: string, opts: { language?: ContentLanguage } = {}): Promise<DocResult> {
  const { job, input, context } = await prepareDoc(ctx, jobId, opts.language);
  const res = await runPrompt(interviewPrepPrompt, input, { userId: ctx.userId, context });
  const out = res.data;
  const questions = out.questions
    .filter((q) => q.question.trim() && q.answer.trim())
    .slice(0, 15)
    .map((q) => ({ question: q.question.trim(), category: q.category, why: q.why.trim(), answer: q.answer.trim(), basedOn: q.basedOn?.trim() || null }));
  if (!questions.length) throw new AppError("AI_INVALID_OUTPUT", "Claude returned no interview questions. Please try again.");
  const record: InterviewPrepRecord = {
    v: 1,
    language: input.language,
    questions,
    questionsToAsk: strings(out.questionsToAsk, 6),
    tips: strings(out.tips, 6),
    generatedAt: new Date().toISOString(),
  };
  await db.jobOpportunity.update({ where: { id: job.id }, data: { interviewPrep: record as unknown as Prisma.InputJsonValue } });
  await audit({ userId: ctx.userId, action: "career.interview_prepared", entityType: "JobOpportunity", entityId: job.id, metadata: { questions: questions.length, usageId: res.usageId } });
  const text = questions.map((q) => q.answer).join("\n");
  return { placeholders: findPlaceholders(text), notes: [] };
}
