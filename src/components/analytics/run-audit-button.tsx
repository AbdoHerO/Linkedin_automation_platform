"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";

import { generateReportAction, runContentAuditAction } from "@/app/(app)/analytics/actions";
import { PendingButton } from "@/components/app/form-controls";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";

export function RunAuditForm({ hasAudit }: { hasAudit: boolean }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const run = useServerAction(runContentAuditAction);
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void run.run({ from, to });
      }}
    >
      <Field className="w-40">
        <FieldLabel htmlFor="audit-from" className="text-xs">
          Published from (optional)
        </FieldLabel>
        <Input id="audit-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8" />
      </Field>
      <Field className="w-40">
        <FieldLabel htmlFor="audit-to" className="text-xs">
          to (optional)
        </FieldLabel>
        <Input id="audit-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8" />
      </Field>
      <PendingButton type="submit" pending={run.pending}>
        <Sparkles /> {hasAudit ? "Run a new audit" : "Run content audit"}
      </PendingButton>
    </form>
  );
}

export function GenerateReportButtons() {
  const gen = useServerAction(generateReportAction);
  return (
    <div className="flex flex-wrap gap-2">
      <PendingButton variant="outline" size="sm" pending={gen.pending} onClick={() => void gen.run(7)}>
        Weekly report now
      </PendingButton>
      <PendingButton variant="outline" size="sm" pending={gen.pending} onClick={() => void gen.run(30)}>
        Monthly report now
      </PendingButton>
    </div>
  );
}
