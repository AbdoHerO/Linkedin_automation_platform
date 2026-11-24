"use client";

import { Bot, CircleAlert, CircleCheck, ExternalLink, Inbox, Mail, Paperclip, ShieldCheck, Unplug } from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/app/copy-button";
import { DateTime } from "@/components/app/date-time";
import { HeroCard, Pill } from "@/components/app/kit";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";
import type { GoogleStatus } from "@/services/google-connection";

import { SettingsCard } from "../settings-card";
import { disconnectGoogleAction, sendTestEmailAction } from "./actions";

interface EmailRow {
  id: string;
  to: string[];
  subject: string;
  status: "SENT" | "FAILED";
  error: string | null;
  sentBy: string;
  attachments: string[];
  jobId: string | null;
  createdAt: string;
  preview: string;
}

const RESULT: Record<string, { title: string; text: string; bad?: boolean }> = {
  connected: { title: "Gmail connected", text: "The app can now send emails from your address when you click Send. Your tokens are stored encrypted." },
  cancelled: { title: "Connection cancelled", text: "You declined on Google. Nothing was stored." },
  confirmation_required: { title: "Confirmation required", text: "Use the Connect Gmail button and confirm the dialog.", bad: true },
};

export function EmailContent({ result, message, status, emails }: { result: string | null; message: string | null; status: GoogleStatus; emails: EmailRow[] }) {
  const test = useServerAction(sendTestEmailAction);
  const disconnect = useServerAction(disconnectGoogleAction);
  const notice = result === "error" ? { title: "Gmail connection failed", text: message ?? "Unknown error.", bad: true } : result ? RESULT[result] : null;

  return (
    <div className="space-y-6">
      {notice ? (
        <div
          role="status"
          className={cn(
            "flex items-start gap-3 rounded-2xl px-4 py-3 text-sm ring-1",
            notice.bad
              ? "bg-red-50 text-red-900 ring-red-200/70 dark:bg-red-500/10 dark:text-red-100 dark:ring-red-500/20"
              : "bg-emerald-50 text-emerald-900 ring-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-100 dark:ring-emerald-500/20",
          )}
        >
          {notice.bad ? <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>
            <span className="font-semibold">{notice.title}.</span> {notice.text}
          </span>
        </div>
      ) : null}

      <HeroCard>
        <div className="flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            {status.connected && status.pictureUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Google profile picture URL
              <img src={status.pictureUrl} alt="" className="size-16 shrink-0 rounded-2xl object-cover shadow-card ring-4 ring-white/70 dark:ring-white/10" referrerPolicy="no-referrer" />
            ) : (
              <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2F6BFF] to-[#7C5CFF] text-white shadow-lg shadow-[#2F6BFF]/30">
                <Mail className="size-8" aria-hidden />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-xl font-extrabold tracking-tight">{status.connected ? (status.displayName ?? status.email ?? "Gmail") : "Gmail"}</h2>
                {status.canSend ? (
                  <Pill tone="green" icon={CircleCheck}>
                    Connected
                  </Pill>
                ) : status.connected ? (
                  <Pill tone="red" icon={CircleAlert}>
                    Reconnect needed
                  </Pill>
                ) : (
                  <Pill tone="slate">Not connected</Pill>
                )}
              </div>
              {status.connected ? (
                <p className="truncate text-sm text-muted-foreground">
                  {status.email}
                  {status.connectedAt ? (
                    <>
                      {" · connected "}
                      <DateTime value={status.connectedAt} format="date" />
                    </>
                  ) : null}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Permission asked: <span className="font-semibold text-foreground">send email on your behalf</span>. The app cannot read your inbox.
                </p>
              )}
              {status.lastError ? <p className="text-xs text-destructive">{status.lastError}</p> : null}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {status.configured && (!status.connected || !status.canSend) ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="lg">
                    <Mail /> {status.connected ? "Reconnect Gmail" : "Connect Gmail"}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Connect your Gmail?</AlertDialogTitle>
                    <AlertDialogDescription asChild>
                      <div className="space-y-2 text-sm">
                        <p>
                          Google will ask you to allow this app to <strong>send email on your behalf</strong>. It cannot read your inbox.
                        </p>
                        <p>Emails are sent only when you click Send (or when an AI agent you explicitly allowed sends one — off by default).</p>
                        <p>You can disconnect here or remove access at myaccount.google.com/permissions at any time.</p>
                      </div>
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction asChild>
                      <a href="/api/integrations/google/connect?confirm=1">Continue to Google</a>
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}
            {status.connected && status.canSend ? (
              <Button variant="outline" disabled={test.pending} onClick={() => test.run()}>
                <Mail /> {test.pending ? "Sending…" : "Send me a test email"}
              </Button>
            ) : null}
            {status.connected ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" className="text-destructive" disabled={disconnect.pending}>
                    <Unplug /> Disconnect
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Disconnect Gmail?</AlertDialogTitle>
                    <AlertDialogDescription>The app stops sending from {status.email}, deletes its tokens and asks Google to revoke the access. Emails already sent stay in your Gmail.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => disconnect.run()}>Disconnect</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}
          </div>
        </div>

        {!status.configured ? (
          <div className="mt-5 space-y-2 rounded-2xl bg-amber-50/90 p-4 text-sm text-amber-950 ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/20">
            <p className="flex items-center gap-2 font-semibold">
              <CircleAlert className="size-4 shrink-0" aria-hidden /> Gmail is not set up yet
            </p>
            <p className="text-xs">
              Add the Google app&apos;s Client ID and Client secret in{" "}
              <Link href="/settings/keys#google" className="font-semibold underline underline-offset-2">
                Settings → API keys
              </Link>{" "}
              (an admin can share one with everyone). Register this redirect URI in the Google app:
            </p>
            <div className="flex items-center gap-1">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-card px-2 py-1 font-mono text-xs dark:bg-black/20">{status.redirectUri}</code>
              <CopyButton text={status.redirectUri} size="icon" variant="ghost" label="Copy the redirect URI" />
            </div>
          </div>
        ) : null}

        <ul className="mt-5 flex flex-wrap gap-2 text-xs font-medium">
          <li className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5 shadow-xs dark:bg-white/10">
            <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden /> Send only: no access to your inbox
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5 shadow-xs dark:bg-white/10">
            <Mail className="size-3.5 text-primary" aria-hidden /> From your address, saved in your Sent folder
          </li>
          <li className="inline-flex items-center gap-1.5 rounded-full bg-card/80 px-3 py-1.5 shadow-xs dark:bg-white/10">
            <Bot className="size-3.5 text-violet-600 dark:text-violet-300" aria-hidden /> Agents send only if you allow it in{" "}
            <Link href="/settings/policies" className="underline underline-offset-2 hover:text-primary">
              policies
            </Link>
          </li>
        </ul>
      </HeroCard>

      <SettingsCard icon={Inbox} tone="blue" title={`Sent from the app (${emails.length})`} hint="Send one from a job (“Email my application”) or a person in People.">
        {emails.length === 0 ? (
          <p className="rounded-2xl bg-muted/50 p-4 text-sm text-muted-foreground">No email sent yet.</p>
        ) : (
          <ul className="space-y-2">
            {emails.map((e) => (
              <li key={e.id} className="space-y-1 rounded-2xl bg-muted/40 p-3 text-sm dark:bg-white/[0.03]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 truncate font-semibold" dir="auto">
                    {e.subject}
                  </span>
                  {e.status === "FAILED" ? <Pill tone="red">Failed</Pill> : <Pill tone="green">Sent</Pill>}
                  {e.sentBy === "AGENT" ? (
                    <Pill tone="violet" icon={Bot}>
                      by AI agent
                    </Pill>
                  ) : null}
                  {e.jobId ? (
                    <Link href={`/jobs/${e.jobId}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                      Job <ExternalLink className="size-3" aria-hidden />
                    </Link>
                  ) : null}
                  <span className="ms-auto text-xs text-muted-foreground">
                    <DateTime value={e.createdAt} format="datetime" />
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">To {e.to.join(", ")}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground" dir="auto">
                  {e.preview}
                </p>
                {e.attachments.length ? (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Paperclip className="size-3" aria-hidden /> {e.attachments.join(", ")}
                  </p>
                ) : null}
                {e.error ? <p className="text-xs text-destructive">{e.error}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
    </div>
  );
}
