import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ContentLanguage } from "@/generated/prisma/enums";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { audit } from "@/lib/audit";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { VOICE_TEMPLATE_MD } from "@/lib/skills-data/voice-template";
import { isValidTimeZone } from "@/lib/time";
import { advocacyPrompt, type AdvocacyInput } from "@/prompts/employee-advocacy";
import { capturePrompt, nextQuestionPrompt } from "@/prompts/story-bank";
import { voiceProfilePrompt } from "@/prompts/voice-profile";
import { assertPolicyAllows } from "@/services/policies";

// ---------------------------------------------------------------- general settings

export async function getSettings(userId: string) {
  return db.userSettings.upsert({ where: { userId }, create: { userId }, update: {} });
}

export interface SettingsInput {
  timezone: string;
  defaultLanguage: ContentLanguage;
  defaultTone: string | null;
  linkedinHandle: string | null;
  aiModel: string | null;
  aiEffort: string;
  monthlyAiBudgetUsd: number | null;
  maxPublishesPerDay: number;
  linkedinPublishApi: "POSTS" | "UGC";
  ugcFallbackOnDenied: boolean;
}

export async function updateSettings(userId: string, input: SettingsInput) {
  if (!isValidTimeZone(input.timezone)) throw new AppError("VALIDATION", "Unknown timezone.");
  if (input.aiModel && !/^claude-[a-z0-9-]+$/.test(input.aiModel)) throw new AppError("VALIDATION", "Model IDs look like claude-opus-5-5.");
  const previous = await getSettings(userId);
  await db.userSettings.update({
    where: { userId },
    data: {
      ...input,
      monthlyAiBudgetUsd: input.monthlyAiBudgetUsd === null ? null : input.monthlyAiBudgetUsd,
      maxPublishesPerDay: Math.min(Math.max(input.maxPublishesPerDay, 1), 20),
    },
  });
  await audit({
    userId,
    action: "settings.updated",
    entityType: "UserSettings",
    metadata: {
      changed: Object.keys(input).filter((k) => String((previous as Record<string, unknown>)[k]) !== String((input as unknown as Record<string, unknown>)[k])),
    },
  });
}

export async function changePassword(userId: string, current: string, next: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true } });
  if (!(await verifyPassword(current, user.passwordHash))) throw new AppError("VALIDATION", "Current password is incorrect.");
  const weak = validatePasswordStrength(next);
  if (weak) throw new AppError("VALIDATION", weak);
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } });
  await audit({ userId, action: "auth.password_changed", entityType: "User", entityId: userId });
}

// ---------------------------------------------------------------- voice profile

export const VOICE_TEMPLATE: string = VOICE_TEMPLATE_MD;

export async function getVoiceProfile(userId: string) {
  return db.voiceProfile.findUnique({ where: { userId }, include: { samples: { orderBy: { createdAt: "asc" } } } });
}

export async function generateVoiceProfile(userId: string, input: { samples: string[]; answers: Record<string, string> }) {
  await assertPolicyAllows(userId, "GENERATE_CONTENT", { automated: false });
  const samples = input.samples.map((s) => s.trim()).filter(Boolean);
  if (samples.length < 3) throw new AppError("VALIDATION", "Paste at least three of your own LinkedIn posts (the original guide requires three).");
  samples.forEach((s, i) => assertMaxLength(`Sample ${i + 1}`, s, 6000));
  const res = await runPrompt(voiceProfilePrompt, { samples, template: VOICE_TEMPLATE, answers: input.answers }, { userId });
  const d = res.data;
  const answers = input.answers;
  const meta = aiMetadata(res, { promptKey: voiceProfilePrompt.key, promptVersion: voiceProfilePrompt.version, gaps: d.gaps });
  const existing = await db.voiceProfile.findUnique({ where: { userId } });
  const data = {
    voiceMarkdown: d.voiceMarkdown,
    analysis: d.analysis as unknown as Prisma.InputJsonValue,
    tone: d.tone,
    sentenceLength: d.sentenceLength,
    preferredVocabulary: d.preferredVocabulary,
    wordsToAvoid: d.wordsToAvoid,
    positions: d.positions,
    emojiPolicy: d.analysis.emoji,
    contractions: d.analysis.contractions,
    swearing: d.analysis.swearing,
    professionalBackground: answers.professionalBackground || existing?.professionalBackground || null,
    targetAudience: answers.targetAudience || existing?.targetAudience || null,
    brandingObjectives: answers.brandingObjectives || existing?.brandingObjectives || null,
    whatISell: answers.whatISell || existing?.whatISell || null,
    languagePreferences: answers.languagePreferences ? answers.languagePreferences.split(",").map((s) => s.trim()).filter(Boolean) : (existing?.languagePreferences ?? []),
    generatedAt: new Date(),
    aiMetadata: meta as Prisma.InputJsonValue,
  };
  const profile = await db.$transaction(async (tx) => {
    const saved = existing
      ? await tx.voiceProfile.update({ where: { userId }, data: { ...data, version: { increment: 1 } } })
      : await tx.voiceProfile.create({ data: { userId, ...data } });
    await tx.voiceSample.deleteMany({ where: { voiceProfileId: saved.id } });
    await tx.voiceSample.createMany({ data: samples.map((content) => ({ voiceProfileId: saved.id, content, kind: "LINKEDIN_POST" as const })) });
    return saved;
  });
  await audit({ userId, action: "voice.generated", entityType: "VoiceProfile", entityId: profile.id, metadata: { samples: samples.length, version: profile.version } });
  return { profile, gaps: d.gaps };
}

