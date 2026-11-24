import { BookMarked } from "lucide-react";

import { EmptyState } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listHookTemplates } from "@/services/hook-templates";

import { HookExtractForm } from "./hook-extract-form";
import { HookTemplateCard } from "./hook-template-card";
import { toHookTemplateView } from "./views";
import { configured } from "@/lib/config/credentials";

export async function HooksContent({ searchParams }: { searchParams: PageProps<"/studio/hooks">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const focusId = typeof params.focus === "string" ? params.focus : null;
  const [settings, templates] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: user.id }, select: { defaultLanguage: true } }),
    listHookTemplates(user.id),
  ]);
  const focused = templates.find((t) => t.id === focusId) ?? null;
  const others = templates.filter((t) => t.id !== focused?.id);

  return (
    <div className="space-y-8">
      <HookExtractForm defaultLanguage={settings?.defaultLanguage ?? "EN"} aiConfigured={(await configured.anthropic(user.id))} />
      {focused ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Just extracted</h2>
          <HookTemplateCard item={toHookTemplateView(focused)} defaultOpen />
        </section>
      ) : null}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <BookMarked className="size-4" /> Swipe file
          <span className="text-sm font-normal text-muted-foreground">({templates.length})</span>
        </h2>
        {others.length ? (
          others.map((t) => <HookTemplateCard key={t.id} item={toHookTemplateView(t)} />)
        ) : !focused ? (
          <EmptyState icon={BookMarked} title="Your swipe file is empty" description="Extract the hook of a post that worked; its blank template is saved here for later." />
        ) : null}
      </section>
    </div>
  );
}
