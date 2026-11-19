import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";

/**
 * Hook Extractor swipe file (inspired by linkedin-skills/linkedin-hook-extractor).
 * `formulaRef` is "#N" for one of the 21 li-post hook formulas, "F1".."F20" for the closest
 * linkedin-skills family, or null when the post is a free-form narrative.
 */

export interface NewHookTemplate {
  sourceText: string;
  sourceUrl: string | null;
  formulaRef: string | null;
  formulaName: string;
  template: string;
  analysis: Prisma.InputJsonValue;
}

export async function saveHookTemplate(userId: string, input: NewHookTemplate) {
  if (!input.template.trim()) throw new AppError("VALIDATION", "The template is empty.");
  const row = await db.hookTemplate.create({
    data: {
      userId,
      sourceText: input.sourceText,
      sourceUrl: input.sourceUrl,
      formulaRef: input.formulaRef,
      formulaName: input.formulaName.slice(0, 200),
      template: input.template,
      analysis: input.analysis,
    },
  });
  await audit({ userId, action: "hook_template.saved", entityType: "HookTemplate", entityId: row.id, metadata: { formulaRef: input.formulaRef } });
  return row;
}

export async function listHookTemplates(userId: string, take = 100) {
  return db.hookTemplate.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
}

export async function getHookTemplate(userId: string, id: string) {
  const row = await db.hookTemplate.findFirst({ where: { id, userId } });
  if (!row) throw notFound("Hook template");
  return row;
}

/** Swipe-file entries are user notes (no approval/audit significance); deletion is permanent and audited. */
export async function deleteHookTemplate(userId: string, id: string) {
  const deleted = await db.hookTemplate.deleteMany({ where: { id, userId } });
  if (deleted.count !== 1) throw notFound("Hook template");
  await audit({ userId, action: "hook_template.deleted", entityType: "HookTemplate", entityId: id });
}

export async function updateHookTemplateText(userId: string, id: string, template: string) {
  const value = template.replace(/\r\n?/g, "\n").trim();
  if (!value) throw new AppError("VALIDATION", "The template cannot be empty.");
  if (value.length > 6000) throw new AppError("VALIDATION", "The template is too long (6,000 characters max).");
  const updated = await db.hookTemplate.updateMany({ where: { id, userId }, data: { template: value } });
  if (updated.count !== 1) throw notFound("Hook template");
  await audit({ userId, action: "hook_template.edited", entityType: "HookTemplate", entityId: id });
}