export interface VoiceFieldsInput {
  voiceMarkdown: string;
  tone: string | null;
  sentenceLength: string | null;
  preferredVocabulary: string[];
  wordsToAvoid: string[];
  languagePreferences: string[];
  professionalBackground: string | null;
  targetAudience: string | null;
  brandingObjectives: string | null;
  whatISell: string | null;
  emojiPolicy: string | null;
  contractions: string | null;
  positions: string[];
  offLimits: string | null;
  proofPoints: string[];
}

export async function saveVoiceProfile(userId: string, input: VoiceFieldsInput) {
  assertMaxLength("voice.md", input.voiceMarkdown, 20_000);
  const existing = await db.voiceProfile.findUnique({ where: { userId } });
  const profile = existing
    ? await db.voiceProfile.update({ where: { userId }, data: { ...input, version: { increment: 1 } } })
    : await db.voiceProfile.create({ data: { userId, ...input } });
  await audit({ userId, action: "voice.updated", entityType: "VoiceProfile", entityId: profile.id, metadata: { version: profile.version } });
  return profile;
}

// ---------------------------------------------------------------- story bank

export async function listStories(userId: string) {
  return db.storyBankEntry.findMany({ where: { userId, deletedAt: null }, orderBy: [{ kind: "asc" }, { updatedAt: "desc" }] });
}

export interface StoryInput {
  kind: "ROLE" | "RECEIPT" | "TURNING_POINT" | "SCAR" | "POSITION";
  title: string;
  body: string;
  numbers?: string | null;
  tags?: string[];
}

export async function saveStory(userId: string, input: StoryInput, id?: string) {
  if (!input.title.trim() || !input.body.trim()) throw new AppError("VALIDATION", "Title and story are required.");
  if (id) {
    const existing = await db.storyBankEntry.findFirst({ where: { id, userId, deletedAt: null } });
    if (!existing) throw notFound("Story");
    return db.storyBankEntry.update({ where: { id }, data: { ...input, tags: input.tags ?? existing.tags } });
  }
  const created = await db.storyBankEntry.create({ data: { userId, ...input, tags: input.tags ?? [] } });
  await audit({ userId, action: "story.created", entityType: "StoryBankEntry", entityId: created.id });
  return created;
}

export async function deleteStory(userId: string, id: string) {
  const existing = await db.storyBankEntry.findFirst({ where: { id, userId, deletedAt: null } });
  if (!existing) throw notFound("Story");
  await db.storyBankEntry.update({ where: { id }, data: { deletedAt: new Date() } });
}

export async function nextInterviewQuestion(userId: string, transcript: Array<{ q: string; a: string }>) {
  await assertPolicyAllows(userId, "GENERATE_CONTENT", { automated: false });
  const [stories, voice] = await Promise.all([listStories(userId), db.voiceProfile.findUnique({ where: { userId }, select: { offLimits: true } })]);
  const bankSummary = ["ROLE", "RECEIPT", "TURNING_POINT", "SCAR", "POSITION"]
    .map((k) => `${k}: ${stories.filter((s) => s.kind === k).map((s) => s.title).join("; ") || "(empty)"}`)
    .join("\n");
  const res = await runPrompt(nextQuestionPrompt, { bankSummary, transcript: transcript.slice(-12), offLimits: voice?.offLimits ?? null }, { userId });
  return res.data;
}

export async function captureInterviewAnswer(userId: string, input: { question: string; answer: string; alreadyPressed: boolean }) {
  await assertPolicyAllows(userId, "GENERATE_CONTENT", { automated: false });
  assertMaxLength("Answer", input.answer, 6000);
  const res = await runPrompt(capturePrompt, input, { userId });
  const saved = [];
  for (const entry of res.data.entries) {
    saved.push(await saveStory(userId, { kind: entry.kind, title: entry.title, body: entry.body, numbers: entry.numbers }));
  }
  if (res.data.offLimits) {
    const voice = await db.voiceProfile.findUnique({ where: { userId } });
    const merged = [voice?.offLimits, res.data.offLimits].filter(Boolean).join("; ");
    if (voice) await db.voiceProfile.update({ where: { userId }, data: { offLimits: merged } });
    else await db.voiceProfile.create({ data: { userId, offLimits: merged } });
  }
  return { saved: saved.length, isSoft: res.data.isSoft, followUp: input.alreadyPressed ? null : res.data.followUp };
}

// ---------------------------------------------------------------- employee advocacy (planning only)

export async function generateAdvocacyPlan(userId: string, input: AdvocacyInput) {
  await assertPolicyAllows(userId, "GENERATE_CONTENT", { automated: false });
  if (input.teamSize < 1 || input.teamSize > 1000) throw new AppError("VALIDATION", "Team size must be between 1 and 1000.");
  const res = await runPrompt(advocacyPrompt, input, { userId });
  const plan = await db.advocacyPlan.create({
    data: {
      userId,
      organizationName: input.organizationName,
      teamSize: input.teamSize,
      goals: input.goal,
      plan: res.data as unknown as Prisma.InputJsonValue,
      aiMetadata: aiMetadata(res, { promptKey: advocacyPrompt.key, promptVersion: advocacyPrompt.version }) as Prisma.InputJsonValue,
    },
  });
  await audit({ userId, action: "advocacy.plan_generated", entityType: "AdvocacyPlan", entityId: plan.id });
  return plan;
}

export async function listAdvocacyPlans(userId: string) {
  return db.advocacyPlan.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 20 });
}
