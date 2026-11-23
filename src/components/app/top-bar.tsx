"use client";

import { Languages, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function toggleDirection() {
  const next = document.documentElement.dir === "rtl" ? "ltr" : "rtl";
  document.documentElement.dir = next;
  document.documentElement.lang = next === "rtl" ? "ar" : "en";
  try {
    localStorage.setItem("ui-dir", next);
  } catch {
    // storage unavailable (private mode) — direction still applies for this session
  }
}

/** Light top strip: sidebar toggle on the left; notifications, interface direction and theme on the right. */
export function TopBar({ children }: { children?: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 bg-background/70 px-4 backdrop-blur-md md:bg-transparent md:px-8 md:backdrop-blur-none lg:px-10">
      <SidebarTrigger className="-ms-1 size-10 rounded-xl text-muted-foreground hover:bg-card hover:text-foreground" />
      <div className="ms-auto flex items-center gap-1 rounded-2xl bg-card/80 p-1 shadow-card ring-1 ring-black/[0.035] dark:ring-white/[0.07]">
        {children}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Toggle right-to-left interface" onClick={toggleDirection}>
              <Languages />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Toggle LTR / RTL interface</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Toggle dark mode" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
              <Sun className="dark:hidden" />
              <Moon className="hidden dark:block" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Toggle light / dark mode</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
