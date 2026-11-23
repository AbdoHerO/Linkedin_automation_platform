import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, hasAnyUser } from "@/lib/auth/session";
import { getBlockingEnvProblems } from "@/lib/env";

import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Sign in with your email and password. New here? Use the invitation link you received.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<Skeleton className="h-48 w-full" />}>
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  // Configuration and owner checks must reflect the running server, never a build-time prerender.
  await connection();
  const missing = getBlockingEnvProblems().filter((p) => p.name === "DATABASE_URL" || p.name === "AUTH_SECRET");
  if (missing.length) {
    return (
      <p className="text-sm text-destructive">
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
