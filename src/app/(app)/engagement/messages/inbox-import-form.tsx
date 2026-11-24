"use client";

import { FileUp, Inbox, ListPlus, Plus, Sparkles, Trash2, TriangleAlert, UserRound, BriefcaseBusiness } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { PendingButton } from "@/components/app/form-controls";
import { HeroCard } from "@/components/app/kit";
import { HeroHeading, Note } from "@/components/engagement/bento";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { HeroLanguageSelect, HeroTextarea, PillInput, Segmented } from "@/components/engagement/hero-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { MAX_CONVERSATIONS_PER_IMPORT, parseConversations } from "@/lib/engagement/formats";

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

/** The Messages hero: paste (or upload) conversations and get them sorted, with a reply only where one is worth sending. */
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
    <HeroCard>
      <div className="space-y-4">
        <HeroHeading
          icon={Inbox}
          title="Sort your messages"
          subtitle="Paste a few conversations: who deserves a reply first, with a reply in your voice."
          actions={
            <Segmented
              label="How to add conversations"
              value={mode}
              onValueChange={setMode}
              items={[
                { value: "paste", label: "Paste or upload" },
                { value: "form", label: "Message by message", icon: ListPlus },
              ]}
            />
          }
        />
        {!aiConfigured ? (
          <Note tone="amber" icon={TriangleAlert}>
            <strong>Claude is not set up yet.</strong> Add a Claude API key in Settings → API keys to triage conversations.
          </Note>
        ) : null}

        {mode === "paste" ? (
          <div className="space-y-2">
            <HeroTextarea
              id="inbox-paste"
              rows={7}
              value={pasted}
              onChange={(e) => {
                setPasted(e.target.value);
                if (!e.target.value) setSource("MANUAL_PASTE");
              }}
              placeholder={PASTE_PLACEHOLDER}
              aria-label="Conversations"
              maxLength={400_000}
            />
            <p className="text-xs text-muted-foreground">
              Start each conversation with <code>=== Name — Role</code>; messages are <code>Name: text</code> lines, yours are <code>Me: …</code>. Timestamps like{" "}
              <code>[2026-11-17 09:12]</code> help spot automated sequences.
            </p>
            {pasted.trim() ? (
              <div className="space-y-1 text-xs">
                <p className="font-semibold">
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
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <PillInput icon={UserRound} value={participantName} onChange={(e) => setParticipantName(e.target.value)} placeholder="Their name" maxLength={120} aria-label="Participant name" dir="auto" className="w-full sm:w-56" />
              <PillInput
                icon={BriefcaseBusiness}
                value={participantRole}
                onChange={(e) => setParticipantRole(e.target.value)}
                placeholder="Their role (optional)"
                maxLength={200}
                aria-label="Participant role"
                dir="auto"
                className="w-full sm:w-64"
              />
            </div>
            {messages.map((m, i) => (
              <div key={i} className="grid grid-cols-1 gap-2 rounded-2xl bg-card/80 p-3 shadow-xs ring-1 ring-white/70 sm:grid-cols-[140px_170px_1fr_auto] dark:bg-white/5 dark:ring-white/10">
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
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              disabled={messages.length >= 80}
              onClick={() => setMessages((prev) => [...prev, { fromMe: !prev[prev.length - 1]?.fromMe, text: "", at: "" }])}
            >
              <Plus /> Add message
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".txt,text/plain" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          <Button type="button" variant="outline" className="h-10 rounded-full border-white/80 bg-card/90 dark:border-white/10" onClick={() => fileRef.current?.click()}>
            <FileUp /> Upload .txt
          </Button>
          {fileName ? <span className="text-xs text-muted-foreground">Loaded {fileName}</span> : null}
          <HeroLanguageSelect value={language} onValueChange={setLanguage} className="w-40" />
          <PendingButton
            size="lg"
            className="ms-auto"
            pending={triage.pending}
            disabled={!aiConfigured || (mode === "paste" ? !preview.conversations.length || preview.conversations.length > MAX_CONVERSATIONS_PER_IMPORT : !formReady)}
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
            {triage.pending ? null : <Sparkles data-icon="inline-end" />}
          </PendingButton>
        </div>
      </div>
    </HeroCard>
  );
}
