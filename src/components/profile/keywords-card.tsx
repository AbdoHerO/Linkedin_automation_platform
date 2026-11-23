import { CircleAlert, CircleCheck, Search } from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/app/copy-button";
import { Pill } from "@/components/app/kit";
import type { ProfileKeywords } from "@/services/profile";

import { ProfileCard } from "./profile-card";

/** Search keywords for the target role: missing ones in red, the ones already on the profile in green (checked in code). */
export function KeywordsCard({ keywords, targetRoles }: { keywords: ProfileKeywords | null; targetRoles: string[] }) {
  const role = keywords?.targetRole ?? (targetRoles.length ? targetRoles.join(", ") : null);
  const fromCv = keywords ? keywords.source === "career" : targetRoles.length > 0;
  return (
    <ProfileCard
      icon={Search}
      tone="violet"
      title="Missing keywords for your target roles"
      hint={
        <>
          {role ? (
            <>
              For <span className="font-semibold text-foreground">{role}</span>
              {fromCv ? " (from your CV)" : null}.{" "}
            </>
          ) : null}
          {fromCv ? (
            "Add only the ones that are true for you."
          ) : (
            <>
              <Link href="/jobs/cv" className="font-semibold text-primary hover:underline">
                Add your CV in Jobs
              </Link>{" "}
              to aim them at the roles you want.
            </>
          )}
        </>
      }
      actions={keywords?.missing.length ? <CopyButton text={keywords.missing.join(", ")} label="Copy" size="sm" variant="ghost" /> : null}
    >
      {keywords === null ? (
        <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">Analyze your profile again to check the keywords for your target roles.</p>
      ) : (
        <div className="space-y-4">
          {keywords.missing.length ? (
            <ul className="flex flex-wrap gap-2" aria-label="Missing keywords">
              {keywords.missing.map((k) => (
                <li key={k}>
                  <Pill tone="red" icon={CircleAlert} className="px-3 py-1.5 text-sm">
                    {k}
                  </Pill>
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <CircleCheck className="size-4" aria-hidden /> No obvious gap for this role.
            </p>
          )}
          {keywords.present.length ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground">Already on your profile</p>
              <ul className="flex flex-wrap gap-1.5" aria-label="Keywords already on your profile">
                {keywords.present.map((k) => (
                  <li key={k}>
                    <Pill tone="green" icon={CircleCheck}>
                      {k}
                    </Pill>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </ProfileCard>
  );
}
