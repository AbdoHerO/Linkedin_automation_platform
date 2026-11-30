import "server-only";

import type { AgentContext } from "@/agents/content-agent";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { renderNewsCard } from "@/lib/images/news-card";
import { logger } from "@/lib/logger";
import { removeLinks, unknownLinks } from "@/lib/news/links";
import { NEWS_SOURCE_LABELS, NEWS_SOURCES, collectNews, normalizeDevTag, type FetchLike, type NewsItem, type NewsSource } from "@/lib/news/sources";
import { saveAsset } from "@/lib/storage";
import { formatInZone, getZonedParts, isValidTimeZone, zonedToUtc } from "@/lib/time";
import { newsDigestPrompt, newsSelectPrompt, type NewsStory } from "@/prompts/news-digest";
import type { Language } from "@/prompts/shared";
import { finishAutomatedPost, getContentSettings } from "@/services/content";
import { notify } from "@/services/notifications";
import { assertPolicyAllows } from "@/services/policies";
import { createPost, recordMediaChange } from "@/services/posts";
import { fetchArticle } from "@/services/repurpose";

/**
 * Weekly tech news: once a week (Monday by default) the app reads Hacker News, DEV (Forem API) and The Hacker News,
 * Claude picks the 3-5 stories that matter most for the owner's audience and writes one post with the source links,
 * and the app draws an image card listing them. The post then follows the same rules as the daily posts: with
 * Auto Publish ON and every check passed it is approved and scheduled at the weekly time, otherwise it waits in
 * "Needs review".
 */

export interface WeeklyNewsSettings {
  enabled: boolean;
  /** 0 = Sunday … 6 = Saturday. */
  day: number;
  time: string;
  sources: NewsSource[];
  tags: string[];
  timezone: string;
  lastRunAt: Date | null;
}

export const DEFAULT_NEWS_TAGS = ["java", "springboot", "angular", "postgres", "devops", "ai", "security", "kubernetes"];
const ARTICLE_EXCERPT_CHARS = 5000;
const MAX_CANDIDATES = 90;
const RECENT_URLS_KEPT = 60;

function asSources(values: string[]): NewsSource[] {
  return values.filter((v): v is NewsSource => (NEWS_SOURCES as readonly string[]).includes(v));
}

export async function getWeeklyNewsSettings(userId: string): Promise<WeeklyNewsSettings> {
  const s = await db.userSettings.upsert({ where: { userId }, create: { userId }, update: {} });
  return {
    enabled: s.weeklyNews,
    day: s.weeklyNewsDay,
    time: s.weeklyNewsTime,
    sources: asSources(s.weeklyNewsSources),
    tags: s.weeklyNewsTags,
    timezone: isValidTimeZone(s.timezone) ? s.timezone : "UTC",
    lastRunAt: s.lastWeeklyNewsAt,
  };
}

export interface WeeklyNewsSettingsInput {
  enabled?: boolean;
  day?: number;
  time?: string;
  sources?: string[];
  tags?: string[];
}

export async function updateWeeklyNewsSettings(userId: string, input: WeeklyNewsSettingsInput) {
  const data: Record<string, unknown> = {};
  if (input.enabled !== undefined) data.weeklyNews = input.enabled;
  if (input.day !== undefined) {
    if (!Number.isInteger(input.day) || input.day < 0 || input.day > 6) throw new AppError("VALIDATION", "Day must be 0 (Sunday) to 6 (Saturday).");
    data.weeklyNewsDay = input.day;
  }
  if (input.time !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) throw new AppError("VALIDATION", "Time must look like 10:00.");
    data.weeklyNewsTime = input.time;
  }
  if (input.sources !== undefined) {
    const sources = [...new Set(asSources(input.sources))];
    if (!sources.length) throw new AppError("VALIDATION", "Choose at least one news source.");
    data.weeklyNewsSources = sources;
  }
  if (input.tags !== undefined) {
    const tags = [...new Set(input.tags.map(normalizeDevTag).filter(Boolean))].slice(0, 12);
    if (!tags.length) throw new AppError("VALIDATION", "Add at least one topic tag (for example java, angular, devops).");
    data.weeklyNewsTags = tags;
  }
  await db.userSettings.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  await audit({ userId, action: "settings.weekly_news_updated", entityType: "UserSettings", metadata: { keys: Object.keys(data) } });
  return getWeeklyNewsSettings(userId);
}

