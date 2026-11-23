import { CircleAlert, UserPlus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getInviteByToken } from "@/services/user-admin";

import { AuthCard } from "../../auth-card";
import { InviteForm } from "./invite-form";

export const metadata = { title: "Accept your invitation" };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <AuthCard icon={UserPlus} title="Create your account" description="Your own private workspace: your posts, jobs, CV and people are visible only to you.">
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-2xl" />}>
        <InviteContent params={params} />
      </Suspense>
    </AuthCard>
  );
}

async function InviteContent({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  await connection();
  const { token } = await params;
  const invite = await getInviteByToken(token);
  if (!invite) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200/70 dark:bg-amber-500/10 dark:text-amber-100 dark:ring-amber-500/20">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden />
          <div className="space-y-1">
            <p className="font-semibold">This invitation link is invalid, already used or expired.</p>
            <p className="text-xs opacity-80">Ask the person who invited you for a new link. If you already created your account, sign in.</p>
          </div>
        </div>
        <Button asChild size="lg" variant="soft" className="w-full">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }
  return <InviteForm token={token} name={invite.name} email={invite.email} />;
}
