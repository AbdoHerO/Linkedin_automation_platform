"use client";

import { ClipboardPaste, FileText, Gauge, History, LoaderCircle, Pencil, Save, ShieldCheck, Target, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { isRtlLanguage, LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { HistoryList, type AnalysisHistoryItem } from "@/components/profile/history-list";
import { KeywordsCard } from "@/components/profile/keywords-card";
import { PdfImport } from "@/components/profile/pdf-import";
import { ProfileForm } from "@/components/profile/profile-form";
import { RescoreCard } from "@/components/profile/rescore-card";
import { RewritesPanel } from "@/components/profile/rewrites-panel";
import { ScoreCard } from "@/components/profile/score-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";
import type { ProfileAnalysisView, ProfileField } from "@/services/profile";

import { acceptProfileSectionAction, saveProfileAction, scoreProfileAction } from "./actions";

type Source = "pdf" | "paste";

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
  const storedBasics = Boolean(profile.headline.trim() || profile.about.trim());
  const [source, setSource] = useState<Source>(storedBasics ? "paste" : "pdf");
  const [inputOpen, setInputOpen] = useState(!analysis);
  const [language, setLanguage] = useState(analysis?.language ?? defaultLanguage);

  const dirty = (Object.keys(values) as ProfileField[]).some((field) => values[field] !== profile[field]);
  const hasBasics = Boolean(values.headline.trim() || values.about.trim());
  const filled = (Object.keys(values) as ProfileField[]).filter((field) => values[field].trim()).length;

  const save = useServerAction(saveProfileAction, { success: "Profile text saved (in this app only)." });
  const score = useServerAction(scoreProfileAction, {
    success: (d) =>
      `Scored ${d.score}/100. Honest estimate after the rewrites: ${d.rescore}/100${d.missingKeywords ? `, ${d.missingKeywords} keyword${d.missingKeywords === 1 ? "" : "s"} missing` : ""}.`,
    onSuccess: (d) => {
      setInputOpen(false);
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

  const dir = isRtlLanguage(language) ? "rtl" : "ltr";

  return (
    <div className="space-y-6">
      <Alert>
        <ShieldCheck />
        <AlertTitle>LinkedIn has no API to edit your profile</AlertTitle>
        <AlertDescription>
          Nothing here changes your LinkedIn profile. You get copy-ready text: copy each suggestion and paste it on LinkedIn yourself. &quot;Accept&quot; only updates the copy
          stored in this app.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Your profile as it is now</CardTitle>
          <CardDescription>
            {inputOpen
              ? "Upload LinkedIn's PDF of your profile (fastest) or paste the sections. The text is kept in this app only."
              : `${filled} of ${Object.keys(values).length} sections filled${dirty ? " · unsaved changes" : ""}.`}
          </CardDescription>
          {!inputOpen ? (
            <CardAction>
              <Button variant="outline" size="sm" onClick={() => setInputOpen(true)}>
                <Pencil /> Update my profile text
              </Button>
            </CardAction>
          ) : null}
        </CardHeader>
        {inputOpen ? (
          <CardContent className="space-y-4">
            <ToggleGroup type="single" variant="outline" value={source} onValueChange={(v) => v && setSource(v as Source)}>
              <ToggleGroupItem value="pdf" className="px-3">
                <FileText /> LinkedIn PDF
              </ToggleGroupItem>
              <ToggleGroupItem value="paste" className="px-3">
                <ClipboardPaste /> Paste sections
              </ToggleGroupItem>
            </ToggleGroup>
            {source === "pdf" ? (
              <div className="space-y-3">
                <PdfImport pdfTitle={pdfTitle} disabled={!aiConfigured} onSections={(sections) => setValues((prev) => ({ ...prev, ...sections }))} />
                {hasBasics ? (
                  <Button variant="link" className="h-auto p-0" onClick={() => setSource("paste")}>
                    Review or edit the text ({filled} sections filled)
                  </Button>
                ) : null}
              </div>
            ) : (
              <ProfileForm values={values} dir="auto" onChange={(field, value) => setValues((prev) => ({ ...prev, [field]: value }))} />
            )}
          </CardContent>
        ) : null}
      </Card>

      <TargetRole targetRoles={targetRoles} />

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 p-3 backdrop-blur">
        <Button size="lg" disabled={!aiConfigured || !hasBasics || score.pending || save.pending} onClick={analyze}>
          {score.pending ? <LoaderCircle className="animate-spin" /> : <Gauge />} Analyze My Profile
        </Button>
        <div className="w-44">
          <LanguageSelect value={language} onValueChange={setLanguage} />
        </div>
        {dirty ? (
          <PendingButton variant="ghost" size="sm" pending={save.pending} onClick={() => save.run(values)}>
            <Save /> Save without analyzing
          </PendingButton>
        ) : null}
        <span className="text-xs text-muted-foreground">
          {!aiConfigured
            ? "Add ANTHROPIC_API_KEY to analyze with Claude."
            : !hasBasics
              ? "Upload your PDF or paste at least your headline and About."
              : score.pending
                ? "Scoring 12 items, writing the rewrites and re-scoring: up to a minute."
                : dirty
                  ? "Your changes are saved first."
                  : "Takes up to a minute."}
        </span>
      </div>

      {analysis ? (
        <section className="space-y-6" aria-label="Analysis">
          {analysis.rewrites === null ? (
            <Alert>
              <TriangleAlert />
              <AlertTitle>Rewrites unavailable</AlertTitle>
              <AlertDescription>This analysis was stored in an older format. Analyze your profile again for copy-ready rewrites.</AlertDescription>
            </Alert>
          ) : null}
          <ScoreCard analysis={analysis} />
          {analysis.keywords ? <KeywordsCard keywords={analysis.keywords} /> : null}
          <RewritesPanel
            analysis={analysis}
            current={profile}
            dir={dir}
            accepting={accept.pending}
            onAccept={(section, text) => accept.run({ analysisId: analysis.id, section, text })}
          />
          <RescoreCard analysis={analysis} recommendationTemplate={recommendationTemplate} />
        </section>
      ) : null}

      {history.length ? (
        <details className="rounded-xl border p-4">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <History className="size-4" /> Earlier analyses ({history.length})
          </summary>
          <div className="pt-3">
            <HistoryList items={history} selectedId={analysis?.id ?? null} />
          </div>
        </details>
      ) : null}
    </div>
  );
}

function TargetRole({ targetRoles }: { targetRoles: string[] }) {
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
      <Target className="size-4 shrink-0" />
      {targetRoles.length ? (
        <>
          Missing keywords are checked for <span className="font-medium text-foreground">{targetRoles.join(", ")}</span> (target roles from your CV in Jobs).
        </>
      ) : (
        <>
          No target role yet: keywords are checked for the role your profile points at.{" "}
          <Link href="/jobs" className="text-[#0A66C2] hover:underline">
            Add your CV in Jobs
          </Link>{" "}
          to choose the roles you want.
        </>
      )}
    </p>
  );
}
