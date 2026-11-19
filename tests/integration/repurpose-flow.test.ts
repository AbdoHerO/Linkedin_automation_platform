import { afterEach, describe, expect, it, vi } from "vitest";

import { analyzeRepurposeSource, draftRepurposedPost, fetchArticleForRepurpose } from "@/agents/repurposing-agent";
import { sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import type { RepurposeOutput } from "@/prompts/repurposer";
import { getPost } from "@/services/posts";
import { deleteRepurposeSession, getCarouselPrefill, listRepurposeSessions, parseIdeaNotes } from "@/services/repurpose";

import { mockClaude } from "../helpers/anthropic-mock";
import { createUser } from "../helpers/db";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
  vi.unstubAllGlobals();
});

const TRANSCRIPT = `Discovery calls are a tax you pay for a bad website. We measured it: six hours a week went into calls that a form could have answered.
Tom, a prospect, asked "can we just hop on a quick call?" and we said no, send us the four answers instead. He signed in two days.
The way the form works is simple: four questions, the budget range first, then the deadline, then the decision maker, then the problem in one sentence.
Our mistake was keeping the calendar link for a whole year because it felt polite. It cost us 300 hours.`;

const post = (over: Partial<RepurposeOutput["week"][number]>): RepurposeOutput["week"][number] => ({
  title: "Title",
  angle: "Angle",
  role: "OTHER",
  format: "PROFESSIONAL_OPINION",
  category: "PROFESSIONAL_OPINION",
  hookFormulaId: 1,
  hookLine: "Discovery calls are a tax you pay for a bad website.",
  extractIds: [],
  standAlone: "Works on its own.",
  ...over,
});

const analysis: RepurposeOutput = {
  sourceTitle: "Why we killed discovery calls",
  about: "Replacing sales discovery calls with a four-question form.",
  extract: {
    claims: [
      { id: "C1", text: "Discovery calls are a tax you pay for a bad website", quote: "Discovery calls are a tax you pay for a bad website." },
      { id: "C2", text: "A form answers what a call answers", quote: null },
    ],
    numbers: [
      { id: "N1", text: "Six hours a week went into calls", quote: "six hours a week" },
      { id: "N2", text: "300 hours lost to the calendar link", quote: "It cost us 300 hours." },
    ],
    stories: [{ id: "S1", text: "Tom asked for a quick call, got the form, signed in two days", quote: "can we just hop on a quick call?" }],
    mechanisms: [{ id: "M1", text: "Four questions: budget, deadline, decision maker, problem", quote: null }],
    mistakes: [{ id: "X1", text: "Kept the calendar link for a year to be polite", quote: null }],
    lines: [{ id: "L1", text: "Discovery calls are a tax you pay for a bad website.", quote: "Discovery calls are a tax you pay for a bad website." }],
  },
  week: [
    post({ title: "How the four-question form works", role: "MECHANISM", format: "TEACHING", category: "EDUCATIONAL", hookFormulaId: 21, extractIds: ["M1"] }),
    post({ title: "Can we just hop on a call?", role: "STORY", format: "STORYTELLING", category: "STORYTELLING", hookFormulaId: 9, extractIds: ["S1"] }),
    post({ title: "Discovery calls are a tax", role: "STRONGEST_CLAIM", hookFormulaId: 1, extractIds: ["C1", "L1"] }),
    post({ title: "Six hours back every week", role: "NUMBER", format: "SHORT_EDUCATIONAL", category: "PROOF", hookFormulaId: 17, extractIds: ["N1"] }),
  ],
  alternatives: [post({ title: "The polite mistake", role: "MISTAKE", format: "STORYTELLING", category: "STORYTELLING", hookFormulaId: 3, extractIds: ["X1", "N2"] })],
  carousel: {
    suitable: true,
    reason: "The form is a four-step sequence.",
    topic: "The 4-question form that replaced our discovery call",
    slides: [
      { kind: "COVER", headline: "Kill your discovery call", body: "The form that replaced ours." },
      { kind: "STAKE", headline: "Why it matters", body: "Six hours a week went into calls." },
      { kind: "CONTENT", headline: "Ask the budget first", body: "A range is enough." },
      { kind: "CONTENT", headline: "Then ask the deadline", body: "When does it need to work?" },
      { kind: "CONTENT", headline: "Then the decision maker", body: "Who signs?" },
      { kind: "CONTENT", headline: "Then the problem itself", body: "One sentence." },
      { kind: "RECAP", headline: "The four questions", body: "Budget\nDeadline\nDecision maker\nProblem" },
      { kind: "CTA", headline: "Steal the form", body: "Save this post." },
    ],
  },
  warnings: [],
};

