"use client";

import { ThemeProvider } from "next-themes";
import { useEffect, useState } from "react";

import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

type Dir = "ltr" | "rtl";

export function Providers({ children }: { children: React.ReactNode }) {
  const [dir, setDir] = useState<Dir>("ltr");

  useEffect(() => {
    const current = document.documentElement.dir === "rtl" ? "rtl" : "ltr";
    setDir(current);
    const observer = new MutationObserver(() => {
      setDir(document.documentElement.dir === "rtl" ? "rtl" : "ltr");
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["dir"] });
    return () => observer.disconnect();
  }, []);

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
