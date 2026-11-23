import { CircleCheck, Search } from "lucide-react";
import Link from "next/link";

import { CopyButton } from "@/components/app/copy-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ProfileKeywords } from "@/services/profile";

/** Search keywords for the target role: what the profile already says and what is missing (checked in code). */
export function KeywordsCard({ keywords }: { keywords: ProfileKeywords }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Search className="size-4" /> Keywords recruiters search for
        </CardTitle>
        <CardDescription>
          Target role: <span className="font-medium text-foreground">{keywords.targetRole}</span>{" "}
          {keywords.source === "career" ? (
            "(from your CV in Jobs)."
          ) : (
            <>
              (read from your profile).{" "}
              <Link href="/jobs" className="text-[#0A66C2] hover:underline">
                Add your CV in Jobs
              </Link>{" "}
              to aim this list at the roles you want.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Missing from your profile ({keywords.missing.length})</p>
            {keywords.missing.length ? <CopyButton text={keywords.missing.join(", ")} label="Copy" size="sm" variant="ghost" /> : null}
          </div>
          {keywords.missing.length ? (
            <div className="flex flex-wrap gap-1.5">
              {keywords.missing.map((k) => (
                <Badge key={k} variant="secondary" className="border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  {k}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
              <CircleCheck className="size-4" /> No obvious gap for this role.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Add one only if it is true for you, in your headline, About or Skills. Each one was checked against the text you gave: none of them appears in it.
          </p>
        </div>
        {keywords.present.length ? (
          <div className="space-y-2">
            <p className="text-sm font-medium">Already on your profile ({keywords.present.length})</p>
            <div className="flex flex-wrap gap-1.5">
              {keywords.present.map((k) => (
                <Badge key={k} variant="outline">
                  {k}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
