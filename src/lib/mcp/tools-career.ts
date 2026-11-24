import "server-only";

import { z } from "zod";

import { optimizeProfile } from "@/agents/profile-agent";
import { AppError } from "@/lib/errors";
import { DATE_POSTED, EMPLOYMENT_TYPES, EXPERIENCE_LEVELS, JOB_SORTS, JOB_STAGES, STAGE_FILTERS, WORK_MODE_PREFERENCES } from "@/lib/jobs/shared";
import {
  analyzeCv,
  deleteJob,
  getCareerProfile,
  getJob,
  listJobs,
  prepareInterview,
  saveCareerTargets,
  saveJobDocument,
  scoreJobs,
  scoreUnscoredJobs,
  setJobStage,
  updateJobTracking,
  writeCoverLetter,
  writeTailoredCv,
} from "@/services/career";
import { addJobFromText, addJobFromUrl, findJobs } from "@/services/job-search";
import { getLatestProfileAnalysis, getProfile, PROFILE_FIELDS, saveProfile, type ProfileField } from "@/services/profile";
import { deleteStory, generateVoiceProfile, getVoiceProfile, listStories, saveStory, saveVoiceProfile, type VoiceFieldsInput } from "@/services/settings";

import { defineTool } from "./define";

const id = z.string().trim().min(1).max(64);
const language = z.enum(["EN", "FR", "AR", "DARIJA"]);
const list = (max: number, len: number) => z.array(z.string().trim().max(len)).max(max);

