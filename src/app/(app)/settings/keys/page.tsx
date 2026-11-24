import { KeyRound } from "lucide-react";
import { Suspense } from "react";

import { Em, PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { getCredentialsOverview } from "@/services/credentials";

import { KeysContent } from "./keys-content";

export const metadata = { title: "API keys" };

export default function KeysPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle icon={KeyRound} tone="amber" title="API keys & apps" />
          <PageSkeleton rows={5} />
        </div>
      }
    >
      <Keys />
    </Suspense>
  );
}

async function Keys() {
  const user = await requireUser();
  const overview = await getCredentialsOverview(user.id);
  const ready = overview.providers.filter((p) => p.ready).length;
  const claude = overview.providers.find((p) => p.id === "anthropic");
  return (
    <div className="space-y-6">
      <PageTitle
        icon={KeyRound}
        tone="amber"
        title="API keys & apps"
        subtitle={
          <>
            {claude?.ready ? <Em tone="green">Claude is ready</Em> : <Em tone="red">Add a Claude key to turn on the AI</Em>} · {ready} of {overview.providers.length} services set up · keys are stored
            encrypted and never shown again
          </>
        }
      />
      <KeysContent canManageWorkspace={overview.canManageWorkspace} providers={overview.providers} />
    </div>
  );
}
