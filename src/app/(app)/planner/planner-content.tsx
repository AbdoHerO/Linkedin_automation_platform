import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { hookLabel } from "@/lib/skills-data/hooks";
import { formatInZone, zonedDateKey } from "@/lib/time";
import { listPlans, getPlan } from "@/services/planner";

import { IdeasPanel, PlanForm, PlanView, type PlanViewData } from "./planner-client";
import { configured } from "@/lib/config/credentials";

export async function PlannerContent({ searchParams }: { searchParams: PageProps<"/planner">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const [settings, voice, plans, ideas] = await Promise.all([
    db.userSettings.findUnique({ where: { userId: user.id } }),
    db.voiceProfile.findUnique({ where: { userId: user.id }, select: { whatISell: true, positions: true, targetAudience: true } }),
    listPlans(user.id),
    db.contentIdea.findMany({ where: { userId: user.id, deletedAt: null, status: { in: ["NEW", "PLANNED"] } }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const tz = settings?.timezone ?? "UTC";
  const selectedId = typeof params.plan === "string" ? params.plan : plans[0]?.id;
  const selected = selectedId ? await getPlan(user.id, selectedId).catch(() => null) : null;

  const view: PlanViewData | null = selected
    ? {
        id: selected.id,
        title: selected.title,
        period: selected.period,
        status: selected.status,
        timezone: selected.timezone,
        timingSource: selected.timingSource,
        summary: ((selected.strategy as { summary?: string } | null)?.summary ?? "") as string,
        warnings: ((selected.strategy as { warnings?: string[] } | null)?.warnings ?? []) as string[],
        targets: (selected.engagementTargets ?? { reach: [], peers: [], buyers: [] }) as PlanViewData["targets"],
        items: selected.items.map((i) => ({
          id: i.id,
          when: formatInZone(i.scheduledFor, selected.timezone),
          scheduledFor: i.scheduledFor.toISOString(),
          slotType: i.slotType,
          theme: i.theme,
          angle: i.angle,
          hook: hookLabel(i.hookFormulaId),
          hookFormulaId: i.hookFormulaId,
          category: i.category,
          format: i.format,
          ctaSuggestion: i.ctaSuggestion,
          targetAudience: i.targetAudience,
          status: i.status,
          timeSource: i.timeSource,
          post: i.post ? { id: i.post.id, title: i.post.title, status: i.post.status } : null,
        })),
      }
    : null;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <PlanForm
          aiConfigured={(await configured.anthropic(user.id))}
          defaults={{
            startDate: zonedDateKey(new Date(), tz),
            whatISell: voice?.whatISell ?? "",
            themes: (voice?.positions ?? []).slice(0, 4).join(", "),
            language: settings?.defaultLanguage ?? "EN",
            timezone: tz,
          }}
        />
        <IdeasPanel
          aiConfigured={(await configured.anthropic(user.id))}
          language={settings?.defaultLanguage ?? "EN"}
          ideas={ideas.map((i) => ({ id: i.id, title: i.title, angle: i.angle, theme: i.theme, status: i.status, hook: hookLabel(i.hookFormulaId), source: i.source }))}
        />
      </div>
      {plans.length ? (
        <nav className="flex flex-wrap gap-2" aria-label="Plans">
          {plans.map((p) => (
            <a key={p.id} href={`/planner?plan=${p.id}`} className={`rounded-full border px-3 py-1 text-sm ${p.id === selected?.id ? "border-foreground bg-foreground text-background" : "hover:bg-muted"}`}>
              {p.title} · {p._count.items} slots
            </a>
          ))}
        </nav>
      ) : null}
      {view ? <PlanView plan={view} aiConfigured={(await configured.anthropic(user.id))} /> : null}
    </div>
  );
}
