"use server";

import { runAction } from "@/lib/actions";
import { markNotificationsRead } from "@/services/notifications";

export async function markAllReadAction() {
  return runAction(async (user) => markNotificationsRead(user.id));
}
