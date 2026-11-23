import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { ContentLanguage } from "@/generated/prisma/enums";
import { aiMetadata } from "@/lib/ai/anthropic-client";
import { runPrompt } from "@/lib/ai/prompt-manager";
import { assertMaxLength } from "@/lib/ai/untrusted";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { profileOptimizerPrompt, type ProfileOptimizerOutput } from "@/prompts/profile-optimizer";
import { profilePdfReaderPrompt, type ProfilePdfReaderOutput } from "@/prompts/profile-pdf-reader";
import { assertPolicyAllows } from "@/services/policies";
import {
  PROFILE_FIELD_LIMITS,
  buildBreakdown,
  checkAboutBody,
  checkAboutOpening,
  checkHeadline,
  checkKeywords,
  computeRubricTotal,
  createProfileAnalysis,
  discardProfilePdf,
  estimateRescore,
  fixOrder,
  getCareerTargetRoles,
  getProfile,
  mergeSkills,
  parseSkills,
  profileSnapshot,
  type ProfileBreakdownRecord,
  type ProfileField,
  type ProfileRewrites,
} from "@/services/profile";
import { loadPdfSource } from "@/services/repurpose";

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

  const [settings, owner, targetRoles] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: ctx.userId }, select: { defaultLanguage: true } }),
    db.user.findUnique({ where: { id: ctx.userId }, select: { name: true } }),
    getCareerTargetRoles(ctx.userId),
  ]);
  const language = opts.language ?? settings?.defaultLanguage ?? "EN";
  const context = await buildVoiceContext(ctx.userId);
  const res = await runPrompt(
    profileOptimizerPrompt,
    { profile: snapshot, language, ownerName: owner?.name ?? null, targetRoles },
    { userId: ctx.userId, context },
  );
  const out = res.data;
  const keywords = checkKeywords(snapshot, out.keywords, targetRoles);

  const items = buildBreakdown(out.scores, snapshot);
  const score = computeRubricTotal(items);
  const rescore = estimateRescore(items, out.rescore);
  const rewrites = buildRewrites(out.rewrites, { language, ownerName: owner?.name, currentSkills: snapshot.skills });
  const breakdown: ProfileBreakdownRecord = { v: 1, items, fixOrder: fixOrder(items).map((i) => i.id), rescore };
  const meta = aiMetadata(res, { promptKey: profileOptimizerPrompt.key, promptVersion: profileOptimizerPrompt.version });

  const row = await createProfileAnalysis(ctx.userId, {
    input: { profile: snapshot, language, targetRoles } as Prisma.InputJsonValue,
    score,
    breakdown: breakdown as unknown as Prisma.InputJsonValue,
    rewrites: rewrites as unknown as Prisma.InputJsonValue,
    rescore: rescore.total,
    notes: out.summary.trim() || null,
    aiMetadata: { ...meta, needsInput: out.needsInput, notes: out.notes, language, keywords } as unknown as Prisma.InputJsonValue,
  });
  return { analysisId: row.id, score, rescore: rescore.total, missingKeywords: keywords.missing.length };
}

/** Sections of LinkedIn's PDF export, mapped to the stored profile fields. */
const PDF_FIELDS = ["headline", "about", "currentRole", "experience", "skills", "contactInfo", "linkedinProfileUrl"] as const satisfies ReadonlyArray<ProfileField>;
export type PdfProfileField = (typeof PDF_FIELDS)[number];

/** Cleans what Claude copied out of the PDF: trimmed, within the field limits, a valid profile URL or none. */
export function profileFromPdf(out: ProfilePdfReaderOutput): { sections: Partial<Record<PdfProfileField, string>>; truncated: PdfProfileField[] } {
  const sections: Partial<Record<PdfProfileField, string>> = {};
  const truncated: PdfProfileField[] = [];
  for (const field of PDF_FIELDS) {
    let text = (out[field] ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (field === "linkedinProfileUrl" && text) {
      if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
      if (!/^https?:\/\/([a-z]+\.)?linkedin\.com\/\S+$/i.test(text)) text = "";
    }
    if (!text) continue;
    if (text.length > PROFILE_FIELD_LIMITS[field]) {
      text = text.slice(0, PROFILE_FIELD_LIMITS[field]).trimEnd();
      truncated.push(field);
    }
    sections[field] = text;
  }
  return { sections, truncated };
}

/**
 * "Upload LinkedIn's PDF": Claude copies the sections out of the owner's profile export. Nothing is
 * rewritten or saved here (the owner reviews the text, then analyzes), and the file is deleted afterwards.
 */
export async function readProfilePdf(ctx: AgentContext, assetId: string) {
  try {
    await assertPolicyAllows(ctx.userId, "GENERATE_CONTENT", { automated: Boolean(ctx.automated) });
    const pdf = await loadPdfSource(ctx.userId, assetId);
    const res = await runPrompt(profilePdfReaderPrompt, null, {
      userId: ctx.userId,
      attachments: [{ kind: "pdf", base64: pdf.base64, title: pdf.fileName }],
    });
    if (!res.data.isLinkedInProfile) {
      throw new AppError(
        "VALIDATION",
        "This PDF does not look like LinkedIn's profile export. On your LinkedIn profile, open More (or Resources), choose Save to PDF, then upload that file.",
      );
    }
    const { sections, truncated } = profileFromPdf(res.data);
    const fields = Object.keys(sections) as PdfProfileField[];
    if (!fields.length) throw new AppError("VALIDATION", "No profile section could be read from this PDF. Paste your sections instead.");
    await audit({ userId: ctx.userId, action: "profile.pdf_read", entityType: "UserProfile", metadata: { fields, truncated } });
    return { sections, fields, truncated, notes: res.data.notes.slice(0, 5) };
  } finally {
    await discardProfilePdf(ctx.userId, assetId);
  }
}
