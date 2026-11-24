"use client";

import { CircleAlert, CircleCheck, ClipboardPaste, Gauge, LoaderCircle, Target } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { isRtlLanguage, LanguageSelect } from "@/components/app/form-controls";
import { HeroCard, Pill } from "@/components/app/kit";
import { HistoryList, type AnalysisHistoryItem } from "@/components/profile/history-list";
import { KeywordsCard } from "@/components/profile/keywords-card";
import { PdfImport } from "@/components/profile/pdf-import";
import { ProfileTextSheet } from "@/components/profile/profile-text-sheet";
import { RescoreCard } from "@/components/profile/rescore-card";
import { RewritesPanel } from "@/components/profile/rewrites-panel";
import { ScoreHero } from "@/components/profile/score-hero";
import { SectionScores } from "@/components/profile/section-scores";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";
import type { ProfileAnalysisView, ProfileField } from "@/services/profile";

import { acceptProfileSectionAction, saveProfileAction, scoreProfileAction } from "./actions";
import { ProfileHeader } from "./profile-header";

export function ProfileWorkspace({
  profile,
  profileSavedAt,
  analysis,
  history,
  defaultLanguage,
  aiConfigured,
  recommendationTemplate,
  targetRoles,
  pdfTitle,
}: {
  profile: Record<ProfileField, string>;
  profileSavedAt: string | null;
  analysis: ProfileAnalysisView | null;
  history: AnalysisHistoryItem[];
  defaultLanguage: string;
  aiConfigured: boolean;
  recommendationTemplate: string;
  /** From the CV analysis in Jobs (CareerProfile.targetRoles); empty when there is none. */
  targetRoles: string[];
  pdfTitle: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState(profile);
  const [syncedAt, setSyncedAt] = useState(profileSavedAt);
  if (profileSavedAt !== syncedAt) {
    // The stored profile changed (saved, or a rewrite was accepted): adopt the server copy.
    setSyncedAt(profileSavedAt);
    setValues(profile);
  }
  const [textOpen, setTextOpen] = useState(false);
  const [language, setLanguage] = useState(analysis?.language ?? defaultLanguage);

  const fields = Object.keys(values) as ProfileField[];
  const dirty = fields.some((field) => values[field] !== profile[field]);
  const hasBasics = Boolean(values.headline.trim() || values.about.trim());
  const filled = fields.filter((field) => values[field].trim()).length;

  const save = useServerAction(saveProfileAction, { success: "Profile text saved (in this app only)." });
  const score = useServerAction(scoreProfileAction, {
    success: (d) =>
      `Scored ${d.score}/100. Honest estimate after the rewrites: ${d.rescore}/100${d.missingKeywords ? `, ${d.missingKeywords} keyword${d.missingKeywords === 1 ? "" : "s"} missing` : ""}.`,
    onSuccess: (d) => {
      setTextOpen(false);
      router.push(`/profile?analysis=${d.analysisId}`);
    },
  });
  const accept = useServerAction(acceptProfileSectionAction, {
    success: "Saved to your stored profile. LinkedIn is unchanged: paste it there yourself.",
  });

  const analyze = async () => {
    if (dirty) {
      const saved = await save.run(values);
      if (!saved.ok) return;
    }
    await score.run({ language: language as "EN" });
  };

  const busy = score.pending || save.pending;
  const canAnalyze = aiConfigured && hasBasics && !busy;
  const blocker = !aiConfigured
    ? "Add a Claude API key in Settings → API keys to analyze with Claude."
    : !hasBasics
      ? "Upload your PDF or paste at least your headline and About."
      : score.pending
        ? "Scoring 12 items, writing the rewrites and re-scoring: up to a minute."
        : undefined;
  const dir = isRtlLanguage(language) ? "rtl" : "ltr";
  const setField = (field: ProfileField, value: string) => setValues((prev) => ({ ...prev, [field]: value }));
  const addSections = (sections: Partial<Record<ProfileField, string>>) => setValues((prev) => ({ ...prev, ...sections }));

  return (
    <div className="space-y-6">
      <ProfileHeader
        actions={
          <>
            {dirty ? <Pill tone="amber">Unsaved text</Pill> : null}
            {score.pending ? (
              <Pill tone="blue" icon={LoaderCircle} className="[&>svg]:animate-spin">
                Up to a minute
              </Pill>
            ) : null}
            <div className="w-40">
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </div>
            <Button size="lg" disabled={!canAnalyze} title={blocker} onClick={analyze}>
              {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />} Analyze My Profile
            </Button>
          </>
        }
      />

      {analysis ? (
        <section className="space-y-6" aria-label="Analysis">
          <ScoreHero analysis={analysis} onEditText={() => setTextOpen(true)} />
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <SectionScores items={analysis.breakdown} />
            <KeywordsCard keywords={analysis.keywords} targetRoles={targetRoles} />
          </div>
          <RewritesPanel
            analysis={analysis}
            current={profile}
            dir={dir}
            accepting={accept.pending}
            onAccept={(section, text) => accept.run({ analysisId: analysis.id, section, text })}
          />
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <RescoreCard analysis={analysis} recommendationTemplate={recommendationTemplate} />
            <HistoryList items={history} selectedId={analysis.id} />
          </div>
        </section>
      ) : (
        <StartHero
          aiConfigured={aiConfigured}
          hasBasics={hasBasics}
          filled={filled}
          total={fields.length}
          pdfTitle={pdfTitle}
          targetRoles={targetRoles}
          onSections={addSections}
          onOpenText={() => setTextOpen(true)}
        />
      )}

      <ProfileTextSheet
        open={textOpen}
        onOpenChange={setTextOpen}
        values={values}
        onChange={setField}
        onSections={addSections}
        pdfTitle={pdfTitle}
        aiConfigured={aiConfigured}
        dirty={dirty}
        saving={save.pending}
        analyzing={score.pending}
        canAnalyze={canAnalyze}
        onSave={() => save.run(values)}
        onAnalyze={analyze}
      />
    </div>
  );
}

/** First visit (no analysis yet): the hero asks for the profile text, LinkedIn's PDF first. */
function StartHero({
  aiConfigured,
  hasBasics,
  filled,
  total,
  pdfTitle,
  targetRoles,
  onSections,
  onOpenText,
}: {
  aiConfigured: boolean;
  hasBasics: boolean;
  filled: number;
  total: number;
  pdfTitle: string;
  targetRoles: string[];
  onSections: (sections: Partial<Record<ProfileField, string>>) => void;
  onOpenText: () => void;
}) {
  return (
    <HeroCard>
      <div className="flex gap-6">
        <div aria-hidden className="hidden size-28 shrink-0 items-center justify-center rounded-[1.75rem] bg-card/70 shadow-card ring-1 ring-white lg:flex dark:bg-white/10 dark:ring-white/10">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
            <Gauge className="size-8" />
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div className="space-y-1">
            <h2 className="font-heading text-xl font-extrabold tracking-tight md:text-2xl">Get your profile score</h2>
            <p className="text-sm text-muted-foreground md:text-base">A score out of 100, the keywords you are missing and copy-ready rewrites, from your profile text.</p>
          </div>
          {!aiConfigured ? (
            <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <CircleAlert className="size-4 shrink-0" aria-hidden /> Claude is not set up yet (Settings → API keys), so reading the PDF and analyzing are off.
            </p>
          ) : null}
          {hasBasics ? (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-card/80 p-3 shadow-xs ring-1 ring-black/[0.04] dark:bg-white/5 dark:ring-white/10">
              <CircleCheck className="size-5 text-emerald-600 dark:text-emerald-300" aria-hidden />
              <span className="text-sm font-semibold">Your profile text is ready</span>
              <Pill tone="blue">
                {filled} of {total} sections
              </Pill>
              <Button variant="ghost" size="sm" className="ms-auto" onClick={onOpenText}>
                Review the text
              </Button>
            </div>
          ) : null}
          <PdfImport size="lg" pdfTitle={pdfTitle} disabled={!aiConfigured} onSections={onSections} />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="rounded-full" onClick={onOpenText}>
              <ClipboardPaste /> Paste sections instead
            </Button>
            {targetRoles.length ? (
              <Pill tone="violet" icon={Target} className="py-1">
                Keywords for {targetRoles.join(", ")}
              </Pill>
            ) : (
              <Link href="/jobs/cv" className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary">
                <Target className="size-3.5" aria-hidden /> Add your CV in Jobs to aim the keywords at the roles you want
              </Link>
            )}
          </div>
        </div>
      </div>
    </HeroCard>
  );
}
