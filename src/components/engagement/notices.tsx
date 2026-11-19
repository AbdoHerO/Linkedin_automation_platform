import { Hand, Info, MessageSquareLock, ShieldAlert } from "lucide-react";

import { humanizeEnum } from "@/components/app/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** Comments are drafts the owner posts by hand unless w_member_social_feed is granted. */
export function CommentApiNotice({ available, message }: { available: boolean; message: string | null }) {
  if (available) {
    return (
      <Alert>
        <Info />
        <AlertTitle>API commenting is available</AlertTitle>
        <AlertDescription>
          Your LinkedIn connection has the comment permission. A comment is published only after you approve its exact text and confirm. Nothing is posted
          automatically.
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert>
      <Hand />
      <AlertTitle>Drafts only</AlertTitle>
      <AlertDescription>{message ?? "Post it yourself."} Copy the comment, post it on LinkedIn, then mark it as posted manually.</AlertDescription>
    </Alert>
  );
}

/** Prominent Inbox Assistant notice (Module 16). */
export function MessagingApiNotice() {
  return (
    <Alert className="border-amber-500/40 bg-amber-500/5">
      <MessageSquareLock />
      <AlertTitle>LinkedIn&apos;s messaging API is restricted to approved partners — this works on conversations you paste or upload.</AlertTitle>
      <AlertDescription>
        The app never logs into LinkedIn, reads your inbox or sends a message. Paste conversations (or upload a .txt export), get them sorted, and send the
        replies yourself.
      </AlertDescription>
    </Alert>
  );
}

/** DM Assistant notice: sending is manual and the send policies are locked. */
export function ManualSendNotice({ sendDm, sendInvitation }: { sendDm: string; sendInvitation: string }) {
  return (
    <Alert>
      <ShieldAlert />
      <AlertTitle>You send every message yourself</AlertTitle>
      <AlertDescription>
        There is no supported API for member messages or connection invitations, so nothing here is sent for you. Policies: Send DM is{" "}
        <strong>{humanizeEnum(sendDm)}</strong>, Send invitation is <strong>{humanizeEnum(sendInvitation)}</strong> (both locked). Keep it under 20
        invites a day: beyond that LinkedIn throttles the account.
      </AlertDescription>
    </Alert>
  );
}
