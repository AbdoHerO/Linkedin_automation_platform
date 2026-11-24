import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { HOOK_FORMULAS } from "@/lib/skills-data/hooks";
import { listPosts } from "@/services/posts";

import { GenerateForm } from "./generate-form";
import { PostsTable, type PostRow } from "./posts-table";
import { configured } from "@/lib/config/credentials";

export async function StudioContent({ searchParams }: { searchParams: PageProps<"/studio">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const [posts, settings, voice] = await Promise.all([
    listPosts(user.id, { take: 200 }),
    db.userSettings.findUnique({ where: { userId: user.id } }),
    db.voiceProfile.findUnique({ where: { userId: user.id }, select: { id: true, targetAudience: true } }),
  ]);
  const rows: PostRow[] = posts.map((p) => ({
    id: p.id,
    title: p.title,
    status: p.status,
    category: p.category,
    language: p.language,
    origin: p.origin,
    format: p.format,
    qualityScore: p.qualityScore,
    humanScore: p.humanScore,
    updatedAt: p.updatedAt.toISOString(),
    excerpt: (p.currentVersion?.content ?? "").slice(0, 140),
  }));
  const prefill = typeof params.idea === "string" ? params.idea : "";
  return (
    <div className="space-y-8">
      <GenerateForm
        aiConfigured={(await configured.anthropic(user.id))}
        hasVoiceProfile={Boolean(voice)}
        defaultLanguage={settings?.defaultLanguage ?? "EN"}
        defaultAudience={voice?.targetAudience ?? ""}
        defaultTone={settings?.defaultTone ?? ""}
        prefillIdea={prefill}
        hooks={HOOK_FORMULAS.map((h) => ({ id: h.id, name: h.name, bestFor: h.best_for }))}
      />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Your posts</h2>
        <PostsTable rows={rows} />
      </section>
    </div>
  );
}
