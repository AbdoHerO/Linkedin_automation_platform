"use client";

import { CirclePlay, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTimestamp, GUIDE_CHAPTERS, GUIDE_VIDEO } from "@/config/video-guide";
import { cn } from "@/lib/utils";

export function GuidePlayer({ available }: { available: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);

  const active = GUIDE_CHAPTERS.reduce((idx, ch, i) => (current >= ch.start ? i : idx), 0);

  function jump(seconds: number) {
    const v = video.current;
    if (!v) return;
    v.currentTime = seconds;
    void v.play().catch(() => {});
    v.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  if (!available) {
    return (
      <Alert>
        <TriangleAlert />
        <AlertTitle>The video file is not installed on this server yet</AlertTitle>
        <AlertDescription>
          The guide is streamed from the app&apos;s storage (storage/guide/tutorial.mp4). Copy the file there as described in
          docs/DEPLOYMENT.md, then reload this page.
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="self-start overflow-hidden py-0">
        <video
          ref={video}
          className="aspect-video w-full bg-black"
          controls
          playsInline
          preload="metadata"
          poster={GUIDE_VIDEO.poster}
          onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        >
          <source src={GUIDE_VIDEO.src} type="video/mp4" />
          <track kind="captions" srcLang="fr" label="Français" src={GUIDE_VIDEO.captionsFr} />
        </video>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Chapters</CardTitle>
          <CardDescription>Click a chapter to jump to it. Arabic subtitles are always on; French captions are in the player menu.</CardDescription>
        </CardHeader>
        <CardContent className="px-2">
          <ol className="space-y-0.5">
            {GUIDE_CHAPTERS.map((ch, i) => (
              <li key={`${ch.start}-${ch.title}`}>
                <button
                  type="button"
                  onClick={() => jump(ch.start)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent",
                    i === active && "bg-accent font-medium",
                  )}
                >
                  <span className="w-11 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{formatTimestamp(ch.start)}</span>
                  <span className="min-w-0 flex-1 truncate">{ch.title}</span>
                  <span dir="rtl" className="shrink-0 text-xs text-muted-foreground">
                    {ch.titleAr}
                  </span>
                  {i === active ? <CirclePlay className="size-3.5 shrink-0 text-primary" /> : null}
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-3 px-2 text-xs text-muted-foreground">
            The figures shown in the video are demo data. Open any page from the{" "}
            <Link href="/overview" className="underline underline-offset-2">
              sidebar
            </Link>{" "}
            to try it with your own.
          </p>
          <p className="mt-2 px-2 text-xs text-muted-foreground">
            Voice: Kokoro TTS (ff_siwis, trained on the SIWIS corpus, CC BY 4.0). Music: original. Fonts: Archivo, IBM Plex (OFL).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
