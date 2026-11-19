"use client";

import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { textDir } from "@/lib/engagement/formats";

/**
 * Textarea for post/comment/message content. Right-to-left for Arabic and Darija; `dir="auto"` when
 * the language is unknown (pasted third-party text), so mixed Arabic/Latin content renders correctly.
 */
export function ContentTextarea({ language, className, ...props }: React.ComponentProps<"textarea"> & { language?: string | null }) {
  return <Textarea dir={language ? textDir(language) : "auto"} className={cn("content-text", className)} {...props} />;
}
