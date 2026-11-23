import { LogIn } from "lucide-react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, hasAnyUser } from "@/lib/auth/session";
import { getBlockingEnvProblems } from "@/lib/env";

import { AuthCard } from "../auth-card";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard icon={LogIn} title="Sign in" description="Welcome back. New here? Use the invitation link you received.">
      <Suspense fallback={<Skeleton className="h-48 w-full rounded-2xl" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  // Configuration and owner checks must reflect the running server, never a build-time prerender.
  await connection();
  const missing = getBlockingEnvProblems().filter((p) => p.name === "DATABASE_URL" || p.name === "AUTH_SECRET");
  if (missing.length) {
    return (
      <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-900 dark:bg-red-500/10 dark:text-red-100">
        Missing configuration: {missing.map((m) => m.name).join(", ")}. See docs/ENVIRONMENT_SETUP.md.
      </p>
    );
  }
  if (!(await hasAnyUser())) redirect("/setup");
  if (await getCurrentUser()) redirect("/content");
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  return <LoginForm next={next} />;
}
