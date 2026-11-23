import type { LucideIcon } from "lucide-react";

import { IconBadge } from "@/components/app/kit";

/** The white rounded form card of the sign-in, setup and invitation pages. */
export function AuthCard({ icon, title, description, children }: { icon: LucideIcon; title: string; description?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-[1.75rem] bg-card p-6 shadow-card ring-1 ring-black/[0.035] sm:p-8 dark:ring-white/[0.07]">
      <div className="mb-6 space-y-3">
        <IconBadge icon={icon} tone="blue" size="lg" />
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-extrabold tracking-tight md:text-[1.75rem]">{title}</h1>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
      </div>
      {children}
    </div>
  );
}
