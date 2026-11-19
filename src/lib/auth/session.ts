import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * Data Access Layer for the current user.
 * Every Server Component, Server Action and Route Handler re-verifies the session here,
 * close to the data (the proxy only performs an optimistic cookie check).
 */

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true },
  });
  return user;
});

/** For pages: redirects to /login when there is no valid session. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For Server Actions and Route Handlers: throws instead of redirecting. */
export async function requireUserForAction(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("UNAUTHORIZED", "Your session has expired. Please sign in again.");
  return user;
}

export async function hasAnyUser(): Promise<boolean> {
  return (await db.user.count()) > 0;
}
