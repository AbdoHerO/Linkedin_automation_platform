import { afterEach, describe, expect, it } from "vitest";

import { optimizeProfile } from "@/agents/profile-agent";
import { db } from "@/lib/db";
import type { ProfileOptimizerOutput } from "@/prompts/profile-optimizer";
import { setPolicyMode } from "@/services/policies";
import { acceptProfileSection, getProfile, getProfileAnalysis, listProfileAnalyses, saveProfile, toAnalysisView } from "@/services/profile";

import { mockClaude } from "../helpers/anthropic-mock";
import { createUser } from "../helpers/db";
import { mockLinkedIn } from "../helpers/linkedin-mock";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
});

const item = (score: number, note = "note") => ({ score, note, fix: "what full marks needs" });

const output: ProfileOptimizerOutput = {
  scores: {
    headline: item(3, "job title only, no outcome, no audience"),
    about_open: item(2, "opens with 'passionate about'"),
    about_body: item(4, "history, not offer"),
    featured: item(0, "empty"),
    banner: item(0, "default blue"),
    photo: item(9, "the model scored an unseen photo"), // not provided -> must become 0
    current_role: item(4),
    experience_depth: item(5),
    skills: item(3),
    recommendations: item(2),
    activity: item(1),
    contact: item(2),
  },
  summary: "Reads like a resume, not a reason to message you.",
  rewrites: {
    headlineOptions: [
      { text: "B2B demand gen for SaaS founders at 1-10M ARR | 40 pipelines rebuilt | Free teardown in Featured", whatForWhom: "w", proof: "p", howToStart: "h", why: "y" },
      { text: "Predictable pipeline for B2B SaaS teams | {{number}} launches | Book a 20-minute teardown", whatForWhom: "w", proof: "p", howToStart: "h", why: "y" },
      { text: "Helping founders grow — fast", whatForWhom: "w", proof: "p", howToStart: "h", why: "y" },
    ],
    aboutOpening: "Your pipeline shouldn't depend on luck.\nI rebuild B2B demand gen so you can forecast it.",
    aboutBody: "You run a SaaS team and every quarter you guess. We leverage your CRM data to fix that. {{result}} for a recent client. Book a 20-minute teardown.",
    featured: [
      { slot: "BEST_POST", title: "The pipeline post", description: "Most-saved post." },
      { slot: "PROOF_ASSET", title: "Case study", description: "{{client}} rebuilt pipeline." },
      { slot: "CONTACT", title: "Book a teardown", description: "20 minutes." },
    ],
    currentRole: { title: "Head of Growth, Acme", scope: "Own demand gen for a 30-person SaaS.", bullets: ["Cut CAC by {{%}}", "Rebuilt the funnel in 90 days"] },
    experience: [{ title: "Growth Lead, Beta", scope: "Led paid and lifecycle.", bullets: ["Grew MQLs {{x}}"], compressed: false }],
    banner: { line: "Pipeline you can forecast", contact: "calendly.com/acme" },
    skillsTop3: ["Demand Generation", "SEO", "B2B Marketing"],
    positioning: { statement: "I make B2B pipeline predictable.", targetAudience: "SaaS founders at 1-10M ARR", brandPillars: ["Pipeline"] },
  },
  rescore: {
    headline: { score: 11, note: "formula applied" },
    about_open: { score: 9, note: "" },
    about_body: { score: 9, note: "" },
    featured: { score: 7, note: "" },
    banner: { score: 6, note: "model is optimistic" },
    photo: { score: 6, note: "" },
    current_role: { score: 9, note: "if placeholders are filled" },
    experience_depth: { score: 7, note: "" },
    skills: { score: 5, note: "" },
    recommendations: { score: 8, note: "model is optimistic" },
    activity: { score: 10, note: "" },
    contact: { score: 6, note: "" },
  },
  keywords: { targetRole: "Head of Growth", present: ["SEO", "Demand Generation"], missing: ["B2B SaaS", "Analytics"] },
  needsInput: [{ placeholder: "{{%}}", question: "By how much did CAC drop?" }],
  notes: [],
};

const pasted = {
  headline: "Marketing Manager at Acme",
  about: "I am passionate about marketing and have 10+ years of experience.",
  currentRole: "Marketing Manager, Acme (2022-now). Responsible for campaigns.",
  experience: "Growth Lead, Beta (2019-2022). Worked on paid.",
  featured: "empty",
  banner: "default blue gradient",
  skills: "SEO, Content, Analytics",
  recommendations: "One from 2019",
  activityNotes: "Last post three months ago",
  contactInfo: "linkedin.com/in/acme-8f3a2",
  targetAudience: "SaaS founders",
  brandGoals: "clients",
};

