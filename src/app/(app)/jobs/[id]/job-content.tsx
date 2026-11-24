import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { formatSalary, parseInterviewPrep, parseMatchAnalysis, safeHttpUrl } from "@/lib/jobs/shared";
import { getCareerProfile, getJob } from "@/services/career";
import { listEmails } from "@/services/email";
import { getGoogleStatus } from "@/services/google-connection";

import { JobDetail, type JobDetailView } from "./job-detail";
import { configured } from "@/lib/config/credentials";

export async function JobContent({ params }: { params: PageProps<"/jobs/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let job;
  try {
    job = await getJob(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  const [profile, settings, gmail, emails] = await Promise.all([
    getCareerProfile(user.id),
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    getGoogleStatus(user.id),
    listEmails(user.id, { jobId: id, take: 10 }),
  ]);

  const view: JobDetailView = {
    id: job.id,
    source: job.source,
    title: job.title,
    company: job.company,
    location: job.location,
    workMode: job.workMode,
    employmentType: job.employmentType,
    salary: formatSalary(job),
    postedAt: job.postedAt?.toISOString() ?? null,
    createdAt: job.createdAt.toISOString(),
    url: safeHttpUrl(job.url),
    applyUrl: safeHttpUrl(job.applyUrl),
    description: job.description,
    stage: job.stage,
    matchScore: job.matchScore,
    match: parseMatchAnalysis(job.matchAnalysis),
    appliedAt: job.appliedAt ? job.appliedAt.toISOString().slice(0, 10) : null,
    notes: job.notes,
    tailoredCv: job.tailoredCv,
    coverLetter: job.coverLetter,
    interviewPrep: parseInterviewPrep(job.interviewPrep),
    emails: emails.map((e) => ({ id: e.id, to: e.to, subject: e.subject, status: e.status, createdAt: e.createdAt.toISOString(), attachments: e.attachmentNames })),
  };

  return (
    <JobDetail
      job={view}
      hasCv={Boolean(profile?.cvText?.trim())}
      aiConfigured={(await configured.anthropic(user.id))}
      defaultLanguage={settings?.defaultLanguage ?? "EN"}
      gmail={{ fromEmail: gmail.canSend ? gmail.email : null, ownerName: user.name }}
    />
  );
}
