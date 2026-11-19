import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { CalendarItemStatus, ContentCategory, ContentLanguage, PlanSlotType, PostFormat } from "@/generated/prisma/enums";
import { generatePostDraft } from "@/agents/content-agent";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { addDaysToDateKey, isValidTimeZone, weekdayOfDateKey, zonedDateKey, zonedToUtc } from "@/lib/time";
import { contentPlanPrompt } from "@/prompts/content-planner";
import { assertPolicyAllows } from "@/services/policies";

/**
 * Posting-time defaults — NOT invented by the model. Source: linkedin-agent-skill/li-plan:
 * "For a B2B audience in one timezone, Tuesday to Thursday, 7:30-9:30am local, is the working default,
 * with Monday afternoon and Friday morning as the second tier. Weekends are for personal-story posts or nothing."
 * The same skill stresses that the first line matters far more than the hour.
 */
export const TIMING_SOURCE =
  "Default from linkedin-agent-skill/li-plan (Tue–Thu 7:30–9:30am audience-local for B2B; Mon afternoon & Fri morning second tier; weekends story posts only). A heuristic, not a measured optimum — the hook matters far more than the hour.";

export function defaultTimeForWeekday(weekday: number): { hour: number; minute: number; tier: string } {
  switch (weekday) {
    case 2:
    case 3:
    case 4:
      return { hour: 8, minute: 0, tier: "primary (Tue–Thu morning)" };
    case 1:
      return { hour: 14, minute: 0, tier: "second tier (Monday afternoon)" };
    case 5:
      return { hour: 8, minute: 30, tier: "second tier (Friday morning)" };
    default:
      return { hour: 16, minute: 0, tier: "weekend (story posts only)" };
  }
}

export interface GeneratePlanInput {
  period: "WEEK" | "MONTH";
  startDate: string; // YYYY-MM-DD in the plan timezone
  postsPerWeek: number;
  whatISell: string;
  themes: string[];
  whatHappened: string;
  peopleToEngage: string[];
  language: ContentLanguage;
  timezone: string;
  /** Optional owner-chosen time (HH:MM) overriding the li-plan default. */
  preferredTime?: string | null;
}

