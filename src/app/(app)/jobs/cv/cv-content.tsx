import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { EXPERIENCE_LEVELS, WORK_MODE_PREFERENCES, type ExperienceLevel, type WorkModePreference } from "@/lib/jobs/shared";
import { CV_MAX_CHARS, CV_MIN_CHARS, CV_PDF_MAX_BYTES, getCareerProfile, parseCvAnalysis } from "@/services/career";

import { CvWorkspace, type CvView } from "./cv-workspace";

export async function CvContent() {
  const user = await requireUser();
  const profile = await getCareerProfile(user.id);
  const level = profile?.experienceLevel;
  const workMode = profile?.workModePreference;

  const view: CvView = {
    fileName: profile?.cvFileName ?? null,
    chars: profile?.cvText?.length ?? 0,
    analyzedAt: profile?.analyzedAt?.toISOString() ?? null,
    analysis: parseCvAnalysis(profile?.analysis),
    targets: {
      targetRoles: profile?.targetRoles ?? [],
      targetLocations: profile?.targetLocations ?? [],
      workModePreference: workMode && (WORK_MODE_PREFERENCES as readonly string[]).includes(workMode) ? (workMode as WorkModePreference) : "ANY",
      salaryMin: profile?.salaryMin ?? null,
      salaryCurrency: profile?.salaryCurrency ?? null,
      experienceLevel: level && (EXPERIENCE_LEVELS as readonly string[]).includes(level) ? (level as ExperienceLevel) : null,
    },
    targetsSavedAt: profile?.updatedAt.toISOString() ?? null,
  };

  return <CvWorkspace cv={view} aiConfigured={features.anthropic()} limits={{ minChars: CV_MIN_CHARS, maxChars: CV_MAX_CHARS, pdfMaxBytes: CV_PDF_MAX_BYTES }} />;
}
