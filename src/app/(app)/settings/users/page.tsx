import { Lock, Users as UsersIcon } from "lucide-react";
import { Suspense } from "react";

import { Em, PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { getAppUrl } from "@/lib/env";
import { isAdminRole, listInvites, listUsers } from "@/services/user-admin";

import { SettingsCard } from "../settings-card";
import { UsersContent } from "./users-content";

export const metadata = { title: "Users" };

export default function UsersPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle icon={UsersIcon} title="Users" />
          <PageSkeleton rows={5} />
        </div>
      }
    >
      <Users />
    </Suspense>
  );
}

async function Users() {
  const me = await requireUser();
  if (!isAdminRole(me.role)) {
    return (
      <div className="space-y-6">
        <PageTitle icon={UsersIcon} title="Users" subtitle="Each person has a private workspace." />
        <SettingsCard icon={Lock} tone="slate" title="Managed by the owner">
          <p className="text-sm text-muted-foreground">Only the owner or an admin can invite and manage users. Ask them if someone needs an account.</p>
        </SettingsCard>
      </div>
    );
  }
  const [users, invites] = await Promise.all([listUsers(me.id), listInvites(me.id)]);
  const active = users.filter((u) => !u.disabledAt).length;
  return (
    <div className="space-y-6">
      <PageTitle
        icon={UsersIcon}
        title="Users"
        subtitle={
          <>
            <Em>{active === 1 ? "1 active account" : `${active} active accounts`}</Em>
            {invites.length ? (
              <>
                {" · "}
                <Em tone="orange">{invites.length === 1 ? "1 invitation waiting" : `${invites.length} invitations waiting`}</Em>
              </>
            ) : null}{" "}
            · each person has a private workspace
          </>
        }
      />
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
    </div>
  );
}