export const CAREER_TOOLS = [
  // ------------------------------------------------------------------ voice
  defineTool({
    name: "get_voice_profile",
    title: "Get my voice profile",
    description: "The owner's writing voice used by every writer: voice.md, tone, sentence length, vocabulary to use and avoid, positions, audience, background, emoji and contraction habits, off-limits topics.",
    scope: "read",
    input: {},
    run: (ctx) => getVoiceProfile(ctx.userId),
  }),
  defineTool({
    name: "update_voice_profile",
    title: "Update my voice profile",
    description: "Change any voice field; fields you omit keep their value. voiceMarkdown is the full voice.md (max 20,000 characters).",
    scope: "write",
    input: {
      voiceMarkdown: z.string().max(20_000).optional(),
      tone: z.string().max(200).nullable().optional(),
      sentenceLength: z.string().max(100).nullable().optional(),
      preferredVocabulary: list(60, 80).optional(),
      wordsToAvoid: list(60, 80).optional(),
      languagePreferences: list(10, 40).optional(),
      professionalBackground: z.string().max(2000).nullable().optional(),
      targetAudience: z.string().max(500).nullable().optional(),
      brandingObjectives: z.string().max(1000).nullable().optional(),
      whatISell: z.string().max(500).nullable().optional(),
      emojiPolicy: z.string().max(100).nullable().optional(),
      contractions: z.string().max(100).nullable().optional(),
      positions: list(30, 300).optional(),
      offLimits: z.string().max(2000).nullable().optional(),
      proofPoints: list(30, 300).optional(),
    },
    async run(ctx, a) {
      const cur = await getVoiceProfile(ctx.userId);
      const merged: VoiceFieldsInput = {
        voiceMarkdown: a.voiceMarkdown ?? cur?.voiceMarkdown ?? "",
        tone: a.tone !== undefined ? a.tone : (cur?.tone ?? null),
        sentenceLength: a.sentenceLength !== undefined ? a.sentenceLength : (cur?.sentenceLength ?? null),
        preferredVocabulary: a.preferredVocabulary ?? cur?.preferredVocabulary ?? [],
        wordsToAvoid: a.wordsToAvoid ?? cur?.wordsToAvoid ?? [],
        languagePreferences: a.languagePreferences ?? cur?.languagePreferences ?? [],
        professionalBackground: a.professionalBackground !== undefined ? a.professionalBackground : (cur?.professionalBackground ?? null),
        targetAudience: a.targetAudience !== undefined ? a.targetAudience : (cur?.targetAudience ?? null),
        brandingObjectives: a.brandingObjectives !== undefined ? a.brandingObjectives : (cur?.brandingObjectives ?? null),
        whatISell: a.whatISell !== undefined ? a.whatISell : (cur?.whatISell ?? null),
        emojiPolicy: a.emojiPolicy !== undefined ? a.emojiPolicy : (cur?.emojiPolicy ?? null),
        contractions: a.contractions !== undefined ? a.contractions : (cur?.contractions ?? null),
        positions: a.positions ?? cur?.positions ?? [],
        offLimits: a.offLimits !== undefined ? a.offLimits : (cur?.offLimits ?? null),
        proofPoints: a.proofPoints ?? cur?.proofPoints ?? [],
      };
      return saveVoiceProfile(ctx.userId, merged);
    },
  }),
  defineTool({
    name: "build_voice_from_posts",
    policy: "GENERATE_CONTENT",
    title: "Rebuild my voice from my posts",
    description: "Claude reads 3 to 8 of the owner's own LinkedIn posts and writes a new voice.md (saved, replacing the previous one). Optional answers: professionalBackground, targetAudience, brandingObjectives, whatISell, languagePreferences (comma-separated). Uses the AI budget.",
    scope: "write",
    input: { samples: z.array(z.string().max(6000)).min(3).max(8), answers: z.record(z.string(), z.string().max(1000)).default({}) },
    async run(ctx, a) {
      const res = await generateVoiceProfile(ctx.userId, a);
      return { version: res.profile.version, voiceMarkdown: res.profile.voiceMarkdown, gaps: res.gaps };
    },
  }),
  // ------------------------------------------------------------------ career facts (story bank)
  defineTool({
    name: "list_career_facts",
    title: "List my career facts",
    description: "The owner's real roles, results with numbers (receipts), turning points, lessons (scars) and positions. Posts, CVs, cover letters and interview answers are built only from these and the CV.",
    scope: "read",
    input: {},
    run: (ctx) => listStories(ctx.userId),
  }),
  defineTool({
    name: "save_career_fact",
    title: "Add or update a career fact",
    description: "kind: ROLE, RECEIPT (a result with a number), TURNING_POINT, SCAR (a lesson from a mistake) or POSITION (an opinion held). Pass id to update an existing fact. Only record what is true.",
    scope: "write",
    input: {
      id: id.optional(),
      kind: z.enum(["ROLE", "RECEIPT", "TURNING_POINT", "SCAR", "POSITION"]),
      title: z.string().trim().min(1).max(200),
      body: z.string().trim().min(1).max(4000),
      numbers: z.string().max(500).nullable().optional(),
      tags: z.array(z.string().max(40)).max(10).optional(),
    },
    async run(ctx, { id: factId, ...fact }) {
      await saveStory(ctx.userId, fact, factId);
      return { saved: true, facts: await listStories(ctx.userId) };
    },
  }),
  defineTool({
    name: "delete_career_fact",
    title: "Delete a career fact",
    description: "Delete one career fact by id.",
    scope: "write",
    input: { id },
    annotations: { destructiveHint: true },
    async run(ctx, a) {
      await deleteStory(ctx.userId, a.id);
      return { deleted: a.id };
    },
  }),
  // ------------------------------------------------------------------ LinkedIn profile (copy kept in the app)
  defineTool({
    name: "get_linkedin_profile",
    title: "My profile text and latest analysis",
    description: "The copy of the owner's LinkedIn profile kept in the app (headline, about, experience…) and the latest Analyze My Profile result (score /100, honest estimate after rewrites, missing keywords, suggested rewrites). LinkedIn has no API to edit a profile: rewrites are pasted by the owner.",
    scope: "read",
    input: {},
    async run(ctx) {
      const [profile, analysis] = await Promise.all([getProfile(ctx.userId), getLatestProfileAnalysis(ctx.userId)]);
      return { profile, analysis };
    },
  }),
  defineTool({
    name: "update_linkedin_profile_text",
    title: "Update my profile text (in the app)",
    description: `Update the app's copy of the profile sections, used by Analyze My Profile. Fields: ${PROFILE_FIELDS.join(", ")}. This does not change LinkedIn.`,
    scope: "write",
    input: { fields: z.record(z.string(), z.string().max(20_000).nullable()) },
    async run(ctx, a) {
      const unknown = Object.keys(a.fields).filter((k) => !(PROFILE_FIELDS as readonly string[]).includes(k));
      if (unknown.length) throw new AppError("VALIDATION", `Unknown profile fields: ${unknown.join(", ")}`);
      return saveProfile(ctx.userId, a.fields as Partial<Record<ProfileField, string | null>>);
    },
  }),
  defineTool({
    name: "analyze_profile",
    policy: "GENERATE_CONTENT",
    title: "Analyze my profile",
    description: "Score the saved profile text out of 100 against the target roles, list missing keywords and write improved headline / about / experience. Uses the AI budget (up to a minute).",
    scope: "write",
    input: { language: language.optional() },
    run: (ctx, a) => optimizeProfile({ userId: ctx.userId }, { language: a.language }),
  }),
  // ------------------------------------------------------------------ CV and targets
  defineTool({
    name: "get_cv",
    title: "My CV and job targets",
    description: "The CV text the app keeps (never the file), Claude's reading of it (skills, roles, level, strengths, gaps, suggested roles) and what the owner is looking for (roles, locations, work mode, minimum salary, level).",
    scope: "read",
    input: {},
    run: (ctx) => getCareerProfile(ctx.userId),
  }),
  defineTool({
    name: "set_cv",
    policy: "GENERATE_CONTENT",
    title: "Replace my CV",
    description: "Give the full CV as text (at least 200 characters). Claude reads it; it replaces the previous CV and its reading. Targets not set yet are prefilled. Uses the AI budget.",
    scope: "write",
    input: { text: z.string().min(200).max(30_000) },
    run: (ctx, a) => analyzeCv({ userId: ctx.userId }, { text: a.text }),
  }),
  defineTool({
    name: "set_job_targets",
    title: "Set what I am looking for",
    description: "Target roles and locations (up to 10 each), work mode (ANY, REMOTE, HYBRID, ONSITE), minimum yearly salary with currency (e.g. MAD, EUR), experience level (entry, junior, mid, senior, lead). Used for job search and match scores.",
    scope: "write",
    input: {
      targetRoles: z.array(z.string().max(100)).max(10),
      targetLocations: z.array(z.string().max(100)).max(10),
      workModePreference: z.enum(WORK_MODE_PREFERENCES),
      salaryMin: z.number().int().min(0).max(100_000_000).nullable(),
      salaryCurrency: z.string().trim().max(8).nullable(),
      experienceLevel: z.enum(EXPERIENCE_LEVELS).nullable(),
    },
    run: (ctx, a) => saveCareerTargets(ctx.userId, a),
  }),
  // ------------------------------------------------------------------ jobs
  defineTool({
    name: "search_jobs",
    policy: "GENERATE_CONTENT",
    title: "Search live jobs (JSearch)",
    description: "One search of live job postings (Google for Jobs via JSearch; needs a JSearch key in Settings → API keys): up to 10 jobs, saved to the list and scored against the CV. country is an ISO code like ma or fr. datePosted: all, month, week, 3days, today.",
    scope: "write",
    input: {
      query: z.string().trim().min(2).max(200),
      location: z.string().trim().max(200).nullable().optional(),
      country: z.string().trim().length(2).nullable().optional(),
      workMode: z.enum(WORK_MODE_PREFERENCES).default("ANY"),
      minSalary: z.number().int().min(0).max(100_000_000).nullable().optional(),
      salaryCurrency: z.string().trim().max(8).nullable().optional(),
      experienceLevel: z.enum(EXPERIENCE_LEVELS).nullable().optional(),
      employmentType: z.enum(EMPLOYMENT_TYPES).nullable().optional(),
      datePosted: z.enum(DATE_POSTED).default("week"),
    },
    run: (ctx, a) => findJobs({ userId: ctx.userId }, { ...a, country: a.country?.toLowerCase() ?? null }),
  }),
  defineTool({
    name: "add_job",
    policy: "GENERATE_CONTENT",
    title: "Add a job (ad text or public link)",
    description: "Add one job ad: paste its full text, or give a public link (LinkedIn and other login-walled sites are refused: copy the ad text instead). Claude extracts the title, company, location, work mode and salary, then scores it against the CV.",
    scope: "write",
    input: { text: z.string().max(60_000).optional(), url: z.string().trim().max(2000).optional() },
    async run(ctx, a) {
      if (a.text?.trim()) return addJobFromText({ userId: ctx.userId }, { text: a.text, url: a.url ?? null });
      if (a.url) return addJobFromUrl({ userId: ctx.userId }, a.url);
      throw new AppError("VALIDATION", "Give the ad text or its link.");
    },
  }),
  defineTool({
    name: "list_jobs",
    title: "List my jobs",
    description: "Jobs in the tracker with their match score. stage: ALL, NEW, SAVED, APPLIED, INTERVIEW, OFFER, REJECTED, DISMISSED. sort: score or newest.",
    scope: "read",
    input: { stage: z.enum(STAGE_FILTERS).default("ALL"), sort: z.enum(JOB_SORTS).default("score") },
    async run(ctx, a) {
      const jobs = await listJobs(ctx.userId, { stage: a.stage, sort: a.sort });
      return jobs.map((j) => {
        const { description, tailoredCv, coverLetter, interviewPrep, ...rest } = j as typeof j & Record<string, unknown>;
        return { ...rest, hasDescription: Boolean(description), hasTailoredCv: Boolean(tailoredCv), hasCoverLetter: Boolean(coverLetter), hasInterviewPrep: Boolean(interviewPrep) };
      });
    },
  }),
  defineTool({
    name: "get_job",
    title: "Get a job",
    description: "One job with the full ad, the match analysis (score, strengths, gaps, missing keywords, advice), stage, applied date, notes, apply link, and the tailored CV / cover letter / interview prep when written.",
    scope: "read",
    input: { jobId: id },
    run: (ctx, a) => getJob(ctx.userId, a.jobId),
  }),
  defineTool({
    name: "score_jobs",
    policy: "GENERATE_CONTENT",
    title: "Score jobs against my CV",
    description: "Score the given jobs (max 10), or, when jobIds is omitted, the newest unscored ones. Uses the AI budget.",
    scope: "write",
    input: { jobIds: z.array(id).min(1).max(10).optional() },
    run: (ctx, a) => (a.jobIds ? scoreJobs({ userId: ctx.userId }, a.jobIds) : scoreUnscoredJobs({ userId: ctx.userId })),
  }),
  defineTool({
    name: "set_job_stage",
    title: "Move a job in the tracker",
    description:
      "Stages: SAVED, APPLIED, INTERVIEW, OFFER, REJECTED, DISMISSED. The app cannot send an application to an employer: apply on the employer's site (get_job gives applyUrl) and then record it here as APPLIED (the applied date is set automatically).",
    scope: "write",
    input: { jobId: id, stage: z.enum(JOB_STAGES) },
    run: (ctx, a) => setJobStage(ctx.userId, a.jobId, a.stage),
  }),
  defineTool({
    name: "update_job_notes",
    title: "Update job notes / applied date",
    description: "Private notes on a job (contacts, interview times…) and/or the date you applied (YYYY-MM-DD, or null to clear).",
    scope: "write",
    input: { jobId: id, notes: z.string().max(10_000).nullable().optional(), appliedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() },
    run: (ctx, a) =>
      updateJobTracking(ctx.userId, a.jobId, { notes: a.notes, appliedAt: a.appliedOn === undefined ? undefined : a.appliedOn === null ? null : new Date(`${a.appliedOn}T12:00:00Z`) }),
  }),
  defineTool({
    name: "write_tailored_cv",
    policy: "GENERATE_CONTENT",
    title: "Write a CV tailored to a job",
    description: "Markdown CV built only from the CV and career facts, ordered for this job. Unknown facts become {{placeholders}}. Saved on the job. Uses the AI budget.",
    scope: "write",
    input: { jobId: id, language: language.optional() },
    async run(ctx, a) {
      const res = await writeTailoredCv({ userId: ctx.userId }, a.jobId, { language: a.language });
      const job = await getJob(ctx.userId, a.jobId);
      return { ...res, markdown: job.tailoredCv };
    },
  }),
  defineTool({
    name: "write_cover_letter",
    policy: "GENERATE_CONTENT",
    title: "Write a cover letter for a job",
    description: "Cover letter in the owner's voice from real facts only; unknown facts become {{placeholders}}. Saved on the job. Uses the AI budget.",
    scope: "write",
    input: { jobId: id, language: language.optional() },
    async run(ctx, a) {
      const res = await writeCoverLetter({ userId: ctx.userId }, a.jobId, { language: a.language });
      const job = await getJob(ctx.userId, a.jobId);
      return { ...res, markdown: job.coverLetter };
    },
  }),
  defineTool({
    name: "prepare_interview",
    policy: "GENERATE_CONTENT",
    title: "Prepare an interview for a job",
    description: "Likely questions with suggested answers from the owner's real stories, questions to ask and tips. Saved on the job. Uses the AI budget.",
    scope: "write",
    input: { jobId: id, language: language.optional() },
    async run(ctx, a) {
      const res = await prepareInterview({ userId: ctx.userId }, a.jobId, { language: a.language });
      const job = await getJob(ctx.userId, a.jobId);
      return { ...res, interviewPrep: job.interviewPrep };
    },
  }),
  defineTool({
    name: "save_job_document",
    title: "Save an edited CV or cover letter",
    description: "Replace the tailored CV (field tailoredCv) or the cover letter (field coverLetter) of a job with your edited Markdown.",
    scope: "write",
    input: { jobId: id, field: z.enum(["tailoredCv", "coverLetter"]), text: z.string().max(40_000) },
    run: (ctx, a) => saveJobDocument(ctx.userId, a.jobId, a.field, a.text),
  }),
  defineTool({
    name: "delete_job",
    title: "Delete a job",
    description: "Remove a job from the tracker (a later search never brings it back).",
    scope: "write",
    input: { jobId: id },
    annotations: { destructiveHint: true },
    run: (ctx, a) => deleteJob(ctx.userId, a.jobId),
  }),
];
