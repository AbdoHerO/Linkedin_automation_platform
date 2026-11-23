import { Crown } from "lucide-react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { hasAnyUser } from "@/lib/auth/session";
import { getBlockingEnvProblems, isProduction } from "@/lib/env";

import { AuthCard } from "../auth-card";
import { SetupForm } from "./setup-form";

export const metadata = { title: "First-time setup" };

export default function SetupPage() {
  return (
    <AuthCard icon={Crown} title="Create the owner account" description="The first account becomes the owner and setup locks. Invite other people later from Settings → Users.">
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-2xl" />}>
        <SetupContent />
      </Suspense>
    </AuthCard>
  );
}

async function SetupContent() {
  // Configuration and owner checks must reflect the running server, never a build-time prerender.
  await connection();
  const blocking = getBlockingEnvProblems().filter((p) => ["DATABASE_URL", "AUTH_SECRET"].includes(p.name));
  if (blocking.length) {
    return (
      <div className="space-y-2 rounded-2xl bg-red-50 p-4 text-sm text-red-950 dark:bg-red-500/10 dark:text-red-100">
        <p className="font-semibold">Configuration required before setup:</p>
        <ul className="list-disc ps-5">
          {blocking.map((b) => (
            <li key={b.name}>
              <code>{b.name}</code> — {b.description}
            </li>
          ))}
        </ul>
        <p className="text-xs opacity-80">Fill in .env.local (see docs/ENVIRONMENT_SETUP.md) and restart the app.</p>
      </div>
    );
  }
  if (await hasAnyUser()) redirect("/login");
  return <SetupForm requireToken={isProduction()} />;
}
