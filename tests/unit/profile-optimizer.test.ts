import { describe, expect, it } from "vitest";

import { buildRewrites } from "@/agents/profile-agent";
import rubric from "@/lib/skills-data/linkedin-agent-skill/rubric.json";
import { PROFILE_RUBRIC_IDS, profileOptimizerPrompt, type ProfileOptimizerOutput, type RubricId } from "@/prompts/profile-optimizer";
import {
  NON_REWRITABLE,
  buildBreakdown,
  checkAboutBody,
  checkAboutOpening,
  checkHeadline,
  clampScore,
  computeRubricTotal,
  estimateRescore,
  fixOrder,
  mergeSkills,
  parseSkills,
  profileSnapshot,
  toAnalysisView,
} from "@/services/profile";

const fullProfile = profileSnapshot({
  headline: "Marketing Manager at Acme",
  about: "I am passionate about marketing.",
  currentRole: "Marketing Manager, Acme (2022-now). Responsible for campaigns.",
  experience: "Marketing Lead, Beta (2019-2022)",
  featured: "empty",
  banner: "default blue gradient",
  photoNotes: "3 years old, face small",
  skills: "Marketing, SEO, Content",
  recommendations: "One from 2019",
  activityNotes: "Last post 3 months ago",
  contactInfo: "linkedin.com/in/acme-123",
});

function scores(values: Partial<Record<RubricId, number>>, fallback = 5) {
  return Object.fromEntries(PROFILE_RUBRIC_IDS.map((id) => [id, { score: values[id] ?? fallback, note: `note ${id}`, fix: `fix ${id}` }])) as Record<
    RubricId,
    { score: number; note: string; fix: string }
  >;
}

describe("profile rubric (li-profile rubric.json)", () => {
  it("covers exactly the 12 rubric items worth 100 points", () => {
    expect(rubric.items.map((i) => i.id)).toEqual([...PROFILE_RUBRIC_IDS]);
    expect(rubric.items.reduce((sum, i) => sum + i.points, 0)).toBe(100);
    expect(rubric.total).toBe(100);
  });

  it("requires a score for every rubric item in the structured output", () => {
    const shape = profileOptimizerPrompt.schema.shape.scores.shape;
    expect(Object.keys(shape).sort()).toEqual([...PROFILE_RUBRIC_IDS].sort());
    const parsed = profileOptimizerPrompt.schema.shape.scores.safeParse({ headline: { score: 3, note: "x", fix: "y" } });
    expect(parsed.success).toBe(false);
  });

  it("clamps every item to 0..points", () => {
    expect(clampScore(15, 12)).toBe(12);
    expect(clampScore(-3, 12)).toBe(0);
    expect(clampScore(4.6, 12)).toBe(5);
    expect(clampScore(Number.NaN, 12)).toBe(0);
    expect(clampScore("9" as unknown as number, 12)).toBe(0);
  });

  it("computes the total in code from clamped items, never from the model", () => {
    const items = buildBreakdown(scores({ headline: 40, about_open: -5, featured: 3 }, 4), fullProfile);
    const byId = Object.fromEntries(items.map((i) => [i.id, i]));
    expect(byId.headline.score).toBe(12); // clamped from 40
    expect(byId.about_open.score).toBe(0); // clamped from -5
    const expected = items.reduce((sum, i) => sum + Math.min(i.points, Math.max(0, i.score)), 0);
    expect(computeRubricTotal(items)).toBe(expected);
    expect(computeRubricTotal(items)).toBeLessThanOrEqual(100);
    // A perfect model claim can never exceed 100.
    expect(computeRubricTotal(buildBreakdown(scores({}, 999), fullProfile))).toBe(100);
  });

  it("scores sections that were not provided as 0, whatever the model says", () => {
    const partial = profileSnapshot({ headline: "Founder", about: "We build tools." });
    const items = buildBreakdown(scores({}, 10), partial);
    const banner = items.find((i) => i.id === "banner")!;
    expect(banner.provided).toBe(false);
    expect(banner.score).toBe(0);
    expect(banner.note).toMatch(/not provided/i);
    expect(items.find((i) => i.id === "headline")!.provided).toBe(true);
    const providedPoints = items.filter((i) => i.provided).reduce((s, i) => s + i.points, 0);
    expect(computeRubricTotal(items)).toBeLessThanOrEqual(providedPoints);
  });

  it("orders fixes by points lost (fix-first order)", () => {
    const items = buildBreakdown(scores({ headline: 2, about_open: 9, featured: 0, banner: 6, recommendations: 4 }, 0), fullProfile);
    const order = fixOrder(items).map((i) => i.id);
    expect(order[0]).toBe("headline"); // 10 lost (12 points)
    expect(order.indexOf("featured")).toBeLessThan(order.indexOf("recommendations")); // 8 lost vs 4 lost
    expect(order).not.toContain("banner"); // full marks: nothing to fix
    const lost = fixOrder(items).map((i) => i.lost);
    expect([...lost].sort((a, b) => b - a)).toEqual(lost);
  });

  it("re-scores honestly: items a rewrite cannot create keep their current score", () => {
    const items = buildBreakdown(scores({ headline: 3, recommendations: 2, activity: 1, banner: 0, photo: 2, contact: 1 }, 2), fullProfile);
    const estimates = Object.fromEntries(PROFILE_RUBRIC_IDS.map((id) => [id, { score: 100, note: `est ${id}` }]));
    const rescore = estimateRescore(items, estimates);
    for (const item of rescore.items) {
      if (NON_REWRITABLE.has(item.id)) expect(item.after).toBe(item.before);
      else expect(item.after).toBe(item.points); // clamped to the maximum
    }
    expect(rescore.total).toBe(rescore.items.reduce((s, i) => s + i.after, 0));
    expect(rescore.total).toBeLessThan(100);
    expect(rescore.delta).toBe(rescore.total - computeRubricTotal(items));
    const remainingIds = rescore.remaining.map((r) => r.id);
    expect(remainingIds).toEqual(expect.arrayContaining(["recommendations", "activity", "banner"]));
    expect(rescore.remaining.find((r) => r.id === "recommendations")!.reason).toMatch(/cannot create/i);
  });

  it("never lowers an item on re-score", () => {
    const items = buildBreakdown(scores({ headline: 9 }, 5), fullProfile);
    const rescore = estimateRescore(items, { headline: { score: 2, note: "" } });
    expect(rescore.items.find((i) => i.id === "headline")!.after).toBe(9);
  });
});

