import { afterEach, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { AUDIT_CRITERIA } from "@/lib/content/audit-criteria";
import { readAssetData } from "@/lib/storage";
import { approveNow, countContentFeed, listContentFeed, runDueDailyContent, setAutoPublish, updateDailySettings } from "@/services/content";
import { getPolicyMode } from "@/services/policies";
import { attachPostMedia, generatePostImage, removePostImage } from "@/services/post-images";
import { createPost } from "@/services/posts";

import { mockClaude } from "../helpers/anthropic-mock";
import { connectLinkedIn, createUser } from "../helpers/db";
import { makeApprovedPost } from "../helpers/posts";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_KEY;
});

const draft = {
  title: "Proposal time",
  hooks: [
    { formulaId: 17, formulaName: "Time Anchor", text: "Writing a proposal used to take me 5 hours. It now takes 20 minutes.", why: "Real ratio" },
    { formulaId: 12, formulaName: "The Comparison", text: "One template vs five hours.", why: "Contrast" },
    { formulaId: 3, formulaName: "Mistake Confession", text: "I wasted years on formatting.", why: "Trust" },
  ],
  recommendedHookIndex: 0,
  recommendationReason: "The ratio is believable.",
  content: "Writing a proposal used to take me 5 hours. It now takes 20 minutes.\n\nWe stopped rewriting the pricing table and kept one template.\n\nWhat's the one document you'd delete?",
  cta: "What's the one document you'd delete?",
  hashtags: ["sales", "proposals"],
  category: "CASE_STUDY",
  targetAudience: "Agency owners",
  tone: "direct",
  needsInput: [],
  firstCommentLink: null,
  notes: [],
};
const audit = (score: number) => ({
  criteria: AUDIT_CRITERIA.map((criterion) => ({ criterion, score: 9, finding: `Finding for ${criterion}` })),
  overallScore: score,
  unsubstantiatedClaims: [],
  suggestions: [],
  summary: "Clear and specific.",
});
const imageBrief = (kind: "template" | "ai") => ({
  kind,
  template: "stat",
  palette: "dark",
  eyebrow: "Proposals",
  headline: "from 5 hours to 20 minutes",
  number: "20 min",
  caption: "One template instead of rewriting the pricing table.",
  items: [],
  aiPrompt: kind === "ai" ? "An editorial illustration of a calm desk with a single neat document, soft daylight, no text, no letters, no logos." : "",
  altText: "A card showing 20 min: from 5 hours to 20 minutes.",
});

/** Routes each prompt to its fake answer (post writer, image brief, audit). */
function fakeClaude(opts: { quality?: number; image?: "template" | "ai" } = {}) {
  const claude = mockClaude((p) => {
    const system = p.system.map((s) => s.text).join("\n");
    if (system.includes("You design the single image")) return { parsed_output: imageBrief(opts.image ?? "template") };
    if (system.includes("ghostwriter")) return { parsed_output: draft };
    return { parsed_output: audit(opts.quality ?? 88) };
  });
  restores.push(claude.restore);
  return claude;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("Content feed and one-click approval", () => {
  it("approves the version the owner is looking at and refuses a stale one", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "A short true post.\n\nWhat would you do?", source: "MANUAL_EDIT" });
    await expect(approveNow(user.id, post.id, "not-the-current-version")).rejects.toMatchObject({ code: "CONFLICT" });
    await approveNow(user.id, post.id, post.currentVersionId!);
    expect((await db.post.findUniqueOrThrow({ where: { id: post.id } })).status).toBe("APPROVED");
    const counts = await countContentFeed(user.id);
    expect(counts.ready).toBe(1);
    expect(counts.review).toBe(0);
    const feed = await listContentFeed(user.id, "ready");
    expect(feed[0]!.id).toBe(post.id);
  });

  it("blocks approval while a missing fact is still a placeholder", async () => {
    const user = await createUser();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "We helped {{number}} clients.\n\nYour turn?", source: "MANUAL_EDIT" });
    const [card] = await listContentFeed(user.id, "review");
    expect(card!.placeholders).toEqual(["{{number}}"]);
    await expect(approveNow(user.id, post.id, post.currentVersionId!)).rejects.toBeInstanceOf(AppError);
  });
});

