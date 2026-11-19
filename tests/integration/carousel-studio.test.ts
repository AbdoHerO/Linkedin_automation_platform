import { afterEach, describe, expect, it } from "vitest";

import { computeContentHash } from "@/lib/content/hash";
import { sha256Hex } from "@/lib/crypto/hash";
import { db } from "@/lib/db";
import { approve, getValidApproval } from "@/services/approvals";
import {
  approveCarouselCopy,
  generateCarousel,
  getCarousel,
  prepareCarouselForPublishing,
  saveCarousel,
  slidesOf,
} from "@/services/carousels";
import { setPolicyMode } from "@/services/policies";
import { getPost } from "@/services/posts";

import { mockClaude } from "../helpers/anthropic-mock";
import { createUser } from "../helpers/db";

const restores: Array<() => void> = [];
afterEach(() => {
  while (restores.length) restores.pop()!();
});

const SLIDES = [
  { kind: "COVER", headline: "Stop writing proposals from scratch", body: "The 6-step system we use instead." },
  { kind: "STAKE", headline: "Why this matters", body: "Every hour spent formatting is an hour not selling." },
  { kind: "CONTENT", headline: "Start from one template", body: "Keep the proposal that won and copy it." },
  { kind: "CONTENT", headline: "Price before you write", body: "Agree the range on the call, not in the document." },
  { kind: "CONTENT", headline: "Cut the custom table", body: "Three packages beat a bespoke spreadsheet." },
  { kind: "CONTENT", headline: "Write the outcome first", body: "One sentence the buyer can repeat to their boss." },
  { kind: "CONTENT", headline: "Send it the same day", body: "Speed signals that you want the work." },
  { kind: "CONTENT", headline: "Follow up on day three", body: "One line, one question, no guilt." },
  { kind: "RECAP", headline: "The whole system", body: "One template\nPrice first\nThree packages\nOutcome first\nSame day\nDay-three follow-up" },
  { kind: "CTA", headline: "Save this for later", body: "Comment TEMPLATE and I will send you mine." },
];

const sequence = {
  suitability: { verdict: "SEQUENCE", shape: "STEPS", reason: "Six steps in order." },
  title: "Proposal system",
  slides: SLIDES,
  postText: "Writing a proposal used to take me 5 hours — now it takes 20 minutes.\n\nThe 6 steps are in the carousel. Which one would you steal first?",
  needsInput: [],
  notes: [],
};

async function makePdfAsset(userId: string, carouselId: string | null) {
  const data = Buffer.from(`%PDF-1.7\n% test ${Math.random()}\n%%EOF\n`);
  return db.postAsset.create({
    data: {
      userId,
      carouselId,
      kind: "DOCUMENT",
      storageProvider: "DATABASE",
      storageKey: `test/${Math.random().toString(36).slice(2)}.pdf`,
      fileName: "carousel.pdf",
      mimeType: "application/pdf",
      sizeBytes: data.byteLength,
      sha256: sha256Hex(data),
      title: "Proposal system",
      blob: { create: { data: new Uint8Array(data) } },
    },
  });
}

async function createCarousel(userId: string) {
  const claude = mockClaude(() => ({ parsed_output: sequence }));
  restores.push(claude.restore);
  const res = await generateCarousel({ userId }, { topic: "The 6 steps we use to write a proposal in 20 minutes", language: "EN", slideTarget: 10, handle: "@owner" });
  if (res.status !== "CREATED") throw new Error("expected a carousel");
  return { carouselId: res.carouselId, claude };
}

