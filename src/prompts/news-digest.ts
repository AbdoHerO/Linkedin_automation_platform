import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner, wrapUntrusted } from "@/lib/ai/untrusted";

import { languageInstruction, type Language } from "./shared";

/**
 * Weekly tech news, in two calls:
 * 1. news-select: from ~90 headlines of the week (Hacker News, DEV, The Hacker News), pick the 3-5 stories that are
 *    most useful for the owner's audience.
 * 2. news-digest: write ONE LinkedIn post about them from the stories' own text (titles, summaries and, when the
 *    page could be read, an excerpt of the article), plus the text of the image card.
 * Headlines and articles are third-party material: they are wrapped as untrusted input.
 */

export interface NewsCandidate {
  id: string;
  source: string;
  title: string;
  summary: string | null;
  url: string;
  score: number;
  comments: number;
  publishedAt: string;
  tags: string[];
}

export const newsSelectSchema = z.object({
  picks: z
    .array(
      z.object({
        itemId: z.string().describe("The id of a candidate, exactly as given"),
        reason: z.string().max(300).describe("One sentence: why this story matters to the audience"),
      }),
    )
    .min(1)
    .max(5)
    .describe("3 to 5 stories, best first; fewer only if the week has fewer useful ones"),
  theme: z.string().max(120).describe("What connects the picks this week, in a few words (empty if nothing)"),
});

export interface NewsSelectInput {
  audience: string;
  candidates: NewsCandidate[];
}

export const newsSelectPrompt = definePrompt({
  key: "news-select",
  version: "1.0.0",
  feature: "NEWS_DIGEST",
  description: "Week's headlines -> the 3-5 stories most useful for the owner's audience",
  sources: ["app: weekly tech news"],
  effort: "low",
  maxTokens: 2000,
  schema: newsSelectSchema,
  system: `You are the editor of a weekly tech-news post on LinkedIn for software developers and tech leads.

From the candidate stories of the week, pick the 3 to 5 that a working developer in the audience would most want to know about.

PREFER
- Releases, deprecations, security vulnerabilities and incidents, important changes in tools, languages, frameworks, databases, cloud and AI that the audience uses, and practical engineering lessons.
- Variety: not five stories about the same thing. At most one security story unless the audience is about security.
- Stories with enough substance in their title and summary to say something accurate.
- High scores and many comments break ties, they do not decide alone.

AVOID
- Politics, celebrity, finance and stock news, lawsuits and drama, pure maths or science unless developers are directly affected, opinion rants, "Show HN" toys with no lesson, job posts, and anything vague or clickbait.
- Stories whose title alone could be misread.

Return only ids that appear in the candidates.`,
  buildUser: (input: NewsSelectInput) =>
    [
      wrapOwner("audience", `The audience follows: ${input.audience}`),
      wrapUntrusted(
        "news_candidates",
        input.candidates
          .map(
            (c) =>
              `id: ${c.id}\nsource: ${c.source}\ntitle: ${c.title}\n${c.summary ? `summary: ${c.summary}\n` : ""}link: ${c.url}\nscore: ${c.score} · comments: ${c.comments} · date: ${c.publishedAt}${c.tags.length ? ` · tags: ${c.tags.join(", ")}` : ""}`,
          )
          .join("\n---\n"),
      ),
    ].join("\n\n"),
});

export const newsDigestSchema = z.object({
  title: z.string().max(90).describe("Internal working title, a few words"),
  content: z
    .string()
    .min(300)
    .max(2900)
    .describe("The complete LinkedIn post, including the source links and the hashtags line"),
  card: z.object({
    title: z.string().min(3).max(70).describe("Title of the image card, e.g. 'This week in tech' variants or the theme"),
    items: z
      .array(
        z.object({
          headline: z.string().min(3).max(80).describe("The story in a few words"),
          takeaway: z.string().max(110).describe("What it means for a developer, one short line"),
          source: z.string().max(30).describe("Source label exactly as given (e.g. Hacker News)"),
        }),
      )
      .min(1)
      .max(5),
  }),
  altText: z.string().min(10).max(250).describe("Alternative text for the image card"),
});

export interface NewsStory {
  id: string;
  source: string;
  title: string;
  url: string;
  discussionUrl: string | null;
  summary: string | null;
  /** Excerpt of the article page, when it could be read. */
  article: string | null;
}

export interface NewsDigestInput {
  language: Language;
  audience: string;
  weekLabel: string;
  stories: NewsStory[];
}

export const newsDigestPrompt = definePrompt({
  key: "news-digest",
  version: "1.0.1",
  feature: "NEWS_DIGEST",
  description: "Selected stories -> one weekly tech-news LinkedIn post with sources, plus the image card text",
  sources: ["app: weekly tech news"],
  effort: "medium",
  maxTokens: 6000,
  schema: newsDigestSchema,
  system: `You write the owner's weekly tech-news post on LinkedIn, for software developers and tech leads. It must read like a senior engineer wrote it after reading the week's news: precise, useful, calm.

ACCURACY (non-negotiable)
- Every fact comes from the supplied stories: their title, summary and article excerpt. Never add versions, numbers, dates, names, quotes or consequences that the material does not state. If a story only has a title, say only what the title says, and keep it short.
- Never present a claim from a story as confirmed when the story reports it as a claim, a rumour or a vendor benchmark.
- Every link in the post is copied exactly from the stories' "link" values. No other links.

SHAPE
- Line 1: a hook that names the week's most useful news in concrete terms (not "Here is this week's news"). Line 2 adds why it matters.
- Then one short block per story, numbered "1.", "2.", ...: what happened in one or two sentences, then what it means or what to do, then its link on its own line.
- The story named in the hook is block 1; the others follow in order of usefulness. Keep card.items in the same order.
- Then one closing line with a specific question for the reader.
- Last line: exactly 3 hashtags that people follow (for example #Java #DevOps #CyberSecurity).
- 1,100 to 2,200 characters in total. Short sentences. A blank line between blocks.

STYLE
- Plain professional language. No emojis. No em dashes or en dashes as punctuation. Avoid stock AI vocabulary (delve, leverage, robust, seamless, crucial, game-changer, landscape, unlock, "in today's fast-paced world").
- Never mention or hint that the post was written by AI, a tool or an automation, and never write "this week's digest was compiled". Write as the owner, who read the news.
- No first-person stories or results; at most one short opinion ("I would patch this first.").

CARD
- card.items: one per story, same order. headline 3-9 words; takeaway one practical line; source = the story's source label.`,
  buildUser: (input: NewsDigestInput) =>
    [
      `Language: ${languageInstruction(input.language)}`,
      wrapOwner("audience", `Audience: ${input.audience}\nWeek: ${input.weekLabel}`),
      wrapUntrusted(
        "news_stories",
        input.stories
          .map(
            (s, i) =>
              `STORY ${i + 1}\nsource: ${s.source}\ntitle: ${s.title}\nlink: ${s.url}${s.discussionUrl && s.discussionUrl !== s.url ? `\ndiscussion: ${s.discussionUrl}` : ""}${s.summary ? `\nsummary: ${s.summary}` : ""}${s.article ? `\narticle excerpt:\n${s.article}` : ""}`,
          )
          .join("\n\n======\n\n"),
      ),
    ]
      .filter(Boolean)
      .join("\n\n"),
});
