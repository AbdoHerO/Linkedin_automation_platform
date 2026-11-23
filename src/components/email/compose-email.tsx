"use client";

import { Mail, Paperclip, Send, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";

import { sendEmailAction } from "@/app/(app)/settings/email/actions";

const MAX_BYTES = 3_500_000;

/** Markdown (generated cover letters) → the plain text a person would type in Gmail. */
export function markdownToEmailText(markdown: string): string {
  return markdown
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1$2")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function formatSize(bytes: number) {
  return bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

export interface ComposeDefaults {
  to?: string;
  subject?: string;
  body?: string;
}

/**
 * "Send email" from the user's own Gmail. Shows what will be sent, from which address; nothing is sent until the
 * user clicks Send. When Gmail is not connected, it points to Settings → Email instead.
 */
export function ComposeEmailButton({
  fromEmail,
  defaults,
  jobId,
  leadId,
  offerMarkApplied = false,
  label = "Send email",
  variant = "outline",
}: {
  fromEmail: string | null;
  defaults?: ComposeDefaults;
  jobId?: string;
  leadId?: string;
  offerMarkApplied?: boolean;
  label?: string;
  variant?: "default" | "outline" | "secondary";
}) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(defaults?.to ?? "");
  const [cc, setCc] = useState("");
  const [showCc, setShowCc] = useState(false);
  const [subject, setSubject] = useState(defaults?.subject ?? "");
  const [body, setBody] = useState(defaults?.body ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [markApplied, setMarkApplied] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);

  const send = useServerAction(sendEmailAction, {
    success: (r) => `Sent from ${r.from}.${r.markedApplied ? " The job is now marked Applied." : ""}`,
    onSuccess: () => {
      setOpen(false);
      setFiles([]);
    },
  });
  const total = files.reduce((sum, f) => sum + f.size, 0);
  const tooBig = total > MAX_BYTES;

  function submit() {
    const form = new FormData();
    form.set("to", to);
    if (cc.trim()) form.set("cc", cc);
    form.set("subject", subject);
    form.set("body", body);
    if (jobId) form.set("jobId", jobId);
    if (leadId) form.set("leadId", leadId);
    if (offerMarkApplied) form.set("markApplied", markApplied ? "true" : "false");
    for (const f of files) form.append("attachments", f);
    send.run(form);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (v) {
          setTo(defaults?.to ?? "");
          setSubject(defaults?.subject ?? "");
          setBody(defaults?.body ?? "");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variant}>
          <Mail /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {fromEmail ? (
              <>
                Sent from your Gmail <span className="font-medium text-foreground">{fromEmail}</span>, exactly as if you wrote it there (it appears in your Sent folder).
              </>
            ) : (
              "Connect your Gmail first: emails are sent from your own address."
            )}
          </DialogDescription>
        </DialogHeader>
        {!fromEmail ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm">
            <p className="text-muted-foreground">Gmail is not connected.</p>
            <Button asChild className="mt-3">
              <Link href="/settings/email">Connect Gmail in Settings → Email</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="email-to">To</Label>
                {!showCc ? (
                  <button type="button" className="text-xs text-primary hover:underline" onClick={() => setShowCc(true)}>
                    Add Cc
                  </button>
                ) : null}
              </div>
              <Input id="email-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="recruiter@company.com (separate several with commas)" autoComplete="email" />
            </div>
            {showCc ? (
              <div className="space-y-2">
                <Label htmlFor="email-cc">Cc</Label>
                <Input id="email-cc" value={cc} onChange={(e) => setCc(e.target.value)} />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="email-subject">Subject</Label>
              <Input id="email-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-body">Message</Label>
              <Textarea id="email-body" value={body} onChange={(e) => setBody(e.target.value)} rows={12} dir="auto" className="max-h-[45vh]" />
              {/\{\{[^}]+\}\}/.test(body) ? <p className="text-xs text-amber-700 dark:text-amber-300">Fill in the {"{{placeholders}}"} before sending.</p> : null}
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                  <Paperclip /> Attach files
                </Button>
                <span className="text-xs text-muted-foreground">Your CV (PDF), portfolio… up to 3.5 MB in total.</span>
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  className="hidden"
                  aria-label="Attach files"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    setFiles((cur) => [...cur, ...picked].slice(0, 10));
                    e.target.value = "";
                  }}
                />
              </div>
              {files.length ? (
                <ul className="flex flex-wrap gap-2">
                  {files.map((f, i) => (
                    <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-lg border bg-muted/50 px-2 py-1 text-xs">
                      <Paperclip className="size-3" /> {f.name} <span className="text-muted-foreground">{formatSize(f.size)}</span>
                      <button type="button" aria-label={`Remove ${f.name}`} className="text-muted-foreground hover:text-foreground" onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>
                        <X className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {tooBig ? <p className="text-xs text-destructive">Attachments are {formatSize(total)}: the limit is 3.5 MB.</p> : null}
            </div>
            {offerMarkApplied ? (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={markApplied} onCheckedChange={(v) => setMarkApplied(v === true)} /> Mark this job as Applied after sending
              </label>
            ) : null}
          </div>
        )}
        {fromEmail ? (
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={send.pending}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={send.pending || tooBig || !to.trim() || !subject.trim() || !body.trim()}>
              <Send /> {send.pending ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
