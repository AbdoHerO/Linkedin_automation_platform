import "server-only";

import type { NotificationType, Severity } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";

export interface NotifyInput {
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  severity?: Severity;
}

const DEFAULT_SEVERITY: Partial<Record<NotificationType, Severity>> = {
  PUBLISH_SUCCEEDED: "SUCCESS",
  WORKFLOW_SUCCEEDED: "SUCCESS",
  PUBLISH_FAILED: "ERROR",
  WORKFLOW_FAILED: "ERROR",
  CONNECTION_EXPIRED: "ERROR",
  CONNECTION_EXPIRING: "WARNING",
  APPROVAL_REQUIRED: "INFO",
};

/** In-app notifications (the bell + Overview). Never throws into the calling flow. */
export async function notify(userId: string, input: NotifyInput) {
  try {
    await db.notification.create({
      data: {
        userId,
        type: input.type,
        title: input.title.slice(0, 200),
        body: input.body?.slice(0, 1000),
        link: input.link,
        severity: input.severity ?? DEFAULT_SEVERITY[input.type] ?? "INFO",
      },
    });
  } catch (error) {
    logger.error("notification.create_failed", { error });
  }
}

export async function listNotifications(userId: string, take = 20) {
  return db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take });
}

export async function markNotificationsRead(userId: string, ids?: string[]) {
  await db.notification.updateMany({
    where: { userId, readAt: null, ...(ids?.length ? { id: { in: ids } } : {}) },
    data: { readAt: new Date() },
  });
}
