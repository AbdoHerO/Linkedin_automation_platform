import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { YOUTUBE_EXPLANATION, listRepurposeSessions } from "@/services/repurpose";

import { RepurposeWorkspace } from "./repurpose-workspace";
import { configured } from "@/lib/config/credentials";

export async function RepurposeContent({ searchParams }: { searchParams: PageProps<"/repurpose">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const [sessions, settings, voice] = await Promise.all([
    listRepurposeSessions(user.id, 12),
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    db.voiceProfile.findUnique({ where: { userId: user.id }, select: { targetAudience: true } }),
  ]);
  const focus = typeof params.session === "string" ? params.session : null;
  return (
    <RepurposeWorkspace
      sessions={sessions}
      initialSessionId={focus && sessions.some((s) => s.sessionId === focus) ? focus : (sessions[0]?.sessionId ?? null)}
      defaultLanguage={settings?.defaultLanguage ?? "EN"}
      defaultAudience={voice?.targetAudience ?? ""}
      aiConfigured={(await configured.anthropic(user.id))}
      youtubeExplanation={YOUTUBE_EXPLANATION}
    />
  );
}
