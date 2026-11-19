import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it } from "vitest";

import { auditPost, generatePostDraft, guardHookAndClose, runDeterministicHumanizer } from "@/agents/content-agent";
import { buildVoiceContext } from "@/lib/ai/voice-context";
import { db } from "@/lib/db";
import { AUDIT_CRITERIA } from "@/lib/content/audit-criteria";
import { getValidApproval } from "@/services/approvals";
import { generatePlan, TIMING_SOURCE } from "@/services/planner";
import { computePeriodStats } from "@/services/reports";
import { generateVoiceProfile, saveVoiceProfile } from "@/services/settings";

import { mockClaude } from "../helpers/anthropic-mock";
import { createUser } from "../helpers/db";
import { makeApprovedPost } from "../helpers/posts";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
});

const SAMPLES = [
  "I closed three deals last month without a single discovery call. Here is the form we send instead.",
  "We fired our biggest client in March. Revenue dipped for 6 weeks, then the team stopped burning out.",
  "Most proposals fail on page one. Ours now fit on one page and close 2x faster.",
];

const voiceOutput = {
  voiceMarkdown: "# Who I am\nAgency owner.\n\n# What I sound like\nShort, direct sentences. Numbers first.\n\n# My positions\nDiscovery calls are a tax.\n\n# Off limits\nClient names.\n\n# Proof I can use\n3 deals without calls.",
  analysis: {
    tone: "direct",
    vocabulary: { uses: ["form", "deal"], avoids: ["synergy"] },
    structure: "Number in line one, story, one question.",
    sentencePatterns: "Short, punchy.",
    style: "Plain",
    emoji: "never",
    contractions: "often",
    swearing: "never",
  },
  preferredVocabulary: ["form", "deal"],
  wordsToAvoid: ["synergy"],
  tone: "direct",
  sentenceLength: "short and punchy",
  positions: ["Discovery calls are a tax."],
  gaps: ["Professional background"],
};

describe("Voice profile (li-post onboarding: three own posts)", () => {
  it("refuses fewer than three samples before calling Claude", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: voiceOutput }));
    restores.push(claude.restore);
    await expect(generateVoiceProfile(user.id, { samples: SAMPLES.slice(0, 2), answers: {} })).rejects.toMatchObject({ code: "VALIDATION" });
    expect(claude.calls).toHaveLength(0);
  });

  it("persists the generated voice.md and samples, versions regenerations and edits, and feeds every writer", async () => {
    const user = await createUser();
    const claude = mockClaude((params) => {
      const system = params.system.map((s) => s.text).join("\n");
      // The voice prompt itself; later calls are the post writer.
      if (!system.includes("OWNER VOICE PROFILE")) return { parsed_output: voiceOutput };
      return {
        parsed_output: {
          title: "Forms over calls",
          hooks: [
            { formulaId: 17, formulaName: "Time Anchor", text: "I closed three deals last month without a call.", why: "Real number" },
            { formulaId: 1, formulaName: "Contrarian Take", text: "Discovery calls are a tax.", why: "Position" },
            { formulaId: 9, formulaName: "Story Cold Open", text: "The prospect asked for a quick call.", why: "Story" },
          ],
          recommendedHookIndex: 0,
          recommendationReason: "Specific.",
          content: "I closed three deals last month without a call.\n\nWe send a four-question form instead.\n\nWould your buyers fill it in?",
          cta: "Would your buyers fill it in?",
          hashtags: ["sales"],
          category: "PROOF",
          targetAudience: "Agency owners",
          tone: "direct",
          needsInput: [],
          firstCommentLink: null,
          notes: [],
        },
      };
    });
    restores.push(claude.restore);

    const first = await generateVoiceProfile(user.id, { samples: SAMPLES, answers: { whatISell: "Proposal design" } });
    expect(first.gaps).toEqual(["Professional background"]);
    const stored = await db.voiceProfile.findUniqueOrThrow({ where: { userId: user.id }, include: { samples: true } });
    expect(stored.voiceMarkdown).toContain("# My positions");
    expect(stored.whatISell).toBe("Proposal design");
    expect(stored.samples).toHaveLength(3);
    const firstVersion = stored.version;

    await generateVoiceProfile(user.id, { samples: SAMPLES, answers: {} });
    const regenerated = await db.voiceProfile.findUniqueOrThrow({ where: { userId: user.id }, include: { samples: true } });
    expect(regenerated.version).toBe(firstVersion + 1);
    expect(regenerated.samples).toHaveLength(3); // replaced, not appended
    expect(regenerated.whatISell).toBe("Proposal design"); // earlier answers are kept

    await saveVoiceProfile(user.id, {
      voiceMarkdown: `${regenerated.voiceMarkdown}\n\nNever mention competitors.`,
      tone: "direct",
      sentenceLength: "short and punchy",
      preferredVocabulary: ["form"],
      wordsToAvoid: ["synergy"],
      languagePreferences: ["EN"],
      professionalBackground: "10 years in agency sales",
      targetAudience: "Agency owners",
      brandingObjectives: null,
      whatISell: "Proposal design",
      emojiPolicy: "never",
      contractions: "often",
      positions: ["Discovery calls are a tax."],
      offLimits: "Client names",
      proofPoints: ["3 deals without calls"],
    });
    const edited = await db.voiceProfile.findUniqueOrThrow({ where: { userId: user.id } });
    expect(edited.version).toBe(firstVersion + 2);

    const context = await buildVoiceContext(user.id);
    expect(context).toContain("Never mention competitors.");
    expect(context).toContain("Words they never use: synergy");

    await generatePostDraft({ userId: user.id }, { idea: "deals without discovery calls", language: "EN", length: "SHORT", save: true });
    const writerCall = claude.calls.at(-1)!;
    expect(writerCall.system).toContain("OWNER VOICE PROFILE");
    expect(writerCall.system).toContain("Never mention competitors.");
  });
});

