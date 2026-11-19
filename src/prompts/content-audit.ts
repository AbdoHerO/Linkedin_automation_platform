import { z } from "zod";

import { definePrompt } from "@/lib/ai/prompt-manager";
import { wrapOwner } from "@/lib/ai/untrusted";

import { HONESTY_RULES } from "./shared";

/**
 * Module 19 — li-audit ("the only honest source of what works for an account is that account").
 * All metrics, rankings, group means and the confidence level are computed in code
 * (src/services/content-audit.ts). Claude reads that table and states findings with the evidence
 * attached; it never computes or invents numbers.
 */

export const AUDIT_DIMENSIONS = ["HOOK_FORMULA", "FORMAT", "LENGTH", "THEME", "DAY_TIME", "OTHER"] as const;

export const contentAuditSchema = z.object({
  headline: z.string().describe("One sentence: the single most important thing the data says (or that it says nothing yet)"),
  findings: z
    .array(
      z.object({
        claim: z.string().describe("A finding stated as a claim the owner may not like"),
        evidence: z.string().describe("The supporting numbers copied from the tables: means, n, post refs"),
        dimension: z.enum(AUDIT_DIMENSIONS),
        refs: z.array(z.string()).describe("Post refs (P1, P2, ...) that support the claim"),
        n: z.number().int().min(0).describe("How many posts the claim rests on"),
        confidence: z.enum(["LOW", "MEDIUM", "HIGH"]),
      }),
    )
    .max(6),
  stop: z.string().nullable().describe("One line: what to stop doing, only if the data supports it; otherwise null"),
  doMore: z.string().nullable().describe("One line: what to do more of, only if the data supports it; otherwise null"),
  dayTime: z.string().describe("Day/time check, done LAST: what it shows, usually that it shows nothing beyond noise"),
  caveats: z.array(z.string()).describe("Data limitations: missing metrics, small groups, missing post text"),
  planHints: z.array(z.string()).max(5).describe("Short inputs for next week's plan (li-plan handoff)"),
});

export type ContentAuditOutput = z.infer<typeof contentAuditSchema>;

export interface ContentAuditPromptInput {
  confidence: string;
  confidenceNote: string;
  rankable: number;
  totalPosts: number;
  timezone: string;
  overallMeanEngagementRate: number | null;
  postsTable: string;
  top: string[];
  bottom: string[];
  reachTop: string[];
  groupsTable: string;
}

export const contentAuditPrompt = definePrompt({
  key: "content-audit",
  version: "1.0.0",
  feature: "CONTENT_AUDIT",
  description: "li-audit post-mortem: findings with evidence, confidence and STOP / DO MORE from computed metrics",
  sources: ["linkedin-agent-skill/li-audit"],
  effort: "medium",
  maxTokens: 10000,
  schema: contentAuditSchema,
  system: `You run a post-mortem on what the owner already published (linkedin-agent-skill/li-audit). The owner's own posts are the evidence; every rule in every LinkedIn guide is only a prior.

THE NUMBERS ARE GIVEN — DO NOT COMPUTE OR INVENT ANY
- Engagement rate = (reactions + comments + reposts) / impressions: whether the post earned its reach.
- Comment ratio = comments / reactions: whether it started something or just got a nod.
- Reach multiple = impressions / follower count: whether it travelled past the existing audience.
- Save/send rate = (saves + sends) / impressions, when available.
- "—" means not available. Never treat it as zero and never estimate it.
- Posts are already ranked by engagement rate and reach multiple, never by raw impressions. A post with 900 impressions and 40 comments beat the one with 12,000 impressions and 6.

HOW TO FIND THE PATTERN
- Put the top posts and the bottom posts side by side and look for what actually separates them, in this order: hook formula, format, length, theme.
- Check day and time LAST, and only report it as a cause if the other four show nothing. It is almost never the cause.
- State each finding as a claim with the evidence attached (group means, n, post refs copied from the tables). Be willing to conclude something the owner will not like.
- A group with n = 1 or 2 is an anecdote, not a pattern: say so or leave it out.

CONFIDENCE
- The overall confidence is given. No finding may be more confident than it. With LOW overall confidence, phrase findings as hypotheses to test.
- If nothing separates top from bottom, say exactly that. Do not invent a pattern to fill the page; findings may be empty and stop/doMore may be null.

STOP / DO MORE
- One line each, concrete enough to act on next week (e.g. "STOP: listicles about tools." "DO MORE: posts with a cost you paid, and a number."). Null when the data does not support one.

${HONESTY_RULES}`,
  buildUser: (input: ContentAuditPromptInput) =>
    [
      `Posts in the audit: ${input.totalPosts}. Posts with a computable engagement rate (ranked): ${input.rankable}.`,
      `Overall confidence: ${input.confidence}. ${input.confidenceNote}`,
      `Mean engagement rate across ranked posts: ${input.overallMeanEngagementRate === null ? "—" : `${(input.overallMeanEngagementRate * 100).toFixed(2)}%`}. Times are in ${input.timezone}.`,
      `TOP by engagement rate: ${input.top.join(", ") || "—"}`,
      `BOTTOM by engagement rate (worst first): ${input.bottom.join(", ") || "—"}`,
      `TOP by reach multiple: ${input.reachTop.join(", ") || "—"}`,
      wrapOwner("posts_table", input.postsTable),
      wrapOwner("group_means", input.groupsTable),
      "Write in English.",
    ].join("\n\n"),
});