const draft = {
  title: "Discovery calls are a tax",
  hooks: [
    { formulaId: 1, formulaName: "Contrarian Take", text: "Discovery calls are a tax you pay for a bad website.", why: "Arguable" },
    { formulaId: 17, formulaName: "Time Anchor", text: "Six hours a week. That was our discovery call bill.", why: "Number" },
    { formulaId: 9, formulaName: "Story Cold Open", text: "\"Can we just hop on a quick call?\"", why: "Scene" },
  ],
  recommendedHookIndex: 0,
  recommendationReason: "Strongest claim.",
  content: "Discovery calls are a tax you pay for a bad website.\n\nWe measured it — six hours a week.\n\nWhat would you put in the form?",
  cta: "What would you put in the form?",
  hashtags: ["sales"],
  category: "PROFESSIONAL_OPINION",
  targetAudience: "Founders",
  tone: "direct",
  needsInput: [],
  firstCommentLink: null,
  notes: [],
};

function routeClaude(repurpose: RepurposeOutput = analysis) {
  const documents: string[] = [];
  const claude = mockClaude((params) => {
    const system = params.system.map((s) => s.text).join("\n");
    const content = params.messages[0].content;
    if (Array.isArray(content)) {
      for (const block of content as Array<{ type: string; source?: { data: string } }>) if (block.type === "document" && block.source) documents.push(block.source.data);
    }
    return { parsed_output: system.includes("LinkedIn ghostwriter") ? draft : repurpose };
  });
  restores.push(claude.restore);
  return { claude, documents };
}

async function analyseTranscript(userId: string) {
  return analyzeRepurposeSource({ userId }, { sourceType: "TRANSCRIPT", text: TRANSCRIPT, title: "Why we killed discovery calls", ownership: "OWN", language: "EN", postsTarget: 4 });
}

