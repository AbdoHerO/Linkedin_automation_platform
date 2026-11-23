import { PlugZap } from "lucide-react";
import { Suspense } from "react";

import { PageTitle } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";

import { SettingsNav } from "../settings/settings-nav";
import { IntegrationsContent } from "./integrations-content";

export const metadata = { title: "LinkedIn connection" };

/** Part of Settings (its nav lists it), so it shows the settings pill bar like the /settings pages. */
export default function IntegrationsPage({ searchParams }: PageProps<"/integrations">) {
  return (
    <div className="space-y-6">
      <SettingsNav />
      <Suspense
        fallback={
          <div className="space-y-6">
            <PageTitle icon={PlugZap} title="LinkedIn connection" />
            <PageSkeleton rows={4} />
          </div>
        }
      >
        <IntegrationsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
