"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PendingButton } from "@/components/app/form-controls";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";

import { createEngagementImportAction } from "./monitor-actions";

const ENGAGER_PLACEHOLDER = `One person per line: Name — Headline
Jane Doe — Head of Growth at Acme SaaS
commenter: Omar Benali - Founder at Souk Tech
Sara Lee | VP Sales at Northwind https://www.linkedin.com/in/sara-lee`;

const THREAD_PLACEHOLDER = `Blocks separated by a blank line. First line: Name — Headline, then the comment.
Jane Doe — Head of Growth at Acme
How long did the migration take you?

> Your Name — Founder
> About two weeks. The hard part was the data.`;

export function EngagementImportForm({ ownerName }: { ownerName: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<"ENGAGERS" | "COMMENT_THREAD">("ENGAGERS");
  const [postUrl, setPostUrl] = useState("");
  const [postText, setPostText] = useState("");
  const [rawText, setRawText] = useState("");
  const [defaultType, setDefaultType] = useState<"liker" | "commenter" | "reposter" | "unknown">("liker");
  const [owner, setOwner] = useState(ownerName);
  const save = useServerAction(createEngagementImportAction, { onSuccess: (d) => router.push(`/engagement/${d.id}`) });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save.run({ kind, postUrl, postText, rawText, ownerName: owner, defaultType });
      }}
    >
      <ToggleGroup
        type="single"
        variant="outline"
        value={kind}
        onValueChange={(v) => v && setKind(v as typeof kind)}
        aria-label="What are you pasting?"
      >
        <ToggleGroupItem value="ENGAGERS">Likers & commenters list</ToggleGroupItem>
        <ToggleGroupItem value="COMMENT_THREAD">Comment thread</ToggleGroupItem>
      </ToggleGroup>
      <FieldGroup className="grid gap-4 md:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="eng-url">Your post URL (optional)</FieldLabel>
          <Input id="eng-url" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://www.linkedin.com/posts/…" inputMode="url" />
          <FieldDescription>Stored for reference only. Nothing is fetched from LinkedIn.</FieldDescription>
        </Field>
        {kind === "ENGAGERS" ? (
          <Field>
            <FieldLabel htmlFor="eng-type">Lines without a prefix are</FieldLabel>
            <Select value={defaultType} onValueChange={(v) => setDefaultType(v as typeof defaultType)}>
              <SelectTrigger id="eng-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="liker">Likers / reactions</SelectItem>
                <SelectItem value="commenter">Commenters</SelectItem>
                <SelectItem value="reposter">Reposters</SelectItem>
                <SelectItem value="unknown">Mixed / unknown</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        ) : (
          <Field>
            <FieldLabel htmlFor="eng-owner">Your name as shown on LinkedIn</FieldLabel>
            <Input id="eng-owner" value={owner} onChange={(e) => setOwner(e.target.value)} maxLength={120} dir="auto" />
            <FieldDescription>Used to recognise your own replies in the thread.</FieldDescription>
          </Field>
        )}
        <Field className="md:col-span-2">
          <FieldLabel htmlFor="eng-post">Your post text (optional, improves the analysis)</FieldLabel>
          <Textarea id="eng-post" value={postText} onChange={(e) => setPostText(e.target.value)} rows={3} maxLength={10_000} dir="auto" className="content-text" />
        </Field>
        <Field className="md:col-span-2">
          <FieldLabel htmlFor="eng-raw">{kind === "ENGAGERS" ? "Paste the people who engaged" : "Paste the comment thread"}</FieldLabel>
          <Textarea
            id="eng-raw"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={10}
            maxLength={100_000}
            dir="auto"
            className="content-text font-mono text-xs"
            placeholder={kind === "ENGAGERS" ? ENGAGER_PLACEHOLDER : THREAD_PLACEHOLDER}
          />
          <FieldDescription>
            Only paste engagement from your own posts. LinkedIn UI noise (&quot;View profile&quot;, &quot;• 2nd&quot;, &quot;Like&quot;, &quot;Reply&quot;) is ignored.
          </FieldDescription>
        </Field>
      </FieldGroup>
      <PendingButton type="submit" pending={save.pending} disabled={!rawText.trim()}>
        Save and review
      </PendingButton>
    </form>
  );
}
