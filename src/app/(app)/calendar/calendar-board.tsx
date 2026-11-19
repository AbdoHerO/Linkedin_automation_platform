"use client";

import { DndContext, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, Lock, PenLine, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";
import { addDaysToDateKey, getZonedParts, zonedDateKey, zonedToUtc } from "@/lib/time";
import { cn } from "@/lib/utils";

import { createSlotAction, deleteSlotAction, draftSlotAction, moveSlotAction, updateSlotAction } from "../planner/actions";

/** Fixed locale + UTC: the month title must render identically on the server and in the browser. */
const MONTH_TITLE = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export interface CalendarEntry {
  id: string;
  kind: "slot" | "post";
  at: string;
  title: string;
  slotType: string | null;
  status: string;
  postId: string | null;
  locked: boolean;
  theme: string | null;
  hookFormulaId: number | null;
  category: string | null;
  format: string;
  ctaSuggestion: string | null;
  targetAudience: string | null;
  planId: string | null;
}

const SLOT_TYPES = ["PROOF", "OPINION", "TEACH", "STORY", "OFFER", "ENGAGE"];
const TYPE_TONE: Record<string, string> = {
  PROOF: "border-s-emerald-500",
  OPINION: "border-s-violet-500",
  TEACH: "border-s-sky-500",
  STORY: "border-s-amber-500",
  OFFER: "border-s-rose-500",
  ENGAGE: "border-s-slate-400",
};
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function localTime(iso: string, tz: string) {
  const p = getZonedParts(new Date(iso), tz);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

function DraggableEntry({ entry, tz, onOpen }: { entry: CalendarEntry; tz: string; onOpen: (e: CalendarEntry) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: entry.id, disabled: entry.locked });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={() => onOpen(entry)}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={cn(
        "w-full rounded-md border border-s-4 bg-card px-1.5 py-1 text-start text-[11px] leading-tight shadow-sm transition",
        entry.slotType ? TYPE_TONE[entry.slotType] : "border-s-[#0A66C2]",
        isDragging && "z-50 opacity-80 shadow-lg",
        entry.locked ? "cursor-pointer" : "cursor-grab",
      )}
    >
      <span className="flex items-center gap-1 font-medium">
        {entry.locked ? <Lock className="size-3 shrink-0" /> : null}
        {localTime(entry.at, tz)} {entry.slotType ?? "POST"}
      </span>
      <span dir="auto" className="line-clamp-2 text-muted-foreground">
        {entry.title}
      </span>
    </button>
  );
}

function DayCell({ dateKey, inMonth, isToday, children, onAdd }: { dateKey: string; inMonth: boolean; isToday: boolean; children: React.ReactNode; onAdd: (k: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: dateKey });
  return (
    <div ref={setNodeRef} className={cn("group flex min-h-28 flex-col gap-1 border-b border-e p-1", !inMonth && "bg-muted/30 text-muted-foreground", isOver && "bg-[#0A66C2]/10")}>
      <div className="flex items-center justify-between">
        <span className={cn("text-xs", isToday && "rounded-full bg-[#0A66C2] px-1.5 text-white")}>{Number(dateKey.slice(8))}</span>
        <button type="button" onClick={() => onAdd(dateKey)} className="rounded p-0.5 opacity-0 transition group-hover:opacity-100" aria-label={`Add slot on ${dateKey}`}>
          <Plus className="size-3" />
        </button>
      </div>
      <div className="flex flex-col gap-1">{children}</div>
    </div>
  );
}

interface FormState {
  id: string | null;
  date: string;
  time: string;
  slotType: string;
  angle: string;
  theme: string;
  hookFormulaId: string;
  format: string;
  ctaSuggestion: string;
  targetAudience: string;
  category: string | null;
  planId: string | null;
  postId: string | null;
  locked: boolean;
  status: string;
}

