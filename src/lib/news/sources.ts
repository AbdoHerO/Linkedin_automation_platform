import "server-only";

import { z } from "zod";

import { decodeEntities } from "@/services/repurpose";

/**
 * Public tech-news sources for the weekly news post. All three are read-only and need no key:
 *
 * - Hacker News (news.ycombinator.com) through the Algolia HN Search API, which Hacker News links from its footer:
 *     GET https://hn.algolia.com/api/v1/search?tags=story&numericFilters=created_at_i>T,points>N&hitsPerPage=50
 *     hits[]: objectID, title, url (absent for "Ask HN"), points, num_comments, created_at, story_text
 * - DEV (dev.to), the Forem API v1 (developers.forem.com/api). Reading published articles needs no API key:
 *     GET https://dev.to/api/articles?tag=java&top=7&per_page=10   Accept: application/vnd.forem.api-v1+json
 *     [] of: id, title, description, url, public_reactions_count, comments_count, published_at, tag_list
 * - The Hacker News (thehackernews.com, security news) through its official RSS feed:
 *     GET https://feeds.feedburner.com/TheHackersNews   RSS 2.0 items: title, link, description (CDATA), pubDate
 *
 * Verified on 2026-11-25 against the live endpoints. Each request is limited in time and size; one source failing
 * never stops the others.
 */

export const NEWS_SOURCES = ["HACKER_NEWS", "DEV_TO", "THE_HACKER_NEWS"] as const;
export type NewsSource = (typeof NEWS_SOURCES)[number];

export const NEWS_SOURCE_LABELS: Record<NewsSource, string> = {
  HACKER_NEWS: "Hacker News",
  DEV_TO: "DEV Community",
  THE_HACKER_NEWS: "The Hacker News",
};

export const HN_SEARCH_URL = "https://hn.algolia.com/api/v1/search";
export const DEV_ARTICLES_URL = "https://dev.to/api/articles";
export const THN_FEED_URL = "https://feeds.feedburner.com/TheHackersNews";
export const NEWS_FETCH_TIMEOUT_MS = 15_000;
const MAX_RESPONSE_BYTES = 3 * 1024 * 1024;
const USER_AGENT = "Mozilla/5.0 (compatible; LinkedInAssistant/1.0; weekly news reader)";

export interface NewsItem {
  /** Stable id: source prefix + the source's own id or link. */
  id: string;
  source: NewsSource;
  title: string;
  /** The article itself (for "Ask HN" posts, the discussion page). */
  url: string;
  /** Hacker News discussion page, when there is one. */
  discussionUrl: string | null;
  summary: string | null;
  /** Points (HN) or reactions (DEV); 0 for RSS. */
  score: number;
  comments: number;
  publishedAt: Date;
  tags: string[];
}

export type FetchLike = typeof fetch;

