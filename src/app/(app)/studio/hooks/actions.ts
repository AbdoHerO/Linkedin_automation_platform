"use server";

import { z } from "zod";

import { extractHook } from "@/agents/engagement-agent";
import { runAction } from "@/lib/actions";
import { deleteHookTemplate, updateHookTemplateText } from "@/services/hook-templates";

const idSchema = z.string().trim().min(1).max(64);

const extractSchema = z.object({
  postText: z.string().trim().min(40, "Paste the full post (at least a couple of lines).").max(6000),
  postUrl: z
    .string()
    .trim()
    .max(2000)
    .optional()
    .transform((v) => (v ? v : null)),
  language: z.enum(["EN", "FR", "AR", "DARIJA"]),
});

export async function extractHookAction(input: z.input<typeof extractSchema>) {
  return runAction(
    async (user) => {
      const data = extractSchema.parse(input);
      return extractHook({ userId: user.id }, data);
    },
    { refresh: false },
  );
}

export async function deleteHookTemplateAction(input: { id: string }) {
  return runAction(async (user) => {
    await deleteHookTemplate(user.id, idSchema.parse(input.id));
  });
}

export async function updateHookTemplateAction(input: { id: string; template: string }) {
  return runAction(async (user) => {
    const data = z.object({ id: idSchema, template: z.string().trim().min(1).max(6000) }).parse(input);
    await updateHookTemplateText(user.id, data.id, data.template);
  });
}
