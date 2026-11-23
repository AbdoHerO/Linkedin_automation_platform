"use client";

import { ChevronDown, ChevronRight, ExternalLink, Pencil, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { PendingButton } from "@/components/app/form-controls";
import { DetectorDetails, FlagList } from "@/components/engagement/detector-details";
import { formatUtc } from "@/lib/engagement/formats";
import type { HookTemplateView } from "@/components/engagement/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { deleteHookTemplateAction, updateHookTemplateAction } from "./actions";

function pct(n: number | null) {
  return n === null ? null : `${Math.round(n * 100)}%`;
}

export function HookTemplateCard({ item, defaultOpen = false }: { item: HookTemplateView; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(false);
  const [template, setTemplate] = useState(item.template);
  const remove = useServerAction(deleteHookTemplateAction, { success: "Removed from your swipe file." });
  const save = useServerAction(updateHookTemplateAction, { success: "Template updated.", onSuccess: () => setEditing(false) });
  const studioHref = `/studio?idea=${encodeURIComponent(`Use this hook structure (${item.formulaName}) for my own true story:\n\n${item.template}`.slice(0, 3800))}`;

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-2 text-start" aria-expanded={open}>
          {open ? <ChevronDown className="mt-0.5 size-4 shrink-0" /> : <ChevronRight className="mt-0.5 size-4 shrink-0 rtl:rotate-180" />}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {item.formulaRef ? <Badge className="bg-[#0A66C2] text-white">{item.formulaRef}</Badge> : <Badge variant="outline">No formula</Badge>}
              <span className="font-medium">{item.formulaName}</span>
              {item.confidence !== null ? <span className="text-xs text-muted-foreground">confidence {pct(item.confidence)}</span> : null}
              {item.secondary ? (
                <Badge variant="secondary">
                  also {item.secondary.ref} ({pct(item.secondary.confidence)})
                </Badge>
              ) : null}
            </div>
            <p className="line-clamp-1 text-xs text-muted-foreground" dir="auto">
              {formatUtc(item.createdAt, false)} · {item.hookLines ?? item.sourceText.slice(0, 140)}
            </p>
          </div>
        </button>
      </CardHeader>
      {open ? (
        <CardContent className="space-y-4 px-4">
          <div className="space-y-2">
            <p className="text-sm font-medium">Blank template</p>
            {editing ? (
              <Textarea dir="auto" className="content-text font-mono text-sm" rows={10} value={template} onChange={(e) => setTemplate(e.target.value)} aria-label="Template" />
            ) : (
              <pre dir="auto" className="content-text overflow-auto rounded-lg border bg-muted/30 p-3 font-mono text-sm whitespace-pre-wrap">
                {item.template}
              </pre>
            )}
            <div className="flex flex-wrap gap-2">
              <CopyButton text={item.template} label="Copy template" />
              {editing ? (
                <>
                  <PendingButton size="sm" pending={save.pending} disabled={!template.trim()} onClick={() => save.run({ id: item.id, template })}>
                    Save template
                  </PendingButton>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setTemplate(item.template);
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                  <Pencil /> Edit
                </Button>
              )}
              <Button size="sm" variant="secondary" asChild>
                <Link href={studioHref}>
                  <Sparkles /> Use in Studio
                </Link>
              </Button>
            </div>
          </div>

          {item.slots.length ? (
            <div className="space-y-1 text-sm">
              <p className="font-medium">Slots</p>
              <ul className="space-y-0.5 text-xs">
                {item.slots.map((s, i) => (
                  <li key={i}>
                    <code className="rounded bg-muted px-1">{s.slot}</code> <span className="text-muted-foreground">{s.fill}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {item.whyItWorks ? (
            <div className="text-sm">
              <p className="font-medium">Why it works</p>
              <p className="text-muted-foreground">{item.whyItWorks}</p>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {item.structure.length ? (
              <div className="text-sm">
                <p className="font-medium">Structure</p>
                <ol className="list-decimal space-y-0.5 ps-5 text-xs text-muted-foreground">
                  {item.structure.map((s, i) => (
                    <li key={i}>
                      <span className="text-foreground">{s.section}</span>: {s.role}
                    </li>
                  ))}
                </ol>
                {item.closePattern ? <p className="mt-1 text-xs">Close: {item.closePattern}</p> : null}
              </div>
            ) : null}
            {item.devices.length ? (
              <div className="text-sm">
                <p className="font-medium">Devices</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {item.devices.map((d) => (
                    <Badge key={d} variant="secondary">
                      {d}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {item.cautions.length ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
              <p className="mb-1 font-medium">Do not copy these from the source</p>
              <ul className="list-disc space-y-0.5 ps-4">
                {item.cautions.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {item.notes.length ? <p className="text-xs text-muted-foreground">{item.notes.join(" ")}</p> : null}

          <details className="text-sm">
            <summary className="cursor-pointer text-xs text-muted-foreground">Source post and its five-check audit</summary>
            <div className="mt-2 space-y-2">
              <p dir="auto" className="content-text rounded-lg border bg-muted/30 p-3 whitespace-pre-wrap">
                {item.sourceText}
              </p>
              {item.sourceUrl ? (
                <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-[#0A66C2] hover:underline">
                  Source <ExternalLink className="size-3" />
                </a>
              ) : null}
              <FlagList flags={item.sourceFlags} />
              <DetectorDetails detector={item.sourceDetector} title="Source post: five-check panel" />
            </div>
          </details>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="ghost" disabled={remove.pending}>
                <Trash2 /> Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this template?</AlertDialogTitle>
                <AlertDialogDescription>It is removed from your swipe file permanently.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => remove.run({ id: item.id })}>Delete</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      ) : null}
    </Card>
  );
}
