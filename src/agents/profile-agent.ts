import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ContentLanguage } from "@/generated/prisma/enums";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { profileOptimizerPrompt, type ProfileOptimizerOutput } from "@/prompts/profile-optimizer";
import { assertPolicyAllows } from "@/services/policies";
import {
  buildBreakdown,
  checkAboutBody,
  checkAboutOpening,
  checkHeadline,
  computeRubricTotal,
  createProfileAnalysis,
  estimateRescore,
  fixOrder,
  getProfile,
  mergeSkills,
  parseSkills,
  profileSnapshot,
  type ProfileBreakdownRecord,
  type ProfileRewrites,
} from "@/services/profile";

import { detectorSummary, runDeterministicHumanizer, type AgentContext } from "./content-agent";

/**
 * Profile agent (Module 12, li-profile): score -> rewrite in fix-first order -> honest re-score.
 * Every rewrite goes through the deterministic humanizer (li-human). Results are stored as a
 * ProfileAnalysis row; nothing is ever sent to LinkedIn.
 */

export const FEATURED_SLOT_LABELS: Record<string, string> = {
  BEST_POST: "Best post",
  PROOF_ASSET: "Proof",
  CONTACT: "Contact",
};

/** Deterministic humanizer pass; if it would delete the whole line (a stock phrase), the line is kept. */
function clean(text: string, language: string): string {
  const original = text?.trim() ?? "";
  if (!original) return "";
  return runDeterministicHumanizer(original, language).text.trim() || original;
}

/** Humanizes and validates the model's rewrites, and formats each section as copy-ready text. */
export function buildRewrites(
  raw: ProfileOptimizerOutput["rewrites"],
  opts: { language: string; ownerName?: string | null; currentSkills?: string | null },
): ProfileRewrites {
  const { language } = opts;
  const headlineOptions = raw.headlineOptions.slice(0, 3).map((option) => {
    const text = clean(option.text, language).replace(/\s*\n+\s*/g, " ");
    return {
      text,
      whatForWhom: option.whatForWhom.trim(),
      proof: option.proof.trim(),
      howToStart: option.howToStart.trim(),
      why: option.why.trim(),
      chars: text.length,
      issues: checkHeadline(text),
    };
  });

  const opening = clean(raw.aboutOpening, language);
  const body = clean(raw.aboutBody, language);
  const full = [opening, body].filter(Boolean).join("\n\n");
  const fullDetector = full ? detectorSummary(runDeterministicHumanizer(full, language).after) : null;

  const order = ["BEST_POST", "PROOF_ASSET", "CONTACT"];
  const featuredItems = [...raw.featured]
    .sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot))
    .slice(0, 3)
    .map((item) => ({
      slot: item.slot,
      label: FEATURED_SLOT_LABELS[item.slot] ?? item.slot,
      title: clean(item.title, language),
      description: clean(item.description, language),
    }));
  const featuredText = featuredItems.map((item, i) => `${i + 1}. ${item.label}: ${item.title}\n${item.description}`).join("\n\n");

  const role = {
    title: raw.currentRole.title.trim(),
    scope: clean(raw.currentRole.scope, language),
    bullets: raw.currentRole.bullets.slice(0, 3).map((b) => clean(b, language)).filter(Boolean),
  };
  const roleText = [role.title, role.scope, ...role.bullets.map((b) => `• ${b}`)].filter(Boolean).join("\n");

  const roles = raw.experience.map((r) => ({
    title: r.title.trim(),
    scope: clean(r.scope, language),
    bullets: r.compressed ? [] : r.bullets.slice(0, 3).map((b) => clean(b, language)).filter(Boolean),
    compressed: r.compressed,
  }));
  const experienceText = roles
    .map((r) => (r.compressed ? `${r.title}: ${r.scope}` : [r.title, r.scope, ...r.bullets.map((b) => `• ${b}`)].filter(Boolean).join("\n")))
    .join("\n\n");

  const banner = { line: clean(raw.banner.line, language), contact: clean(raw.banner.contact, language) };

  const existingSkills = parseSkills(opts.currentSkills);
  const top3 = parseSkills(raw.skillsTop3.join("\n")).slice(0, 3);
  const merged = mergeSkills(top3, existingSkills);
  const lineSeparated = (opts.currentSkills ?? "").split("\n").length > (opts.currentSkills ?? "").split(",").length;

  return {
    v: 1,
    language,
    headlineOptions,
    about: {
      opening,
      body,
      full,
      openingIssues: checkAboutOpening(opening, opts.ownerName),
      bodyIssues: checkAboutBody(body, language),
      detector: fullDetector,
    },
    featured: { items: featuredItems, text: featuredText },
    currentRole: { ...role, text: roleText },
    experience: { roles, text: experienceText },
    banner: { ...banner, text: [banner.line, banner.contact].filter(Boolean).join("\n") },
    skills: { top3, merged, text: merged.join(lineSeparated ? "\n" : ", ") },
    positioning: {
      statement: clean(raw.positioning.statement, language),
      targetAudience: clean(raw.positioning.targetAudience, language),
      brandPillars: raw.positioning.brandPillars.slice(0, 3).map((p) => p.trim()).filter(Boolean),
    },
  };
}

/** "Score my profile": scores every rubric item, rewrites, re-scores and stores a ProfileAnalysis. */
export async function optimizeProfile(ctx: AgentContext, opts: { language?: ContentLanguage } = {}) {
  await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
  const profile = await getProfile(ctx.userId);
  const snapshot = profileSnapshot(profile);
  if (!snapshot.headline && !snapshot.about) {
    throw new AppError("VALIDATION", "Paste and save at least your headline and about section before scoring.");
  }
  assertMaxLength("Profile", Object.values(snapshot).join("\n"), 40_000);

  const [settings, owner] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: ctx.userId }, select: { defaultLanguage: true } }),
    db.user.findUnique({ where: { id: ctx.userId }, select: { name: true } }),
  ]);
  const language = opts.language ?? settings?.defaultLanguage ?? "EN";
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(profileOptimizerPrompt, { profile: snapshot, language, ownerName: owner?.name ?? null }, { userId: ctx.userId, context });
  const out = res.data;

  const items = buildBreakdown(out.scores, snapshot);
  const score = computeRubricTotal(items);
  const rescore = estimateRescore(items, out.rescore);
  const rewrites = buildRewrites(out.rewrites, { language, ownerName: owner?.name, currentSkills: snapshot.skills });
  const breakdown: ProfileBreakdownRecord = { v: 1, items, fixOrder: fixOrder(items).map((i) => i.id), rescore };
  const meta = aiMetadata(res, { promptKey: profileOptimizerPrompt.key, promptVersion: profileOptimizerPrompt.version });

  const row = await createProfileAnalysis(ctx.userId, {
    input: { profile: snapshot, language } as Prisma.InputJsonValue,
    score,
    breakdown: breakdown as unknown as Prisma.InputJsonValue,
    rewrites: rewrites as unknown as Prisma.InputJsonValue,
    rescore: rescore.total,
    notes: out.summary.trim() || null,
    aiMetadata: { ...meta, needsInput: out.needsInput, notes: out.notes, language } as unknown as Prisma.InputJsonValue,
  });
  return { analysisId: row.id, score, rescore: rescore.total };
}
