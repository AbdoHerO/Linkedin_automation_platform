"use client";

import { Languages, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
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

export function TopBar({ children }: { children?: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border/60 bg-background/80 px-3 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60 md:px-5">
      <SidebarTrigger className="-ms-1" />
      <Separator orientation="vertical" className="me-1 h-4" />
      <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>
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
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle dark mode"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          >
            <Sun className="dark:hidden" />
            <Moon className="hidden dark:block" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Toggle light / dark mode</TooltipContent>
      </Tooltip>
    </header>
  );
}
