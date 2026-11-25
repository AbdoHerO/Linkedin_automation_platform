"use client";

import { CalendarCog } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";
import type { ContentSettings } from "@/services/content";

import { setAutoPublishAction, updateDailySettingsAction } from "./actions";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The one global switch. Turning it ON asks for a confirmation that states the rules. */
export function AutoPublishSwitch({ settings, canPublish }: { settings: ContentSettings; canPublish: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const toggle = useServerAction(setAutoPublishAction, {
    success: (r) => (r.cancelled ? `Auto Publish is off. ${r.cancelled} automatic schedule(s) cancelled — those posts stay approved.` : null),
  });
  const on = settings.autoPublish;
  return (
    <div className="flex items-center gap-3 rounded-lg border px-3 py-2">
      <Switch
        id="auto-publish"
        checked={on}
        disabled={toggle.pending || (!on && !canPublish)}
        onCheckedChange={(next) => (next ? setConfirm(true) : toggle.run({ on: false }))}
      />
      <div className="leading-tight">
        <Label htmlFor="auto-publish" className="font-medium">
          Auto Publish: {on ? "ON" : "OFF"}
        </Label>
        <p className="text-xs text-muted-foreground">
          {on
            ? `Daily and weekly news posts with quality ≥ ${settings.autoPublishMinQuality} and human score ≥ ${settings.autoPublishMinHuman} are published at their time.`
            : canPublish
              ? "Every post waits for your approval."
              : "Connect LinkedIn (Settings) to use it."}
        </p>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Turn Auto Publish on?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>Your daily posts and your weekly tech news post will be approved and scheduled at their time automatically when they pass all of these rules:</p>
                <ul className="list-disc ps-5">
                  <li>quality score of at least {settings.autoPublishMinQuality}/100</li>
                  <li>human score of at least {settings.autoPublishMinHuman}</li>
                  <li>no missing facts ({"{{…}}"}) in the text</li>
                  <li>LinkedIn connected and allowed to publish</li>
                </ul>
                <p>Posts that don&apos;t pass wait in &quot;Needs review&quot;. Posts you generate yourself always wait for you. Turn it off any time: automatic schedules are then cancelled.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => toggle.run({ on: true })}>Turn on</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Daily posts: days, time, topics, image style and the Auto Publish thresholds — in one small dialog. */
export function DailySettingsButton({ settings, aiImages }: { settings: ContentSettings; aiImages: boolean }) {
  const [open, setOpen] = useState(false);
  const [daily, setDaily] = useState(settings.dailyGeneration);
  const [days, setDays] = useState<number[]>(settings.postingDays);
  const [time, setTime] = useState(settings.postingTime);
  const [topics, setTopics] = useState(settings.contentTopics.join("\n"));
  const [imageMode, setImageMode] = useState(settings.imageMode);
  const [minQuality, setMinQuality] = useState(String(settings.autoPublishMinQuality));
  const [minHuman, setMinHuman] = useState(String(settings.autoPublishMinHuman));
  const save = useServerAction(updateDailySettingsAction, { onSuccess: () => setOpen(false) });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CalendarCog /> Daily posts{settings.dailyGeneration ? `: ${settings.postingDays.length}/week` : ": off"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Daily posts</DialogTitle>
          <DialogDescription>On each posting day the AI writes one post (and its image) about two hours before your posting time.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <Switch id="daily" checked={daily} onCheckedChange={setDaily} />
            <Label htmlFor="daily">Generate a post on each posting day</Label>
          </div>
          <div className="space-y-2">
            <Label>Posting days</Label>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d, i) => {
                const on = days.includes(i);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i].sort())}
                    className={cn("rounded-md border px-3 py-1.5 text-sm", on ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
                  >
                    {d}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">3 to 4 posts a week works well. Tuesday to Thursday mornings are a good default.</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="time">Posting time ({settings.timezone})</Label>
              <Input id="time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Image</Label>
              <Select value={imageMode} onValueChange={setImageMode}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">AI picks the style</SelectItem>
                  <SelectItem value="template">Template</SelectItem>
                  <SelectItem value="ai" disabled={!aiImages}>
                    AI illustration{aiImages ? "" : " (needs OpenAI key)"}
                  </SelectItem>
                  <SelectItem value="none">No image</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="topics">Topics (one per line)</Label>
            <Textarea id="topics" rows={4} value={topics} onChange={(e) => setTopics(e.target.value)} placeholder={"What you learned this year in your job\nA mistake that taught you something\nYour view on a trend in your industry"} />
            <p className="text-xs text-muted-foreground">Used when your plan and idea bank are empty. Real facts come from Profile → My career facts.</p>
          </div>
          <div className="space-y-2 rounded-lg border p-3">
            <p className="text-sm font-medium">Auto Publish rules</p>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label htmlFor="minq" className="text-xs">Minimum quality (0-100)</Label>
                <Input id="minq" type="number" min={0} max={100} value={minQuality} onChange={(e) => setMinQuality(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="minh" className="text-xs">Minimum human score (0-100)</Label>
                <Input id="minh" type="number" min={0} max={100} value={minHuman} onChange={(e) => setMinHuman(e.target.value)} />
              </div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button
            disabled={save.pending}
            onClick={() =>
              save.run({
                dailyGeneration: daily,
                postingDays: days,
                postingTime: time,
                contentTopics: topics.split("\n").map((t) => t.trim()).filter(Boolean),
                imageMode: imageMode as "auto" | "template" | "ai" | "none",
                autoPublishMinQuality: Number(minQuality) || 0,
                autoPublishMinHuman: Number(minHuman) || 0,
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
