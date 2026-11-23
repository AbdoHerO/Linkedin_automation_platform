import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { hasAnyUser } from "@/lib/auth/session";
import { getBlockingEnvProblems, isProduction } from "@/lib/env";

import { SetupForm } from "./setup-form";

export const metadata = { title: "First-time setup" };

export default function SetupPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Create the owner account</CardTitle>
        <CardDescription>
          The first account becomes the owner and setup is then locked. You can invite other people later from Settings → Users: each gets a private workspace and connects their own LinkedIn profile.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          <SetupContent />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function SetupContent() {
  // Configuration and owner checks must reflect the running server, never a build-time prerender.
  await connection();
  const blocking = getBlockingEnvProblems().filter((p) => ["DATABASE_URL", "AUTH_SECRET"].includes(p.name));
  if (blocking.length) {
    return (
      <div className="space-y-2 text-sm">
        <p className="font-medium text-destructive">Configuration required before setup:</p>
        <ul className="list-disc ps-5 text-muted-foreground">
          {blocking.map((b) => (
            <li key={b.name}>
              <code>{b.name}</code> — {b.description}
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground">Fill in .env.local (see docs/ENVIRONMENT_SETUP.md) and restart the app.</p>
      </div>
    );
  }
  if (await hasAnyUser()) redirect("/login");
  return <SetupForm requireToken={isProduction()} />;
}
