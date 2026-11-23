"use client";

import { FileUp, Inbox, ListPlus, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { MAX_CONVERSATIONS_PER_IMPORT, parseConversations } from "@/lib/engagement/formats";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useServerAction } from "@/hooks/use-server-action";

import { triageInboxAction } from "./actions";

const MAX_FILE_BYTES = 300_000;

const PASTE_PLACEHOLDER = `=== Sarah Chen — VP Sales at Acme
[2026-11-17 09:12] Sarah Chen: Saw your post on proposals. We lose a week on every one. How do you handle pricing?
[2026-11-17 10:02] Me: …
=== Alex Martin
[2026-11-17 11:00] Alex Martin: Quick question! I noticed you're in SaaS. Do you have 15 min? calendly.com/alex/intro`;

interface MessageRow {
  fromMe: boolean;
  text: string;
  at: string;
}

export function InboxImportForm({ defaultLanguage, ownerName, aiConfigured }: { defaultLanguage: string; ownerName: string; aiConfigured: boolean }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"paste" | "form">("paste");
  const [language, setLanguage] = useState(defaultLanguage);
  const [pasted, setPasted] = useState("");
  const [source, setSource] = useState<"MANUAL_PASTE" | "TXT_UPLOAD">("MANUAL_PASTE");
  const [fileName, setFileName] = useState<string | null>(null);
  const [participantName, setParticipantName] = useState("");
  const [participantRole, setParticipantRole] = useState("");
  const [messages, setMessages] = useState<MessageRow[]>([{ fromMe: false, text: "", at: "" }]);
  const preview = useMemo(() => parseConversations(pasted, ownerName), [pasted, ownerName]);

  const triage = useServerAction(triageInboxAction, {
    success: (d) => (d.triageError ? null : `${d.triaged} conversation(s) sorted.`),
    onSuccess: (d) => {
      if (d.triageError) toast.warning(`Conversations saved, but sorting failed: ${d.triageError} Retry from the import below.`);
      setPasted("");
      setFileName(null);
      setSource("MANUAL_PASTE");
      setMessages([{ fromMe: false, text: "", at: "" }]);
      router.replace(`/engagement/messages?batch=${d.batchId}`, { scroll: false });
    },
  });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.error("That file is larger than 300 KB. Split it into smaller imports.");
      return;
    }
    if (!/\.txt$/i.test(file.name) && file.type && file.type !== "text/plain") {
      toast.error("Upload a plain .txt file.");
      return;
    }
    const text = await file.text();
    setPasted(text);
    setSource("TXT_UPLOAD");
    setFileName(file.name);
    setMode("paste");
    if (fileRef.current) fileRef.current.value = "";
  };

  const updateMessage = (i: number, patch: Partial<MessageRow>) => setMessages((prev) => prev.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const formReady = participantName.trim() && messages.some((m) => m.text.trim());

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Inbox className="size-5 text-[#0A66C2]" /> Sort your messages
        </CardTitle>
        <CardDescription>
          Paste a few LinkedIn conversations. They are sorted into OPPORTUNITY, RECRUITER, PEER, ASK and SPAM, with a reply in your voice only where one is
          worth sending. You send every reply yourself.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!aiConfigured ? (
          <Alert className="mb-4">
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add ANTHROPIC_API_KEY to .env.local to triage conversations.</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup type="single" variant="outline" value={mode} onValueChange={(v) => v && setMode(v as "paste" | "form")}>
              <ToggleGroupItem value="paste" className="px-3">
                Paste or upload
              </ToggleGroupItem>
              <ToggleGroupItem value="form" className="px-3">
                <ListPlus /> Message by message
              </ToggleGroupItem>
            </ToggleGroup>
            <input ref={fileRef} type="file" accept=".txt,text/plain" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              <FileUp /> Upload .txt
            </Button>
            {fileName ? <span className="text-xs text-muted-foreground">Loaded {fileName}</span> : null}
          </div>

          {mode === "paste" ? (
            <Field>
              <FieldLabel htmlFor="inbox-paste">Conversations</FieldLabel>
              <ContentTextarea
                id="inbox-paste"
                rows={12}
                value={pasted}
                onChange={(e) => {
                  setPasted(e.target.value);
                  if (!e.target.value) setSource("MANUAL_PASTE");
                }}
                placeholder={PASTE_PLACEHOLDER}
                maxLength={400_000}
              />
              <FieldDescription>
                Start each conversation with a line <code>=== Name — Role</code> (one conversation needs no header). Messages are <code>Name: text</code>{" "}
                lines; your own are <code>Me: …</code>. Optional timestamps like <code>[2026-11-17 09:12]</code> help spot automated sequences.
              </FieldDescription>
              {pasted.trim() ? (
                <div className="space-y-1 text-xs">
                  <p className="font-medium">
                    {preview.conversations.length} conversation{preview.conversations.length === 1 ? "" : "s"} detected
                    {preview.conversations.length > MAX_CONVERSATIONS_PER_IMPORT ? ` — the limit is ${MAX_CONVERSATIONS_PER_IMPORT} per import` : ""}:{" "}
                    <span className="font-normal text-muted-foreground">
                      {preview.conversations
                        .slice(0, 8)
                        .map((c) => `${c.participantName} (${c.messages.length})`)
                        .join(", ")}
                      {preview.conversations.length > 8 ? "…" : ""}
                    </span>
                  </p>
                  {preview.warnings.map((w, i) => (
                    <p key={i} className="text-amber-700 dark:text-amber-400">
                      {w}
                    </p>
                  ))}
                </div>
              ) : null}
            </Field>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input value={participantName} onChange={(e) => setParticipantName(e.target.value)} placeholder="Their name" maxLength={120} aria-label="Participant name" />
                <Input value={participantRole} onChange={(e) => setParticipantRole(e.target.value)} placeholder="Their role (optional)" maxLength={200} aria-label="Participant role" />
              </div>
              {messages.map((m, i) => (
                <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[140px_180px_1fr_auto]">
                  <Select value={m.fromMe ? "me" : "them"} onValueChange={(v) => updateMessage(i, { fromMe: v === "me" })}>
                    <SelectTrigger className="w-full" aria-label={`Message ${i + 1} sender`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="them">{participantName.trim() || "Them"}</SelectItem>
                      <SelectItem value="me">Me</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input value={m.at} onChange={(e) => updateMessage(i, { at: e.target.value })} placeholder="2026-11-17 09:12" maxLength={40} aria-label={`Message ${i + 1} time`} />
                  <ContentTextarea rows={2} value={m.text} onChange={(e) => updateMessage(i, { text: e.target.value })} placeholder="Message" maxLength={4000} aria-label={`Message ${i + 1} text`} />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove message ${i + 1}`}
                    onClick={() => setMessages((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : [{ fromMe: false, text: "", at: "" }]))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" disabled={messages.length >= 80} onClick={() => setMessages((prev) => [...prev, { fromMe: !prev[prev.length - 1]?.fromMe, text: "", at: "" }])}>
                <Plus /> Add message
              </Button>
            </div>
          )}

          <Field className="sm:max-w-xs">
            <FieldLabel>Language for summaries and replies</FieldLabel>
            <LanguageSelect value={language} onValueChange={setLanguage} />
          </Field>

          <PendingButton
            pending={triage.pending}
            disabled={
              !aiConfigured ||
              (mode === "paste" ? !preview.conversations.length || preview.conversations.length > MAX_CONVERSATIONS_PER_IMPORT : !formReady)
            }
            onClick={() =>
              triage.run(
                mode === "paste"
                  ? { mode, source, pasted, language: language as "EN" }
                  : {
                      mode,
                      form: {
                        participantName,
                        participantRole: participantRole || undefined,
                        messages: messages.filter((m) => m.text.trim()).map((m) => ({ fromMe: m.fromMe, text: m.text, at: m.at || undefined })),
                      },
                      language: language as "EN",
                    },
              )
            }
          >
            Sort {mode === "paste" && preview.conversations.length ? preview.conversations.length : ""} conversation
            {mode === "paste" && preview.conversations.length === 1 ? "" : "s"}
          </PendingButton>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