// ------------------------------------------------------------------ generation

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Week of 30 Nov 2026", in the owner's time zone. */
export function weekLabel(date: Date, timezone: string): string {
  const p = getZonedParts(date, timezone);
  return `Week of ${p.day} ${MONTHS[p.month - 1]} ${p.year}`;
}

/** Reads an article page; null when it can't be read. */
export type ArticleReader = (url: string) => Promise<string | null>;

/** Default reader: the SSRF-guarded article importer (15 s, 2 MB, public hosts only). */
const readArticleText: ArticleReader = async (url) => (await fetchArticle(url)).text;

async function articleExcerpt(item: NewsItem, read: ArticleReader): Promise<string | null> {
  // The discussion page of an "Ask HN" post is not an article.
  if (/^https:\/\/news\.ycombinator\.com\//.test(item.url)) return null;
  try {
    const raw = await read(item.url);
    if (!raw) return null;
    const text = raw.replace(/\n{3,}/g, "\n\n").trim();
    if (text.length < 200) return null;
    return text.length > ARTICLE_EXCERPT_CHARS ? `${text.slice(0, ARTICLE_EXCERPT_CHARS)}…` : text;
  } catch {
    return null;
  }
}

export interface WeeklyNewsResult {
  postId: string;
  stories: number;
  /** Sources that could not be read this time. */
  sourceErrors: string[];
  /** Checks that failed (they keep the post in review). */
  issues: string[];
}

/**
 * Reads the week's news and creates the weekly post (with its image) as a draft. Does not approve or schedule it:
 * the dispatcher hands it to finishAutomatedPost, a manual run leaves it in review.
 */
export interface WeeklyNewsDeps {
  now?: Date;
  /** Fetch used for the news sources (tests). */
  fetch?: FetchLike;
  /** Article reader (tests); defaults to the SSRF-guarded article importer. */
  readArticle?: ArticleReader;
}

export async function generateWeeklyNewsPost(ctx: AgentContext, opts: WeeklyNewsDeps = {}): Promise<WeeklyNewsResult> {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const now = opts.now ?? new Date();
  const [settings, raw, user] = await Promise.all([
    getWeeklyNewsSettings(ctx.userId),
    db.userSettings.findUnique({ where: { userId: ctx.userId }, select: { weeklyNewsRecentUrls: true, linkedinHandle: true, defaultLanguage: true, contentTopics: true } }),
    db.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { name: true } }),
  ]);
  // The name people see on LinkedIn (the connected profile), else the account name.
  const linkedin = await db.connectedAccount.findFirst({ where: { userId: ctx.userId, provider: "LINKEDIN" }, select: { displayName: true } });
  const authorName = linkedin?.displayName?.trim() || user.name;
  if (!settings.sources.length) throw new AppError("VALIDATION", "Choose at least one news source in Weekly tech news.");

  const collected = await collectNews({ sources: settings.sources, tags: settings.tags, exclude: raw?.weeklyNewsRecentUrls ?? [], now, fetch: opts.fetch });
  const sourceErrors = collected.errors.map((e) => `${NEWS_SOURCE_LABELS[e.source]}: ${e.message}`);
  if (collected.items.length < 3) {
    throw new AppError("PROVIDER_ERROR", `Not enough news could be read this week (${collected.items.length} stories).${sourceErrors.length ? ` ${sourceErrors.join(" ")}` : ""}`);
  }

  const audience = [...settings.tags, ...(raw?.contentTopics ?? [])].filter(Boolean).slice(0, 20).join(", ");
  const byId = new Map(collected.items.map((it) => [it.id, it]));
  const candidates = collected.items.slice(0, MAX_CANDIDATES);
  const selection = await runPrompt(
    newsSelectPrompt,
    {
      audience,
      candidates: candidates.map((c) => ({
        id: c.id,
        source: NEWS_SOURCE_LABELS[c.source],
        title: c.title,
        summary: c.summary,
        url: c.url,
        score: c.score,
        comments: c.comments,
        publishedAt: c.publishedAt.toISOString().slice(0, 10),
        tags: c.tags,
      })),
    },
    { userId: ctx.userId },
  );
  const picked = [...new Set(selection.data.picks.map((p) => p.itemId))].map((id) => byId.get(id)).filter((x): x is NewsItem => Boolean(x)).slice(0, 5);
  if (!picked.length) throw new AppError("PROVIDER_ERROR", "No useful story was found in this week's news.");

  const excerpts = await Promise.all(picked.map((item) => articleExcerpt(item, opts.readArticle ?? readArticleText)));
  const stories: NewsStory[] = picked.map((item, i) => ({
    id: item.id,
    source: NEWS_SOURCE_LABELS[item.source],
    title: item.title,
    url: item.url,
    discussionUrl: item.discussionUrl,
    summary: item.summary,
    article: excerpts[i] ?? null,
  }));

  const language = (raw?.defaultLanguage ?? "EN") as Language;
  const label = weekLabel(now, settings.timezone);
  const written = await runPrompt(
    newsDigestPrompt,
    { language, audience, weekLabel: label, stories },
    { userId: ctx.userId, context: await buildVoiceContext(ctx.userId) },
  );
  const draft = written.data;

  const issues: string[] = [];
  const allowed = stories.flatMap((s) => [s.url, ...(s.discussionUrl ? [s.discussionUrl] : [])]);
  const strange = unknownLinks(draft.content, allowed);
  let content = draft.content;
  if (strange.length) {
    content = removeLinks(content, strange);
    issues.push(`link not from the sources removed (${strange.length})`);
  }
  const linked = stories.filter((s) => content.includes(s.url) || (s.discussionUrl && content.includes(s.discussionUrl)));
  if (linked.length < stories.length) issues.push(`${stories.length - linked.length} story without its source link`);

  const post = await createPost(ctx.userId, {
    title: draft.title || label,
    origin: "WORKFLOW",
    category: "INDUSTRY_INSIGHT",
    language,
    content,
    source: "AI_GENERATION",
    sourceType: "WEEKLY_NEWS",
    sourceRef: label,
    changeNote: `Weekly tech news: ${stories.length} stories from ${[...new Set(stories.map((s) => s.source))].join(", ")}.`,
    aiMetadata: { promptKeys: [newsSelectPrompt.key, newsDigestPrompt.key], stories: stories.map((s) => ({ source: s.source, url: s.url })) },
  });

  try {
    const image = await renderNewsCard({
      weekLabel: label,
      title: draft.card.title,
      items: draft.card.items.map((it) => ({ headline: it.headline, takeaway: it.takeaway, source: it.source })),
      sources: [...new Set(stories.map((s) => s.source))],
      authorName,
      authorHandle: raw?.linkedinHandle ?? null,
    });
    await saveAsset({
      userId: ctx.userId,
      kind: "IMAGE",
      fileName: `weekly-news-${now.toISOString().slice(0, 10)}.png`,
      mimeType: "image/png",
      data: image,
      postId: post.id,
      altText: draft.altText.slice(0, 1000),
      title: "Weekly tech news card",
    });
    await db.post.update({ where: { id: post.id }, data: { format: "IMAGE" } });
    await recordMediaChange(ctx.userId, post.id, "Weekly news card added.");
  } catch (error) {
    logger.warn("weekly_news.image_failed", { postId: post.id, error });
    issues.push("the image card could not be drawn");
  }

  const recent = [...new Set([...stories.map((s) => s.url), ...(raw?.weeklyNewsRecentUrls ?? [])])].slice(0, RECENT_URLS_KEPT);
  await db.userSettings.update({ where: { userId: ctx.userId }, data: { weeklyNewsRecentUrls: recent } });
  await audit({
    userId: ctx.userId,
    actorType: ctx.automated ? "SYSTEM" : "USER",
    action: "weekly_news.generated",
    entityType: "Post",
    entityId: post.id,
    metadata: { stories: stories.length, sources: [...new Set(stories.map((s) => s.source))], issues, sourceErrors },
  });
  return { postId: post.id, stories: stories.length, sourceErrors, issues };
}

