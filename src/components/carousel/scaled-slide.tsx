"use client";

import { useEffect, useRef, useState } from "react";

import { SLIDE_HEIGHT, SLIDE_WIDTH } from "@/lib/carousel/themes";
import { cn } from "@/lib/utils";

import { SlideCanvas, type SlideCanvasProps } from "./slide-canvas";

/** Renders a full-size slide scaled down to the width of its container (live preview). */
export function ScaledSlide({ className, ...props }: SlideCanvasProps & { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width ?? 0;
      setWidth((prev) => (Math.abs(prev - next) > 0.5 ? next : prev));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = width ? width / SLIDE_WIDTH : 0;
  return (
    <div
      ref={ref}
      dir="ltr"
      className={cn("relative w-full overflow-hidden rounded-md border bg-muted/40 shadow-sm", className)}
      style={{ aspectRatio: `${SLIDE_WIDTH} / ${SLIDE_HEIGHT}` }}
    >
      {scale ? (
        <div style={{ position: "absolute", top: 0, left: 0, width: SLIDE_WIDTH, height: SLIDE_HEIGHT, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          <SlideCanvas {...props} />
        </div>
      ) : null}
    </div>
  );
}
