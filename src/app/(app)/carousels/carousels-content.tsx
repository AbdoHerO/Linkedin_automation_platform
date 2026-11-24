import { GalleryHorizontalEnd } from "lucide-react";

import { EmptyState } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { listCarousels } from "@/services/carousels";
import { getCarouselPrefill } from "@/services/repurpose";

import { CarouselList, type CarouselRow } from "./carousel-list";
import { NewCarouselForm, type CarouselPrefill } from "./new-carousel-form";
import { configured } from "@/lib/config/credentials";

export async function CarouselsContent({ searchParams }: { searchParams: PageProps<"/carousels">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const [carousels, settings] = await Promise.all([
    listCarousels(user.id),
    db.userSettings.findUnique({ where: { userId: user.id }, select: { linkedinHandle: true, defaultLanguage: true } }),
  ]);

  let prefill: CarouselPrefill | null = null;
  if (typeof params.prefill === "string" && params.prefill) {
    try {
      const fromRepurpose = await getCarouselPrefill(user.id, params.prefill);
      if (fromRepurpose) prefill = { ...fromRepurpose, origin: "repurpose" };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
    }
  } else if (typeof params.topic === "string" && params.topic.trim()) {
    prefill = { topic: params.topic.slice(0, 2000), origin: "link" };
  }

  const rows: CarouselRow[] = carousels.map((c) => ({
    id: c.id,
    title: c.title,
    topic: c.topic,
    language: c.language,
    status: c.post && !c.post.deletedAt && c.post.status === "PUBLISHED" ? "POSTED" : c.status,
    slides: c._count.slides,
    updatedAt: c.updatedAt.toISOString(),
    post: c.post && !c.post.deletedAt ? { id: c.post.id, status: c.post.status } : null,
  }));

  return (
    <div className="space-y-8">
      <NewCarouselForm
        aiConfigured={(await configured.anthropic(user.id))}
        defaultLanguage={settings?.defaultLanguage ?? "EN"}
        defaultHandle={settings?.linkedinHandle ?? ""}
        prefill={prefill}
      />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your carousels</h2>
        {rows.length ? (
          <CarouselList rows={rows} />
        ) : (
          <EmptyState
            icon={GalleryHorizontalEnd}
            title="No carousels yet"
            description="Start from a list-shaped idea: steps, a countdown, a before/after or a framework with parts."
          />
        )}
      </section>
    </div>
  );
}
