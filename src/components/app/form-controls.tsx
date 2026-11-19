"use client";

import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCount } from "@/lib/format";

export const LANGUAGE_OPTIONS = [
  { value: "EN", label: "English" },
  { value: "FR", label: "Français" },
  { value: "AR", label: "العربية" },
  { value: "DARIJA", label: "الدارجة (Darija)" },
] as const;

export function isRtlLanguage(language: string | null | undefined): boolean {
  return language === "AR" || language === "DARIJA";
}

export function LanguageSelect({
  value,
  onValueChange,
  name,
  id,
}: {
  value: string;
  onValueChange: (v: string) => void;
  name?: string;
  id?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange} name={name}>
      <SelectTrigger id={id} className="w-full">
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

export function PendingButton({
  pending,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { pending?: boolean }) {
  return (
    <Button disabled={pending || props.disabled} {...props}>
      {pending ? <LoaderCircle className="animate-spin" /> : null}
      {children}
    </Button>
  );
}

export function CharCount({ value, max, warnAt }: { value: string; max: number; warnAt?: number }) {
  const n = value.length;
  const cls = n > max ? "text-destructive" : warnAt && n > warnAt ? "text-amber-600" : "text-muted-foreground";
  return (
    <span className={`text-xs tabular-nums ${cls}`}>
      {formatCount(n)}/{formatCount(max)}
    </span>
  );
}