describe("Post images", () => {
  it("attaches a template PNG, switches the post to IMAGE and invalidates the earlier approval", async () => {
    const user = await createUser();
    fakeClaude();
    const { post, approval } = await makeApprovedPost(user.id);
    const res = await generatePostImage({ userId: user.id }, post.id, "auto");
    expect(res.kind).toBe("template");
    const asset = await db.postAsset.findUniqueOrThrow({ where: { id: res.assetId } });
    expect(asset.mimeType).toBe("image/png");
    expect((await readAssetData(asset)).subarray(0, 4).equals(PNG)).toBe(true);
    const fresh = await db.post.findUniqueOrThrow({ where: { id: post.id } });
    expect(fresh.format).toBe("IMAGE");
    expect(fresh.currentVersionId).not.toBe(post.currentVersionId);
    expect((await db.approval.findUniqueOrThrow({ where: { id: approval.id } })).status).toBe("INVALIDATED");

    // regenerate keeps exactly one image; removing it goes back to a text post
    await generatePostImage({ userId: user.id }, post.id, "template");
    expect(await db.postAsset.count({ where: { postId: post.id, kind: "IMAGE", deletedAt: null } })).toBe(1);
    await removePostImage(user.id, post.id);
    expect((await db.post.findUniqueOrThrow({ where: { id: post.id } })).format).toBe("TEXT");
  });

  it("attaches a ready-made GIF or PDF checked by content, one media at a time, never on a published post", async () => {
    const user = await createUser();
    const other = await createUser();
    const { post, approval } = await makeApprovedPost(user.id);
    // A real 1x1 GIF.
    const gif = Buffer.from("R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");
    const res = await attachPostMedia(user.id, post.id, { kind: "IMAGE", base64: `data:image/gif;base64,${gif.toString("base64")}`, fileName: "ai-vs-ml", altText: "Diagram" });
    expect(res).toMatchObject({ mimeType: "image/gif", format: "IMAGE", sizeBytes: gif.byteLength });
    const asset = await db.postAsset.findUniqueOrThrow({ where: { id: res.assetId } });
    expect(asset.fileName).toBe("ai-vs-ml.gif");
    expect(asset.altText).toBe("Diagram");
    expect((await readAssetData(asset)).equals(gif)).toBe(true);
    expect((await db.approval.findUniqueOrThrow({ where: { id: approval.id } })).status).toBe("INVALIDATED");

    // The type comes from the content, not the name or the declared kind.
    const svg = Buffer.from("<svg onload=alert(1)></svg>").toString("base64");
    await expect(attachPostMedia(user.id, post.id, { kind: "IMAGE", base64: svg, fileName: "x.png" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(attachPostMedia(user.id, post.id, { kind: "DOCUMENT", base64: gif.toString("base64"), fileName: "x.pdf" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(attachPostMedia(user.id, post.id, { kind: "IMAGE", base64: "not base64 at all!", fileName: "x.gif" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(attachPostMedia(other.id, post.id, { kind: "IMAGE", base64: gif.toString("base64"), fileName: "x.gif" })).rejects.toMatchObject({ code: "NOT_FOUND" });

    // A PDF replaces the GIF and turns the post into a document post.
    const pdf = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
    const doc = await attachPostMedia(user.id, post.id, { kind: "DOCUMENT", base64: pdf.toString("base64"), fileName: "cheatsheet.pdf", title: "Cheat sheet" });
    expect(doc.format).toBe("DOCUMENT");
    expect(await db.postAsset.count({ where: { postId: post.id, deletedAt: null } })).toBe(1);
    expect((await db.postAsset.findUniqueOrThrow({ where: { id: doc.assetId } })).title).toBe("Cheat sheet");

    await db.post.update({ where: { id: post.id }, data: { status: "PUBLISHED" } });
    await expect(attachPostMedia(user.id, post.id, { kind: "IMAGE", base64: gif.toString("base64"), fileName: "x.gif" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("falls back to a template (with a note) when an AI image is asked for without an OpenAI key", async () => {
    const user = await createUser();
    fakeClaude({ image: "ai" });
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", content: "A calm, true story about a hard week.\n\nHow do you reset?", source: "MANUAL_EDIT" });
    const res = await generatePostImage({ userId: user.id }, post.id, "ai");
    expect(res.kind).toBe("template");
    expect(res.note).toMatch(/OpenAI key/);
  });

  it("renders right-to-left posts with the Arabic template", async () => {
    const user = await createUser();
    fakeClaude();
    const post = await createPost(user.id, { title: "T", origin: "MANUAL", language: "DARIJA", content: "التنظيم قبل الإلهام.\n\nشنو اللي موقفك؟", source: "MANUAL_EDIT" });
    const res = await generatePostImage({ userId: user.id }, post.id, "template");
    const asset = await db.postAsset.findUniqueOrThrow({ where: { id: res.assetId } });
    expect((await readAssetData(asset)).subarray(0, 4).equals(PNG)).toBe(true);
  });
});

describe("Auto Publish switch", () => {
  it("needs LinkedIn, sets the policy, and cancels its own schedules when turned off", async () => {
    const user = await createUser();
    await expect(setAutoPublish(user.id, true)).rejects.toMatchObject({ code: "PERMISSION_RESTRICTED" });
    await connectLinkedIn(user.id);
    await setAutoPublish(user.id, true);
    expect(await getPolicyMode(user.id, "PUBLISH_POST")).toBe("AUTOMATIC");

    const { schedulePost } = await import("@/services/jobs");
    const { post } = await makeApprovedPost(user.id);
    await schedulePost(user.id, post.id, new Date(Date.now() + 3_600_000), { scheduledBy: "AUTO_PUBLISH" });
    expect((await db.post.findUniqueOrThrow({ where: { id: post.id } })).status).toBe("SCHEDULED");

    const off = await setAutoPublish(user.id, false);
    expect(off.cancelled).toBe(1);
    expect(await getPolicyMode(user.id, "PUBLISH_POST")).toBe("APPROVAL_REQUIRED");
    expect((await db.post.findUniqueOrThrow({ where: { id: post.id } })).status).toBe("APPROVED");
    // with the switch off, the AUTO_PUBLISH scheduler is refused
    await expect(schedulePost(user.id, post.id, new Date(Date.now() + 3_600_000), { scheduledBy: "AUTO_PUBLISH" })).rejects.toMatchObject({ code: "POLICY_BLOCKED" });
  });
});

describe("Daily posts", () => {
  // Wednesday 2030-01-02 07:30 UTC; posting at 09:00 → generation is due from 07:00.
  const NOW = new Date("2030-01-02T07:30:00Z");

  async function owner(autoPublish: boolean) {
    const user = await createUser();
    await connectLinkedIn(user.id);
    await db.userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} });
    await updateDailySettings(user.id, { dailyGeneration: true, postingDays: [3], postingTime: "09:00", contentTopics: ["Proposals"], imageMode: "template" });
    await db.userSettings.update({ where: { userId: user.id }, data: { timezone: "UTC" } });
    if (autoPublish) await setAutoPublish(user.id, true);
    return user;
  }

  it("auto-publishes a post that passes the rules: system approval + AUTO_PUBLISH schedule at the posting time, once per day", async () => {
    const user = await owner(true);
    // the fixture's deterministic human score is in the 50s: the owner's rule decides
    await updateDailySettings(user.id, { autoPublishMinHuman: 50 });
    fakeClaude({ quality: 88 });
    expect(await runDueDailyContent(NOW)).toBe(1);
    const post = await db.post.findFirstOrThrow({ where: { userId: user.id }, include: { approvals: true, assets: { where: { deletedAt: null } } } });
    expect(post.status).toBe("SCHEDULED");
    expect(post.scheduledAt?.toISOString()).toBe("2030-01-02T09:00:00.000Z");
    expect(post.assets.length).toBe(1);
    const approved = post.approvals.find((a) => a.status === "APPROVED")!;
    expect(approved.decidedById).toBeNull();
    expect(approved.decisionNote).toMatch(/Auto Publish/);
    const job = await db.scheduledJob.findFirstOrThrow({ where: { postId: post.id, status: "PENDING" } });
    expect((job.payload as { scheduledBy: string }).scheduledBy).toBe("AUTO_PUBLISH");
    // the day is claimed: a second dispatcher run does nothing
    expect(await runDueDailyContent(new Date(NOW.getTime() + 60_000))).toBe(0);
  });

  it("leaves the post for review when a rule fails, and explains why", async () => {
    const user = await owner(true);
    fakeClaude({ quality: 60 });
    await runDueDailyContent(NOW);
    const post = await db.post.findFirstOrThrow({ where: { userId: user.id } });
    expect(post.status).toBe("PENDING_APPROVAL");
    const note = await db.notification.findFirstOrThrow({ where: { userId: user.id, type: "APPROVAL_REQUIRED" }, orderBy: { createdAt: "desc" } });
    expect(note.body).toMatch(/quality 60 < 80/);
  });

  it("does nothing on other days or before the generation time", async () => {
    const user = await owner(false);
    const claude = fakeClaude();
    expect(await runDueDailyContent(new Date("2030-01-03T07:30:00Z"))).toBe(0); // Thursday
    expect(await runDueDailyContent(new Date("2030-01-02T06:00:00Z"))).toBe(0); // too early
    expect(claude.calls.length).toBe(0);
    expect(await db.post.count({ where: { userId: user.id } })).toBe(0);
  });
});