async function getText(url: string, fetchFn: FetchLike, accept: string): Promise<string> {
  const res = await fetchFn(url, {
    headers: { Accept: accept, "User-Agent": USER_AGENT },
    redirect: "follow",
    cache: "no-store",
    signal: AbortSignal.timeout(NEWS_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  const text = await res.text();
  if (text.length > MAX_RESPONSE_BYTES) throw new Error(`Response from ${new URL(url).host} is too large`);
  return text;
}

function httpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function clip(text: string | null | undefined, max: number): string | null {
  if (!text) return null;
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export function stripHtml(html: string): string {
  return decodeEntities(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, " "));
}

// ------------------------------------------------------------------ Hacker News (Algolia)

const hnHit = z.object({
  objectID: z.string(),
  title: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  points: z.number().nullable().optional(),
  num_comments: z.number().nullable().optional(),
  created_at: z.string(),
  story_text: z.string().nullable().optional(),
});
const hnResponse = z.object({ hits: z.array(z.unknown()) });

export async function fetchHackerNews(opts: { since: Date; minPoints?: number; limit?: number; fetch?: FetchLike }): Promise<NewsItem[]> {
  const since = Math.floor(opts.since.getTime() / 1000);
  const params = new URLSearchParams({
    tags: "story",
    numericFilters: `created_at_i>${since},points>${opts.minPoints ?? 100}`,
    hitsPerPage: String(opts.limit ?? 50),
  });
  const body = hnResponse.parse(JSON.parse(await getText(`${HN_SEARCH_URL}?${params}`, opts.fetch ?? fetch, "application/json")));
  const items: NewsItem[] = [];
  for (const raw of body.hits) {
    const hit = hnHit.safeParse(raw);
    if (!hit.success || !hit.data.title) continue;
    const discussion = `https://news.ycombinator.com/item?id=${encodeURIComponent(hit.data.objectID)}`;
    items.push({
      id: `hn:${hit.data.objectID}`,
      source: "HACKER_NEWS",
      title: clip(decodeEntities(hit.data.title), 300)!,
      url: httpUrl(hit.data.url) ?? discussion,
      discussionUrl: discussion,
      summary: clip(hit.data.story_text ? stripHtml(hit.data.story_text) : null, 600),
      score: hit.data.points ?? 0,
      comments: hit.data.num_comments ?? 0,
      publishedAt: new Date(hit.data.created_at),
      tags: [],
    });
  }
  return items.sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------ DEV (Forem API v1)

const devArticle = z.object({
  id: z.number(),
  title: z.string(),
  description: z.string().nullable().optional(),
  url: z.string(),
  public_reactions_count: z.number().nullable().optional(),
  positive_reactions_count: z.number().nullable().optional(),
  comments_count: z.number().nullable().optional(),
  published_at: z.string().nullable().optional(),
  tag_list: z.union([z.array(z.string()), z.string()]).nullable().optional(),
});

/** DEV tags are lowercase letters and digits only. */
export function normalizeDevTag(tag: string): string {
  return tag.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 30);
}

export async function fetchDevTo(opts: { tags: string[]; days?: number; perTag?: number; fetch?: FetchLike }): Promise<NewsItem[]> {
  const tags = [...new Set(opts.tags.map(normalizeDevTag).filter(Boolean))].slice(0, 10);
  const seen = new Map<string, NewsItem>();
  const errors: string[] = [];
  for (const tag of tags) {
    const params = new URLSearchParams({ tag, top: String(opts.days ?? 7), per_page: String(opts.perTag ?? 10) });
    let list: unknown;
    try {
      list = JSON.parse(await getText(`${DEV_ARTICLES_URL}?${params}`, opts.fetch ?? fetch, "application/vnd.forem.api-v1+json"));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
      continue;
    }
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      const a = devArticle.safeParse(raw);
      if (!a.success) continue;
      const url = httpUrl(a.data.url);
      if (!url) continue;
      const key = `dev:${a.data.id}`;
      if (seen.has(key)) continue;
      const tagList = Array.isArray(a.data.tag_list) ? a.data.tag_list : (a.data.tag_list ?? "").split(",").map((t) => t.trim()).filter(Boolean);
      seen.set(key, {
        id: key,
        source: "DEV_TO",
        title: clip(a.data.title, 300)!,
        url,
        discussionUrl: null,
        summary: clip(a.data.description, 600),
        score: a.data.public_reactions_count ?? a.data.positive_reactions_count ?? 0,
        comments: a.data.comments_count ?? 0,
        publishedAt: a.data.published_at ? new Date(a.data.published_at) : new Date(),
        tags: tagList.slice(0, 6),
      });
    }
  }
  if (!seen.size && errors.length) throw new Error(errors[0]);
  return [...seen.values()].sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------ The Hacker News (RSS)

export interface RssItem {
  title: string;
  link: string;
  description: string;
  pubDate: string | null;
}

function tagText(block: string, tag: string): string {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  if (!m) return "";
  const inner = m[1]!.trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(inner);
  return cdata ? cdata[1]! : decodeEntities(inner);
}

/** Minimal RSS 2.0 reader (title, link, description, pubDate). Atom feeds are not needed here. */
export function parseRss(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const re = /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const block = m[1]!;
    const title = stripHtml(tagText(block, "title")).trim();
    const link = tagText(block, "link").trim() || tagText(block, "guid").trim();
    if (!title || !link) continue;
    items.push({ title, link, description: stripHtml(tagText(block, "description")).trim(), pubDate: tagText(block, "pubDate").trim() || null });
  }
  return items;
}

export async function fetchTheHackerNews(opts: { since: Date; fetch?: FetchLike }): Promise<NewsItem[]> {
  const xml = await getText(THN_FEED_URL, opts.fetch ?? fetch, "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8");
  const items: NewsItem[] = [];
  for (const r of parseRss(xml)) {
    const url = httpUrl(r.link);
    if (!url) continue;
    const date = r.pubDate ? new Date(r.pubDate) : new Date();
    if (Number.isNaN(date.getTime()) || date < opts.since) continue;
    items.push({
      id: `thn:${url}`,
      source: "THE_HACKER_NEWS",
      title: clip(r.title, 300)!,
      url,
      discussionUrl: null,
      summary: clip(r.description, 700),
      score: 0,
      comments: 0,
      publishedAt: date,
      tags: ["security"],
    });
  }
  return items;
}

// ------------------------------------------------------------------ all sources

export interface CollectedNews {
  items: NewsItem[];
  errors: Array<{ source: NewsSource; message: string }>;
}

/**
 * Reads the chosen sources for the last `days` days and returns one list (most discussed first per source),
 * without the links in `exclude` (stories already used in recent weekly posts).
 */
export async function collectNews(opts: { sources: NewsSource[]; tags: string[]; days?: number; exclude?: string[]; now?: Date; fetch?: FetchLike }): Promise<CollectedNews> {
  const days = opts.days ?? 7;
  const since = new Date((opts.now ?? new Date()).getTime() - days * 86_400_000);
  const exclude = new Set((opts.exclude ?? []).map((u) => u.toLowerCase()));
  const jobs: Array<[NewsSource, Promise<NewsItem[]>]> = [];
  if (opts.sources.includes("HACKER_NEWS")) jobs.push(["HACKER_NEWS", fetchHackerNews({ since, fetch: opts.fetch }).then((l) => l.slice(0, 40))]);
  if (opts.sources.includes("DEV_TO")) jobs.push(["DEV_TO", fetchDevTo({ tags: opts.tags, days, fetch: opts.fetch }).then((l) => l.slice(0, 30))]);
  if (opts.sources.includes("THE_HACKER_NEWS")) jobs.push(["THE_HACKER_NEWS", fetchTheHackerNews({ since, fetch: opts.fetch }).then((l) => l.slice(0, 20))]);
  const settled = await Promise.allSettled(jobs.map(([, p]) => p));
  const items: NewsItem[] = [];
  const errors: CollectedNews["errors"] = [];
  settled.forEach((r, i) => {
    const source = jobs[i]![0];
    if (r.status === "fulfilled") items.push(...r.value.filter((it) => !exclude.has(it.url.toLowerCase())));
    else errors.push({ source, message: (r.reason instanceof Error ? r.reason.message : String(r.reason)).slice(0, 200) });
  });
  return { items, errors };
}