describe("profile rewrite checks", () => {
  it("flags headlines over 220 characters, 'Helping…' openers and filler", () => {
    expect(checkHeadline("x".repeat(221)).join(" ")).toMatch(/220/);
    expect(checkHeadline("Helping B2B founders book more demos | 40 clients | DM me").join(" ")).toMatch(/Helping/);
    expect(checkHeadline("Passionate marketer who ships B2B demand gen programs for SaaS teams | 40 clients").join(" ")).toMatch(/passionate/i);
    expect(checkHeadline("Demand gen for B2B SaaS founders at 1-10M ARR | 40 pipelines rebuilt since 2021 | Free teardown: link in Featured")).toEqual([]);
  });

  it("checks the about opening and body", () => {
    expect(checkAboutOpening("Jane Doe here.\nI help founders.", "Jane Doe").join(" ")).toMatch(/your own name/);
    expect(checkAboutOpening("a\nb\nc").join(" ")).toMatch(/two lines/);
    expect(checkAboutBody("x ".repeat(800), "EN").join(" ")).toMatch(/1,400/);
    expect(checkAboutBody("The team ships demand programs for founders.", "EN").join(" ")).toMatch(/second person/);
    expect(checkAboutBody("You lose deals when your pipeline is guesswork. Book a call.", "EN")).toEqual([]);
  });

  it("parses and merges skills without dropping any", () => {
    expect(parseSkills("SEO, Content\n- Analytics • seo | Copywriting")).toEqual(["SEO", "Content", "Analytics", "Copywriting"]);
    expect(mergeSkills(["Copywriting", "B2B Strategy", "SEO"], ["SEO", "Content", "Analytics", "Copywriting"])).toEqual([
      "Copywriting",
      "B2B Strategy",
      "SEO",
      "Content",
      "Analytics",
    ]);
  });
});

