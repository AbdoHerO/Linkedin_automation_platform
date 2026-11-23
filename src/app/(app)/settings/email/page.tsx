import { Mail } from "lucide-react";
import { Suspense } from "react";

import { Em, PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { listEmails } from "@/services/email";
import { getGoogleStatus } from "@/services/google-connection";

import { EmailContent } from "./email-content";

export const metadata = { title: "Email (Gmail)" };

export default function EmailSettingsPage({ searchParams }: PageProps<"/settings/email">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle icon={Mail} tone="red" title="Email (Gmail)" />
          <PageSkeleton rows={4} />
        </div>
      }
    >
      <Email searchParams={searchParams} />
    </Suspense>
  );
}

async function Email({ searchParams }: { searchParams: PageProps<"/settings/email">["searchParams"] }) {
  const user = await requireUser();
  const [sp, status, emails] = await Promise.all([searchParams, getGoogleStatus(user.id), listEmails(user.id, { take: 25 })]);
  const result = typeof sp.google === "string" ? sp.google : null;
  const message = typeof sp.message === "string" ? sp.message : null;
  return (
    <div className="space-y-6">
      <PageTitle
        icon={Mail}
        tone="red"
        title="Email (Gmail)"
        subtitle={
          status.canSend ? (
            <>
              Sending as <Em tone="green">{status.email ?? status.displayName ?? "your Gmail"}</Em> · only when you click Send
            </>
          ) : status.connected ? (
            <Em tone="orange">Reconnect Gmail to send again</Em>
          ) : (
            "Send applications and follow-ups from your own address"
          )
        }
      />
      <EmailContent
        result={result}
        message={message}
        status={status}
        emails={emails.map((e) => ({
          id: e.id,
          to: e.to,
          subject: e.subject,
          status: e.status,
          error: e.error,
          sentBy: e.sentBy,
          attachments: e.attachmentNames,
          jobId: e.jobId,
          createdAt: e.createdAt.toISOString(),
          preview: e.body.slice(0, 160),
        }))}
      />
    </div>
  );
}
