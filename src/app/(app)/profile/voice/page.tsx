import { Suspense } from "react";

import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { getVoiceProfile, VOICE_TEMPLATE } from "@/services/settings";

import { ProfileHeader } from "../profile-header";
import { VoiceEditor } from "./voice-editor";
import { configured } from "@/lib/config/credentials";

export const metadata = { title: "My voice" };
export const maxDuration = 300;

export default function VoicePage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <ProfileHeader />
          <PageSkeleton rows={3} />
        </div>
      }
    >
      <VoiceContent />
    </Suspense>
  );
}

async function VoiceContent() {
  const user = await requireUser();
  const profile = await getVoiceProfile(user.id);
  return (
    <VoiceEditor
      key={profile?.version ?? 0}
      aiConfigured={(await configured.anthropic(user.id))}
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
