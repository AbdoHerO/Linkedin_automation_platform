"use server";

import { z } from "zod";

import { generateIdeas } from "@/agents/content-agent";
import { runAction } from "@/lib/actions";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { archivePlan, createCalendarItem, deleteCalendarItem, draftCalendarItem, generatePlan, updateCalendarItem } from "@/services/planner";

const id = z.string().min(1).max(64);
const lang = z.enum(["EN", "FR", "AR", "DARIJA"]);
const slotType = z.enum(["PROOF", "OPINION", "TEACH", "STORY", "OFFER", "ENGAGE"]);
const category = z.enum(["EDUCATIONAL", "STORYTELLING", "PERSONAL_BRAND", "PROFESSIONAL_OPINION", "INDUSTRY_INSIGHT", "CASE_STUDY", "QUESTION", "LEAD_GENERATION", "PROMOTIONAL", "PROOF", "OTHER"]);

export async function generatePlanAction(input: unknown) {
  return runAction(async (user) => {
    const data = z
      .object({
        period: z.enum(["WEEK", "MONTH"]),
        startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        postsPerWeek: z.number().int().min(1).max(7),
        whatISell: z.string().max(1000),
        themes: z.array(z.string().max(100)).max(10),
        whatHappened: z.string().max(8000),
        peopleToEngage: z.array(z.string().max(200)).max(30),
        language: lang,
        preferredTime: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
      })
      .parse(input);
    const settings = await db.userSettings.findUnique({ where: { userId: user.id } });
    const plan = await generatePlan(user.id, { ...data, timezone: settings?.timezone ?? "UTC" });
    return { planId: plan.id, slots: plan.items.length };
  });
}

export async function archivePlanAction(input: { planId: string }) {
  return runAction(async (user) => archivePlan(user.id, id.parse(input.planId)), { message: "Plan archived." });
}

export async function draftSlotAction(input: { itemId: string }) {
  return runAction(async (user) => draftCalendarItem(user.id, id.parse(input.itemId)));
}

export async function moveSlotAction(input: { itemId: string; scheduledFor: string }) {
  return runAction(async (user) => {
    const data = z.object({ itemId: id, scheduledFor: z.string().datetime({ offset: true }) }).parse(input);
    await updateCalendarItem(user.id, data.itemId, { scheduledFor: new Date(data.scheduledFor) });
  });
}

export async function updateSlotAction(input: unknown) {
  return runAction(async (user) => {
    const data = z
      .object({
        itemId: id,
        scheduledFor: z.string().datetime({ offset: true }),
        slotType,
        angle: z.string().trim().min(1).max(600),
        theme: z.string().max(200).nullable(),
        category: category.nullable(),
        hookFormulaId: z.number().int().min(1).max(21).nullable(),
        format: z.enum(["TEXT", "IMAGE", "VIDEO", "DOCUMENT"]),
        targetAudience: z.string().max(200).nullable(),
        ctaSuggestion: z.string().max(300).nullable(),
        status: z.enum(["PLANNED", "DRAFTED", "PENDING_APPROVAL", "APPROVED", "SCHEDULED", "PUBLISHED", "SKIPPED"]).optional(),
      })
      .parse(input);
    const { itemId, scheduledFor, ...rest } = data;
    await updateCalendarItem(user.id, itemId, { ...rest, scheduledFor: new Date(scheduledFor) });
  }, { message: "Slot updated." });
}

export async function createSlotAction(input: unknown) {
  return runAction(async (user) => {
    const data = z
      .object({
        scheduledFor: z.string().datetime({ offset: true }),
        slotType,
        angle: z.string().trim().min(1).max(600),
        theme: z.string().max(200).nullable(),
        category: category.nullable(),
        hookFormulaId: z.number().int().min(1).max(21).nullable(),
        planId: z.string().nullable(),
      })
      .parse(input);
    await createCalendarItem(user.id, { ...data, scheduledFor: new Date(data.scheduledFor) });
  }, { message: "Slot added." });
}

export async function deleteSlotAction(input: { itemId: string }) {
  return runAction(async (user) => deleteCalendarItem(user.id, id.parse(input.itemId)), { message: "Slot removed." });
}

export async function generateIdeasAction(input: { count: number; themes: string[]; recentEvents: string; language: string }) {
  return runAction(async (user) => {
    const data = z.object({ count: z.number().int().min(1).max(20), themes: z.array(z.string().max(100)).max(10), recentEvents: z.string().max(4000), language: lang }).parse(input);
    const res = await generateIdeas({ userId: user.id }, { ...data, recentEvents: data.recentEvents || undefined, save: true });
    return { saved: res.saved.length };
  });
}

export async function updateIdeaStatusAction(input: { ideaId: string; status: string }) {
  return runAction(async (user) => {
    const data = z.object({ ideaId: id, status: z.enum(["NEW", "PLANNED", "DRAFTED", "USED", "DISCARDED"]) }).parse(input);
    const idea = await db.contentIdea.findFirst({ where: { id: data.ideaId, userId: user.id, deletedAt: null } });
    if (!idea) throw new AppError("NOT_FOUND", "Idea not found.");
    await db.contentIdea.update({ where: { id: idea.id }, data: { status: data.status } });
  });
}
