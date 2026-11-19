"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";

import { PendingButton } from "@/components/app/form-controls";
import { useServerAction } from "@/hooks/use-server-action";

import { createBlankAction, createFromTemplateAction } from "./actions";

export function NewWorkflowButtons({ templates }: { templates: Array<{ key: string; label: string }> }) {
  const router = useRouter();
  const fromTemplate = useServerAction(createFromTemplateAction, { success: "Workflow created (disabled).", onSuccess: (r) => router.push(`/automations/${r.id}`) });
  const blank = useServerAction(createBlankAction, { success: "Workflow created (disabled).", onSuccess: (r) => router.push(`/automations/${r.id}`) });
  if (!templates.length) {
    return (
      <PendingButton variant="outline" pending={blank.pending} onClick={() => blank.run()}>
        <Plus /> Blank workflow
      </PendingButton>
    );
  }
  return (
    <>
      {templates.map((t) => (
        <PendingButton key={t.key} size="sm" pending={fromTemplate.pending} onClick={() => fromTemplate.run({ key: t.key })}>
          {t.label}
        </PendingButton>
      ))}
    </>
  );
}
