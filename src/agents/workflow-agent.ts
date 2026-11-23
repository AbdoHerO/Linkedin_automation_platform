import "server-only";

import type { WorkflowActionType } from "@/generated/prisma/enums";
import { auditPost, generateIdeas, generatePostDraft, runDeterministicHumanizer, detectorSummary, proposeHumanization } from "@/agents/content-agent";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { addDaysToDateKey, getZonedParts, zonedDateKey, zonedToUtc } from "@/lib/time";
import { requestApproval } from "@/services/approvals";
import { schedulePost } from "@/services/jobs";
import { runHealthCheck, sweepConnectionExpiry } from "@/services/linkedin-connection";
import { notify } from "@/services/notifications";
import { draftCalendarItem, generatePlan } from "@/services/planner";
import { createVersion } from "@/services/posts";
import { publishPost } from "@/services/publishing";
import { generatePerformanceReport } from "@/services/reports";

import { parseStepConfig, type ExecutionContext } from "@/services/workflows/types";

/**
 * Workflow agent — implementation of every workflow action. Each multi-item action is resumable:
 * it records progress in context.progress[step] and stops when the time budget is exhausted.
 * External actions (schedule/publish) re-check policy and approvals inside the services.
 */

export interface StepRuntime {
  userId: string;
  workflowId: string;
  executionId: string;
  stepPosition: number;
  allowAutoPublish: boolean;
  context: ExecutionContext;
  deadline: number;
  log: (level: "INFO" | "WARN" | "ERROR", message: string, data?: Record<string, unknown>) => Promise<void>;
  isCancelled: () => Promise<boolean>;
}

export interface StepResult {
  context: ExecutionContext;
  /** false when the step stopped early (time budget) and must resume. */
  done: boolean;
}

function progressKey(rt: StepRuntime) {
  return String(rt.stepPosition);
}

async function forEachResumable<T>(
  rt: StepRuntime,
  items: T[],
  fn: (item: T, index: number) => Promise<void>,
): Promise<boolean> {
  const progress = { ...(rt.context.progress ?? {}) };
  let index = progress[progressKey(rt)] ?? 0;
  while (index < items.length) {
    if (Date.now() > rt.deadline) {
      rt.context.progress = { ...progress, [progressKey(rt)]: index };
      return false;
    }
    if (await rt.isCancelled()) throw new AppError("CONFLICT", "Execution cancelled.");
    await fn(items[index], index);
    index += 1;
    progress[progressKey(rt)] = index;
    rt.context.progress = progress;
  }
  return true;
}

async function ownerProfile(userId: string) {
  const [voice, settings] = await Promise.all([
    db.voiceProfile.findUnique({ where: { userId } }),
    db.userSettings.findUnique({ where: { userId } }),
  ]);
  return {
    whatISell: voice?.whatISell ?? "",
    themes: voice?.positions?.length ? voice.positions : [],
    timezone: settings?.timezone ?? "UTC",
    language: settings?.defaultLanguage ?? "EN",
  };
}

