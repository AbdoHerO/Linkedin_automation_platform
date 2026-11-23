"use client";

import { ExternalLink, FlaskConical, Trash2 } from "lucide-react";
import { useState } from "react";

import { DateTime } from "@/components/app/date-time";
import { PendingButton } from "@/components/app/form-controls";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";

import { SettingsCard } from "../settings/settings-card";
import { deleteSandboxTestPostAction, sandboxTestPostAction } from "./actions";

export function SandboxTestCard({ canPublish, lastTest, confirmationText }: { canPublish: boolean; lastTest: { url: string; api: string; at: string } | null; confirmationText: string }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const publish = useServerAction(sandboxTestPostAction, { success: (r) => `Test post published via the ${r.api} API — check it, then delete it.`, onSuccess: () => setOpen(false) });
  const remove = useServerAction(deleteSandboxTestPostAction);
  return (
    <SettingsCard
      icon={FlaskConical}
      tone="violet"
      title="Verify publishing"
      hint={canPublish ? "One connections-only test post you can delete right after." : "Connect LinkedIn and confirm ownership first."}
      footer={
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger asChild>
            <Button variant="soft" disabled={!canPublish}>
              <FlaskConical /> Publish a test post…
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Publish a connections-only test post?</AlertDialogTitle>
              <AlertDialogDescription>
                LinkedIn has no sandbox for members. Your connections may see it until you delete it. Type <strong>{confirmationText}</strong> to confirm.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={confirmationText} aria-label="Confirmation" />
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <PendingButton pending={publish.pending} disabled={text !== confirmationText} onClick={() => publish.run({ confirmation: text })}>
                Publish test post
              </PendingButton>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      }
    >
      {lastTest ? (
        <div className="space-y-2 rounded-2xl bg-muted/40 p-3 text-sm dark:bg-white/[0.03]">
          <p>
            Last test ({lastTest.api} API, <DateTime value={lastTest.at} />){" "}
            <a href={lastTest.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
              open on LinkedIn <ExternalLink className="size-3" aria-hidden />
            </a>
          </p>
          <PendingButton size="sm" variant="outline" pending={remove.pending} onClick={() => remove.run()}>
            <Trash2 /> Delete the test post
          </PendingButton>
        </div>
      ) : null}
    </SettingsCard>
  );
}