// ------------------------------------------------------------------ manual run and the weekly run

/** "Write this week's news now": a draft for review, whatever the day (does not use up the automatic run). */
export async function generateWeeklyNewsNow(userId: string, deps: WeeklyNewsDeps = {}) {
  return generateWeeklyNewsPost({ userId }, deps);
}

function minutesOf(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 10) * 60 + (m ?? 0);
}

/** A failed weekly run is retried this many times in total, this many minutes apart, on the same day. */
export const WEEKLY_NEWS_MAX_ATTEMPTS = 3;
export const WEEKLY_NEWS_RETRY_MINUTES = 30;
/** Failures that a retry cannot fix (the owner has to change something first). */
const NOT_RETRYABLE = new Set(["POLICY_BLOCKED", "VALIDATION", "PERMISSION_RESTRICTED", "CONFIG_MISSING"]);

/**
 * Called by the dispatcher. On the chosen day, from about two hours before the chosen time, the day is claimed
 * atomically (so two dispatchers can't write it twice), the post is written, then Auto Publish rules decide.
 * A failure (for example Claude or a source being unavailable) is retried up to WEEKLY_NEWS_MAX_ATTEMPTS times,
 * WEEKLY_NEWS_RETRY_MINUTES apart; when the posting time has passed, the post goes out about 10 minutes later.
 */