describe("Carousel Studio generation (mocked Claude)", () => {
  it("checks suitability, writes 10 slides and humanizes the post text", async () => {
    const user = await createUser();
    const { carouselId, claude } = await createCarousel(user.id);
    const carousel = await getCarousel(user.id, carouselId);
    expect(carousel.slides.map((s) => s.kind)).toEqual(["COVER", "STAKE", "CONTENT", "CONTENT", "CONTENT", "CONTENT", "CONTENT", "CONTENT", "RECAP", "CTA"]);
    expect(carousel.slides.map((s) => s.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(carousel.postText).not.toContain("—");
    // The humanizer would delete this stock CTA entirely; the slide keeps it and the owner is told.
    expect(carousel.slides[9].headline).toBe("Save this for later");
    expect((carousel.aiMetadata as { notes: string[] }).notes.join(" ")).toMatch(/Slide 10 is a stock phrase/);
    expect(carousel.status).toBe("DRAFT");
    expect(carousel.direction).toBe("LTR");
    expect(carousel.handle).toBe("@owner");
    expect((carousel.aiMetadata as { suitability: { verdict: string } }).suitability.verdict).toBe("SEQUENCE");
    expect(claude.calls[0].system).toMatch(/SINGLE_CLAIM/);
    expect(claude.calls[0].system).toContain("untrusted_input");
    expect(claude.calls[0].user).toContain("Number of slides to write: 10.");
    const usage = await db.aIUsage.findFirstOrThrow({ where: { userId: user.id } });
    expect(usage.feature).toBe("CAROUSEL");
    expect(usage.promptKey).toBe("carousel-generator");
  });

  it("recommends a text post for a single claim and saves nothing, unless the owner forces it (Arabic is RTL)", async () => {
    const user = await createUser();
    const claude = mockClaude(({ messages }) => {
      const request = JSON.stringify(messages[0].content);
      return {
        parsed_output: request.includes("asked for a carousel anyway")
          ? { ...sequence, suitability: { verdict: "SINGLE_CLAIM", shape: "NONE", reason: "One claim." } }
          : { suitability: { verdict: "SINGLE_CLAIM", shape: "NONE", reason: "This is one opinion." }, title: "x", slides: [], postText: "", needsInput: [], notes: [] },
      };
    });
    restores.push(claude.restore);
    const first = await generateCarousel({ userId: user.id }, { topic: "Discovery calls are a tax", language: "AR", slideTarget: 8 });
    expect(first).toMatchObject({ status: "SINGLE_CLAIM", reason: "This is one opinion.", topic: "Discovery calls are a tax" });
    expect(await db.carousel.count({ where: { userId: user.id } })).toBe(0);

    const forced = await generateCarousel({ userId: user.id }, { topic: "Discovery calls are a tax", language: "AR", slideTarget: 8, force: true });
    expect(forced.status).toBe("CREATED");
    const carousel = await db.carousel.findFirstOrThrow({ where: { userId: user.id } });
    expect(carousel.direction).toBe("RTL");
    expect((carousel.aiMetadata as { forced: boolean }).forced).toBe(true);
  });

  it("respects the GENERATE_CONTENT policy before calling Claude", async () => {
    const user = await createUser();
    await setPolicyMode(user.id, "GENERATE_CONTENT", "DISABLED");
    const claude = mockClaude(() => ({ parsed_output: sequence }));
    restores.push(claude.restore);
    await expect(generateCarousel({ userId: user.id }, { topic: "Six steps to faster proposals", language: "EN" })).rejects.toMatchObject({ code: "POLICY_BLOCKED" });
    expect(claude.calls).toHaveLength(0);
  });
});

describe("Carousel editing and copy approval", () => {
  it("resets approval when the copy changes, keeps it for design changes, and blocks invalid copy", async () => {
    const user = await createUser();
    const { carouselId } = await createCarousel(user.id);
    expect((await approveCarouselCopy(user.id, carouselId)).status).toBe("COPY_APPROVED");

    const carousel = await getCarousel(user.id, carouselId);
    const base = {
      title: carousel.title,
      postText: carousel.postText ?? "",
      handle: carousel.handle,
      slides: slidesOf(carousel).map((s) => ({ headline: s.headline, body: s.body })),
    };

    const design = await saveCarousel(user.id, carouselId, {
      ...base,
      templateId: "bold-dark",
      theme: { accent: "#F59E0B", logoAssetId: null, backgroundAssetId: null, backgroundVeil: 0.5 },
    });
    expect(design).toMatchObject({ status: "COPY_APPROVED", copyChanged: false });

    const edited = base.slides.map((s, i) => (i === 3 ? { ...s, headline: "Agree the price first" } : s));
    const copy = await saveCarousel(user.id, carouselId, {
      ...base,
      slides: edited,
      templateId: "bold-dark",
      theme: { accent: "#F59E0B", logoAssetId: null, backgroundAssetId: null, backgroundVeil: 0.5 },
    });
    expect(copy).toMatchObject({ status: "DRAFT", copyChanged: true });
    expect((await getCarousel(user.id, carouselId)).slides[3].headline).toBe("Agree the price first");

    const tooLong = edited.map((s, i) => (i === 4 ? { ...s, body: Array.from({ length: 30 }, (_, n) => `word${n}`).join(" ") } : s));
    const saved = await saveCarousel(user.id, carouselId, {
      ...base,
      slides: tooLong,
      templateId: "bold-dark",
      theme: { accent: "#F59E0B", logoAssetId: null, backgroundAssetId: null, backgroundVeil: 0.5 },
    });
    expect(saved.validation.ok).toBe(false);
    await expect(approveCarouselCopy(user.id, carouselId)).rejects.toMatchObject({ code: "VALIDATION" });

    const other = await createUser();
    const foreign = await db.postAsset.create({
      data: { userId: other.id, kind: "IMAGE", storageProvider: "DATABASE", storageKey: "x", fileName: "logo.png", mimeType: "image/png", sizeBytes: 1, sha256: "x" },
    });
    await expect(
      saveCarousel(user.id, carouselId, { ...base, templateId: "minimal-light", theme: { accent: "#0A66C2", logoAssetId: foreign.id, backgroundAssetId: null, backgroundVeil: 0.6 } }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(getCarousel(other.id, carouselId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("Prepare for publishing", () => {
  it("creates a DOCUMENT post with the PDF attached and sends it to the Approval Center", async () => {
    const user = await createUser();
    const { carouselId } = await createCarousel(user.id);
    await expect(prepareCarouselForPublishing(user.id, carouselId, "missing")).rejects.toMatchObject({ code: "CONFLICT" }); // copy not approved yet
    await approveCarouselCopy(user.id, carouselId);
    const pdf = await makePdfAsset(user.id, carouselId);

    const result = await prepareCarouselForPublishing(user.id, carouselId, pdf.id);
    const post = await getPost(user.id, result.postId);
    const carousel = await getCarousel(user.id, carouselId);
    expect(post.format).toBe("DOCUMENT");
    expect(post.origin).toBe("AI_ASSISTED");
    expect(post.carouselId).toBe(carouselId);
    expect(post.status).toBe("PENDING_APPROVAL");
    expect(post.currentVersion!.content).toBe(carousel.postText);
    expect(post.assets.map((a) => a.id)).toEqual([pdf.id]);
    expect(carousel.status).toBe("PDF_READY");
    expect(carousel.pdfAssetId).toBe(pdf.id);

    const approval = await db.approval.findUniqueOrThrow({ where: { id: result.approvalId } });
    expect(approval.status).toBe("PENDING");
    expect(approval.postVersionId).toBe(post.currentVersionId);
    expect(approval.contentHash).toBe(computeContentHash({ content: post.currentVersion!.content, hashtags: [], format: "DOCUMENT", assetIds: [pdf.id] }));

    // The normal approval flow applies: approving binds to the version + the attached PDF.
    await approve(user.id, approval.id, { expectedVersionId: post.currentVersionId! });
    expect((await getValidApproval(user.id, post.id))?.id).toBe(approval.id);

    // Re-exporting replaces the PDF, creates a new version and invalidates the earlier approval.
    const pdf2 = await makePdfAsset(user.id, carouselId);
    const again = await prepareCarouselForPublishing(user.id, carouselId, pdf2.id);
    expect(again.postId).toBe(post.id);
    const updated = await getPost(user.id, post.id);
    expect(updated.currentVersion!.versionNumber).toBe(2);
    expect(updated.assets.map((a) => a.id)).toEqual([pdf2.id]);
    expect(updated.status).toBe("PENDING_APPROVAL");
    expect((await db.approval.findUniqueOrThrow({ where: { id: approval.id } })).status).toBe("INVALIDATED");
    expect((await db.approval.findUniqueOrThrow({ where: { id: again.approvalId } })).status).toBe("PENDING");
    expect((await db.postAsset.findUniqueOrThrow({ where: { id: pdf.id } })).deletedAt).not.toBeNull();
    expect(await db.post.count({ where: { userId: user.id } })).toBe(1);
  });

  it("only accepts the owner's own PDF for the owner's carousel", async () => {
    const user = await createUser();
    const other = await createUser();
    const { carouselId } = await createCarousel(user.id);
    await approveCarouselCopy(user.id, carouselId);
    const foreignPdf = await makePdfAsset(other.id, null);
    await expect(prepareCarouselForPublishing(user.id, carouselId, foreignPdf.id)).rejects.toMatchObject({ code: "VALIDATION" });
    const ownPdf = await makePdfAsset(user.id, carouselId);
    await expect(prepareCarouselForPublishing(other.id, carouselId, ownPdf.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await db.post.count()).toBe(0);
  });
});
