"use client";

import { ScanSearch, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useServerAction } from "@/hooks/use-server-action";

import { extractHookAction } from "./actions";

export function HookExtractForm({ defaultLanguage, aiConfigured }: { defaultLanguage: string; aiConfigured: boolean }) {
  const router = useRouter();
  const [postText, setPostText] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [language, setLanguage] = useState(defaultLanguage);
  const extract = useServerAction(extractHookAction, {
    success: (d) => `Saved to your swipe file: ${d.formulaRef ? `${d.formulaRef} ` : ""}${d.formulaName}.`,
    onSuccess: (d) => {
      setPostText("");
      setPostUrl("");
      router.replace(`/studio/hooks?focus=${d.id}`, { scroll: false });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ScanSearch className="size-5 text-[#0A66C2]" /> Extract a hook
        </CardTitle>
        <CardDescription>
          Paste a post that worked. You get which of the 21 hook formulas it uses (or the closest linkedin-skills family), why it works, and a blank
          template with {"{slots}"} for your own true story.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!aiConfigured ? (
          <Alert className="mb-4">
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add a Claude API key in Settings → API keys to extract hooks.</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="hook-post">The post</FieldLabel>
            <ContentTextarea id="hook-post" rows={9} value={postText} onChange={(e) => setPostText(e.target.value)} maxLength={6000} placeholder="Paste the full post text…" />
            <FieldDescription>Learn the structure, not the words: the template never carries the original&apos;s specifics.</FieldDescription>
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="hook-url">Source URL (optional)</FieldLabel>
              <Input id="hook-url" value={postUrl} onChange={(e) => setPostUrl(e.target.value)} maxLength={2000} placeholder="https://www.linkedin.com/posts/…" />
            </Field>
            <Field>
              <FieldLabel>Language of the analysis</FieldLabel>
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </Field>
          </div>
          <PendingButton
            pending={extract.pending}
            disabled={!aiConfigured || postText.trim().length < 40}
            onClick={() => extract.run({ postText, postUrl: postUrl || undefined, language: language as "EN" })}
          >
            Extract hook and template
          </PendingButton>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
