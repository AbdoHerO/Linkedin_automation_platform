"use client";

import { Building2, BriefcaseBusiness, Send, Sparkles, Target, TriangleAlert, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { PendingButton } from "@/components/app/form-controls";
import { HeroCard } from "@/components/app/kit";
import { HeroHeading, Note } from "@/components/engagement/bento";
import { HERO_CHIP, HeroLanguageSelect, HeroTextarea, PillInput } from "@/components/engagement/hero-controls";
import { ManualSendNotice } from "@/components/engagement/notices";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useServerAction } from "@/hooks/use-server-action";
import { DM_PURPOSES, reasonWarning } from "@/lib/engagement/formats";
import { cn } from "@/lib/utils";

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
  policies,
}: {
  leads: Array<{ id: string; fullName: string; jobTitle: string | null; company: string | null }>;
  defaultLanguage: string;
  aiConfigured: boolean;
  initialLeadId?: string | null;
  policies?: { sendDm: string; sendInvitation: string };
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
    <HeroCard>
      <div className="space-y-4">
        <HeroHeading
          icon={Send}
          title="Write a connection note"
          subtitle="The invite note (200 characters), a first message and two follow-ups, never a pitch."
          actions={policies ? <ManualSendNotice sendDm={policies.sendDm} sendInvitation={policies.sendInvitation} /> : null}
        />
        {!aiConfigured ? (
          <Note tone="amber" icon={TriangleAlert}>
            <strong>Claude is not set up yet.</strong> Add a Claude API key in Settings → API keys to draft messages.
          </Note>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {leads.length ? (
            <Select value={leadId} onValueChange={pickLead}>
              <SelectTrigger aria-label="From People (optional)" className={cn(HERO_CHIP, "w-full gap-2 ps-3.5 sm:w-64")}>
                <Users className="size-4 text-muted-foreground" aria-hidden />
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
          ) : null}
          <PillInput icon={UserRound} id="dm-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Name" aria-label="Name" dir="auto" className="w-full sm:w-44" />
          <PillInput icon={BriefcaseBusiness} id="dm-role" value={role} onChange={(e) => setRole(e.target.value)} maxLength={200} placeholder="Role" aria-label="Role" dir="auto" className="w-full sm:w-48" />
          <PillInput icon={Building2} id="dm-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={200} placeholder="Company" aria-label="Company" dir="auto" className="w-full sm:w-40" />
        </div>

        <div className="space-y-1.5">
          <HeroTextarea
            id="dm-reason"
            language={language}
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={1500}
            aria-label="The specific reason to reach out now"
            placeholder="The specific reason to reach out now: a post they wrote, something their company shipped, a talk, a mutual connection you really have…"
            className="min-h-20"
          />
          {warning ? (
            <p className="flex gap-1.5 px-1 text-xs text-amber-700 dark:text-amber-400">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" /> {warning} If you continue, the drafts use a {"{{specific reason}}"} placeholder: nothing is invented.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PillInput
            icon={Target}
            id="dm-goal"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            maxLength={1500}
            placeholder="What you want (honest, internal): advice, a referral, an interview…"
            aria-label="What you want (honest, internal)"
            dir="auto"
            className="w-full lg:w-auto lg:flex-1"
          />
          <Select value={purpose} onValueChange={setPurpose}>
            <SelectTrigger aria-label="Purpose" className={cn(HERO_CHIP, "w-36")}>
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
          <HeroLanguageSelect value={language} onValueChange={setLanguage} className="w-40" />
          <PendingButton
            size="lg"
            className="ms-auto"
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
            {draft.pending ? null : <Sparkles data-icon="inline-end" />}
          </PendingButton>
        </div>
      </div>
    </HeroCard>
  );
}
