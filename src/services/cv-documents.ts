import "server-only";

import { audit } from "@/lib/audit";
import { cvPdfFileName, renderCvPdf, type CvPhoto } from "@/lib/cv/cv-pdf";
import { detectImageMime } from "@/lib/cv/photo";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";

/**
 * PDF CVs in the owner's own simple, standard layout (see src/lib/cv/cv-pdf.ts): the master CV from Jobs → My CV,
 * and the CV tailored by Claude for each job (in the language chosen when it was written). An optional photo is
 * printed at the top right.
 */

export const CV_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

export async function getCvPhoto(userId: string): Promise<CvPhoto | null> {
  const row = await db.careerProfile.findUnique({ where: { userId }, select: { cvPhoto: true, cvPhotoMime: true } });
  if (!row?.cvPhoto || (row.cvPhotoMime !== "image/jpeg" && row.cvPhotoMime !== "image/png")) return null;
  return { data: new Uint8Array(row.cvPhoto), mime: row.cvPhotoMime };
}

export async function hasCvPhoto(userId: string): Promise<boolean> {
  const row = await db.careerProfile.findUnique({ where: { userId }, select: { cvPhotoMime: true } });
  return Boolean(row?.cvPhotoMime);
}

export async function setCvPhoto(userId: string, bytes: Uint8Array) {
  if (!bytes.length) throw new AppError("VALIDATION", "Choose a photo.");
  if (bytes.length > CV_PHOTO_MAX_BYTES) throw new AppError("VALIDATION", "The photo is larger than 2 MB. Use a smaller JPEG or PNG.");
  const mime = detectImageMime(bytes);
  if (!mime) throw new AppError("VALIDATION", "Use a JPEG or PNG photo.");
  const data = Buffer.from(bytes);
  await db.careerProfile.upsert({
    where: { userId },
    create: { userId, cvPhoto: data, cvPhotoMime: mime },
    update: { cvPhoto: data, cvPhotoMime: mime },
  });
  await audit({ userId, action: "career.cv_photo_saved", entityType: "CareerProfile", metadata: { bytes: bytes.length, mime } });
  return { mime, bytes: bytes.length };
}

export async function removeCvPhoto(userId: string) {
  await db.careerProfile.updateMany({ where: { userId }, data: { cvPhoto: null, cvPhotoMime: null } });
  await audit({ userId, action: "career.cv_photo_removed", entityType: "CareerProfile" });
  return { removed: true };
}

/** The master CV (Jobs → My CV) as a PDF. */
export async function buildMasterCvPdf(userId: string, opts: { photo?: boolean } = {}) {
  const profile = await db.careerProfile.findUnique({ where: { userId }, select: { cvText: true } });
  const markdown = profile?.cvText?.trim();
  if (!markdown) throw new AppError("NOT_FOUND", "Add your CV first (Jobs → My CV).");
  const photo = opts.photo === false ? null : await getCvPhoto(userId);
  return { pdf: renderCvPdf(markdown, { photo }), fileName: cvPdfFileName(markdown) };
}

/** The CV tailored for one job as a PDF (the saved version, in the language it was written in). */
export async function buildJobCvPdf(userId: string, jobId: string, opts: { photo?: boolean } = {}) {
  const job = await db.jobOpportunity.findFirst({ where: { id: jobId, userId }, select: { tailoredCv: true, company: true, title: true } });
  if (!job) throw notFound("Job");
  const markdown = job.tailoredCv?.trim();
  if (!markdown) throw new AppError("NOT_FOUND", "Write the tailored CV for this job first.");
  const photo = opts.photo === false ? null : await getCvPhoto(userId);
  return { pdf: renderCvPdf(markdown, { photo, title: `${job.title}${job.company ? ` - ${job.company}` : ""}` }), fileName: cvPdfFileName(markdown, job.company) };
}
