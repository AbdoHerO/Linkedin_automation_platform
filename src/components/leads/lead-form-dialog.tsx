"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createLeadAction, updateLeadAction } from "@/app/(app)/engagement/people/actions";
import { PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";

import { LEAD_SOURCE_OPTIONS, LEAD_STATUS_OPTIONS, TAG_COLOR_CLASSES, type LeadFormValues } from "./constants";

const EMPTY: LeadFormValues = {
  fullName: "",
  linkedinUrl: "",
  company: "",
  jobTitle: "",
  industry: "",
  location: "",
  source: "MANUAL",
  status: "NEW",
  notes: "",
  tags: [],
  followUpAt: "",
  lastInteractionAt: "",
};

function splitTags(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,;]/)
    .map((t) => t.trim())
    .filter((t) => {
      if (!t || seen.has(t.toLowerCase())) return false;
      seen.add(t.toLowerCase());
      return true;
    });
}

export function LeadFormDialog({
  leadId,
  initial,
  allTags,
  trigger,
  openAfterCreate = true,
}: {
  leadId?: string;
  initial?: LeadFormValues;
  allTags: Array<{ name: string; color: string }>;
  trigger: React.ReactNode;
  openAfterCreate?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<LeadFormValues>(initial ?? EMPTY);
  const [tagText, setTagText] = useState((initial ?? EMPTY).tags.join(", "));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const editing = Boolean(leadId);

  const save = useServerAction(async (payload: LeadFormValues) => (leadId ? updateLeadAction(leadId, payload) : createLeadAction(payload)), {
    onSuccess: (data) => {
      setOpen(false);
      if (!editing && openAfterCreate && data?.id) router.push(`/engagement/people/${data.id}`);
    },
  });

  const set = <K extends keyof LeadFormValues>(key: K, value: LeadFormValues[K]) => setValues((v) => ({ ...v, [key]: value }));
  const currentTags = splitTags(tagText);
  const toggleTag = (name: string) => {
    const exists = currentTags.some((t) => t.toLowerCase() === name.toLowerCase());
    setTagText((exists ? currentTags.filter((t) => t.toLowerCase() !== name.toLowerCase()) : [...currentTags, name]).join(", "));
  };

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setValues(initial ?? EMPTY);
      setTagText((initial ?? EMPTY).tags.join(", "));
      setFieldErrors({});
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await save.run({ ...values, tags: currentTags });
    setFieldErrors(res.ok ? {} : (res.error.fieldErrors ?? {}));
  };

  const err = (key: string) => (fieldErrors[key]?.length ? <FieldError>{fieldErrors[key][0]}</FieldError> : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit person" : "Add a person"}</DialogTitle>
            <DialogDescription>
              A private record for your own follow-up: a recruiter, a hiring manager, a peer or a mentor. Nothing is sent to LinkedIn and no invitation or message goes out from here.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="lead-name">Full name</FieldLabel>
              <Input id="lead-name" value={values.fullName} onChange={(e) => set("fullName", e.target.value)} maxLength={200} required dir="auto" />
              {err("fullName")}
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="lead-url">LinkedIn profile URL</FieldLabel>
              <Input
                id="lead-url"
                value={values.linkedinUrl}
                onChange={(e) => set("linkedinUrl", e.target.value)}
                placeholder="https://www.linkedin.com/in/…"
                inputMode="url"
              />
              <FieldDescription>Used to avoid duplicates. Must be a linkedin.com address.</FieldDescription>
              {err("linkedinUrl")}
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-company">Company</FieldLabel>
              <Input id="lead-company" value={values.company} onChange={(e) => set("company", e.target.value)} maxLength={200} dir="auto" />
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-title">Job title</FieldLabel>
              <Input id="lead-title" value={values.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} maxLength={200} dir="auto" />
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-industry">Industry</FieldLabel>
              <Input id="lead-industry" value={values.industry} onChange={(e) => set("industry", e.target.value)} maxLength={120} dir="auto" />
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-location">Location</FieldLabel>
              <Input id="lead-location" value={values.location} onChange={(e) => set("location", e.target.value)} maxLength={120} dir="auto" />
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-status">Status</FieldLabel>
              <Select value={values.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger id="lead-status" className="w-full">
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
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-source">Where you met</FieldLabel>
              <Select value={values.source} onValueChange={(v) => set("source", v)}>
                <SelectTrigger id="lead-source" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_SOURCE_OPTIONS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-last">Last interaction</FieldLabel>
              <Input id="lead-last" type="date" value={values.lastInteractionAt} onChange={(e) => set("lastInteractionAt", e.target.value)} />
              {err("lastInteractionAt")}
            </Field>
            <Field>
              <FieldLabel htmlFor="lead-follow">Follow-up date</FieldLabel>
              <Input id="lead-follow" type="date" value={values.followUpAt} onChange={(e) => set("followUpAt", e.target.value)} />
              {err("followUpAt")}
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="lead-tags">Tags</FieldLabel>
              <Input id="lead-tags" value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="recruiter, mentor, event-2026" />
              {allTags.length ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {allTags.map((t) => {
                    const active = currentTags.some((c) => c.toLowerCase() === t.name.toLowerCase());
                    const tone = TAG_COLOR_CLASSES[t.color] ?? TAG_COLOR_CLASSES.slate;
                    return (
                      <button
                        key={t.name}
                        type="button"
                        onClick={() => toggleTag(t.name)}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs transition-colors",
                          active ? cn(tone.badge, "border-transparent") : "border-border text-muted-foreground hover:bg-muted",
                        )}
                      >
                        <span className={cn("size-1.5 rounded-full", tone.dot)} aria-hidden />
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              ) : null}
              <FieldDescription>Separate tags with commas. Click an existing tag to add or remove it.</FieldDescription>
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="lead-notes">Notes</FieldLabel>
              <Textarea
                id="lead-notes"
                value={values.notes}
                onChange={(e) => set("notes", e.target.value)}
                rows={5}
                maxLength={10_000}
                dir="auto"
                className="content-text"
                placeholder="What you know about them and what has happened so far. The AI summary only uses what is written here and in linked interactions."
              />
              {err("notes")}
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <PendingButton type="submit" pending={save.pending}>
              {editing ? "Save changes" : "Add person"}
            </PendingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
