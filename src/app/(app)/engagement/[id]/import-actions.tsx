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
        <FieldLabel htmlFor="icp">Who you want to reach</FieldLabel>
        <Textarea
          id="icp"
          rows={2}
          maxLength={3000}
          value={icp}
          onChange={(e) => setIcp(e.target.value)}
          placeholder={defaultIcp ?? "e.g. Recruiters and engineering managers hiring backend developers in fintech"}
          dir="auto"
        />
        <FieldDescription>
          {defaultIcp
            ? "Leave empty to use the target audience from My voice (shown above as the placeholder)."
            : "No target audience in My voice yet: describe who you want to reach here, or add it in Profile → My voice."}
        </FieldDescription>
      </Field>
      <PendingButton type="submit" pending={analyze.pending} disabled={needsIcp} variant={analysed ? "outline" : "default"}>
        <Sparkles /> {analysed ? "Group them again" : `Group ${people} ${people === 1 ? "person" : "people"} by fit`}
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
        if (window.confirm("Delete this import and its analysis? People you already saved are kept.")) void remove.run(importId);
      }}
    >
      <Trash2 /> Delete import
    </Button>
  );
}
