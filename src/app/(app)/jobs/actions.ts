"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import { DATE_POSTED, EMPLOYMENT_TYPES, EXPERIENCE_LEVELS, JOB_STAGES, WORK_MODE_PREFERENCES } from "@/lib/jobs/shared";
import {
  CV_MAX_CHARS,
  CV_PDF_MAX_BYTES,
  analyzeCv,
  deleteJob,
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
import { CV_PHOTO_MAX_BYTES, removeCvPhoto, setCvPhoto } from "@/services/cv-documents";
import { AD_MAX_CHARS, addJobFromText, addJobFromUrl, findJobs } from "@/services/job-search";

/**
 * Jobs section Server Actions. Each one re-checks the session through runAction, validates its input
 * with zod and passes only ids + changes to the services, which scope every query by the user's id.
 */

const idSchema = z.string().trim().min(1).max(64);
const languageSchema = z.enum(["EN", "FR", "AR", "DARIJA"]).optional();

// ---------------------------------------------------------------------------------------------
// My CV
// ---------------------------------------------------------------------------------------------

const PDF_MAGIC = "%PDF-";

/**
 * "Analyze my CV". The form carries either `file` (a PDF, read by Claude directly) or `text`
 * (pasted, or a .txt file read in the browser). The PDF itself is never stored.
 */
export async function analyzeCvAction(form: FormData) {
  return runAction(async (user) => {
    const file = form.get("file");
    if (file instanceof File && file.size > 0) {
      if (file.size > CV_PDF_MAX_BYTES) throw new AppError("VALIDATION", "PDFs up to 3.5 MB can be read. Export a lighter PDF or paste the text of your CV.");
      const bytes = Buffer.from(await file.arrayBuffer());
      if (bytes.subarray(0, PDF_MAGIC.length).toString("latin1") !== PDF_MAGIC) {
        throw new AppError("VALIDATION", "That file is not a PDF. Upload a PDF or a .txt file, or paste the text of your CV.");
      }
      const fileName = z.string().trim().max(255).catch("cv.pdf").parse(file.name) || "cv.pdf";
      return analyzeCv({ userId: user.id }, { pdf: { base64: bytes.toString("base64"), fileName, sizeBytes: file.size } });
    }
    const text = z
      .string()
      .max(CV_MAX_CHARS * 2, "That text is too long for a CV.")
      .parse(typeof form.get("text") === "string" ? form.get("text") : "");
    return analyzeCv({ userId: user.id }, { text });
  });
}

/** "Photo for the PDF CV": JPEG or PNG up to 2 MB, checked by its content (not its name or declared type). */
export async function uploadCvPhotoAction(form: FormData) {
  return runAction(
    async (user) => {
      const file = form.get("photo");
      if (!(file instanceof File) || file.size === 0) throw new AppError("VALIDATION", "Choose a photo.");
      if (file.size > CV_PHOTO_MAX_BYTES) throw new AppError("VALIDATION", "The photo is larger than 2 MB. Use a smaller JPEG or PNG.");
      return setCvPhoto(user.id, new Uint8Array(await file.arrayBuffer()));
    },
    { message: "Photo saved. It appears at the top right of your PDF CVs." },
  );
}

export async function removeCvPhotoAction() {
  return runAction(async (user) => removeCvPhoto(user.id), { message: "Photo removed." });
}

const listSchema = z.array(z.string().max(200)).max(30);

const targetsSchema = z.object({
  targetRoles: listSchema,
  targetLocations: listSchema,
  workModePreference: z.enum(WORK_MODE_PREFERENCES),
  salaryMin: z.number().int().min(0).max(100_000_000).nullable(),
  salaryCurrency: z.string().trim().max(8).nullable(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).nullable(),
});

export async function saveTargetsAction(input: z.input<typeof targetsSchema>) {
  return runAction(async (user) => saveCareerTargets(user.id, targetsSchema.parse(input)));
}

// ---------------------------------------------------------------------------------------------
// Find and add jobs
// ---------------------------------------------------------------------------------------------

const searchSchema = z.object({
  query: z.string().trim().min(2, "Type a job title or keywords.").max(200),
  location: z.string().trim().max(200).nullable().optional(),
  country: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z]{2}$/, "Choose a country.")
    .nullable()
    .optional(),
  workMode: z.enum(WORK_MODE_PREFERENCES),
  minSalary: z.number().int().min(0).max(100_000_000).nullable().optional(),
  salaryCurrency: z.string().trim().max(8).nullable().optional(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).nullable().optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).nullable().optional(),
  datePosted: z.enum(DATE_POSTED),
});

