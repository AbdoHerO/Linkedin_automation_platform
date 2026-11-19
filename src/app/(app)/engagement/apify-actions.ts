"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { recordApifyComplianceReview, setApifyEnabled } from "@/lib/integrations/apify";

/** Server actions for the optional Apify card (mounted on /engagement and the Integrations page). */

const reviewSchema = z.object({ reviewed: z.boolean(), notes: z.string().max(4000) });

export async function recordApifyReviewAction(input: unknown) {
  return runAction(
    async (user) => {
      const data = reviewSchema.parse(input);
      await recordApifyComplianceReview(user.id, data);
      return { reviewed: data.reviewed };
    },
    { message: "Compliance review saved" },
  );
}

export async function setApifyEnabledAction(enabled: boolean) {
  return runAction(async (user) => {
    const value = z.boolean().parse(enabled);
    await setApifyEnabled(user.id, value);
    return { enabled: value };
  });
}
