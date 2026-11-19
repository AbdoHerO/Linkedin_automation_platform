"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { dispatchDueJobs } from "@/services/dispatcher";
import { cancelScheduledPost } from "@/services/jobs";
import { resolveUnknownAttempt } from "@/services/publishing";

const id = z.string().min(1).max(64);

export async function cancelScheduleAction(input: { postId: string }) {
  return runAction(async (user) => {
    const count = await cancelScheduledPost(user.id, z.object({ postId: id }).parse(input).postId);
    return { cancelled: count };
  });
}

export async function resolveUnknownAction(input: { attemptId: string; published: boolean; url?: string }) {
  return runAction(async (user) => {
    const data = z.object({ attemptId: id, published: z.boolean(), url: z.string().url().optional() }).parse(input);
    if (data.published) {
      if (!data.url) throw new Error("URL required");
      await resolveUnknownAttempt(user.id, data.attemptId, { published: true, url: data.url });
    } else {
      await resolveUnknownAttempt(user.id, data.attemptId, { published: false });
    }
  });
}

/** Manual trigger for environments without Trigger.dev / cron (local development). */
export async function processDueJobsAction() {
  return runAction(async () => dispatchDueJobs({ workerId: "manual", limit: 10 }));
}
