"use client";

import { Send, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { LanguageSelect, PendingButton } from "@/components/app/form-controls";
import { ContentTextarea } from "@/components/engagement/content-textarea";
import { DM_PURPOSES, reasonWarning } from "@/lib/engagement/formats";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";

import { draftDmAction } from "./actions";

const NO_LEAD = "none";

/**
 * "Write connection note" (li-dm): the invite note, a first message and two follow-ups for one person.
 * Opened from People with `initialLeadId`, the form starts with that person filled in.
 */
export function DmForm({
  leads,
  defaultLanguage,
  aiConfigured,
  initialLeadId = null,
}: {
  leads: Array<{ id: string; fullName: string; jobTitle: string | null; company: string | null }>;
  defaultLanguage: string;
  aiConfigured: boolean;
  initialLeadId?: string | null;
}) {
  const router = useRouter();
  const initial = leads.find((l) => l.id === initialLeadId) ?? null;
  const [leadId, setLeadId] = useState(initial?.id ?? NO_LEAD);
  const [name, setName] = useState(initial?.fullName ?? "");
  const [role, setRole] = useState(initial?.jobTitle ?? "");
  const [company, setCompany] = useState(initial?.company ?? "");
  const [reason, setReason] = useState("");
  const [goal, setGoal] = useState("");
  const [purpose, setPurpose] = useState("networking");
  const [language, setLanguage] = useState(defaultLanguage);
  const warning = reasonWarning(reason);

  const draft = useServerAction(draftDmAction, {
    success: (d) => `Connection note ready (${d.inviteChars}/200 characters), with a first message and two follow-ups. Copy it and send it on LinkedIn yourself.`,
    onSuccess: (d) => {
      if (d.reasonWarning) toast.warning("Drafted with a {{specific reason}} placeholder: no reason was invented.");
      setReason("");
      setGoal("");
      router.replace(`/engagement/messages?tab=dm&focus=${d.id}`, { scroll: false });
    },
  });

  const pickLead = (id: string) => {
    setLeadId(id);
    const lead = leads.find((l) => l.id === id);
    if (lead) {
      setName(lead.fullName);
      setRole(lead.jobTitle ?? "");
      setCompany(lead.company ?? "");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Send className="size-5 text-[#0A66C2]" /> Write a connection note
        </CardTitle>
        <CardDescription>
          The invite note (200 characters max), a first message and two follow-ups (+4 and +10 days), in your voice and never a pitch. LinkedIn does not let
          apps send invitations or messages: you send each one yourself.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!aiConfigured ? (
          <Alert className="mb-4">
            <TriangleAlert />
            <AlertTitle>Claude is not configured</AlertTitle>
            <AlertDescription>Add ANTHROPIC_API_KEY to .env.local to draft messages.</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          {leads.length ? (
            <Field>
              <FieldLabel>From People (optional)</FieldLabel>
              <Select value={leadId} onValueChange={pickLead}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_LEAD}>Not linked to anyone in People</SelectItem>
                  {leads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.fullName}
                      {l.company ? ` · ${l.company}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="dm-name">Name</FieldLabel>
              <Input id="dm-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Sarah Chen" />
            </Field>
            <Field>
              <FieldLabel htmlFor="dm-role">Role</FieldLabel>
              <Input id="dm-role" value={role} onChange={(e) => setRole(e.target.value)} maxLength={200} placeholder="Engineering Manager" />
            </Field>
            <Field>
              <FieldLabel htmlFor="dm-company">Company</FieldLabel>
              <Input id="dm-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={200} placeholder="Acme" />
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor="dm-reason">The specific reason to reach out now</FieldLabel>
            <ContentTextarea
              id="dm-reason"
              language={language}
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1500}
              placeholder="A post they wrote, something their company shipped, a talk they gave, a mutual connection you really have…"
            />
            {warning ? (
              <p className="flex gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {warning} If you continue, the drafts use a {"{{specific reason}}"} placeholder: nothing is
                invented.
              </p>
            ) : (
              <FieldDescription>Only what you actually know. Never a made-up mutual connection or a post you have not read.</FieldDescription>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="dm-goal">What you want (honest, internal)</FieldLabel>
            <ContentTextarea
              id="dm-goal"
              language={language}
              rows={2}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              maxLength={1500}
              placeholder="A conversation, advice, a referral, an interview… The message does not have to lead with it."
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel>Purpose</FieldLabel>
              <Select value={purpose} onValueChange={setPurpose}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DM_PURPOSES.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>Language</FieldLabel>
              <LanguageSelect value={language} onValueChange={setLanguage} />
            </Field>
          </div>
          <PendingButton
            pending={draft.pending}
            disabled={!aiConfigured || !name.trim()}
            onClick={() =>
              draft.run({
                recipientName: name,
                recipientRole: role || undefined,
                recipientCompany: company || undefined,
                reason: reason || undefined,
                goal: goal || undefined,
                purpose: purpose as "networking",
                leadId: leadId === NO_LEAD ? undefined : leadId,
                language: language as "EN",
              })
            }
          >
            Write connection note
          </PendingButton>
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
