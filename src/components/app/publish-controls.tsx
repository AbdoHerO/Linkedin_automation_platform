"use client";

import { CalendarClock, CircleCheck, CircleX, Send } from "lucide-react";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useServerAction } from "@/hooks/use-server-action";
import { preflightAction, publishNowAction, scheduleAction } from "@/app/(app)/approvals/actions";

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

/**
 * "Publish now" (with explicit confirmation + live preflight checks) and "Schedule" for APPROVED posts.
 * The server re-checks everything; the dialog only explains what will be verified.
 */
export function PublishControls({ postId, canPublish, compact = false }: { postId: string; canPublish: boolean; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [when, setWhen] = useState("");
  const preflight = useServerAction(preflightAction, { success: null, onSuccess: (r) => setChecks(r.checks) });
  const publish = useServerAction(publishNowAction, {
    success: (r) => (r.alreadyPublished ? "Already published." : "Published on LinkedIn."),
    onSuccess: () => setOpen(false),
  });
  const schedule = useServerAction(scheduleAction, { success: (r) => `Scheduled for ${new Date(r.runAt).toLocaleString()}.` });

  const allOk = checks?.every((c) => c.ok) ?? false;

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size={compact ? "sm" : "default"}
        disabled={!canPublish}
        title={canPublish ? undefined : "Connect LinkedIn and confirm ownership in Integrations first"}
        onClick={() => {
          setChecks(null);
          setOpen(true);
          preflight.run({ postId });
        }}
      >
        <Send /> Publish now
      </Button>
      <Popover>
        <PopoverTrigger asChild>
          <Button size={compact ? "sm" : "default"} variant="outline" disabled={!canPublish}>
            <CalendarClock /> Schedule
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 space-y-3">
          <p className="text-sm font-medium">Publish at (your local time)</p>
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <PendingButton
            className="w-full"
            pending={schedule.pending}
            disabled={!when}
            onClick={() => schedule.run({ postId, runAt: new Date(when).toISOString() })}
          >
            Schedule this approved version
          </PendingButton>
          <p className="text-xs text-muted-foreground">Editing the post later cancels the schedule and requires a new approval.</p>
        </PopoverContent>
      </Popover>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish to your LinkedIn profile now?</AlertDialogTitle>
            <AlertDialogDescription>
              This posts the approved version publicly through the official LinkedIn API. It cannot be undone from this app (you can delete it on LinkedIn).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 text-sm">
            {checks === null ? <p className="text-muted-foreground">Running pre-publish checks…</p> : null}
            {checks?.map((c) => (
              <div key={c.name} className="flex items-start gap-2">
                {c.ok ? <CircleCheck className="mt-0.5 size-4 text-emerald-600" /> : <CircleX className="mt-0.5 size-4 text-destructive" />}
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.detail}</p>
                </div>
              </div>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <PendingButton pending={publish.pending} disabled={!allOk} onClick={() => publish.run({ postId, confirm: true })}>
              <Send /> Yes, publish now
            </PendingButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