const auditOutput = {
  criteria: AUDIT_CRITERIA.map((criterion) => ({ criterion, score: criterion === "cta" ? 6 : 9, finding: `Finding for ${criterion}` })),
  overallScore: 84,
  unsubstantiatedClaims: [{ claim: "close 2x faster", whyRisky: "No baseline given" }],
  suggestions: [{ severity: "medium" as const, issue: "Weak CTA", suggestion: "Ask one concrete question." }],
  summary: "Clear and specific; the close is generic.",
};

describe("Post Audit (12 criteria, writing quality only)", () => {
  it("stores the audit on the current version without invalidating its approval", async () => {
    const user = await createUser();
    const { post, approval } = await makeApprovedPost(user.id);
    const claude = mockClaude(() => ({ parsed_output: auditOutput }));
    restores.push(claude.restore);

    const report = await auditPost({ userId: user.id }, post.id);
    expect(report.overallScore).toBe(84);
    expect(report.disclaimer).toMatch(/does not predict reach or virality/);
    expect(report.detector.humanScore).toBeGreaterThanOrEqual(0);
    expect(claude.calls[0].user).toContain("shipping 3 features");

    const version = await db.postVersion.findUniqueOrThrow({ where: { id: post.currentVersionId! } });
    expect((version.auditReport as { overallScore: number }).overallScore).toBe(84);
    expect(version.qualityScore).toBe(84);
    expect((await db.post.findUniqueOrThrow({ where: { id: post.id } })).qualityScore).toBe(84);
    // Analysis is metadata: the approved content (and its hash) did not change.
    expect(await db.postVersion.count({ where: { postId: post.id } })).toBe(1);
    expect((await getValidApproval(user.id, post.id))?.id).toBe(approval.id);
  });

  it("rejects an audit that does not cover all twelve criteria", async () => {
    const user = await createUser();
    const { post } = await makeApprovedPost(user.id);
    const claude = mockClaude(() => ({ parsed_output: { ...auditOutput, criteria: auditOutput.criteria.slice(0, 5) } }));
    restores.push(claude.restore);
    await expect(auditPost({ userId: user.id }, post.id)).rejects.toMatchObject({ code: "AI_INVALID_OUTPUT" });
    const version = await db.postVersion.findUniqueOrThrow({ where: { id: post.currentVersionId! } });
    expect(version.auditReport).toBeNull();
  });
});

const planOutput = {
  summary: "Proof early in the week, a story at the weekend.",
  slots: [
    { dayOffset: 1, type: "PROOF", theme: "Sales process", angle: "The form that replaced discovery calls", hookFormulaId: 17, format: "TEXT", category: "PROOF", targetAudience: "Agency owners", ctaSuggestion: "Ask what they would cut" },
    { dayOffset: 3, type: "TEACH", theme: "Proposals", angle: "One-page proposals", hookFormulaId: 21, format: "DOCUMENT", category: "EDUCATIONAL", targetAudience: "Agency owners", ctaSuggestion: "Save this" },
    { dayOffset: 5, type: "OPINION", theme: "Clients", angle: "Fire the loudest client", hookFormulaId: 1, format: "TEXT", category: "PROFESSIONAL_OPINION", targetAudience: "Agency owners", ctaSuggestion: "Agree?" },
  ],
  engagementTargets: {
    reach: [{ name: "Creator A", why: "Audience overlap" }],
    peers: [{ name: "Peer B", why: "Same stage" }],
    buyers: [{ name: "Buyer C", why: "Fits the offer" }],
  },
  warnings: [],
};

const planInput = {
  period: "WEEK" as const,
  startDate: "2026-11-23", // Monday
  postsPerWeek: 3,
  whatISell: "Proposal design",
  themes: ["Sales process"],
  whatHappened: "Closed three deals with the form.",
  peopleToEngage: [],
  language: "EN" as const,
  timezone: "Europe/Paris",
};

