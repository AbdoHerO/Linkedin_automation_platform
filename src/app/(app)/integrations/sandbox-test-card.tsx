"use client";

import { FlaskConical, Trash2 } from "lucide-react";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";

import { deleteSandboxTestPostAction, sandboxTestPostAction } from "./actions";

export function SandboxTestCard({ canPublish, lastTest, confirmationText }: { canPublish: boolean; lastTest: { url: string; api: string; at: string } | null; confirmationText: string }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const publish = useServerAction(sandboxTestPostAction, { success: (r) => `Test post published via the ${r.api} API — check it, then delete it.`, onSuccess: () => setOpen(false) });
  const remove = useServerAction(deleteSandboxTestPostAction);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FlaskConical className="size-4" /> Verify publishing (manual test)
        </CardTitle>
        <CardDescription>
          LinkedIn has no sandbox for members. This publishes one short <strong>connections-only</strong> test post on your profile, then lets you delete it. Only when you click and confirm.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {lastTest ? (
          <div className="space-y-2 rounded-lg border p-3">
            <p>
              Last test ({lastTest.api} API, <DateTime value={lastTest.at} />):{" "}
              <a href={lastTest.url} target="_blank" rel="noreferrer" className="underline">
                open on LinkedIn
              </a>
            </p>
            <PendingButton size="sm" variant="outline" pending={remove.pending} onClick={() => remove.run()}>
              <Trash2 /> Delete the test post
            </PendingButton>
          </div>
        ) : null}
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={!canPublish}>
              <FlaskConical /> Publish a test post…
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Publish a connections-only test post?</AlertDialogTitle>
              <AlertDialogDescription>
                Your connections may see it until you delete it. Type <strong>{confirmationText}</strong> to confirm.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={confirmationText} />
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <PendingButton pending={publish.pending} disabled={text !== confirmationText} onClick={() => publish.run({ confirmation: text })}>
                Publish test post
              </PendingButton>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        {!canPublish ? <p className="text-xs text-muted-foreground">Connect LinkedIn and confirm ownership first.</p> : null}
      </CardContent>
    </Card>
  );
}