describe("Profile Optimizer (mocked Claude, nothing sent to LinkedIn)", () => {
  it("scores every rubric item, computes the total and re-score in code, and stores the analysis", async () => {
    const user = await createUser();
    await saveProfile(user.id, pasted);
    const linkedin = mockLinkedIn(() => ({ status: 500 }));
    restores.push(linkedin.restore);
    const claude = mockClaude(() => ({ parsed_output: output }));
    restores.push(claude.restore);

    const result = await optimizeProfile({ userId: user.id });
    // 3+2+4+0+0+0(photo not provided)+4+5+3+2+1+2
    expect(result.score).toBe(26);
    // rewritable items take the estimate; banner/photo/recommendations/activity/contact keep their score
    expect(result.rescore).toBe(11 + 9 + 9 + 7 + 0 + 0 + 9 + 7 + 5 + 2 + 1 + 2);

    const row = await getProfileAnalysis(user.id, result.analysisId);
    expect(row.score).toBe(26);
    expect(row.rescore).toBe(62);
    const view = toAnalysisView(row);
    expect(view.breakdown).toHaveLength(12);
    const photo = view.breakdown.find((i) => i.id === "photo")!;
    expect(photo).toMatchObject({ provided: false, score: 0 });
    expect(view.fixOrder[0]).toBe("headline");
    expect(view.rescoreDetail!.remaining.map((r) => r.id)).toEqual(expect.arrayContaining(["recommendations", "banner", "activity"]));
    expect(view.rewrites!.headlineOptions[2].issues.join(" ")).toMatch(/Helping/);
    expect(view.rewrites!.headlineOptions[2].text).not.toContain("—");
    expect(view.rewrites!.about.body).not.toMatch(/\bleverage\b/i);
    expect(view.needsInput[0].placeholder).toBe("{{%}}");
    // keyword lists are checked against the pasted text: claimed-present but absent is dropped, "missing" but present moves
    expect(view.keywords).toEqual({ targetRole: "Head of Growth", source: "inferred", present: ["SEO", "Analytics"], missing: ["B2B SaaS"] });

    expect(claude.calls[0].user).toContain("photo_description: NOT PROVIDED");
    expect(claude.calls[0].user).toContain("Target role: not stated");
    expect(claude.calls[0].system).toContain("headline (Headline, max 12)");
    expect((await db.aIUsage.findFirstOrThrow({ where: { userId: user.id } })).feature).toBe("PROFILE_OPTIMIZER");
    expect(linkedin.calls).toHaveLength(0);
    expect(await db.auditLog.count({ where: { userId: user.id, action: "profile.analyzed" } })).toBe(1);
  });

  it("aims the keywords at the target roles of the CV analysis when there is one (read-only)", async () => {
    const user = await createUser();
    await saveProfile(user.id, pasted);
    await db.careerProfile.create({ data: { userId: user.id, targetRoles: ["Growth Marketing Manager", "  ", "Head of Demand Generation"] } });
    const claude = mockClaude(() => ({ parsed_output: output }));
    restores.push(claude.restore);

    const { analysisId, missingKeywords } = await optimizeProfile({ userId: user.id });
    expect(missingKeywords).toBe(1);
    expect(claude.calls[0].user).toContain("Growth Marketing Manager; Head of Demand Generation");
    const view = toAnalysisView(await getProfileAnalysis(user.id, analysisId));
    expect(view.keywords).toMatchObject({ targetRole: "Growth Marketing Manager, Head of Demand Generation", source: "career" });
    expect((await db.careerProfile.findUniqueOrThrow({ where: { userId: user.id } })).targetRoles).toHaveLength(3);
  });

  it("accepting a rewrite updates only that stored section", async () => {
    const user = await createUser();
    await saveProfile(user.id, pasted);
    const claude = mockClaude(() => ({ parsed_output: output }));
    restores.push(claude.restore);
    const { analysisId } = await optimizeProfile({ userId: user.id });
    const view = toAnalysisView(await getProfileAnalysis(user.id, analysisId));

    await acceptProfileSection(user.id, { analysisId, section: "headline", text: view.rewrites!.headlineOptions[0].text });
    const profile = await getProfile(user.id);
    expect(profile!.headline).toBe(view.rewrites!.headlineOptions[0].text);
    expect(profile!.about).toBe(pasted.about);
    expect(profile!.skills).toBe(pasted.skills);

    await acceptProfileSection(user.id, { analysisId, section: "skills", text: view.rewrites!.skills.text });
    expect((await getProfile(user.id))!.skills).toBe("Demand Generation, SEO, B2B Marketing, Content, Analytics");

    await expect(acceptProfileSection(user.id, { analysisId, section: "headline", text: "x".repeat(221) })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(acceptProfileSection(user.id, { analysisId, section: "recommendations" as never, text: "fake praise" })).rejects.toMatchObject({ code: "VALIDATION" });

    const other = await createUser();
    await saveProfile(other.id, { headline: "Other" });
    await expect(acceptProfileSection(other.id, { analysisId, section: "headline", text: "Hijack" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.auditLog.count({ where: { userId: user.id, action: "profile.section_accepted" } })).toBe(2);
  });

  it("keeps a history of analyses and refuses to score without the basics or when the policy forbids it", async () => {
    const user = await createUser();
    const claude = mockClaude(() => ({ parsed_output: output }));
    restores.push(claude.restore);
    await expect(optimizeProfile({ userId: user.id })).rejects.toMatchObject({ code: "VALIDATION" });
    expect(claude.calls).toHaveLength(0);

    await saveProfile(user.id, pasted);
    await optimizeProfile({ userId: user.id });
    await optimizeProfile({ userId: user.id }, { language: "FR" });
    const history = await listProfileAnalyses(user.id);
    expect(history).toHaveLength(2);
    expect(history[0].createdAt.getTime()).toBeGreaterThanOrEqual(history[1].createdAt.getTime());
    expect(claude.calls[1].user).toMatch(/French/);

    await setPolicyMode(user.id, "GENERATE_CONTENT", "DISABLED");
    await expect(optimizeProfile({ userId: user.id })).rejects.toMatchObject({ code: "POLICY_BLOCKED" });
    expect(claude.calls).toHaveLength(2);
  });

  it("validates pasted sections and never stores an invalid profile URL", async () => {
    const user = await createUser();
    await expect(saveProfile(user.id, { linkedinProfileUrl: "javascript:alert(1)" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(saveProfile(user.id, { headline: "x".repeat(401) })).rejects.toMatchObject({ code: "VALIDATION" });
    const saved = await saveProfile(user.id, { headline: "  Founder  ", about: "" });
    expect(saved.headline).toBe("Founder");
    expect(saved.about).toBeNull();
  });
});
