"use client";

import { Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { analyzeEngagementAction, deleteEngagementImportAction } from "../people/monitor-actions";

export function AnalyzeForm({ importId, defaultIcp, analysed, people }: { importId: string; defaultIcp: string | null; analysed: boolean; people: number }) {
  const [icp, setIcp] = useState("");
  const analyze = useServerAction(analyzeEngagementAction);
  const needsIcp = !defaultIcp && !icp.trim();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void analyze.run(importId, { icp });
      }}
    >
      <Field>
        <FieldLabel htmlFor="icp">Your ICP</FieldLabel>
        <Textarea
          id="icp"
          rows={2}
          maxLength={3000}
          value={icp}
          onChange={(e) => setIcp(e.target.value)}
          placeholder={defaultIcp ?? "Who you want to reach, e.g. Heads of growth at B2B SaaS companies with 20-200 people"}
          dir="auto"
        />
        <FieldDescription>
          {defaultIcp
            ? "Leave empty to use the target audience from your voice profile (shown above as the placeholder)."
            : "No target audience in your voice profile yet: describe your ICP here, or add it in Settings."}
        </FieldDescription>
      </Field>
      <PendingButton type="submit" pending={analyze.pending} disabled={needsIcp} variant={analysed ? "outline" : "default"}>
        <Sparkles /> {analysed ? "Re-run ICP analysis" : `Analyze ICP fit of ${people} ${people === 1 ? "person" : "people"}`}
      </PendingButton>
    </form>
  );
}

export function DeleteImportButton({ importId }: { importId: string }) {
  const router = useRouter();
  const remove = useServerAction(deleteEngagementImportAction, { onSuccess: () => router.push("/engagement/people") });
  return (
    <Button
      variant="ghost"
      disabled={remove.pending}
      onClick={() => {
        if (window.confirm("Delete this import and its analysis? Leads already added to your CRM are kept.")) void remove.run(importId);
      }}
    >
      <Trash2 /> Delete import
    </Button>
  );
}
