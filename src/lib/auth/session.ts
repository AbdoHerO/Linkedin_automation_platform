import "server-only";

import { cache } from "react";
import { io } from "next/cache";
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
  // Session content is per request: keep it out of every prerender (static shell and the
  // partial-prefetch App Shell). Auth.js re-encrypts the session cookie on each call, which uses
  // random IVs that Cache Components rejects during prerendering.
  await io();
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, disabledAt: true },
  });
  if (!user || user.disabledAt) return null; // a disabled account loses its open sessions too
  return { id: user.id, email: user.email, name: user.name, role: user.role };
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
  await io(); // never answer "is there an owner?" from a build-time prerender
  return (await db.user.count()) > 0;
}