export async function findJobsAction(input: z.input<typeof searchSchema>) {
  return runAction(async (user) => findJobs({ userId: user.id }, searchSchema.parse(input)));
}

export async function addJobFromTextAction(text: string) {
  return runAction(async (user) => {
    const data = z.string().max(AD_MAX_CHARS * 2, "That text is too long for one job ad.").parse(text);
    return addJobFromText({ userId: user.id }, { text: data });
  });
}

export async function addJobFromUrlAction(url: string) {
  return runAction(async (user) => {
    const data = z.string().trim().min(8, "Paste the link of the job ad.").max(2000).parse(url);
    return addJobFromUrl({ userId: user.id }, data);
  });
}

// ---------------------------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------------------------

/** "Score jobs": the newest unscored open jobs, capped per click. */
export async function scoreUnscoredJobsAction() {
  return runAction(async (user) => scoreUnscoredJobs({ userId: user.id }));
}

/** "Score this job" / "Score again" on one job. */
export async function scoreJobAction(jobId: string) {
  return runAction(async (user) => {
    const result = await scoreJobs({ userId: user.id }, [idSchema.parse(jobId)]);
    if (result.requested === 0) throw new AppError("NOT_FOUND", "Job not found.");
    if (result.scored === 0) throw new AppError("AI_INVALID_OUTPUT", result.error ?? "Claude returned no score for this job. Please try again.");
    return result;
  });
}

// ---------------------------------------------------------------------------------------------
// Tracker
// ---------------------------------------------------------------------------------------------

export async function setJobStageAction(jobId: string, stage: string) {
  return runAction(async (user) => setJobStage(user.id, idSchema.parse(jobId), z.enum(JOB_STAGES).parse(stage)));
}

const trackingSchema = z.object({
  notes: z.string().max(10_000).nullable().optional(),
  /** yyyy-mm-dd from a date input; null clears it. */
  appliedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
    .nullable()
    .optional(),
});

export async function updateJobTrackingAction(jobId: string, input: z.input<typeof trackingSchema>) {
  return runAction(async (user) => {
    const data = trackingSchema.parse(input);
    let appliedAt: Date | null | undefined = undefined;
    if (data.appliedAt === null) appliedAt = null;
    else if (data.appliedAt) {
      appliedAt = new Date(`${data.appliedAt}T12:00:00.000Z`);
      if (Number.isNaN(appliedAt.getTime())) throw new AppError("VALIDATION", "Use a valid date.");
      if (appliedAt.getTime() > Date.now() + 36 * 3600_000) throw new AppError("VALIDATION", "The applied date cannot be in the future.");
    }
    return updateJobTracking(user.id, idSchema.parse(jobId), { notes: data.notes, appliedAt });
  });
}

/** No route refresh: the job page no longer exists, the client navigates back to the list. */
export async function deleteJobAction(jobId: string) {
  return runAction(async (user) => deleteJob(user.id, idSchema.parse(jobId)), { refresh: false });
}

// ---------------------------------------------------------------------------------------------
// Per-job documents
// ---------------------------------------------------------------------------------------------

export async function writeTailoredCvAction(jobId: string, language?: string) {
  return runAction(async (user) => writeTailoredCv({ userId: user.id }, idSchema.parse(jobId), { language: languageSchema.parse(language) }));
}

export async function writeCoverLetterAction(jobId: string, language?: string) {
  return runAction(async (user) => writeCoverLetter({ userId: user.id }, idSchema.parse(jobId), { language: languageSchema.parse(language) }));
}

export async function prepareInterviewAction(jobId: string, language?: string) {
  return runAction(async (user) => prepareInterview({ userId: user.id }, idSchema.parse(jobId), { language: languageSchema.parse(language) }));
}

export async function saveJobDocumentAction(jobId: string, field: string, text: string) {
  return runAction(async (user) =>
    saveJobDocument(user.id, idSchema.parse(jobId), z.enum(["tailoredCv", "coverLetter"]).parse(field), z.string().max(40_000, "That document is too long.").parse(text)),
  );
}
