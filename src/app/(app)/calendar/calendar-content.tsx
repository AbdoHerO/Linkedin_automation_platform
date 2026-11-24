import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { HOOK_FORMULAS } from "@/lib/skills-data/hooks";
import { getZonedParts, zonedToUtc } from "@/lib/time";
import { listCalendarItems } from "@/services/planner";

import { CalendarBoard, type CalendarEntry } from "./calendar-board";
import { configured } from "@/lib/config/credentials";

export async function CalendarContent({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  const user = await requireUser();
  const params = await searchParams;
  const settings = await db.userSettings.findUnique({ where: { userId: user.id } });
  const tz = settings?.timezone ?? "UTC";
  const now = getZonedParts(new Date(), tz);
  const monthParam = typeof params.month === "string" && /^\d{4}-\d{2}$/.test(params.month) ? params.month : `${now.year}-${String(now.month).padStart(2, "0")}`;
  const [year, month] = monthParam.split("-").map(Number);
  // Fetch a 6-week window around the month (grid padding).
  const from = new Date(zonedToUtc(year, month, 1, 0, 0, tz).getTime() - 7 * 86_400_000);
  const to = new Date(zonedToUtc(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1, 0, 0, tz).getTime() + 14 * 86_400_000);

  const [items, scheduledPosts] = await Promise.all([
    listCalendarItems(user.id, from, to),
    db.post.findMany({
      where: { userId: user.id, deletedAt: null, calendarItem: null, OR: [{ scheduledAt: { gte: from, lt: to } }, { publishedAt: { gte: from, lt: to } }] },
      select: { id: true, title: true, status: true, scheduledAt: true, publishedAt: true },
    }),
  ]);

  const entries: CalendarEntry[] = [
    ...items.map((i) => ({
      id: i.id,
      kind: "slot" as const,
      at: i.scheduledFor.toISOString(),
      title: i.angle,
      slotType: i.slotType,
      status: i.post?.status ?? i.status,
      postId: i.post?.id ?? null,
      locked: Boolean(i.post && ["SCHEDULED", "PUBLISHING", "PUBLISHED"].includes(i.post.status)),
      theme: i.theme,
      hookFormulaId: i.hookFormulaId,
      category: i.category,
      format: i.format,
      ctaSuggestion: i.ctaSuggestion,
      targetAudience: i.targetAudience,
      planId: i.plan?.id ?? null,
    })),
    ...scheduledPosts.map((p) => ({
      id: `post-${p.id}`,
      kind: "post" as const,
      at: (p.scheduledAt ?? p.publishedAt)!.toISOString(),
      title: p.title,
      slotType: null,
      status: p.status,
      postId: p.id,
      locked: true,
      theme: null,
      hookFormulaId: null,
      category: null,
      format: "TEXT",
      ctaSuggestion: null,
      targetAudience: null,
      planId: null,
    })),
  ];

  return (
    <CalendarBoard
      key={monthParam}
      timezone={tz}
      year={year}
      month={month}
      entries={entries}
      aiConfigured={(await configured.anthropic(user.id))}
      hooks={HOOK_FORMULAS.map((h) => ({ id: h.id, name: h.name }))}
    />
  );
}
