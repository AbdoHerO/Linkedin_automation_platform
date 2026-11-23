"use server";

import { z } from "zod";

import { optimizeProfile, readProfilePdf } from "@/agents/profile-agent";
import { runAction } from "@/lib/actions";
import { ACCEPTABLE_SECTIONS, PROFILE_FIELDS, acceptProfileSection, saveProfile, type ProfileField } from "@/services/profile";

const fieldValue = z.string().max(20_000).nullable().optional();

const saveSchema = z.object(Object.fromEntries(PROFILE_FIELDS.map((field) => [field, fieldValue])) as Record<ProfileField, typeof fieldValue>);

export async function saveProfileAction(input: Partial<Record<ProfileField, string | null>>) {
  return runAction(async (user) => {
    const data = saveSchema.parse(input);
    const profile = await saveProfile(user.id, data);
    return { updatedAt: profile.updatedAt.toISOString() };
  });
}

const scoreSchema = z.object({ language: z.enum(["EN", "FR", "AR", "DARIJA"]).optional() });

export async function scoreProfileAction(input: z.input<typeof scoreSchema>) {
  return runAction(async (user) => {
    const data = scoreSchema.parse(input);
    return optimizeProfile({ userId: user.id }, { language: data.language });
  });
}

/** Reads LinkedIn's "Save to PDF" export (uploaded through /api/assets). Nothing is saved: the form is filled for review. */
export async function readProfilePdfAction(input: { assetId: string }) {
  return runAction(
    async (user) => {
      const data = z.object({ assetId: z.string().trim().min(1).max(64) }).parse(input);
      return readProfilePdf({ userId: user.id }, data.assetId);
    },
    { refresh: false },
  );
}

const acceptSchema = z.object({
  analysisId: z.string().trim().min(1).max(64),
  section: z.enum(ACCEPTABLE_SECTIONS),
  text: z.string().max(20_000),
});

/** Updates ONLY the stored copy of one profile section. LinkedIn itself is never changed. */
export async function acceptProfileSectionAction(input: z.input<typeof acceptSchema>) {
  return runAction(async (user) => {
    const data = acceptSchema.parse(input);
    return acceptProfileSection(user.id, data);
  });
}
