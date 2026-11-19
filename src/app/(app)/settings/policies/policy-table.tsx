"use client";

import { Lock } from "lucide-react";

import { humanizeEnum } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useServerAction } from "@/hooks/use-server-action";

import { setPolicyAction } from "../actions";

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

export function PolicyTable({ rows }: { rows: PolicyRow[] }) {
  const update = useServerAction(setPolicyAction);
  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Action</TableHead>
            <TableHead className="hidden md:table-cell">What it means</TableHead>
            <TableHead className="w-56">Behaviour</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.action}>
              <TableCell className="align-top">
                <p className="font-medium">{r.label}</p>
                {r.external ? <Badge variant="outline" className="mt-1">External action</Badge> : null}
              </TableCell>
              <TableCell className="hidden align-top text-sm text-muted-foreground md:table-cell">
                {r.description}
                {r.lockedReason ? <span className="mt-1 block text-xs">{r.lockedReason}</span> : null}
              </TableCell>
              <TableCell className="align-top">
                {r.allowedModes.length === 1 ? (
                  <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                    <Lock className="size-3" /> {MODE_LABEL[r.mode] ?? humanizeEnum(r.mode)}
                  </span>
                ) : (
                  <Select value={r.mode} onValueChange={(mode) => update.run({ action: r.action, mode })} disabled={update.pending}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {r.allowedModes.map((m) => (
                        <SelectItem key={m} value={m}>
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
  );
}
