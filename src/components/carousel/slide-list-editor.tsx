"use client";

import { DndContext, PointerSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_BODY_CHARS,
  MAX_HEADLINE_CHARS,
  MAX_SLIDES,
  MIN_SLIDES,
  SLIDE_KIND_LABELS,
  SLIDE_LIMITS,
  contentRange,
  countWords,
  expectedKindAt,
  moveItem,
  type CarouselIssue,
} from "@/lib/carousel/rules";
import { cn } from "@/lib/utils";

export interface EditableSlide {
  key: string;
  headline: string;
  body: string;
}

export interface SlideIssue extends CarouselIssue {
  severity: "error" | "warning";
}

function WordCount({ text, max, min }: { text: string; max: number; min?: number }) {
  const n = countWords(text);
  const tone = n > max ? "text-destructive" : min && n > 0 && n < min ? "text-amber-600" : "text-muted-foreground";
  return (
    <span className={cn("text-xs tabular-nums", tone)}>
      {n}/{max} words
    </span>
  );
}

function SlideRow({
  slide,
  index,
  total,
  issues,
  rtl,
  selected,
  onSelect,
  onEdit,
  onMove,
  onRemove,
}: {
  slide: EditableSlide;
  index: number;
  total: number;
  issues: SlideIssue[];
  rtl: boolean;
  selected: boolean;
  onSelect: () => void;
  onEdit: (patch: Partial<EditableSlide>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const kind = expectedKindAt(index, total);
  const limits = SLIDE_LIMITS[kind];
  const range = contentRange(total);
  const movable = kind === "CONTENT";
  const { attributes, listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({ id: slide.key, disabled: !movable });
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: slide.key, disabled: !movable });
  const errors = issues.filter((i) => i.severity === "error");

  return (
    <div
      ref={(node) => {
        setDragRef(node);
        setDropRef(node);
      }}
      style={{ transform: CSS.Translate.toString(transform) }}
      onFocusCapture={onSelect}
      onClick={onSelect}
      className={cn(
        "space-y-2 rounded-lg border bg-card p-3 transition-shadow",
        selected && "ring-2 ring-ring/60",
        isOver && !isDragging && "border-primary",
        isDragging && "relative z-10 shadow-lg",
        errors.length > 0 && "border-destructive/50",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {movable ? (
          <button
            type="button"
            className="cursor-grab touch-none rounded p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing"
            aria-label={`Drag slide ${index + 1} to reorder`}
            {...listeners}
            {...attributes}
          >
            <GripVertical className="size-4" />
          </button>
        ) : (
          <span className="w-5" />
        )}
        <span className="text-sm font-medium tabular-nums">
          {index + 1}/{total}
        </span>
        <Badge variant="secondary">{SLIDE_KIND_LABELS[kind]}</Badge>
        {errors.length ? <Badge variant="destructive">{errors.length} to fix</Badge> : null}
        <div className="ms-auto flex items-center gap-1">
          {movable ? (
            <>
              <Button type="button" size="icon-xs" variant="ghost" disabled={index <= range.first} onClick={() => onMove(index - 1)} aria-label="Move up">
                <ArrowUp />
              </Button>
              <Button type="button" size="icon-xs" variant="ghost" disabled={index >= range.last} onClick={() => onMove(index + 1)} aria-label="Move down">
                <ArrowDown />
              </Button>
              <Button type="button" size="icon-xs" variant="ghost" disabled={total <= MIN_SLIDES} onClick={onRemove} aria-label="Remove slide">
                <Trash2 />
              </Button>
            </>
          ) : null}
        </div>
      </div>
      <div className="space-y-1">
        <Input
          value={slide.headline}
          dir={rtl ? "rtl" : "ltr"}
          className="content-text font-medium"
          maxLength={MAX_HEADLINE_CHARS}
          placeholder={kind === "COVER" ? "The hook: 6 words or fewer" : "Headline (3-7 words)"}
          aria-label={`Slide ${index + 1} headline`}
          onChange={(e) => onEdit({ headline: e.target.value })}
        />
        <div className="flex justify-end">
          <WordCount text={slide.headline} max={limits.headlineMax} min={limits.headlineMin} />
        </div>
      </div>
      <div className="space-y-1">
        <Textarea
          value={slide.body}
          dir={rtl ? "rtl" : "ltr"}
          className="content-text min-h-16 text-sm"
          maxLength={MAX_BODY_CHARS}
          placeholder={
            kind === "COVER"
              ? "One line of promise"
              : kind === "RECAP"
                ? "One short line per idea"
                : kind === "CTA"
                  ? "One action: follow, comment a keyword, or save"
                  : "At most 25 words. If it needs a paragraph, it is two slides."
          }
          aria-label={`Slide ${index + 1} text`}
          onChange={(e) => onEdit({ body: e.target.value })}
        />
        <div className="flex justify-end">
          <WordCount text={slide.body} max={limits.bodyMax} />
        </div>
      </div>
      {issues.length ? (
        <ul className="space-y-0.5 text-xs">
          {issues.map((issue, i) => (
            <li key={i} className={issue.severity === "error" ? "text-destructive" : "text-amber-700 dark:text-amber-400"}>
              {issue.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Slide-by-slide editor. Cover, stake, recap and CTA stay pinned; idea slides can be dragged or moved
 * with the arrow buttons. Adding/removing keeps the deck within 8-12 slides.
 */
export function SlideListEditor({
  slides,
  onChange,
  issues,
  rtl,
  selected,
  onSelect,
  newKey,
}: {
  slides: EditableSlide[];
  onChange: (slides: EditableSlide[]) => void;
  issues: SlideIssue[];
  rtl: boolean;
  selected: number;
  onSelect: (index: number) => void;
  newKey: () => string;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const total = slides.length;
  const range = contentRange(total);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = slides.findIndex((s) => s.key === active.id);
    const to = slides.findIndex((s) => s.key === over.id);
    if (from < range.first || from > range.last || to < range.first || to > range.last) return;
    onChange(moveItem(slides, from, to));
    onSelect(to);
  };

  const addSlide = () => {
    const at = Math.max(range.first, total - 2);
    const next = [...slides];
    next.splice(at, 0, { key: newKey(), headline: "", body: "" });
    onChange(next);
    onSelect(at);
  };

  return (
    <div className="space-y-3">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        {slides.map((slide, index) => (
          <SlideRow
            key={slide.key}
            slide={slide}
            index={index}
            total={total}
            rtl={rtl}
            selected={selected === index}
            issues={issues.filter((issue) => issue.slide === index + 1)}
            onSelect={() => onSelect(index)}
            onEdit={(patch) => onChange(slides.map((s, i) => (i === index ? { ...s, ...patch } : s)))}
            onMove={(to) => {
              onChange(moveItem(slides, index, to));
              onSelect(to);
            }}
            onRemove={() => {
              onChange(slides.filter((_, i) => i !== index));
              onSelect(Math.max(0, index - 1));
            }}
          />
        ))}
      </DndContext>
      <Button type="button" variant="outline" onClick={addSlide} disabled={total >= MAX_SLIDES}>
        <Plus /> Add an idea slide {total >= MAX_SLIDES ? `(max ${MAX_SLIDES})` : ""}
      </Button>
    </div>
  );
}
