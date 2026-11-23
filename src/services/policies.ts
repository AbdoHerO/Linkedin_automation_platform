import "server-only";

import type { PolicyAction, PolicyMode } from "@/generated/prisma/enums";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * Configurable permission system (Part 9).
 * Every automated or external action is checked against the owner's policy.
 * Publishing ALWAYS requires an approval bound to the exact content version;
 * AUTOMATIC publishing only removes the extra "publish now" click for workflows that
 * explicitly opt in (allowAutoPublish) — it never bypasses approval.
 */

export interface PolicyDefinition {
  action: PolicyAction;
  label: string;
  description: string;
  defaultMode: PolicyMode;
  allowedModes: PolicyMode[];
  external: boolean;
  lockedReason?: string;
}

export const POLICY_DEFINITIONS: PolicyDefinition[] = [
  {
    action: "GENERATE_CONTENT",
    label: "Generate content",
    description: "AI drafts posts, comments, replies and messages.",
    defaultMode: "AUTOMATIC",
    allowedModes: ["AUTOMATIC", "MANUAL_ONLY", "DISABLED"],
    external: false,
  },
  {
    action: "HUMANIZE_CONTENT",
    label: "Humanize content",
    description: "Deterministic clean-up plus five-check score; optional AI rewrite of flagged lines.",
    defaultMode: "AUTOMATIC",
    allowedModes: ["AUTOMATIC", "MANUAL_ONLY", "DISABLED"],
    external: false,
  },
  {
    action: "AUDIT_CONTENT",
    label: "Audit content",
    description: "Quality review of drafts before approval.",
    defaultMode: "AUTOMATIC",
    allowedModes: ["AUTOMATIC", "MANUAL_ONLY", "DISABLED"],
    external: false,
  },
  {
    action: "SAVE_DRAFT",
    label: "Save draft",
    description: "Store generated drafts in the database.",
    defaultMode: "AUTOMATIC",
    allowedModes: ["AUTOMATIC", "MANUAL_ONLY"],
    external: false,
  },
  {
    action: "GENERATE_PLAN",
    label: "Generate content plan",
    description: "Weekly / monthly plans and calendar slots.",
    defaultMode: "AUTOMATIC",
    allowedModes: ["AUTOMATIC", "MANUAL_ONLY", "DISABLED"],
    external: false,
  },
  {
    action: "REQUEST_APPROVAL",
    label: "Request approval",
    description: "Place drafts in the Approval Center.",
    defaultMode: "AUTOMATIC",
    allowedModes: ["AUTOMATIC", "MANUAL_ONLY"],
    external: false,
  },
  {
    action: "PUBLISH_POST",
    label: "Publish post",
    description:
      "Publish an APPROVED post version through the official LinkedIn API. AUTOMATIC lets opted-in workflows publish approved posts at their scheduled time without a second click.",
    defaultMode: "APPROVAL_REQUIRED",
    allowedModes: ["APPROVAL_REQUIRED", "AUTOMATIC", "DISABLED"],
    external: true,
  },
  {
    action: "PUBLISH_COMMENT",
    label: "Publish comment",
    description:
      "Comments are drafts you post yourself. API publishing needs the w_member_social_feed permission (Community Management API), which the current app does not have.",
    defaultMode: "APPROVAL_REQUIRED",
    allowedModes: ["APPROVAL_REQUIRED", "DISABLED"],
    external: true,
  },
  {
    action: "SEND_DM",
    label: "Send DM",
    description: "LinkedIn's Messages API is restricted to approved partners. DMs are drafted only; you send them by hand.",
    defaultMode: "DISABLED",
    allowedModes: ["DISABLED"],
    external: true,
    lockedReason: "No supported API for member messaging (restricted to approved partners).",
  },
  {
    action: "SEND_INVITATION",
    label: "Send invitation",
    description: "Automated connection requests are not implemented (LinkedIn User Agreement, spam prevention).",
    defaultMode: "DISABLED",
    allowedModes: ["DISABLED"],
    external: true,
    lockedReason: "Automated invitations are prohibited by design.",
  },
  {
    action: "LIKE_CONTENT",
    label: "Like content",
    description: "Automated reactions are artificial engagement and need w_member_social_feed; not implemented.",
    defaultMode: "DISABLED",
    allowedModes: ["DISABLED"],
    external: true,
    lockedReason: "Artificial engagement is not implemented by design.",
  },
  {
    action: "IMPORT_LEAD",
    label: "Import lead",
    description: "Create CRM leads from manual input, CSV or triage results.",
    defaultMode: "MANUAL_ONLY",
    allowedModes: ["MANUAL_ONLY", "APPROVAL_REQUIRED", "AUTOMATIC"],
    external: false,
  },
  {
    action: "SEND_EMAIL",
    label: "Send email (Gmail)",
    description:
      "Emails sent from your own Gmail (Settings → Email). You can always send one yourself after reviewing it. Manual only (default) keeps AI agents from sending; Automatic lets an agent whose token has the Email permission send in your name.",
    defaultMode: "MANUAL_ONLY",
    allowedModes: ["MANUAL_ONLY", "AUTOMATIC", "DISABLED"],
    external: true,
  },
  {
    action: "GENERATE_ANALYTICS",
    label: "Generate analytics",
    description: "Reports from data that is actually available (manual imports, app records).",
    defaultMode: "AUTOMATIC",
    allowedModes: ["AUTOMATIC", "MANUAL_ONLY", "DISABLED"],
    external: false,
  },
];

