"use client";

import { Globe, type LucideIcon } from "lucide-react";

import { LANGUAGE_OPTIONS } from "@/components/app/form-controls";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

import { ContentTextarea } from "./content-textarea";

/** Controls that sit inside a hero card: white pills on the gradient (docs/DESIGN_SYSTEM.md, "Controls"). */
export const HERO_CHIP = "h-10 rounded-full border-white/80 bg-card/90 shadow-xs dark:border-white/10";

/** The big white paste area of a hero composer. */
export function HeroTextarea({ className, ...props }: React.ComponentProps<typeof ContentTextarea>) {
  return <ContentTextarea className={cn("min-h-28 rounded-2xl border-white/80 bg-card px-4 py-3.5 text-base shadow-card md:text-[0.95rem] dark:border-white/10", className)} {...props} />;
}

/** A pill input with a leading icon ("Author name", "Role"). */
export function PillInput({ icon: Icon, className, ...props }: React.ComponentProps<typeof Input> & { icon: LucideIcon }) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Icon className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input className={cn(HERO_CHIP, "ps-10 pe-4")} {...props} />
    </div>
  );
}

/** Pill-shaped language picker with a globe. */
export function HeroLanguageSelect({ value, onValueChange, id, className }: { value: string; onValueChange: (v: string) => void; id?: string; className?: string }) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger id={id} aria-label="Language" className={cn(HERO_CHIP, "gap-2 ps-3.5 font-semibold text-primary", className)}>
        <Globe className="size-4 text-muted-foreground" aria-hidden />
        <SelectValue placeholder="Language" />
      </SelectTrigger>
      <SelectContent>
        {LANGUAGE_OPTIONS.map((l) => (
          <SelectItem key={l.value} value={l.value}>
            {l.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A pill segmented control (two or three modes of one form). */
export function Segmented<T extends string>({
  value,
  onValueChange,
  items,
  label,
  className,
}: {
  value: T;
  onValueChange: (v: T) => void;
  items: Array<{ value: T; label: string; icon?: LucideIcon }>;
  label: string;
  className?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onValueChange(v as T)}
      aria-label={label}
      spacing={1}
      className={cn("rounded-full bg-card/80 p-1 shadow-xs ring-1 ring-black/[0.04] dark:bg-white/[0.06] dark:ring-white/10", className)}
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <ToggleGroupItem
            key={item.value}
            value={item.value}
            className="h-8 rounded-full px-3.5 text-[0.8rem] font-semibold text-muted-foreground hover:bg-muted/70 data-[state=on]:bg-primary/10 data-[state=on]:text-primary dark:data-[state=on]:bg-primary/20"
          >
            {Icon ? <Icon aria-hidden /> : null}
            {item.label}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