describe("Content Planner (li-plan)", () => {
  it("creates the plan and calendar slots at the documented default times, with their source and weekend warning", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: planOutput }));
    restores.push(claude.restore);

    const plan = await generatePlan(user.id, planInput);
    expect(plan.items).toHaveLength(3);
    expect(plan.timingSource).toBe(TIMING_SOURCE);
    // Tuesday 08:00 in Paris (UTC+1 in November) = 07:00 UTC; Monday 14:00 tier is not used here.
    expect(plan.items[0].scheduledFor.toISOString()).toBe("2026-11-24T07:00:00.000Z");
    expect(plan.items[0].timeSource).toContain("primary (Tue–Thu morning)");
    expect(plan.items.map((i) => i.slotType)).toEqual(["PROOF", "TEACH", "OPINION"]);
    const strategy = plan.strategy as { warnings: string[] };
    expect(strategy.warnings.some((w) => w.includes("weekend"))).toBe(true);
    expect((plan.engagementTargets as { buyers: unknown[] }).buyers).toHaveLength(1);
  });

  it("uses the owner's preferred time instead of the default", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: planOutput }));
    restores.push(claude.restore);
    const plan = await generatePlan(user.id, { ...planInput, preferredTime: "10:30" });
    expect(plan.items[0].scheduledFor.toISOString()).toBe("2026-11-24T09:30:00.000Z");
    expect(plan.timingSource).toContain("Owner-chosen posting time 10:30");
  });

  it("validates the timezone before calling Claude", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: planOutput }));
    restores.push(claude.restore);
    await expect(generatePlan(user.id, { ...planInput, timezone: "Mars/Olympus" })).rejects.toMatchObject({ code: "VALIDATION" });
    expect(claude.calls).toHaveLength(0);
  });
});

describe("Period reports use only imported metrics", () => {
  it("counts the latest snapshot per post once and keeps missing metrics unavailable", async () => {
    const user = await createUser();
    const { post } = await makeApprovedPost(user.id);
    const other = await makeApprovedPost(user.id, "Second post with 2 numbers in it. Thoughts?");
    const day = 86_400_000;
    const now = Date.now();
    await db.postMetricSnapshot.createMany({
      data: [
        { userId: user.id, postId: post.id, capturedAt: new Date(now - 3 * day), impressions: 400, reactions: 10, comments: 2, reposts: null },
        { userId: user.id, postId: post.id, capturedAt: new Date(now - 1 * day), impressions: 900, reactions: 25, comments: 6, reposts: null },
        { userId: user.id, postId: other.post.id, capturedAt: new Date(now - 2 * day), impressions: 100, reactions: null, comments: null, reposts: null },
      ],
    });
    const stats = await computePeriodStats(user.id, new Date(now - 7 * day), new Date(now));
    expect(stats.metrics.postsWithMetrics).toBe(2);
    expect(stats.metrics.impressions).toBe(1000); // 900 (latest) + 100, not 400 + 900 + 100
    expect(stats.metrics.reactions).toBe(25);
    expect(stats.metrics.reposts).toBeNull(); // never imported → not available, not 0
  });
});

describe("Structured output repair", () => {
  it("treats the SDK's own schema-parse failure as invalid output and repairs once", async () => {
    const user = await createUser();
    let calls = 0;
    const claude = mockClaude(() => {
      calls += 1;
      if (calls === 1) throw new Anthropic.AnthropicError("Failed to parse structured output: hooks must contain 3 items");
      return { parsed_output: planOutput };
    });
    restores.push(claude.restore);
    const plan = await generatePlan(user.id, planInput);
    expect(plan.items).toHaveLength(3);
    expect(claude.calls).toHaveLength(2);
    expect(claude.calls[1].user).toContain("did not satisfy the required output schema");
    const usage = await db.aIUsage.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
    expect(usage.map((u) => u.status)).toEqual(["INVALID_OUTPUT", "SUCCESS"]);
  });
});

describe("Post Writer guard around the deterministic humanizer", () => {
  it("keeps a hook line the humanizer would delete and reports a deleted stock closing line", () => {
    const original = "Here's the thing.\n\nWe cut proposal time from 5 hours to 20 minutes.\n\nDrop a comment below.";
    const guarded = guardHookAndClose(original, runDeterministicHumanizer(original, "EN"), "EN");
    expect(guarded.outcome.text.split("\n")[0]).toBe("Here's the thing.");
    expect(guarded.outcome.text).toContain("We cut proposal time from 5 hours to 20 minutes.");
    expect(guarded.outcome.text).not.toContain("Drop a comment below.");
    expect(guarded.closingRemoved).toBe("Drop a comment below.");
    expect(guarded.notes).toHaveLength(2);
  });

  it("leaves an ordinary post untouched", () => {
    const original = "We cut proposal time from 5 hours to 20 minutes.\n\nWhat would you cut first?";
    const outcome = runDeterministicHumanizer(original, "EN");
    const guarded = guardHookAndClose(original, outcome, "EN");
    expect(guarded.outcome).toBe(outcome);
    expect(guarded.notes).toEqual([]);
    expect(guarded.closingRemoved).toBeNull();
  });
});
