import { Suspense } from "react";

import { PageHeader, PageSkeleton } from "@/components/app/states";
import { requireUser } from "@/lib/auth/session";
import { MODEL_PRICING, resolveModel, SELECTABLE_MODELS } from "@/lib/ai/model-config";
import { getSettings } from "@/services/settings";

import { GeneralSettingsForm, PasswordForm } from "./general-forms";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Preferences, AI model and budget, publishing behaviour and your account." />
      <Suspense fallback={<PageSkeleton rows={4} />}>
        <GeneralSettings />
      </Suspense>
    </div>
  );
}

async function GeneralSettings() {
  const user = await requireUser();
  const s = await getSettings(user.id);
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <GeneralSettingsForm
        initial={{
          timezone: s.timezone,
          defaultLanguage: s.defaultLanguage,
          defaultTone: s.defaultTone ?? "",
          linkedinHandle: s.linkedinHandle ?? "",
          aiModel: s.aiModel ?? "",
          aiEffort: s.aiEffort,
          monthlyAiBudgetUsd: s.monthlyAiBudgetUsd ? Number(s.monthlyAiBudgetUsd) : null,
          maxPublishesPerDay: s.maxPublishesPerDay,
          linkedinPublishApi: s.linkedinPublishApi === "UGC" ? "UGC" : "POSTS",
          ugcFallbackOnDenied: s.ugcFallbackOnDenied,
        }}
        envModel={resolveModel(null)}
        models={SELECTABLE_MODELS.map((m) => ({ id: m, label: MODEL_PRICING[m]?.label ?? m, price: MODEL_PRICING[m] ? `$${MODEL_PRICING[m].inputPerMTok}/$${MODEL_PRICING[m].outputPerMTok} per MTok` : "" }))}
      />
      <div className="space-y-4">
        <div className="rounded-xl border p-4 text-sm">
          <p className="font-medium">{user.name}</p>
          <p className="text-muted-foreground">{user.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">Role: {user.role.toLowerCase()} · single-owner workspace</p>
        </div>
        <PasswordForm />
      </div>
    </div>
  );
}