export function CalendarBoard({
  timezone,
  year,
  month,
  entries,
  aiConfigured,
  hooks,
}: {
  timezone: string;
  year: number;
  month: number;
  entries: CalendarEntry[];
  aiConfigured: boolean;
  hooks: Array<{ id: number; name: string }>;
}) {
  const [view, setView] = useState<"month" | "week">("month");
  const [weekStart, setWeekStart] = useState<string>(() => {
    const today = zonedDateKey(new Date(), timezone);
    const wd = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    return addDaysToDateKey(today, -wd);
  });
  const [form, setForm] = useState<FormState | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));
  const move = useServerAction(moveSlotAction, { success: "Moved." });
  const update = useServerAction(updateSlotAction, { onSuccess: () => setForm(null) });
  const create = useServerAction(createSlotAction, { onSuccess: () => setForm(null) });
  const remove = useServerAction(deleteSlotAction, { onSuccess: () => setForm(null) });
  const draft = useServerAction(draftSlotAction, { success: "Draft written.", onSuccess: () => setForm(null) });

  const today = zonedDateKey(new Date(), timezone);
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const days = useMemo(() => {
    if (view === "week") return Array.from({ length: 7 }, (_, i) => addDaysToDateKey(weekStart, i));
    const first = `${monthKey}-01`;
    const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
    const start = addDaysToDateKey(first, -offset);
    return Array.from({ length: 42 }, (_, i) => addDaysToDateKey(start, i));
  }, [view, weekStart, monthKey]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    for (const e of entries) {
      const k = zonedDateKey(new Date(e.at), timezone);
      map.set(k, [...(map.get(k) ?? []), e].sort((a, b) => a.at.localeCompare(b.at)));
    }
    return map;
  }, [entries, timezone]);

  const onDragEnd = (event: DragEndEvent) => {
    const entry = entries.find((e) => e.id === event.active.id);
    const target = event.over?.id as string | undefined;
    if (!entry || !target || entry.locked) return;
    const fromKey = zonedDateKey(new Date(entry.at), timezone);
    if (fromKey === target) return;
    const p = getZonedParts(new Date(entry.at), timezone);
    const [y, m, d] = target.split("-").map(Number);
    move.run({ itemId: entry.id, scheduledFor: zonedToUtc(y, m, d, p.hour, p.minute, timezone).toISOString() });
  };

  const openEntry = (e: CalendarEntry) =>
    setForm({
      id: e.kind === "slot" ? e.id : null,
      date: zonedDateKey(new Date(e.at), timezone),
      time: localTime(e.at, timezone),
      slotType: e.slotType ?? "TEACH",
      angle: e.title,
      theme: e.theme ?? "",
      hookFormulaId: e.hookFormulaId ? String(e.hookFormulaId) : "none",
      format: e.format,
      ctaSuggestion: e.ctaSuggestion ?? "",
      targetAudience: e.targetAudience ?? "",
      category: e.category,
      planId: e.planId,
      postId: e.postId,
      locked: e.locked,
      status: e.status,
    });

  const openNew = (dateKey: string) =>
    setForm({ id: null, date: dateKey, time: "08:00", slotType: "TEACH", angle: "", theme: "", hookFormulaId: "none", format: "TEXT", ctaSuggestion: "", targetAudience: "", category: null, planId: null, postId: null, locked: false, status: "PLANNED" });

  const submit = () => {
    if (!form) return;
    const [y, m, d] = form.date.split("-").map(Number);
    const [hh, mm] = form.time.split(":").map(Number);
    const scheduledFor = zonedToUtc(y, m, d, hh, mm, timezone).toISOString();
    const hookFormulaId = form.hookFormulaId === "none" ? null : Number(form.hookFormulaId);
    if (form.id) {
      update.run({
        itemId: form.id,
        scheduledFor,
        slotType: form.slotType,
        angle: form.angle,
        theme: form.theme || null,
        category: form.category,
        hookFormulaId,
        format: form.format,
        targetAudience: form.targetAudience || null,
        ctaSuggestion: form.ctaSuggestion || null,
      });
    } else {
      create.run({ scheduledFor, slotType: form.slotType, angle: form.angle, theme: form.theme || null, category: null, hookFormulaId, planId: null });
    }
  };

  const prevMonth = month === 1 ? `${year - 1}-12` : `${year}-${String(month - 1).padStart(2, "0")}`;
  const nextMonth = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
  const title =
    view === "month"
      ? MONTH_TITLE.format(new Date(Date.UTC(year, month - 1, 1)))
      : `Week of ${weekStart}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {view === "month" ? (
            <>
              <Button size="icon" variant="outline" asChild aria-label="Previous month">
                <Link href={`/calendar?month=${prevMonth}`}>
                  <ChevronLeft className="rtl:rotate-180" />
                </Link>
              </Button>
              <Button size="icon" variant="outline" asChild aria-label="Next month">
                <Link href={`/calendar?month=${nextMonth}`}>
                  <ChevronRight className="rtl:rotate-180" />
                </Link>
              </Button>
            </>
          ) : (
            <>
              <Button size="icon" variant="outline" onClick={() => setWeekStart(addDaysToDateKey(weekStart, -7))} aria-label="Previous week">
                <ChevronLeft className="rtl:rotate-180" />
              </Button>
              <Button size="icon" variant="outline" onClick={() => setWeekStart(addDaysToDateKey(weekStart, 7))} aria-label="Next week">
                <ChevronRight className="rtl:rotate-180" />
              </Button>
            </>
          )}
          <h2 className="text-lg font-semibold">{title}</h2>
          <span className="text-xs text-muted-foreground">({timezone})</span>
        </div>
        <ToggleGroup type="single" value={view} onValueChange={(v) => v && setView(v as "month" | "week")} variant="outline">
          <ToggleGroupItem value="month">Month</ToggleGroupItem>
          <ToggleGroupItem value="week">Week</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="overflow-hidden rounded-xl border-s border-t">
          <div className="grid grid-cols-7 border-b bg-muted/40 text-center text-xs font-medium">
            {WEEKDAYS.map((d) => (
              <div key={d} className="border-e py-1.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((key) => (
              <DayCell key={key} dateKey={key} inMonth={view === "week" || key.startsWith(monthKey)} isToday={key === today} onAdd={openNew}>
                {(byDay.get(key) ?? []).map((e) => (
                  <DraggableEntry key={e.id} entry={e} tz={timezone} onOpen={openEntry} />
                ))}
              </DayCell>
            ))}
          </div>
        </div>
      </DndContext>
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        {SLOT_TYPES.map((t) => (
          <span key={t} className={cn("rounded border border-s-4 px-1.5", TYPE_TONE[t])}>
            {t}
          </span>
        ))}
        <span className="flex items-center gap-1">
          <Lock className="size-3" /> scheduled/published (locked)
        </span>
      </div>

      <Sheet open={Boolean(form)} onOpenChange={(o) => !o && setForm(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {form ? (
            <>
              <SheetHeader>
                <SheetTitle>{form.id ? "Edit slot" : form.postId ? "Post" : "New slot"}</SheetTitle>
                <SheetDescription>{form.locked ? "This post is scheduled or published; manage it from Publishing." : `Times are ${timezone}.`}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4">
                <StatusBadge status={form.status} />
                <div className="grid grid-cols-2 gap-3">
                  <Field>
                    <FieldLabel>Date</FieldLabel>
                    <Input type="date" value={form.date} disabled={form.locked} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                  </Field>
                  <Field>
                    <FieldLabel>Time</FieldLabel>
                    <Input type="time" value={form.time} disabled={form.locked} onChange={(e) => setForm({ ...form, time: e.target.value })} />
                  </Field>
                </div>
                <Field>
                  <FieldLabel>Type</FieldLabel>
                  <Select value={form.slotType} onValueChange={(v) => setForm({ ...form, slotType: v })} disabled={form.locked}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SLOT_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel>Angle</FieldLabel>
                  <Textarea dir="auto" value={form.angle} disabled={form.locked} onChange={(e) => setForm({ ...form, angle: e.target.value })} className="min-h-24" />
                </Field>
                <Field>
                  <FieldLabel>Theme</FieldLabel>
                  <Input value={form.theme} disabled={form.locked} onChange={(e) => setForm({ ...form, theme: e.target.value })} />
                </Field>
                <Field>
                  <FieldLabel>Hook formula</FieldLabel>
                  <Select value={form.hookFormulaId} onValueChange={(v) => setForm({ ...form, hookFormulaId: v })} disabled={form.locked}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Any</SelectItem>
                      {hooks.map((h) => (
                        <SelectItem key={h.id} value={String(h.id)}>
                          #{h.id} {h.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {form.id ? (
                  <Field>
                    <FieldLabel>Call to action</FieldLabel>
                    <Input value={form.ctaSuggestion} disabled={form.locked} onChange={(e) => setForm({ ...form, ctaSuggestion: e.target.value })} />
                  </Field>
                ) : null}
                {form.postId ? (
                  <Button variant="outline" asChild className="w-full">
                    <Link href={`/studio/posts/${form.postId}`}>Open post</Link>
                  </Button>
                ) : null}
                {form.planId ? <Badge variant="outline">From a content plan</Badge> : null}
              </div>
              <SheetFooter className="flex-row flex-wrap gap-2">
                {!form.locked ? (
                  <PendingButton pending={update.pending || create.pending} disabled={!form.angle.trim()} onClick={submit}>
                    Save
                  </PendingButton>
                ) : null}
                {form.id && !form.postId ? (
                  <PendingButton variant="outline" pending={draft.pending} disabled={!aiConfigured} onClick={() => draft.run({ itemId: form.id! })}>
                    <PenLine /> Draft post
                  </PendingButton>
                ) : null}
                {form.id && !form.postId ? (
                  <PendingButton variant="ghost" pending={remove.pending} onClick={() => remove.run({ itemId: form.id! })}>
                    <Trash2 /> Delete
                  </PendingButton>
                ) : null}
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
