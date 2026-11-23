"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";

import { createImportedPostAction, deleteImportedPostAction, updateImportedPostAction } from "@/app/(app)/analytics/actions";
import { PendingButton } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

export interface ImportedPostValues {
  text: string;
  externalUrl: string;
  publishedAt: string;
  format: string;
  theme: string;
  hookFormulaId: string;
}

const EMPTY: ImportedPostValues = { text: "", externalUrl: "", publishedAt: "", format: "", theme: "", hookFormulaId: "" };
const NONE = "__none__";

export function ImportedPostDialog({
  postId,
  initial,
  hookFormulas,
  trigger,
}: {
  postId?: string;
  initial?: ImportedPostValues;
  hookFormulas: Array<{ id: number; name: string }>;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<ImportedPostValues>(initial ?? EMPTY);
  const save = useServerAction(
    async (v: ImportedPostValues) => (postId ? updateImportedPostAction(postId, v) : createImportedPostAction(v)),
    { onSuccess: () => setOpen(false) },
  );
  const set = <K extends keyof ImportedPostValues>(k: K, v: ImportedPostValues[K]) => setValues((cur) => ({ ...cur, [k]: v }));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setValues(initial ?? EMPTY);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save.run(values);
          }}
        >
          <DialogHeader>
            <DialogTitle>{postId ? "Edit past post" : "Add a past post"}</DialogTitle>
            <DialogDescription>
              A post you published before using this app (or outside it). Add its metrics afterwards. The hook formula and theme let the content audit find
              patterns.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="ip-text">Post text</FieldLabel>
              <Textarea id="ip-text" rows={6} value={values.text} onChange={(e) => set("text", e.target.value)} maxLength={10_000} dir="auto" className="content-text" />
            </Field>
            <Field className="sm:col-span-2">
              <FieldLabel htmlFor="ip-url">LinkedIn URL</FieldLabel>
              <Input id="ip-url" value={values.externalUrl} onChange={(e) => set("externalUrl", e.target.value)} inputMode="url" placeholder="https://www.linkedin.com/posts/…" />
              <FieldDescription>Text or URL is required. The URL is used to match future CSV imports.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="ip-date">Published on</FieldLabel>
              <Input id="ip-date" type="date" value={values.publishedAt} onChange={(e) => set("publishedAt", e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="ip-format">Format</FieldLabel>
              <Select value={values.format || NONE} onValueChange={(v) => set("format", v === NONE ? "" : v)}>
                <SelectTrigger id="ip-format" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Unknown</SelectItem>
                  <SelectItem value="TEXT">Text</SelectItem>
                  <SelectItem value="IMAGE">Image</SelectItem>
                  <SelectItem value="VIDEO">Video</SelectItem>
                  <SelectItem value="DOCUMENT">Document / carousel</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="ip-theme">Theme</FieldLabel>
              <Input id="ip-theme" value={values.theme} onChange={(e) => set("theme", e.target.value)} maxLength={120} placeholder="e.g. pricing, hiring" dir="auto" />
            </Field>
            <Field>
              <FieldLabel htmlFor="ip-hook">Hook formula</FieldLabel>
              <Select value={values.hookFormulaId || NONE} onValueChange={(v) => set("hookFormulaId", v === NONE ? "" : v)}>
                <SelectTrigger id="ip-hook" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Unknown</SelectItem>
                  {hookFormulas.map((h) => (
                    <SelectItem key={h.id} value={String(h.id)}>
                      #{h.id} {h.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <PendingButton type="submit" pending={save.pending} disabled={!values.text.trim() && !values.externalUrl.trim()}>
              {postId ? "Save" : "Add post"}
            </PendingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteImportedPostButton({ postId }: { postId: string }) {
  const remove = useServerAction(deleteImportedPostAction);
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Remove this past post"
      disabled={remove.pending}
      onClick={() => {
        if (window.confirm("Remove this past post and keep it out of analytics and audits?")) void remove.run(postId);
      }}
    >
      <Trash2 />
    </Button>
  );
}
