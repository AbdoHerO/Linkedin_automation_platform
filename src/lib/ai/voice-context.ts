import "server-only";

import { db } from "@/lib/db";

/**
 * Builds the owner-context block (voice profile + story bank) that every writer prompt receives.
 * The block is passed as a separate cached system block, so it does not invalidate the prompt cache
 * of the instructions above it.
 */
export async function buildVoiceContext(userId: string): Promise<string | undefined> {
  const [voice, stories, settings] = await Promise.all([
    db.voiceProfile.findUnique({ where: { userId } }),
    db.storyBankEntry.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ usedCount: "asc" }, { updatedAt: "desc" }],
      take: 12,
      select: { kind: true, title: true, body: true, numbers: true },
    }),
    db.userSettings.findUnique({ where: { userId }, select: { linkedinHandle: true, defaultTone: true } }),
  ]);

  const parts: string[] = [];
  if (voice && (voice.voiceMarkdown.trim() || voice.tone)) {
    parts.push("OWNER VOICE PROFILE (voice.md) — write as this person. Follow it over generic style advice.");
    if (voice.voiceMarkdown.trim()) parts.push(voice.voiceMarkdown.trim());
    const facts: string[] = [];
    if (voice.tone) facts.push(`Preferred tone: ${voice.tone}`);
    if (voice.sentenceLength) facts.push(`Sentence length: ${voice.sentenceLength}`);
    if (voice.preferredVocabulary.length) facts.push(`Words they actually use: ${voice.preferredVocabulary.join(", ")}`);
    if (voice.wordsToAvoid.length) facts.push(`Words they never use: ${voice.wordsToAvoid.join(", ")}`);
    if (voice.languagePreferences.length) facts.push(`Language preferences: ${voice.languagePreferences.join(", ")}`);
    if (voice.professionalBackground) facts.push(`Background: ${voice.professionalBackground}`);
    if (voice.targetAudience) facts.push(`Writing for: ${voice.targetAudience}`);
    if (voice.whatISell) facts.push(`What they sell: ${voice.whatISell}`);
    if (voice.brandingObjectives) facts.push(`Personal branding objectives: ${voice.brandingObjectives}`);
    if (voice.emojiPolicy) facts.push(`Emoji: ${voice.emojiPolicy}`);
    if (voice.contractions) facts.push(`Contractions: ${voice.contractions}`);
    if (voice.swearing) facts.push(`Swearing: ${voice.swearing}`);
    if (voice.positions.length) facts.push(`Positions they hold: ${voice.positions.map((p) => `"${p}"`).join("; ")}`);
    if (voice.offLimits) facts.push(`Off limits (never mention): ${voice.offLimits}`);
    if (voice.proofPoints.length) facts.push(`Proof they are happy to use publicly: ${voice.proofPoints.join("; ")}`);
    if (facts.length) parts.push(facts.join("\n"));
  } else {
    parts.push(
      "OWNER VOICE PROFILE: not set up yet. Write in a plain, specific, human voice. Do not invent a persona or personal details.",
    );
  }
  if (settings?.defaultTone) parts.push(`Default tone setting: ${settings.defaultTone}`);
  if (stories.length) {
    parts.push(
      "STORY BANK (true receipts the owner supplied; you may use these facts verbatim, never embellish):\n" +
        stories
          .map((s) => `- [${s.kind}] ${s.title}: ${s.body}${s.numbers ? ` (numbers: ${s.numbers})` : ""}`)
          .join("\n"),
    );
  }
  return parts.join("\n\n");
}
