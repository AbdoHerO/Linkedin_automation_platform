"use client";

import { Pencil, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { deleteLeadAction, logInteractionAction, setLeadStatusAction, summarizeLeadAction } from "@/app/(app)/engagement/people/actions";
import { PendingButton } from "@/components/app/form-controls";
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
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { LEAD_STATUS_OPTIONS, type LeadFormValues } from "./constants";
import { LeadFormDialog } from "./lead-form-dialog";

export function LeadHeaderActions({
  leadId,
  name,
  status,
  initial,
  allTags,
}: {
  leadId: string;
  name: string;
  status: string;
  initial: LeadFormValues;
  allTags: Array<{ name: string; color: string }>;
}) {
  const router = useRouter();
  const changeStatus = useServerAction(setLeadStatusAction, { success: "Status updated" });
  const remove = useServerAction(deleteLeadAction, { onSuccess: () => router.push("/engagement/people") });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={status} onValueChange={(v) => void changeStatus.run(leadId, v)} disabled={changeStatus.pending}>
        <SelectTrigger className="w-44 rounded-full font-semibold" aria-label="Status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LEAD_STATUS_OPTIONS.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <LeadFormDialog
        leadId={leadId}
        initial={initial}
        allTags={allTags}
        trigger={
          <Button variant="outline">
            <Pencil /> Edit
          </Button>
        }
      />
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" aria-label={`Remove ${name}`}>
            <Trash2 />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {name} from People?</AlertDialogTitle>
            <AlertDialogDescription>
              They are hidden from your list (nothing is deleted on LinkedIn). Linked drafts keep their history. Adding the same LinkedIn URL again brings them back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.pending}
              onClick={(e) => {
                e.preventDefault();
                void remove.run(leadId);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function SummarizeLeadButton({ leadId, hasSummary }: { leadId: string; hasSummary: boolean }) {
  const summarize = useServerAction(summarizeLeadAction);
  return (
    <PendingButton size="sm" variant={hasSummary ? "outline" : "default"} pending={summarize.pending} onClick={() => void summarize.run(leadId)}>
      <Sparkles /> {hasSummary ? "Refresh summary" : "Summarize with AI"}
    </PendingButton>
  );
}

export function LogInteractionForm({ leadId }: { leadId: string }) {
  const [note, setNote] = useState("");
  const [at, setAt] = useState("");
  const log = useServerAction(logInteractionAction, {
    onSuccess: () => {
      setNote("");
      setAt("");
    },
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void log.run(leadId, { note, at });
      }}
    >
      <Field>
        <FieldLabel htmlFor="interaction-note">What happened?</FieldLabel>
        <Textarea
          id="interaction-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          maxLength={2000}
          dir="auto"
          placeholder="e.g. Replied to my comment about onboarding; asked for the checklist."
        />
      </Field>
      <div className="flex flex-wrap items-end gap-2">
        <Field className="min-w-36 flex-1">
          <FieldLabel htmlFor="interaction-date">Date (default: today)</FieldLabel>
          <Input id="interaction-date" type="date" value={at} onChange={(e) => setAt(e.target.value)} />
        </Field>
        <PendingButton type="submit" pending={log.pending} disabled={!note.trim()}>
          Log interaction
        </PendingButton>
      </div>
    </form>
  );
}
