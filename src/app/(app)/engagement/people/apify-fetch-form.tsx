"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";

import { fetchViaApifyAction } from "./monitor-actions";

const COST_PER_RESULT = 0.005;

export function ApifyFetchForm({ ownerName }: { ownerName: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<"ENGAGERS" | "COMMENT_THREAD">("ENGAGERS");
  const [postUrl, setPostUrl] = useState("");
  const [maxItems, setMaxItems] = useState("50");
  const [mine, setMine] = useState(false);
  const fetchNow = useServerAction(fetchViaApifyAction, { onSuccess: (d) => router.push(`/engagement/${d.id}`) });
  const limit = Math.min(Math.max(Number(maxItems) || 0, 0), kind === "ENGAGERS" ? 200 : 100);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void fetchNow.run({ kind, postUrl, ownPostConfirmed: mine, maxItems: limit, ownerName });
      }}
    >
      <ToggleGroup type="single" variant="outline" value={kind} onValueChange={(v) => v && setKind(v as typeof kind)} aria-label="What to fetch">
        <ToggleGroupItem value="ENGAGERS">Likers & commenters</ToggleGroupItem>
        <ToggleGroupItem value="COMMENT_THREAD">Comment thread</ToggleGroupItem>
      </ToggleGroup>
      <FieldGroup className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <Field>
          <FieldLabel htmlFor="apify-url">Your post URL</FieldLabel>
          <Input id="apify-url" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://www.linkedin.com/posts/…" inputMode="url" required />
        </Field>
        <Field>
          <FieldLabel htmlFor="apify-max">Max results</FieldLabel>
          <Input id="apify-max" type="number" min={1} max={kind === "ENGAGERS" ? 200 : 100} value={maxItems} onChange={(e) => setMaxItems(e.target.value)} />
        </Field>
      </FieldGroup>
      <FieldDescription>
        Estimated cost: up to ${(limit * COST_PER_RESULT).toFixed(2)} at $5 per 1,000 results{kind === "ENGAGERS" ? " (split between likers and commenters, two runs)" : ""}.
        Results are labelled as third-party data, not official LinkedIn API.
      </FieldDescription>
      <div className="flex items-start gap-2">
        <Checkbox id="apify-mine" checked={mine} onCheckedChange={(v) => setMine(v === true)} />
        <Label htmlFor="apify-mine" className="leading-snug font-normal">
          This is my own post. I won&apos;t use this to build outreach lists from someone else&apos;s audience.
        </Label>
      </div>
      <PendingButton type="submit" pending={fetchNow.pending} disabled={!mine || !postUrl.trim() || limit < 1}>
        Fetch via Apify
      </PendingButton>
    </form>
  );
}