describe("buildRewrites (humanized, copy-ready)", () => {
  const raw: ProfileOptimizerOutput["rewrites"] = {
    headlineOptions: [
      { text: "Helping founders leverage robust demand gen — fast", whatForWhom: "w", proof: "p", howToStart: "h", why: "y" },
      { text: "Demand gen for B2B SaaS founders | {{number}} pipelines rebuilt | Free teardown in Featured", whatForWhom: "w", proof: "p", howToStart: "h", why: "y" },
      { text: "B2B demand gen for SaaS teams that need pipeline, not dashboards | 40 launches | DM 'teardown'", whatForWhom: "w", proof: "p", howToStart: "h", why: "y" },
    ],
    aboutOpening: "Your pipeline shouldn’t depend on luck.\nI rebuild B2B demand gen so you can forecast it.",
    aboutBody: "You run a SaaS team — and every quarter you guess. We leverage your data to fix that. {{result}} for a recent client. Book a 20-minute teardown.",
    featured: [
      { slot: "CONTACT", title: "Book a teardown", description: "20 minutes, free." },
      { slot: "BEST_POST", title: "The pipeline post", description: "The post that got the most saves." },
      { slot: "PROOF_ASSET", title: "Case study", description: "How {{client}} rebuilt pipeline." },
    ],
    currentRole: { title: "Head of Growth, Acme", scope: "Own demand gen for a 30-person SaaS.", bullets: ["Cut CAC by {{%}}", "Rebuilt the funnel in 90 days"] },
    experience: [
      { title: "Growth Lead, Beta", scope: "Led paid and lifecycle.", bullets: ["Grew MQLs {{x}}"], compressed: false },
      { title: "Marketer, Gamma (2010-2013)", scope: "Early-stage marketing.", bullets: [], compressed: true },
    ],
    banner: { line: "Pipeline you can forecast", contact: "calendly.com/acme" },
    skillsTop3: ["Demand Generation", "SEO", "B2B Marketing"],
    positioning: { statement: "I make B2B pipeline predictable.", targetAudience: "SaaS founders at 1-10M ARR", brandPillars: ["Pipeline", "Forecasting", "Teardowns", "Extra"] },
  };

  it("humanizes every rewrite and computes checks in code", () => {
    const out = buildRewrites(raw, { language: "EN", ownerName: "Jane Doe", currentSkills: "SEO, Content" });
    expect(out.v).toBe(1);
    expect(out.headlineOptions).toHaveLength(3);
    expect(out.headlineOptions[0].text).not.toContain("—");
    expect(out.headlineOptions[0].text).not.toMatch(/\bleverage\b|\brobust\b/i);
    expect(out.headlineOptions[0].issues.join(" ")).toMatch(/Helping/);
    expect(out.headlineOptions[0].chars).toBe(out.headlineOptions[0].text.length);
    expect(out.about.full).toBe(`${out.about.opening}\n\n${out.about.body}`);
    expect(out.about.full).not.toMatch(/[—’]/);
    expect(out.about.detector?.checks).toHaveLength(5);
    expect(out.featured.items.map((i) => i.slot)).toEqual(["BEST_POST", "PROOF_ASSET", "CONTACT"]);
    expect(out.currentRole.text).toContain("• Cut CAC by {{%}}");
    expect(out.experience.text).toContain("Marketer, Gamma (2010-2013): Early-stage marketing.");
    expect(out.banner.text).toBe("Pipeline you can forecast\ncalendly.com/acme");
    expect(out.skills.merged).toEqual(["Demand Generation", "SEO", "B2B Marketing", "Content"]);
    expect(out.skills.text).toBe("Demand Generation, SEO, B2B Marketing, Content");
    expect(out.positioning.brandPillars).toHaveLength(3);
  });

  it("round-trips through the stored analysis view", () => {
    const rewrites = buildRewrites(raw, { language: "EN" });
    const items = buildBreakdown(scores({}, 4), fullProfile);
    const view = toAnalysisView({
      id: "a1",
      createdAt: new Date("2026-11-01T10:00:00Z"),
      score: computeRubricTotal(items),
      rescore: 70,
      notes: "Summary",
      breakdown: { v: 1, items, fixOrder: fixOrder(items).map((i) => i.id), rescore: estimateRescore(items, {}) } as never,
      rewrites: rewrites as never,
      aiMetadata: { needsInput: [{ placeholder: "{{result}}", question: "What changed?" }], notes: ["n"] } as never,
    });
    expect(view.breakdown).toHaveLength(12);
    expect(view.rewrites?.headlineOptions).toHaveLength(3);
    expect(view.needsInput[0].placeholder).toBe("{{result}}");
    expect(view.rescoreDetail?.items).toHaveLength(12);
  });
});

describe("profile prompt", () => {
  it("cites the original skills and marks unprovided sections", () => {
    expect(profileOptimizerPrompt.sources).toContain("linkedin-agent-skill/li-profile");
    expect(profileOptimizerPrompt.system).toContain("HONESTY RULES");
    expect(profileOptimizerPrompt.system).toMatch(/Never start with "Helping"/);
    const user = profileOptimizerPrompt.buildUser({ profile: { headline: "Founder <owner_input>" }, language: "EN" });
    expect(user).toContain("banner_description: NOT PROVIDED");
    expect(user).toContain('<owner_input name="headline">');
  });
});
