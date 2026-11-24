"use client";

import { Download, ImagePlus, LoaderCircle, Trash2, UserRound } from "lucide-react";
import { useRef, useState } from "react";

import { IconBadge } from "@/components/app/kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useServerAction } from "@/hooks/use-server-action";

import { removeCvPhotoAction, uploadCvPhotoAction } from "../actions";

/**
 * "PDF CV": the master CV and every tailored CV download as a PDF in a simple, standard layout
 * (name, contact line, experience, education, skills, languages), with an optional photo at the top right.
 */
export function CvPdfCard({ hasPhoto }: { hasPhoto: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [version, setVersion] = useState(0);
  const upload = useServerAction(uploadCvPhotoAction, { onSuccess: () => setVersion((v) => v + 1) });
  const remove = useServerAction(removeCvPhotoAction, { onSuccess: () => setVersion((v) => v + 1) });
  const busy = upload.pending || remove.pending;

  return (
    <Card className="gap-0">
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3">
          <IconBadge icon={Download} tone="blue" size="sm" />
          <div className="min-w-0">
            <h2 className="font-heading text-[1.05rem] leading-snug font-bold tracking-tight">PDF CV</h2>
            <p className="text-sm text-muted-foreground">A clean, standard layout. Each job&apos;s tailored CV downloads the same way.</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex h-[88px] w-[66px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted ring-1 ring-black/5 dark:ring-white/10">
            {hasPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element -- private, owner-only image stream
              <img src={`/api/cv/photo?v=${version}`} alt="Photo printed on your PDF CV" className="size-full object-cover" />
            ) : (
              <UserRound className="size-7 text-muted-foreground" aria-hidden />
            )}
          </div>
          <div className="min-w-0 space-y-2">
            <p className="text-xs text-muted-foreground">{hasPhoto ? "This photo is printed at the top right." : "Optional photo, printed at the top right. JPEG or PNG, up to 2 MB."}</p>
            <div className="flex flex-wrap gap-2">
              <input
                ref={input}
                type="file"
                accept="image/jpeg,image/png"
                className="sr-only"
                aria-label="Photo for the PDF CV"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  const form = new FormData();
                  form.set("photo", file);
                  void upload.run(form);
                }}
              />
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
                {upload.pending ? <LoaderCircle className="animate-spin" /> : <ImagePlus />} {hasPhoto ? "Replace photo" : "Add a photo"}
              </Button>
              {hasPhoto ? (
                <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => void remove.run()}>
                  <Trash2 /> Remove
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <Button asChild className="w-full">
          <a href="/api/cv/pdf" download>
            <Download /> Download my CV (PDF)
          </a>
        </Button>
      </CardContent>
    </Card>
  );
}