describe("Repurposer analysis (mocked Claude)", () => {
  it("extracts with counts, orders the week and persists one ContentIdea per planned post", async () => {
    const user = await createUser();
    const { claude } = routeClaude();
    const result = await analyseTranscript(user.id);

    expect(result.saved).toBe(true);
    const session = result.session;
    expect(session.found).toBe("2 claims, 2 numbers, 1 story, 1 mechanism, 1 mistake, 1 quotable line");
    expect(session.total).toBe(8);
    expect(session.thin).toBe(false);
    expect(session.week.map((p) => p.role)).toEqual(["STRONGEST_CLAIM", "NUMBER", "STORY", "MECHANISM"]);
    expect(session.week.map((p) => p.day)).toEqual(["TUE", "WED", "THU", "FRI"]);
    expect(new Set(session.week.map((p) => p.hookFormulaId)).size).toBe(4);
    expect(session.week[0].hookName).toBe("Contrarian Take");
    expect(session.alternatives).toHaveLength(1);
    expect(session.carousel.suitable).toBe(true);

    const ideas = await db.contentIdea.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
    expect(ideas).toHaveLength(5);
    expect(ideas.every((i) => i.source === "REPURPOSE")).toBe(true);
    expect(ideas.filter((i) => i.status === "PLANNED")).toHaveLength(4);
    const notes = ideas.map((i) => parseIdeaNotes(i.notes)!);
    expect(new Set(notes.map((n) => n.sessionId)).size).toBe(1);
    expect(notes.filter((n) => n.session)).toHaveLength(1);
    expect(notes.find((n) => n.session)!.session!.sourceText).toContain("Discovery calls are a tax");

    expect(claude.calls[0].user).toContain('<untrusted_input source="repurpose_source">');
    expect(claude.calls[0].system).toMatch(/EXTRACT, DO NOT SUMMARISE/);
    expect((await db.aIUsage.findFirstOrThrow({ where: { userId: user.id } })).feature).toBe("REPURPOSER");

    const sessions = await listRepurposeSessions(user.id);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].week).toHaveLength(4);
    expect(JSON.stringify(sessions)).not.toContain('"sourceText"'); // only a short excerpt reaches the page
    expect(sessions[0].source.excerpt.length).toBeLessThanOrEqual(600);
  });

  it("flags a thin source", async () => {
    const user = await createUser();
    routeClaude({
      ...analysis,
      extract: { claims: [analysis.extract.claims[0]], numbers: [analysis.extract.numbers[0]], stories: [], mechanisms: [], mistakes: [], lines: [] },
      week: [analysis.week[2]],
      alternatives: [],
      carousel: { suitable: false, reason: "No sequence.", topic: "", slides: [] },
    });
    const result = await analyseTranscript(user.id);
    expect(result.session.thin).toBe(true);
    expect(result.session.total).toBe(2);
    expect(result.session.warnings[0]).toMatch(/Thin source/);
    expect(result.session.carousel.suitable).toBe(false);
  });

  it("rejects sources that are too short or too long before calling Claude", async () => {
    const user = await createUser();
    const { claude } = routeClaude();
    await expect(analyzeRepurposeSource({ userId: user.id }, { sourceType: "TEXT", text: "Too short.", ownership: "OWN", language: "EN" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(analyzeRepurposeSource({ userId: user.id }, { sourceType: "TEXT", text: "word ".repeat(13_000), ownership: "OWN", language: "EN" })).rejects.toThrow(/too long/);
    expect(claude.calls).toHaveLength(0);
  });
});

describe("Draft this one", () => {
  it("drafts one planned post with origin REPURPOSED and the source recorded, exactly once", async () => {
    const user = await createUser();
    const { claude } = routeClaude();
    const { session } = await analyseTranscript(user.id);
    const first = session.week[0];

    const result = await draftRepurposedPost({ userId: user.id }, first.id);
    const created = await getPost(user.id, result.postId);
    expect(created.origin).toBe("REPURPOSED");
    expect(created.sourceType).toBe("TRANSCRIPT");
    expect(created.sourceRef).toBe("Why we killed discovery calls");
    expect(created.currentVersion!.content).not.toContain("—");

    const writerCall = claude.calls.find((c) => c.system.includes("LinkedIn ghostwriter"))!;
    expect(writerCall.user).toContain("PRIMARY MATERIAL FOR THIS POST");
    expect(writerCall.user).toContain("[C1 claims] Discovery calls are a tax");
    expect(writerCall.user).toMatch(/stand completely on its own/);
    expect(writerCall.user).toContain("FULL SOURCE TEXT");

    const idea = await db.contentIdea.findUniqueOrThrow({ where: { id: first.id } });
    expect(idea.status).toBe("DRAFTED");
    expect(parseIdeaNotes(idea.notes)!.postId).toBe(result.postId);

    await expect(draftRepurposedPost({ userId: user.id }, first.id)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await db.post.count({ where: { userId: user.id } })).toBe(1);

    const other = await createUser();
    await expect(draftRepurposedPost({ userId: other.id }, session.week[1].id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("restores the idea when drafting fails", async () => {
    const user = await createUser();
    routeClaude();
    const { session } = await analyseTranscript(user.id);
    restores.pop()!();
    const failing = mockClaude(() => ({ parsed_output: null, stop_reason: "refusal" }));
    restores.push(failing.restore);
    await expect(draftRepurposedPost({ userId: user.id }, session.week[1].id)).rejects.toMatchObject({ code: "AI_REFUSAL" });
    expect((await db.contentIdea.findUniqueOrThrow({ where: { id: session.week[1].id } })).status).toBe("PLANNED");
  });
});

describe("Sources: article URL, YouTube, PDF", () => {
  const html = `<html><head><title>Why we killed discovery calls</title></head><body><nav>Menu</nav><article><h1>Why we killed discovery calls</h1>${TRANSCRIPT.split("\n")
    .map((p) => `<p>${p}</p>`)
    .join("")}</article></body></html>`;

  it("fetches an article (global fetch mocked), shows the text, then analyses it with the URL as the reference", async () => {
    const user = await createUser();
    const fetchMock = vi.fn(async () => new Response(html, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }));
    vi.stubGlobal("fetch", fetchMock);
    const article = await fetchArticleForRepurpose({ userId: user.id }, "http://93.184.216.34/blog/discovery");
    expect(article.title).toBe("Why we killed discovery calls");
    expect(article.text).toContain("Tom, a prospect, asked");
    expect(article.text).not.toContain("Menu");
    expect(await db.auditLog.count({ where: { userId: user.id, action: "repurpose.url_fetched" } })).toBe(1);

    routeClaude();
    const result = await analyzeRepurposeSource(
      { userId: user.id },
      { sourceType: "ARTICLE_URL", sourceRef: article.finalUrl, title: article.title ?? undefined, text: article.text, ownership: "THIRD_PARTY", author: "Example Blog", language: "EN" },
    );
    expect(result.session.source.ref).toBe("http://93.184.216.34/blog/discovery");
    expect(result.session.source.author).toBe("Example Blog");

    await expect(fetchArticleForRepurpose({ userId: user.id }, "http://127.0.0.1:80/admin")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(fetchArticleForRepurpose({ userId: user.id }, "http://10.0.0.5/")).rejects.toThrow(/private/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("explains that YouTube transcripts must come from the owner", async () => {
    const user = await createUser();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchArticleForRepurpose({ userId: user.id }, "https://www.youtube.com/watch?v=abc123")).rejects.toMatchObject({ code: "UNSUPPORTED" });
    await expect(
      analyzeRepurposeSource({ userId: user.id }, { sourceType: "ARTICLE_URL", sourceRef: "https://youtu.be/abc123", text: TRANSCRIPT, ownership: "OWN", language: "EN" }),
    ).rejects.toMatchObject({ code: "UNSUPPORTED" });
    expect(fetchMock).not.toHaveBeenCalled();

    routeClaude();
    const pasted = await analyzeRepurposeSource(
      { userId: user.id },
      { sourceType: "YOUTUBE_TRANSCRIPT", sourceRef: "https://www.youtube.com/watch?v=abc123", text: TRANSCRIPT, ownership: "OWN", language: "EN" },
    );
    expect(pasted.session.source.ref).toBe("https://www.youtube.com/watch?v=abc123");
  });

  it("sends an uploaded PDF to Claude as a document attachment", async () => {
    const user = await createUser();
    const data = Buffer.from("%PDF-1.7\n% repurpose source\n%%EOF\n");
    const asset = await db.postAsset.create({
      data: {
        userId: user.id,
        kind: "DOCUMENT",
        storageProvider: "DATABASE",
        storageKey: "test/source.pdf",
        fileName: "discovery-calls.pdf",
        mimeType: "application/pdf",
        sizeBytes: data.byteLength,
        sha256: sha256Hex(data),
        blob: { create: { data: new Uint8Array(data) } },
      },
    });
    const { claude, documents } = routeClaude();
    const result = await analyzeRepurposeSource({ userId: user.id }, { sourceType: "PDF", assetId: asset.id, ownership: "THIRD_PARTY", author: "ACME Research", language: "EN" });
    expect(documents).toEqual([data.toString("base64")]);
    expect(claude.calls[0].user).toMatch(/attached PDF/);
    expect(result.session.source).toMatchObject({ type: "PDF", fileName: "discovery-calls.pdf", assetId: asset.id, ref: "discovery-calls.pdf", excerpt: "" });

    const other = await createUser();
    await expect(analyzeRepurposeSource({ userId: other.id }, { sourceType: "PDF", assetId: asset.id, ownership: "OWN", language: "EN" })).rejects.toMatchObject({ code: "VALIDATION" });
    const huge = await db.postAsset.create({
      data: { userId: user.id, kind: "DOCUMENT", storageProvider: "DATABASE", storageKey: "test/huge.pdf", fileName: "huge.pdf", mimeType: "application/pdf", sizeBytes: 25 * 1024 * 1024, sha256: "x" },
    });
    await expect(analyzeRepurposeSource({ userId: user.id }, { sourceType: "PDF", assetId: huge.id, ownership: "OWN", language: "EN" })).rejects.toThrow(/24 MB/);
  });
});

describe("Hand-offs and housekeeping", () => {
  it("hands the carousel outline to Carousel Studio as a prefill, and deletes sessions softly", async () => {
    const user = await createUser();
    routeClaude();
    const { session, sessionId } = await analyseTranscript(user.id);
    const prefill = await getCarouselPrefill(user.id, session.anchorIdeaId!);
    expect(prefill).toMatchObject({ topic: "The 4-question form that replaced our discovery call", language: "EN", slideTarget: 8 });
    expect(prefill!.sourceMaterial).toContain("1. [COVER] Kill your discovery call");
    expect(prefill!.sourceMaterial).toContain("Facts from the source");
    await expect(getCarouselPrefill((await createUser()).id, session.anchorIdeaId!)).rejects.toMatchObject({ code: "NOT_FOUND" });

    await deleteRepurposeSession(user.id, sessionId!);
    expect(await listRepurposeSessions(user.id)).toHaveLength(0);
    expect(await db.contentIdea.count({ where: { userId: user.id, deletedAt: { not: null } } })).toBe(5);
  });
});
