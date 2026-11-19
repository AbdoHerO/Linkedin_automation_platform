import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/session";
import { isTemplateId, parseThemeSettings } from "@/lib/carousel/themes";
import { AppError } from "@/lib/errors";
import { getCarousel } from "@/services/carousels";

import { CarouselEditor, type EditorCarousel } from "./carousel-editor";

export async function CarouselEditorContent({ params }: { params: PageProps<"/carousels/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  let carousel;
  try {
    carousel = await getCarousel(user.id, id);
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  const meta = (carousel.aiMetadata ?? {}) as {
    needsInput?: Array<{ placeholder: string; question: string }>;
    notes?: string[];
    suitability?: { verdict: string; reason: string };
    forced?: boolean;
    postTextDetector?: EditorCarousel["postTextDetector"];
  };
  const post = carousel.post && !carousel.post.deletedAt ? { id: carousel.post.id, status: carousel.post.status } : null;
  const data: EditorCarousel = {
    id: carousel.id,
    title: carousel.title,
    topic: carousel.topic,
    language: carousel.language,
    rtl: carousel.direction === "RTL",
    // The publishing service does not know about carousels; a published post means the carousel is posted.
    status: post?.status === "PUBLISHED" ? "POSTED" : carousel.status,
    templateId: isTemplateId(carousel.templateId) ? carousel.templateId : "minimal-light",
    theme: parseThemeSettings(carousel.theme, carousel.templateId),
    handle: carousel.handle ?? "",
    postText: carousel.postText ?? "",
    slides: carousel.slides.map((s) => ({ id: s.id, headline: s.headline, body: s.body ?? "" })),
    updatedAt: carousel.updatedAt.toISOString(),
    post,
    pdfAssetId: carousel.pdfAssetId,
    needsInput: Array.isArray(meta.needsInput) ? meta.needsInput : [],
    notes: Array.isArray(meta.notes) ? meta.notes : [],
    suitability: meta.suitability && meta.forced ? meta.suitability : null,
    postTextDetector: meta.postTextDetector ?? null,
  };
  return <CarouselEditor carousel={data} />;
}