export async function executeStep(action: WorkflowActionType, rawConfig: unknown, rt: StepRuntime): Promise<StepResult> {
  const ctx: ExecutionContext = { ...rt.context };
  rt.context = ctx;

  switch (action) {
    case "GENERATE_IDEAS": {
      const cfg = parseStepConfig("GENERATE_IDEAS", rawConfig);
      const profile = await ownerProfile(rt.userId);
      const recentNotes = await db.storyBankEntry.findMany({
        where: { userId: rt.userId, deletedAt: null, createdAt: { gte: new Date(Date.now() - 14 * 86_400_000) } },
        select: { title: true, body: true },
        take: 5,
      });
      const res = await generateIdeas(
        { userId: rt.userId, automated: true },
        {
          count: cfg.count,
          themes: profile.themes,
          recentEvents: recentNotes.map((n) => `${n.title}: ${n.body}`).join("\n") || undefined,
          language: cfg.language,
          save: true,
        },
      );
      ctx.ideaIds = res.saved;
      await rt.log("INFO", `Generated ${res.saved.length} ideas.`);
      return { context: ctx, done: true };
    }

    case "GENERATE_PLAN": {
      const cfg = parseStepConfig("GENERATE_PLAN", rawConfig);
      const profile = await ownerProfile(rt.userId);
      const ideas = ctx.ideaIds?.length
        ? await db.contentIdea.findMany({ where: { id: { in: ctx.ideaIds }, userId: rt.userId } })
        : [];
      const startKey = addDaysToDateKey(zonedDateKey(new Date(), profile.timezone), cfg.startInDays);
      const plan = await generatePlan(
        rt.userId,
        {
          period: cfg.period,
          startDate: startKey,
          postsPerWeek: cfg.postsPerWeek,
          whatISell: profile.whatISell,
          themes: profile.themes,
          whatHappened: ideas.map((i) => `- ${i.title}: ${i.angle ?? ""}`).join("\n"),
          peopleToEngage: [],
          language: cfg.language,
          timezone: profile.timezone,
        },
        { automated: true },
      );
      ctx.planId = plan.id;
      ctx.calendarItemIds = plan.items.map((i) => i.id);
      if (ideas.length) {
        await db.contentIdea.updateMany({ where: { id: { in: ideas.map((i) => i.id) } }, data: { status: "PLANNED" } });
      }
      await rt.log("INFO", `Created plan with ${plan.items.length} slots.`, { planId: plan.id });
      return { context: ctx, done: true };
    }

    case "GENERATE_DRAFTS": {
      const cfg = parseStepConfig("GENERATE_DRAFTS", rawConfig);
      ctx.postIds = ctx.postIds ?? [];
      if (cfg.source === "IDEAS") {
        const ideas = await db.contentIdea.findMany({ where: { id: { in: ctx.ideaIds ?? [] }, userId: rt.userId }, take: cfg.max });
        const done = await forEachResumable(rt, ideas, async (idea) => {
          const res = await generatePostDraft(
            { userId: rt.userId, automated: true },
            { idea: `${idea.title}\n\n${idea.angle ?? ""}`, language: cfg.language, length: "MEDIUM", category: idea.category ?? undefined, hookFormulaId: idea.hookFormulaId, save: true, origin: "WORKFLOW" },
          );
          ctx.postIds!.push(res.post!.id);
          await db.contentIdea.update({ where: { id: idea.id }, data: { status: "DRAFTED" } });
          await rt.log("INFO", `Drafted "${res.post!.title}".`, { postId: res.post!.id });
        });
        return { context: ctx, done };
      }
      const itemIds =
        cfg.source === "TRIGGER_CALENDAR_ITEM"
          ? ctx.trigger?.calendarItemId
            ? [ctx.trigger.calendarItemId]
            : []
          : (ctx.calendarItemIds ?? []);
      const items = await db.contentCalendarItem.findMany({
        where: { id: { in: itemIds }, userId: rt.userId },
        orderBy: { scheduledFor: "asc" },
        take: cfg.max,
      });
      const done = await forEachResumable(rt, items, async (item) => {
        const res = await draftCalendarItem(rt.userId, item.id, { automated: true, language: cfg.language });
        if (!ctx.postIds!.includes(res.postId)) ctx.postIds!.push(res.postId);
        await rt.log("INFO", res.created ? "Drafted calendar slot." : "Slot already had a draft.", { postId: res.postId, calendarItemId: item.id });
      });
      return { context: ctx, done };
    }

    case "HUMANIZE": {
      const cfg = parseStepConfig("HUMANIZE", rawConfig);
      const posts = await db.post.findMany({ where: { id: { in: ctx.postIds ?? [] }, userId: rt.userId, deletedAt: null }, include: { currentVersion: true } });
      const done = await forEachResumable(rt, posts, async (post) => {
        if (!post.currentVersion || ["PUBLISHED", "PUBLISHING"].includes(post.status)) return;
        let finalText: string;
        if (cfg.aiRewrite) {
          const proposal = await proposeHumanization({ userId: rt.userId, automated: true }, post.id, { aiRewrite: true });
          finalText = proposal.proposed;
        } else {
          finalText = runDeterministicHumanizer(post.currentVersion.content, post.language).text;
        }
        if (finalText.trim() === post.currentVersion.content.trim()) {
          await rt.log("INFO", "Already clean; no new version.", { postId: post.id });
          return;
        }
        const after = runDeterministicHumanizer(finalText, post.language);
        await createVersion(rt.userId, post.id, {
          content: finalText,
          hashtags: post.currentVersion.hashtags,
          cta: post.currentVersion.cta,
          source: "HUMANIZER",
          changeNote: `Workflow humanizer${cfg.aiRewrite ? " (AI rewrite of flagged lines)" : ""}.`,
          humanizerReport: after.report as unknown as Prisma.InputJsonValue,
          detectorReport: { after: detectorSummary(after.after) } as Prisma.InputJsonValue,
          humanScore: Math.round(after.after.humanScore),
        });
        await rt.log("INFO", `Humanized: score ${Math.round(after.after.humanScore)} (${after.after.verdict}).`, { postId: post.id });
      });
      return { context: ctx, done };
    }

    case "AUDIT": {
      const posts = await db.post.findMany({ where: { id: { in: ctx.postIds ?? [] }, userId: rt.userId, deletedAt: null }, select: { id: true, title: true } });
      const done = await forEachResumable(rt, posts, async (post) => {
        const report = await auditPost({ userId: rt.userId, automated: true }, post.id);
        await rt.log("INFO", `Audited "${post.title}": quality ${report.overallScore}/100.`, { postId: post.id });
      });
      return { context: ctx, done };
    }

    case "CREATE_DRAFT": {
      const cfg = parseStepConfig("CREATE_DRAFT", rawConfig);
      if ((rt.context.progress ?? {})[progressKey(rt)]) return { context: ctx, done: true };
      const res = await generatePostDraft(
        { userId: rt.userId, automated: true },
        { idea: cfg.idea, language: cfg.language, length: "MEDIUM", category: cfg.category, save: true, origin: "WORKFLOW" },
      );
      ctx.postIds = [...(ctx.postIds ?? []), res.post!.id];
      ctx.progress = { ...(ctx.progress ?? {}), [progressKey(rt)]: 1 };
      await rt.log("INFO", `Drafted "${res.post!.title}".`, { postId: res.post!.id });
      return { context: ctx, done: true };
    }

    case "REQUEST_APPROVAL": {
      const posts = await db.post.findMany({ where: { id: { in: ctx.postIds ?? [] }, userId: rt.userId, deletedAt: null }, select: { id: true, status: true } });
      let requested = 0;
      for (const post of posts) {
        if (!["DRAFT", "REJECTED", "FAILED"].includes(post.status)) continue;
        await requestApproval(rt.userId, post.id, { actor: "WORKFLOW", workflowExecutionId: rt.executionId });
        requested += 1;
      }
      ctx.summary = { ...(ctx.summary ?? {}), approvalsRequested: requested };
      await rt.log("INFO", `Requested approval for ${requested} draft(s).`);
      if (requested) {
        await notify(rt.userId, {
          type: "DRAFTS_READY",
          title: `${requested} draft${requested === 1 ? "" : "s"} ready for review`,
          body: "Nothing is published until you approve it.",
          link: "/content?filter=review",
        });
      }
      return { context: ctx, done: true };
    }

    case "SCHEDULE_APPROVED": {
      const cfg = parseStepConfig("SCHEDULE_APPROVED", rawConfig);
      if (!rt.allowAutoPublish) {
        await rt.log("WARN", "Skipped: automatic publishing is not enabled for this workflow. Approved posts wait for you to schedule them.");
        return { context: ctx, done: true };
      }
      const ids = ctx.trigger?.postId ? [ctx.trigger.postId] : (ctx.postIds ?? []);
      const posts = await db.post.findMany({
        where: { id: { in: ids }, userId: rt.userId, status: "APPROVED", deletedAt: null },
        include: { calendarItem: true },
      });
      const settings = await db.userSettings.findUnique({ where: { userId: rt.userId } });
      const tz = settings?.timezone ?? "UTC";
      for (const post of posts) {
        let runAt = post.calendarItem?.scheduledFor ?? null;
        if (!runAt || runAt.getTime() < Date.now() + 5 * 60_000) {
          // Next day at the configured local hour (documented fallback, not an "optimal" time).
          const p = getZonedParts(new Date(Date.now() + 86_400_000), tz);
          runAt = zonedToUtc(p.year, p.month, p.day, cfg.fallbackHourLocal, 0, tz);
        }
        await schedulePost(rt.userId, post.id, runAt, { scheduledBy: "WORKFLOW", workflowId: rt.workflowId, workflowAllowsAutoPublish: rt.allowAutoPublish });
        await rt.log("INFO", `Scheduled "${post.title}" for ${runAt.toISOString()}.`, { postId: post.id });
      }
      return { context: ctx, done: true };
    }

    case "PUBLISH": {
      if (!rt.allowAutoPublish) {
        await rt.log("WARN", "Skipped: automatic publishing is not enabled for this workflow.");
        return { context: ctx, done: true };
      }
      const ids = ctx.trigger?.postId ? [ctx.trigger.postId] : (ctx.postIds ?? []);
      const posts = await db.post.findMany({ where: { id: { in: ids }, userId: rt.userId, status: "APPROVED", deletedAt: null }, select: { id: true, title: true } });
      // Publishing writes run one at a time and stop on the first failure (no retry loops).
      for (const post of posts) {
        await publishPost(rt.userId, post.id, { trigger: "WORKFLOW", scheduledBy: "WORKFLOW", workflowId: rt.workflowId, workflowExecutionId: rt.executionId });
        await rt.log("INFO", `Published "${post.title}".`, { postId: post.id });
      }
      return { context: ctx, done: true };
    }

    case "GENERATE_REPORT": {
      const cfg = parseStepConfig("GENERATE_REPORT", rawConfig);
      const report = await generatePerformanceReport(rt.userId, cfg.periodDays, { workflowExecutionId: rt.executionId });
      ctx.reportId = report.id;
      await rt.log("INFO", "Report generated.", { reportId: report.id });
      return { context: ctx, done: true };
    }

    case "NOTIFY": {
      const cfg = parseStepConfig("NOTIFY", rawConfig);
      await notify(rt.userId, {
        type: ctx.reportId ? "REPORT_READY" : "SYSTEM",
        title: cfg.title,
        body: cfg.body || undefined,
        link: ctx.reportId ? "/analytics#reports" : ctx.postIds?.length ? "/content?filter=review" : undefined,
      });
      await rt.log("INFO", "Notification sent.");
      return { context: ctx, done: true };
    }

    case "CHECK_CONNECTION": {
      await sweepConnectionExpiry();
      try {
        const result = await runHealthCheck(rt.userId);
        await rt.log("INFO", `LinkedIn connection: ${result.status} (${result.detail}).`);
      } catch (error) {
        await rt.log("WARN", error instanceof AppError ? error.message : "Health check failed.");
      }
      return { context: ctx, done: true };
    }

    default: {
      const exhaustive: never = action;
      throw new AppError("UNSUPPORTED", `Unknown action ${String(exhaustive)}`);
    }
  }
}
