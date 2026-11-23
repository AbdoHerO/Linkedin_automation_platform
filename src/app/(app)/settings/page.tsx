import { Settings, UserRound } from "lucide-react";
import { Suspense } from "react";

import { Em, InitialsAvatar, PageTitle, Pill } from "@/components/app/kit";
import { PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { MODEL_PRICING, resolveModel, SELECTABLE_MODELS } from "@/lib/ai/model-config";
import { getSettings } from "@/services/settings";

import { GeneralSettingsForm, PasswordForm } from "./general-forms";
import { SettingsCard } from "./settings-card";

export const metadata = { title: "Settings" };

const LANGUAGE: Record<string, string> = { EN: "English", FR: "French", AR: "Arabic", DARIJA: "Darija" };

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <PageTitle icon={Settings} tone="slate" title="Settings" />
          <PageSkeleton rows={4} />
        </div>
      }
    >
      <GeneralSettings />
    </Suspense>
  );
}

async function GeneralSettings() {
  const user = await requireUser();
  const s = await getSettings(user.id);
  const budget = s.monthlyAiBudgetUsd ? Number(s.monthlyAiBudgetUsd) : null;
  return (
    <div className="space-y-6">
      <PageTitle
        icon={Settings}
        tone="slate"
        title="Settings"
        subtitle={
          <>
            Posts in <Em>{LANGUAGE[s.defaultLanguage] ?? s.defaultLanguage}</Em> on <Em>{s.timezone}</Em> time · {budget ? <Em tone="green">${budget}/month AI budget</Em> : "no AI budget limit"}
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <GeneralSettingsForm
          initial={{
            timezone: s.timezone,
            defaultLanguage: s.defaultLanguage,
            defaultTone: s.defaultTone ?? "",
            linkedinHandle: s.linkedinHandle ?? "",
            aiModel: s.aiModel ?? "",
            aiEffort: s.aiEffort,
            monthlyAiBudgetUsd: budget,
            maxPublishesPerDay: s.maxPublishesPerDay,
            linkedinPublishApi: s.linkedinPublishApi === "UGC" ? "UGC" : "POSTS",
            ugcFallbackOnDenied: s.ugcFallbackOnDenied,
          }}
          envModel={resolveModel(null)}
          models={SELECTABLE_MODELS.map((m) => ({ id: m, label: MODEL_PRICING[m]?.label ?? m, price: MODEL_PRICING[m] ? `$${MODEL_PRICING[m].inputPerMTok}/$${MODEL_PRICING[m].outputPerMTok} per MTok` : "" }))}
        />
        <div className="space-y-6">
          <SettingsCard icon={UserRound} tone="blue" title="Your account">
            <div className="flex items-center gap-3">
              <InitialsAvatar name={user.name} size={48} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{user.name}</p>
                <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              </div>
              <Pill tone={user.role === "OWNER" ? "violet" : "slate"} className="ms-auto shrink-0 capitalize">
                {user.role.toLowerCase()}
              </Pill>
            </div>
          </SettingsCard>
          <PasswordForm />
        </div>
      </div>
    </div>
  );
}
