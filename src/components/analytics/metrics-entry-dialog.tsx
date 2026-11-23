"use client";

import { useState } from "react";

import { recordMetricsAction } from "@/app/(app)/analytics/actions";
import { PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";

const FIELDS = [
  { key: "impressions", label: "Impressions" },
  { key: "membersReached", label: "Members reached" },
  { key: "reactions", label: "Reactions" },
  { key: "comments", label: "Comments" },
  { key: "reposts", label: "Reposts" },
  { key: "saves", label: "Saves" },
  { key: "sends", label: "Sends" },
  { key: "followerCount", label: "Your followers (at the time)" },
] as const;

type Values = Record<(typeof FIELDS)[number]["key"], string>;
const EMPTY: Values = { impressions: "", membersReached: "", reactions: "", comments: "", reposts: "", saves: "", sends: "", followerCount: "" };

export function MetricsEntryDialog({ target, label, trigger }: { target: { kind: "post" | "imported"; id: string }; label: string; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Values>(EMPTY);
  const [capturedAt, setCapturedAt] = useState("");
  const [notes, setNotes] = useState("");
  const save = useServerAction(recordMetricsAction, {
    onSuccess: () => {
      setOpen(false);
      setValues(EMPTY);
      setNotes("");
    },
  });
  const filled = Object.values(values).some((v) => v.trim());

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save.run({ target, values, capturedAt, notes });
          }}
        >
          <DialogHeader>
            <DialogTitle>Enter metrics</DialogTitle>
            <DialogDescription className="line-clamp-2" dir="auto">
              {label}
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Copy the exact numbers from LinkedIn&apos;s post analytics. Leave a field blank when you don&apos;t have it — it is stored as not available, never as
            zero. Type 0 only when the real value is zero.
          </p>
          <FieldGroup className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FIELDS.map((f) => (
              <Field key={f.key}>
                <FieldLabel htmlFor={`m-${f.key}`} className="text-xs">
                  {f.label}
                </FieldLabel>
                <Input
                  id={`m-${f.key}`}
                  inputMode="numeric"
                  value={values[f.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  placeholder="—"
                  maxLength={15}
                />
              </Field>
            ))}
          </FieldGroup>
          <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="m-date">Numbers as of</FieldLabel>
              <Input id="m-date" type="date" value={capturedAt} onChange={(e) => setCapturedAt(e.target.value)} />
              <FieldDescription>Default: today.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="m-notes">Note (optional)</FieldLabel>
              <Input id="m-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} placeholder="e.g. from the post analytics page" />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <PendingButton type="submit" pending={save.pending} disabled={!filled}>
              Save snapshot
            </PendingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
