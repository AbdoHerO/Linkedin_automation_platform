"use client";

import { Newspaper } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useServerAction } from "@/hooks/use-server-action";

import { generateWeeklyNewsNowAction, updateWeeklyNewsAction } from "./actions";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SOURCES = [
  { id: "HACKER_NEWS", label: "Hacker News", hint: "news.ycombinator.com, most discussed stories" },
  { id: "DEV_TO", label: "DEV Community", hint: "dev.to (Forem API), top articles for your tags" },
  { id: "THE_HACKER_NEWS", label: "The Hacker News", hint: "thehackernews.com, security news" },
] as const;
type SourceId = (typeof SOURCES)[number]["id"];

export interface WeeklyNewsView {
  enabled: boolean;
  day: number;
  time: string;
  sources: string[];
  tags: string[];
  timezone: string;
  lastRunAt: string | null;
  autoPublish: boolean;
}

/** Weekly tech news: day, time, sources and topic tags, plus "write it now" for a draft. */
export function WeeklyNewsButton({ settings }: { settings: WeeklyNewsView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [day, setDay] = useState(String(settings.day));
  const [time, setTime] = useState(settings.time);
  const [sources, setSources] = useState<string[]>(settings.sources);
  const [tags, setTags] = useState(settings.tags.join(", "));
  const save = useServerAction(updateWeeklyNewsAction, { onSuccess: () => setOpen(false) });
  const now = useServerAction(generateWeeklyNewsNowAction, {
    success: (r) => `Draft ready: ${r.stories} stories.${r.issues.length ? ` Check: ${r.issues.join("; ")}.` : ""}`,
    onSuccess: (r) => {
      setOpen(false);
      router.push(`/content?filter=review#post-${r.postId}`);
    },
  });
  const toggle = (id: SourceId, on: boolean) => setSources(on ? [...new Set([...sources, id])] : sources.filter((s) => s !== id));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Newspaper /> Weekly tech news{settings.enabled ? `: ${DAYS[settings.day]!.slice(0, 3)} ${settings.time}` : ": off"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Weekly tech news</DialogTitle>
          <DialogDescription>
            Once a week the app reads the week&apos;s top stories, picks the 3 to 5 that matter for your topics, and writes one post with the source links and an image card.
            {settings.autoPublish ? " Auto Publish is on: when the post passes its rules it is published at your time." : " Auto Publish is off: the post waits for your review."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <Switch id="weekly-news" checked={enabled} onCheckedChange={setEnabled} />
            <Label htmlFor="weekly-news">Write a news post every week</Label>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Day</Label>
              <Select value={day} onValueChange={setDay}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAYS.map((d, i) => (
                    <SelectItem key={d} value={String(i)}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="weekly-time">Time ({settings.timezone})</Label>
              <Input id="weekly-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Sources</Label>
            <div className="space-y-2">
              {SOURCES.map((s) => (
                <label key={s.id} className="flex items-start gap-2.5 text-sm">
                  <Checkbox className="mt-0.5" checked={sources.includes(s.id)} onCheckedChange={(v) => toggle(s.id, v === true)} />
                  <span>
                    <span className="font-medium">{s.label}</span>
                    <span className="block text-xs text-muted-foreground">{s.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="weekly-tags">Topics (DEV tags, comma separated)</Label>
            <Input id="weekly-tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="java, springboot, angular, postgres, devops, ai, security" />
            <p className="text-xs text-muted-foreground">They also tell the AI which Hacker News stories matter to your audience.</p>
          </div>
          {settings.lastRunAt ? <p className="text-xs text-muted-foreground">Last automatic run: {new Date(settings.lastRunAt).toLocaleString()}</p> : null}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" disabled={now.pending || save.pending} onClick={() => now.run()}>
            {now.pending ? "Reading the news…" : "Write this week's post now"}
          </Button>
          <Button
            disabled={save.pending || now.pending}
            onClick={() =>
              save.run({
                enabled,
                day: Number(day),
                time,
                sources: sources as SourceId[],
                tags: tags.split(/[,\n]/).map((t) => t.trim()).filter(Boolean),
              })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
