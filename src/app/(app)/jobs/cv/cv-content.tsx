import { Em, PageTitle } from "@/components/app/kit";
import { requireUser } from "@/lib/auth/session";
import { EXPERIENCE_LEVELS, WORK_MODE_PREFERENCES, type ExperienceLevel, type WorkModePreference } from "@/lib/jobs/shared";
import { CV_MAX_CHARS, CV_MIN_CHARS, CV_PDF_MAX_BYTES, getCareerProfile, parseCvAnalysis, type CvAnalysis } from "@/services/career";

import { JobsNav } from "../jobs-nav";
import { CvWorkspace, type CvView } from "./cv-workspace";
import { LEVEL_SHORT } from "./levels";
import { configured } from "@/lib/config/credentials";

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
    hasPhoto: Boolean(profile?.cvPhotoMime),
  };

  return (
    <div className="space-y-6">
      <PageTitle title="My CV" subtitle={<Subtitle analysis={view.analysis} hasCv={view.chars > 0} />} actions={<JobsNav active="cv" />} />
      <CvWorkspace cv={view} aiConfigured={(await configured.anthropic(user.id))} limits={{ minChars: CV_MIN_CHARS, maxChars: CV_MAX_CHARS, pdfMaxBytes: CV_PDF_MAX_BYTES }} />
    </div>
  );
}

function Subtitle({ analysis, hasCv }: { analysis: CvAnalysis | null; hasCv: boolean }) {
  if (!analysis) return <>{hasCv ? "Saved, not read yet" : "Add it once: every score and document uses only its facts"}</>;
  return (
    <>
      <Em>{LEVEL_SHORT[analysis.seniority]}</Em>
      {analysis.yearsOfExperience !== null ? <> · about {analysis.yearsOfExperience} years</> : null}
      {analysis.skills.length ? (
        <>
          {" · "}
          <Em tone="green">{analysis.skills.length} skills</Em>
        </>
      ) : null}
    </>
  );
}
