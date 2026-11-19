"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { setPolicyMode } from "@/services/policies";
import {
  captureInterviewAnswer,
  changePassword,
  deleteStory,
  generateAdvocacyPlan,
  generateVoiceProfile,
  nextInterviewQuestion,
  saveStory,
  saveVoiceProfile,
  updateSettings,
} from "@/services/settings";

const lang = z.enum(["EN", "FR", "AR", "DARIJA"]);

export async function updateSettingsAction(input: unknown) {
  return runAction(async (user) => {
    const data = z
      .object({
        timezone: z.string().min(1).max(64),
        defaultLanguage: lang,
        defaultTone: z.string().max(80).nullable(),
        linkedinHandle: z.string().max(80).nullable(),
        aiModel: z.string().max(64).nullable(),
        aiEffort: z.enum(["low", "medium", "high", "xhigh", "max"]),
        monthlyAiBudgetUsd: z.number().min(0).max(100000).nullable(),
        maxPublishesPerDay: z.number().int().min(1).max(20),
        linkedinPublishApi: z.enum(["POSTS", "UGC"]),
        ugcFallbackOnDenied: z.boolean(),
      })
      .parse(input);
    await updateSettings(user.id, data);
  }, { message: "Settings saved." });
}

export async function changePasswordAction(input: { current: string; next: string; confirm: string }) {
  return runAction(async (user) => {
    const data = z
      .object({ current: z.string().min(1), next: z.string().min(12), confirm: z.string() })
      .refine((v) => v.next === v.confirm, { message: "Passwords do not match.", path: ["confirm"] })
      .parse(input);
    await changePassword(user.id, data.current, data.next);
  }, { message: "Password changed.", refresh: false });
}

export async function generateVoiceAction(input: { samples: string[]; answers: Record<string, string> }) {
  return runAction(async (user) => {
    const data = z.object({ samples: z.array(z.string().max(6000)).min(3).max(8), answers: z.record(z.string(), z.string().max(1000)) }).parse(input);
    const res = await generateVoiceProfile(user.id, data);
    return { version: res.profile.version, gaps: res.gaps };
  });
}

export async function saveVoiceAction(input: unknown) {
  return runAction(async (user) => {
    const list = z.array(z.string().max(200)).max(50);
    const data = z
      .object({
        voiceMarkdown: z.string().max(20000),
        tone: z.string().max(200).nullable(),
        sentenceLength: z.string().max(100).nullable(),
        preferredVocabulary: list,
        wordsToAvoid: list,
        languagePreferences: list,
        professionalBackground: z.string().max(2000).nullable(),
        targetAudience: z.string().max(500).nullable(),
        brandingObjectives: z.string().max(1000).nullable(),
        whatISell: z.string().max(500).nullable(),
        emojiPolicy: z.string().max(100).nullable(),
        contractions: z.string().max(100).nullable(),
        positions: list,
        offLimits: z.string().max(2000).nullable(),
        proofPoints: list,
      })
      .parse(input);
    const p = await saveVoiceProfile(user.id, data);
    return { version: p.version };
  }, { message: "Voice profile saved." });
}

export async function setPolicyAction(input: { action: string; mode: string }) {
  return runAction(async (user) => {
    const data = z
      .object({
        action: z.enum(["GENERATE_CONTENT", "HUMANIZE_CONTENT", "AUDIT_CONTENT", "SAVE_DRAFT", "GENERATE_PLAN", "REQUEST_APPROVAL", "PUBLISH_POST", "PUBLISH_COMMENT", "SEND_DM", "SEND_INVITATION", "LIKE_CONTENT", "IMPORT_LEAD", "GENERATE_ANALYTICS"]),
        mode: z.enum(["AUTOMATIC", "APPROVAL_REQUIRED", "MANUAL_ONLY", "DISABLED"]),
      })
      .parse(input);
    await setPolicyMode(user.id, data.action, data.mode);
  }, { message: "Policy updated." });
}

const story = z.object({
  kind: z.enum(["ROLE", "RECEIPT", "TURNING_POINT", "SCAR", "POSITION"]),
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(4000),
  numbers: z.string().max(500).nullable().optional(),
  tags: z.array(z.string().max(40)).max(10).optional(),
});

export async function saveStoryAction(input: { id?: string } & z.input<typeof story>) {
  return runAction(async (user) => {
    const { id, ...rest } = input;
    await saveStory(user.id, story.parse(rest), id);
  }, { message: "Story saved." });
}

export async function deleteStoryAction(input: { id: string }) {
  return runAction(async (user) => deleteStory(user.id, z.string().min(1).parse(input.id)), { message: "Story removed." });
}

export async function nextQuestionAction(input: { transcript: Array<{ q: string; a: string }> }) {
  return runAction(
    async (user) => nextInterviewQuestion(user.id, z.array(z.object({ q: z.string().max(1000), a: z.string().max(6000) })).max(40).parse(input.transcript)),
    { refresh: false },
  );
}

export async function captureAnswerAction(input: { question: string; answer: string; alreadyPressed: boolean }) {
  return runAction(async (user) =>
    captureInterviewAnswer(user.id, z.object({ question: z.string().max(1000), answer: z.string().min(1).max(6000), alreadyPressed: z.boolean() }).parse(input)),
  );
}

export async function generateAdvocacyAction(input: unknown) {
  return runAction(async (user) => {
    const data = z
      .object({
        organizationName: z.string().trim().min(1).max(200),
        teamSize: z.number().int().min(1).max(1000),
        goal: z.string().trim().min(1).max(1000),
        currentState: z.string().trim().min(1).max(1000),
        brandConstraints: z.string().max(2000),
      })
      .parse(input);
    const plan = await generateAdvocacyPlan(user.id, data);
    return { id: plan.id };
  });
}
