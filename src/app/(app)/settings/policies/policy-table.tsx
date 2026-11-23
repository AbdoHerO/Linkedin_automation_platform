"use client";

import { Globe, Lock, Sparkles, type LucideIcon } from "lucide-react";

import { Pill, TONES, type Tone } from "@/components/app/kit";
import { humanizeEnum } from "@/components/app/status-badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { setPolicyAction } from "../actions";
import { SettingsCard } from "../settings-card";

interface PolicyRow {
  action: string;
  label: string;
  description: string;
  mode: string;
  allowedModes: string[];
  external: boolean;
  lockedReason: string | null;
}

const MODE_LABEL: Record<string, string> = {
  AUTOMATIC: "Automatic",
  APPROVAL_REQUIRED: "Approval required",
  MANUAL_ONLY: "Manual only",
  DISABLED: "Disabled",
};

/** Mode colors: green automatic, orange needs your approval, blue you do it, slate off. */
const MODE_DOT: Record<string, string> = {
  AUTOMATIC: "bg-emerald-500",
  APPROVAL_REQUIRED: "bg-orange-500",
  MANUAL_ONLY: "bg-blue-500",
  DISABLED: "bg-slate-400",
};

function ModeDot({ mode }: { mode: string }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full", MODE_DOT[mode] ?? "bg-slate-400")} />;
}

function Group({ icon, tone, title, hint, rows, pending, onChange }: { icon: LucideIcon; tone: Tone; title: string; hint: string; rows: PolicyRow[]; pending: boolean; onChange: (action: string, mode: string) => void }) {
  if (!rows.length) return null;
  return (
    <SettingsCard icon={icon} tone={tone} title={title} hint={hint}>
      <div className="overflow-x-auto rounded-2xl ring-1 ring-black/[0.05] dark:ring-white/[0.07]">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="ps-4">Action</TableHead>
              <TableHead className="hidden md:table-cell">What it means</TableHead>
              <TableHead className="w-56 pe-4">Behaviour</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.action}>
                <TableCell className="ps-4 align-top">
                  <p className="font-semibold">{r.label}</p>
                  {r.external ? (
                    <Pill tone="blue" className="mt-1">
                      External action
                    </Pill>
                  ) : null}
                </TableCell>
                <TableCell className="hidden align-top text-sm whitespace-normal text-muted-foreground md:table-cell">
                  {r.description}
                  {r.lockedReason ? <span className="mt-1 block text-xs">{r.lockedReason}</span> : null}
                </TableCell>
                <TableCell className="pe-4 align-top">
                  {r.allowedModes.length === 1 ? (
                    <span className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium", TONES.slate.soft, "text-muted-foreground")}>
                      <Lock className="size-3.5" aria-hidden /> {MODE_LABEL[r.mode] ?? humanizeEnum(r.mode)}
                    </span>
                  ) : (
                    <Select value={r.mode} onValueChange={(mode) => onChange(r.action, mode)} disabled={pending}>
                      <SelectTrigger className="w-full" aria-label={`Behaviour: ${r.label}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {r.allowedModes.map((m) => (
                          <SelectItem key={m} value={m}>
                            <ModeDot mode={m} />
                            {MODE_LABEL[m] ?? m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SettingsCard>
  );
}

export function PolicyTable({ rows }: { rows: PolicyRow[] }) {
  const update = useServerAction(setPolicyAction);
  const onChange = (action: string, mode: string) => update.run({ action, mode });
  return (
    <div className="space-y-6">
      <Group
        icon={Globe}
        tone="orange"
        title="Actions outside the app"
        hint="Always need an approved content version."
        rows={rows.filter((r) => r.external)}
        pending={update.pending}
        onChange={onChange}
      />
      <Group icon={Sparkles} tone="blue" title="Inside the app" hint="Drafts, plans and analysis: nothing leaves the app." rows={rows.filter((r) => !r.external)} pending={update.pending} onChange={onChange} />
    </div>
  );
}
