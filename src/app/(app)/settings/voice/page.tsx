import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { getVoiceProfile, VOICE_TEMPLATE } from "@/services/settings";

import { VoiceEditor } from "./voice-editor";

export const metadata = { title: "Voice profile" };
export const maxDuration = 300;

export default function VoicePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Voice profile"
        description="Every writer (posts, comments, replies, repurposing) reads this profile. Paste three of your own posts and Claude writes your voice.md — then edit it freely."
      />
      <Suspense fallback={<PageSkeleton rows={3} />}>
        <VoiceContent />
      </Suspense>
    </div>
  );
}

async function VoiceContent() {
  const user = await requireUser();
  const profile = await getVoiceProfile(user.id);
  return (
    <VoiceEditor
      key={profile?.version ?? 0}
      aiConfigured={features.anthropic()}
      template={VOICE_TEMPLATE}
      initial={
        profile
          ? {
              version: profile.version,
              generatedAt: profile.generatedAt?.toISOString() ?? null,
              samples: profile.samples.map((s) => s.content),
              voiceMarkdown: profile.voiceMarkdown,
              tone: profile.tone ?? "",
              sentenceLength: profile.sentenceLength ?? "",
              preferredVocabulary: profile.preferredVocabulary.join(", "),
              wordsToAvoid: profile.wordsToAvoid.join(", "),
              languagePreferences: profile.languagePreferences.join(", "),
              professionalBackground: profile.professionalBackground ?? "",
              targetAudience: profile.targetAudience ?? "",
              brandingObjectives: profile.brandingObjectives ?? "",
              whatISell: profile.whatISell ?? "",
              emojiPolicy: profile.emojiPolicy ?? "",
              contractions: profile.contractions ?? "",
              positions: profile.positions.join("\n"),
              offLimits: profile.offLimits ?? "",
              proofPoints: profile.proofPoints.join("\n"),
              gaps: ((profile.aiMetadata as { gaps?: string[] } | null)?.gaps ?? []) as string[],
            }
          : null
      }
    />
  );
}
