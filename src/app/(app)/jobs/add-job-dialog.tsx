"use client";

import { ClipboardPaste, Link2, LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { CharCount } from "@/components/app/form-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { addJobFromTextAction, addJobFromUrlAction } from "./actions";

const AD_MIN = 80;
const AD_MAX = 30_000;

type Mode = "paste" | "link";

/** "Add a job": paste the ad (works for every site, LinkedIn included) or a public link. */
export function AddJobDialog({
  aiConfigured,
  variant = "outline",
  size = "default",
  className,
}: {
  aiConfigured: boolean;
  variant?: "outline" | "default";
  size?: "default" | "lg";
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("paste");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onAdded = (r: { jobId: string; duplicate: boolean; scoringNote: string | null }) => {
    if (r.scoringNote) toast.warning(r.scoringNote);
    setOpen(false);
    setText("");
    setUrl("");
    setError(null);
    router.push(`/jobs/${r.jobId}`);
  };
  const success = (r: { title: string; duplicate: boolean; scored: boolean }) =>
    r.duplicate ? `"${r.title}" is already in your list.` : `Added "${r.title}".${r.scored ? " Match score ready." : ""}`;

  const fromText = useServerAction(addJobFromTextAction, { success, onSuccess: onAdded, onError: setError });
  const fromUrl = useServerAction(addJobFromUrlAction, { success, onSuccess: onAdded, onError: setError });
  const pending = fromText.pending || fromUrl.pending;

  const textReady = text.trim().length >= AD_MIN && text.length <= AD_MAX;
  const urlReady = /^https?:\/\/\S+\.\S+/i.test(url.trim());
  const ready = aiConfigured && (mode === "paste" ? textReady : urlReady);

  const submit = () => {
    setError(null);
    if (mode === "paste") void fromText.run(text);
    else void fromUrl.run(url.trim());
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant={variant} size={size} className={className}>
          <Plus /> Add a job
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add a job</DialogTitle>
          <DialogDescription>Claude reads the ad and fills in the title, company, location, work mode and salary (only what the ad states), then scores it against your CV.</DialogDescription>
        </DialogHeader>

        <Tabs
          value={mode}
          onValueChange={(v) => {
            setMode(v as Mode);
            setError(null);
          }}
        >
          <TabsList>
            <TabsTrigger value="paste">
              <ClipboardPaste /> Paste the ad
            </TabsTrigger>
            <TabsTrigger value="link">
              <Link2 /> From a link
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {mode === "paste" ? (
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="job-ad">Job ad</FieldLabel>
              <CharCount value={text} max={AD_MAX} />
            </div>
            <Textarea
              id="job-ad"
              dir="auto"
              rows={12}
              value={text}
              placeholder="Paste the whole ad: title, company, missions, requirements, location, salary if any."
              onChange={(e) => setText(e.target.value)}
              className="max-h-[50vh]"
            />
            <FieldDescription>Works for any site, LinkedIn included: open the job, select the description, copy, paste.</FieldDescription>
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor="job-url">Link to the job ad</FieldLabel>
            <Input id="job-url" type="url" inputMode="url" value={url} placeholder="https://careers.example.com/jobs/123" onChange={(e) => setUrl(e.target.value)} />
            <FieldDescription>
              Public career pages and job boards work. LinkedIn and other sites that need you to sign in cannot be read: paste the text of the ad instead.
            </FieldDescription>
          </Field>
        )}

        {error ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={!ready || pending} onClick={submit}>
            {pending ? <LoaderCircle className="animate-spin" /> : <Plus />} Add this job
          </Button>
        </DialogFooter>
        {!aiConfigured ? <p className="text-xs text-muted-foreground">Adding a job needs a Claude API key (Settings → API keys): Claude reads the ad.</p> : null}
      </DialogContent>
    </Dialog>
  );
}
