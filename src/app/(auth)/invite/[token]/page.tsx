import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getInviteByToken } from "@/services/user-admin";

import { InviteForm } from "./invite-form";

export const metadata = { title: "Accept your invitation" };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Create your account</CardTitle>
        <CardDescription>You were invited to your own private LinkedIn career assistant workspace: your posts, jobs, CV and people are visible only to you.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <InviteContent params={params} />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function InviteContent({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  await connection();
  const { token } = await params;
  const invite = await getInviteByToken(token);
  if (!invite) {
    return (
      <div className="space-y-3 text-sm">
        <p className="font-medium">This invitation link is invalid, already used or expired.</p>
        <p className="text-muted-foreground">Ask the person who invited you for a new link. If you already created your account, sign in.</p>
        <Link href="/login" className="font-medium text-primary underline underline-offset-4">
          Go to sign in
        </Link>
      </div>
    );
  }
  return <InviteForm token={token} name={invite.name} email={invite.email} />;
}
