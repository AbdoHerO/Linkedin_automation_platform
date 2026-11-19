"use client";

import { Gauge, LoaderCircle, Save, ShieldCheck, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { isRtlLanguage, LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { EmptyState } from "@/components/app/states";
import { HistoryList, type AnalysisHistoryItem } from "@/components/profile/history-list";
import { ProfileForm } from "@/components/profile/profile-form";
import { RescoreCard } from "@/components/profile/rescore-card";
import { RewritesPanel } from "@/components/profile/rewrites-panel";
import { ScoreCard } from "@/components/profile/score-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useServerAction } from "@/hooks/use-server-action";
import type { ProfileAnalysisView, ProfileField } from "@/services/profile";

import { acceptProfileSectionAction, saveProfileAction, scoreProfileAction } from "./actions";

export function ProfileWorkspace({
  profile,
  profileSavedAt,
  analysis,
  history,
  defaultLanguage,
  aiConfigured,
  recommendationTemplate,
}: {
  profile: Record<ProfileField, string>;
  profileSavedAt: string | null;
  analysis: ProfileAnalysisView | null;
  history: AnalysisHistoryItem[];
  defaultLanguage: string;
  aiConfigured: boolean;
  recommendationTemplate: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState(profile);
  const [syncedAt, setSyncedAt] = useState(profileSavedAt);
  if (profileSavedAt !== syncedAt) {
    // The stored profile changed (saved, or a rewrite was accepted): adopt the server copy.
    setSyncedAt(profileSavedAt);
    setValues(profile);
  }
  const [tab, setTab] = useState(analysis ? "score" : "profile");
  const [language, setLanguage] = useState(analysis?.language ?? defaultLanguage);

  const dirty = (Object.keys(values) as ProfileField[]).some((field) => values[field] !== profile[field]);
  const hasBasics = Boolean(values.headline.trim() || values.about.trim());

  const save = useServerAction(saveProfileAction, { success: "Profile saved (in this app only)." });
  const score = useServerAction(scoreProfileAction, {
    success: (d) => `Scored ${d.score}/100. Honest estimate after the rewrites: ${d.rescore}/100.`,
    onSuccess: (d) => {
      setTab("score");
      router.push(`/profile?analysis=${d.analysisId}`);
    },
  });
  const accept = useServerAction(acceptProfileSectionAction, {
    success: "Saved to your stored profile. LinkedIn is unchanged: paste it there yourself.",
  });

  const runScore = async () => {
    if (dirty) {
      const saved = await save.run(values);
      if (!saved.ok) return;
    }
    await score.run({ language: language as "EN" });
  };

  const dir = isRtlLanguage(language) ? "rtl" : "ltr";

  return (
    <div className="space-y-4">
      <Alert>
        <ShieldCheck />
        <AlertTitle>Your profile is never changed automatically</AlertTitle>
        <AlertDescription>
          LinkedIn offers no supported API to edit a member profile. Everything here is copy-ready text: you paste each section into LinkedIn yourself. &quot;Accept&quot; only updates
          the copy stored in this app.
        </AlertDescription>
      </Alert>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="profile">Your profile</TabsTrigger>
          <TabsTrigger value="score">Score and rewrites</TabsTrigger>
          <TabsTrigger value="history">History ({history.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-4 pt-2">
          <ProfileForm values={values} dir="auto" onChange={(field, value) => setValues((prev) => ({ ...prev, [field]: value }))} />
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 p-3 backdrop-blur">
            <PendingButton variant="outline" pending={save.pending} disabled={!dirty} onClick={() => save.run(values)}>
              <Save /> Save profile
            </PendingButton>
            <div className="w-44">
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </div>
            <Button disabled={!aiConfigured || !hasBasics || score.pending || save.pending} onClick={runScore}>
              {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />} Score my profile
            </Button>
            <span className="text-xs text-muted-foreground">
              {!aiConfigured
                ? "Add ANTHROPIC_API_KEY to score with Claude."
                : !hasBasics
                  ? "Paste at least your headline and about."
                  : dirty
                    ? "Unsaved changes are saved first."
                    : "Takes up to a minute: 12 items scored, then rewrites and a re-score."}
            </span>
          </div>
        </TabsContent>

        <TabsContent value="score" className="space-y-6 pt-2">
          {analysis ? (
            <>
              {analysis.rewrites === null ? (
                <Alert>
                  <TriangleAlert />
                  <AlertTitle>Rewrites unavailable</AlertTitle>
                  <AlertDescription>This analysis was stored in an older format. Score the profile again for copy-ready rewrites.</AlertDescription>
                </Alert>
              ) : null}
              <ScoreCard analysis={analysis} />
              <RewritesPanel
                analysis={analysis}
                current={profile}
                dir={dir}
                accepting={accept.pending}
                onAccept={(section, text) => accept.run({ analysisId: analysis.id, section, text })}
              />
              <RescoreCard analysis={analysis} recommendationTemplate={recommendationTemplate} />
            </>
          ) : (
            <EmptyState
              icon={Gauge}
              title="No score yet"
              description="Paste your profile sections, save, then press “Score my profile”. Most first-pass profiles land in the 30s and 40s; that is the point."
              action={
                <Button variant="outline" onClick={() => setTab("profile")}>
                  Paste my profile
                </Button>
              }
            />
          )}
        </TabsContent>

        <TabsContent value="history" className="pt-2">
          <HistoryList items={history} selectedId={analysis?.id ?? null} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