export async function generatePlan(userId: string, input: GeneratePlanInput, opts: { automated?: boolean } = {}) {
  await assertPolicyAllows(userId, "GENERATE_PLAN", { automated: Boolean(opts.automated) });
  if (!isValidTimeZone(input.timezone)) throw new AppError("VALIDATION", "Unknown timezone.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) throw new AppError("VALIDATION", "Start date must be YYYY-MM-DD.");
  assertMaxLength("What happened", input.whatHappened, 8000);
  const days = input.period === "WEEK" ? 7 : 28;
  const postsPerWeek = Math.min(Math.max(input.postsPerWeek, 1), 7);

  const recent = await db.contentCalendarItem.findMany({
    where: { userId, scheduledFor: { gte: new Date(Date.now() - 14 * 86_400_000) } },
    select: { theme: true },
  });
  const context = await buildVoiceContext(userId);
  const res = await runPrompt(
    contentPlanPrompt,
    {
      period: input.period,
      startDate: input.startDate,
      days,
      postsPerWeek,
      whatISell: input.whatISell,
      themes: input.themes,
      whatHappened: input.whatHappened,
      peopleToEngage: input.peopleToEngage,
      recentThemes: [...new Set(recent.map((r) => r.theme).filter((t): t is string => Boolean(t)))],
      language: input.language,
    },
    { userId, context },
  );

  const preferred = input.preferredTime && /^\d{2}:\d{2}$/.test(input.preferredTime) ? input.preferredTime.split(":").map(Number) : null;
  const timingSource = preferred ? `Owner-chosen posting time ${input.preferredTime} (${input.timezone}).` : TIMING_SOURCE;
  const startUtc = zonedToUtc(...(input.startDate.split("-").map(Number) as [number, number, number]), 0, 0, input.timezone);
  const endKey = addDaysToDateKey(input.startDate, days - 1);
  const endUtc = zonedToUtc(...(endKey.split("-").map(Number) as [number, number, number]), 23, 59, input.timezone);

  const warnings = [...res.data.warnings];
  const slots = res.data.slots
    .filter((s) => s.dayOffset < days)
    .sort((a, b) => a.dayOffset - b.dayOffset);

  const plan = await db.$transaction(async (tx) => {
    const created = await tx.contentPlan.create({
      data: {
        userId,
        title: `${input.period === "WEEK" ? "Week" : "Month"} of ${input.startDate}`,
        period: input.period,
        startDate: startUtc,
        endDate: endUtc,
        timezone: input.timezone,
        status: "ACTIVE",
        inputs: {
          whatISell: input.whatISell,
          themes: input.themes,
          whatHappened: input.whatHappened,
          peopleToEngage: input.peopleToEngage,
          postsPerWeek,
          language: input.language,
        },
        strategy: { summary: res.data.summary, warnings } as Prisma.InputJsonValue,
        engagementTargets: res.data.engagementTargets as unknown as Prisma.InputJsonValue,
        timingSource,
        aiMetadata: aiMetadata(res, { promptKey: contentPlanPrompt.key, promptVersion: contentPlanPrompt.version }) as Prisma.InputJsonValue,
      },
    });
    let order = 0;
    for (const slot of slots) {
      const dateKey = addDaysToDateKey(input.startDate, slot.dayOffset);
      const weekday = weekdayOfDateKey(dateKey);
      const time = preferred ? { hour: preferred[0], minute: preferred[1], tier: "owner preference" } : defaultTimeForWeekday(weekday);
      if ((weekday === 0 || weekday === 6) && slot.type !== "STORY" && !preferred) {
        warnings.push(`A ${slot.type} post landed on a weekend; li-plan reserves weekends for story posts. Consider moving it.`);
      }
      const [y, m, d] = dateKey.split("-").map(Number);
      await tx.contentCalendarItem.create({
        data: {
          userId,
          planId: created.id,
          scheduledFor: zonedToUtc(y, m, d, time.hour, time.minute, input.timezone),
          slotType: slot.type as PlanSlotType,
          category: slot.category as ContentCategory,
          theme: slot.theme,
          angle: slot.angle,
          hookFormulaId: slot.hookFormulaId,
          format: slot.format as PostFormat,
          targetAudience: slot.targetAudience,
          ctaSuggestion: slot.ctaSuggestion,
          timeSource: preferred ? timingSource : `${TIMING_SOURCE} Slot tier: ${time.tier}.`,
          sortOrder: order++,
        },
      });
    }
    if (warnings.length !== res.data.warnings.length) {
      await tx.contentPlan.update({ where: { id: created.id }, data: { strategy: { summary: res.data.summary, warnings } } });
    }
    await audit({ userId, actorType: opts.automated ? "WORKFLOW" : "USER", action: "plan.generated", entityType: "ContentPlan", entityId: created.id, metadata: { slots: slots.length, period: input.period } }, tx);
    return created;
  });
  return getPlan(userId, plan.id);
}

export async function getPlan(userId: string, planId: string) {
  const plan = await db.contentPlan.findFirst({
    where: { id: planId, userId, deletedAt: null },
    include: { items: { orderBy: { scheduledFor: "asc" }, include: { post: { select: { id: true, title: true, status: true } } } } },
  });
  if (!plan) throw notFound("Plan");
  return plan;
}

export async function listPlans(userId: string) {
  return db.contentPlan.findMany({
    where: { userId, deletedAt: null },
    orderBy: { startDate: "desc" },
    take: 30,
    include: { _count: { select: { items: true } } },
  });
}

export async function archivePlan(userId: string, planId: string) {
  const plan = await db.contentPlan.findFirst({ where: { id: planId, userId, deletedAt: null } });
  if (!plan) throw notFound("Plan");
  await db.contentPlan.update({ where: { id: planId }, data: { status: "ARCHIVED", deletedAt: new Date() } });
  await audit({ userId, action: "plan.archived", entityType: "ContentPlan", entityId: planId });
}

export async function listCalendarItems(userId: string, from: Date, to: Date) {
  return db.contentCalendarItem.findMany({
    where: { userId, scheduledFor: { gte: from, lt: to } },
    orderBy: [{ scheduledFor: "asc" }, { sortOrder: "asc" }],
    include: { post: { select: { id: true, title: true, status: true, scheduledAt: true } }, plan: { select: { id: true, title: true } } },
  });
}

export interface CalendarItemInput {
  scheduledFor: Date;
  slotType: PlanSlotType;
  angle: string;
  theme?: string | null;
  category?: ContentCategory | null;
  hookFormulaId?: number | null;
  format?: PostFormat;
  targetAudience?: string | null;
  ctaSuggestion?: string | null;
  planId?: string | null;
}

export async function createCalendarItem(userId: string, input: CalendarItemInput) {
  if (input.planId) {
    const plan = await db.contentPlan.findFirst({ where: { id: input.planId, userId } });
    if (!plan) throw notFound("Plan");
  }
  const item = await db.contentCalendarItem.create({
    data: { userId, ...input, format: input.format ?? "TEXT", timeSource: "Owner-chosen time." },
  });
  await audit({ userId, action: "calendar.item_created", entityType: "ContentCalendarItem", entityId: item.id });
  return item;
}

export async function updateCalendarItem(userId: string, itemId: string, data: Partial<CalendarItemInput> & { status?: CalendarItemStatus }) {
  const item = await db.contentCalendarItem.findFirst({ where: { id: itemId, userId }, include: { post: true } });
  if (!item) throw notFound("Calendar item");
  const moved = data.scheduledFor && data.scheduledFor.getTime() !== item.scheduledFor.getTime();
  if (moved && item.post && (item.post.status === "SCHEDULED" || item.post.status === "PUBLISHED" || item.post.status === "PUBLISHING")) {
    throw new AppError("CONFLICT", "This slot's post is already scheduled or published. Reschedule it from Publishing.");
  }
  const updated = await db.contentCalendarItem.update({
    where: { id: itemId },
    data: { ...data, ...(moved ? { timeSource: "Owner-chosen time (moved in calendar)." } : {}) },
  });
  await audit({ userId, action: moved ? "calendar.item_moved" : "calendar.item_updated", entityType: "ContentCalendarItem", entityId: itemId });
  return updated;
}

export async function deleteCalendarItem(userId: string, itemId: string) {
  const item = await db.contentCalendarItem.findFirst({ where: { id: itemId, userId } });
  if (!item) throw notFound("Calendar item");
  await db.contentCalendarItem.delete({ where: { id: itemId } });
  await audit({ userId, action: "calendar.item_deleted", entityType: "ContentCalendarItem", entityId: itemId });
}

/** Draft the post for a calendar slot through the Post Writer (li-post) and link it. */
export async function draftCalendarItem(userId: string, itemId: string, opts: { automated?: boolean; language?: ContentLanguage } = {}) {
  const item = await db.contentCalendarItem.findFirst({ where: { id: itemId, userId }, include: { plan: true } });
  if (!item) throw notFound("Calendar item");
  if (item.postId) return { postId: item.postId, created: false };
  const planInputs = (item.plan?.inputs ?? {}) as { language?: ContentLanguage; whatHappened?: string };
  const language = opts.language ?? planInputs.language ?? "EN";
  const result = await generatePostDraft(
    { userId, automated: opts.automated },
    {
      idea: `${item.angle}${item.theme ? `\n\nTheme: ${item.theme}` : ""}${planInputs.whatHappened ? `\n\nContext from this week: ${planInputs.whatHappened}` : ""}`,
      language,
      category: item.category ?? undefined,
      length: "MEDIUM",
      targetAudience: item.targetAudience ?? undefined,
      cta: item.ctaSuggestion ?? undefined,
      hookFormulaId: item.hookFormulaId,
      save: true,
      calendarItemId: item.id,
      origin: opts.automated ? "WORKFLOW" : "AI_GENERATED",
    },
  );
  return { postId: result.post!.id, created: true };
}

export function todayKey(timezone: string): string {
  return zonedDateKey(new Date(), timezone);
}
