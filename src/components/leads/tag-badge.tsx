import { cn } from "@/lib/utils";

import { TAG_COLOR_CLASSES } from "./constants";

export function TagBadge({ name, color, className }: { name: string; color?: string | null; className?: string }) {
  const tone = TAG_COLOR_CLASSES[color ?? "slate"] ?? TAG_COLOR_CLASSES.slate;
  return (
    <span className={cn("inline-flex h-5 items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap", tone.badge, className)}>
      <span className={cn("size-1.5 rounded-full", tone.dot)} aria-hidden />
      {name}
    </span>
  );
}

export function TagList({ tags, max = 3 }: { tags: Array<{ id?: string; name: string; color?: string | null }>; max?: number }) {
  if (!tags.length) return null;
  const shown = tags.slice(0, max);
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((t) => (
        <TagBadge key={t.id ?? t.name} name={t.name} color={t.color} />
      ))}
      {tags.length > max ? <span className="text-xs text-muted-foreground">+{tags.length - max}</span> : null}
    </div>
  );
}
