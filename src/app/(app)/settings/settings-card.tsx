import type { LucideIcon } from "lucide-react";

import { IconBadge, type Tone } from "@/components/app/kit";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** A white bento card for the Settings pages: icon badge title, at most one muted line, actions on the end. */
export function SettingsCard({
  icon,
  tone = "blue",
  title,
  hint,
  actions,
  children,
  footer,
  className,
}: {
  icon: LucideIcon;
  tone?: Tone;
  title: React.ReactNode;
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  /** Primary action row at the bottom of the card. */
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("gap-0", className)}>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <IconBadge icon={icon} tone={tone} size="sm" />
          <div className="min-w-0 flex-1 basis-40">
            <h2 className="font-heading text-[1.05rem] leading-snug font-bold tracking-tight">{title}</h2>
            {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
          </div>
          {actions ? <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
        {children}
        {footer ? <div className="flex flex-wrap items-center gap-2 pt-1">{footer}</div> : null}
      </CardContent>
    </Card>
  );
}
