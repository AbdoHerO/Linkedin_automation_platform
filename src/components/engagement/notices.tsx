import { Gauge, Lock, ShieldCheck } from "lucide-react";

import { Pill } from "@/components/app/kit";
import { humanizeEnum } from "@/components/app/status-badge";

/**
 * Small status pills instead of stacked alerts. The LinkedIn restriction itself ("drafts you post yourself") is
 * said once, in the Engagement header.
 */

/** Only when w_member_social_feed is granted: a comment is published after you approve its exact text and confirm. */
export function CommentApiNotice({ available }: { available: boolean }) {
  if (!available) return null;
  return (
    <Pill tone="green" icon={ShieldCheck}>
      API commenting on: approve the exact text, then publish
    </Pill>
  );
}

/** DM assistant: the send policies are locked to manual, and LinkedIn throttles beyond ~20 invites a day. */
export function ManualSendNotice({ sendDm, sendInvitation }: { sendDm: string; sendInvitation: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Pill tone="slate" icon={Lock}>
        Send DM: {humanizeEnum(sendDm)}
      </Pill>
      <Pill tone="slate" icon={Lock}>
        Send invitation: {humanizeEnum(sendInvitation)}
      </Pill>
      <Pill tone="amber" icon={Gauge}>
        Under 20 invites a day
      </Pill>
    </div>
  );
}