export function getPolicyDefinition(action: PolicyAction): PolicyDefinition {
  const def = POLICY_DEFINITIONS.find((d) => d.action === action);
  if (!def) throw new AppError("INTERNAL", `Unknown policy action ${action}`);
  return def;
}

export async function ensureDefaultPolicies(userId: string) {
  await db.actionPolicy.createMany({
    data: POLICY_DEFINITIONS.map((d) => ({ userId, action: d.action, mode: d.defaultMode })),
    skipDuplicates: true,
  });
}

export async function listPolicies(userId: string) {
  await ensureDefaultPolicies(userId);
  const rows = await db.actionPolicy.findMany({ where: { userId } });
  return POLICY_DEFINITIONS.map((def) => {
    const row = rows.find((r) => r.action === def.action);
    // A stored mode that is no longer allowed falls back to the safe default.
    const mode = row && def.allowedModes.includes(row.mode) ? row.mode : def.defaultMode;
    return { ...def, mode };
  });
}

export async function getPolicyMode(userId: string, action: PolicyAction): Promise<PolicyMode> {
  const def = getPolicyDefinition(action);
  const row = await db.actionPolicy.findUnique({ where: { userId_action: { userId, action } } });
  if (!row || !def.allowedModes.includes(row.mode)) return def.defaultMode;
  return row.mode;
}

export async function setPolicyMode(userId: string, action: PolicyAction, mode: PolicyMode) {
  const def = getPolicyDefinition(action);
  if (!def.allowedModes.includes(mode)) {
    throw new AppError("VALIDATION", def.lockedReason ?? `Mode ${mode} is not allowed for ${def.label}.`);
  }
  const previous = await getPolicyMode(userId, action);
  await db.actionPolicy.upsert({
    where: { userId_action: { userId, action } },
    create: { userId, action, mode },
    update: { mode },
  });
  await audit({
    userId,
    action: "policy.updated",
    entityType: "ActionPolicy",
    entityId: action,
    metadata: { from: previous, to: mode, external: def.external },
  });
}

export interface PolicyContext {
  /** True when a workflow/scheduler (not a direct user click) performs the action. */
  automated: boolean;
  workflowAllowsAutoPublish?: boolean;
}

/** Pure decision function (unit-tested). Returns null when allowed, or a reason when blocked. */
export function evaluatePolicy(
  action: PolicyAction,
  mode: PolicyMode,
  ctx: PolicyContext,
): string | null {
  const def = getPolicyDefinition(action);
  if (mode === "DISABLED") return def.lockedReason ?? `${def.label} is disabled by your policy.`;
  if (ctx.automated && mode === "MANUAL_ONLY") return `${def.label} is set to manual only.`;
  if (action === "PUBLISH_POST" && ctx.automated) {
    if (mode !== "AUTOMATIC") return "Automatic publishing is not enabled (policy requires a manual publish click).";
    if (!ctx.workflowAllowsAutoPublish) return "This workflow is not allowed to publish automatically.";
  }
  if (action === "PUBLISH_COMMENT" && ctx.automated) return "Comments are never published automatically.";
  return null;
}

export async function assertPolicyAllows(userId: string, action: PolicyAction, ctx: PolicyContext) {
  const mode = await getPolicyMode(userId, action);
  const reason = evaluatePolicy(action, mode, ctx);
  if (reason) throw new AppError("POLICY_BLOCKED", reason);
  return mode;
}
