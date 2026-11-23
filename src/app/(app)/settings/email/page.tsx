import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { listEmails } from "@/services/email";
import { getGoogleStatus } from "@/services/google-connection";

import { EmailContent } from "./email-content";

export const metadata = { title: "Email (Gmail)" };

export default function EmailSettingsPage({ searchParams }: PageProps<"/settings/email">) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Email (Gmail)"
        description="Connect your own Gmail so the app can send emails for you — applications, follow-ups to recruiters — from your address, exactly as if you sent them yourself. Nothing is sent until you (or an agent you allowed) click Send."
      />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <Email searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Email({ searchParams }: { searchParams: PageProps<"/settings/email">["searchParams"] }) {
  const user = await requireUser();
  const [sp, status, emails] = await Promise.all([searchParams, getGoogleStatus(user.id), listEmails(user.id, { take: 25 })]);
  const result = typeof sp.google === "string" ? sp.google : null;
  const message = typeof sp.message === "string" ? sp.message : null;
  return (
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
  );
}