export async function runDueWeeklyNews(now = new Date(), deps: Omit<WeeklyNewsDeps, "now"> = {}) {
  const owners = await db.userSettings.findMany({ where: { weeklyNews: true }, select: { userId: true } });
  let generated = 0;
  for (const { userId } of owners) {
    const w = await getWeeklyNewsSettings(userId);
    const parts = getZonedParts(now, w.timezone);
    if (parts.weekday !== w.day) continue;
    const postAt = minutesOf(w.time);
    if (parts.hour * 60 + parts.minute < Math.max(5 * 60, postAt - 120)) continue;
    const startOfDay = zonedToUtc(parts.year, parts.month, parts.day, 0, 0, w.timezone);

    // First run of the day, or a retry that is due.
    let attempt = 1;
    const fresh = await db.userSettings.updateMany({
      where: { userId, weeklyNews: true, OR: [{ lastWeeklyNewsAt: null }, { lastWeeklyNewsAt: { lt: startOfDay } }] },
      data: { lastWeeklyNewsAt: now, weeklyNewsAttempts: 1, weeklyNewsRetryAt: null },
    });
    if (fresh.count !== 1) {
      const retry = await db.userSettings.updateMany({
        where: { userId, weeklyNews: true, lastWeeklyNewsAt: { gte: startOfDay }, weeklyNewsRetryAt: { lte: now } },
        data: { weeklyNewsRetryAt: null, weeklyNewsAttempts: { increment: 1 } },
      });
      if (retry.count !== 1) continue;
      attempt = (await db.userSettings.findUniqueOrThrow({ where: { userId }, select: { weeklyNewsAttempts: true } })).weeklyNewsAttempts;
    }

    try {
      const res = await generateWeeklyNewsPost({ userId, automated: true }, { ...deps, now });
      const content = await getContentSettings(userId);
      const postingAt = zonedToUtc(parts.year, parts.month, parts.day, Math.floor(postAt / 60), postAt % 60, w.timezone);
      await finishAutomatedPost(userId, res.postId, content, postingAt, { label: "This week's tech news", extraReasons: res.issues });
      generated += 1;
    } catch (error) {
      const code = error instanceof AppError ? error.code : "UNKNOWN";
      const message = (error instanceof AppError ? error.message : "Unexpected error.").slice(0, 260);
      logger.warn("weekly_news.failed", { userId, attempt, errorCode: code });
      if (attempt < WEEKLY_NEWS_MAX_ATTEMPTS && !NOT_RETRYABLE.has(code)) {
        const retryAt = new Date(now.getTime() + WEEKLY_NEWS_RETRY_MINUTES * 60_000);
        await db.userSettings.update({ where: { userId }, data: { weeklyNewsRetryAt: retryAt } });
        await notify(userId, {
          type: "SYSTEM",
          severity: "WARNING",
          title: `This week's tech news failed, retrying at ${formatInZone(retryAt, w.timezone, { weekday: undefined, day: undefined, month: undefined })}`,
          body: `Attempt ${attempt} of ${WEEKLY_NEWS_MAX_ATTEMPTS}: ${message}`,
          link: "/content",
        });
      } else {
        await notify(userId, {
          type: "SYSTEM",
          severity: "ERROR",
          title: "This week's tech news could not be written",
          body: `${message}${attempt > 1 ? ` (after ${attempt} attempts)` : ""}`,
          link: "/content",
        });
      }
    }
  }
  return generated;
}
