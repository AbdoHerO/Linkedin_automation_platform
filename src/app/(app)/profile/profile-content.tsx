import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { features } from "@/lib/env";
import { AppError } from "@/lib/errors";
import {
  PROFILE_FIELDS,
  RECOMMENDATION_REQUEST_TEMPLATE,
  getLatestProfileAnalysis,
  getProfile,
  getProfileAnalysis,
  listProfileAnalyses,
  toAnalysisView,
  type ProfileField,
} from "@/services/profile";

import { ProfileWorkspace } from "./profile-workspace";

export async function ProfileContent({ searchParams }: { searchParams: PageProps<"/profile">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const [profile, history, settings] = await Promise.all([
    getProfile(user.id),
    listProfileAnalyses(user.id, 30),
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
  ]);

  let row = null;
  if (typeof params.analysis === "string" && params.analysis) {
    try {
      row = await getProfileAnalysis(user.id, params.analysis);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
    }
  }
  row ??= await getLatestProfileAnalysis(user.id);

  const values = Object.fromEntries(PROFILE_FIELDS.map((field) => [field, profile?.[field] ?? ""])) as Record<ProfileField, string>;
  return (
    <ProfileWorkspace
      profile={values}
      profileSavedAt={profile?.updatedAt.toISOString() ?? null}
      analysis={row ? toAnalysisView(row) : null}
      history={history.map((h) => ({ id: h.id, createdAt: h.createdAt.toISOString(), score: h.score, rescore: h.rescore }))}
      defaultLanguage={settings?.defaultLanguage ?? "EN"}
      aiConfigured={features.anthropic()}
      recommendationTemplate={RECOMMENDATION_REQUEST_TEMPLATE}
    />
  );
}
