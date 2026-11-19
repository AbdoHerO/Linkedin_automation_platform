"use client";

import { ThemeProvider } from "next-themes";
import { useSyncExternalStore } from "react";

import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

type Dir = "ltr" | "rtl";

function subscribeToDirection(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
  return () => observer.disconnect();
}

const readDirection = (): Dir => (document.documentElement.dir === "rtl" ? "rtl" : "ltr");
const serverDirection = (): Dir => "ltr";

export function Providers({ children }: { children: React.ReactNode }) {
  // The <html dir> attribute is the source of truth (set before paint by the root layout script).
  const dir = useSyncExternalStore(subscribeToDirection, readDirection, serverDirection);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <DirectionProvider dir={dir}>
        <TooltipProvider delayDuration={200}>
          {children}
          <Toaster richColors closeButton position={dir === "rtl" ? "bottom-left" : "bottom-right"} />
        </TooltipProvider>
      </DirectionProvider>
    </ThemeProvider>
  );
}
