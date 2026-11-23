import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { getAppUrl } from "@/lib/env";
import { isAdminRole, listInvites, listUsers } from "@/services/user-admin";

import { UsersContent } from "./users-content";

export const metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Give the assistant to other people. Each person gets a private workspace (posts, jobs, CV, voice, people, LinkedIn connection, AI agent tokens); nobody sees anyone else's data."
      />
      <Suspense fallback={<PageSkeleton rows={5} />}>
        <Users />
      </Suspense>
    </div>
  );
}

async function Users() {
  const me = await requireUser();
  if (!isAdminRole(me.role)) {
    return <p className="text-sm text-muted-foreground">Only the owner or an admin can invite and manage users. Ask them if someone needs an account.</p>;
  }
  const [users, invites] = await Promise.all([listUsers(me.id), listInvites(me.id)]);
  return (
    <UsersContent
      me={{ id: me.id, role: me.role }}
      callbackUrl={`${getAppUrl()}/api/integrations/linkedin/callback`}
      users={users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt.toISOString(),
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        disabled: Boolean(u.disabledAt),
        linkedin: u.linkedin ? u.linkedin.displayName ?? "Connected" : null,
        posts: u.posts,
        jobs: u.jobs,
        activeTokens: u.activeTokens,
      }))}
      invites={invites.map((i) => ({ id: i.id, name: i.name, email: i.email, role: i.role, expiresAt: i.expiresAt.toISOString(), invitedBy: i.invitedBy.name }))}
    />
  );
}
