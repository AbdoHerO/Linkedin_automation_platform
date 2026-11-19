import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { DetectorView, FlagView, HookTemplateView } from "@/components/engagement/types";

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function arr<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function toHookTemplateView(row: {
  id: string;
  createdAt: Date;
  sourceText: string;
  sourceUrl: string | null;
  formulaRef: string | null;
  formulaName: string;
  template: string;
  analysis: Prisma.JsonValue | null;
}): HookTemplateView {
  const a = (row.analysis ?? {}) as Record<string, unknown>;
  const audit = (a.sourceAudit ?? {}) as Record<string, unknown>;
  const secondary = a.secondary as { ref?: unknown; confidence?: unknown } | null | undefined;
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    sourceText: row.sourceText,
    sourceUrl: row.sourceUrl,
    formulaRef: row.formulaRef,
    formulaName: row.formulaName,
    template: row.template,
    language: str(a.language) ?? "EN",
    confidence: typeof a.confidence === "number" ? a.confidence : null,
    secondary:
      secondary && typeof secondary.ref === "string" && typeof secondary.confidence === "number"
        ? { ref: secondary.ref, confidence: secondary.confidence }
        : null,
    hookLines: str(a.hookLines),
    structure: arr<{ section: string; role: string }>(a.structure),
    closePattern: str(a.closePattern),
    devices: arr<string>(a.devices).filter((d) => typeof d === "string"),
    whyItWorks: str(a.whyItWorks),
    slots: arr<{ slot: string; fill: string }>(a.slots),
    cautions: arr<string>(a.cautions).filter((c) => typeof c === "string"),
    notes: arr<string>(a.notes).filter((n) => typeof n === "string"),
    sourceDetector: (audit.detector as DetectorView | null) ?? null,
    sourceFlags: arr<FlagView>(audit.flags),
  };
}
