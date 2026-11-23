"use server";

import { z } from "zod";

import { runAction } from "@/lib/actions";
import { AppError } from "@/lib/errors";
import { dispatchDueJobs } from "@/services/dispatcher";
import { cancelScheduledPost } from "@/services/jobs";
import { resolveUnknownAttempt } from "@/services/publishing";
import { isAdminRole } from "@/services/user-admin";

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
/** Runs every user's due jobs (the cron does this every 30 s), so in a multi-user instance only admins may trigger it. */
export async function processDueJobsAction() {
  return runAction(async (user) => {
    if (!isAdminRole(user.role)) throw new AppError("FORBIDDEN", "The scheduler runs by itself every 30 seconds. Only the owner or an admin can run it by hand.");
    return dispatchDueJobs({ workerId: "manual", limit: 10 });
  });
}
